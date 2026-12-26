export interface CompilationOutput<T> {
  output: T | null;
  diagnostics: Diagnostic[];
}

export interface Diagnostic {
  from: number;
  to: number;
  severity: DiagnosticSeverity;
  message: string;
}

export type DiagnosticSeverity = "error" | "warning";

export interface PageImageOptions {
  format: "png" | "jpeg";
  /** The resolution, in pixels per typographic point. */
  pixelPerPt: number;
  /** Leaves out the background of the page (PNG only). */
  transparent?: boolean;
}

/** The numbers of stitches by type. */
export interface StitchCounts {
  full: number;
  petite: number;
  half: number;
  quarter: number;
  back: number;
  straight: number;
  frenchKnots: number;
  beads: number;
}

/** A thread of the pattern and how much it is used in the chart. */
export interface ColorUsage {
  brand: string;
  number: string;
  name: string;
  /** A hex color without `#`. */
  color: string;
  counts: StitchCounts;
}
