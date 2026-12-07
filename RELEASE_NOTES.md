# Chomp 2.6.0 Beta 2

**Preview release — opt-in testers only through the app updater. Chomp Studio is Alpha.**

- Editable image metadata, new Settings, feedback email drafts and stable/beta channel enrollment.
- EPS-to-SVG and embedded PDF picture extraction (optional separately installed Inkscape with EPS support/Ghostscript and Poppler pdfimages; not bundled in this beta).
- Improved vector color segmentation, ICO conversion and multi-resolution icon export.
- Chomp Studio Alpha: editable raster/vector layers, photo adjustments, crop/resize, transformations, shapes/text, pen and path points, reversible masks, blend modes, .chomp projects, and export presets including PNG, JPEG, WebP, ICO and supported SVG.

## Known limitations

- Native document tools are not bundled in this prerelease; use trusted documents and maintained external tools. The stable release requires approved bundled helpers.
- Complex SVG imports may need raster fallback. SVG export is limited to supported vector layers. Save editable projects before leaving Studio; use a new filename for project revisions.
- The original reported WebP color regression has not been directly verified.
- Installed macOS and Windows apps can download future beta builds and restart/install in-app. Portable builds use the installer. Microsoft Store builds are excluded. Stable installations do not receive this prerelease unless enrolled.

Publication is gated on Linux regression tests and Windows/macOS packaging and runtime checks.

Beta 2 fixes the updater's beta installation path. On 2.5.1, switch to Stable to install 2.5.2, then return to Beta. If already on beta 1, one manual upgrade to beta 2 is needed.
