//! Replaces discontinued DMC numbers with their official replacements when a pattern is opened.
//!
//! The replaced palette item gets the new number, name and color, and its name is marked with ` (upd)`,
//! so it is visible in the palette and in the PDF legend that the thread was updated.

use embroiderly_pattern::{Blend, EmbroiderlyProject, PaletteItem};

/// Marker appended to the name of an updated palette item.
pub const UPDATED_MARKER: &str = " (upd)";

/// `(discontinued number, replacement number, replacement name, replacement color)`.
const REPLACEMENTS: &[(&str, &str, &str, &str)] = &[
  ("504", "3813", "Blue Green-LT", "9DC4B2"),
  ("731", "732", "Olive Green", "847E2A"),
  ("776", "3326", "Rose-LT", "EFABB0"),
  ("781", "782", "Topaz-DK", "B4832B"),
  ("806", "3760", "Wedgewood-MD", "528DAE"),
  ("971", "740", "Tangerine", "F57419"),
  ("3773", "407", "Desert Sand-DK", "BD977A"),
];

fn is_dmc(brand: &str) -> bool {
  brand.trim().eq_ignore_ascii_case("DMC")
}

fn replacement_for(number: &str) -> Option<&'static (&'static str, &'static str, &'static str, &'static str)> {
  let number = number.trim().trim_start_matches('0');
  REPLACEMENTS.iter().find(|(old, ..)| *old == number)
}

fn update_blend(blend: &mut Blend) -> bool {
  if !is_dmc(&blend.brand) {
    return false;
  }
  match replacement_for(&blend.number) {
    Some((_, new, ..)) => {
      blend.number = (*new).to_owned();
      true
    }
    None => false,
  }
}

/// Updates a single palette item. Returns `true` if anything was changed.
pub fn update_palette_item(item: &mut PaletteItem) -> bool {
  if let Some(blends) = item.blends.as_mut().filter(|b| !b.is_empty()) {
    let mut changed = false;
    for blend in blends.iter_mut() {
      changed |= update_blend(blend);
    }
    if changed && !item.name.ends_with(UPDATED_MARKER) {
      item.name.push_str(UPDATED_MARKER);
    }
    return changed;
  }

  if !is_dmc(&item.brand) {
    return false;
  }
  match replacement_for(&item.number) {
    Some((_, new, name, color)) => {
      item.number = (*new).to_owned();
      item.name = format!("{name}{UPDATED_MARKER}");
      item.color = (*color).to_owned();
      true
    }
    None => false,
  }
}

/// Updates all palette items of the project. Returns the number of changed items.
pub fn update_discontinued_dmc(embproj: &mut EmbroiderlyProject) -> usize {
  let palette = &mut embproj.pattern.palette;
  let mut changed = 0;
  for index in 0..palette.len() {
    if let Some(item) = palette.get_mut(index as u32)
      && update_palette_item(item)
    {
      changed += 1;
    }
  }
  changed
}

#[cfg(test)]
mod tests {
  use super::*;

  fn item(brand: &str, number: &str, name: &str) -> PaletteItem {
    PaletteItem {
      brand: brand.to_owned(),
      number: number.to_owned(),
      name: name.to_owned(),
      color: "000000".to_owned(),
      blends: None,
      symbol: None,
    }
  }

  #[test]
  fn replaces_discontinued_dmc() {
    let mut it = item("DMC", "781", "Topaz-VY DK");
    assert!(update_palette_item(&mut it));
    assert_eq!(it.number, "782");
    assert_eq!(it.name, "Topaz-DK (upd)");
    assert_eq!(it.color, "B4832B");
    // Idempotent.
    assert!(!update_palette_item(&mut it));
    assert_eq!(it.name, "Topaz-DK (upd)");
  }

  #[test]
  fn handles_leading_zeros_and_case() {
    let mut it = item("dmc", "0504", "x");
    assert!(update_palette_item(&mut it));
    assert_eq!(it.number, "3813");
  }

  #[test]
  fn keeps_other_brands_and_numbers() {
    let mut a = item("Anchor", "781", "x");
    let mut b = item("DMC", "310", "Black");
    assert!(!update_palette_item(&mut a));
    assert!(!update_palette_item(&mut b));
    assert_eq!(a.number, "781");
    assert_eq!(b.name, "Black");
  }

  #[test]
  fn updates_blends() {
    let mut it = item("Blends", "", "Blend");
    it.blends = Some(vec![
      Blend {
        brand: "DMC".to_owned(),
        number: "971".to_owned(),
      },
      Blend {
        brand: "DMC".to_owned(),
        number: "310".to_owned(),
      },
    ]);
    assert!(update_palette_item(&mut it));
    let blends = it.blends.as_ref().unwrap();
    assert_eq!(blends[0].number, "740");
    assert_eq!(blends[1].number, "310");
    assert_eq!(it.name, "Blend (upd)");
  }
}
