import { b } from "@zorsh/zorsh";
import { Color } from "pixi.js";
import type { ColorSource } from "pixi.js";

export class PaletteSettings {
  columnsNumber: number;
  colorOnly: boolean;
  showStitchSymbols: boolean;
  stitchSymbolsOnContrastBackground: boolean;
  showColorBrands: boolean;
  showColorNumbers: boolean;
  showColorNames: boolean;

  constructor(data?: Partial<b.infer<typeof PaletteSettings.schema>>) {
    this.columnsNumber = data?.columnsNumber ?? 1;
    this.colorOnly = data?.colorOnly ?? true;
    this.showStitchSymbols = data?.showStitchSymbols ?? true;
    this.stitchSymbolsOnContrastBackground = data?.stitchSymbolsOnContrastBackground ?? true;
    this.showColorBrands = data?.showColorBrands ?? true;
    this.showColorNumbers = data?.showColorNumbers ?? true;
    this.showColorNames = data?.showColorNames ?? true;
  }

  static readonly schema = b.struct({
    columnsNumber: b.u8(),
    colorOnly: b.bool(),
    showStitchSymbols: b.bool(),
    stitchSymbolsOnContrastBackground: b.bool(),
    showColorBrands: b.bool(),
    showColorNumbers: b.bool(),
    showColorNames: b.bool(),
  });

  static deserialize(data: Uint8Array) {
    return new PaletteSettings(PaletteSettings.schema.deserialize(data));
  }

  static serialize(data: PaletteSettings) {
    return PaletteSettings.schema.serialize(data);
  }

  equals(other: PaletteSettings) {
    return (
      this.columnsNumber === other.columnsNumber &&
      this.colorOnly === other.colorOnly &&
      this.showStitchSymbols === other.showStitchSymbols &&
      this.stitchSymbolsOnContrastBackground === other.stitchSymbolsOnContrastBackground &&
      this.showColorBrands === other.showColorBrands &&
      this.showColorNumbers === other.showColorNumbers &&
      this.showColorNames === other.showColorNames
    );
  }
}

export enum SortPaletteBy {
  BrandAndNumber = "BrandAndNumber",
}

/** The order in which the palette panel shows palette items. */
export enum PaletteOrder {
  /** The order set by the user, stored in the pattern. */
  Custom = "Custom",
  /** By brand and number. */
  Number = "Number",
  /** From muted to vivid colors. */
  Saturation = "Saturation",
  /** By hue as in a rainbow, from dark to light within a hue. Grays are at the end. */
  Hue = "Hue",
}

export class Blend {
  brand: string;
  number: string;

  constructor(data: b.infer<typeof Blend.schema>) {
    this.brand = data.brand;
    this.number = data.number;
  }

  static readonly schema = b.struct({
    brand: b.string(),
    number: b.string(),
  });

  getTitle(options = new PaletteSettings()) {
    const components = [];
    if (options.showColorBrands) components.push(this.brand);
    if (options.showColorNumbers) components.push(this.number);
    return components.join(" ").trim();
  }
}

export class Bead {
  length: number;
  diameter: number;

  constructor(data?: b.infer<typeof Bead.schema>) {
    this.length = data?.length ?? 2.5;
    this.diameter = data?.diameter ?? 1.5;
  }

  static readonly schema = b.struct({
    length: b.f32(),
    diameter: b.f32(),
  });
}

export class Symbol {
  readonly code: number;
  readonly char: string;
  readonly font: string;

  constructor(data: b.infer<typeof Symbol.schema>) {
    this.code = data.code;
    this.char = String.fromCodePoint(data.code);
    this.font = data.font;
  }

  static readonly schema = b.struct({
    code: b.u32(),
    font: b.string(),
  });
}

/** Represents a base palette item. */
export abstract class BasePaletteItem {
  /**
   * An index of this palette item in the palette.
   * It is used to correctly identify an element when rendering a palette item using `v-for`.
   *
   * The reason to use a dedicated property instead of an actual index when iterating,
   * is that in some cases, palette items may be intentionally rendered in a different order,
   * which causes rendering issues due to the way Vue.js handles list rendering.
   */
  readonly index: number;

  name: string;
  color: Color;

  constructor(index: number, data: { name: string; color: ColorSource }) {
    this.index = index;

    this.name = data.name;
    this.color = new Color(data.color);
  }

  /** The hex color code in the format `#RRGGBB`. */
  get hex() {
    return this.color.toHex().toUpperCase();
  }

  /** Return the color title. */
  abstract getTitle(options?: PaletteSettings): string;
}

/**
 * Represents a _brand_ palette item.
 *
 * It contains only essential properties for clearly identifying colors.
 */
export class BrandPaletteItem extends BasePaletteItem {
  brand: string;
  number: string;

  blends?: Blend[];

  constructor(index: number, data: b.infer<typeof BrandPaletteItem.schema>) {
    super(index, data);

    this.brand = data.brand;
    this.number = data.number;

    if (data.blends) this.blends = data.blends.map((blend) => new Blend(blend));
  }

  static readonly schema = b.struct({
    brand: b.string(),
    number: b.string(),
    name: b.string(),
    color: b.string(),
    blends: b.option(b.vec(Blend.schema)),
  });

  static serialize(data: BrandPaletteItem) {
    return BrandPaletteItem.schema.serialize({
      brand: data.brand,
      number: data.number,
      name: data.name,
      color: data.hex.slice(1),
      blends: data.blends ?? null,
    });
  }

  getTitle(options = new PaletteSettings()) {
    const components = [];
    if (options.showColorBrands && this.brand) components.push(this.brand);
    if (this.blends?.length) {
      components.push(
        this.blends
          .map((blend) => blend.getTitle(options))
          .filter((s) => s.length)
          .join(", "),
      );
      return components.join(": ");
    }
    if (options.showColorNumbers && this.number) components.push(this.number);
    if (options.showColorNames && this.name) {
      if (!components.length) return this.name;
      return [components.join(" "), this.name].join(", ");
    }
    return components.join(" ");
  }
}

export function serializeBrandPalette(palette: BrandPaletteItem[]) {
  return b.vec(BrandPaletteItem.schema).serialize(
    palette.map((palitem) => ({
      brand: palitem.brand,
      number: palitem.number,
      name: palitem.name,
      color: palitem.hex.slice(1),
      blends: palitem.blends ?? null,
    })),
  );
}

export function deserializeBrandPalette(data: Uint8Array) {
  return b
    .vec(BrandPaletteItem.schema)
    .deserialize(data)
    .map((palitem, index) => new BrandPaletteItem(index, palitem));
}

/**
 * Represents a _working_ palette item
 *
 * This class extends the `BrandPaletteItem` class and adds additional properties for advanced displaying purposes.
 */
export class PaletteItem extends BrandPaletteItem {
  symbol?: Symbol;

  constructor(index: number, data: b.infer<typeof PaletteItem.schema>) {
    super(index, data);

    if (data.symbol) this.symbol = new Symbol(data.symbol);
  }

  static override readonly schema = b.struct({
    brand: b.string(),
    number: b.string(),
    name: b.string(),
    color: b.string(),
    blends: b.option(b.vec(Blend.schema)),
    symbol: b.option(Symbol.schema),
  });

  static override serialize(data: PaletteItem) {
    return PaletteItem.schema.serialize({
      brand: data.brand,
      number: data.number,
      name: data.name,
      color: data.hex.slice(1),
      blends: data.blends ?? null,
      symbol: data.symbol ? { code: data.symbol.code, font: data.symbol.font } : null,
    });
  }
}

/** Manages palette items and their visual ordering. */
export class Palette {
  /** The actual palette items. */
  #items: PaletteItem[];
  /** Visual ordering of palette items. */
  #positions: number[];
  /** Display settings for the palette panel. */
  #settings: PaletteSettings;

  constructor(data?: {
    items: b.infer<typeof PaletteItem.schema>[];
    positions: number[];
    settings?: Partial<b.infer<typeof PaletteSettings.schema>>;
  }) {
    this.#items = data?.items.map((item, index) => new PaletteItem(index, item)) ?? [];
    this.#positions = data?.positions ?? [];
    this.#settings = new PaletteSettings(data?.settings);
  }

  static readonly schema = b.struct({
    items: b.vec(PaletteItem.schema),
    positions: b.vec(b.u32()),
    settings: PaletteSettings.schema,
  });

  static deserialize(data: Uint8Array) {
    return new Palette(Palette.schema.deserialize(data));
  }

  // === Access Methods ===

  /** The number of palette items. */
  get length(): number {
    return this.#items.length;
  }

  /** Read-only reference to items in actual order. */
  get items(): readonly PaletteItem[] {
    return this.#items;
  }

  /** Read-only reference to visual positions. */
  get positions(): readonly number[] {
    return this.#positions;
  }
  set positions(positions: number[]) {
    if (import.meta.env.DEV && positions.length !== this.#items.length) {
      throw new Error("Positions array length must match items length");
    }
    this.#positions = [...positions];
  }

  /** Palette display settings. */
  get settings(): PaletteSettings {
    return this.#settings;
  }
  set settings(settings: PaletteSettings) {
    this.#settings = settings;
  }

  /** Palette items in visual order. */
  get itemsInVisualOrder(): PaletteItem[] {
    return this.#positions.map((index) => this.#items[index]!);
  }

  /** Number of palette items which are blends. */
  get blendsNumber(): number {
    return this.#items.filter((item) => item.blends?.length).length;
  }

  /** Unique brand names used in the palette. */
  get usedBrands(): string[] {
    return [...new Set(this.#items.map((item) => item.brand).filter(Boolean))];
  }

  /** Unique symbol font names used in the palette. */
  get usedSymbolFonts(): string[] {
    return [...new Set(this.#items.filter((item) => item.symbol?.font).map((item) => item.symbol!.font))];
  }

  /** Return an item by its actual index. */
  get(index: number): PaletteItem | undefined {
    return this.#items[index];
  }

  // === Mutation Methods ===

  /** Adds a new palette item, returning its actual index. */
  push(item: PaletteItem): number {
    const index = this.#items.length;
    this.#items.push(item);
    this.#positions.push(index);
    return index;
  }

  /** Inserts a palette item at a specific actual index. */
  insert(index: number, item: PaletteItem): void {
    // Insert the item at the actual index
    this.#items.splice(index, 0, item);

    // Update all positions that reference indexes >= index
    for (let i = 0; i < this.#positions.length; i++) {
      if (this.#positions[i]! >= index) this.#positions[i]! += 1;
    }

    // Find where the new index should be inserted in visual order
    // It goes right before the first position that is greater than index
    const position = this.#positions.findIndex((idx) => idx > index);
    const insertAt = position === -1 ? this.#positions.length : position;
    this.#positions.splice(insertAt, 0, index);
  }

  /** Removes a palette item by its actual index. */
  remove(index: number): PaletteItem | undefined {
    if (index < 0 || index >= this.#items.length) return undefined;

    const removed = this.#items.splice(index, 1)[0];

    // Remove from positions
    this.#positions = this.#positions.filter((idx) => idx !== index);

    // Update all positions that reference indexes > index
    for (let i = 0; i < this.#positions.length; i++) {
      if (this.#positions[i]! > index) this.#positions[i]! -= 1;
    }

    return removed;
  }

  /** Replaces a palette item at a specific actual index, keeping its visual position. */
  set(index: number, item: PaletteItem): void {
    if (index < 0 || index >= this.#items.length) return;
    this.#items[index] = item;
  }
}

const paletteCollator = new Intl.Collator("en", { numeric: true });

/** Converts a color to OKLab, where distances match the perceived difference. */
export function toOklab(color: Color): [lightness: number, a: number, b: number] {
  const [r, g, b] = [color.red, color.green, color.blue].map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  ) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Converts an OKLab color to sRGB components (`0..1`). Colors out of the sRGB range are clipped. */
export function fromOklab([lightness, a, b]: [lightness: number, a: number, b: number]): [number, number, number] {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => {
    const value = c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
    return Math.min(Math.max(value, 0), 1);
  }) as [number, number, number];
}

/** Returns the perceived colorfulness of a color (the OKLab chroma), so near-black colors aren't treated as vivid. */
function getChroma(color: Color) {
  const [, a, b] = toOklab(color);
  return Math.hypot(a, b);
}

/** Colors with a lower OKLab chroma look gray, white or black, so their hue means nothing. */
const GRAY_CHROMA = 0.02;

/**
 * Upper bounds of hues in the rainbow order, in degrees of the OKLab hue:
 * reds, oranges and browns, yellows, greens, teals, blues, purples and pinks.
 * It starts from `HUE_START`, where pinks turn into reds.
 */
const HUE_START = 5;
const HUE_BOUNDS = [42, 78, 118, 170, 225, 285, 325, 360 + HUE_START];

/** Returns the place of a color in the rainbow: the index of its hue (grays are the last) and its lightness. */
function getRainbowPlace(color: Color) {
  const [lightness, a, b] = toOklab(color);
  if (Math.hypot(a, b) < GRAY_CHROMA) return { hue: HUE_BOUNDS.length, lightness };
  const degrees = (Math.atan2(b, a) * 180) / Math.PI;
  const angle = ((degrees - HUE_START + 360) % 360) + HUE_START;
  return { hue: HUE_BOUNDS.findIndex((bound) => angle < bound), lightness };
}

/**
 * Returns palette items in the requested order, without modifying the source.
 * @param items Palette items in their visual (custom) order. Equal items keep it.
 */
export function orderPaletteItems(items: readonly PaletteItem[], order: PaletteOrder): PaletteItem[] {
  switch (order) {
    case PaletteOrder.Custom: {
      return [...items];
    }
    case PaletteOrder.Number: {
      return [...items].sort(
        (a, b) => paletteCollator.compare(a.brand, b.brand) || paletteCollator.compare(a.number, b.number),
      );
    }
    case PaletteOrder.Saturation: {
      const chroma = new Map(items.map((item) => [item, getChroma(item.color)]));
      return [...items].sort((a, b) => chroma.get(a)! - chroma.get(b)!);
    }
    case PaletteOrder.Hue: {
      const places = new Map(items.map((item) => [item, getRainbowPlace(item.color)]));
      return [...items].sort((a, b) => {
        const [first, second] = [places.get(a)!, places.get(b)!];
        return first.hue - second.hue || first.lightness - second.lightness;
      });
    }
  }
}

/**
 * Returns the item next to the given one, going around the ends of the list.
 * @param items Palette items in the order they are shown.
 * @param current The current item. Without it, the first or the last item is returned, depending on the direction.
 * @param step `1` for the next item, `-1` for the previous one.
 */
export function stepPaletteItem(items: readonly PaletteItem[], current: PaletteItem | undefined, step: 1 | -1) {
  const index = current ? items.indexOf(current) : -1;
  if (index === -1) return items.at(step === 1 ? 0 : -1);
  return items[(index + step + items.length) % items.length];
}

/**
 * Gives every palette item without a symbol a unique one from the font.
 * If the font has fewer symbols than needed, the rest of the items stay without symbols.
 *
 * @param palette The palette data to modify.
 * @param font The symbol font name.
 * @param codes The code points of the font's symbols.
 */
export function assignFreeSymbols(palette: b.infer<typeof Palette.schema>, font: string, codes: number[]) {
  const usedCodes = new Set(palette.items.filter((pi) => pi.symbol?.font === font).map((pi) => pi.symbol!.code));
  const freeCodes = codes.filter((code) => !usedCodes.has(code)).values();

  // Go in the visual order, so the symbols follow the palette list.
  for (const index of palette.positions) {
    const item = palette.items[index]!;
    if (item.symbol) continue;
    const { value: code } = freeCodes.next();
    if (code === undefined) break;
    item.symbol = { code, font };
  }
}

export class AddedPaletteItemData {
  palitem: PaletteItem;
  palindex: number;

  constructor(data: b.infer<typeof AddedPaletteItemData.schema>) {
    this.palitem = new PaletteItem(data.palindex, data.palitem);
    this.palindex = data.palindex;
  }

  static readonly schema = b.struct({
    palitem: PaletteItem.schema,
    palindex: b.u32(),
  });

  static deserialize(data: Uint8Array) {
    return new AddedPaletteItemData(AddedPaletteItemData.schema.deserialize(data));
  }
}

export class SetSymbolData {
  palindex: number;
  symbol?: Symbol;

  constructor(data: b.infer<typeof SetSymbolData.schema>) {
    this.palindex = data.palindex;
    if (data.symbol) this.symbol = new Symbol(data.symbol);
  }

  static readonly schema = b.struct({
    palindex: b.u32(),
    symbol: b.option(Symbol.schema),
  });

  static serialize(data: SetSymbolData) {
    return SetSymbolData.schema.serialize({
      palindex: data.palindex,
      symbol: data.symbol ?? null,
    });
  }

  static deserialize(data: Uint8Array) {
    return new SetSymbolData(SetSymbolData.schema.deserialize(data));
  }
}

/** A request to replace the thread (color) of a palette item with another one from a catalog. */
export class SetThreadData {
  palindex: number;
  thread: BrandPaletteItem;

  constructor(data: b.infer<typeof SetThreadData.schema>) {
    this.palindex = data.palindex;
    this.thread = new BrandPaletteItem(data.palindex, data.thread);
  }

  static readonly schema = b.struct({
    palindex: b.u32(),
    thread: BrandPaletteItem.schema,
  });

  static serialize(data: Pick<SetThreadData, "palindex" | "thread">) {
    return SetThreadData.schema.serialize({
      palindex: data.palindex,
      thread: {
        brand: data.thread.brand,
        number: data.thread.number,
        name: data.thread.name,
        color: data.thread.hex.slice(1),
        blends: data.thread.blends ?? null,
      },
    });
  }
}

/** A palette item which thread (color) has been replaced. */
export class UpdatedPaletteItemData {
  palindex: number;
  palitem: PaletteItem;

  constructor(data: b.infer<typeof UpdatedPaletteItemData.schema>) {
    this.palindex = data.palindex;
    this.palitem = new PaletteItem(data.palindex, data.palitem);
  }

  static readonly schema = b.struct({
    palindex: b.u32(),
    palitem: PaletteItem.schema,
  });

  static deserialize(data: Uint8Array) {
    return new UpdatedPaletteItemData(UpdatedPaletteItemData.schema.deserialize(data));
  }
}
