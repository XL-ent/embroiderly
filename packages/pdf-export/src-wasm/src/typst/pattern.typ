#import "draw.typ": cell-size-for, frame-size-for, render-frames

#let pattern = sys.inputs.at("pattern")

// Output settings edited in the "Settings" panel of the export dialog.
// The app provides them as the `export-settings.json` file.
#let settings = json("export-settings.json")
#let setting(key, default) = settings.at(key, default: default)

#let paper = setting("paper", "a4") // "a4", "us-letter" or "fit" (one page per the whole pattern).
#let fit-to-page = setting("fitToPage", true) // Scale chart frames to fill the page.
#let scale-percent = setting("scale", 100) // 100% = the real size of the stitched pattern.
#let show-color-chart = setting("colorChart", true)
#let show-mono-chart = setting("monoChart", true)
#let overlap = setting("overlap", 3)
#let margin-mm = setting("margin", 25) // Page margins around the content, in millimeters.
#let label-size = setting("labelSize", 8) * 1pt // Size of the grid numbers around the chart; doesn't depend on the scale.

#let text-paper = if paper == "fit" { "a4" } else { paper }
#let page-margin = margin-mm * 1mm

#set document(
  title: [#pattern.info.title],
  author: pattern.info.author,
  description: [#pattern.info.description],
)

#let page-header = context [
  #set text(10pt)
  Page #counter(page).display("1") #h(1em)
  #emph[#pattern.info.title] #h(1fr) #emph[#pattern.info.author]
]

#set page(paper: text-paper, margin: page-margin, header: page-header)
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
#let caption-gap = 0.4em
#let frame-caption(i, n) = [Frame #i/#n]
#let fit-columns = 30 // How many columns a page holds when chart pages are fitted to the paper.

#let chart-frames(color) = {
  // 100% is the real size of the stitched pattern for the fabric count.
  let real-cell-size = 1in / pattern.fabric.count
  let cell-size = real-cell-size * scale-percent / 100

  if paper == "fit" {
    // The whole pattern in a single frame at a fixed scale.
    return render-frames(
      pattern,
      color: color,
      frame-size: (pattern.fabric.width, pattern.fabric.height),
      preserved-overlap: 0,
      cell-size: cell-size,
      label-size: label-size,
    )
  }

  // The free area of the page.
  let (width, height) = if paper == "us-letter" { (8.5in, 11in) } else { (210mm, 297mm) }
  let area-width = width - 2 * page-margin
  // Leave room for the "Frame i/n" caption under a frame. Must be called within a context.
  let caption-height = measure(figure(box(), numbering: none, caption: frame-caption(99, 99), gap: caption-gap)).height
  let area-height = height - 2 * page-margin - caption-height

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
    label-size: label-size,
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
    for (i, frame) in frames.enumerate(start: 1) {
      pagebreak(weak: true)
      figure(frame, numbering: none, caption: frame-caption(i, frames.len()), gap: caption-gap)
    }
  }
}

// Color pattern frames.
#if show-color-chart { render-chart(true) }

// Monochrome pattern frames.
#if show-mono-chart { render-chart(false) }
