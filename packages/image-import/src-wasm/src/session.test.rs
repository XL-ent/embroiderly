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
  let pattern = convert_image_into_pattern(&image, &palette(), options).unwrap();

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
  let pattern = convert_image_into_pattern(&resize_image(&prepared, (20, 20)), &palette(), options).unwrap();
  assert_eq!(stitches(&pattern), 100);

  let background = BackgroundOptions {
    contiguous: false,
    ..background
  };
  options.background = Some(background);
  let prepared = prepare_image(&source, None, Some(background));
  let pattern = convert_image_into_pattern(&resize_image(&prepared, (20, 20)), &palette(), options).unwrap();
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

  let pattern = convert_image_into_pattern(&resize_image(&image, (10, 10)), &palette(), options).unwrap();
  assert_eq!(stitches(&pattern), 100);
  assert_eq!(pattern.palette.len(), 1);
}

#[test]
fn fully_transparent_image_is_an_error() {
  let image = RgbaImage::from_pixel(4, 4, image::Rgba([0, 0, 0, 0]));
  assert!(convert_image_into_pattern(&image, &palette(), options((4, 4))).is_err());
}
