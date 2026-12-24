/// Guide lines placed by the user over the canvas, e.g., to mark the axes of symmetry.
///
/// Positions are measured in cells from the top left corner of the fabric (a half means the middle of a cell).
/// Guides outside the fabric are kept, but not shown, so they return once the fabric is enlarged or uncropped.
#[derive(Debug, Default, Clone, PartialEq)]
#[cfg_attr(feature = "borsh", derive(borsh::BorshSerialize, borsh::BorshDeserialize))]
#[cfg_attr(feature = "serde", derive(serde::Serialize, serde::Deserialize))]
#[cfg_attr(feature = "serde", serde(rename_all = "camelCase", default))]
pub struct Guides {
  /// The horizontal positions of the vertical lines.
  pub vertical: Vec<f32>,
  /// The vertical positions of the horizontal lines.
  pub horizontal: Vec<f32>,
}

impl Guides {
  #[must_use]
  pub const fn is_empty(&self) -> bool {
    self.vertical.is_empty() && self.horizontal.is_empty()
  }

  /// Moves all guides by the given number of cells.
  pub fn translate(&mut self, dx: f32, dy: f32) {
    for x in &mut self.vertical {
      *x += dx;
    }
    for y in &mut self.horizontal {
      *y += dy;
    }
  }
}
