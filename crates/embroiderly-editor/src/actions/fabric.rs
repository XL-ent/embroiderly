use embroiderly_pattern::{Bounds, EmbroiderlyProject, Fabric, Stitch};

use crate::EditorEvent;
use crate::error::Result;

#[cfg(test)]
#[path = "fabric.test.rs"]
mod tests;

#[derive(Debug, Clone, borsh::BorshSerialize, borsh::BorshDeserialize)]
pub enum FabricAction {
  Update {
    fabric: Fabric,
    old_fabric: Option<Fabric>,
    /// The stitches removed because they were outside the new fabric, per layer index.
    extra_stitches: Option<Vec<(u32, Vec<Stitch>)>>,
  },
  /// Crops the fabric to the given bounds, moving all stitches, the reference image and the guides accordingly.
  Crop {
    x: u16,
    y: u16,
    width: u16,
    height: u16,
    old_fabric: Option<Fabric>,
  },
}

impl FabricAction {
  pub fn perform(&mut self, embproj: &mut EmbroiderlyProject) -> Result<Vec<EditorEvent>> {
    match self {
      Self::Update {
        fabric,
        old_fabric,
        extra_stitches,
      } => {
        let prev = std::mem::replace(&mut embproj.pattern.fabric, fabric.clone());
        let mut events = vec![EditorEvent::FabricUpdate(fabric.clone())];

        if fabric.width < prev.width || fabric.height < prev.height {
          let bounds = Bounds::new(0, 0, fabric.width, fabric.height);
          let mut removed = Vec::new();
          for (index, layer) in embproj.pattern.layers.iter_mut().enumerate() {
            let stitches = layer.remove_stitches_outside_bounds(bounds);
            if stitches.is_empty() {
              continue;
            }
            let layer_index = index as u32;
            events.push(EditorEvent::StitchesRemove {
              layer_index,
              stitches: stitches.clone(),
            });
            removed.push((layer_index, stitches));
          }
          extra_stitches.get_or_insert(removed);
        }

        old_fabric.get_or_insert(prev);
        events.push(EditorEvent::PatternChanged(embproj.id));
        Ok(events)
      }
      Self::Crop {
        x,
        y,
        width,
        height,
        old_fabric,
      } => {
        let fabric = Fabric {
          width: *width,
          height: *height,
          ..embproj.pattern.fabric.clone()
        };
        let prev = std::mem::replace(&mut embproj.pattern.fabric, fabric.clone());
        old_fabric.get_or_insert(prev);
        Ok(shift_project(embproj, fabric, -f32::from(*x), -f32::from(*y)))
      }
    }
  }

  pub fn revoke(&mut self, embproj: &mut EmbroiderlyProject) -> Result<Vec<EditorEvent>> {
    match self {
      Self::Update {
        old_fabric,
        extra_stitches,
        ..
      } => {
        let old = old_fabric.take().ok_or(crate::error::Error::ActionNotPerformed)?;
        embproj.pattern.fabric = old.clone();
        let mut events = vec![EditorEvent::FabricUpdate(old)];

        for (layer_index, stitches) in extra_stitches.take().unwrap_or_default() {
          embproj.pattern.add_stitches(layer_index, stitches.clone());
          events.push(EditorEvent::StitchesAdd { layer_index, stitches });
        }

        events.push(EditorEvent::PatternChanged(embproj.id));
        Ok(events)
      }
      Self::Crop { x, y, old_fabric, .. } => {
        let old = old_fabric.take().ok_or(crate::error::Error::ActionNotPerformed)?;
        embproj.pattern.fabric = old.clone();
        Ok(shift_project(embproj, old, f32::from(*x), f32::from(*y)))
      }
    }
  }
}

/// Moves all stitches, the reference image and the guides by the given number of cells
/// and returns the events to redraw the pattern with the given (already applied) fabric.
fn shift_project(embproj: &mut EmbroiderlyProject, fabric: Fabric, dx: f32, dy: f32) -> Vec<EditorEvent> {
  let moved = embproj.pattern.translate_stitches(dx, dy);

  // Remove the stitches at the old positions first, so the fabric is never smaller than the drawn stitches.
  let mut events: Vec<EditorEvent> = moved
    .iter()
    .map(|(layer_index, old, _)| EditorEvent::StitchesRemove {
      layer_index: *layer_index,
      stitches: old.clone(),
    })
    .collect();
  events.push(EditorEvent::FabricUpdate(fabric));
  events.extend(
    moved
      .into_iter()
      .map(|(layer_index, _, stitches)| EditorEvent::StitchesAdd { layer_index, stitches }),
  );

  if let Some(image) = embproj.reference_image.as_mut() {
    image.settings.x += dx;
    image.settings.y += dy;
    events.push(EditorEvent::ImageSettingsUpdate(image.settings));
  }

  if !embproj.guides.is_empty() {
    embproj.guides.translate(dx, dy);
    events.push(EditorEvent::GuidesUpdate(embproj.guides.clone()));
  }

  events.push(EditorEvent::PatternChanged(embproj.id));
  events
}
