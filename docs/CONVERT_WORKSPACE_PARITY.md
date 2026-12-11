# Convert 3 workspace regression contract

The file library is the default surface. The existing renderer, conversion worker, desktop media service, document runtime, FFmpeg, metadata and updater remain the implementation of record. The new shell must not duplicate or remove their capabilities.

| Existing capability | Entry point |
| --- | --- |
| Raster compression and format conversion (PNG/JPEG/WebP/AVIF/ICO) | Per-file operation, batch actions, Adjust / All tools |
| Size limits, resize modes, background removal, color picking | Adjust / All tools |
| SVG passthrough, tracing, advanced settings, shapes and path editing | Vectorize, live preview, Adjust |
| Image comparison, zoom, pan, result size | Live preview, full inspector |
| Video codecs, containers, compression presets and progress | Compress video, Adjust |
| PDF/EPS/AI import and explicit extraction | Individual document Extract, All tools |
| Metadata read, embedded JPEG save, sidecar import/export | Metadata workspace / All tools |
| Saved presets, wizard, import/export, recent workflows | Workflows & presets / Manage presets |
| Complete folder copy, media-only output and original replacement | Review & export / All tools; mixed plans prohibit replacement |
| Original preservation, collision-safe output, cancel and retry | Existing export service |
| Settings, appearance, updates and product migration | Settings |

PDF hints are deliberately advisory; they inspect at most the first 128 KiB of up to 80 eligible folder documents per root. Compressed streams and unrecognized structures remain unverified. Extraction is explicit, uses the existing isolated document runtime, preserves the source document, and creates separate artwork in the batch. No dependency or document-runtime changes.

The native smoke suite verifies folder preservation, mixed settings, actual visible SVG pixels, inline-to-full preview transition, vector editing and explicit folder PDF extraction. Core tests cover the existing engines. Native ARM launch and comprehensive feature parity still require independent verification; no release may claim that verification solely from a renderer build.

## Uniform interaction requirements

The legacy sidebar must remain hidden across launch, library, every manual tool, scoped adjustments and export review. The focused file strip is scoped to the active selection or planned files, and the tool picker stays available during scoped adjustments. Metadata and removal are accessible from the library preview. Removing a file never deletes the original; the folder manifest remains intact. Export outcomes are reflected in the library and successful mixed-batch recipes appear in recent workflows. The same controls and output policies are reused across routes. Native smoke tests cover these transitions, not just the converter engines.

Library import has its own explicit mode: mixed files (including individually added metadata-only HEIC/HEIF) are accepted independently of the last tool, documents await explicit extraction, and drag-and-drop does not change a locked adjustment or review scope. Manual import retains its established document behavior.
