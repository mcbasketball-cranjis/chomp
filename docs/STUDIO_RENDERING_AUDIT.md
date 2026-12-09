# Studio spatial rendering regression audit (2.7 beta 2)
 
Root cause: tight raster layers were filtered in fixed source-sized buffers; boundary sampling replicated the edge and the renderer drew the result back into the unchanged layer rectangle. This truncated blur and other spatial effects independently of pixel selections.

- Expand transparent working margins for Gaussian, box, soften, tilt-shift, motion, lens, spin, zoom, bloom and displacement effects, accumulating support across the enabled stack. Maintain the original layer coordinate domain for effect centers and focus controls.
- Keep editable source dimensions and transformation geometry unchanged. Effects are composited with negative offsets rather than stretching their result to the old bounds. Use bounded temporary surfaces (20 megapixels; exceptionally large stacks may render at reduced internal resolution). Preview and export share the renderer.
- Apply deformation before the spatial effects stack, consistently in interactive Liquify, normal rendering and exports. Existing projects with both deformation and spatial effects may look different from earlier beta builds.
- Color-only effects (curves, selective color, noise, surface/median, sharpen, high pass, clarity) deliberately retain source alpha. Intentional clipping masks still clip to the base layer.
- Initialize masks as opaque over the working region; no arbitrary layer-sized mask rectangle. Allow shadows from artwork outside the document to enter the visible canvas; derive SVG filter/mask extents from geometry.
- Pixel selections are retained and visibly indicated during whole-layer effect editing. The effect scope is explicitly stated; selection-only non-destructive effects are not implemented.
- Regression coverage includes tightly cropped circle alpha beyond both old layer edges, stacked effects with a mask, an off-canvas shadow, live effect preview/application/undo, and effect allocation limits. Native export cases use the actual agent renderer. Tests also cover existing identity, transparency and color-preserving effects.
- Pixel retouching tools intentionally edit the source bitmap/selection and do not extend it; this is distinct from live spatial effects. The document canvas is the final output boundary. Full platform and visual regression results must be verified in CI before beta publication.
