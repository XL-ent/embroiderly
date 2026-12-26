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
    recolors: Vec::new(),
  }
}

fn convert(image: &RgbaImage, options: &ImageImportOptions) -> anyhow::Result<Pattern> {
  let cells = convert_image(image, &palette(), options)?;
  create_pattern(&cells, options.pattern_size, &palette())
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
  let pattern = convert(&image, &options).unwrap();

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
  let pattern = convert(&resize_image(&prepared, (20, 20)), &options).unwrap();
  assert_eq!(stitches(&pattern), 100);

  let background = BackgroundOptions {
    contiguous: false,
    ..background
  };
  options.background = Some(background);
  let prepared = prepare_image(&source, None, Some(background));
  let pattern = convert(&resize_image(&prepared, (20, 20)), &options).unwrap();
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

  let pattern = convert(&resize_image(&image, (10, 10)), &options).unwrap();
  assert_eq!(stitches(&pattern), 100);
  assert_eq!(pattern.palette.len(), 1);
}

#[test]
fn fully_transparent_image_is_an_error() {
  let image = RgbaImage::from_pixel(4, 4, image::Rgba([0, 0, 0, 0]));
  assert!(convert(&image, &options((4, 4))).is_err());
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

#[test]
fn session_recolors_areas() {
  let mut bytes = std::io::Cursor::new(Vec::new());
  image().write_to(&mut bytes, image::ImageFormat::Png).unwrap();
  let mut session = ImageImportSession::new(bytes.get_ref()).unwrap();
  let palette: Vec<BrandPaletteItem> = palette().into_iter().map(|(_, item)| item).collect();

  let mut colors = |recolors| {
    let options = ImageImportOptions {
      recolors,
      ..options((20, 20))
    };
    let bytes = session
      .get_preview(&borsh::to_vec(&palette).unwrap(), &borsh::to_vec(&options).unwrap())
      .unwrap();
    let project: EmbroiderlyProject = borsh::from_slice(&bytes).unwrap();
    let mut colors: Vec<String> = project.pattern.palette.iter().map(|item| item.color.clone()).collect();
    colors.sort();
    colors
  };
  let blue = RecolorOptions {
    area: vec![vec![(4.0, 4.0), (16.0, 4.0), (16.0, 16.0), (4.0, 16.0)]],
    color: (0, 0, 255),
    strength: 1.0,
    shading: 0.0,
    shades: 1,
    palette_only: false,
  };
  assert_eq!(colors(Vec::new()), ["FF0000", "FFFFFF"]);
  // The replaced thread leaves the palette.
  assert_eq!(colors(vec![blue]), ["0000FF", "FFFFFF"]);
  // The recoloring doesn't leak into the next request.
  assert_eq!(colors(Vec::new()), ["FF0000", "FFFFFF"]);
}
