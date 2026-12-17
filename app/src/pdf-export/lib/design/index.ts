import type { PdfAsset } from "~/lib/pattern/";

/**
 * Design fields: the texts, pictures, sizes and switches of a template that can be edited in the export dialog
 * without touching the template code.
 *
 * A template declares its fields in the `template-fields.json` file next to it (an asset of the template or preset):
 *
 * ```json
 * {
 *   "groups": [
 *     {
 *       "label": "Footer",
 *       "fields": [
 *         { "key": "footerBrand", "label": "Brand", "type": "text", "default": "Soft Grid" },
 *         { "key": "logoSize", "label": "Logo size", "type": "number", "unit": "mm", "min": 5, "max": 60, "default": 20 },
 *         { "key": "showLeaf", "label": "Leaf ornament", "type": "toggle", "default": true },
 *         { "key": "leaf", "label": "Leaf picture", "type": "image", "default": "leaf.png" }
 *       ]
 *     }
 *   ]
 * }
 * ```
 *
 * The values are kept in the output settings (`design`), so they travel with the preset and a pattern can
 * change them for itself. The template reads them from `export-settings.json`, falling back to its own defaults.
 */
export const PDF_DESIGN_FIELDS_FILE_NAME = "template-fields.json";

export const PDF_DESIGN_FIELD_TYPES = ["text", "textarea", "number", "toggle", "select", "image", "color"] as const;
export type PdfDesignFieldType = (typeof PDF_DESIGN_FIELD_TYPES)[number];

export type PdfDesignValue = string | number | boolean;
export type PdfDesignValues = Record<string, PdfDesignValue>;

export interface PdfDesignField {
  key: string;
  label: string;
  type: PdfDesignFieldType;
  description?: string;
  default: PdfDesignValue;
  /** `number` only. */
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  /** `select` only. */
  options?: { value: string; label: string }[];
}

export interface PdfDesignGroup {
  label: string;
  fields: PdfDesignField[];
}

const decoder = new TextDecoder();

function defaultFor(type: PdfDesignFieldType): PdfDesignValue {
  if (type === "number") return 0;
  if (type === "toggle") return false;
  return "";
}

/** Coerces a value to the type of the field; `undefined` when it can't be. */
export function coercePdfDesignValue(field: PdfDesignField, value: unknown): PdfDesignValue | undefined {
  switch (field.type) {
    case "number": {
      const number = typeof value === "number" ? value : Number(value);
      if (!Number.isFinite(number)) return undefined;
      return Math.min(Math.max(number, field.min ?? -Infinity), field.max ?? Infinity);
    }
    case "toggle":
      return typeof value === "boolean" ? value : undefined;
    case "color":
      return typeof value === "string" && /^#?[\da-f]{6}$/iu.test(value)
        ? value.replace("#", "").toUpperCase()
        : undefined;
    default:
      return typeof value === "string" ? value : undefined;
  }
}

function parseField(input: unknown): PdfDesignField | undefined {
  if (typeof input !== "object" || input === null) return undefined;
  const raw = input as Record<string, unknown>;
  if (typeof raw.key !== "string" || !raw.key) return undefined;
  const type = (PDF_DESIGN_FIELD_TYPES as readonly unknown[]).includes(raw.type)
    ? (raw.type as PdfDesignFieldType)
    : "text";
  const number = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : undefined);

  const field: PdfDesignField = {
    key: raw.key,
    label: typeof raw.label === "string" && raw.label ? raw.label : raw.key,
    type,
    default: defaultFor(type),
  };
  if (typeof raw.description === "string" && raw.description) field.description = raw.description;
  if (type === "number") {
    field.min = number(raw.min);
    field.max = number(raw.max);
    field.step = number(raw.step);
    if (typeof raw.unit === "string" && raw.unit) field.unit = raw.unit;
  }
  if (type === "select") {
    field.options = Array.isArray(raw.options)
      ? raw.options
          .map((option: unknown) => {
            if (typeof option === "string") return { value: option, label: option };
            if (typeof option !== "object" || option === null) return undefined;
            const { value, label } = option as Record<string, unknown>;
            if (typeof value !== "string" || !value) return undefined;
            return { value, label: typeof label === "string" && label ? label : value };
          })
          .filter((option) => option !== undefined)
      : [];
  }
  field.default = coercePdfDesignValue(field, raw.default) ?? field.default;
  return field;
}

/** Parses the design fields; invalid fields are skipped, an invalid file gives no fields. */
export function parsePdfDesignFields(content: Uint8Array | string): PdfDesignGroup[] {
  let data: unknown;
  try {
    data = JSON.parse(typeof content === "string" ? content : decoder.decode(content));
  } catch {
    return [];
  }
  const groups = (data as { groups?: unknown } | null)?.groups;
  if (!Array.isArray(groups)) return [];

  const keys = new Set<string>();
  return groups
    .map((group: unknown) => {
      if (typeof group !== "object" || group === null) return undefined;
      const raw = group as Record<string, unknown>;
      const fields: PdfDesignField[] = [];
      for (const input of Array.isArray(raw.fields) ? (raw.fields as unknown[]) : []) {
        const field = parseField(input);
        if (!field || keys.has(field.key)) continue;
        keys.add(field.key);
        fields.push(field);
      }
      return { label: typeof raw.label === "string" ? raw.label : "", fields };
    })
    .filter((group): group is PdfDesignGroup => group !== undefined && group.fields.length > 0);
}

/** The design fields of a template, from the first `template-fields.json` among the assets (the earlier lists win). */
export function readPdfDesignFields(...lists: PdfAsset[][]): PdfDesignGroup[] {
  for (const list of lists) {
    const asset = list.find((file) => file.fileName === PDF_DESIGN_FIELDS_FILE_NAME);
    if (asset) return parsePdfDesignFields(asset.content);
  }
  return [];
}

/** Keeps only the values that a design field can hold: strings, finite numbers and booleans. */
export function sanitizePdfDesignValues(input: unknown): PdfDesignValues {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return {};
  return Object.fromEntries(
    Object.entries(input).filter(
      ([key, value]) =>
        key !== "" &&
        (typeof value === "string" ||
          typeof value === "boolean" ||
          (typeof value === "number" && Number.isFinite(value))),
    ),
  ) as PdfDesignValues;
}

const IMAGE_FILE_PATTERN = /\.(png|jpe?g|gif|svg|webp)$/iu;

/** The file names of the images among the assets, for the `image` fields. */
export function pdfDesignImageNames(...lists: PdfAsset[][]): string[] {
  const names = new Set<string>();
  for (const list of lists)
    for (const asset of list) if (IMAGE_FILE_PATTERN.test(asset.fileName)) names.add(asset.fileName);
  return [...names].sort((a, b) => a.localeCompare(b));
}
