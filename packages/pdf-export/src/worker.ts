import * as Comlink from "comlink";

import init, { PdfExporter } from "../src-wasm/pkg/";

import type { ColorUsage, CompilationOutput, PageImageOptions } from "./types.ts";

const wasm = await init();

export class PdfExporterWrapper {
  #offscreenCanvasContext: OffscreenCanvasRenderingContext2D;
  #exporter: PdfExporter;

  constructor(canvas: OffscreenCanvas, patternData: Uint8Array, files: Uint8Array, fonts: Uint8Array) {
    this.#offscreenCanvasContext = canvas.getContext("2d")!;
    this.#exporter = new PdfExporter(patternData, files, fonts);
  }

  addFiles(files: Uint8Array) {
    this.#exporter.addFiles(files);
  }

  removeFile(fileName: string) {
    this.#exporter.removeFile(fileName);
  }

  addFonts(fonts: Uint8Array) {
    this.#exporter.addFonts(fonts);
  }

  removeFont(fileName: string) {
    this.#exporter.removeFont(fileName);
  }

  compileDocument(template: string): CompilationOutput<number> {
    return this.#exporter.compileDocument(template);
  }

  export(): CompilationOutput<Uint8Array> {
    const { output, diagnostics } = this.#exporter.export() as CompilationOutput<number[]>;
    return { output: output === null ? null : new Uint8Array(output), diagnostics };
  }

  /** Returns the size of a page in typographic points. */
  pageSize(page: number) {
    const size = this.#exporter.pageSize(page);
    return size && { width: size[0]!, height: size[1]! };
  }

  pageRoles() {
    // `None` is `undefined` in JavaScript.
    return (this.#exporter.pageRoles() as (string | undefined)[]).map((role) => role ?? null);
  }

  colorUsage() {
    return this.#exporter.colorUsage() as ColorUsage[];
  }

  /** Renders a page on the canvas; returns its size in pixels. `pixelPerPt` is the resolution, 2 by default. */
  preview(page: number, pixelPerPt?: number) {
    return this.#render(this.#offscreenCanvasContext, page, pixelPerPt, false);
  }

  /** Renders a page as an encoded image, without touching the preview. Only PNG images can be transparent. */
  async exportImage(page: number, { format, pixelPerPt, transparent = false }: PageImageOptions) {
    const canvas = new OffscreenCanvas(1, 1);
    const context = canvas.getContext("2d")!;
    if (!this.#render(context, page, pixelPerPt, transparent && format === "png")) return undefined;

    if (format === "jpeg") {
      // JPEG has no transparency: a page without a background would get a black one.
      context.globalCompositeOperation = "destination-over";
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }

    const blob = await canvas.convertToBlob({ type: `image/${format}`, quality: 0.95 });
    return new Uint8Array(await blob.arrayBuffer());
  }

  #render(context: OffscreenCanvasRenderingContext2D, page: number, pixelPerPt?: number, transparent?: boolean) {
    const renderedPage = this.#exporter.preview(page, pixelPerPt, transparent);
    if (!renderedPage) return undefined;

    const { width, height, ptr: bufferPointer, len: bufferLength } = renderedPage;

    const wasmMemoryView = new Uint8ClampedArray(wasm.memory.buffer, bufferPointer, bufferLength);
    const imageData = new ImageData(wasmMemoryView, width, height);

    context.canvas.width = width;
    context.canvas.height = height;

    context.putImageData(imageData, 0, 0);

    renderedPage.free();
    return { width, height };
  }
}

Comlink.expose(PdfExporterWrapper);
postMessage("READY");
