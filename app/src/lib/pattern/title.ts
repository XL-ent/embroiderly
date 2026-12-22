/** The title the editor gives to new patterns: the user hasn't chosen it. */
const DEFAULT_PATTERN_TITLE = "Untitled";

const PATTERN_FILE_EXTENSION = /\.(?:embproj|oxs|xsd)$/iu;

/** The title the user gave to the pattern, or an empty string if it is not set or still the default one. */
export function ownPatternTitle(title: string | undefined): string {
  const trimmed = title?.trim() ?? "";
  return trimmed === DEFAULT_PATTERN_TITLE ? "" : trimmed;
}

/** Removes the extension of a pattern file from its name. */
export function stripPatternExtension(name: string): string {
  return name.replace(PATTERN_FILE_EXTENSION, "");
}

/** Whether a tab title is only a stand-in (the default title or a file name) and not the pattern's own title. */
export function isStandInTitle(tabTitle: string): boolean {
  return !ownPatternTitle(tabTitle) || PATTERN_FILE_EXTENSION.test(tabTitle);
}
