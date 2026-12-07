# Chomp Document CLI — corresponding source and license

The standalone CLI (`convert.mjs`, licensed AGPL-3.0-or-later) is a separate program that accepts an input file and emits output files. Chomp launches it in a subprocess and does not import its libraries. Chomp's existing application license is unchanged. This directory and `scripts/prepare-document-runtime.mjs` contain the wrapper source and build instructions (`node scripts/prepare-document-runtime.mjs`). The installed package directories retain the upstream notices; the exact package-lock is retained alongside the standalone helper.

Upstream source and build instructions:

- MuPDF.js 1.28.6: https://github.com/ArtifexSoftware/mupdf.js ; MuPDF upstream source: https://github.com/ArtifexSoftware/mupdf/tree/1.28.6 ; source releases: https://mupdf.com/releases/
- wghostscript 0.2.0: https://gitlab.com/wasmedia/wghostscript ; published package: https://www.npmjs.com/package/@wasmedia/wghostscript/v/0.2.0 ; Ghostscript upstream: https://github.com/ArtifexSoftware/ghostpdl-downloads/releases
- GNU AGPL text: https://www.gnu.org/licenses/agpl-3.0.html

Before distributing the helper, confirm that exact complete corresponding source, including the upstream WASM build inputs and scripts, is available under the applicable terms. The wrapper is not a commercial license grant. Runtime artifacts must not silently fall back to external installed programs.

## Publication gate

The release workflow requires a reviewed corresponding-source archive for the exact bundled versions (including the wrapper, upstream source, license texts, patches, WASM build scripts and relevant build inputs). After reviewing completeness and version correspondence, configure the repository Actions variables `CHOMP_DOCUMENT_SOURCE_URL` (HTTPS archive URL) and `CHOMP_DOCUMENT_SOURCE_SHA256` (SHA-256). CI verifies the archive hash, attaches it to the draft release, and requires the source asset before publishing. Do not set these variables merely to bypass the gate; repeat review whenever the runtime versions change. The variables are not user-facing settings and are not needed for development or local document conversion.
