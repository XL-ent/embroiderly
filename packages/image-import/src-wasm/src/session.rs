use std::borrow::Cow;
use std::collections::HashMap;
use std::str::FromStr as _;

use embroiderly_pattern::{
  BrandPaletteItem, Coord, EmbroiderlyProject, Fabric, FullStitch, FullStitchKind, Layer, Layers, Palette, PaletteItem,
  Pattern, Stitches,
};
use image::{DynamicImage, RgbaImage};
use palette::color_difference::EuclideanDistance as _;
use palette::{FromColor as _, Oklab, Srgb};
use wasm_bindgen::prelude::*;

#[derive(Debug, Clone, PartialEq, borsh::BorshSerialize, borsh::BorshDeserialize)]
pub struct ImageImportOptions {
  /// The pattern size in stitches.
  pub pattern_size: (u16, u16),
  /// The number of colors in the palette.
  pub palette_size: u32,
  /// The image quantization options.
  pub quantization: QuantizationOptions,
  /// The image dithering options.
  pub dithering: Option<DitheringOptions>,
  /// The area of the source image to use (in source image pixels).
  pub crop: Option<CropOptions>,
  /// The background removal options.
  pub background: Option<BackgroundOptions>,
  /// The color adjustments of the source image.
  pub adjustments: Option<AdjustmentOptions>,
  /// The areas of the source image whose colors are given priority.
  pub priority: Option<PriorityOptions>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, borsh::BorshSerialize, borsh::BorshDeserialize)]
pub struct CropOptions {
  pub x: u32,
  pub y: u32,
  pub width: u32,
  pub height: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, borsh::BorshSerialize, borsh::BorshDeserialize)]
pub struct BackgroundOptions {
  /// The background color in sRGB.
  pub color: (u8, u8, u8),
  /// How far (`0.0..=1.0`) a pixel color may be from the background color to be removed.
  pub tolerance: f32,
  /// Whether to remove only the background area connected to the image edges.
  pub contiguous: bool,
}

/// Color adjustments in the range `-1.0..=1.0`, where `0.0` means no change.
/// They match the CSS `brightness`, `contrast` and `saturate` filters (with the factor `1.0 + value`),
/// since the frontend previews the source image with them.
#[derive(Debug, Clone, Copy, PartialEq, borsh::BorshSerialize, borsh::BorshDeserialize)]
pub struct AdjustmentOptions {
  pub brightness: f32,
  pub contrast: f32,
  pub saturation: f32,
}

#[derive(Debug, Clone, PartialEq, borsh::BorshSerialize, borsh::BorshDeserialize)]
pub struct PriorityOptions {
  /// The polygons that enclose the areas (in source image pixels, regardless of the crop).
  pub areas: Vec<Vec<(f32, f32)>>,
  /// The share (`0.0..=1.0`) of the palette to pick from the areas. The rest is picked from the whole image.
  pub share: f32,
}

/// The Oklab distance that corresponds to the 100% background tolerance.
const MAX_BACKGROUND_DISTANCE: f32 = 0.3;

/// The maximum number of colors the quantizer can handle.
const MAX_QUANT_PALETTE_SIZE: usize = 256;

/// The bounds of the number of pixels to pick the threads by.
const MIN_THREAD_SAMPLES: usize = 256;
const MAX_THREAD_SAMPLES: usize = 4096;

/// More than the squared distance between any two colors, even with the scaled chroma.
const MAX_DISTANCE_SQUARED: f32 = 16.0;

/// How much more the hue and saturation matter in the priority areas. A power of two, so scaling back is exact.
const PRIORITY_CHROMA: f32 = 2.0;

/// Pixels with lower alpha become empty cells (no stitch).
const ALPHA_THRESHOLD: u8 = 128;

#[derive(Debug, Clone, Copy, PartialEq, borsh::BorshSerialize, borsh::BorshDeserialize)]
pub struct QuantizationOptions {
  pub sampling_factor: f32,
}

impl From<QuantizationOptions> for quantette::QuantizeMethod {
  fn from(value: QuantizationOptions) -> Self {
    let kmeans_options = quantette::kmeans::KmeansOptions::new().sampling_factor(value.sampling_factor);
    Self::Kmeans(kmeans_options)
  }
}

#[derive(Debug, Clone, Copy, PartialEq, borsh::BorshSerialize, borsh::BorshDeserialize)]
pub struct DitheringOptions {
  pub error_diffusion: f32,
}

#[expect(clippy::fallible_impl_from)]
impl From<DitheringOptions> for quantette::dither::FloydSteinberg {
  fn from(value: DitheringOptions) -> Self {
    // Clamp the error diffusion value to the range `[0.0, 1.0]` to create the correct `FloydSteinberg` instance.
    let error_diffusion = value.error_diffusion.clamp(0.0, 1.0);
    Self::with_error_diffusion(error_diffusion).unwrap()
  }
}

#[wasm_bindgen]
pub struct ImageDimensions {
  pub width: u32,
  pub height: u32,
}

#[wasm_bindgen]
pub struct ImageImportSession {
  image: RgbaImage,
  /// The last cropped image with the background removed.
  prepared: Option<(PrepareKey, RgbaImage)>,
  /// The last prepared image resized to the pattern size.
  resized: Option<(PrepareKey, (u16, u16), RgbaImage)>,
}

type PrepareKey = (Option<CropOptions>, Option<BackgroundOptions>);

#[wasm_bindgen]
impl ImageImportSession {
  #[wasm_bindgen(constructor)]
  pub fn new(image_bytes: &[u8]) -> Result<Self, JsError> {
    let image = image::load_from_memory(image_bytes).map_err(to_js_error)?.to_rgba8();
    Ok(Self {
      image,
      prepared: None,
      resized: None,
    })
  }

  #[must_use]
  #[wasm_bindgen(js_name = "imageDimensions")]
  pub fn image_dimensions(&self) -> ImageDimensions {
    ImageDimensions {
      width: self.image.width(),
      height: self.image.height(),
    }
  }

  #[wasm_bindgen(js_name = "getPreview")]
  pub fn get_preview(&mut self, palette_bytes: &[u8], options_bytes: &[u8]) -> Result<Vec<u8>, JsError> {
    let palette: Vec<BrandPaletteItem> = borsh::from_slice(palette_bytes).map_err(to_js_error)?;
    let options: ImageImportOptions = borsh::from_slice(options_bytes).map_err(to_js_error)?;

    let priority_cells = options.priority.as_ref().map(|priority| {
      let crop = clamp_crop(&self.image, options.crop);
      find_cells_in_areas(&priority.areas, crop, options.pattern_size)
    });
    let image = self.ensure_image(&options);
    // The resized image is small, so adjusting it on every request is cheaper than caching one more copy.
    let image = match options.adjustments {
      Some(adjustments) => Cow::Owned(adjust_image(image, adjustments)),
      None => Cow::Borrowed(image),
    };
    let palette = convert_palette_to_oklab(palette).ok_or_else(|| JsError::new("Failed to process target palette"))?;
    let pattern =
      convert_image_into_pattern(&image, &palette, &options, priority_cells.as_deref()).map_err(to_js_error)?;

    borsh::to_vec(&EmbroiderlyProject::new(pattern)).map_err(to_js_error)
  }
}

impl ImageImportSession {
  fn ensure_image(&mut self, options: &ImageImportOptions) -> &RgbaImage {
    let key: PrepareKey = (options.crop, options.background);
    let size = options.pattern_size;

    let cached = matches!(&self.resized, Some((k, s, _)) if *k == key && *s == size);
    if !cached {
      if !matches!(&self.prepared, Some((k, _)) if *k == key) {
        self.prepared = Some((key, prepare_image(&self.image, options.crop, options.background)));
      }
      // This unwrap is safe because the prepared image has just been ensured.
      let (_, prepared) = self.prepared.as_ref().unwrap();
      self.resized = Some((key, size, resize_image(prepared, size)));
    }

    // This unwrap is safe because the resized image has just been ensured.
    &self.resized.as_ref().unwrap().2
  }
}

/// Returns the used area of the image, which never exceeds the image bounds.
fn clamp_crop(image: &RgbaImage, crop: Option<CropOptions>) -> CropOptions {
  let (width, height) = image.dimensions();
  let crop = crop.unwrap_or(CropOptions {
    x: 0,
    y: 0,
    width,
    height,
  });
  let x = crop.x.min(width.saturating_sub(1));
  let y = crop.y.min(height.saturating_sub(1));
  CropOptions {
    x,
    y,
    width: crop.width.clamp(1, width - x),
    height: crop.height.clamp(1, height - y),
  }
}

/// Finds the pattern cells whose centers are inside the areas of the source image.
/// An area too small to contain a cell center gets the cell in its middle, so small details are not ignored.
fn find_cells_in_areas(areas: &[Vec<(f32, f32)>], crop: CropOptions, (width, height): (u16, u16)) -> Vec<bool> {
  let (columns, rows) = (width as usize, height as usize);
  let mut cells = vec![false; columns * rows];
  let to_column = |x: f32| (x - crop.x as f32) / crop.width as f32 * f32::from(width);
  let to_row = |y: f32| (y - crop.y as f32) / crop.height as f32 * f32::from(height);

  for area in areas.iter().filter(|area| area.len() >= 3) {
    let points: Vec<(f32, f32)> = area.iter().map(|&(x, y)| (to_column(x), to_row(y))).collect();
    let mut found = false;

    for row in 0..rows {
      let center = row as f32 + 0.5;
      // The columns where the polygon edges cross the horizontal line through the cell centers.
      let mut crossings: Vec<f32> = points
        .iter()
        .zip(points.iter().cycle().skip(1))
        .filter(|(a, b)| (a.1 > center) != (b.1 > center))
        .map(|(a, b)| ((center - a.1) / (b.1 - a.1)).mul_add(b.0 - a.0, a.0))
        .collect();
      crossings.sort_by(f32::total_cmp);

      for &[left, right] in crossings.as_chunks::<2>().0 {
        // Float to integer casts saturate, so the parts outside the crop area are cut off.
        let from = ((left - 0.5).ceil() as usize).min(columns);
        let to = ((right - 0.5).ceil() as usize).min(columns);
        if from < to {
          cells[row * columns + from..row * columns + to].fill(true);
          found = true;
        }
      }
    }

    if !found {
      let middle = |values: &mut dyn Iterator<Item = f32>| {
        let (min, max) = values.fold((f32::MAX, f32::MIN), |(min, max), v| (min.min(v), max.max(v)));
        f32::midpoint(min, max)
      };
      let column = middle(&mut points.iter().map(|p| p.0));
      let row = middle(&mut points.iter().map(|p| p.1));
      if (0.0..f32::from(width)).contains(&column) && (0.0..f32::from(height)).contains(&row) {
        cells[row as usize * columns + column as usize] = true;
      }
    }
  }

  cells
}

/// Crops the image and removes its background.
fn prepare_image(image: &RgbaImage, crop: Option<CropOptions>, background: Option<BackgroundOptions>) -> RgbaImage {
  let mut image = match crop {
    Some(_) => {
      let CropOptions { x, y, width, height } = clamp_crop(image, crop);
      image::imageops::crop_imm(image, x, y, width, height).to_image()
    }
    None => image.clone(),
  };
  if let Some(background) = background {
    remove_background(&mut image, background);
  }
  image
}

/// Makes the pixels similar to the background color fully transparent.
fn remove_background(image: &mut RgbaImage, background: BackgroundOptions) {
  let (red, green, blue) = background.color;
  let target = srgb8_to_oklab_single(red, green, blue);
  let threshold = background.tolerance.clamp(0.0, 1.0) * MAX_BACKGROUND_DISTANCE;
  let threshold_sq = threshold * threshold;

  let (width, height) = image.dimensions();
  let is_background: Vec<bool> = image
    .pixels()
    .map(|p| p[3] < ALPHA_THRESHOLD || srgb8_to_oklab_single(p[0], p[1], p[2]).distance_squared(target) <= threshold_sq)
    .collect();

  let remove: Vec<bool> = if background.contiguous {
    // Flood fill from the image edges through the background pixels.
    let (w, h) = (width as usize, height as usize);
    debug_assert!(w > 0 && h > 0);
    let mut visited = vec![false; w * h];
    let mut stack: Vec<usize> = Vec::new();
    let seed = |i: usize, visited: &mut Vec<bool>, stack: &mut Vec<usize>| {
      if is_background[i] && !visited[i] {
        visited[i] = true;
        stack.push(i);
      }
    };
    for x in 0..w {
      seed(x, &mut visited, &mut stack);
      seed((h - 1) * w + x, &mut visited, &mut stack);
    }
    for y in 0..h {
      seed(y * w, &mut visited, &mut stack);
      seed(y * w + w - 1, &mut visited, &mut stack);
    }
    while let Some(i) = stack.pop() {
      let (col, row) = (i % w, i / w);
      if col > 0 {
        seed(i - 1, &mut visited, &mut stack);
      }
      if col + 1 < w {
        seed(i + 1, &mut visited, &mut stack);
      }
      if row > 0 {
        seed(i - w, &mut visited, &mut stack);
      }
      if row + 1 < h {
        seed(i + w, &mut visited, &mut stack);
      }
    }
    visited
  } else {
    is_background
  };

  for (pixel, remove) in image.pixels_mut().zip(remove) {
    if remove {
      pixel[3] = 0;
    }
  }
}

fn srgb8_to_oklab_single(r: u8, g: u8, b: u8) -> Oklab {
  Oklab::from_color(Srgb::new(r, g, b).into_format::<f32>().into_linear())
}

/// Resizes the image to the pattern size.
/// Colors are premultiplied by alpha so that transparent pixels do not bleed into visible ones.
fn resize_image(image: &RgbaImage, (width, height): (u16, u16)) -> RgbaImage {
  let has_transparency = image.pixels().any(|p| p[3] < u8::MAX);
  if !has_transparency {
    return image::imageops::resize(
      image,
      width as u32,
      height as u32,
      image::imageops::FilterType::Lanczos3,
    );
  }

  let mut premultiplied = image.clone();
  for p in premultiplied.pixels_mut() {
    let a = u16::from(p[3]);
    for c in 0..3 {
      p[c] = ((u16::from(p[c]) * a + 127) / 255) as u8;
    }
  }
  let mut resized = image::imageops::resize(
    &premultiplied,
    width as u32,
    height as u32,
    image::imageops::FilterType::Lanczos3,
  );
  for p in resized.pixels_mut() {
    let a = u16::from(p[3]);
    for c in 0..3 {
      if let Some(value) = (u16::from(p[c]) * 255 + a / 2).checked_div(a) {
        p[c] = value.min(255) as u8;
      }
    }
  }
  resized
}

/// Applies the brightness, contrast and saturation adjustments. The alpha channel is kept as is.
fn adjust_image(image: &RgbaImage, adjustments: AdjustmentOptions) -> RgbaImage {
  let factor = |value: f32| 1.0 + value.clamp(-1.0, 1.0);
  let brightness = factor(adjustments.brightness);
  let contrast = factor(adjustments.contrast);
  let saturation = factor(adjustments.saturation);

  let mut image = image.clone();
  for p in image.pixels_mut() {
    let [r, g, b] = [p[0], p[1], p[2]].map(|c| {
      let c = (f32::from(c) / 255.0 * brightness).min(1.0);
      (c - 0.5).mul_add(contrast, 0.5).clamp(0.0, 1.0)
    });
    let luma = 0.072f32.mul_add(b, 0.715f32.mul_add(g, 0.213 * r));
    for (channel, c) in [r, g, b].into_iter().enumerate() {
      p[channel] = ((c - luma).mul_add(saturation, luma).clamp(0.0, 1.0) * 255.0).round() as u8;
    }
  }
  image
}

/// Converts a vector of `BrandPaletteItem` to a vector of `(Oklab, BrandPaletteItem)` tuples.
/// Returns `None`, if any color conversion fails.
#[must_use]
fn convert_palette_to_oklab(palette: Vec<BrandPaletteItem>) -> Option<Vec<(Oklab, BrandPaletteItem)>> {
  let thread_colors = palette
    .iter()
    .filter_map(|palitem| Srgb::from_str(&palitem.color).ok())
    .collect::<Vec<Srgb<u8>>>();
  if thread_colors.len() != palette.len() {
    return None;
  }

  let oklab_colors = quantette::color_space::srgb8_to_oklab(&thread_colors);
  Some(oklab_colors.into_iter().zip(palette).collect())
}

/// This function processes the provided image and converts it into the cross-stitch pattern with the specified target palette and options.
/// Transparent pixels become empty cells.
/// The colors of the priority cells get their share of the palette first.
fn convert_image_into_pattern(
  image: &RgbaImage,
  target_palette: &[(Oklab, BrandPaletteItem)],
  options: &ImageImportOptions,
  priority_cells: Option<&[bool]>,
) -> anyhow::Result<Pattern> {
  // Validate input parameters.
  let (width, height) = options.pattern_size;
  anyhow::ensure!(width > 0 && height > 0, "Pattern dimensions must be greater than 0.");
  anyhow::ensure!(
    image.dimensions() == (width as u32, height as u32),
    "The image must be resized to the specified dimensions."
  );

  let palette_size = usize::min(options.palette_size as usize, target_palette.len());
  anyhow::ensure!(palette_size > 0, "Palette size must be greater than 0.");

  let opaque: Vec<bool> = image.pixels().map(|p| p[3] >= ALPHA_THRESHOLD).collect();
  let rgb = DynamicImage::ImageRgba8(image.clone()).to_rgb8();

  // The transparent cells have no color to give priority to.
  let priority_cells: Option<Vec<bool>> = priority_cells
    .map(|cells| cells.iter().zip(&opaque).map(|(&cell, &o)| cell && o).collect())
    .filter(|cells: &Vec<bool>| cells.contains(&true));

  if priority_cells.is_none() && opaque.iter().all(|&o| o) {
    let image = quantette::ImageBuf::try_from(rgb)?;
    let image = quantette::Pipeline::new()
      .palette_size(quantette::PaletteSize::from_usize_clamped(palette_size))
      .quantize_method(options.quantization)
      .ditherer(options.dithering.map(std::convert::Into::into))
      .input_image(image.as_ref())
      .output_oklab_indexed_image();
    return finalize_pattern(width, height, &image, None, target_palette);
  }

  // Build the palette from the visible pixels only.
  let pixels: Vec<Srgb<u8>> = rgb.pixels().map(|p| Srgb::new(p[0], p[1], p[2])).collect();
  let visible = select_pixels(&pixels, &opaque);
  anyhow::ensure!(!visible.is_empty(), "The whole image is transparent.");

  let quant_palette = match (&options.priority, priority_cells) {
    (Some(priority), Some(cells)) => {
      let prioritized = select_pixels(&pixels, &cells);
      let palette_size = palette_size.min(MAX_QUANT_PALETTE_SIZE);
      pick_priority_palette(
        &visible,
        &prioritized,
        priority.share,
        palette_size,
        options.quantization,
        target_palette,
      )?
    }
    _ => pick_palette(&visible, palette_size, options.quantization)?,
  };

  // Fill the transparent pixels with a palette color so they don't skew the dithering of the visible ones.
  let fill = quantette::color_space::oklab_to_srgb8(&quant_palette.as_slice()[..1])[0];
  let pixels: Vec<Srgb<u8>> = pixels
    .into_iter()
    .zip(&opaque)
    .map(|(c, &o)| if o { c } else { fill })
    .collect();
  let image = quantette::ImageBuf::new(width as u32, height as u32, pixels)?;
  let image = quantette::Pipeline::new()
    .palette_size(quant_palette.size())
    .quantize_method(quant_palette)
    .ditherer(options.dithering.map(std::convert::Into::into))
    .input_image(image.as_ref())
    .output_oklab_indexed_image();

  finalize_pattern(width, height, &image, Some(&opaque), target_palette)
}

fn select_pixels(pixels: &[Srgb<u8>], mask: &[bool]) -> Vec<Srgb<u8>> {
  let selected = pixels.iter().zip(mask).filter(|&(_, &selected)| selected);
  selected.map(|(&color, _)| color).collect()
}

/// Picks the colors that represent the pixels best.
fn pick_palette(
  pixels: &[Srgb<u8>],
  palette_size: usize,
  quantization: QuantizationOptions,
) -> anyhow::Result<quantette::PaletteBuf<Oklab>> {
  let palette = quantette::Pipeline::new()
    .palette_size(quantette::PaletteSize::from_usize_clamped(palette_size))
    .quantize_method(quantization)
    .input_slice(pixels)?
    .output_oklab_palette();
  Ok(palette)
}

/// Picks the given share of the palette from the prioritized pixels, and the rest from all visible ones.
///
/// Threads are picked one by one, always the one that improves the result most, instead of clustering the colors:
/// several clusters of similar colors may end up as the same thread, so the share would hardly matter.
fn pick_priority_palette(
  visible: &[Srgb<u8>],
  prioritized: &[Srgb<u8>],
  share: f32,
  palette_size: usize,
  quantization: QuantizationOptions,
  target_palette: &[(Oklab, BrandPaletteItem)],
) -> anyhow::Result<quantette::PaletteBuf<Oklab>> {
  let priority_size = (palette_size as f32 * share.clamp(0.0, 1.0)).round() as usize;
  if priority_size == 0 {
    return pick_palette(visible, palette_size, quantization);
  }

  let threads: Vec<Oklab> = target_palette.iter().map(|&(color, _)| color).collect();
  // In small details another hue is more noticeable than another lightness, so the hue differences count more.
  let mut picked = Vec::with_capacity(palette_size);
  let vivid_threads: Vec<Oklab> = threads
    .iter()
    .map(|&color| scale_chroma(color, PRIORITY_CHROMA))
    .collect();
  let vivid_pixels: Vec<Oklab> = sample_pixels(prioritized, quantization)
    .into_iter()
    .map(|color| scale_chroma(color, PRIORITY_CHROMA))
    .collect();
  pick_threads(&mut picked, &vivid_pixels, priority_size, &vivid_threads);
  for color in &mut picked {
    *color = scale_chroma(*color, PRIORITY_CHROMA.recip());
  }

  if priority_size < palette_size {
    // If the areas need fewer threads than their share, the spare ones go to the rest of the image.
    pick_threads(
      &mut picked,
      &sample_pixels(visible, quantization),
      palette_size,
      &threads,
    );
  }
  quantette::PaletteBuf::new(picked).map_err(|_| anyhow::anyhow!("Failed to pick the palette."))
}

fn scale_chroma(color: Oklab, factor: f32) -> Oklab {
  Oklab::new(color.l, color.a * factor, color.b * factor)
}

/// Returns evenly spaced pixels, enough to pick the threads by.
fn sample_pixels(pixels: &[Srgb<u8>], quantization: QuantizationOptions) -> Vec<Oklab> {
  let samples = (pixels.len() as f32 * quantization.sampling_factor) as usize;
  let samples = samples.clamp(MIN_THREAD_SAMPLES, MAX_THREAD_SAMPLES);
  let step = pixels.len().div_ceil(samples).max(1);
  let pixels: Vec<Srgb<u8>> = pixels.iter().copied().step_by(step).collect();
  quantette::color_space::srgb8_to_oklab(&pixels)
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

  let closest = |color: Oklab, colors: &[Oklab]| {
    let distances = colors.iter().map(|other| color.distance_squared(*other)).enumerate();
    distances.min_by(|a, b| a.1.total_cmp(&b.1)).map(|(i, _)| i)
  };

  for _ in 0..MAX_ITERATIONS {
    let mut sums = vec![(Oklab::new(0.0, 0.0, 0.0), 0.0f32); picked.len()];
    for &pixel in pixels {
      if let Some(i) = closest(pixel, picked) {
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
      let Some(thread) = closest(sum / count, threads).map(|i| threads[i]) else {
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

/// Returns the index of the palette color closest to the given one. The palette must not be empty.
fn find_closest_color(color: Oklab, target_palette: &[(Oklab, BrandPaletteItem)]) -> usize {
  let distances = target_palette
    .iter()
    .map(|(palitem_color, _palitem)| color.distance_squared(*palitem_color));
  // This unwrap is safe because the target palette is guaranteed to be non-empty.
  distances.enumerate().min_by(|a, b| a.1.total_cmp(&b.1)).unwrap().0
}

/// Finalizes a pattern by mapping the image to the target palette and creating a pattern object.
fn finalize_pattern(
  width: u16,
  height: u16,
  image: &quantette::IndexedImage<Oklab>,
  opaque: Option<&[bool]>,
  target_palette: &[(Oklab, BrandPaletteItem)],
) -> anyhow::Result<Pattern> {
  // Resolve each quantized palette color to a brand palette item once.
  // Then collapse duplicates into the final pattern palette.
  let mut pattern_palette: Vec<BrandPaletteItem> = Vec::new();
  let mut palitem_to_palindex: HashMap<BrandPaletteItem, u32> = HashMap::new();
  // Only the colors used by visible pixels get into the pattern palette.
  let mut used = vec![false; image.palette().len()];
  for (i, &qidx) in image.indices().iter().enumerate() {
    if opaque.is_none_or(|opaque| opaque[i]) {
      used[qidx as usize] = true;
    }
  }
  let quant_to_palindex: Vec<Option<u32>> = image
    .palette()
    .iter()
    .zip(&used)
    .map(|(quant_color, &used)| {
      if !used {
        return None;
      }
      let (_best_color, best_palitem) = &target_palette[find_closest_color(*quant_color, target_palette)];
      Some(
        *palitem_to_palindex
          .entry(best_palitem.clone())
          .or_insert_with_key(|palitem| {
            let palindex = pattern_palette.len() as u32;
            pattern_palette.push(palitem.clone());
            palindex
          }),
      )
    })
    .collect();

  let width_usize = width as usize;
  let mut fullstitches: Vec<FullStitch> = Vec::with_capacity(image.indices().len());
  for (i, &qidx) in image.indices().iter().enumerate() {
    let Some(palindex) = quant_to_palindex[qidx as usize] else {
      continue;
    };
    if opaque.is_some_and(|opaque| !opaque[i]) {
      continue;
    }
    let x = i % width_usize;
    let y = i / width_usize;
    fullstitches.push(FullStitch {
      x: Coord::new(x as f32)?,
      y: Coord::new(y as f32)?,
      palindex,
      kind: FullStitchKind::Full,
    });
  }

  Ok(Pattern {
    fabric: Fabric {
      width,
      height,
      ..Fabric::default()
    },
    palette: {
      // Convert the palette and sort it for better visualization.
      let mut palette: Palette = pattern_palette.into_iter().map(PaletteItem::from).collect();
      palette.sort_by_brand_and_number();
      palette
    },
    layers: Layers::new_with_layer(Layer {
      fullstitches: Stitches::from_iter(fullstitches),
      ..Layer::default()
    }),
    ..Pattern::default()
  })
}

fn to_js_error(error: impl std::fmt::Display) -> JsError {
  JsError::new(&error.to_string())
}

#[cfg(test)]
#[path = "./session.test.rs"]
mod tests;
