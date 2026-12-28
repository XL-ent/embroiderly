/** The size of icons in the sprite. */
const ICON_SIZE = 24;

/** Cursors which are drawn smaller than their icons, so they cover fewer cells. */
const SIZES: Record<string, number> = { eraser: 18 };

/** The size of the cursors which combine an arrow with the icon of the tool. */
const ARROW_WITH_ICON_SIZE = 32;

/** A small black arrow. The white outline makes it visible on dark stitches. */
const ARROW =
  '<path fill="black" stroke="white" stroke-width="2" stroke-linejoin="round" paint-order="stroke" d="M2 2v13l3.2-2.9 2 4.6 2.2-1-2-4.5h4.2z"/>';
/** The tip of the arrow. */
const ARROW_TIP: [x: number, y: number] = [2, 2];

/** Icons with a natural "tip", which are used as the cursor by themselves: the position of the tip. */
const HOTSPOTS: Record<string, [x: number, y: number]> = {
  eyedropper: [2, 22],
  // The rubbing edge.
  eraser: [7, 20],
  move: [12, 12],
};

/**
 * Creates a value of the CSS `cursor` property with the icon of a tool.
 * Icons without a natural "tip" are drawn next to a small arrow, so it's clear which cell will be affected.
 *
 * @param icon The icon's ID in the sprite.
 * @param content The icon's SVG content.
 */
export function createToolCursor(icon: string, content: string) {
  const hotspot = HOTSPOTS[icon];
  const outlined = (content: string, transform = "") =>
    `<g color="black" stroke="white" stroke-width="1.5" paint-order="stroke"${transform}>${content}</g>`;

  if (hotspot) {
    const size = SIZES[icon] ?? ICON_SIZE;
    const scale = size / ICON_SIZE;
    const [x, y] = hotspot;
    return cursorValue(size, outlined(content), [Math.round(x * scale), Math.round(y * scale)], "crosshair", ICON_SIZE);
  }
  return cursorValue(
    ARROW_WITH_ICON_SIZE,
    ARROW + outlined(content, ' transform="translate(14 14) scale(0.667)"'),
    ARROW_TIP,
    "default",
  );
}

function cursorValue(size: number, content: string, [x, y]: [number, number], fallback: string, viewBox = size) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${viewBox} ${viewBox}">${content}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${x} ${y}, ${fallback}`;
}

/** The cursor of the tools which paint cells: only the arrow, so nothing covers the cells around it. */
export const ARROW_CURSOR = cursorValue(20, ARROW, ARROW_TIP, "default");

let sprite: Promise<Document> | undefined;

/** Returns the CSS cursor with the given icon of the application's sprite. */
export async function loadToolCursor(icon: string) {
  sprite ??= fetch("icons.svg")
    .then((response) => response.text())
    .then((text) => new DOMParser().parseFromString(text, "image/svg+xml"))
    .catch((error: unknown) => {
      // Let the next call retry.
      sprite = undefined;
      throw error;
    });
  const symbol = (await sprite).querySelector(`#${icon}`);
  if (!symbol) throw new Error(`There is no icon "${icon}" in the sprite.`);

  const serializer = new XMLSerializer();
  return createToolCursor(icon, [...symbol.children].map((child) => serializer.serializeToString(child)).join(""));
}
