# Chomp Convert 3.0 alpha.1
Baseline: 2.7.0-beta.3 (43078be1da280c09d624c3f5fd4a548adfd14d58). This is an internal development branch, not a stable release.
Files first: contextual inventory and suggestions, saved workflows, recents after successful processing, and full existing detailed controls. All operations still use the existing conversion and folder engines. Native macOS glass infrastructure is inherited; not visually verified. Separate package ID and userData; 2.x update discovery is disabled. Never run a public release workflow on this branch.
Outstanding: per-category conditional recipes, batch metadata, full plan/preview and accessibility, installer and migration tests, native Mac and Windows visual QA, updater feed, and regression coverage. The shared source tree remains during alpha; production packaging must remove editor-only resources and capabilities.
2.7 upstream is chomp-2.7-beta: compare against the pinned release commit, review changes by product, and port only relevant fixes. Never merge a unified release workflow wholesale.

The alpha pipeline additionally attempts unpacked native packages on macOS and Windows. It deliberately publishes no desktop binaries or releases until licensing, source distribution, installer and visual validation are complete.

Guided questions let users independently opt into image/vector and video processing, adjust formats and dimensions, see excluded counts, save a preset, and continue to the existing granular review and output controls. The alpha uses the existing media rule model; per-format branching and multi-step pipelines remain separate future work.
