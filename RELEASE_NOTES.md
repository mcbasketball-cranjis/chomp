# Chomp 2.6.0

Chomp 2.6 is the biggest expansion of Chomp since 2.5.2. It brings a full layered image and vector editing workspace alongside the local conversion and compression tools, new document formats, customizable workflows, and a redesigned desktop experience.

## Chomp Studio
- New layered editor for raster images, editable vector shapes, paths, brush strokes and text; layer visibility, locking, naming, ordering, grouping, clipping, opacity, blending, masks, gradients, outlines and shadows.
- Multiple open projects, document previews in tabs, undo/redo, copy/paste, editable .chomp project save/open, and export to PNG, JPEG, WebP, ICO and supported editable SVG.
- Redesigned New Document chooser: 25 blank size presets, searchable categories, recent and personal sizes, custom pixel/physical dimensions, PPI, and transparent or solid backgrounds. PNG and JPEG export retain the chosen resolution metadata.
- Direct manipulation, resize, rotate, flip, align, crop, image and canvas resize, trim, fit/fill, precise transform, perspective warp, mesh warp and Liquify.
- Shape library, editable Pen and node tools, Boolean shape operations, and a Line/Curve tool with straight, Bézier and spline editing.
- Rich text on canvas, installed fonts, mixed formatting, text boxes, alignment and line spacing, text on paths, and text outline conversion.
- Paint, erase, mask, fill, clone, eyedropper and healing brushes, adjustable brush profiles, presets, shortcuts and zoom-aware cursor/loupe.
- Rebuilt local healing engine with whole-stroke source exclusion, structure-aware patch matching, texture and tone correction, smooth overlap, automatic or sampled source, diameter up to 512 px, strength/hardness/texture controls and cancelable worker processing.
- Pixel selections, rectangle/ellipse/lasso, adaptive magic wand tolerance, add/subtract selections, invert, grow/shrink/border, copy to layer and delete selected pixels.
- Color adjustments, RGB curves, selective color, presets, editable effects stack including blur, noise, sharpening, grain, distortion and lighting effects.
- Customizable toolbar, hover labels, rulers with physical units, document-specific guides, center/third/quarter presets, guide and pixel snapping, pixel grid and Shift-constrained strokes. Canvas-only and panel visibility controls.

## Conversion and productivity
- Local EPS-to-SVG conversion with improved offset, negative, fractional and trailer bounds handling, including CMYK source artwork.
- PDF embedded-image extraction or visible page artwork import; PDF-compatible and supported legacy PostScript Adobe Illustrator (.ai) import. Original documents stay unchanged.
- ICO input and multi-resolution ICO export; icon size presets.
- Improved vector tracing for flat logos, antialiasing, transparency, foreground color segmentation and cleaner contours; adjustable tracing detail, colors, smoothing, corner handling and cleanup.
- Personal processing preset wizard for image, video and mixed batches, with independent media rules, output format, quality, resizing, file size limit, background removal and tracing/video options; save, organize and import/export preset libraries.
- More flexible target sizing: maximum edge, fit, pad, crop and stretch.
- Improved local background and transparency handling; explicit color selection and tolerance controls.

## Metadata, settings and desktop experience
- Metadata workspace replaces Image Cleanup: inspect recorded camera/lens, capture dates and exposure; edit descriptive fields, import/export XMP sidecars, and create new JPEG copies with supported EXIF edits without recompressing the pixel stream.
- Camera and lens annotations and iPhone model reference selector; bounded AVIF and HEIC/HEIF metadata inspection (HEIC/HEIF is metadata-only). Original images are preserved. Metadata editing does not authenticate image provenance.
- Redesigned Settings, About, feedback, persisted appearance, Studio toolbar and guide preferences, and opt-in update-channel controls.
- New layered macOS app icon; native Liquid Glass on supported macOS 26+ systems, including Studio toolbar/sidebar/inspector surfaces and loupe, with fallback on older systems or reduced transparency.
- Conventional Windows Studio menu bar; native macOS menus, searchable command palette, improved compact layouts, fewer redundant controls and corrected toolbar scrolling.
- Subtle Made with ❤️ in Florida 🌴 credit in About.

## Updates and compatibility
- Stable 2.6.0 supersedes 2.5.2 and the 2.6 beta/RC builds; installed Windows and macOS clients use the existing verified update paths. Portable and ZIP distributions retain their applicable manual update behavior.
- Stable and beta feeds remain separate; source and installer integrity checks, document-runtime corresponding source archive, packaged import tests and regression coverage expanded.
- Windows x64, Intel Mac and Apple Silicon packages. Microsoft Store availability follows its own certification process.

## Notes
- Studio currently uses RGB/8-bit rendering with a 4096-pixel-per-side canvas limit. Complex SVG artwork may require raster fallback; AI files without compatible PDF or supported PostScript content must be resaved with Create PDF Compatible File enabled.
- Healing is local content-aware reconstruction, not generative AI; complex photographs may still require manual retouching.
- Chomp remains one application in 2.6. The planned future product split is not part of this release.
