# Chomp 2.6.0 RC1.1

Maintenance update to the first Chomp 2.6.0 release candidate.

- Improved EPS ingestion for negative, offset and trailer-declared bounding boxes, including CMYK artwork.
- Added PDF-compatible and supported legacy PostScript-based Adobe Illustrator (.ai) ingestion. Save with Create PDF Compatible File enabled for best compatibility.
- Removed the permanent Studio tool-description banner, retaining contextual controls and hover labels.
- Fixed toolbar sizing, horizontal clipping and nested scrollbar behavior on Windows and macOS.
- Added document ingestion and toolbar geometry regression coverage.

Internal version 2.6.0-beta.14 is distributed through the existing beta channel. Existing beta.12 and beta.13 installations can discover it automatically. The separate original -rc.1 build is not downgraded. Stable and Store channels are unaffected.
