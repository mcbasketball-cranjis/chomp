# Chomp 2.5.0

## Image Cleanup

- New dedicated Image Cleanup workspace, with adjustable local photographic noise reduction and lossless PNG as the default output.
- Optional cleanup in Compress, Convert and raster Vectorize workflows, including bulk processing.
- Before/after previews and pre-encoding fidelity statistics. The cleanup engine uses a conservative 40 dB PSNR floor, preserves alpha values, and supports images up to 24 megapixels.
- No additional runtime dependencies, downloads or uploads. This is ordinary image restoration, not a SynthID detector or verified watermark remover.

## Local metadata inspection

- A compact preview banner appears when recognized metadata is found in JPEG, PNG or WebP files.
- Detects common EXIF, XMP, text, comments and Photoshop/IPTC containers, and flags possible provenance data without claiming signature verification.
- Information is accessible on hover and keyboard focus. No external verification links, services or automatic uploads.
- Raster exports generally omit original source metadata. Keep originals when metadata and provenance matter.

## Video and packaging

- Removed the remaining legacy HandBrake runtime, tests and CI installation. Video compression uses bundled FFmpeg exclusively.
- Replaced an unavailable Windows FFmpeg archive with a checksum-pinned LGPL shared build from a retained month-end release.
- Preserved mixed-media processing, video cancellation and safe output publication.

Windows and macOS binaries are published only after the production release checks pass. The Microsoft Store update follows its separate certification process. macOS installers remain ad-hoc signed; Apple Developer ID signing/notarization is not configured.
