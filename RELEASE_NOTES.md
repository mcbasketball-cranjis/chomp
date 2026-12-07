# Chomp 2.6.0 Beta 4

Includes the integrated Studio and Settings redesign, direct feedback submission, contextual brush tools and the corrected in-app updater from earlier preview work.

## Document import
- EPS converts locally to SVG, with automatic SVG output selection for EPS-only batches.
- PDF picture extraction is a batch option under Options; PDF-only input enables it automatically. Mixed batches can extract pending PDFs after enabling the toggle.
- Self-contained local document runtime replaces external Inkscape and Poppler dependencies. No document uploads. Text-only PDFs report no embedded pictures.
- Publication requires real packaged converter tests, cross-platform regressions and reviewed corresponding-source materials for the bundled helper.

Studio remains Alpha. Complex EPS may contain raster elements, and the user's original problematic files have not been tested.

## About
Settings → About includes version, project information, privacy, open-source credits, packaged licenses and release/source links. The macOS About menu opens the same page.
