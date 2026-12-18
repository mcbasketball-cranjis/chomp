# Chomp

Local image/video compression and vector conversion for Windows and macOS. Uses Squoosh-derived codecs through [jSquash](https://github.com/jamsinclair/jSquash) and a built-in JavaScript SVG tracer. Images are processed locally, without uploads.

## Usage

1. Windows: run `Chomp-<version>-win-x64-Setup.exe`. It installs the supporting files and a Start menu shortcut. macOS: open the DMG, drag Chomp into Applications.
2. Drop images, videos, or folders into the window, or click **Add media** / **Add folder**. Packaged video compression uses the built-in FFmpeg engine.
3. Choose an output format. Select **SVG (editable vectors)** to trace raster artwork into actual vector paths, or choose PNG/WebP/JPEG/AVIF to rasterize an SVG. Optionally resize or remove a solid background.
4. Choose an output folder and click **Compress batch** (or **Compress videos** in the Video workspace).

## Video compression (no separate installation)

The desktop application includes a **local FFmpeg engine** in packaged
Windows/macOS builds. Select **Video** for H.264, H.265/HEVC, AV1, VP9, or
animated GIF, with compatible MP4, MKV, MOV, WebM and GIF output.
Chomp discovers the available encoders automatically and prevents incompatible
codec/container selections. Supported input extensions now include MP4, MOV,
MKV, WebM, AVI, MPEG, TS/MTS/M2TS, FLV, OGV, WMV, ASF, 3GP, MXF, VOB and GIF.

No external tool installation or media upload is required. The existing
**Compress** workspace still handles mixed image/video folders. Originals are
preserved. The video encoder and source terms are documented in
[Bundled FFmpeg](docs/BUNDLED_FFMPEG.md).

## Metadata editor

The Metadata workspace replaces Image Cleanup. It reads recorded EXIF camera and lens information (including iPhone photos in supported containers), capture timestamps, exposure, focal length, ISO and software without rewriting the source. Edit title, description, credit, copyright, keywords and rating per selected JPEG, PNG or WebP image; export a standard XMP sidecar through a native save dialog. This leaves the original image, embedded metadata and provenance intact. Camera and lens corrections can be entered manually even when original EXIF values are missing. These are explicitly labeled user-supplied annotations in a separate Chomp XMP namespace, not replacement EXIF capture fields or verified provenance. Existing sidecars are not overwritten. Import supported fields from an existing XMP sidecar (up to 1 MB) into the selected image's draft. AVIF and HEIC/HEIF support bounded, single-Exif-item ISO-BMFF inspection; HEIC/HEIF photos can also be previewed and converted in the regular image queue. Metadata is read from the original container, not from the decoded preview. Metadata inspection supports files up to 64 MB. The JPEG-only embedded EXIF export creates a new copy with manually entered camera/lens, exposure, date, description, credit and copyright tags. It retains the compressed pixel stream, unrelated segments and existing TIFF offsets; blank fields keep existing values. Recognized possible signed provenance manifests, malformed EXIF and oversized APP1 segments are rejected. The optional iPhone model and camera-category reference selector covers 11 through 18 Pro/Pro Max, including mini, Plus, e, Air and SE variants. It does not claim that edited values authenticate the capture, and exact Apple lens strings or optical settings are not guessed. Title, keywords and rating use XMP sidecars. Other formats are inspection/sidecar only.

## Image metadata

When a JPEG, PNG or WebP preview is loaded, Chomp inspects recognized source metadata containers locally. A compact banner lists detected EXIF, XMP, text, comments or Photoshop/IPTC data, and flags possible provenance containers when recognized. The information icon works with hover and keyboard focus. No files, metadata values or verification requests are sent anywhere. This is a container-level indication, not a complete metadata inventory or signature validation; AVIF, SVG, video, oversized previews and other unsupported inputs are not scanned. Existing raster re-encoding generally omits source metadata; use the Metadata workspace to inspect original data and export descriptive metadata separately. Preserve originals for provenance. The scan does not detect SynthID.

## Appearance and size limits

Appearance follows the system theme. Mac users can optionally select System, Light, or Dark from the Appearance menu. 

Enable **Maximum file size**, enter a value, and select KB or MB. The app first lowers quality within your selected quality setting, then reduces image dimensions if necessary. PNG fitting uses resizing because PNG compression is lossless. Limits range from 1 KB to 512 MB (1 KB = 1,024 bytes). Successful exports never exceed the limit. Failed images are not replaced; in full-folder copies, their original copies remain and may exceed the limit.

Individual image exports use `name-compressed.ext`. Duplicate names receive a number. Existing exports are not overwritten.

## Folder quick compress

Dropping a folder scans all subfolders for JPEG, PNG, HEIC/HEIF, WebP, AVIF, and SVG images. Non-image files are excluded from compression. Choose one mode:

- **Duplicate folder**: create `folder-compressed` in the chosen output location, copy the full folder structure and all regular files, and replace successfully compressed images in that copy. Non-image contents stay byte-for-byte unchanged. Failed images keep their original copies. Source files are unchanged.
- **Images only**: create a new output folder containing only successfully compressed images, with the same relative subfolder paths.
- **Replace originals**: replace successfully compressed images in their source folders. Non-image files and failed images are unchanged. This mode keeps original formats, filenames, and paths; it does not need an output folder. Changes cannot be undone by the app.

Folder mode defaults to **Keep original format**. Copy and image-only modes also allow format conversion. Conversion changes file extensions and may require updating references in HTML or other files. Existing names are resolved with numbered suffixes.

Select an output location outside the source folders. Multiple source folders receive separate output directories. Symbolic links and special files are skipped. Folders are limited to 100,000 entries. Oversized images are excluded from compression but retained in full-folder copies. Source changes detected after scanning are rejected; clear the queue and add the folder again.

Replacement writes to a temporary file, flushes it, checks the source again, then renames it over the original. Stopping keeps completed replacements; remaining images are untouched. Folder exports start a new output directory on each run. A stopped or failed preparation may leave a partial output folder.

Failed files can be retried. **Stop after this image** saves the current file and leaves the rest queued. After a successful batch, **Compress again** exports another set using the current settings.

## Formats and limits

- Inputs: still JPEG, PNG, HEIC/HEIF, WebP, AVIF, and SVG; up to 512 MB per image. Raster decoding is limited to 160 megapixels.
- HEIC/HEIF: the primary HEVC-coded still is decoded locally, including cropped tile grids, using the bundled codec (64 megapixel limit). HEIC is input-only; PNG is the fallback for “Keep original format”. Exported pixels are SDR, not a copy of Live Photo motion, HDR gain maps, depth or metadata.
- Outputs: JPEG (MozJPEG), WebP, PNG (OxiPNG), AVIF (libavif), and SVG (editable vector paths).
- JPEG replaces transparency with white. PNG and SVG support transparent output; their quality control is disabled.
- Images are converted to 8-bit sRGB. Orientation is applied and metadata is removed.
- Animated images are rejected. Output files can be larger than their sources; size changes are shown in the queue.

## SVG conversion and transparency

- **Raster → SVG:** Choose **SVG (editable vectors)** as the output format. Choose Simple (clean shapes), Balanced (default), or Detailed (more colors and contours). The tracer generates real colored SVG paths, **not an SVG wrapper around an embedded raster image**.
- **Transparent PNG → SVG:** Existing transparent pixels are ignored by tracing, so the output SVG has **no added solid background**. Partially transparent regions are represented using fill opacity. The viewBox retains the image's aspect ratio.
- **Optional background removal:** Enable **Remove background** and adjust the tolerance for a solid or near-solid backdrop, including white/black JPEG backgrounds. Chomp infers the background color from agreeing opaque corners (never assumes white) and offers two removal areas: **Edges only** (default; removes connected exterior background while protecting enclosed details), and **Everywhere · including letter holes** (removes matching background-colored pixels anywhere, such as the enclosed counters inside O, e, p, or a). Everywhere also removes other intentional logo details that use the same color, so choose Edges only to preserve those details. Neither mode is AI subject segmentation for complex photographic backgrounds.
- **SVG → raster:** Add SVG files and choose PNG, WebP, AVIF, or JPEG. Rasterization occurs locally. Select PNG, WebP, or AVIF to preserve transparency; JPEG is always opaque.
- **SVG → SVG:** Existing vector artwork is kept intact instead of being retraced. Background removal is intended for bitmap input, or SVG rendered to a raster output. SVGs with external resources, scripts, or active markup are rejected for safety.

**Vector Studio shape movement:** After tracing, choose **Edit shapes**, select a shape, then select **Move**. Drag the selected shape across the preview to reposition its complete outline (including Bézier handles and holes), or use the arrow keys to move it by one vector unit at a time. Hold Shift while using arrow keys for quarter-unit precision. Every completed drag or key nudge creates an undoable edit; the exported SVG contains the moved vector coordinates and never embeds the original image. Turn Move off to return to selecting and editing individual paths. Use Pan separately for navigating a zoomed preview.

For photographs, detailed gradients, and complex textures, automatic vector tracing is an approximation and may produce large files. It is intended primarily for logos, icons, illustrations, and flatter artwork. The optional file-size limit is enforced on exported SVG files, but SVG path data cannot be quality-compressed like JPEG/WebP.

## Microsoft Store (MSIX)

Windows Store submissions use a separate **unsigned** `.msix` package that Microsoft
code-signs after certification. The normal GitHub EXE installers and updater
stay independent. To produce a submission-ready MSIX, reserve Chomp in Partner
Center, then run the dedicated **Build Microsoft Store MSIX** GitHub Actions
workflow with the exact package identity and publisher details.

See [Microsoft Store packaging and submission](docs/MICROSOFT_STORE.md).

## Development

Requires Node.js 24 and pnpm 11.

```sh
pnpm install
node node_modules/electron/install.js
pnpm build
pnpm start
```

`pnpm dev` runs the interface in a browser. File and folder operations require Electron. Rebuild before starting Electron after changes.

## Tests

```sh
pnpm test
pnpm build
pnpm test:desktop
pnpm test:vector
pnpm test:folders
pnpm test:appearance
```

The desktop tests cover exports, resizing, failed images, duplicate filenames, source preservation, and stopping a batch. The vector tests check true SVG path output, transparency round trips, and edge-only and everywhere background removal, including white/black JPEG letter counters. Folder tests use actual directory drag-and-drop and check all three output modes with nested mixed files and all four codecs. Appearance tests check themes, persistence, Windows title-bar overlay, native maximize/restore, and strict size limits for all formats.

## Packaging

```sh
pnpm dist:win
pnpm dist:mac
```

Run the Windows command on Windows and the macOS command on a Mac. Packages are written to `release/` for the host architecture. To build both Mac architectures:

```sh
pnpm build
pnpm exec electron-builder --mac dmg zip --arm64 --x64
```

The GitHub Actions workflow builds Windows x64 and macOS Intel, then cross-packages Apple Silicon (arm64) using the Intel Mac runner when main is updated, a `v*` tag is pushed, or the workflow runs manually. Windows and Intel macOS run the packaged desktop, folder, vector, and appearance tests; arm64 is statically checked for correct architecture, DMG contents, and code-signature integrity, but not executed on native Apple Silicon hardware in CI. Windows also tests installation, the installed app, shortcuts, and uninstallation on the disposable runner. Once all checks pass, the workflow publishes a GitHub release with the Windows installer, ZIPs, and macOS DMGs. Old GatorSqoosh releases are removed after Chomp is published.

Portable Windows ZIPs are also provided. Extract the entire folder and keep its files together; the EXE depends on the bundled resources. The installer handles these files automatically and does not require admin rights.

## Windows security and signing

An unknown-publisher SmartScreen warning is a reputation warning, not a named malware detection. Changing the package to an installer does not establish publisher reputation. The release workflow scans Windows outputs with Defender when the hosted scanner is available and publishes `Defender-scan.json` with the exact scan status and SHA-256 hashes. A scan detection or scanner failure blocks publication; an unavailable scanner is explicitly reported. Antivirus scan results do not establish SmartScreen reputation.

To sign Windows installers and app executables, configure repository secrets `WINDOWS_CSC_LINK` (certificate URL or base64 PFX) and `WINDOWS_CSC_KEY_PASSWORD`. Use a trusted code-signing certificate; self-signed certificates are not publicly trusted and do not establish SmartScreen reputation. No signing certificate is included. Signing identifies the publisher but does not guarantee immediate SmartScreen acceptance, and managed work PCs may enforce stricter policies.

macOS packages use an **ad-hoc code signature** (no Apple Developer ID) so the app and nested Electron frameworks can pass code-signature integrity checks. Ad-hoc signatures do **not** establish a trusted publisher, defeat macOS Gatekeeper, or notarize an app. Windows packages remain unsigned unless configured with a real certificate. For warning-free public distribution, configure Apple **Developer ID Application** signing and Apple's notarization workflow; a paid Apple Developer Program membership and signing/notarization credentials are required. Before enabling Developer ID signing, replace `mac.identity: "-"` and the ad-hoc entitlements with the correct trusted-signing configuration and CI secrets.

### Opening Chomp on macOS

For releases that are not Apple-notarized, download Chomp only from the official project's GitHub Releases, confirm you have the correct Mac architecture, and drag `Chomp.app` into `/Applications`. Try to open it once; if it is blocked, go to **System Settings → Privacy & Security → Open Anyway** and approve the specific app. Apple warns that overriding security protections can be dangerous; only proceed with builds you trust and can verify.

If an app downloaded from the official release shows **"damaged and can't be opened"**, this can be caused by Gatekeeper quarantine on an unnotarized app, but may also indicate actual corruption or tampering. Re-download it first if integrity is uncertain. For a copy you built yourself or have independently verified, you can clear the quarantine attribute **on Chomp only**:

```sh
xattr -dr com.apple.quarantine "/Applications/Chomp.app"
```

This changes the Mac's trust handling for that one downloaded app; it is **not** proof that a file is safe, is **not** notarization, and does not repair a corrupted app. Do not globally disable Gatekeeper.

`pnpm build` generates Windows ICO, macOS ICNS, and PNG icons from `assets/icon-source.png` using `scripts/icons.mjs`. To test an unpacked package, run `pnpm test:package` after packaging.

## License

Apache-2.0. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and `licenses/` for codec licenses. Chomp is not affiliated with Google or the Squoosh team.

## Internal self-signing

On the Windows account/computer that owns the non-exportable signing key, run `./scripts/build-internal.ps1`. For a new identity, explicitly use `-CreateCertificate`. This creates a code-signing key in CurrentUser\My and exports only its public CER into the ignored `internal-release/` folder. It does not add certificate trust or bypass application-control policies. See [recipient instructions](docs/INTERNAL-DISTRIBUTION.md). These local builds are separate from public GitHub release builds and do not upload the private key.


## Windows upgrades and local signing

Run the newest Setup.exe to update Chomp. It also removes installed GatorSqoosh versions for the same Windows user, retaining app data. Portable copies are independent files/folders and must be replaced manually; setup does not search Downloads or remove compressed images.

Every Windows Setup.zip, Portable.zip, and portable folder ZIP includes the local signing script, **Sign on this PC.cmd**, **Sign installed Chomp.cmd**, and [instructions](windows-signing/READ-ME-FIRST.txt). Extract the complete ZIP, run the launcher, and type SIGN. The standalone EXEs have the same helpers in Chomp-Windows-Signing-Kit.zip.

```powershell
powershell.exe -NoProfile -File ".\Sign-Locally.ps1"
# After installing or updating:
powershell.exe -NoProfile -File ".\Sign-Locally.ps1" -Installed
```

The script reuses an existing Chomp/GatorSqoosh local signing key when available. No private key is distributed, trust is not installed, and security policy is not changed. Signing a setup executable does not sign the app inside it. Updates replace executables, so sign new copies again as needed. A self-signed file may still be blocked by SmartScreen or company policy.

### Development preview: document imports, Settings and Chomp Studio (Alpha)

- Integrated Settings includes startup workspace, theme, default quality, PDF import, brush size, canvas background, zoom, update checks and channel. The in-app feedback composer submits name, email, message and optional app/OS context to the existing Pajić inquiry endpoint; no file or log upload.
- EPS import uses separately installed Inkscape with EPS support; Ghostscript may be required. Import trusted EPS files only.
- Enable **Extract PDF pictures** to import embedded raster images as PNG with separately installed Poppler `pdfimages`. This does not render PDF pages, combine separate soft masks, extract vector drawings or recursively import documents from folders. Source files remain unchanged; temporary files are removed on clear or normal exit.
- **Chomp Studio (Alpha)** is a local canvas editor with image layers, rectangles, ellipses, brush, text, move, opacity, layer ordering, hide/delete, undo/redo and multiple export formats. Documents support editable project files and are limited to 4096 pixels per edge. Existing output files are never overwritten.

Studio export presets now include PNG, JPEG, WebP, multi-resolution ICO, and editable SVG for shape/text/brush-only documents. Image layers can include imported ICO artwork. SVG is not a raster-to-vector converter; use Vectorize for that.

ICO is also available as an input and output in the regular image queue; unchanged ICO-to-ICO exports retain their original frames, while new icon exports use PNG-backed multi-size ICO. Icons are excluded from in-place replacement to protect existing resources.
Studio offers canvas crop/resize, contextual photo and shape properties, non-destructive adjustments, solid background removal, alignment, layer duplication and zoom. Supported SVG shapes import as editable layers; complex SVGs can be rasterized with explicit approval.

Studio now supports editable .chomp projects with embedded PNG image assets, unsaved-change protection, cubic pen and point editing, paint-to-hide/restore masks, and common layer blend modes. SVG import supports common solid-fill paths/shapes, relative and shorthand curves, and common transforms; unsupported SVG features (including gradients, text and complex styles) require explicit raster fallback. Painted masks and common blend modes are preserved in projects and raster export; vector-only SVG export also serializes these as masks and blend styles. Complex SVG imports still require raster fallback. Project files are saved as new files rather than overwriting existing ones.

## Chomp Beta Program

Settings → Updates → Beta program opts into preview offers. Stable is default. Beta builds use `vMAJOR.MINOR.PATCH-beta.N` tags and GitHub prereleases; stable releases remain latest. Installed Windows and Mac apps download and install previews in-app; portable versions use the official installer URL; opting out stops future beta offers without downgrading. A beta build can receive a newer stable version. Microsoft Store installations remain Store-managed. Beta assets are public, not invite-only. Publish a preview only from an explicit matching beta tag after CI passes. Beta releases use beta.yml and do not submit to the Store. Stable releases retain latest.yml and their existing updater.

Native EPS/PDF packaging is gated on approved checksum-locked redistributable helpers for every target. See `docs/DOCUMENT_TOOLS.md`. Development can use external tools; release builds will not publish without the native bundles.

Existing Chomp 2.5.0 installations do not contain the channel selector. The first beta can be installed manually by testers, or a separate stable updater-only bootstrap release can expose the channel selector before 2.6.0. Neither is published by this PR.

The corrected beta updater in 2.5.2 and 2.6.0-beta.2 uses the existing verified macOS ZIP replacement or a release-pinned Windows updater feed. Portable and Microsoft Store installations retain their existing rules. On 2.5.1 select Stable once to receive 2.5.2, then rejoin Beta.

Studio is a first-class workspace in the main shell; it preserves the document when switching tabs. The toolbar exposes tool-specific shortcuts and cursors, and brush/mask controls affect rendered strokes, projects and SVG export.

PDF picture extraction is a batch-level toggle under Options. PDF-only drops and picker selections auto-extract; mixed selections keep PDFs pending until the toggle is enabled. Clear all resets the toggle. EPS-only input defaults to SVG. The standalone document runtime is packaged locally, with actual conversion and packaged UI tests required before release. See `docs/DOCUMENT_RUNTIME.md` for implementation and source requirements.

Settings → About shows the installed version, publisher, local-processing privacy information, open-source credits, full packaged license texts and release/source links. The macOS About Chomp menu opens the same page.
