# Chomp 2.7 Beta 2

A Studio-focused follow-up to Beta 1, with improvements to everyday editing and the underlying rendering engine.

## Canvas and layers
- Actual-percentage zoom, cursor-anchored magnification, dedicated Fit and 100% controls, expanded scrolling space and improved panning.
- Horizontal live document-tab reordering, animated neighboring tabs, edge scrolling and Escape to cancel.
- Contextual layer menus with type-aware editing, arrangement, styles, adjustments and layer management.
- Image Metadata moved from the toolbar into Image → Image Metadata.

## Rendering and selections
- Transparent working margins for blur, bloom and spatial effects prevent rectangular cutoffs around tightly cropped artwork.
- Improved mask, outline and off-canvas shadow extents in the shared renderer and SVG export.
- Persistent selection indicator and visible selection boundaries during whole-layer effect previews.
- Warp and Liquify now run before spatial effects; existing projects combining them may render differently.
- Particularly large effect stacks may use reduced internal rendering resolution.

## Clipboard
- Prioritize native SVG and PDF artwork over raster previews, support additional native formats, copied local vector files and embedded SVG.
- Expand editable SVG import support. Unsupported SVG features still require explicit rasterization.

## Validation
- Added native clipboard, zoom-corner, live tab sorting, layer context menu and pixel-level effect regression coverage.

This is a prerelease for the beta channel. Stable users remain on 2.6.1. Back up important projects before testing.
