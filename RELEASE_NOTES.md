# Chomp 2.6.0 Beta 7

## Document import
- Vector-only PDFs no longer return the no-embedded-images error: import visible pages as SVG when safe, with a transparent PNG fallback.
- Existing raster image extraction and Beta 6 file-lock handling remain intact.
- Tests cover real vector-only PDFs and visible output.

## Studio
- Native-resolution rectangular, elliptical, freehand lasso and magic wand selection.
- Replace, add and subtract selection modes, including Shift and Alt/Option modifiers.
- Fill bucket with tolerance, contiguous/global matching and selection constraints; vector recoloring.
- Local healing brush with adjustable diameter and strength; undoable, selection-aware raster edits.
- Select all, invert, deselect, clear selected pixels and copy selection to a new layer.
- Sixteen layer blending modes directly in layer properties.
- Regression tests for pixel masks, filling, healing, layer blending and real desktop interaction.

Pixel editing currently operates on an active unlocked image layer. Healing is local sampled-color repair, not generative inpainting. All Beta 6 features are retained. Beta software; save backups.

The exact release source and pinned upstream document engine sources are included in the accompanying archive and checksum.
