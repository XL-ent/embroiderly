use super::*;

fn whole(size: u32) -> CropOptions {
  CropOptions {
    x: 0,
    y: 0,
    width: size,
    height: size,
  }
}

fn coordinates(area: &[(f32, f32)], crop: CropOptions, size: (u16, u16)) -> Vec<(usize, usize)> {
  let width = size.0 as usize;
  let cells = find_cells_in_area(&[area.to_vec()], crop, size).into_iter();
  cells.map(|i| (i % width, i / width)).collect()
}

/// Sixteen grays and then eight blues, from dark to light.
fn threads() -> Vec<Oklab> {
  let grays = (0..16u8).map(|i| srgb8_to_oklab_single(i * 17, i * 17, i * 17));
  let blues = (0..8u8).map(|i| srgb8_to_oklab_single(i * 20, i * 20, 80 + i * 25));
  grays.chain(blues).collect()
}

const BLUE: (u8, u8, u8) = (80, 80, 180);
const BLUE_THREAD: usize = 20;
/// The left half of an 8x8 image.
const LEFT_HALF: [(f32, f32); 4] = [(0.0, 0.0), (4.0, 0.0), (4.0, 8.0), (0.0, 8.0)];

/// Recolors the left half of an 8x8 image, which gets lighter from top to bottom.
fn recolored(change: impl FnOnce(&mut RecolorOptions)) -> Cells {
  let mut options = RecolorOptions {
    area: vec![LEFT_HALF.to_vec()],
    color: BLUE,
    strength: 1.0,
    shading: 1.0,
    shades: 5,
    palette_only: false,
  };
  change(&mut options);
  let mut cells = gradient();
  recolor(&mut cells, &options, whole(8), (8, 8), &threads());
  cells
}

fn gradient() -> Cells {
  let threads: Vec<usize> = (0..64).map(|i| 4 + i / 8).collect();
  Cells {
    colors: threads.iter().map(|&i| self::threads()[i]).collect(),
    threads: threads.into_iter().map(Some).collect(),
  }
}

/// The threads of the left half from top to bottom.
fn left(cells: &Cells) -> Vec<usize> {
  cells.threads.chunks(8).map(|row| row[0].unwrap()).collect()
}

#[test]
fn recolors_only_the_area() {
  let cells = recolored(|_| {});
  assert!(left(&cells).iter().all(|&thread| thread >= 16));
  for (row, original) in cells.threads.chunks(8).zip(gradient().threads.chunks(8)) {
    assert_eq!(row[4..], original[4..]);
  }
}

#[test]
fn shading_keeps_light_and_shadow() {
  let cells = left(&recolored(|_| {}));
  assert!(
    cells.is_sorted() && cells[0] < BLUE_THREAD && cells[7] > BLUE_THREAD,
    "{cells:?}"
  );
  assert_eq!(left(&recolored(|options| options.shading = 0.0)), [BLUE_THREAD; 8]);
}

#[test]
fn strength_blends_with_the_original_color() {
  assert_eq!(recolored(|options| options.strength = 0.0), gradient());

  let average = |strength: f32| {
    let cells = recolored(|options| options.strength = strength);
    cells.colors.chunks(8).map(|row| row[0].b).sum::<f32>() / 8.0
  };
  assert!(average(0.0) > average(0.3) && average(0.3) > average(0.6) && average(0.6) > average(1.0));
}

#[test]
fn shades_limit_the_number_of_threads() {
  let count = |shades: u32| {
    let mut threads = left(&recolored(|options| options.shades = shades));
    threads.dedup();
    threads.len()
  };
  assert_eq!([count(1), count(2), count(4)], [1, 2, 4]);
  assert_eq!(left(&recolored(|options| options.shades = 1)), [BLUE_THREAD; 8]);
}

#[test]
fn uses_only_the_threads_of_the_pattern() {
  // The only blue is the chosen one.
  let cells = recolored(|options| options.palette_only = true);
  let cells = left(&cells);
  assert!(cells.contains(&BLUE_THREAD));
  assert!(
    cells
      .iter()
      .all(|&thread| (4..12).contains(&thread) || thread == BLUE_THREAD),
    "{cells:?}"
  );
}

#[test]
fn keeps_empty_cells() {
  let mut cells = gradient();
  cells.threads[0] = None;
  let options = RecolorOptions {
    area: vec![LEFT_HALF.to_vec()],
    color: BLUE,
    strength: 1.0,
    shading: 0.0,
    shades: 1,
    palette_only: false,
  };
  recolor(&mut cells, &options, whole(8), (8, 8), &threads());
  assert_eq!(cells.threads[..2], [None, Some(BLUE_THREAD)]);
}

#[test]
fn finds_cells_in_areas() {
  // Each cell is 10x10 pixels.
  let area = [(10.0, 0.0), (30.0, 0.0), (30.0, 10.0), (10.0, 10.0)];
  assert_eq!(coordinates(&area, whole(40), (4, 4)), [(1, 0), (2, 0)]);

  // The area is cut by the crop area.
  let crop = CropOptions {
    x: 20,
    y: 0,
    width: 20,
    height: 20,
  };
  assert_eq!(coordinates(&area, crop, (2, 2)), [(0, 0)]);
  let crop = CropOptions { y: 20, ..crop };
  assert_eq!(coordinates(&area, crop, (2, 2)), []);

  // A triangle.
  let area = [(0.0, 0.0), (40.0, 0.0), (0.0, 40.0)];
  assert_eq!(coordinates(&area, whole(40), (2, 2)).len(), 1);
}

#[test]
fn area_consists_of_several_polygons() {
  let row = |y: f32, from: f32, to: f32| vec![(from, y), (to, y), (to, y + 10.0), (from, y + 10.0)];
  let area = [row(0.0, 0.0, 20.0), row(10.0, 0.0, 10.0), row(10.0, 20.0, 30.0)];
  assert_eq!(find_cells_in_area(&area, whole(40), (4, 4)), [0, 1, 4, 6]);
  // The rows stay adjacent in a larger pattern.
  assert_eq!(find_cells_in_area(&area, whole(40), (12, 12)).len(), 4 * 9);
}

#[test]
fn small_area_takes_the_cell_in_its_middle() {
  let area = [(21.0, 31.0), (23.0, 31.0), (22.0, 33.0)];
  assert_eq!(coordinates(&area, whole(40), (4, 4)), [(2, 3)]);
}
