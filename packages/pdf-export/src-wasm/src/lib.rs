use anyhow::Result;
use embroiderly_pattern::{EmbroiderlyProject, PdfAsset};
use indexmap::IndexMap;
use typst::foundations::{Bytes, Dict, Label, Selector, Value};
use typst::introspection::{Introspector as _, MetadataElem};
use typst::syntax::FileId;
use typst::text::{Font, FontBook};
use typst::utils::{LazyHash, PicoStr};
use typst::{Library, LibraryExt as _};
use typst_layout::PagedDocument;
use wasm_bindgen::prelude::*;

mod conversion;
mod path;
mod stitch_counts;
mod symbol_fonts;
mod world;

#[cfg(test)]
#[path = "lib.test.rs"]
mod tests;

#[wasm_bindgen]
pub struct PdfExporter {
  files: IndexMap<FileId, Bytes>,
  fonts: IndexMap<FileId, Font>,

  font_book: LazyHash<FontBook>,
  library: LazyHash<Library>,

  /// The font families of the palette symbols (lowercase), whose fonts are embedded completely for Pattern Keeper.
  symbol_font_families: Vec<String>,

  /// The palette in the order of the legend, with the stitches of the chart counted.
  color_usage: Vec<stitch_counts::ColorUsage>,

  doc: Option<PagedDocument>,
}

#[wasm_bindgen]
impl PdfExporter {
  #[wasm_bindgen(constructor)]
  pub fn new(embproj: &[u8], files: &[u8], fonts: &[u8]) -> Result<Self, JsError> {
    let embproj = borsh::from_slice(embproj).map_err(|e| JsError::new(&e.to_string()))?;
    let files: Vec<PdfAsset> = borsh::from_slice(files).map_err(|e| JsError::new(&e.to_string()))?;
    let fonts: Vec<PdfAsset> = borsh::from_slice(fonts).map_err(|e| JsError::new(&e.to_string()))?;
    Ok(Self::init(embproj, files, fonts))
  }

  #[wasm_bindgen(js_name = "addFiles")]
  pub fn add_files(&mut self, files: &[u8]) -> Result<(), JsError> {
    let files: Vec<PdfAsset> = borsh::from_slice(files).map_err(|e| JsError::new(&e.to_string()))?;
    self.add_files_impl(files);
    Ok(())
  }

  #[wasm_bindgen(js_name = "removeFile")]
  pub fn remove_file(&mut self, file_name: String) {
    self.remove_file_impl(file_name);
  }

  #[wasm_bindgen(js_name = "addFonts")]
  pub fn add_fonts(&mut self, fonts: &[u8]) -> Result<(), JsError> {
    let fonts: Vec<PdfAsset> = borsh::from_slice(fonts).map_err(|e| JsError::new(&e.to_string()))?;
    self.add_fonts_impl(fonts);
    Ok(())
  }

  #[wasm_bindgen(js_name = "removeFont")]
  pub fn remove_font(&mut self, file_name: String) {
    self.remove_font_impl(file_name);
  }

  #[wasm_bindgen(js_name = "compileDocument")]
  pub fn compile_document(&mut self, template: String) -> Result<JsValue, JsError> {
    let CompilationOutput { output, diagnostics } = self.compile_document_impl(template);
    let total_pages = if let Some(doc) = output {
      let total_pages = doc.pages().len();

      self.doc = Some(doc);

      Some(total_pages)
    } else {
      None
    };

    Ok(serde_wasm_bindgen::to_value(&CompilationOutput {
      output: total_pages,
      diagnostics,
    })?)
  }

  #[wasm_bindgen]
  pub fn export(&self) -> Result<JsValue, JsError> {
    Ok(serde_wasm_bindgen::to_value(&self.export_impl())?)
  }

  /// Returns the width and the height of a page of the last compiled document, in typographic points.
  #[wasm_bindgen(js_name = "pageSize")]
  pub fn page_size(&self, page: usize) -> Option<Vec<f64>> {
    let size = self.doc.as_ref()?.pages().get(page)?.frame.size();
    Some(vec![size.x.to_pt(), size.y.to_pt()])
  }

  /// Returns the role of every page of the last compiled document (e.g. `chart-color`, `legend`),
  /// or `null` for the pages the template has not marked with `metadata(role)<page-role>`.
  #[wasm_bindgen(js_name = "pageRoles")]
  pub fn page_roles(&self) -> Result<JsValue, JsError> {
    Ok(serde_wasm_bindgen::to_value(&self.page_roles_impl())?)
  }

  /// Returns the palette in the order of the legend, with the stitches of the chart (i.e. the visible ones) counted.
  #[wasm_bindgen(js_name = "colorUsage")]
  pub fn color_usage(&self) -> Result<JsValue, JsError> {
    Ok(serde_wasm_bindgen::to_value(&self.color_usage)?)
  }

  /// Renders a page of the last compiled document.
  /// `pixel_per_pt` is the resolution of the image (pixels per typographic point); 2 by default.
  /// `transparent` leaves out the background of the page; `false` by default.
  #[wasm_bindgen]
  pub fn preview(&self, page: usize, pixel_per_pt: Option<f32>, transparent: Option<bool>) -> Option<RenderedPage> {
    self.preview_impl(page, pixel_per_pt.unwrap_or(2.0), transparent.unwrap_or(false))
  }
}

impl PdfExporter {
  #[must_use]
  fn init(
    embproj: EmbroiderlyProject,
    files: impl IntoIterator<Item = PdfAsset>,
    fonts: impl IntoIterator<Item = PdfAsset>,
  ) -> Self {
    let files: IndexMap<FileId, Bytes> = files
      .into_iter()
      .map(|PdfAsset { file_name, content }| (path::project_path(file_name), Bytes::new(content)))
      .collect();
    let fonts: IndexMap<FileId, Font> = fonts
      .into_iter()
      .flat_map(|PdfAsset { file_name, content }| {
        Font::iter(Bytes::new(content)).map(move |font| (path::project_path(&file_name), font))
      })
      .collect();

    let font_book = FontBook::from_fonts(fonts.values());
    let mut symbol_font_families: Vec<String> = embproj
      .pattern
      .palette
      .iter()
      .filter_map(|palitem| palitem.symbol.as_ref().map(|symbol| symbol.font.to_lowercase()))
      .collect();
    symbol_font_families.sort();
    symbol_font_families.dedup();
    let color_usage = stitch_counts::count_stitches(&embproj.pattern);
    let library = Library::builder()
      .with_inputs({
        let mut inputs = Dict::new();

        inputs.insert("pattern".into(), conversion::convert_embproj_into_typst_value(embproj));

        inputs
      })
      .build();

    Self {
      files,
      fonts,

      font_book: LazyHash::new(font_book),
      library: LazyHash::new(library),

      symbol_font_families,
      color_usage,

      doc: None,
    }
  }

  fn add_files_impl(&mut self, files: impl IntoIterator<Item = PdfAsset>) {
    self.files.extend(
      files
        .into_iter()
        .map(|PdfAsset { file_name, content }| (path::project_path(file_name), Bytes::new(content))),
    );
  }

  fn remove_file_impl(&mut self, file_name: String) {
    self.files.shift_remove(&path::project_path(file_name));
  }

  fn add_fonts_impl(&mut self, fonts: impl IntoIterator<Item = PdfAsset>) {
    self
      .fonts
      .extend(fonts.into_iter().flat_map(|PdfAsset { file_name, content }| {
        Font::iter(Bytes::new(content)).map(move |font| (path::project_path(&file_name), font))
      }));
    self.font_book = LazyHash::new(FontBook::from_fonts(self.fonts.values()));
  }

  fn remove_font_impl(&mut self, file_name: String) {
    self.fonts.shift_remove(&path::project_path(file_name));
    self.font_book = LazyHash::new(FontBook::from_fonts(self.fonts.values()));
  }

  fn compile_document_impl(&self, template: String) -> CompilationOutput<PagedDocument> {
    let world = world::PdfExportWorld::new(template, &self.files, &self.fonts, &self.font_book, &self.library);
    let typst::diag::Warned {
      output: result,
      warnings,
    } = typst::compile(&world);

    match result {
      Ok(output) => CompilationOutput {
        output: Some(output),
        diagnostics: warnings
          .into_iter()
          .filter_map(|diag| map_diagnostic(&world, diag))
          .collect(),
      },
      Err(errors) => CompilationOutput {
        output: None,
        diagnostics: errors
          .into_iter()
          .chain(warnings)
          .filter_map(|diag| map_diagnostic(&world, diag))
          .collect(),
      },
    }
  }

  /// Embeds the palette symbol fonts completely, so that Pattern Keeper can read the chart symbols.
  /// Falls back to the PDF as exported by Typst if anything goes wrong.
  fn embed_symbol_fonts(&self, pdf: Vec<u8>) -> Vec<u8> {
    let fonts: Vec<symbol_fonts::SymbolFont<'_>> = self
      .fonts
      .values()
      .filter(|font| self.symbol_font_families.contains(&font.info().family.to_lowercase()))
      // Font collections can't be embedded as is.
      .filter(|font| !font.data().as_slice().starts_with(b"ttcf"))
      .filter_map(|font| {
        Some(symbol_fonts::SymbolFont {
          post_script_name: font.post_script_name()?,
          data: font.data().as_slice(),
        })
      })
      .collect();

    match symbol_fonts::embed_symbol_fonts(pdf.clone(), &fonts) {
      Ok(result) => result,
      Err(_) => pdf,
    }
  }

  fn export_impl(&self) -> CompilationOutput<Vec<u8>> {
    if self.doc.is_none() {
      return CompilationOutput {
        output: None,
        diagnostics: Vec::new(),
      };
    }

    let result = typst_pdf::pdf(
      self.doc.as_ref().unwrap(),
      &typst_pdf::PdfOptions {
        creator: typst::foundations::Smart::Custom(Some(format!("Embroiderly {}", env!("CARGO_PKG_VERSION")))),
        // Pattern Keeper reads PDF 1.7 patterns well (e.g., the ones from Pattern Maker).
        standards: typst_pdf::PdfStandards::new(&[typst_pdf::PdfStandard::V_1_7])
          .expect("PDF v1.7 can't conflict, as it is the only specified PDF standard."),
        ..Default::default()
      },
    );
    match result {
      Ok(buf) => CompilationOutput {
        output: Some(self.embed_symbol_fonts(buf)),
        diagnostics: Vec::new(),
      },

      // Currently, we don't handle PDF diagnostics, as we don't know what can go wrong and how to display them on the interface.
      Err(_errors) => CompilationOutput {
        output: None,
        diagnostics: Vec::new(),
      },
    }
  }

  fn page_roles_impl(&self) -> Vec<Option<String>> {
    let Some(doc) = &self.doc else { return Vec::new() };
    let mut roles = vec![None; doc.pages().len()];

    let label = Label::new(PicoStr::intern("page-role")).expect("The label is not empty");
    let introspector = doc.introspector();
    for marker in introspector.query(&Selector::Label(label)) {
      let page = marker.location().and_then(|location| introspector.page(location));
      if let Some(page) = page
        && let Some(metadata) = marker.to_packed::<MetadataElem>()
        && let Value::Str(role) = &metadata.value
        && let Some(slot) = roles.get_mut(page.get() - 1)
      {
        *slot = Some(role.to_string());
      }
    }
    roles
  }

  fn preview_impl(&self, page: usize, pixel_per_pt: f32, transparent: bool) -> Option<RenderedPage> {
    let page = self.doc.as_ref()?.pages().get(page)?;
    let page = if transparent {
      // Raster images get a white background unless the page explicitly has none.
      let mut page = page.clone();
      page.fill = typst::foundations::Smart::Custom(None);
      std::borrow::Cow::Owned(page)
    } else {
      std::borrow::Cow::Borrowed(page)
    };

    let options = typst_render::RenderOptions {
      pixel_per_pt: typst::utils::Scalar::new(f64::from(pixel_per_pt.clamp(0.25, 16.0))),
      ..Default::default()
    };
    let pixmap = typst_render::render(&page, &options);

    Some(RenderedPage {
      width: pixmap.width(),
      height: pixmap.height(),

      // In tests, return the encoded PNG to inspect the result.
      #[cfg(test)]
      buffer: pixmap.encode_png().unwrap(),

      // In production, return raw buffer to display it on the canvas.
      #[cfg(not(test))]
      buffer: pixmap.take_demultiplied(), // `ImageData` expects straight alpha.
    })
  }
}

#[wasm_bindgen]
pub struct RenderedPage {
  buffer: Vec<u8>,

  pub width: u32,
  pub height: u32,
}

#[wasm_bindgen]
impl RenderedPage {
  #[allow(clippy::must_use_candidate, clippy::missing_const_for_fn)]
  #[wasm_bindgen(getter)]
  pub fn ptr(&self) -> *const u8 {
    self.buffer.as_ptr()
  }

  #[allow(
    clippy::must_use_candidate,
    clippy::missing_const_for_fn,
    clippy::len_without_is_empty
  )]
  #[wasm_bindgen(getter)]
  pub fn len(&self) -> usize {
    self.buffer.len()
  }
}

#[derive(Debug, serde::Serialize)]
pub struct CompilationOutput<T> {
  output: Option<T>,
  diagnostics: Vec<Diagnostic>,
}

#[derive(Debug, serde::Serialize)]
pub struct Diagnostic {
  from: usize,
  to: usize,
  severity: DiagnosticSeverity,
  message: String,
}

#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum DiagnosticSeverity {
  Error,
  Warning,
}

impl From<typst::diag::Severity> for DiagnosticSeverity {
  fn from(value: typst::diag::Severity) -> Self {
    match value {
      typst::diag::Severity::Error => Self::Error,
      typst::diag::Severity::Warning => Self::Warning,
    }
  }
}

fn map_diagnostic(world: &world::PdfExportWorld, diag: typst::diag::SourceDiagnostic) -> Option<Diagnostic> {
  let std::ops::Range { start, end } = typst::WorldExt::range(&world, diag.span)?;
  Some(Diagnostic {
    from: start,
    to: end,
    severity: diag.severity.into(),
    message: diag.message.to_string(),
  })
}
