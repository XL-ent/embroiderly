//! Post-processing of exported PDFs for Pattern Keeper.
//!
//! Typst (via krilla) embeds every font as a subset whose glyphs are renumbered and which has no `cmap` table.
//! PDF viewers render such fonts fine, but Pattern Keeper reads the chart symbols from the embedded font programs
//! and can't display (or even misidentifies) them.
//!
//! Patterns that Pattern Keeper reads well (e.g. from Pattern Maker, printed with "Microsoft: Print To PDF")
//! embed the symbol fonts with their original glyph IDs and `cmap` tables.
//! This module rewrites the exported PDF the same way for the symbol fonts:
//! - the font program is replaced with the original (complete) font,
//! - character codes in the content streams, widths and the `ToUnicode` map are switched to the original glyph IDs,
//!   so that `CIDToGIDMap /Identity` keeps working.
//!
//! Text fonts stay subset, but get a `cmap` table built from their `ToUnicode` maps.
//!
//! Pattern Keeper renders such PDFs slowly. Two more changes make it fast (tested by hand in Pattern Keeper):
//! - the outlines of the symbol-font glyphs that the PDF doesn't use are removed
//!   (glyph IDs, `cmap` and metrics stay as they are),
//! - ICC-based color spaces are replaced with the device color spaces (`DeviceRGB`, `DeviceGray`),
//!   like in the PDFs from Pattern Maker.

use std::collections::{BTreeMap, HashMap, HashSet};
use std::fmt::Write as _;

use anyhow::{Context as _, Result, anyhow};
use lopdf::content::Content;
use lopdf::{Dictionary, Document, Object, ObjectId, Stream, StringFormat};

/// A symbol font to embed completely.
pub struct SymbolFont<'a> {
  /// The PostScript name, which is used as the `BaseFont` (without a subset tag) in PDF.
  pub post_script_name: String,
  /// The font file data. Must be a single font (not a collection).
  pub data: &'a [u8],
}

/// Embeds the given symbol fonts completely and with their original glyph IDs,
/// and adds `cmap` tables to the other (subset) fonts.
pub fn embed_symbol_fonts(pdf: Vec<u8>, fonts: &[SymbolFont<'_>]) -> Result<Vec<u8>> {
  let mut doc = Document::load_mem(&pdf).context("Failed to parse the exported PDF")?;

  // Font dictionaries (Type0) to rewrite with their glyph remapping (subset GID -> original GID).
  let mut remaps: HashMap<ObjectId, HashMap<u16, u16>> = HashMap::new();
  // One font program per font, shared by all font dictionaries that use it.
  let mut font_files: HashMap<String, ObjectId> = HashMap::new();
  // The glyphs used by each font (by the original GIDs), to strip the outlines of the others.
  let mut used_glyphs: HashMap<String, (&[u8], HashSet<u16>)> = HashMap::new();

  let type0_ids: Vec<ObjectId> = doc
    .objects
    .iter()
    .filter_map(|(id, obj)| {
      let dict = obj.as_dict().ok()?;
      let is_type0 = dict.get(b"Subtype").and_then(Object::as_name).ok() == Some(b"Type0".as_slice());
      is_type0.then_some(*id)
    })
    .collect();

  for type0_id in type0_ids {
    let base_font = {
      let dict = doc.get_dictionary(type0_id)?;
      String::from_utf8_lossy(dict.get(b"BaseFont")?.as_name()?).into_owned()
    };
    let post_script_name = strip_subset_tag(&base_font);
    let Some(font) = fonts.iter().find(|font| font.post_script_name == post_script_name) else {
      continue;
    };
    let face =
      ttf_parser::Face::parse(font.data, 0).map_err(|e| anyhow!("Failed to parse font {post_script_name}: {e}"))?;

    // Subset GID (== CID) -> Unicode text, from the `ToUnicode` map.
    let to_unicode_id = doc.get_dictionary(type0_id)?.get(b"ToUnicode")?.as_reference()?;
    let to_unicode = parse_to_unicode(&doc.get_object(to_unicode_id)?.as_stream()?.decompressed_content()?);

    // Subset GID -> original GID, via the original font's `cmap`.
    let mut remap = HashMap::new();
    remap.insert(0, 0);
    for (&cid, text) in &to_unicode {
      let mut chars = text.chars();
      if let (Some(ch), None) = (chars.next(), chars.next())
        && let Some(gid) = face.glyph_index(ch)
      {
        remap.insert(cid, gid.0);
      }
    }

    // The font program (written below, once all used glyphs are known).
    let font_file_id = *font_files
      .entry(post_script_name.to_string())
      .or_insert_with(|| doc.add_object(Object::Null));
    used_glyphs
      .entry(post_script_name.to_string())
      .or_insert_with(|| (font.data, HashSet::new()))
      .1
      .extend(remap.values().copied());

    // Rewrite the CIDFont and its descriptor.
    let cid_font_id = doc.get_dictionary(type0_id)?.get(b"DescendantFonts")?.as_array()?[0].as_reference()?;
    let descriptor_id = doc
      .get_dictionary(cid_font_id)?
      .get(b"FontDescriptor")?
      .as_reference()?;

    let units_per_em = f64::from(face.units_per_em());
    let mut widths: BTreeMap<u16, i64> = BTreeMap::new();
    for &gid in remap.values() {
      let advance = face.glyph_hor_advance(ttf_parser::GlyphId(gid)).unwrap_or(0);
      widths.insert(gid, (f64::from(advance) * 1000.0 / units_per_em).round() as i64);
    }
    let w: Vec<Object> = widths
      .iter()
      .flat_map(|(&gid, &width)| {
        [
          Object::Integer(i64::from(gid)),
          Object::Array(vec![Object::Integer(width)]),
        ]
      })
      .collect();

    {
      let cid_font = doc.get_dictionary_mut(cid_font_id)?;
      cid_font.set("BaseFont", Object::Name(post_script_name.as_bytes().to_vec()));
      cid_font.set("W", Object::Array(w));
      cid_font.set("CIDToGIDMap", Object::Name(b"Identity".to_vec()));
    }
    {
      let descriptor = doc.get_dictionary_mut(descriptor_id)?;
      descriptor.set("FontName", Object::Name(post_script_name.as_bytes().to_vec()));
      descriptor.set("FontFile2", Object::Reference(font_file_id));
      // Only valid for subsets.
      descriptor.remove(b"CIDSet");
    }
    doc
      .get_dictionary_mut(type0_id)?
      .set("BaseFont", Object::Name(post_script_name.as_bytes().to_vec()));

    // A new `ToUnicode` map keyed by the original glyph IDs.
    let new_to_unicode = to_unicode
      .iter()
      .filter_map(|(cid, text)| remap.get(cid).map(|&gid| (gid, text.clone())))
      .collect::<BTreeMap<_, _>>();
    let mut stream = Stream::new(Dictionary::new(), write_to_unicode(&new_to_unicode));
    let _ = stream.compress();
    *doc.get_object_mut(to_unicode_id)? = Object::Stream(stream);

    remaps.insert(type0_id, remap);
  }

  for (name, (data, glyphs)) in &used_glyphs {
    let data = strip_unused_glyphs(data, glyphs).unwrap_or_else(|| data.to_vec());
    let mut dict = Dictionary::new();
    dict.set("Length1", data.len() as i64);
    let mut stream = Stream::new(dict, data);
    let _ = stream.compress();
    *doc.get_object_mut(font_files[name])? = Object::Stream(stream);
  }

  use_device_color_spaces(&mut doc);

  // The other (text) fonts stay subset, but get a `cmap` table built from their `ToUnicode` maps,
  // like the fonts in the PDFs that Pattern Keeper reads well (it reads the legend text with them).
  let other_type0_ids: Vec<ObjectId> = doc
    .objects
    .iter()
    .filter_map(|(id, obj)| {
      let dict = obj.as_dict().ok()?;
      let is_type0 = dict.get(b"Subtype").and_then(Object::as_name).ok() == Some(b"Type0".as_slice());
      (is_type0 && !remaps.contains_key(id)).then_some(*id)
    })
    .collect();
  let mut patched_font_files = HashSet::new();
  for type0_id in other_type0_ids {
    let _ = add_cmap_to_font(&mut doc, type0_id, &mut patched_font_files);
  }

  // Rewrite the character codes in every content stream that uses the fonts.
  let mut visited = HashSet::new();
  let pages: Vec<ObjectId> = doc.get_pages().into_values().collect();
  for page_id in pages {
    let resources = page_resources(&doc, page_id);
    let contents = page_contents(&doc, page_id);
    for content_id in contents {
      rewrite_content_stream(&mut doc, content_id, resources.as_ref(), &remaps, &mut visited)?;
    }
  }

  let mut out = Vec::new();
  doc.save_to(&mut out).context("Failed to write the PDF")?;
  Ok(out)
}

/// Adds a `cmap` table (built from the `ToUnicode` map) to the embedded TrueType font program of a Type0 font.
fn add_cmap_to_font(doc: &mut Document, type0_id: ObjectId, patched: &mut HashSet<ObjectId>) -> Result<()> {
  let to_unicode_id = doc.get_dictionary(type0_id)?.get(b"ToUnicode")?.as_reference()?;
  let to_unicode = parse_to_unicode(&doc.get_object(to_unicode_id)?.as_stream()?.decompressed_content()?);
  let cid_font_id = doc.get_dictionary(type0_id)?.get(b"DescendantFonts")?.as_array()?[0].as_reference()?;
  let descriptor_id = doc
    .get_dictionary(cid_font_id)?
    .get(b"FontDescriptor")?
    .as_reference()?;
  let font_file_id = doc.get_dictionary(descriptor_id)?.get(b"FontFile2")?.as_reference()?;
  if !patched.insert(font_file_id) {
    return Ok(());
  }

  // Character -> glyph ID (== CID with `CIDToGIDMap /Identity`), single BMP characters only.
  let mut mappings: BTreeMap<u16, u16> = BTreeMap::new();
  for (&cid, text) in &to_unicode {
    let mut units = text.encode_utf16();
    if let (Some(unit), None) = (units.next(), units.next())
      && unit != 0xFFFF
    {
      mappings.entry(unit).or_insert(cid);
    }
  }
  if mappings.is_empty() {
    return Ok(());
  }

  let data = doc.get_object(font_file_id)?.as_stream()?.decompressed_content()?;
  let Some(font) = add_sfnt_table(&data, *b"cmap", &build_cmap(&mappings)) else {
    return Ok(());
  };

  let mut dict = Dictionary::new();
  dict.set("Length1", font.len() as i64);
  let mut stream = Stream::new(dict, font);
  let _ = stream.compress();
  *doc.get_object_mut(font_file_id)? = Object::Stream(stream);
  Ok(())
}

/// Builds a `cmap` table with a single format 4 subtable (Windows, Unicode BMP).
fn build_cmap(mappings: &BTreeMap<u16, u16>) -> Vec<u8> {
  // One segment per character, plus the required final 0xFFFF segment.
  let mut segments: Vec<(u16, u16)> = mappings.iter().map(|(&ch, &gid)| (ch, gid)).collect();
  segments.push((0xFFFF, 0));
  let seg_count = segments.len() as u16;
  let seg_count_x2 = seg_count * 2;
  let entry_selector = 15 - seg_count.leading_zeros() as u16; // floor(log2(seg_count))
  let search_range = 2 * (1 << entry_selector);
  let range_shift = seg_count_x2 - search_range;

  let mut sub = Vec::new();
  let length = 16 + 8 * usize::from(seg_count);
  for value in [
    4u16,
    length as u16,
    0,
    seg_count_x2,
    search_range,
    entry_selector,
    range_shift,
  ] {
    sub.extend_from_slice(&value.to_be_bytes());
  }
  for &(ch, _) in &segments {
    sub.extend_from_slice(&ch.to_be_bytes()); // endCode
  }
  sub.extend_from_slice(&0u16.to_be_bytes()); // reservedPad
  for &(ch, _) in &segments {
    sub.extend_from_slice(&ch.to_be_bytes()); // startCode
  }
  for &(ch, gid) in &segments {
    let delta = if ch == 0xFFFF { 1 } else { gid.wrapping_sub(ch) };
    sub.extend_from_slice(&delta.to_be_bytes()); // idDelta
  }
  for _ in &segments {
    sub.extend_from_slice(&0u16.to_be_bytes()); // idRangeOffset
  }

  let mut table = Vec::new();
  table.extend_from_slice(&0u16.to_be_bytes()); // version
  table.extend_from_slice(&1u16.to_be_bytes()); // numTables
  table.extend_from_slice(&3u16.to_be_bytes()); // platformID: Windows
  table.extend_from_slice(&1u16.to_be_bytes()); // encodingID: Unicode BMP
  table.extend_from_slice(&12u32.to_be_bytes()); // offset
  table.extend_from_slice(&sub);
  table
}

/// Adds (or replaces) a table in a TrueType font file. Returns `None` if the data isn't a TrueType font.
fn add_sfnt_table(data: &[u8], tag: [u8; 4], table: &[u8]) -> Option<Vec<u8>> {
  replace_sfnt_tables(data, &[(tag, table.to_vec())])
}

/// Rebuilds an sfnt (TrueType) font with the given tables added or replaced.
fn replace_sfnt_tables(data: &[u8], replacements: &[([u8; 4], Vec<u8>)]) -> Option<Vec<u8>> {
  let read_u16 =
    |offset: usize| -> Option<u16> { Some(u16::from_be_bytes(data.get(offset..offset + 2)?.try_into().ok()?)) };
  let read_u32 =
    |offset: usize| -> Option<u32> { Some(u32::from_be_bytes(data.get(offset..offset + 4)?.try_into().ok()?)) };

  let version = read_u32(0)?;
  if version != 0x0001_0000 && version != u32::from_be_bytes(*b"true") {
    return None;
  }
  let num_tables = usize::from(read_u16(4)?);

  let mut tables: BTreeMap<[u8; 4], Vec<u8>> = BTreeMap::new();
  for i in 0..num_tables {
    let record = 12 + 16 * i;
    let tag: [u8; 4] = data.get(record..record + 4)?.try_into().ok()?;
    let offset = read_u32(record + 8)? as usize;
    let length = read_u32(record + 12)? as usize;
    tables.insert(tag, data.get(offset..offset + length)?.to_vec());
  }
  for (tag, table) in replacements {
    tables.insert(*tag, table.clone());
  }
  if let Some(head) = tables.get_mut(b"head")
    && head.len() >= 12
  {
    head[8..12].copy_from_slice(&[0; 4]); // checkSumAdjustment, recomputed below
  }

  let checksum = |bytes: &[u8]| -> u32 {
    bytes.chunks(4).fold(0u32, |sum, chunk| {
      let mut word = [0u8; 4];
      word[..chunk.len()].copy_from_slice(chunk);
      sum.wrapping_add(u32::from_be_bytes(word))
    })
  };

  let num_tables = tables.len() as u16;
  let entry_selector = 15 - num_tables.leading_zeros() as u16;
  let search_range = 16 * (1u16 << entry_selector);
  let range_shift = num_tables * 16 - search_range;

  let mut out = Vec::new();
  out.extend_from_slice(&version.to_be_bytes());
  for value in [num_tables, search_range, entry_selector, range_shift] {
    out.extend_from_slice(&value.to_be_bytes());
  }
  let mut offset = 12 + 16 * tables.len();
  let mut body = Vec::new();
  let mut head_offset = None;
  for (tag, table) in &tables {
    out.extend_from_slice(tag);
    out.extend_from_slice(&checksum(table).to_be_bytes());
    out.extend_from_slice(&(offset as u32).to_be_bytes());
    out.extend_from_slice(&(table.len() as u32).to_be_bytes());
    if tag == b"head" {
      head_offset = Some(offset);
    }
    body.extend_from_slice(table);
    while body.len() % 4 != 0 {
      body.push(0);
    }
    offset = 12 + 16 * tables.len() + body.len();
  }
  out.extend_from_slice(&body);

  if let Some(head_offset) = head_offset {
    let adjustment = 0xB1B0_AFBAu32.wrapping_sub(checksum(&out));
    out[head_offset + 8..head_offset + 12].copy_from_slice(&adjustment.to_be_bytes());
  }

  Some(out)
}

/// Removes the outlines of all glyphs except the given ones (and the components they use) from a TrueType font.
/// Glyph IDs, `cmap` and metrics stay the same. Returns `None` for fonts without `glyf` outlines.
fn strip_unused_glyphs(data: &[u8], keep: &HashSet<u16>) -> Option<Vec<u8>> {
  let face = ttf_parser::RawFace::parse(data, 0).ok()?;
  let head = face.table(ttf_parser::Tag::from_bytes(b"head"))?;
  let maxp = face.table(ttf_parser::Tag::from_bytes(b"maxp"))?;
  let loca = face.table(ttf_parser::Tag::from_bytes(b"loca"))?;
  let glyf = face.table(ttf_parser::Tag::from_bytes(b"glyf"))?;

  let read_u16 = |bytes: &[u8], offset: usize| -> Option<u16> {
    Some(u16::from_be_bytes(bytes.get(offset..offset + 2)?.try_into().ok()?))
  };
  let read_u32 = |bytes: &[u8], offset: usize| -> Option<u32> {
    Some(u32::from_be_bytes(bytes.get(offset..offset + 4)?.try_into().ok()?))
  };

  let long_loca = read_u16(head, 50)? == 1;
  let num_glyphs = usize::from(read_u16(maxp, 4)?);
  let glyph_range = |gid: usize| -> Option<(usize, usize)> {
    if long_loca {
      Some((read_u32(loca, gid * 4)? as usize, read_u32(loca, gid * 4 + 4)? as usize))
    } else {
      Some((
        usize::from(read_u16(loca, gid * 2)?) * 2,
        usize::from(read_u16(loca, gid * 2 + 2)?) * 2,
      ))
    }
  };

  // Keep `.notdef` and the components of the composite glyphs.
  let mut keep: HashSet<u16> = keep
    .iter()
    .copied()
    .filter(|&gid| usize::from(gid) < num_glyphs)
    .collect();
  keep.insert(0);
  let mut queue: Vec<u16> = keep.iter().copied().collect();
  while let Some(gid) = queue.pop() {
    let (start, end) = glyph_range(usize::from(gid))?;
    let glyph = glyf.get(start..end)?;
    if glyph.len() < 10 || i16::from_be_bytes([glyph[0], glyph[1]]) >= 0 {
      continue;
    }
    let mut offset = 10;
    loop {
      let flags = read_u16(glyph, offset)?;
      let component = read_u16(glyph, offset + 2)?;
      if keep.insert(component) {
        queue.push(component);
      }
      offset += 4 + if flags & 0x0001 != 0 { 4 } else { 2 };
      offset += if flags & 0x0008 != 0 {
        2
      } else if flags & 0x0040 != 0 {
        4
      } else if flags & 0x0080 != 0 {
        8
      } else {
        0
      };
      if flags & 0x0020 == 0 {
        break;
      }
    }
  }

  let mut new_glyf = Vec::new();
  let mut new_loca = Vec::with_capacity((num_glyphs + 1) * 4);
  for gid in 0..num_glyphs {
    new_loca.extend_from_slice(&(new_glyf.len() as u32).to_be_bytes());
    if keep.contains(&(gid as u16)) {
      let (start, end) = glyph_range(gid)?;
      new_glyf.extend_from_slice(glyf.get(start..end)?);
      while new_glyf.len() % 4 != 0 {
        new_glyf.push(0);
      }
    }
  }
  new_loca.extend_from_slice(&(new_glyf.len() as u32).to_be_bytes());

  let mut new_head = head.to_vec();
  new_head[50..52].copy_from_slice(&1u16.to_be_bytes()); // indexToLocFormat: long

  replace_sfnt_tables(
    data,
    &[(*b"glyf", new_glyf), (*b"loca", new_loca), (*b"head", new_head)],
  )
}

/// Replaces ICC-based color spaces with the device color spaces of the same number of components.
fn use_device_color_spaces(doc: &mut Document) {
  fn device_color_space(doc: &Document, object: &Object) -> Option<&'static [u8]> {
    let (_, object) = doc.dereference(object).ok()?;
    let array = object.as_array().ok()?;
    if array.first()?.as_name().ok()? != b"ICCBased" {
      return None;
    }
    let (_, profile) = doc.dereference(array.get(1)?).ok()?;
    match profile.as_stream().ok()?.dict.get(b"N").ok()?.as_i64().ok()? {
      1 => Some(b"DeviceGray"),
      3 => Some(b"DeviceRGB"),
      4 => Some(b"DeviceCMYK"),
      _ => None,
    }
  }

  fn replace_in(doc: &Document, color_spaces: &mut Dictionary) {
    let replacements: Vec<(Vec<u8>, &'static [u8])> = color_spaces
      .iter()
      .filter_map(|(name, value)| device_color_space(doc, value).map(|device| (name.clone(), device)))
      .collect();
    for (name, device) in replacements {
      color_spaces.set(name, Object::Name(device.to_vec()));
    }
  }

  const fn object_dict(object: &mut Object) -> Option<&mut Dictionary> {
    match object {
      Object::Dictionary(dict) => Some(dict),
      Object::Stream(stream) => Some(&mut stream.dict),
      _ => None,
    }
  }

  // `ColorSpace` resource dictionaries are inline in a resources dictionary, which is inline in a page
  // (or form XObject) or a separate object, or are separate objects themselves.
  let ids: Vec<ObjectId> = doc.objects.keys().copied().collect();
  for id in ids {
    let mut object = doc.objects.get(&id).cloned().unwrap_or(Object::Null);
    let Some(dict) = object_dict(&mut object) else { continue };
    let mut changed = false;
    let mut referenced = Vec::new();

    let visit = |color_space: &mut Object, changed: &mut bool, referenced: &mut Vec<ObjectId>| match color_space {
      Object::Dictionary(color_spaces) => {
        let before = color_spaces.clone();
        replace_in(doc, color_spaces);
        *changed |= *color_spaces != before;
      }
      Object::Reference(cs_id) => referenced.push(*cs_id),
      _ => {}
    };

    if let Ok(color_space) = dict.get_mut(b"ColorSpace") {
      visit(color_space, &mut changed, &mut referenced);
    }
    if let Ok(Object::Dictionary(resources)) = dict.get_mut(b"Resources")
      && let Ok(color_space) = resources.get_mut(b"ColorSpace")
    {
      visit(color_space, &mut changed, &mut referenced);
    }

    if changed {
      doc.objects.insert(id, object);
    }
    for cs_id in referenced {
      let mut cs_object = doc.objects.get(&cs_id).cloned().unwrap_or(Object::Null);
      if let Object::Dictionary(color_spaces) = &mut cs_object {
        replace_in(doc, color_spaces);
        doc.objects.insert(cs_id, cs_object);
      }
    }
  }
}

/// Removes the `ABCDEF+` subset tag from a font name.
fn strip_subset_tag(name: &str) -> &str {
  match name.split_once('+') {
    Some((tag, rest)) if tag.len() == 6 && tag.chars().all(|c| c.is_ascii_uppercase()) => rest,
    _ => name,
  }
}

/// Parses the `bfchar` and `bfrange` entries of a `ToUnicode` `CMap` with 2-byte codes.
fn parse_to_unicode(data: &[u8]) -> BTreeMap<u16, String> {
  let text = String::from_utf8_lossy(data);
  let mut map = BTreeMap::new();

  let hex_tokens = |s: &str| -> Vec<String> {
    s.split('<')
      .skip(1)
      .filter_map(|part| part.split_once('>').map(|(hex, _)| hex.trim().to_string()))
      .collect()
  };
  let decode_utf16 = |hex: &str| -> Option<String> {
    let units: Vec<u16> = (0..hex.len())
      .step_by(4)
      .filter_map(|i| hex.get(i..i + 4).and_then(|h| u16::from_str_radix(h, 16).ok()))
      .collect();
    String::from_utf16(&units).ok()
  };

  let mut mode = "";
  for line in text.lines() {
    let line = line.trim();
    if line.ends_with("beginbfchar") {
      mode = "char";
      continue;
    }
    if line.ends_with("beginbfrange") {
      mode = "range";
      continue;
    }
    if line.starts_with("endbf") {
      mode = "";
      continue;
    }
    let tokens = hex_tokens(line);
    match (mode, tokens.as_slice()) {
      ("char", [code, dst]) => {
        if let (Ok(code), Some(dst)) = (u16::from_str_radix(code, 16), decode_utf16(dst)) {
          map.insert(code, dst);
        }
      }
      ("range", [lo, hi, dst]) => {
        if let (Ok(lo), Ok(hi), Ok(dst)) = (
          u16::from_str_radix(lo, 16),
          u16::from_str_radix(hi, 16),
          u32::from_str_radix(dst, 16),
        ) {
          for (offset, code) in (lo..=hi).enumerate() {
            if let Some(ch) = char::from_u32(dst + offset as u32) {
              map.insert(code, ch.to_string());
            }
          }
        }
      }
      _ => {}
    }
  }

  map
}

/// Writes a `ToUnicode` `CMap` with 2-byte codes.
fn write_to_unicode(map: &BTreeMap<u16, String>) -> Vec<u8> {
  let mut out = String::from(
    "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n\
     /CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n\
     /CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n\
     1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n",
  );
  let entries: Vec<_> = map.iter().collect();
  for chunk in entries.chunks(100) {
    let _ = writeln!(out, "{} beginbfchar", chunk.len());
    for (code, text) in chunk {
      let _ = write!(out, "<{code:04X}> <");
      for unit in text.encode_utf16() {
        let _ = write!(out, "{unit:04X}");
      }
      out.push_str(">\n");
    }
    out.push_str("endbfchar\n");
  }
  out.push_str("endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n");
  out.into_bytes()
}

/// The resources dictionary of a page, following inheritance from the page tree.
fn page_resources(doc: &Document, page_id: ObjectId) -> Option<Dictionary> {
  let mut node = doc.get_dictionary(page_id).ok()?;
  loop {
    if let Ok(resources) = node.get(b"Resources") {
      return doc.dereference(resources).ok()?.1.as_dict().ok().cloned();
    }
    let parent = node.get(b"Parent").ok()?.as_reference().ok()?;
    node = doc.get_dictionary(parent).ok()?;
  }
}

/// The content stream IDs of a page.
fn page_contents(doc: &Document, page_id: ObjectId) -> Vec<ObjectId> {
  let Ok(page) = doc.get_dictionary(page_id) else {
    return Vec::new();
  };
  match page.get(b"Contents") {
    Ok(Object::Reference(id)) => match doc.get_object(*id) {
      Ok(Object::Array(items)) => items.iter().filter_map(|item| item.as_reference().ok()).collect(),
      _ => vec![*id],
    },
    Ok(Object::Array(items)) => items.iter().filter_map(|item| item.as_reference().ok()).collect(),
    _ => Vec::new(),
  }
}

/// Maps the font resource names of a resources dictionary to the font dictionaries that are remapped.
fn remapped_font_names(
  doc: &Document,
  resources: Option<&Dictionary>,
  remaps: &HashMap<ObjectId, HashMap<u16, u16>>,
) -> HashMap<Vec<u8>, ObjectId> {
  let mut names = HashMap::new();
  let Some(fonts) = resources
    .and_then(|res| res.get(b"Font").ok())
    .and_then(|fonts| doc.dereference(fonts).ok())
    .and_then(|(_, fonts)| fonts.as_dict().ok())
  else {
    return names;
  };
  for (name, font) in fonts.iter() {
    if let Ok(id) = font.as_reference()
      && remaps.contains_key(&id)
    {
      names.insert(name.clone(), id);
    }
  }
  names
}

/// Rewrites the character codes of the remapped fonts in a content stream and in the form `XObjects` it draws.
fn rewrite_content_stream(
  doc: &mut Document,
  stream_id: ObjectId,
  resources: Option<&Dictionary>,
  remaps: &HashMap<ObjectId, HashMap<u16, u16>>,
  visited: &mut HashSet<ObjectId>,
) -> Result<()> {
  if !visited.insert(stream_id) {
    return Ok(());
  }

  let font_names = remapped_font_names(doc, resources, remaps);

  // Form XObjects drawn by this stream, with their own resources.
  let xobjects: Vec<(ObjectId, Option<Dictionary>)> = resources
    .and_then(|res| res.get(b"XObject").ok())
    .and_then(|xobjects| doc.dereference(xobjects).ok())
    .and_then(|(_, xobjects)| xobjects.as_dict().ok())
    .map_or_else(Vec::new, |xobjects| {
      xobjects
        .iter()
        .filter_map(|(_, xobject)| xobject.as_reference().ok())
        .filter_map(|id| {
          let stream = doc.get_object(id).ok()?.as_stream().ok()?;
          let is_form = stream.dict.get(b"Subtype").and_then(Object::as_name).ok() == Some(b"Form".as_slice());
          if !is_form {
            return None;
          }
          let own = stream
            .dict
            .get(b"Resources")
            .ok()
            .and_then(|res| doc.dereference(res).ok())
            .and_then(|(_, res)| res.as_dict().ok().cloned());
          Some((id, own.or_else(|| resources.cloned())))
        })
        .collect()
    });

  if !font_names.is_empty() {
    let stream = doc.get_object(stream_id)?.as_stream()?;
    let data = stream.decompressed_content()?;
    let mut content = Content::decode(&data)?;

    let mut current: Option<&HashMap<u16, u16>> = None;
    let mut changed = false;
    for op in &mut content.operations {
      match op.operator.as_str() {
        "Tf" => {
          current = op
            .operands
            .first()
            .and_then(|name| name.as_name().ok())
            .and_then(|name| font_names.get(name))
            .and_then(|id| remaps.get(id));
        }
        "Tj" | "'" | "\"" | "TJ" => {
          let Some(remap) = current else { continue };
          for operand in &mut op.operands {
            changed |= remap_operand(operand, remap);
          }
        }
        _ => {}
      }
    }

    if changed {
      let encoded = content.encode()?;
      let stream = doc.get_object_mut(stream_id)?.as_stream_mut()?;
      stream.set_plain_content(encoded);
      let _ = stream.compress();
    }
  }

  for (xobject_id, xobject_resources) in xobjects {
    rewrite_content_stream(doc, xobject_id, xobject_resources.as_ref(), remaps, visited)?;
  }

  Ok(())
}

/// Remaps 2-byte character codes in a string operand (or in the strings of a `TJ` array).
fn remap_operand(operand: &mut Object, remap: &HashMap<u16, u16>) -> bool {
  match operand {
    Object::String(bytes, format) => {
      let mut changed = false;
      for pair in bytes.as_chunks_mut::<2>().0 {
        let code = u16::from_be_bytes([pair[0], pair[1]]);
        if let Some(&gid) = remap.get(&code)
          && gid != code
        {
          pair.copy_from_slice(&gid.to_be_bytes());
          changed = true;
        }
      }
      if changed {
        *format = StringFormat::Hexadecimal;
      }
      changed
    }
    Object::Array(items) => {
      let mut changed = false;
      for item in items {
        changed |= remap_operand(item, remap);
      }
      changed
    }
    _ => false,
  }
}
