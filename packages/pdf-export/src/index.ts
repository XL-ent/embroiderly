import * as Comlink from "comlink";

import type { PageImageOptions } from "./types.ts";
import type { PdfExporterWrapper } from "./worker.ts";

export class PdfExportService {
  #exporter: Comlink.Remote<PdfExporterWrapper> | null;
  #worker: Worker | null;
  /**
   * Resolves when the worker has instantiated the Wasm module.
   * The listener is attached right away: the worker may get ready before `init` is called.
   */
  #ready: Promise<void>;

  constructor() {
    this.#worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const worker = this.#worker;
    this.#ready = new Promise((resolve) => {
      const onMessage = (e: MessageEvent) => {
        if (e.data !== "READY") return;
        worker.removeEventListener("message", onMessage);
        resolve();
      };
      worker.addEventListener("message", onMessage);
    });
  }

  async init(canvas: OffscreenCanvas, patternData: Uint8Array, files: Uint8Array, fonts: Uint8Array) {
    if (!this.#worker) throw new Error("PDF Export service has been destroyed");

    // Wait for the ready signal before wrapping/instantiating.
    // Otherwise, the code freezes, as it never connects to the exposed class,
    // becasue the Wasm module being instanitated asynchronously inside the worker.
    await this.#ready;

    const PdfExporter = Comlink.wrap<typeof PdfExporterWrapper>(this.#worker);
    this.#exporter = await new PdfExporter(Comlink.transfer(canvas, [canvas]), patternData, files, fonts);
  }

  async addFiles(files: Uint8Array) {
    if (!this.#exporter) throw new Error("PDF Export service has been destroyed");
    await this.#exporter.addFiles(files);
  }

  async removeFile(fileName: string) {
    if (!this.#exporter) throw new Error("PDF Export service has been destroyed");
    await this.#exporter.removeFile(fileName);
  }

  async addFonts(fonts: Uint8Array) {
    if (!this.#exporter) throw new Error("PDF Export service has been destroyed");
    await this.#exporter.addFonts(fonts);
  }

  async removeFont(fileName: string) {
    if (!this.#exporter) throw new Error("PDF Export service has been destroyed");
    await this.#exporter.removeFont(fileName);
  }

  async compileDocument(template: string) {
    if (!this.#exporter) throw new Error("PDF Export service has been destroyed");
    return await this.#exporter.compileDocument(template);
  }

  async export() {
    if (!this.#exporter) throw new Error("PDF Export service has been destroyed");
    return await this.#exporter.export();
  }

  /** Renders a page on the canvas; returns its size in pixels. `pixelPerPt` is the resolution, 2 by default. */
  async preview(page: number, pixelPerPt?: number) {
    if (!this.#exporter) throw new Error("PDF Export service has been destroyed");
    return await this.#exporter.preview(page, pixelPerPt);
  }

  /** Returns the size of a page in typographic points. */
  async pageSize(page: number) {
    if (!this.#exporter) throw new Error("PDF Export service has been destroyed");
    return await this.#exporter.pageSize(page);
  }

  /** Returns the role the template has given to every page of the last compiled document, if any. */
  async pageRoles() {
    if (!this.#exporter) throw new Error("PDF Export service has been destroyed");
    return await this.#exporter.pageRoles();
  }

  /** Returns the palette in the order of the legend, with the visible stitches counted. */
  async colorUsage() {
    if (!this.#exporter) throw new Error("PDF Export service has been destroyed");
    return await this.#exporter.colorUsage();
  }

  /** Renders a page as an encoded image. */
  async exportImage(page: number, options: PageImageOptions) {
    if (!this.#exporter) throw new Error("PDF Export service has been destroyed");
    return await this.#exporter.exportImage(page, options);
  }

  destroy() {
    this.#exporter?.[Comlink.releaseProxy]();
    this.#exporter = null;

    this.#worker?.terminate();
    this.#worker = null;
  }
}

export * from "./types.ts";
