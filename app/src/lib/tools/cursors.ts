/** The size of icons in the sprite. */
const ICON_SIZE = 24;

/** The size of the cursors which combine a crosshair with the icon of the tool. */
const CROSSHAIR_CURSOR_SIZE = 32;
/** The center of the crosshair. */
const CROSSHAIR_CENTER = 8;

/** Icons with a natural "tip", which are used as the cursor by themselves: the position of the tip. */
const HOTSPOTS: Record<string, [x: number, y: number]> = {
  eyedropper: [2, 22],
  // The falling drop.
  fill: [19, 16],
  // The rubbing edge.
  eraser: [7, 20],
  move: [12, 12],
};

/**
 * Creates a value of the CSS `cursor` property with the icon of a tool.
 * Icons without a natural "tip" are drawn next to a small crosshair, so it's clear which cell will be affected.
 *
 * @param icon The icon's ID in the sprite.
 * @param content The icon's SVG content.
 */
export function createToolCursor(icon: string, content: string) {
  const hotspot = HOTSPOTS[icon];
  // The white outline makes the cursor visible on dark stitches.
  const outlined = (content: string, transform = "") =>
    `<g color="black" stroke="white" stroke-width="1.5" paint-order="stroke"${transform}>${content}</g>`;

  if (hotspot) return cursorValue(ICON_SIZE, outlined(content), hotspot);

  const c = CROSSHAIR_CENTER;
  const lines = `M${c} 1V${c - 2}M${c} ${c + 2}V${2 * c - 1}M1 ${c}H${c - 2}M${c + 2} ${c}H${2 * c - 1}`;
  const crosshair =
    `<path stroke="white" stroke-width="3" stroke-linecap="round" d="${lines}"/>` +
    `<path stroke="black" stroke-width="1" d="${lines}"/>`;
  return cursorValue(
    CROSSHAIR_CURSOR_SIZE,
    crosshair + outlined(content, ' transform="translate(15 15) scale(0.667)"'),
    [c, c],
  );
}

function cursorValue(size: number, content: string, [x, y]: [number, number]) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${content}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${x} ${y}, crosshair`;
}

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
