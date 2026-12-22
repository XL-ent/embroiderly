use super::*;

fn load_pattern() -> EmbroiderlyProject {
  let file_path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../app/public/demo/Piggies.oxs");
  embroiderly_parsers::oxs::parse_pattern(&std::fs::read(file_path).unwrap()).unwrap()
}

fn load_fixel_normal_font() -> PdfAsset {
  let file_path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../app/public/fonts/FixelVariable.ttf");
  PdfAsset {
    file_name: file_path.file_name().unwrap().to_string_lossy().to_string(),
    content: std::fs::read(file_path).unwrap(),
  }
}

fn load_fixel_italic_font() -> PdfAsset {
  let file_path =
    std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../app/public/fonts/FixelVariableItalic.ttf");
  PdfAsset {
    file_name: file_path.file_name().unwrap().to_string_lossy().to_string(),
    content: std::fs::read(file_path).unwrap(),
  }
}

fn load_liberation_mono_fonts() -> Vec<PdfAsset> {
  ["LiberationMono-Regular.ttf", "LiberationMono-Bold.ttf"]
    .into_iter()
    .map(|name| {
      let file_path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../app/public/fonts")
        .join(name);
      PdfAsset {
        file_name: name.to_string(),
        content: std::fs::read(file_path).unwrap(),
      }
    })
    .collect()
}

fn load_ursasoftware_font() -> PdfAsset {
  let file_path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../app/public/symbols/Ursasoftware.ttf");
  PdfAsset {
    file_name: file_path.file_name().unwrap().to_string_lossy().to_string(),
    content: std::fs::read(file_path).unwrap(),
  }
}

/// The default template expects the output settings to be provided as a file.
/// Output settings for the snapshot tests: the defaults, except that the chart is fitted to the page,
/// so that the pattern spans several pages.
fn default_output_settings() -> PdfAsset {
  PdfAsset {
    file_name: String::from("export-settings.json"),
    content: br#"{"scaleMode":"fit"}"#.to_vec(),
  }
}

/// The default template expects the thread use to be provided as a file, see `floss-usage.json` in the app.
fn floss_usage(pattern: &EmbroiderlyProject) -> PdfAsset {
  let palette_size = pattern.pattern.palette.len();
  let by_count = vec![r#"{"meters":1.5,"yards":1.6,"skeins":1}"#; 5].join(",");
  let color = format!(r#"{{"meters":1.5,"yards":1.6,"skeins":1,"byCount":[{by_count}]}}"#);
  let colors = vec![color.clone(); palette_size].join(",");
  let content = format!(
    r#"{{"fabricCount":14,"crossStrands":2,"lineStrands":1,"reserve":16,"counts":[11,14,16,18,20],"colors":[{colors}],"total":{color}}}"#
  );
  PdfAsset {
    file_name: String::from("floss-usage.json"),
    content: content.into_bytes(),
  }
}

/// The default template expects the pattern metadata to be provided as a file, see `pattern-meta.json` in the app.
fn pattern_meta(content: &str) -> PdfAsset {
  PdfAsset {
    file_name: String::from("pattern-meta.json"),
    content: content.as_bytes().to_vec(),
  }
}

#[test]
fn renders_pattern_meta() {
  let pattern = load_pattern();
  let meta = r#"{"sku":"SG04-CR_WC-D","collection":"Farm","set":"Piggies","level":2,"levelLabel":"Easy",
    "materials":"Fabric: Aida 14, White\nThreads: DMC","contacts":"softgridcraft.etsy.com\nhello@example.com"}"#;
  let mut exporter = PdfExporter::init(
    pattern.clone(),
    vec![default_output_settings(), floss_usage(&pattern), pattern_meta(meta)],
    vec![
      load_fixel_normal_font(),
      load_fixel_italic_font(),
      load_ursasoftware_font(),
    ]
    .into_iter()
    .chain(load_liberation_mono_fonts())
    .collect::<Vec<_>>(),
  );

  let CompilationOutput { output, diagnostics } =
    exporter.compile_document_impl(include_str!("./typst/pattern.typ").to_string());

  assert!(diagnostics.is_empty(), "{diagnostics:?}");
  assert!(output.is_some_and(|doc| doc.pages().len() == 13));
}

#[test]
fn adds_files() {
  let mut exporter = PdfExporter::init(load_pattern(), vec![], vec![]);

  assert_eq!(exporter.files.len(), 0);
  assert_eq!(exporter.fonts.len(), 0);

  exporter.add_files_impl(vec![load_fixel_normal_font(), load_fixel_italic_font()]);

  assert_eq!(exporter.files.len(), 2);
  assert_eq!(exporter.fonts.len(), 0);
}

#[test]
fn removes_file() {
  let mut exporter = PdfExporter::init(
    load_pattern(),
    vec![load_ursasoftware_font()],
    vec![load_ursasoftware_font()],
  );

  assert_eq!(exporter.files.len(), 1);
  assert_eq!(exporter.fonts.len(), 1);

  exporter.remove_file_impl("Ursasoftware.ttf".to_string());

  assert_eq!(exporter.files.len(), 0);
  assert_eq!(exporter.fonts.len(), 1);
}

#[test]
fn adds_fonts() {
  let mut exporter = PdfExporter::init(load_pattern(), vec![], vec![]);

  assert_eq!(exporter.files.len(), 0);
  assert_eq!(exporter.fonts.len(), 0);

  exporter.add_fonts_impl(vec![load_fixel_normal_font(), load_fixel_italic_font()]);

  assert_eq!(exporter.files.len(), 0);
  assert_eq!(exporter.fonts.len(), 2);
}

#[test]
fn removes_font() {
  let mut exporter = PdfExporter::init(
    load_pattern(),
    vec![load_ursasoftware_font()],
    vec![load_ursasoftware_font()],
  );

  assert_eq!(exporter.files.len(), 1);
  assert_eq!(exporter.fonts.len(), 1);

  exporter.remove_font_impl("Ursasoftware.ttf".to_string());

  assert_eq!(exporter.files.len(), 1);
  assert_eq!(exporter.fonts.len(), 0);
}

#[test]
fn exports_pattern() {
  let pattern = load_pattern();
  let mut exporter = PdfExporter::init(
    pattern.clone(),
    vec![default_output_settings(), floss_usage(&pattern), pattern_meta("{}")],
    vec![
      load_fixel_normal_font(),
      load_fixel_italic_font(),
      load_ursasoftware_font(),
    ]
    .into_iter()
    .chain(load_liberation_mono_fonts())
    .collect::<Vec<_>>(),
  );

  let CompilationOutput { output, diagnostics } =
    exporter.compile_document_impl(include_str!("./typst/pattern.typ").to_string());

  exporter.doc = output;

  assert!(exporter.doc.as_ref().is_some_and(|doc| doc.pages().len() == 13));
  assert!(diagnostics.is_empty());

  insta::with_settings!(
    {
      snapshot_path => "../testdata/export/",
      prepend_module_to_snapshot => false,
      omit_expression => true
    },
    { insta::assert_binary_snapshot!("piggies.pdf", exporter.export_impl().output.unwrap()); }
  );
}

#[test]
fn previews_pattern() {
  let pattern = load_pattern();
  let mut exporter = PdfExporter::init(
    pattern.clone(),
    vec![default_output_settings(), floss_usage(&pattern), pattern_meta("{}")],
    vec![
      load_fixel_normal_font(),
      load_fixel_italic_font(),
      load_ursasoftware_font(),
    ]
    .into_iter()
    .chain(load_liberation_mono_fonts())
    .collect::<Vec<_>>(),
  );

  let CompilationOutput { output, diagnostics } =
    exporter.compile_document_impl(include_str!("./typst/pattern.typ").to_string());

  exporter.doc = output;

  assert!(exporter.doc.as_ref().is_some_and(|doc| doc.pages().len() == 13));
  assert!(diagnostics.is_empty());

  let mut page = 0;
  loop {
    if let Some(preview) = exporter.preview_impl(page, 2.0, false) {
      insta::with_settings!(
        {
          snapshot_path => "../testdata/preview/",
          snapshot_suffix => format!("{}", page + 1),
          prepend_module_to_snapshot => false,
          omit_expression => true
        },
        { insta::assert_binary_snapshot!("piggies.png", preview.buffer); }
      );
    } else {
      // We have reached the last page of the document.
      break;
    }

    page += 1;
  }
}

#[test]
fn previews_page_without_background() {
  let pattern = load_pattern();
  let mut exporter = PdfExporter::init(pattern, vec![], vec![]);
  exporter.doc = exporter
    .compile_document_impl(String::from(
      "#set page(width: 20pt, height: 10pt, margin: 0pt)\n#rect(width: 10pt, height: 10pt, fill: white)",
    ))
    .output;

  // The alpha of the pixels inside the white rectangle and outside it.
  let alpha = |transparent| {
    let preview = exporter.preview_impl(0, 1.0, transparent).unwrap();
    let image = image::load_from_memory(&preview.buffer).unwrap().to_rgba8();
    (image.get_pixel(5, 5)[3], image.get_pixel(15, 5)[3])
  };
  assert_eq!(alpha(false), (255, 255));
  assert_eq!(alpha(true), (255, 0));
}
