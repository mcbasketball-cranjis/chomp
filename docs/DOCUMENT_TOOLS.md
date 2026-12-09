# Native document tool bundles — release gate

Development can use independently installed Inkscape/Ghostscript and Poppler. Production requires approved redistributable native helpers for Windows x64, macOS x64 and macOS arm64.

Stage complete relocatable bundles under `vendor/document-tools/<platform>-<arch>/bin/` containing `inkscape`, `pdfimages`, `gs` (Windows: `inkscape.exe`, `pdfimages.exe`, `gswin64c.exe`), all needed libraries and resources, `LICENSES.txt`, and `SOURCE.txt` at the target root. Native wrappers must resolve bundle-relative resources and libraries; macOS must support app signing.

Populate document-tools.lock.json with target entries containing origin, sourceOffer and files (relative filename to SHA-256 hex). Enumerate every payload file, including licenses and corresponding-source information. Inkscape, Poppler and Ghostscript have differing copyleft obligations; do not assume FFmpeg's LGPL packaging process applies. Do not redistribute unreviewed binaries.

`node scripts/verify-document-tools.mjs --required` fails closed if a platform manifest or payload is missing. The release workflow invokes this gate. PR builds can use external tools and run real Linux integration tests. A missing lock entry is a release blocker; this commit does not provide native binaries.

For CI staging, each target also needs `archive` (HTTPS URL of an approved ZIP) and `archiveSha256` (64 lowercase hex characters). The archive must contain the target's contents at its root, not an enclosing folder. `node scripts/stage-document-tools.mjs` downloads the pinned archive, verifies its digest and all individual files, and rejects unapproved payloads. Keep corresponding source availability and license review current for each version.
