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

// Palette.
#table(
  stroke: none,
  columns: 5,
  align: (center, center, left, left, left),
  table.header[*Symbol*][*Color*][*Brand*][*Number*][*Color Name*],
  table.hline(),
  ..for palitem in pattern.palette {
    (
      [
        #if palitem.symbol != none {
          set text(font: palitem.symbol.font)
          set align(center)
          palitem.symbol.char
        }
      ],
      box(width: 1.6em, height: 0.9em, fill: palitem.color, stroke: 0.5pt + black, baseline: 0.1em),
      [#palitem.brand],
      [#palitem.number],
      [#palitem.name],
    )
  },
)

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

// Thread use.
// The app calculates it from the pattern and the settings of the "Floss Usage" window,
// and provides it as the `floss-usage.json` file.
#let floss-usage = json("floss-usage.json")

#let symbol-cell(palitem) = {
  if palitem.symbol != none {
    set text(font: palitem.symbol.font)
    palitem.symbol.char
  }
}
#let swatch(palitem) = box(width: 1.6em, height: 0.9em, fill: palitem.color, stroke: 0.5pt + black, baseline: 0.1em)
#let num(value) = if value == 0 { [] } else { [#calc.round(value, digits: 1)] }

#pagebreak(weak: true)
#set page(width: auto, height: auto) if paper == "fit"
#set page(paper: text-paper, margin: page-margin) if paper != "fit"
#set text(size: 10pt)

#heading(level: 2)[Thread Use]
Fabric: #pattern.fabric.kind #floss-usage.fabricCount ct ·
Strands: #floss-usage.crossStrands (cross), #floss-usage.lineStrands (back stitch) ·
Reserve: #floss-usage.reserve%

#table(
  stroke: none,
  columns: (auto, auto, auto, auto, 1fr, auto, auto, auto),
  align: (center, center, center, left, left, right, right, right),
  table.header[*Symbol*][*Color*][*Strands*][*Number*][*Color Name*][*Thread Use* \ *(m)*][*Thread Use* \ *(yd)*][*Skeins*],
  table.hline(),
  ..for (palindex, palitem) in pattern.palette.enumerate() {
    let use = floss-usage.colors.at(palindex)
    (
      symbol-cell(palitem),
      swatch(palitem),
      [#floss-usage.crossStrands],
      [#palitem.brand #palitem.number],
      [#palitem.name],
      num(use.meters),
      num(use.yards),
      num(use.skeins),
    )
  },
  table.hline(),
  [], [], [], [*Total*], [], [*#num(floss-usage.total.meters)*], [*#num(floss-usage.total.yards)*], [*#num(floss-usage.total.skeins)*],
)

// A separate page, so that it can be left out of the printed pattern or put into a listing.
#pagebreak()
#heading(level: 2)[Thread Use by Fabric Count]
Thread length in meters / yards for Aida of every count.

#let count-columns = floss-usage.counts.len()
#table(
  stroke: none,
  columns: 3 + count-columns,
  align: (center, center, left) + (right,) * count-columns,
  table.header(
    [*Symbol*], [*Color*], [*Number*],
    ..floss-usage.counts.map(count => [*Aida #count* \ m / yd]),
  ),
  table.hline(),
  ..for (palindex, palitem) in pattern.palette.enumerate() {
    let use = floss-usage.colors.at(palindex)
    (
      symbol-cell(palitem),
      swatch(palitem),
      [#palitem.brand #palitem.number],
      ..use.byCount.map(u => if u.meters == 0 { [] } else { [#num(u.meters) / #num(u.yards)] }),
    )
  },
  table.hline(),
  [], [], [*Total*], ..floss-usage.total.byCount.map(u => [*#num(u.meters) / #num(u.yards)*]),
  [], [], [*Skeins*], ..floss-usage.total.byCount.map(u => [*#u.skeins*]),
)
