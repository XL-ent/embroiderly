#import "draw.typ": cell-size-for, frame-size-for, render-frames

#let pattern = sys.inputs.at("pattern")

// Output settings edited in the "Settings" panel of the export dialog.
// The app provides them as the `export-settings.json` file.
#let settings = json("export-settings.json")
#let setting(key, default) = settings.at(key, default: default)

#let paper = setting("paper", "a4") // "a4", "us-letter" or "fit" (one page per the whole pattern).
// How the chart is scaled:
// - "fit" (legacy, no longer offered by the app): cells as large as possible, so that a page holds `fit-columns` columns;
// - "percent": `scale` percent of the real size of the stitched pattern for the fabric count;
// - "mm": every cell is `cellSize` millimeters.
#let scale-mode = setting("scaleMode", "percent")
#let fit-to-page = scale-mode == "fit"
#let scale-percent = setting("scale", 150) // 100% = the real size of the stitched pattern.
#let cell-size-mm = setting("cellSize", 2.5)
#let show-color-chart = setting("colorChart", true)
#let show-mono-chart = setting("monoChart", paper != "fit") // The one-page file is in color only by default.
#let overlap = setting("overlap", 3)
// Page margins around the content, in millimeters. Settings of older versions have one `margin` for all sides.
#let margin-of(side) = setting("margin" + side, setting("margin", 25)) * 1mm
#let label-size = setting("labelSize", 8) * 1pt // Size of the grid numbers around the chart; doesn't depend on the scale.
#let grid-numbers = setting("gridNumbers", "contour") // "contour" (outer edge of the pattern) or "frame" (every page).
// Where a chart frame sits on the page: "top-left", "top-center", ..., "center", ..., "bottom-right".
#let placement = setting("placement", "top-left")

// Grid lines: colors are hex strings, widths are millimeters on paper and don't depend on the scale.
#let grid-line(prefix, color, width) = (
  color: rgb("#" + setting(prefix + "Color", color).trim("#")),
  width: setting(prefix + "Width", width) * 1mm,
)
#let grid-lines = (
  minor: grid-line("minorLine", "C8C8C8", 0.1),
  major: grid-line("majorLine", "646464", 0.25),
  center: if setting("centerLines", true) { grid-line("centerLine", "000000", 0.5) } else { none },
  // The outline around the pattern looks the same as the center lines.
  outline: grid-line("centerLine", "000000", 0.5),
)

// The export for SoftGrid Studio: only the chart and the legend, without the cover, the thread use and the pattern details.
// Every page is marked with its role, and the app passes the roles to the studio (see `PdfExporter::page_roles`).
#let studio = setting("studio", false)
#let page-role(role) = if studio { [#metadata(role)<page-role>] }

#let placement-alignment = {
  let (v, h) = if placement == "center" { ("center", "center") } else { placement.split("-") }
  let vertical = (top: top, center: horizon, bottom: bottom).at(v, default: top)
  let horizontal = (left: left, center: center, right: right).at(h, default: left)
  vertical + horizontal
}

#let text-paper = if paper == "fit" { "a4" } else { paper }
#let page-margin = (top: margin-of("Top"), right: margin-of("Right"), bottom: margin-of("Bottom"), left: margin-of("Left"))

// Publishing metadata edited in the "Pattern Information" dialog (SKU, collection, difficulty, materials, notes).
// The app provides it as the `pattern-meta.json` file; empty values mean "not set".
#let meta = json("pattern-meta.json")
#let meta-text(key) = str(meta.at(key, default: "")).trim()
#let meta-level = meta.at("level", default: 0)

#set document(
  title: [#pattern.info.title],
  author: pattern.info.author,
  description: [#pattern.info.description],
  keywords: ("sku", "collection", "set").map(meta-text).filter(value => value != ""),
)

#set page(paper: text-paper, margin: page-margin)
#set text(font: "Fixel", size: 14pt)

// Palette and thread use.
// The app calculates the thread use from the pattern and the settings of the "Floss Usage" window,
// and provides it as the `floss-usage.json` file.
#let floss-usage = json("floss-usage.json")
#let counts = floss-usage.counts

#let symbol-cell(palitem) = {
  if palitem.symbol != none {
    set text(font: palitem.symbol.font)
    palitem.symbol.char
  }
}
#let swatch(palitem) = box(width: 8.5pt, height: 8.5pt, fill: palitem.color, stroke: 0.25pt + black, baseline: 1pt)
#let num(value) = if value == 0 { [] } else { [#calc.round(value, digits: 1)] }

// Thread use by fabric count, in two tables side by side under the legend: meters and yards.
// Each row is keyed by the thread number.
#let heading-size = 10pt // Titles of the tables and of the pattern details; their content is `content-size`.
#let content-size = 9pt
#let heading-text(body) = text(size: heading-size, weight: "bold", body)
#let thread-table(title, key) = {
  // The column of the pattern's own fabric count is bold.
  let header(count) = if count == floss-usage.fabricCount { strong[#count] } else { [#count] }
  table(
    stroke: none,
    inset: (x: 4pt, y: 2pt),
    columns: (auto,) + (1fr,) * counts.len(),
    align: (left,) + (right,) * counts.len(),
    table.header(
      table.cell(colspan: counts.len() + 1, inset: (x: 0pt, y: 4pt), heading-text(title)),
      [*DMC*],
      ..counts.map(header),
    ),
    table.hline(stroke: 0.5pt),
    ..for (palindex, palitem) in pattern.palette.enumerate() {
      let use = floss-usage.colors.at(palindex)
      ([#palitem.number], ..use.byCount.map(u => num(u.at(key))))
    },
  )
}

#let thread-use = {
  set text(size: content-size)
  grid(
    columns: (1fr, 1fr),
    column-gutter: 2em,
    thread-table("Thread Use by Aida count, meters", "meters"), thread-table("Thread Use by Aida count, yards", "yards"),
  )

  // The size of the finished design on each fabric count.
  v(1.5em)
  let size(count, per-inch, unit) = {
    let fmt(stitches) = str(calc.round(stitches / count * per-inch, digits: 1))
    [#fmt(pattern.fabric.width) × #fmt(pattern.fabric.height) #unit]
  }
  block(breakable: false, {
    heading-text[Design Size by Aida count (#pattern.fabric.width × #pattern.fabric.height stitches)]
    v(0.8em, weak: true)
    table(
      stroke: none,
      inset: (x: 10pt, y: 5pt),
      columns: 3,
      table.vline(x: 0, stroke: 0.5pt),
      table.vline(x: 3, stroke: 0.5pt),
      table.hline(stroke: 0.5pt),
      // The row of the pattern's own fabric count is bold.
      ..for count in counts {
        let row = ([Aida #count], size(count, 2.54, "cm"), size(count, 1, "in"))
        if count == floss-usage.fabricCount { row.map(strong) } else { row }
      },
      table.hline(stroke: 0.5pt),
    )
  })
}

// The pattern details from the metadata: shown after the thread use, only the fields that are filled in.
#let level-names = ("Beginner", "Easy", "Intermediate", "Advanced", "Expert")
#let pattern-details = {
  let sku = meta-text("sku")
  let collection = meta-text("collection")
  let set-name = meta-text("set")
  // The difficulty name: the pattern's own one or the usual name of the level.
  let level-label = meta-text("levelLabel")
  if level-label == "" and meta-level > 0 { level-label = level-names.at(meta-level - 1, default: "") }
  let materials = meta-text("materials")
  let contacts = meta-text("contacts")
  // The QR code image is a file next to the metadata (`pattern-qr.png`, ...), if the pattern has one.
  let qr = meta-text("qr")

  let product = (
    if collection != "" { collection },
    if set-name != "" { set-name + " Set" },
    if sku != "" { sku },
  ).filter(value => value != none)
  let level = (
    if level-label != "" { upper(level-label) },
    if meta-level > 0 { "LEVEL " + str(meta-level) + "/5" },
  ).filter(value => value != none)

  let text-details = product.len() + level.len() > 0 or materials != "" or contacts != ""
  if text-details or qr != "" {
    v(1.5em)
    set text(size: content-size)
    set par(spacing: 0.8em)
    grid(
      columns: (1fr, auto),
      column-gutter: 2em,
      {
        if product.len() > 0 { heading-text(product.join(" | ")) + parbreak() }
        if level.len() > 0 {
          v(0.5em)
          heading-text[Difficulty level]
          parbreak()
          level.join(" · ")
          parbreak()
        }
        if materials != "" {
          v(0.5em)
          heading-text[Materials]
          parbreak()
          materials
        }
        if contacts != "" {
          v(0.5em)
          heading-text[Contacts]
          parbreak()
          contacts
        }
      },
      if qr != "" { image(qr, width: 25mm) },
    )
  }
}

// The legend, a copy of Pattern Maker's legend, which Pattern Keeper reads thread numbers from:
// the "Floss Used for Full Stitches:" table with the Symbol, Strands, Type, Number and Color columns,
// set in a monospaced font (Liberation Mono, metrically compatible with Pattern Maker's Courier New)
// at the same positions as in Pattern Maker's charts, after the chart, one row per thread.
// Pattern Keeper parses this layout by columns, so keep the font, sizes and positions as they are.
// Chart symbols must appear only in the chart and in this table.
#let legend-margin = 36pt
#let legend = {
  set page(margin: legend-margin)
  set text(font: "Liberation Mono", size: 10pt, top-edge: "baseline", bottom-edge: "baseline")
  let fabric = pattern.fabric
  let size-cm(stitches) = calc.round(stitches / fabric.count * 2.54, digits: 2)
  let size-in(stitches) = calc.round(stitches / fabric.count, digits: 2)
  // Places `body` with its baseline at `y` points from the top-left corner of the page area.
  let at(x, y, body) = place(top + left, dx: x * 1pt, dy: y * 1pt, body)

  let page-height = if paper == "us-letter" { 11in } else { 297mm }
  let first-row = 118.2
  let row-step = 11.4
  let rows-per-page = calc.floor((page-height - 2 * legend-margin - 4pt - first-row * 1pt) / (row-step * 1pt)) + 1
  let chunks = pattern.palette.chunks(rows-per-page)

  for (chunk-index, chunk) in chunks.enumerate() {
    if chunk-index != 0 { pagebreak() }
    page-role("legend")
    if chunk-index == 0 {
      at(0, 37.44, strong[Fabric:])
      at(53, 37.44)[#fabric.kind #fabric.count, #fabric.name]
      at(53, 48.84)[#{ str(fabric.width) + "w" } X #{ str(fabric.height) + "h" } Stitches]
      at(0, 60.24, strong[Size:])
      at(53, 60.24)[#fabric.count Count, #size-cm(fabric.width)w X #size-cm(fabric.height)h cm / #size-in(fabric.width)w X #size-in(fabric.height)h in]
    }
    at(0, 94.44, strong[Floss Used for Full Stitches:])
    at(16, 105.84, strong[Symbol])
    at(60, 105.84, strong[Strands])
    at(108, 105.84, strong[Type])
    at(140, 105.84, strong[Number])
    at(185, 105.84, strong[Color])
    at(0, 109.5, line(length: 318pt, stroke: 0.6pt))
    for (i, palitem) in chunk.enumerate() {
      let y = first-row + row-step * i
      // The thread color, and the symbol in a cell filled with the thread color.
      at(1.2, y - 6.6, box(width: 8.45pt, height: 8.45pt, fill: palitem.color, stroke: 0.27pt + black))
      at(30.5, y - 6.96, box(width: 8.33pt, height: 8.33pt, fill: palitem.color, stroke: 0.24pt + black, align(
        center + horizon,
        // The bounds of the glyph itself, because symbol fonts place their glyphs at different heights.
        text(size: 8.8pt, top-edge: "bounds", bottom-edge: "bounds", fill: black, symbol-cell(palitem)),
      )))
      at(82, y)[#floss-usage.crossStrands]
      at(107, y)[#palitem.brand]
      at(140, y)[#palitem.number]
      at(185, y)[#palitem.name]
    }
    // The placed content takes no room in the flow: reserve it, so that what follows goes below the table.
    v((first-row + row-step * (chunk.len() - 1) + 4) * 1pt)
  }

  if not studio {
    // The thread use, under the legend, in the usual font.
    v(2em)
    set text(font: "Fixel", top-edge: "cap-height", bottom-edge: "baseline")
    thread-use

    // The pattern details, after the thread use.
    pattern-details
  }
}

// Chart frames.
#let fit-columns = 30 // How many columns a page holds when chart pages are fitted to the paper.

#let chart-frames(color) = {
  // 100% is the real size of the stitched pattern for the fabric count.
  let real-cell-size = 1in / pattern.fabric.count
  let cell-size = if scale-mode == "mm" { cell-size-mm * 1mm } else { real-cell-size * scale-percent / 100 }
  let options = (label-size: label-size, grid-numbers: grid-numbers, grid-lines: grid-lines)

  if paper == "fit" {
    // The whole pattern in a single frame at a fixed scale.
    return render-frames(
      pattern,
      color: color,
      frame-size: (pattern.fabric.width, pattern.fabric.height),
      preserved-overlap: 0,
      cell-size: cell-size,
      ..options,
    )
  }

  // The free area of the page.
  let (width, height) = if paper == "us-letter" { (8.5in, 11in) } else { (210mm, 297mm) }
  let area-width = width - page-margin.left - page-margin.right
  let area-height = height - page-margin.top - page-margin.bottom

  let cell-size = if fit-to-page {
    // Cells as large as possible, so that `fit-columns` columns fill the page width.
    cell-size-for(pattern.fabric, area-width, calc.min(pattern.fabric.width, fit-columns), label-size: label-size)
  } else {
    cell-size
  }

  render-frames(
    pattern,
    color: color,
    frame-size: frame-size-for(
      pattern.fabric,
      area-width,
      area-height,
      cell-size,
      preserved-overlap: overlap,
      label-size: label-size,
    ),
    preserved-overlap: overlap,
    cell-size: cell-size,
    ..options,
  )
}

#let render-chart(color) = context {
  let role = page-role(if color { "chart-color" } else { "chart-bw" })
  if paper == "fit" {
    // The page grows to the size of the chart.
    set page(width: auto, height: auto)
    for frame in chart-frames(color) {
      pagebreak(weak: true)
      role
      frame
    }
  } else {
    let frames = chart-frames(color)
    for frame in frames {
      pagebreak(weak: true)
      role
      block(width: 100%, height: 100%, align(placement-alignment, box(frame)))
    }
  }
}

// The cover: a ready image for the whole first page, picked in the "Pattern Information" dialog.
// The one-page file (for Pattern Keeper) goes without it.
#let cover = meta-text("cover")
#if cover != "" and paper != "fit" and not studio {
  page(margin: 0pt, image(cover, width: 100%, height: 100%, fit: "cover"))
}

// Color pattern frames.
#if show-color-chart { render-chart(true) }

// Monochrome pattern frames.
#if show-mono-chart { render-chart(false) }

// The legend and the thread use, after the chart.
#pagebreak(weak: true)
#legend
