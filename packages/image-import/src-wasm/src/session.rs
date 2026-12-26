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

use crate::recolor::{Cells, RecolorOptions, find_closest, recolor};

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
  /// The areas to recolor in the converted image, in order.
  pub recolors: Vec<RecolorOptions>,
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

/// The Oklab distance that corresponds to the 100% background tolerance.
const MAX_BACKGROUND_DISTANCE: f32 = 0.3;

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
  /// The last converted image before recoloring, along with the palette and the options it was made with.
  converted: Option<(Vec<u8>, ImageImportOptions, Cells)>,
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
      converted: None,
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
    let mut options: ImageImportOptions = borsh::from_slice(options_bytes).map_err(to_js_error)?;
    let pattern_size = options.pattern_size;

    let recolors = std::mem::take(&mut options.recolors);
    let palette = convert_palette_to_oklab(palette).ok_or_else(|| JsError::new("Failed to process target palette"))?;

    // Recoloring is adjusted with a live preview, so the image is converted again only if something else changes.
    let cached = matches!(&self.converted, Some((p, o, _)) if p == palette_bytes && *o == options);
    if !cached {
      let image = self.ensure_image(&options);
      let image = match options.adjustments {
        Some(adjustments) => Cow::Owned(adjust_image(image, adjustments)),
        None => Cow::Borrowed(image),
      };
      let cells = convert_image(&image, &palette, &options).map_err(to_js_error)?;
      self.converted = Some((palette_bytes.to_vec(), options.clone(), cells));
    }
    // This unwrap is safe because the converted image has just been ensured.
    let mut cells = self.converted.as_ref().unwrap().2.clone();

    let colors: Vec<Oklab> = palette.iter().map(|&(color, _)| color).collect();
    let crop = clamp_crop(&self.image, options.crop);
    for options in &recolors {
      recolor(&mut cells, options, crop, pattern_size, &colors);
    }
    let pattern = create_pattern(&cells, pattern_size, &palette).map_err(to_js_error)?;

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

pub fn srgb8_to_oklab_single(r: u8, g: u8, b: u8) -> Oklab {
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

/// Reduces the colors of the image and matches them to the threads of the target palette.
/// Transparent pixels become empty cells.
fn convert_image(
  image: &RgbaImage,
  target_palette: &[(Oklab, BrandPaletteItem)],
  options: &ImageImportOptions,
) -> anyhow::Result<Cells> {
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
  let pixels: Vec<Srgb<u8>> = rgb.pixels().map(|p| Srgb::new(p[0], p[1], p[2])).collect();
  let colors = quantette::color_space::srgb8_to_oklab(&pixels);

  if opaque.iter().all(|&o| o) {
    let image = quantette::ImageBuf::try_from(rgb)?;
    let image = quantette::Pipeline::new()
      .palette_size(quantette::PaletteSize::from_usize_clamped(palette_size))
      .quantize_method(options.quantization)
      .ditherer(options.dithering.map(std::convert::Into::into))
      .input_image(image.as_ref())
      .output_oklab_indexed_image();
    return Ok(match_threads(&image, colors, &opaque, target_palette));
  }

  // Build the palette from the visible pixels only.
  let visible: Vec<Srgb<u8>> = pixels
    .iter()
    .zip(&opaque)
    .filter(|&(_, &o)| o)
    .map(|(&c, _)| c)
    .collect();
  anyhow::ensure!(!visible.is_empty(), "The whole image is transparent.");

  let quant_palette = quantette::Pipeline::new()
    .palette_size(quantette::PaletteSize::from_usize_clamped(palette_size))
    .quantize_method(options.quantization)
    .input_slice(&visible)?
    .output_oklab_palette();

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

  Ok(match_threads(&image, colors, &opaque, target_palette))
}

/// Matches the colors of the quantized image to the threads of the target palette.
fn match_threads(
  image: &quantette::IndexedImage<Oklab>,
  colors: Vec<Oklab>,
  opaque: &[bool],
  target_palette: &[(Oklab, BrandPaletteItem)],
) -> Cells {
  let target_colors: Vec<Oklab> = target_palette.iter().map(|&(color, _)| color).collect();
  // Resolve each quantized palette color once.
  let quant_to_thread: Vec<Option<usize>> = image
    .palette()
    .iter()
    .map(|&color| find_closest(color, &target_colors))
    .collect();
  let threads = image.indices().iter().zip(opaque);
  Cells {
    threads: threads
      .map(|(&qidx, &opaque)| if opaque { quant_to_thread[qidx as usize] } else { None })
      .collect(),
    colors,
  }
}

/// Creates a pattern of the converted image. Only the used threads get into its palette.
fn create_pattern(
  cells: &Cells,
  (width, height): (u16, u16),
  target_palette: &[(Oklab, BrandPaletteItem)],
) -> anyhow::Result<Pattern> {
  let mut pattern_palette: Vec<BrandPaletteItem> = Vec::new();
  let mut thread_to_palindex: HashMap<usize, u32> = HashMap::new();
  let mut fullstitches: Vec<FullStitch> = Vec::with_capacity(cells.threads.len());
  for (i, thread) in cells.threads.iter().enumerate() {
    let Some(thread) = *thread else { continue };
    let palindex = *thread_to_palindex.entry(thread).or_insert_with(|| {
      pattern_palette.push(target_palette[thread].1.clone());
      pattern_palette.len() as u32 - 1
    });
    fullstitches.push(FullStitch {
      x: Coord::new((i % width as usize) as f32)?,
      y: Coord::new((i / width as usize) as f32)?,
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
