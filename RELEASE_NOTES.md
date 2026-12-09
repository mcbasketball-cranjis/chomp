# Chomp 2.7 Beta 1

The first preview of the last major unified Chomp release before the planned 3.0 product separation. Studio is now a beta workspace.

## Studio
- Direct canvas transformation, perspective and mesh warping, and redesigned Liquify with contextual brush controls, asynchronous previews, frozen regions and stroke history.
- Live composition editing for adjustments, curves, selective color, effects, gradients, layer styles, text paths and vector tracing.
- Improved selection outlines and tool selection, transformable selected pixels, draggable document tabs and editable vector support.
- Native clipboard compatibility for current Electron, including image, SVG, selected pixel and editable-layer workflows.

## Settings and updates
- Redesigned macOS settings overlay, expanded workspace settings and persistent product-track preferences.
- Prepare for the future free converter migration while retaining the option to remain on the unified 2.7 series. Paid-editor entitlement and automatic migration are not yet enabled.

## Local agent interface
- Versioned local command protocol and two MCP tools for image optimization, vectorization, video conversion, editable project creation and editing, SVG and raster export.
- Batch execution through Chomp's local engines; compact results and no Chomp-side AI inference charges. One-time MCP configuration is required.

## Architecture
- Separate native services, scoped product capabilities, shared renderer and metadata tools, and isolated development preview builds for Chomp and Chomp Convert.
- The desktop app remains unified; independent production packaging and the future project format are not part of this beta.

This is a prerelease. Stable-channel users remain on 2.6.1. Use the beta channel or the published beta installers to try it; back up important editable projects before testing.
