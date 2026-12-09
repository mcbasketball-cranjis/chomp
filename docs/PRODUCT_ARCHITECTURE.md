# Product separation: 2.7 internal architecture

2.7 remains one application, one installer, one app identity, one data profile and one user-visible feature set. Do not publish independent product packages from this branch.

## Implemented seams
- electron/main.cjs is the composition root, owns the native window, IPC sender authentication, preferences, updates and quit coordination.
- electron/media-service.cjs owns a per-process queue, folders, document imports, batch lifecycle, image publication and FFmpeg processing.
- electron/editor-service.cjs registers editor project/export and clipboard operations without a media queue dependency.
- electron/metadata-service.cjs is shared native metadata I/O; callers inject their authorized source lookup and source verification.
- electron/product-capabilities.json classifies the existing preload API; src/product-composition.js scopes renderer adapters. This is architectural isolation, not authorization or a license check.
- Studio accepts an optional artwork import adapter; only the unified shell knows the conversion queue. Shared settings accepts an injected editor factory. No new startup modes or feature removal.
- electron/product-preferences.cjs prepares validated product-specific preference projections for future migration without touching current user data. Existing project and preset formats remain unchanged.

## 3.0 product contracts
Chomp: native editing, raster/vector composition, editable projects and export, shared metadata and image codecs. Paid store distribution; license enforcement and store packaging are not implemented by the capability map.
Chomp Convert: image/video conversion and compression, document imports, vector tracing, batch/folder operations, presets and metadata. Free migration from the 2.7 updater or remain on 2.7.x. No paid-editor installer route.
Shared: decoding/encoding, vector paths/tracing, metadata parsing and writing, document import, file I/O, appearance, preferences and about infrastructure. Avoid copying implementations into two divergent forks.

## Further work before 3.0
- Split the remaining combined renderer shell and stylesheet into independently mountable product entries; the existing conversion renderer remains large.
- Introduce a shared source registry contract for metadata inside standalone Studio, including project and export integration.
- Separate product packaging, app IDs, data directories, feeds, settings and store entitlements. Preserve the old user profile and provide explicit migration of presets and validated preferences; do not change project extensions in 2.7.
- Implement and validate the converter-only transactional replacement helper. See PRODUCT_MIGRATION_3.md.
- Run existing full desktop tests on both operating systems, plus service contract tests. Then exercise each standalone composition separately with real packaging before publishing.

No user-facing product split is activated by this refactor.
