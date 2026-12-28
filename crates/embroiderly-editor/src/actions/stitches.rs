use embroiderly_pattern::{EmbroiderlyProject, Stitch};

use crate::EditorEvent;
use crate::error::{Error, Result};

#[cfg(test)]
#[path = "stitches.test.rs"]
mod tests;

#[derive(Debug, Clone, borsh::BorshSerialize, borsh::BorshDeserialize)]
pub enum StitchAction {
  Add {
    layer_index: u32,
    stitch: Stitch,
    conflicts: Option<Vec<Stitch>>,
  },
  Remove {
    layer_index: u32,
    target_stitch: Stitch,
    actual_stitch: Option<Stitch>,
  },
  RemoveAt {
    layer_index: u32,
    x: f32,
    y: f32,
    removed_stitches: Option<Vec<Stitch>>,
  },
  /// Removes and adds many stitches of one layer in a single step (used by the selection actions).
  /// The stitches are removed first, then added (replacing anything they conflict with).
  ///
  /// Appended last to keep the Borsh encoding of the persisted history compatible.
  Replace {
    layer_index: u32,
    remove: Vec<Stitch>,
    add: Vec<Stitch>,
    /// The stitches which were actually removed (saved on perform to be able to revoke).
    removed: Option<Vec<Stitch>>,
    /// The stitches replaced by the added ones (saved on perform to be able to revoke).
    conflicts: Option<Vec<Stitch>>,
  },
}

impl StitchAction {
  const fn layer_index(&self) -> u32 {
    match self {
      Self::Add { layer_index, .. }
      | Self::Remove { layer_index, .. }
      | Self::RemoveAt { layer_index, .. }
      | Self::Replace { layer_index, .. } => *layer_index,
    }
  }

  pub fn perform(&mut self, embproj: &mut EmbroiderlyProject) -> Result<Vec<EditorEvent>> {
    // A panic would leave the whole editor locked, so a wrong index must be only an error.
    let layer_index = self.layer_index();
    if embproj.pattern.layers.get(layer_index).is_none() {
      return Err(Error::LayerNotFound(layer_index));
    }

    match self {
      Self::Add {
        layer_index,
        stitch,
        conflicts,
      } => {
        let removed = embproj.pattern.add_stitch(*layer_index, *stitch);
        let mut events = vec![
          EditorEvent::StitchesAdd {
            layer_index: *layer_index,
            stitches: vec![*stitch],
          },
          EditorEvent::StitchesRemove {
            layer_index: *layer_index,
            stitches: removed.clone(),
          },
        ];
        conflicts.get_or_insert(removed);
        events.push(EditorEvent::PatternChanged(embproj.id));
        Ok(events)
      }
      Self::Remove {
        layer_index,
        target_stitch,
        actual_stitch,
      } => {
        let removed = embproj
          .pattern
          .remove_stitch(*layer_index, *target_stitch)
          .ok_or(Error::StitchNotFound)?;
        actual_stitch.get_or_insert(removed);
        Ok(vec![
          EditorEvent::StitchesRemove {
            layer_index: *layer_index,
            stitches: vec![removed],
          },
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::RemoveAt {
        layer_index,
        x,
        y,
        removed_stitches,
      } => {
        let removed = embproj.pattern.remove_stitches_at_point(*layer_index, *x, *y);
        removed_stitches.get_or_insert_with(|| removed.clone());

        if removed.is_empty() {
          return Ok(vec![]);
        }

        Ok(vec![
          EditorEvent::StitchesRemove {
            layer_index: *layer_index,
            stitches: removed,
          },
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::Replace {
        layer_index,
        remove,
        add,
        removed,
        conflicts,
      } => {
        let removed_now: Vec<Stitch> = remove
          .iter()
          .filter_map(|stitch| embproj.pattern.remove_stitch(*layer_index, *stitch))
          .collect();
        let mut conflicts_now = Vec::new();
        for stitch in add.iter() {
          conflicts_now.extend(embproj.pattern.add_stitch(*layer_index, *stitch));
        }

        let mut events = Vec::with_capacity(3);
        let mut removed_events = removed_now.clone();
        removed_events.extend(conflicts_now.iter().copied());
        if !removed_events.is_empty() {
          events.push(EditorEvent::StitchesRemove {
            layer_index: *layer_index,
            stitches: removed_events,
          });
        }
        if !add.is_empty() {
          events.push(EditorEvent::StitchesAdd {
            layer_index: *layer_index,
            stitches: add.clone(),
          });
        }
        if !events.is_empty() {
          events.push(EditorEvent::PatternChanged(embproj.id));
        }

        *removed = Some(removed_now);
        *conflicts = Some(conflicts_now);
        Ok(events)
      }
    }
  }

  pub fn revoke(&mut self, embproj: &mut EmbroiderlyProject) -> Result<Vec<EditorEvent>> {
    match self {
      Self::Add {
        layer_index,
        stitch,
        conflicts,
      } => {
        let saved = conflicts.take().ok_or(Error::ActionNotPerformed)?;
        embproj.pattern.remove_stitch(*layer_index, *stitch);
        embproj.pattern.add_stitches(*layer_index, saved.clone());
        Ok(vec![
          EditorEvent::StitchesRemove {
            layer_index: *layer_index,
            stitches: vec![*stitch],
          },
          EditorEvent::StitchesAdd {
            layer_index: *layer_index,
            stitches: saved,
          },
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::Remove {
        layer_index,
        actual_stitch,
        ..
      } => {
        let saved = actual_stitch.take().ok_or(Error::ActionNotPerformed)?;
        embproj.pattern.add_stitch(*layer_index, saved);
        Ok(vec![
          EditorEvent::StitchesAdd {
            layer_index: *layer_index,
            stitches: vec![saved],
          },
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::RemoveAt {
        layer_index,
        removed_stitches,
        ..
      } => {
        let saved = removed_stitches.take().ok_or(Error::ActionNotPerformed)?;
        if saved.is_empty() {
          return Ok(vec![]);
        }

        embproj.pattern.add_stitches(*layer_index, saved.clone());

        Ok(vec![
          EditorEvent::StitchesAdd {
            layer_index: *layer_index,
            stitches: saved,
          },
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::Replace {
        layer_index,
        add,
        removed,
        conflicts,
        ..
      } => {
        let removed = removed.take().ok_or(Error::ActionNotPerformed)?;
        let conflicts = conflicts.take().ok_or(Error::ActionNotPerformed)?;

        embproj.pattern.remove_stitches(*layer_index, add.clone());
        let mut restored = conflicts;
        restored.extend(removed);
        embproj.pattern.add_stitches(*layer_index, restored.clone());

        let mut events = Vec::with_capacity(3);
        if !add.is_empty() {
          events.push(EditorEvent::StitchesRemove {
            layer_index: *layer_index,
            stitches: add.clone(),
          });
        }
        if !restored.is_empty() {
          events.push(EditorEvent::StitchesAdd {
            layer_index: *layer_index,
            stitches: restored,
          });
        }
        if !events.is_empty() {
          events.push(EditorEvent::PatternChanged(embproj.id));
        }
        Ok(events)
      }
    }
  }
}
