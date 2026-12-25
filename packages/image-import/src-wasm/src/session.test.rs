use super::*;

fn palette() -> Vec<(Oklab, BrandPaletteItem)> {
  let items = [("1", "FFFFFF"), ("2", "FF0000"), ("3", "0000FF")]
    .into_iter()
    .map(|(number, color)| BrandPaletteItem {
      brand: "Test".into(),
      number: number.into(),
      name: number.into(),
      color: color.into(),
      blends: None,
    })
    .collect();
  convert_palette_to_oklab(items).unwrap()
}

/// A white 20x20 image with a red 10x10 square in the middle.
fn image() -> RgbaImage {
  RgbaImage::from_fn(20, 20, |x, y| {
    if (5..15).contains(&x) && (5..15).contains(&y) {
      image::Rgba([255, 0, 0, 255])
    } else {
      image::Rgba([255, 255, 255, 255])
    }
  })
}

fn options(size: (u16, u16)) -> ImageImportOptions {
  ImageImportOptions {
    pattern_size: size,
    palette_size: 3,
    quantization: QuantizationOptions { sampling_factor: 1.0 },
    dithering: None,
    crop: None,
    background: None,
    adjustments: None,
    priority: None,
  }
}

fn stitches(pattern: &Pattern) -> usize {
  pattern.layers.iter().map(|layer| layer.fullstitches.len()).sum()
}

#[test]
fn removes_background() {
  let mut options = options((20, 20));
  options.background = Some(BackgroundOptions {
    color: (255, 255, 255),
    tolerance: 0.1,
    contiguous: true,
  });
  let image = prepare_image(&image(), options.crop, options.background);
  let image = resize_image(&image, options.pattern_size);
  let pattern = convert_image_into_pattern(&image, &palette(), &options, None).unwrap();

  assert_eq!(stitches(&pattern), 100);
  assert_eq!(pattern.palette.len(), 1);
}

#[test]
fn contiguous_background_keeps_enclosed_areas() {
  // A white dot inside the red square must stay when only the edge-connected background is removed.
  let mut source = image();
  source.put_pixel(10, 10, image::Rgba([255, 255, 255, 255]));

  let mut options = options((20, 20));
  let background = BackgroundOptions {
    color: (255, 255, 255),
    tolerance: 0.1,
    contiguous: true,
  };
  options.background = Some(background);
  let prepared = prepare_image(&source, None, Some(background));
  let pattern = convert_image_into_pattern(&resize_image(&prepared, (20, 20)), &palette(), &options, None).unwrap();
  assert_eq!(stitches(&pattern), 100);

  let background = BackgroundOptions {
    contiguous: false,
    ..background
  };
  options.background = Some(background);
  let prepared = prepare_image(&source, None, Some(background));
  let pattern = convert_image_into_pattern(&resize_image(&prepared, (20, 20)), &palette(), &options, None).unwrap();
  assert_eq!(stitches(&pattern), 99);
}

#[test]
fn crops_image() {
  let mut options = options((10, 10));
  options.crop = Some(CropOptions {
    x: 5,
    y: 5,
    width: 10,
    height: 10,
  });
  let image = prepare_image(&image(), options.crop, None);
  assert_eq!(image.dimensions(), (10, 10));

  let pattern = convert_image_into_pattern(&resize_image(&image, (10, 10)), &palette(), &options, None).unwrap();
  assert_eq!(stitches(&pattern), 100);
  assert_eq!(pattern.palette.len(), 1);
}

#[test]
fn fully_transparent_image_is_an_error() {
  let image = RgbaImage::from_pixel(4, 4, image::Rgba([0, 0, 0, 0]));
  assert!(convert_image_into_pattern(&image, &palette(), &options((4, 4)), None).is_err());
}

fn adjusted(pixel: [u8; 4], brightness: f32, contrast: f32, saturation: f32) -> [u8; 4] {
  let image = RgbaImage::from_pixel(1, 1, image::Rgba(pixel));
  let adjustments = AdjustmentOptions {
    brightness,
    contrast,
    saturation,
  };
  adjust_image(&image, adjustments).get_pixel(0, 0).0
}

#[test]
fn zero_adjustments_change_nothing() {
  assert_eq!(adjusted([10, 120, 230, 40], 0.0, 0.0, 0.0), [10, 120, 230, 40]);
}

#[test]
fn adjusts_brightness_contrast_and_saturation() {
  assert_eq!(adjusted([100, 50, 200, 255], 0.5, 0.0, 0.0), [150, 75, 255, 255]);
  assert_eq!(adjusted([0, 255, 51, 255], 0.0, -0.5, 0.0), [64, 191, 89, 255]);
  // No saturation means gray.
  assert_eq!(adjusted([255, 0, 0, 255], 0.0, 0.0, -1.0), [54, 54, 54, 255]);
}

#[test]
fn session_applies_adjustments() {
  let mut bytes = std::io::Cursor::new(Vec::new());
  image().write_to(&mut bytes, image::ImageFormat::Png).unwrap();
  let mut session = ImageImportSession::new(bytes.get_ref()).unwrap();
  let palette: Vec<BrandPaletteItem> = palette().into_iter().map(|(_, item)| item).collect();

  let mut colors = |adjustments| {
    let options = ImageImportOptions {
      adjustments,
      ..options((20, 20))
    };
    let bytes = session
      .get_preview(&borsh::to_vec(&palette).unwrap(), &borsh::to_vec(&options).unwrap())
      .unwrap();
    let project: EmbroiderlyProject = borsh::from_slice(&bytes).unwrap();
    project.pattern.palette.len()
  };
  assert_eq!(colors(None), 2);
  // The minimum brightness makes everything black.
  let darkest = AdjustmentOptions {
    brightness: -1.0,
    contrast: 0.0,
    saturation: 0.0,
  };
  assert_eq!(colors(Some(darkest)), 1);
  // The adjustments don't leak into the next request.
  assert_eq!(colors(None), 2);
}

/// A gray palette with a few reds, to see which part of the image the colors come from.
fn gradient_palette() -> Vec<(Oklab, BrandPaletteItem)> {
  let grays = (0..16u8).map(|i| format!("{0:02X}{0:02X}{0:02X}", i * 17));
  let reds = (0..8u8).map(|i| format!("{:02X}0000", 95 + i * 20));
  let items = grays.chain(reds).map(|color| BrandPaletteItem {
    brand: "Test".into(),
    number: color.clone(),
    name: color.clone(),
    color,
    blends: None,
  });
  convert_palette_to_oklab(items.collect()).unwrap()
}

/// A gray gradient with a small (4x2) area of eight reds in the corner.
fn gradient_image() -> RgbaImage {
  RgbaImage::from_fn(32, 32, |x, y| {
    if x < 4 && y < 2 {
      image::Rgba([95 + (y * 4 + x) as u8 * 20, 0, 0, 255])
    } else {
      let gray = (x * 8) as u8;
      image::Rgba([gray, gray, gray, 255])
    }
  })
}

const RED_AREA: [(f32, f32); 4] = [(0.0, 0.0), (4.0, 0.0), (4.0, 2.0), (0.0, 2.0)];

fn whole(size: u32) -> CropOptions {
  CropOptions {
    x: 0,
    y: 0,
    width: size,
    height: size,
  }
}

/// Returns the number of red and gray colors in the pattern.
fn count_colors(image: &RgbaImage, share: f32) -> (usize, usize) {
  let priority = PriorityOptions {
    areas: vec![RED_AREA.to_vec()],
    share,
  };
  let cells = find_cells_in_areas(&priority.areas, whole(32), (32, 32));
  let options = ImageImportOptions {
    palette_size: 10,
    priority: Some(priority),
    ..options((32, 32))
  };
  let pattern = convert_image_into_pattern(image, &gradient_palette(), &options, Some(&cells)).unwrap();
  let reds = pattern
    .palette
    .iter()
    .filter(|item| item.color.ends_with("0000") && item.color != "000000")
    .count();
  (reds, pattern.palette.len() - reds)
}

#[test]
fn priority_share_of_palette_comes_from_areas() {
  let image = gradient_image();
  let (few_reds, _) = count_colors(&image, 0.0);
  let (half_reds, half_grays) = count_colors(&image, 0.5);
  let (many_reds, _) = count_colors(&image, 0.8);

  assert!(
    few_reds < half_reds && half_reds < many_reds,
    "{few_reds} {half_reds} {many_reds}"
  );
  assert!(half_reds >= 5 && half_grays >= 3, "{half_reds} {half_grays}");
  assert!(half_reds + half_grays <= 10);

  // The areas have no grays, so the whole image gets reds.
  assert_eq!(count_colors(&image, 1.0).1, 0);
}

#[test]
fn unused_priority_colors_go_to_the_rest_of_the_image() {
  let mut image = gradient_image();
  for (x, y) in (0..2).flat_map(|y| (0..4).map(move |x| (x, y))) {
    image.put_pixel(x, y, image::Rgba([255, 0, 0, 255]));
  }
  // Only one thread is needed for the area, though it could have eight.
  let (reds, grays) = count_colors(&image, 0.8);
  assert_eq!(reds, 1);
  assert!(grays >= 7, "{grays}");
}

#[test]
fn priority_works_with_transparent_pixels() {
  let mut image = gradient_image();
  for y in 0..32 {
    image.put_pixel(0, y, image::Rgba([0, 255, 0, 0]));
  }
  let (reds, grays) = count_colors(&image, 0.5);
  assert!(reds >= 4 && grays >= 3, "{reds} {grays}");
}

fn cells_in_area(area: &[(f32, f32)], crop: CropOptions, size: (u16, u16)) -> Vec<(usize, usize)> {
  let cells = find_cells_in_areas(&[area.to_vec()], crop, size);
  let width = size.0 as usize;
  let selected = cells.iter().enumerate().filter(|&(_, &cell)| cell);
  selected.map(|(i, _)| (i % width, i / width)).collect()
}

#[test]
fn finds_cells_in_areas() {
  // Each cell is 10x10 pixels.
  let area = [(10.0, 0.0), (30.0, 0.0), (30.0, 10.0), (10.0, 10.0)];
  assert_eq!(cells_in_area(&area, whole(40), (4, 4)), [(1, 0), (2, 0)]);

  // The area is cut by the crop area.
  let crop = CropOptions {
    x: 20,
    y: 0,
    width: 20,
    height: 20,
  };
  assert_eq!(cells_in_area(&area, crop, (2, 2)), [(0, 0)]);
  let crop = CropOptions { y: 20, ..crop };
  assert_eq!(cells_in_area(&area, crop, (2, 2)), []);

  // A triangle.
  let area = [(0.0, 0.0), (40.0, 0.0), (0.0, 40.0)];
  assert_eq!(cells_in_area(&area, whole(40), (2, 2)).len(), 1);
}

#[test]
fn small_area_takes_the_cell_in_its_middle() {
  let area = [(21.0, 31.0), (23.0, 31.0), (22.0, 33.0)];
  assert_eq!(cells_in_area(&area, whole(40), (4, 4)), [(2, 3)]);
}

#[test]
fn priority_threads_are_not_repeated() {
  let pixels: Vec<Srgb<u8>> = gradient_image().pixels().map(|p| Srgb::new(p[0], p[1], p[2])).collect();
  // The area has many similar colors, whose averages would end up as the same few threads.
  let area: Vec<Srgb<u8>> = (0..100).map(|i| Srgb::new(150 + i, 0, 0)).collect();
  let quantization = QuantizationOptions { sampling_factor: 1.0 };
  let palette = pick_priority_palette(&pixels, &area, 0.5, 10, quantization, &gradient_palette()).unwrap();

  let threads: std::collections::HashSet<usize> = palette
    .as_slice()
    .iter()
    .map(|&color| find_closest_color(color, &gradient_palette()))
    .collect();
  assert_eq!(threads.len(), 10);
  // The reds follow the grays in the palette.
  assert!(threads.iter().filter(|&&i| i >= 16).count() >= 5);
}

#[test]
fn priority_prefers_hue_to_lightness() {
  // Mostly dark pixels of different lightness and a few blue ones, as a berry in a shadow.
  let area: Vec<Srgb<u8>> = (0..60)
    .map(|i| match i {
      0..15 => Srgb::new(70, 90, 130),
      _ => Srgb::new(i, i, i),
    })
    .collect();
  let colors = ["202020", "3C3C3C", "6A6A6A", "465A82"];
  let items = colors.map(|color| BrandPaletteItem {
    brand: "Test".into(),
    number: color.into(),
    name: color.into(),
    color: color.into(),
    blends: None,
  });
  let threads = convert_palette_to_oklab(items.to_vec()).unwrap();
  let quantization = QuantizationOptions { sampling_factor: 1.0 };
  let palette = pick_priority_palette(&area, &area, 1.0, 2, quantization, &threads).unwrap();
  let picked = palette.as_slice().iter();
  assert!(picked.map(|&color| find_closest_color(color, &threads)).any(|i| i == 3));
}
