/* tslint:disable */
/* eslint-disable */

export class PdfExporter {
    free(): void;
    [Symbol.dispose](): void;
    addFiles(files: Uint8Array): void;
    addFonts(fonts: Uint8Array): void;
    /**
     * Returns the palette in the order of the legend, with the stitches of the chart (i.e. the visible ones) counted.
     */
    colorUsage(): any;
    compileDocument(template: string): any;
    export(): any;
    constructor(embproj: Uint8Array, files: Uint8Array, fonts: Uint8Array);
    /**
     * Returns the role of every page of the last compiled document (e.g. `chart-color`, `legend`),
     * or `null` for the pages the template has not marked with `metadata(role)<page-role>`.
     */
    pageRoles(): any;
    /**
     * Returns the width and the height of a page of the last compiled document, in typographic points.
     */
    pageSize(page: number): Float64Array | undefined;
    /**
     * Renders a page of the last compiled document.
     * `pixel_per_pt` is the resolution of the image (pixels per typographic point); 2 by default.
     * `transparent` leaves out the background of the page; `false` by default.
     */
    preview(page: number, pixel_per_pt?: number | null, transparent?: boolean | null): RenderedPage | undefined;
    removeFile(file_name: string): void;
    removeFont(file_name: string): void;
}

export class RenderedPage {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    height: number;
    width: number;
    readonly len: number;
    readonly ptr: number;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_get_renderedpage_height: (a: number) => number;
    readonly __wbg_get_renderedpage_width: (a: number) => number;
    readonly __wbg_pdfexporter_free: (a: number, b: number) => void;
    readonly __wbg_renderedpage_free: (a: number, b: number) => void;
    readonly __wbg_set_renderedpage_height: (a: number, b: number) => void;
    readonly __wbg_set_renderedpage_width: (a: number, b: number) => void;
    readonly pdfexporter_addFiles: (a: number, b: number, c: number) => [number, number];
    readonly pdfexporter_addFonts: (a: number, b: number, c: number) => [number, number];
    readonly pdfexporter_colorUsage: (a: number) => [number, number, number];
    readonly pdfexporter_compileDocument: (a: number, b: number, c: number) => [number, number, number];
    readonly pdfexporter_export: (a: number) => [number, number, number];
    readonly pdfexporter_new: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number];
    readonly pdfexporter_pageRoles: (a: number) => [number, number, number];
    readonly pdfexporter_pageSize: (a: number, b: number) => [number, number];
    readonly pdfexporter_preview: (a: number, b: number, c: number, d: number) => number;
    readonly pdfexporter_removeFile: (a: number, b: number, c: number) => void;
    readonly pdfexporter_removeFont: (a: number, b: number, c: number) => void;
    readonly renderedpage_len: (a: number) => number;
    readonly renderedpage_ptr: (a: number) => number;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
