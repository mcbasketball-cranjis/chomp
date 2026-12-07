# Document runtime

EPS and PDF conversion use a standalone local WASM-based CLI launched in a separate process. No user files are uploaded and no external applications are required. Package preparation stages pinned releases into `vendor/document-runtime` before Electron Builder; the same portable WASM files are packaged for Windows x64, Intel Mac and Apple Silicon. The build retains the package lock and upstream notices. The helper's source and build instructions are in `document-runtime/`.

PDF extraction decodes embedded pictures rather than rasterizing entire pages. Duplicate image pixels are deduplicated. Text-only PDFs report that no pictures were found. EPS uses a PostScript interpreter and PDF-to-SVG vector writer; complex graphics may include raster elements inherent to the source or conversion. The original files are never modified. The converter has document size, output, page, pixel and process time limits.

See `document-runtime/SOURCE.md` for the upstream source and licensing requirements. Verify complete corresponding source before distributing this AGPL helper; do not substitute unrelated binaries or silently use PATH tools.

The release copies complete upstream engine trees from the staging install into `vendor/document-runtime-bundle/engines` with explicit entrypoints, independent of installer npm pruning. The desktop uses Electron's utility process to launch the file-oriented CLI; standalone Node tests use the same bundle. Actual unpacked and final packaged application tests verify imports before publication.
