use embroiderly_pattern::{
  EmbroiderlyProject, FullStitchKind, Layer, LineStitchKind, NodeStitchKind, PartStitchKind, Stitch,
};

use crate::EditorEvent;
use crate::error::{Error, Result};

#[cfg(test)]
#[path = "layers.test.rs"]
mod tests;

#[derive(Debug, Clone, borsh::BorshSerialize, borsh::BorshDeserialize)]
pub struct LayerVisibility {
  pub visible: bool,

  pub fullstitches_visible: bool,
  pub petitestitches_visible: bool,

  pub halfstitches_visible: bool,
  pub quarterstitches_visible: bool,

  pub backstitches_visible: bool,
  pub straightstitches_visible: bool,

  pub frenchknots_visible: bool,
  pub beads_visible: bool,
}

impl From<&Layer> for LayerVisibility {
  fn from(layer: &Layer) -> Self {
    Self {
      visible: layer.visible,
      fullstitches_visible: layer.fullstitches_visible,
      petitestitches_visible: layer.petitestitches_visible,
      halfstitches_visible: layer.halfstitches_visible,
      quarterstitches_visible: layer.quarterstitches_visible,
      backstitches_visible: layer.backstitches_visible,
      straightstitches_visible: layer.straightstitches_visible,
      frenchknots_visible: layer.frenchknots_visible,
      beads_visible: layer.beads_visible,
    }
  }
}

impl LayerVisibility {
  pub const fn apply_to(&self, layer: &mut Layer) {
    layer.visible = self.visible;
    layer.fullstitches_visible = self.fullstitches_visible;
    layer.petitestitches_visible = self.petitestitches_visible;
    layer.halfstitches_visible = self.halfstitches_visible;
    layer.quarterstitches_visible = self.quarterstitches_visible;
    layer.backstitches_visible = self.backstitches_visible;
    layer.straightstitches_visible = self.straightstitches_visible;
    layer.frenchknots_visible = self.frenchknots_visible;
    layer.beads_visible = self.beads_visible;
  }

  /// Whether stitches of the given kind are shown, including the visibility of the layer itself.
  const fn shows(&self, stitch: &Stitch) -> bool {
    self.visible
      && match stitch {
        Stitch::Full(s) => match s.kind {
          FullStitchKind::Full => self.fullstitches_visible,
          FullStitchKind::Petite => self.petitestitches_visible,
        },
        Stitch::Part(s) => match s.kind {
          PartStitchKind::Half => self.halfstitches_visible,
          PartStitchKind::Quarter => self.quarterstitches_visible,
        },
        Stitch::Line(s) => match s.kind {
          LineStitchKind::Back => self.backstitches_visible,
          LineStitchKind::Straight => self.straightstitches_visible,
        },
        Stitch::Node(s) => match s.kind {
          NodeStitchKind::FrenchKnot => self.frenchknots_visible,
          NodeStitchKind::Bead => self.beads_visible,
        },
      }
  }

  /// Shows stitches of the same kind as the given one.
  const fn show(&mut self, stitch: &Stitch) {
    self.visible = true;
    match stitch {
      Stitch::Full(s) => match s.kind {
        FullStitchKind::Full => self.fullstitches_visible = true,
        FullStitchKind::Petite => self.petitestitches_visible = true,
      },
      Stitch::Part(s) => match s.kind {
        PartStitchKind::Half => self.halfstitches_visible = true,
        PartStitchKind::Quarter => self.quarterstitches_visible = true,
      },
      Stitch::Line(s) => match s.kind {
        LineStitchKind::Back => self.backstitches_visible = true,
        LineStitchKind::Straight => self.straightstitches_visible = true,
      },
      Stitch::Node(s) => match s.kind {
        NodeStitchKind::FrenchKnot => self.frenchknots_visible = true,
        NodeStitchKind::Bead => self.beads_visible = true,
      },
    }
  }
}

/// The state saved by [`LayerAction::Merge`] to be able to revoke it.
#[derive(Debug, Clone, borsh::BorshSerialize, borsh::BorshDeserialize)]
pub struct MergedLayers {
  /// The index of the bottom layer before merging.
  base_index: u32,
  /// The bottom layer before merging.
  base: Layer,
  /// The layers merged into the bottom one, with their indexes before merging, in ascending order.
  upper: Vec<(u32, Layer)>,
  positions: Vec<u32>,
}

/// Merges layers, ordered from bottom to top, into a copy of the first one.
/// Stitches of upper layers replace the ones they conflict with, but a hidden stitch never replaces a visible one.
/// Whatever was visible stays visible.
fn merge_layers(layers: &[&Layer]) -> Layer {
  let mut visibility = LayerVisibility::from(layers[0]);
  let (mut hidden, mut visible) = (Vec::new(), Vec::new());
  for layer in layers {
    let layer_visibility = LayerVisibility::from(*layer);
    for stitch in layer.all_stitches() {
      if layer_visibility.shows(&stitch) {
        visibility.show(&stitch);
        visible.push(stitch);
      } else {
        hidden.push(stitch);
      }
    }
  }

  let mut merged = Layer::new(&layers[0].name);
  visibility.apply_to(&mut merged);
  merged.add_stitches(hidden);
  merged.add_stitches(visible);
  merged
}

/// Returns events which turn the contents of the layer `from` into `to`.
fn replace_layer_events(layer_index: u32, from: &Layer, to: &Layer) -> Vec<EditorEvent> {
  let missing_in = |a: &Layer, b: &Layer| -> Vec<Stitch> {
    a.all_stitches()
      .filter(|stitch| b.get_stitch(stitch) != Some(*stitch))
      .collect()
  };
  vec![
    EditorEvent::StitchesRemove {
      layer_index,
      stitches: missing_in(from, to),
    },
    EditorEvent::StitchesAdd {
      layer_index,
      stitches: missing_in(to, from),
    },
    EditorEvent::LayerUpdateVisibility {
      layer_index,
      visibility: LayerVisibility::from(to),
    },
  ]
}

#[derive(Debug, Clone, borsh::BorshSerialize, borsh::BorshDeserialize)]
pub enum LayerAction {
  Add {
    added_index: Option<u32>,
  },
  Remove {
    layer_index: u32,
    removed_layer: Option<Layer>,
  },
  Rename {
    layer_index: u32,
    name: String,
    old_name: Option<String>,
  },
  UpdateVisibility {
    layer_index: u32,
    visibility: LayerVisibility,
    old_visibility: Option<LayerVisibility>,
  },
  Move {
    old_position: u32,
    new_position: u32,
    old_positions: Option<Vec<u32>>,
  },
  // New actions go last: unsaved changes are stored with the index of the variant.
  /// Merges layers into the bottom one of them, in the visual order.
  Merge {
    layer_indexes: Vec<u32>,
    merged: Option<Box<MergedLayers>>,
  },
}

impl LayerAction {
  pub fn perform(&mut self, embproj: &mut EmbroiderlyProject) -> Result<Vec<EditorEvent>> {
    match self {
      Self::Add { added_index } => {
        let layer = Layer::default();
        let index = embproj.pattern.layers.push(layer.clone());
        added_index.get_or_insert(index);
        Ok(vec![
          EditorEvent::LayerAdd { index, layer },
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::Remove {
        layer_index,
        removed_layer,
      } => {
        let layer = embproj.pattern.layers.remove(*layer_index);
        removed_layer.get_or_insert(layer);
        Ok(vec![
          EditorEvent::LayerRemove(*layer_index),
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::Rename {
        layer_index,
        name,
        old_name,
      } => {
        let layer = &mut embproj.pattern.layers[*layer_index];
        old_name.get_or_insert_with(|| layer.name.clone());
        layer.name.clone_from(name);
        Ok(vec![
          EditorEvent::LayerRename {
            layer_index: *layer_index,
            name: name.clone(),
          },
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::UpdateVisibility {
        layer_index,
        visibility,
        old_visibility,
      } => {
        let layer = &mut embproj.pattern.layers[*layer_index];
        old_visibility.get_or_insert_with(|| LayerVisibility::from(&*layer));
        visibility.apply_to(layer);
        Ok(vec![
          EditorEvent::LayerUpdateVisibility {
            layer_index: *layer_index,
            visibility: visibility.clone(),
          },
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::Move {
        old_position,
        new_position,
        old_positions,
      } => {
        old_positions.get_or_insert_with(|| embproj.pattern.layers.positions().to_vec());
        let new_positions = embproj.pattern.layers.move_layer(*old_position, *new_position);
        Ok(vec![
          EditorEvent::LayerMove(new_positions),
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::Merge { layer_indexes, merged } => {
        let layers = &mut embproj.pattern.layers;
        if let Some(&index) = layer_indexes.iter().find(|&&index| layers.get(index).is_none()) {
          return Err(Error::LayerNotFound(index));
        }

        let positions = layers.positions().to_vec();
        // Positions go from top to bottom.
        let bottom_to_top: Vec<u32> = positions
          .iter()
          .rev()
          .copied()
          .filter(|index| layer_indexes.contains(index))
          .collect();
        let [base_index, upper_indexes @ ..] = bottom_to_top.as_slice() else {
          return Ok(vec![]);
        };

        let base = layers[*base_index].clone();
        let result = merge_layers(&bottom_to_top.iter().map(|&index| &layers[index]).collect::<Vec<_>>());
        let mut events = replace_layer_events(*base_index, &base, &result);
        layers[*base_index] = result;

        let mut upper_indexes = upper_indexes.to_vec();
        upper_indexes.sort_unstable();
        // Remove from the end, so the remaining indexes stay valid.
        let mut upper = Vec::with_capacity(upper_indexes.len());
        for &index in upper_indexes.iter().rev() {
          upper.push((index, layers.remove(index)));
          events.push(EditorEvent::LayerRemove(index));
        }
        upper.reverse();

        merged.get_or_insert_with(|| {
          Box::new(MergedLayers {
            base_index: *base_index,
            base,
            upper,
            positions,
          })
        });
        events.push(EditorEvent::PatternChanged(embproj.id));
        Ok(events)
      }
    }
  }

  pub fn revoke(&mut self, embproj: &mut EmbroiderlyProject) -> Result<Vec<EditorEvent>> {
    match self {
      Self::Add { added_index } => {
        let index = added_index.take().ok_or(Error::ActionNotPerformed)?;
        embproj.pattern.layers.remove(index);
        Ok(vec![
          EditorEvent::LayerRemove(index),
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::Remove {
        layer_index,
        removed_layer,
      } => {
        let layer = removed_layer.take().ok_or(Error::ActionNotPerformed)?;
        embproj.pattern.layers.insert(*layer_index, layer.clone());
        Ok(vec![
          EditorEvent::LayerAdd {
            index: *layer_index,
            layer,
          },
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::Rename {
        layer_index, old_name, ..
      } => {
        let old = old_name.take().ok_or(Error::ActionNotPerformed)?;
        embproj.pattern.layers[*layer_index].name.clone_from(&old);
        Ok(vec![
          EditorEvent::LayerRename {
            layer_index: *layer_index,
            name: old,
          },
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::UpdateVisibility {
        layer_index,
        old_visibility,
        ..
      } => {
        let old = old_visibility.take().ok_or(Error::ActionNotPerformed)?;
        old.apply_to(&mut embproj.pattern.layers[*layer_index]);
        Ok(vec![
          EditorEvent::LayerUpdateVisibility {
            layer_index: *layer_index,
            visibility: old,
          },
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::Move { old_positions, .. } => {
        let old = old_positions.take().ok_or(Error::ActionNotPerformed)?;
        embproj.pattern.layers.set_positions(old.clone());
        Ok(vec![
          EditorEvent::LayerMove(old),
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::Merge { merged, .. } => {
        let MergedLayers {
          base_index,
          base,
          upper,
          positions,
        } = *merged.take().ok_or(Error::ActionNotPerformed)?;
        let layers = &mut embproj.pattern.layers;

        let mut events = Vec::with_capacity(upper.len() + 5);
        for (index, layer) in upper {
          layers.insert(index, layer.clone());
          events.push(EditorEvent::LayerAdd { index, layer });
        }
        events.extend(replace_layer_events(base_index, &layers[base_index], &base));
        layers[base_index] = base;

        layers.set_positions(positions.clone());
        events.push(EditorEvent::LayerMove(positions));
        events.push(EditorEvent::PatternChanged(embproj.id));
        Ok(events)
      }
    }
  }
}
