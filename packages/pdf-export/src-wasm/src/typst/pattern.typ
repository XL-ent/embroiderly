#import "draw.typ": frame-size-for, render-frames

#let pattern = sys.inputs.at("pattern")

// Output settings edited in the "Settings" panel of the export dialog.
// The app provides them as the `export-settings.json` file.
#let settings = json("export-settings.json")
#let setting(key, default) = settings.at(key, default: default)

#let paper = setting("paper", "a4") // "a4", "us-letter" or "fit" (one page per the whole pattern).
#let fit-to-page = setting("fitToPage", true) // Scale chart frames to fill the page.
#let scale-percent = setting("scale", 100) // 100% = 0.1in (10 cells per inch).
#let show-color-chart = setting("colorChart", true)
#let show-mono-chart = setting("monoChart", true)
#let overlap = setting("overlap", 3)
#let margin-mm = setting("margin", 25) // Page margins around the content, in millimeters.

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
  columns: 4,
  table.header[*Symbol*][*Brand*][*Number*][*Color Name*],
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
      [#palitem.brand],
      [#palitem.number],
      [#palitem.name],
    )
  },
)

// Chart frames.
#let cell-size = 0.1in * scale-percent / 100

#let chart-frames(color) = {
  if paper == "fit" {
    // The whole pattern in a single frame at a fixed scale.
    render-frames(
      pattern,
      color: color,
      frame-size: (pattern.fabric.width, pattern.fabric.height),
      preserved-overlap: 0,
      cell-size: cell-size,
    )
  } else if fit-to-page {
    render-frames(pattern, color: color, preserved-overlap: overlap)
  } else {
    // Fixed scale: the frame size is computed from the free area of the page.
    let (width, height) = if paper == "us-letter" { (8.5in, 11in) } else { (210mm, 297mm) }
    render-frames(
      pattern,
      color: color,
      // Leave room for the "Frame i/n" caption under the frame.
      frame-size: frame-size-for(
        width - 2 * page-margin,
        height - 2 * page-margin - 1.5cm,
        cell-size,
        preserved-overlap: overlap,
      ),
      preserved-overlap: overlap,
      cell-size: cell-size,
    )
  }
}

#let render-chart(color) = {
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
      figure(frame, numbering: none, caption: [Frame #i/#frames.len()])
    }
  }
}

// Color pattern frames.
#if show-color-chart { render-chart(true) }

// Monochrome pattern frames.
#if show-mono-chart { render-chart(false) }
