/*
  Native Typst drawing module for embroidery pattern frames.

  This module owns *all* of the frame geometry: pagination/tiling, per-frame stitch filtering and coordinate rebasing, and the primitive drawing for every element type.

  Public API:
    #render-frames(data, color) -> array // one content block per frame, ready to lay out
*/

#let cell = 1pt
#let px = cell / 14

// 1px black outline of french knots and beads. Full and part stitches have no outline.
#let outline-of(cell) = cell / 14 + rgb("000000")

// Grid line numbers: bold labels placed just outside the pattern area, with a small gap and padding.
// The gap and the padding are proportional to the label size.
#let default-label-size = 0.8 * cell
#let grid-label-gap-ratio = 0.5
#let grid-label-pad-ratio = 0.25
#let grid-label-gap = grid-label-gap-ratio * default-label-size
#let grid-label-pad = grid-label-pad-ratio * default-label-size
#let grid-label(n, size: default-label-size) = text(weight: "semibold", size: size, str(n))

// Draws a palette symbol centered at (cx, cy), if the palette item has one.
#let draw-symbol(cx, cy, symbol, size) = {
  place(
    center + horizon,
    dx: cx,
    dy: cy,
    text(symbol.char, font: symbol.font, size: size),
  )
}

#let centering-mark-points(position) = {
  if position == "top" {
    ((0.0, 0.0), (1.0, 0.0), (0.5, 1.0))
  } else if position == "bottom" {
    ((0.0, 1.0), (0.5, 0.0), (1.0, 1.0))
  } else if position == "left" {
    ((0.0, 0.0), (1.0, 0.5), (0.0, 1.0))
  } else {
    ((1.0, 0.0), (1.0, 1.0), (0.0, 0.5))
  }
}

#let draw-centering-mark(x, y, position, cell: cell) = {
  let points = centering-mark-points(position).map(((cx, cy)) => (cx * cell, cy * cell))
  place(top + left, dx: x, dy: y, polygon(fill: rgb("A9A9A9"), stroke: none, ..points))
}

#let draw-full-stitches(palette, stitches, color, cell: cell) = {
  for stitch in stitches {
    let palitem = palette.at(stitch.palindex)
    let size = if stitch.kind == "petite" { cell / 2 } else { cell }
    // On a monochrome chart, cells are filled with white: invisible, but it lets Pattern Keeper find the cells.
    let fill = if color { palitem.color } else { white }

    place(
      top + left,
      dx: stitch.x * cell,
      dy: stitch.y * cell,
      rect(width: size, height: size, fill: fill, stroke: none),
    )

    if palitem.symbol != none {
      draw-symbol(
        stitch.x * cell + size / 2,
        stitch.y * cell + size / 2,
        palitem.symbol,
        size * 0.8,
      )
    }
  }
}

#let part-stitch-points(kind, direction) = {
  if kind == "half" {
    if direction == "forward" {
      ((1.0, 0.0), (1.0, 0.35), (0.35, 1.0), (0.0, 1.0), (0.0, 0.65), (0.65, 0.0))
    } else {
      ((0.0, 0.0), (0.35, 0.0), (1.0, 0.65), (1.0, 1.0), (0.65, 1.0), (0.0, 0.35))
    }
  } else {
    if direction == "forward" {
      ((0.5, 0.0), (0.5, 0.25), (0.25, 0.5), (0.0, 0.5), (0.0, 0.25), (0.25, 0.0))
    } else {
      ((0.0, 0.0), (0.0, 0.25), (0.25, 0.5), (0.5, 0.5), (0.5, 0.25), (0.25, 0.0))
    }
  }
}

// The quadrant centers (in cell units) where a part stitch's symbols are drawn: one per
// quadrant the stitch covers — both diagonal quadrants for halves, a single one for quarters.
#let part-stitch-symbol-centers(kind, direction) = {
  if kind == "half" {
    if direction == "forward" {
      ((0.75, 0.25), (0.25, 0.75))
    } else {
      ((0.25, 0.25), (0.75, 0.75))
    }
  } else {
    ((0.25, 0.25),)
  }
}

#let draw-part-stitches(palette, stitches, color, cell: cell) = {
  for stitch in stitches {
    let palitem = palette.at(stitch.palindex)
    let fill = if color { palitem.color } else { white }
    let points = part-stitch-points(stitch.kind, stitch.direction).map(((vx, vy)) => (vx * cell, vy * cell))

    place(top + left, dx: stitch.x * cell, dy: stitch.y * cell, polygon(
      fill: fill,
      stroke: none,
      ..points,
    ))

    if palitem.symbol != none {
      let ox = stitch.x * cell
      let oy = stitch.y * cell
      let fs = cell / 2 * 0.8
      for (cx, cy) in part-stitch-symbol-centers(
        stitch.kind,
        stitch.direction,
      ) {
        draw-symbol(ox + cx * cell, oy + cy * cell, palitem.symbol, fs)
      }
    }
  }
}

#let draw-line-stitches(palette, stitches, cell: cell) = {
  for stitch in stitches {
    let palitem = palette.at(stitch.palindex)
    place(
      top + left,
      line(
        start: (stitch.x.at(0) * cell, stitch.y.at(0) * cell),
        end: (stitch.x.at(1) * cell, stitch.y.at(1) * cell),
        stroke: (paint: palitem.color, thickness: 0.2 * cell, cap: "round"),
      ),
    )
  }
}

#let draw-node-stitches(palette, stitches, cell: cell) = {
  for stitch in stitches {
    let palitem = palette.at(stitch.palindex)
    let radius = 0.25 * cell
    place(
      top + left,
      dx: stitch.x * cell - radius,
      dy: stitch.y * cell - radius,
      circle(radius: radius, fill: palitem.color, stroke: outline-of(cell)),
    )
  }
}

// Resolves the strokes of the grid lines in the frame's own units.
// `grid-lines` is either `auto` (the pattern's grid settings, scaled together with the cells)
// or a dictionary with `minor`, `major` and optionally `center` and `outline` entries, each `(color: color, width: length)`
// with the width measured on paper; `k` is the ratio between the size on paper and the frame's own units.
// `outline` is drawn along the outer edge of the pattern.
// When `color` is `false` (a monochrome chart), the lines are converted to shades of gray.
#let resolve-grid-lines(grid, grid-lines, k, color: true, cell: cell) = {
  let px = cell / 14
  let paint(c) = if color { c } else { luma(c) }
  if grid-lines == auto {
    return (
      minor: (paint: paint(grid.minor-lines.color), thickness: grid.minor-lines.thickness * px),
      major: (paint: paint(grid.major-lines.color), thickness: grid.major-lines.thickness * px),
      center: none,
      outline: none,
    )
  }
  let stroke-of(line) = if line == none { none } else { (paint: paint(line.color), thickness: line.width / k) }
  (
    minor: stroke-of(grid-lines.minor),
    major: stroke-of(grid-lines.major),
    center: stroke-of(grid-lines.at("center", default: none)),
    outline: stroke-of(grid-lines.at("outline", default: none)),
  )
}

// Draws the grid of a frame.
//
// `numbers` sets where the grid numbers go:
// - `"frame"`: at the top and left sides of every frame;
// - `"contour"`: on every side of a frame that lies on the outer edge of the pattern,
//   so frames from the middle of the pattern have no numbers.
#let draw-grid(
  fabric,
  grid,
  bounds,
  overlap,
  show-numbers,
  show-marks,
  label-size: default-label-size,
  numbers: "frame",
  lines: auto,
  cell: cell,
) = {
  let label-gap = grid-label-gap-ratio * label-size
  let strokes = if lines == auto { resolve-grid-lines(grid, auto, 1, cell: cell) } else { lines }
  let pw = bounds.width * cell
  let ph = bounds.height * cell

  let contour = numbers == "contour"
  let numbers-top = show-numbers and (not contour or bounds.y == 0)
  let numbers-left = show-numbers and (not contour or bounds.x == 0)
  let numbers-bottom = show-numbers and contour and bounds.y + bounds.height == fabric.height
  let numbers-right = show-numbers and contour and bounds.x + bounds.width == fabric.width

  let center-x = calc.floor(fabric.width / 2)
  let center-y = calc.floor(fabric.height / 2)

  // How far to move the number `n` along its side of the frame, so that it doesn't cover the centering mark there:
  // the number goes right next to the mark, towards the start of the side or, where there is no room, towards its end.
  // `pos` and `center` are the positions of the number's line and of the pattern center in the frame.
  // The marks take one cell next to the frame, so labels farther than that never touch them.
  let label-shift(n, pos, center, length, axis) = {
    if not show-marks or cell <= label-gap or center < 0pt or center > length { return 0pt }
    let half = measure(grid-label(n, size: label-size)).at(axis) / 2
    let clearance = cell / 2 + half + grid-label-pad-ratio * label-size
    let distance = pos - center
    if calc.abs(distance.pt()) >= (cell / 2 + half).pt() { return 0pt }
    let towards-start = if distance == 0pt { center >= clearance + half } else { distance < 0pt }
    (if towards-start { -clearance } else { clearance }) - distance
  }

  // Horizontal minor lines.
  for i in range(0, bounds.height + 1) {
    let y = i * cell
    place(top + left, line(start: (0pt, y), end: (pw, y), stroke: strokes.minor))

    if show-marks and i + bounds.y == center-y {
      // The marks are one cell wide: shift them by a half, so that they point exactly at the center line.
      let ya = y - cell / 2
      draw-centering-mark(-cell, ya, "left", cell: cell)
      draw-centering-mark(pw, ya, "right", cell: cell)
    }
  }

  // Vertical minor lines.
  for i in range(0, bounds.width + 1) {
    let x = i * cell
    place(top + left, line(start: (x, 0pt), end: (x, ph), stroke: strokes.minor))

    if show-marks and i + bounds.x == center-x {
      let xa = x - cell / 2
      draw-centering-mark(xa, -cell, "top", cell: cell)
      draw-centering-mark(xa, ph, "bottom", cell: cell)
    }
  }

  // Horizontal major lines.
  let h-threshold = if bounds.y == 0 { 0 } else { bounds.y + overlap }
  for i in range(0, bounds.y + bounds.height + 1, step: grid.major-lines-interval) {
    if i >= h-threshold {
      let y = (i - bounds.y) * cell
      place(top + left, line(start: (0pt, y), end: (pw, y), stroke: strokes.major))
      // Anchor the number's right-center just left of the line, vertically centered on it.
      let ya = y + label-shift(i, y, (center-y - bounds.y) * cell, ph, "height")
      if numbers-left { place(right + horizon, dx: -label-gap, dy: ya, grid-label(i, size: label-size)) }
      // Anchor the number's left-center just right of the line.
      if numbers-right { place(left + horizon, dx: pw + label-gap, dy: ya, grid-label(i, size: label-size)) }
    }
  }

  // Vertical major lines.
  let v-threshold = if bounds.x == 0 { 0 } else { bounds.x + overlap }
  for i in range(0, bounds.x + bounds.width + 1, step: grid.major-lines-interval) {
    if i >= v-threshold {
      let x = (i - bounds.x) * cell
      place(top + left, line(start: (x, 0pt), end: (x, ph), stroke: strokes.major))
      // Anchor the number's bottom-center just above the line, horizontally centered on it.
      let xa = x + label-shift(i, x, (center-x - bounds.x) * cell, pw, "width")
      if numbers-top { place(center + bottom, dx: xa, dy: -label-gap, grid-label(i, size: label-size)) }
      // Anchor the number's top-center just below the line.
      if numbers-bottom { place(center + top, dx: xa, dy: ph + label-gap, grid-label(i, size: label-size)) }
    }
  }

  // The outline of the pattern, on the frame sides that lie on the outer edge of the pattern.
  let outline-stroke = strokes.at("outline", default: none)
  if outline-stroke != none {
    if bounds.y == 0 { place(top + left, line(start: (0pt, 0pt), end: (pw, 0pt), stroke: outline-stroke)) }
    if bounds.x == 0 { place(top + left, line(start: (0pt, 0pt), end: (0pt, ph), stroke: outline-stroke)) }
    if bounds.y + bounds.height == fabric.height {
      place(top + left, line(start: (0pt, ph), end: (pw, ph), stroke: outline-stroke))
    }
    if bounds.x + bounds.width == fabric.width {
      place(top + left, line(start: (pw, 0pt), end: (pw, ph), stroke: outline-stroke))
    }
  }

  // Center lines, on top of the rest of the grid.
  if strokes.center != none {
    if center-y >= bounds.y and center-y <= bounds.y + bounds.height {
      let y = (center-y - bounds.y) * cell
      place(top + left, line(start: (0pt, y), end: (pw, y), stroke: strokes.center))
    }
    if center-x >= bounds.x and center-x <= bounds.x + bounds.width {
      let x = (center-x - bounds.x) * cell
      place(top + left, line(start: (x, 0pt), end: (x, ph), stroke: strokes.center))
    }
  }
}

#let draw-overlapping-zones(bounds, overlap, cell: cell) = {
  if overlap != 0 {
    let dim = luma(110).transparentize(50%)
    if bounds.x > 0 {
      place(top + left, rect(
        width: overlap * cell,
        height: bounds.height * cell,
        fill: dim,
        stroke: none,
      ))
    }
    if bounds.y > 0 {
      place(top + left, rect(
        width: bounds.width * cell,
        height: overlap * cell,
        fill: dim,
        stroke: none,
      ))
    }
  }
}

// Computes the list of frame tiles, iterating from the top-left to the bottom-right corner.
#let frame-bounds(fabric, frame-size: (30, 40), preserved-overlap: 3) = {
  let pw = fabric.width
  let ph = fabric.height

  let fw = frame-size.at(0)
  let fh = frame-size.at(1)

  let bounds = ()
  let cx = 0
  let cy = 0
  while true {
    let bw = calc.min(fw, pw - cx)
    let bh = calc.min(fh, ph - cy)
    bounds.push((x: cx, y: cy, width: bw, height: bh))

    // Stop at the frame that reaches the edge: the next one would have nothing but the overlap.
    if cx + fw < pw {
      cx = cx + fw - preserved-overlap
    } else if cy + fh < ph {
      cx = 0
      cy = cy + fh - preserved-overlap
    } else {
      break
    }
  }

  bounds
}

// Draws a single frame: the pattern area surrounded by a margin sized to fit the grid numbers.
#let draw-frame(
  pattern,
  bounds,
  color: true,
  preserved-overlap: 3,
  show-grid-line-numbers: true,
  show-centering-marks: true,
  label-size: default-label-size,
  grid-numbers: "frame",
  grid-lines: auto,
  cell: cell,
) = {
  let bx = bounds.x
  let by = bounds.y
  let inside(x, y) = (x >= bx and x < bx + bounds.width and y >= by and y < by + bounds.height)

  // Filter the whole-pattern stitches down to this frame and rebase them to frame-local coordinates.
  let full-stitches = pattern
    .fullstitches
    .filter(s => inside(s.x, s.y))
    .map(s => {
      s.x = s.x - bx
      s.y = s.y - by
      s
    })
  let part-stitches = pattern
    .partstitches
    .filter(s => inside(s.x, s.y))
    .map(s => {
      s.x = s.x - bx
      s.y = s.y - by
      s
    })
  let line-stitches = pattern
    .linestitches
    .filter(s => inside(s.x.at(0), s.y.at(0)) or inside(s.x.at(1), s.y.at(1)))
    .map(s => {
      s.x = (s.x.at(0) - bx, s.x.at(1) - bx)
      s.y = (s.y.at(0) - by, s.y.at(1) - by)
      s
    })
  let node-stitches = pattern
    .nodestitches
    .filter(s => inside(s.x, s.y))
    .map(s => {
      s.x = s.x - bx
      s.y = s.y - by
      s
    })

  // Everything is drawn in pattern-local coordinates whose origin is the top-left corner of the pattern area.
  // Grid numbers and centering marks sit at negative coordinates around it.
  let content = box(width: 0pt, height: 0pt, {
    draw-full-stitches(pattern.palette, full-stitches, color, cell: cell)
    draw-part-stitches(pattern.palette, part-stitches, color, cell: cell)
    draw-grid(
      pattern.fabric,
      pattern.grid,
      bounds,
      preserved-overlap,
      show-grid-line-numbers,
      show-centering-marks,
      label-size: label-size,
      numbers: grid-numbers,
      lines: grid-lines,
      cell: cell,
    )
    draw-line-stitches(pattern.palette, line-stitches, cell: cell)
    draw-node-stitches(pattern.palette, node-stitches, cell: cell)
    draw-overlapping-zones(bounds, preserved-overlap, cell: cell)
  })

  // Reserve a margin around the pattern.
  // One cell is enough for the centering marks, but the grid numbers need as much room as their widest label.
  let margin = (x: cell, y: cell)
  if show-grid-line-numbers {
    let max-label = calc.max(bounds.x + bounds.width, bounds.y + bounds.height)
    let size = measure(grid-label(max-label, size: label-size))
    margin = (
      x: calc.max(cell, size.width + (grid-label-gap-ratio + grid-label-pad-ratio) * label-size),
      y: calc.max(cell, size.height + grid-label-gap-ratio * label-size),
    )
  }

  let w = bounds.width * cell + 2 * margin.x
  let h = bounds.height * cell + 2 * margin.y
  let frame = box(
    width: w,
    height: h,
    clip: true,
    place(top + left, dx: margin.x, dy: margin.y, content),
  )

  (frame, w, h)
}

// The margins (in cells, both sides together) that a frame reserves around the pattern for the grid numbers,
// when the grid numbers are scaled together with the cells.
// Must be called within a context, since it measures text.
#let frame-margin-cells(fabric, show-grid-line-numbers: true) = {
  if not show-grid-line-numbers { return (x: 2, y: 2) }
  let size = measure(grid-label(calc.max(fabric.width, fabric.height)))
  (
    x: 2 * calc.max(1, (size.width + grid-label-gap + grid-label-pad) / cell),
    y: 2 * calc.max(1, (size.height + grid-label-gap) / cell),
  )
}

// The room (per side, on paper) that grid numbers of a fixed `label-size` need around the pattern,
// not counting the one cell reserved for the centering marks.
// Must be called within a context.
#let label-margins(fabric, label-size) = {
  let size = measure(grid-label(calc.max(fabric.width, fabric.height), size: label-size))
  (
    x: size.width + (grid-label-gap-ratio + grid-label-pad-ratio) * label-size,
    y: size.height + grid-label-gap-ratio * label-size,
  )
}

// Computes how many cells fit into an area of the given size when every cell is `cell-size` long,
// taking into account the margins reserved for the grid numbers.
// `label-size` is the size of the grid numbers on paper; `auto` scales them together with the cells.
// Returns `(columns, rows)` suitable for the `frame-size` parameter of `render-frames`.
// Must be called within a context.
#let frame-size-for(fabric, width, height, cell-size, preserved-overlap: 3, label-size: auto) = {
  let min-cells = preserved-overlap + 1
  if label-size == auto {
    let margins = frame-margin-cells(fabric)
    return (
      calc.max(min-cells, calc.floor(width / cell-size - margins.x)),
      calc.max(min-cells, calc.floor(height / cell-size - margins.y)),
    )
  }
  let labels = label-margins(fabric, label-size)
  let mx = calc.max(cell-size, labels.x)
  let my = calc.max(cell-size, labels.y)
  (
    calc.max(min-cells, calc.floor((width - 2 * mx) / cell-size)),
    calc.max(min-cells, calc.floor((height - 2 * my) / cell-size)),
  )
}

// Computes the cell size at which `columns` cells (plus the grid number margins) fill the given width.
// `label-size` is the size of the grid numbers on paper; `auto` scales them together with the cells.
// Must be called within a context.
#let cell-size-for(fabric, width, columns, label-size: auto) = {
  if label-size == auto {
    return width / (columns + frame-margin-cells(fabric).x)
  }
  let lx = label-margins(fabric, label-size).x
  // The margin is either one cell (centering marks) or the room for the labels, whichever is larger.
  let size = width / (columns + 2)
  if size >= lx { size } else { (width - 2 * lx) / columns }
}

// Paginates the pattern and returns one content block per frame.
//
// When `cell-size` is `auto`, every frame is scaled to fit the available space (page).
// Otherwise, every frame is drawn at a fixed scale, so that a single cell is exactly `cell-size` long.
//
// `label-size` is the size of the grid numbers on paper, which stays the same at any scale.
// When `auto`, the grid numbers are scaled together with the cells.
//
// `grid-numbers` is `"frame"` (top and left of every frame) or `"contour"` (only along the outer edge of the pattern).
//
// `grid-lines` is `auto` (the pattern's grid settings, scaled together with the cells) or
// `(minor: (color: .., width: ..), major: (..), center: (..) or none, outline: (..) or none)` with widths measured on paper.
// On a monochrome chart (`color: false`), the grid lines are drawn in shades of gray.
#let render-frames(
  pattern,
  color: true,
  frame-size: (30, 40),
  preserved-overlap: 3,
  show-grid-line-numbers: true,
  show-centering-marks: true,
  cell-size: auto,
  label-size: auto,
  grid-numbers: "frame",
  grid-lines: auto,
) = {
  // A frame must be larger than the overlap; otherwise the pagination never advances.
  let frame-size = (
    calc.max(preserved-overlap + 1, frame-size.at(0)),
    calc.max(preserved-overlap + 1, frame-size.at(1)),
  )

  frame-bounds(
    pattern.fabric,
    frame-size: frame-size,
    preserved-overlap: preserved-overlap,
  ).map(bounds => {
    // `draw-frame` measures text, so it needs a known context.
    // Frames are drawn at their final size (no scaling transform), so that the chart symbols have
    // their real font size in the PDF: Pattern Keeper takes the symbol size from the font size alone.
    let draw(c) = draw-frame(
      pattern,
      bounds,
      color: color,
      preserved-overlap: preserved-overlap,
      show-grid-line-numbers: show-grid-line-numbers,
      show-centering-marks: show-centering-marks,
      label-size: if label-size == auto { 0.8 * c } else { label-size },
      grid-numbers: grid-numbers,
      grid-lines: resolve-grid-lines(pattern.grid, grid-lines, 1, color: color, cell: c),
      cell: c,
    )

    if cell-size == auto {
      layout(size => {
        let fit(drawn) = calc.min(size.width / drawn.at(1), size.height / drawn.at(2))
        // The margins around the cells don't scale with them when the label size is fixed,
        // so refine the cell size a few times.
        let c = cell * fit(draw(cell))
        if label-size != auto {
          for _ in range(3) { c = c * fit(draw(c)) }
        }
        draw(c).at(0)
      })
    } else {
      context draw(cell-size).at(0)
    }
  })
}
