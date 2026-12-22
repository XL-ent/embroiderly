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
