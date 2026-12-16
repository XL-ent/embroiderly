use embroiderly_pattern::{BrandPaletteItem, EmbroiderlyProject, PaletteItem, PaletteSettings, Stitch, Symbol};

use crate::EditorEvent;
use crate::error::{Error, Result};

#[cfg(test)]
#[path = "palette.test.rs"]
mod tests;

/// Specifies how palette items should be sorted.
#[derive(Debug, Clone, Copy, PartialEq, Eq, borsh::BorshSerialize, borsh::BorshDeserialize)]
pub enum SortPaletteBy {
  /// Sort by brand and number alphanumerically.
  BrandAndNumber,
}

/// The state saved by [`PaletteAction::MergeItems`] to be able to revoke it.
#[derive(Debug, Clone, borsh::BorshSerialize, borsh::BorshDeserialize)]
pub struct MergedPaletteItem {
  /// The removed palette item.
  palitem: PaletteItem,
  /// The visual order of the palette before the merge.
  positions: Vec<u32>,
  /// The original stitches of the removed palette item, grouped by layer index.
  stitches: Vec<(u32, Vec<Stitch>)>,
}

#[derive(Debug, Clone, borsh::BorshSerialize, borsh::BorshDeserialize)]
pub enum PaletteAction {
  AddItem {
    palitem: PaletteItem,
  },
  RemoveItems {
    palindexes: Vec<u32>,
    saved_palitems: Option<Vec<PaletteItem>>,
    saved_conflicts: Option<Vec<Stitch>>,
  },
  UpdateDisplaySettings {
    settings: PaletteSettings,
    old_settings: Option<PaletteSettings>,
  },
  Sort {
    sort_by: SortPaletteBy,
    old_positions: Option<Vec<u32>>,
  },
  Reorder {
    old_position: u32,
    new_position: u32,
    old_positions: Option<Vec<u32>>,
  },
  SetSymbol {
    palindex: u32,
    symbol: Option<Symbol>,
    old_symbol: Option<Option<Symbol>>,
  },
  /// Replaces the thread (brand, number, name, color and blends) of a palette item, keeping its symbol.
  /// Stitches reference palette items by index, so the whole pattern gets recolored.
  SetThread {
    palindex: u32,
    thread: Box<BrandPaletteItem>,
    old_palitem: Option<Box<PaletteItem>>,
  },
  /// Merges the palette item `from` into the palette item `into`:
  /// all stitches of `from` get the color of `into`, then `from` is removed from the palette.
  /// New variants must be added at the end to keep saved history compatible.
  MergeItems {
    from: u32,
    into: u32,
    saved: Option<Box<MergedPaletteItem>>,
  },
}

/// Returns a copy of the stitch with another palette index.
const fn with_palindex(stitch: Stitch, palindex: u32) -> Stitch {
  match stitch {
    Stitch::Full(mut s) => {
      s.palindex = palindex;
      Stitch::Full(s)
    }
    Stitch::Part(mut s) => {
      s.palindex = palindex;
      Stitch::Part(s)
    }
    Stitch::Line(mut s) => {
      s.palindex = palindex;
      Stitch::Line(s)
    }
    Stitch::Node(mut s) => {
      s.palindex = palindex;
      Stitch::Node(s)
    }
  }
}

/// The index of `into` after `from` is removed from the palette.
const fn merged_index(from: u32, into: u32) -> u32 {
  if into > from { into - 1 } else { into }
}

impl PaletteAction {
  pub fn perform(&mut self, embproj: &mut EmbroiderlyProject) -> Result<Vec<EditorEvent>> {
    match self {
      Self::AddItem { palitem } => {
        embproj.pattern.palette.push(palitem.clone());
        let palindex = (embproj.pattern.palette.len() - 1) as u32;
        Ok(vec![
          EditorEvent::PaletteAddItem {
            palitem: palitem.clone(),
            palindex,
          },
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::RemoveItems {
        palindexes,
        saved_palitems,
        saved_conflicts,
      } => {
        palindexes.sort_unstable();
        let mut palitems = Vec::with_capacity(palindexes.len());
        for &palindex in palindexes.iter().rev() {
          palitems.push(embproj.pattern.palette.remove(palindex));
        }
        // Reverse to restore in the order of `palindexes`.
        palitems.reverse();

        let conflicts = embproj.pattern.remove_stitches_by_palindexes(palindexes);
        saved_palitems.get_or_insert_with(|| palitems.clone());
        saved_conflicts.get_or_insert_with(|| conflicts.clone());

        Ok(vec![
          EditorEvent::PaletteRemoveItems(palindexes.clone()),
          EditorEvent::StitchesRemove {
            layer_index: 0,
            stitches: conflicts,
          },
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::UpdateDisplaySettings { settings, old_settings } => {
        let prev = embproj.pattern.palette.settings();
        embproj.pattern.palette.set_settings(*settings);
        old_settings.get_or_insert(prev);
        Ok(vec![
          EditorEvent::PaletteUpdateDisplaySettings(*settings),
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::Sort { sort_by, old_positions } => {
        old_positions.get_or_insert_with(|| embproj.pattern.palette.positions().to_vec());
        let new_positions = match sort_by {
          SortPaletteBy::BrandAndNumber => embproj.pattern.palette.sort_by_brand_and_number(),
        };
        Ok(vec![
          EditorEvent::PaletteSort(new_positions),
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::Reorder {
        old_position,
        new_position,
        old_positions,
      } => {
        old_positions.get_or_insert_with(|| embproj.pattern.palette.positions().to_vec());
        let new_positions = embproj
          .pattern
          .palette
          .reorder_palette_items(*old_position, *new_position);
        Ok(vec![
          EditorEvent::PaletteReorder(new_positions),
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::SetSymbol {
        palindex,
        symbol,
        old_symbol,
      } => {
        if old_symbol.is_none() {
          let prev = embproj
            .pattern
            .palette
            .get(*palindex)
            .and_then(|item| item.symbol.clone());
          *old_symbol = Some(prev);
        }
        if let Some(palitem) = embproj.pattern.palette.get_mut(*palindex) {
          palitem.symbol.clone_from(symbol);
        }
        Ok(vec![
          EditorEvent::PaletteSetSymbol {
            palindex: *palindex,
            symbol: symbol.clone(),
          },
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::SetThread {
        palindex,
        thread,
        old_palitem,
      } => {
        // Duplicates are allowed: the user confirms them in the UI.
        let palitem = embproj
          .pattern
          .palette
          .get_mut(*palindex)
          .ok_or(Error::PaletteItemNotFound(*palindex))?;
        old_palitem.get_or_insert_with(|| Box::new(palitem.clone()));

        palitem.brand.clone_from(&thread.brand);
        palitem.number.clone_from(&thread.number);
        palitem.name.clone_from(&thread.name);
        palitem.color.clone_from(&thread.color);
        palitem.blends.clone_from(&thread.blends);

        Ok(vec![
          EditorEvent::PaletteSetThread {
            palindex: *palindex,
            palitem: palitem.clone(),
          },
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::MergeItems { from, into, saved } => {
        let (from, into) = (*from, *into);
        let palette = &mut embproj.pattern.palette;
        if from == into {
          return Err(Error::PaletteItemNotFound(from));
        }
        palette.get(from).ok_or(Error::PaletteItemNotFound(from))?;
        palette.get(into).ok_or(Error::PaletteItemNotFound(into))?;

        let positions = palette.positions().to_vec();
        let palitem = palette.remove(from);
        let palsize = palette.len() as u32;
        let new_into = merged_index(from, into);

        let mut events = Vec::new();
        let mut recolored = Vec::new();
        let mut originals = Vec::new();
        for (layer_index, layer) in embproj.pattern.layers.iter_mut().enumerate() {
          let layer_index = layer_index as u32;
          // Removes the stitches of `from` and shifts the palette indexes of the following items.
          let removed = layer.remove_stitches_by_palindexes(&[from]);
          let stitches: Vec<Stitch> = removed.iter().map(|&s| with_palindex(s, new_into)).collect();
          // The positions are free now, so the stitches can be inserted directly.
          layer.restore_stitches(stitches.clone(), &[], palsize);
          if !removed.is_empty() {
            events.push(EditorEvent::StitchesRemove {
              layer_index,
              stitches: removed.clone(),
            });
            recolored.push((layer_index, stitches));
            originals.push((layer_index, removed));
          }
        }

        events.push(EditorEvent::PaletteRemoveItems(vec![from]));
        for (layer_index, stitches) in recolored {
          events.push(EditorEvent::StitchesAdd { layer_index, stitches });
        }
        events.push(EditorEvent::PatternChanged(embproj.id));

        saved.get_or_insert_with(|| {
          Box::new(MergedPaletteItem {
            palitem,
            positions,
            stitches: originals,
          })
        });
        Ok(events)
      }
    }
  }

  pub fn revoke(&mut self, embproj: &mut EmbroiderlyProject) -> Result<Vec<EditorEvent>> {
    match self {
      Self::AddItem { .. } => {
        embproj.pattern.palette.pop();
        let removed_index = embproj.pattern.palette.len() as u32;
        Ok(vec![
          EditorEvent::PaletteRemoveItems(vec![removed_index]),
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::RemoveItems {
        palindexes,
        saved_palitems,
        saved_conflicts,
      } => {
        let palitems = saved_palitems.take().ok_or(Error::ActionNotPerformed)?;
        let conflicts = saved_conflicts.take().ok_or(Error::ActionNotPerformed)?;

        for (index, &palindex) in palindexes.iter().enumerate() {
          embproj.pattern.palette.insert(palindex, palitems[index].clone());
        }

        let palette_len = embproj.pattern.palette.len() as u32;
        embproj
          .pattern
          .restore_stitches(0, conflicts.clone(), palindexes, palette_len);

        let mut events: Vec<EditorEvent> = palindexes
          .iter()
          .enumerate()
          .map(|(index, &palindex)| EditorEvent::PaletteAddItem {
            palitem: palitems[index].clone(),
            palindex,
          })
          .collect();

        events.push(EditorEvent::StitchesAdd {
          layer_index: 0,
          stitches: conflicts,
        });
        events.push(EditorEvent::PatternChanged(embproj.id));
        Ok(events)
      }
      Self::UpdateDisplaySettings { old_settings, .. } => {
        let old = old_settings.take().ok_or(Error::ActionNotPerformed)?;
        embproj.pattern.palette.set_settings(old);
        Ok(vec![
          EditorEvent::PaletteUpdateDisplaySettings(old),
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::Sort { old_positions, .. } => {
        let old = old_positions.take().ok_or(Error::ActionNotPerformed)?;
        embproj.pattern.palette.set_positions(old.clone());
        Ok(vec![
          EditorEvent::PaletteSort(old),
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::Reorder { old_positions, .. } => {
        let old = old_positions.take().ok_or(Error::ActionNotPerformed)?;
        embproj.pattern.palette.set_positions(old.clone());
        Ok(vec![
          EditorEvent::PaletteReorder(old),
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::SetSymbol {
        palindex, old_symbol, ..
      } => {
        let old = old_symbol.take().ok_or(Error::ActionNotPerformed)?;
        if let Some(palitem) = embproj.pattern.palette.get_mut(*palindex) {
          palitem.symbol.clone_from(&old);
        }
        Ok(vec![
          EditorEvent::PaletteSetSymbol {
            palindex: *palindex,
            symbol: old,
          },
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::SetThread {
        palindex, old_palitem, ..
      } => {
        let old = old_palitem.take().ok_or(Error::ActionNotPerformed)?;
        let palitem = embproj
          .pattern
          .palette
          .get_mut(*palindex)
          .ok_or(Error::PaletteItemNotFound(*palindex))?;
        palitem.clone_from(&old);
        Ok(vec![
          EditorEvent::PaletteSetThread {
            palindex: *palindex,
            palitem: *old,
          },
          EditorEvent::PatternChanged(embproj.id),
        ])
      }
      Self::MergeItems { from, into, saved } => {
        let (from, into) = (*from, *into);
        let MergedPaletteItem {
          palitem,
          positions,
          stitches,
        } = *saved.take().ok_or(Error::ActionNotPerformed)?;
        let new_into = merged_index(from, into);

        let mut events = Vec::new();
        // Remove the recolored stitches first (stitches are compared by position and kind, not by color).
        for (layer_index, originals) in &stitches {
          let layer = embproj
            .pattern
            .layers
            .get_mut(*layer_index)
            .ok_or(Error::ActionNotPerformed)?;
          let recolored: Vec<Stitch> = originals.iter().map(|&s| with_palindex(s, new_into)).collect();
          layer.remove_stitches(recolored.clone());
          events.push(EditorEvent::StitchesRemove {
            layer_index: *layer_index,
            stitches: recolored,
          });
        }

        embproj.pattern.palette.insert(from, palitem.clone());
        embproj.pattern.palette.set_positions(positions.clone());
        let palsize = embproj.pattern.palette.len() as u32;
        events.push(EditorEvent::PaletteAddItem {
          palitem,
          palindex: from,
        });
        events.push(EditorEvent::PaletteReorder(positions));

        // Shift the palette indexes in every layer and put the original stitches back.
        for (layer_index, layer) in embproj.pattern.layers.iter_mut().enumerate() {
          let layer_index = layer_index as u32;
          let originals = stitches
            .iter()
            .find(|(index, _)| *index == layer_index)
            .map_or_default(|(_, s)| s.clone());
          layer.restore_stitches(originals.clone(), &[from], palsize);
          if !originals.is_empty() {
            events.push(EditorEvent::StitchesAdd {
              layer_index,
              stitches: originals,
            });
          }
        }

        events.push(EditorEvent::PatternChanged(embproj.id));
        Ok(events)
      }
    }
  }
}
