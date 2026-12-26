use palette::Oklab;
use palette::color_difference::EuclideanDistance as _;

use crate::session::{CropOptions, srgb8_to_oklab_single};

/// Changes the colors of an area towards the chosen color.
#[derive(Debug, Clone, PartialEq, borsh::BorshSerialize, borsh::BorshDeserialize)]
pub struct RecolorOptions {
  /// The polygons that make up the area by the even-odd rule (in source image pixels, regardless of the crop).
  pub area: Vec<Vec<(f32, f32)>>,
  /// The chosen color in sRGB.
  pub color: (u8, u8, u8),
  /// How far (`0.0..=1.0`) the colors go towards the chosen one. `0.0` leaves the area as is.
  pub strength: f32,
  /// How much (`0.0..=1.0`) of the light and shadow to keep. `0.0` makes the area flat.
  pub shading: f32,
  /// The maximum number of threads in the area.
  pub shades: u32,
  /// Whether to use only the threads the pattern already has (and the chosen one).
  pub palette_only: bool,
}

/// The maximum number of pixels to pick the threads by.
const MAX_THREAD_SAMPLES: usize = 4096;

/// More than the squared Oklab distance between any two colors.
const MAX_DISTANCE_SQUARED: f32 = 4.0;

/// The converted image, cell by cell.
#[derive(Debug, Clone, PartialEq)]
pub struct Cells {
  /// The indexes of the threads in the target palette. Empty cells have no thread.
  pub threads: Vec<Option<usize>>,
  /// The colors of the image before they were matched to the threads.
  pub colors: Vec<Oklab>,
}

/// Recolors an area of the converted image.
pub fn recolor(
  cells: &mut Cells,
  options: &RecolorOptions,
  crop: CropOptions,
  size: (u16, u16),
  target_palette: &[Oklab],
) {
  let strength = options.strength.clamp(0.0, 1.0);
  let area: Vec<usize> = find_cells_in_area(&options.area, crop, size)
    .into_iter()
    .filter(|&i| cells.threads[i].is_some())
    .collect();
  if strength == 0.0 || area.is_empty() {
    return;
  }

  let (red, green, blue) = options.color;
  let target = srgb8_to_oklab_single(red, green, blue);
  let average = area.iter().map(|&i| cells.colors[i].l).sum::<f32>() / area.len() as f32;
  let colors: Vec<Oklab> = area
    .iter()
    .map(|&i| {
      let color = cells.colors[i];
      let shaded = shade(target, (color.l - average) * options.shading.clamp(0.0, 1.0));
      color + (shaded - color) * strength
    })
    .collect();

  let Some(target_thread) = find_closest(target, target_palette) else {
    return;
  };
  let candidates: Vec<usize> = if options.palette_only {
    let mut used = vec![false; target_palette.len()];
    for &thread in cells.threads.iter().flatten() {
      used[thread] = true;
    }
    used[target_thread] = true;
    (0..target_palette.len()).filter(|&i| used[i]).collect()
  } else {
    (0..target_palette.len()).collect()
  };
  let candidate_colors: Vec<Oklab> = candidates.iter().map(|&i| target_palette[i]).collect();

  let mut picked = Vec::new();
  // At the full strength the chosen color itself must be there.
  if strength == 1.0 {
    picked.push(target_palette[target_thread]);
  }
  let samples: Vec<Oklab> = colors
    .iter()
    .copied()
    .step_by(colors.len().div_ceil(MAX_THREAD_SAMPLES))
    .collect();
  pick_threads(&mut picked, &samples, options.shades.max(1) as usize, &candidate_colors);

  for (&i, color) in area.iter().zip(colors) {
    let thread = find_closest(color, &picked).and_then(|p| find_closest(picked[p], &candidate_colors));
    cells.threads[i] = thread.map(|t| candidates[t]);
    // The next areas may overlap this one.
    cells.colors[i] = color;
  }
}

/// Makes the color lighter or darker. The closer it gets to white or black, the less saturated it becomes.
fn shade(color: Oklab, difference: f32) -> Oklab {
  let lightness = (color.l + difference).clamp(0.0, 1.0);
  let chroma = if lightness < color.l {
    lightness / color.l
  } else if lightness > color.l {
    (1.0 - lightness) / (1.0 - color.l)
  } else {
    1.0
  };
  let chroma = chroma.sqrt();
  Oklab::new(lightness, color.a * chroma, color.b * chroma)
}

/// Returns the indexes of the pattern cells whose centers are inside the area of the source image.
/// An area too small to contain a cell center gets the cell in its middle, so small details are not ignored.
fn find_cells_in_area(area: &[Vec<(f32, f32)>], crop: CropOptions, (width, height): (u16, u16)) -> Vec<usize> {
  let (columns, rows) = (width as usize, height as usize);
  let mut cells = Vec::new();
  let to_column = |x: f32| (x - crop.x as f32) / crop.width as f32 * f32::from(width);
  let to_row = |y: f32| (y - crop.y as f32) / crop.height as f32 * f32::from(height);

  let polygons: Vec<Vec<(f32, f32)>> = area
    .iter()
    .filter(|polygon| polygon.len() >= 3)
    .map(|polygon| polygon.iter().map(|&(x, y)| (to_column(x), to_row(y))).collect())
    .collect();

  for row in 0..rows {
    let center = row as f32 + 0.5;
    // The columns where the polygon edges cross the horizontal line through the cell centers.
    let mut crossings: Vec<f32> = polygons
      .iter()
      .flat_map(|points| points.iter().zip(points.iter().cycle().skip(1)))
      .filter(|(a, b)| (a.1 > center) != (b.1 > center))
      .map(|(a, b)| ((center - a.1) / (b.1 - a.1)).mul_add(b.0 - a.0, a.0))
      .collect();
    crossings.sort_by(f32::total_cmp);

    for &[left, right] in crossings.as_chunks::<2>().0 {
      // Float to integer casts saturate, so the parts outside the crop area are cut off.
      let from = ((left - 0.5).ceil() as usize).min(columns);
      let to = ((right - 0.5).ceil() as usize).min(columns);
      if from < to {
        cells.extend(row * columns + from..row * columns + to);
      }
    }
  }

  if cells.is_empty() {
    let middle = |values: &mut dyn Iterator<Item = f32>| {
      let (min, max) = values.fold((f32::MAX, f32::MIN), |(min, max), v| (min.min(v), max.max(v)));
      f32::midpoint(min, max)
    };
    let column = middle(&mut polygons.iter().flatten().map(|p| p.0));
    let row = middle(&mut polygons.iter().flatten().map(|p| p.1));
    if (0.0..f32::from(width)).contains(&column) && (0.0..f32::from(height)).contains(&row) {
      cells.push(row as usize * columns + column as usize);
    }
  }

  cells
}

/// Adds the threads that bring the pixels closest to their original colors to the already picked ones,
/// until there are `size` of them or no thread improves the result.
fn pick_threads(picked: &mut Vec<Oklab>, pixels: &[Oklab], size: usize, threads: &[Oklab]) {
  let fixed = picked.len();
  // The squared distance from every pixel to the closest of the picked threads.
  let mut distances: Vec<f32> = pixels
    .iter()
    .map(|pixel| {
      let distances = picked.iter().map(|thread| pixel.distance_squared(*thread));
      distances.fold(MAX_DISTANCE_SQUARED, f32::min)
    })
    .collect();
  let gain = |thread: Oklab, distances: &[f32]| -> f32 {
    let distances = pixels.iter().zip(distances);
    distances
      .map(|(pixel, &d)| (d - pixel.distance_squared(thread)).max(0.0))
      .sum()
  };

  // How much every thread improves the result. It only decreases as more threads are picked,
  // so only the threads that seem to be the best need to be recalculated.
  let mut gains: Vec<(f32, Oklab)> = threads.iter().map(|&t| (gain(t, &distances), t)).collect();
  while picked.len() < size {
    gains.sort_by(|a, b| b.0.total_cmp(&a.0));
    let mut best: (f32, Oklab) = (0.0, threads[0]);
    for (value, thread) in &mut gains {
      if *value <= best.0 {
        break;
      }
      *value = gain(*thread, &distances);
      if *value > best.0 {
        best = (*value, *thread);
      }
    }
    let (best_gain, thread) = best;
    if best_gain <= 0.0 {
      break;
    }

    for (pixel, distance) in pixels.iter().zip(&mut distances) {
      *distance = pixel.distance_squared(thread).min(*distance);
    }
    picked.push(thread);
  }

  refine_threads(picked, fixed, pixels, threads);
}

/// Replaces the picked threads (except for the first `fixed` ones) with those closest to the average color
/// of the pixels they are used for, as the first picks are too general once there are more of them.
fn refine_threads(picked: &mut [Oklab], fixed: usize, pixels: &[Oklab], threads: &[Oklab]) {
  const MAX_ITERATIONS: usize = 10;

  for _ in 0..MAX_ITERATIONS {
    let mut sums = vec![(Oklab::new(0.0, 0.0, 0.0), 0.0f32); picked.len()];
    for &pixel in pixels {
      if let Some(i) = find_closest(pixel, picked) {
        sums[i].0 += pixel;
        sums[i].1 += 1.0;
      }
    }

    let mut changed = false;
    for i in fixed..picked.len() {
      let (sum, count) = sums[i];
      if count == 0.0 {
        continue;
      }
      let Some(thread) = find_closest(sum / count, threads).map(|i| threads[i]) else {
        continue;
      };
      if !picked.contains(&thread) {
        picked[i] = thread;
        changed = true;
      }
    }
    if !changed {
      return;
    }
  }
}

/// Returns the index of the color closest to the given one.
pub fn find_closest(color: Oklab, colors: &[Oklab]) -> Option<usize> {
  let distances = colors.iter().map(|other| color.distance_squared(*other)).enumerate();
  distances.min_by(|a, b| a.1.total_cmp(&b.1)).map(|(i, _)| i)
}

#[cfg(test)]
#[path = "./recolor.test.rs"]
mod tests;
