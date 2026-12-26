use embroiderly_pattern::{FullStitchKind, LineStitchKind, NodeStitchKind, PartStitchKind, Pattern};

/// The numbers of stitches by type.
#[derive(Debug, Default, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StitchCounts {
  pub full: u32,
  pub petite: u32,
  pub half: u32,
  pub quarter: u32,
  pub back: u32,
  pub straight: u32,
  pub french_knots: u32,
  pub beads: u32,
}

/// A thread of the pattern and how much it is used in the chart.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct ColorUsage {
  pub brand: String,
  pub number: String,
  pub name: String,
  /// A hex color without `#`.
  pub color: String,
  pub counts: StitchCounts,
}

/// Counts the stitches the chart is made of: hidden layers and stitches covered by other layers are left out.
/// The colors go in the same order as in the legend.
pub fn count_stitches(pattern: &Pattern) -> Vec<ColorUsage> {
  let mut counts = vec![StitchCounts::default(); pattern.palette.len()];
  let layer = pattern.flatten_visible_layers();

  for stitch in layer.fullstitches.iter() {
    let item = &mut counts[stitch.palindex as usize];
    match stitch.kind {
      FullStitchKind::Full => item.full += 1,
      FullStitchKind::Petite => item.petite += 1,
    }
  }
  for stitch in layer.partstitches.iter() {
    let item = &mut counts[stitch.palindex as usize];
    match stitch.kind {
      PartStitchKind::Half => item.half += 1,
      PartStitchKind::Quarter => item.quarter += 1,
    }
  }
  for stitch in layer.linestitches.iter() {
    let item = &mut counts[stitch.palindex as usize];
    match stitch.kind {
      LineStitchKind::Back => item.back += 1,
      LineStitchKind::Straight => item.straight += 1,
    }
  }
  for stitch in layer.nodestitches.iter() {
    let item = &mut counts[stitch.palindex as usize];
    match stitch.kind {
      NodeStitchKind::FrenchKnot => item.french_knots += 1,
      NodeStitchKind::Bead => item.beads += 1,
    }
  }

  pattern
    .palette
    .positions()
    .iter()
    .map(|&index| {
      let palitem = &pattern.palette[index];
      ColorUsage {
        brand: palitem.brand.clone(),
        number: palitem.number.clone(),
        name: palitem.name.clone(),
        color: palitem.color.clone(),
        counts: counts[index as usize].clone(),
      }
    })
    .collect()
}
