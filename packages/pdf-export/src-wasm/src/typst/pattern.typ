#import "draw.typ": cell-size-for, frame-size-for, render-frames

#let pattern = sys.inputs.at("pattern")

// Output settings edited in the "Settings" panel of the export dialog.
// The app provides them as the `export-settings.json` file.
#let settings = json("export-settings.json")
#let setting(key, default) = settings.at(key, default: default)

#let paper = setting("paper", "a4") // "a4", "us-letter" or "fit" (one page per the whole pattern).
// How the chart is scaled:
// - "fit": cells as large as possible, so that a page holds `fit-columns` columns;
// - "percent": `scale` percent of the real size of the stitched pattern for the fabric count;
// - "mm": every cell is `cellSize` millimeters.
#let scale-mode = setting("scaleMode", "percent")
#let fit-to-page = scale-mode == "fit"
#let scale-percent = setting("scale", 100) // 100% = the real size of the stitched pattern.
#let cell-size-mm = setting("cellSize", 2.5)
#let show-color-chart = setting("colorChart", true)
#let show-mono-chart = setting("monoChart", true)
#let overlap = setting("overlap", 3)
#let margin-mm = setting("margin", 25) // Page margins around the content, in millimeters.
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

#let placement-alignment = {
  let (v, h) = if placement == "center" { ("center", "center") } else { placement.split("-") }
  let vertical = (top: top, center: horizon, bottom: bottom).at(v, default: top)
  let horizontal = (left: left, center: center, right: right).at(h, default: left)
  vertical + horizontal
}

#let text-paper = if paper == "fit" { "a4" } else { paper }
#let page-margin = margin-mm * 1mm

#set document(
  title: [#pattern.info.title],
  author: pattern.info.author,
  description: [#pattern.info.description],
)

#set page(paper: text-paper, margin: page-margin)
#set text(font: "Fixel", size: 14pt)

// Pattern info.
#table(
  stroke: none,
  columns: 2,
  [*Pattern name:*], [#pattern.info.title],
  [*Designed by:*],
  [
    #pattern.info.author
    #if pattern.info.copyright.len() != 0 [
      © #pattern.info.copyright
    ]
  ],
  [*Fabric:*],
  [
    #pattern.fabric.kind #pattern.fabric.name,
    #{ [#pattern.fabric.width] + [W] } x #{ [#pattern.fabric.height] + [H] } Stitches
  ],
  table.cell(colspan: 2, [*Description:*]),
  table.cell(colspan: 2, [#pattern.info.description]),
)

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
#let swatch(palitem) = box(width: 1.6em, height: 0.9em, fill: palitem.color, stroke: 0.5pt + black, baseline: 0.1em)
#let num(value) = if value == 0 { [] } else { [#calc.round(value, digits: 1)] }
// The column of the pattern's own fabric count is bold.
#let count-header(count, unit) = {
  let label = [Aida #count \ (#unit)]
  if count == floss-usage.fabricCount { strong(label) } else { label }
}

#let thread-table(unit, key, info) = {
  let info-columns = if info { 4 } else { 2 }
  table(
    stroke: none,
    columns: if info { (auto, auto, auto, 1fr) } else { (auto, 1fr) } + (auto,) * counts.len(),
    align: (center,) + (if info { (center, left, left) } else { (left,) }) + (right,) * counts.len(),
    table.header(
      ..if info { ([*Color*], [*Strands*], [*Number*], [*Color Name*]) } else {
        ([*Color*], [*Number*])
      },
      ..counts.map(count => count-header(count, unit)),
    ),
    table.hline(),
    ..for (palindex, palitem) in pattern.palette.enumerate() {
      let use = floss-usage.colors.at(palindex)
      (
        swatch(palitem),
        ..if info { ([#floss-usage.crossStrands],) },
        [#palitem.brand #palitem.number],
        ..if info { ([#palitem.name],) },
        ..use.byCount.map(u => num(u.at(key))),
      )
    },
    table.hline(),
    table.cell(colspan: info-columns, align: left)[*Total*],
    ..floss-usage.total.byCount.map(u => [*#num(u.at(key))*]),
    ..if info {
      (table.cell(colspan: info-columns, align: left)[*Skeins*], ..floss-usage.total.byCount.map(u => [*#u.skeins*]))
    },
  )
}

#let thread-use = [
  #set text(size: 10pt)
  *Thread use, meters.*
  Strands: #floss-usage.crossStrands (cross), #floss-usage.lineStrands (back stitch) · Reserve: #floss-usage.reserve%
  #thread-table("m", "meters", true)

  *Thread use, yards.*
  #thread-table("yd", "yards", false)
]

// Thread use, on the first page (without symbols: they appear only in the chart and the legend).
#thread-use

// The legend, in the same layout as Pattern Maker's, which Pattern Keeper recognizes:
// a "Floss Used for Full Stitches:" table with the Symbol, Strands, Type, Number and Color columns,
// placed after the chart. Chart symbols must appear only in the chart and in this table.
#let legend = [
  #set text(size: 10pt)
  #let fabric = pattern.fabric
  #let size-cm(stitches) = calc.round(stitches / fabric.count * 2.54, digits: 2)
  #table(
    stroke: none,
    columns: 2,
    inset: (x: 0pt, y: 2pt),
    column-gutter: 1.5em,
    [*Fabric:*], [#fabric.kind #fabric.count, #fabric.name],
    [], [#{ str(fabric.width) + "w" } X #{ str(fabric.height) + "h" } Stitches],
    [*Size:*], [#fabric.count Count, #size-cm(fabric.width)w X #size-cm(fabric.height)h cm],
  )

  #v(1em)
  *Floss Used for Full Stitches:*
  #table(
    stroke: none,
    columns: 5,
    inset: (x: 4pt, y: 2pt),
    align: (left + horizon, right + horizon, left + horizon, left + horizon, left + horizon),
    table.header([*Symbol*], [*Strands*], [*Type*], [*Number*], [*Color*]),
    table.hline(stroke: 1pt),
    ..for palitem in pattern.palette {
      (
        [
          #box(width: 8.5pt, height: 8.5pt, fill: palitem.color, stroke: 0.25pt + black, baseline: 1pt)
          #h(1.2em)
          // The symbol on white, so that it's readable for any thread color; the color is in the swatch.
          // No fixed height: the box takes the symbol's baseline, so the symbol is on one line with the row text
          // (Pattern Keeper links a symbol to its thread by the legend row). The empty box is a strut for a blank symbol.
          #box(width: 10pt, fill: white, stroke: 0.25pt + black, outset: (top: 1.5pt, bottom: 2.5pt))[
            #box(height: 6.5pt)#h(1fr)#text(size: 9pt, symbol-cell(palitem))#h(1fr)
          ]
        ],
        [#floss-usage.crossStrands],
        [#palitem.brand],
        [#palitem.number],
        [#palitem.name],
      )
    },
  )
]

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
  let area-width = width - 2 * page-margin
  let area-height = height - 2 * page-margin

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
  if paper == "fit" {
    // The page grows to the size of the chart.
    set page(width: auto, height: auto)
    for frame in chart-frames(color) {
      pagebreak(weak: true)
      frame
    }
  } else {
    let frames = chart-frames(color)
    for frame in frames {
      pagebreak(weak: true)
      block(width: 100%, height: 100%, align(placement-alignment, box(frame)))
    }
  }
}

// Color pattern frames.
#if show-color-chart { render-chart(true) }

// Monochrome pattern frames.
#if show-mono-chart { render-chart(false) }

// The legend, after the chart.
#pagebreak(weak: true)
#legend
