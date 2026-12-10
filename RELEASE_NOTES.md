# Chomp Convert 3.0 Alpha 3

- Restore standalone Alpha-channel update discovery, verified downloads, and installation. Only matching Chomp Convert releases and architecture-specific assets are accepted.
- macOS uses the converter-specific bundle replacement helper; Windows launches the verified Setup installer. Active processing must finish before installation.
- Correct the misleading installed-app message and remove the inapplicable legacy channel controls.
- Alpha 1/2 require a one-time manual upgrade; subsequent converter alphas can be installed from the app.

Apple Silicon is cross-built with static verification; native launch testing remains unavailable. Windows and Intel macOS retain packaged launch tests. Automatic legacy updater feeds remain disabled by design; the standalone updater uses exact GitHub asset digests.

## Next development changes
- Folder contents are preserved by default, with distinct passthrough and import-issue reporting.
- Document artwork extraction is opt-in; no automatic extraction for PDF-only selections.
- Complete folder copies retain every selected root, including roots with no optimizable media.
