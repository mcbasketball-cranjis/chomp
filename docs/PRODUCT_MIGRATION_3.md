# Chomp 2.7 → 3.0 migration contract

2.7 stays unified. The 2.7 updater stores the user's preferred product track separately from stable/beta channel selection. Legacy remains restricted to 2.7.x, including only channel-appropriate prereleases. Changing the preference is not authorization to install or remove software.

## Required 3.0 installer work (not yet implemented)

The 3.0 release must provide an updater-managed transactional migration for three routes: replace unified Chomp with Chomp; replace it with Chomp Convert; replace it with both. The default is ask, and the legacy route never receives a 3.0 install offer. Existing v1 installers remain a manual compatibility fallback only, not a completed automatic migration.

Use distinct installed identities, update feeds and data roots for editor and converter; preserve stable/beta choice for each. Before enabling automatic migration, ship a versioned, verified manifest binding platform, architecture, route, package digest, size, target identities and compatibility to a release. The updater must present an explicit route confirmation and disk requirements; download and verify all packages first; block migration when a Studio document is dirty or work is active; use OS-native installer authorization only when necessary. Never execute arbitrary command strings from release metadata.

A bundled migration helper must stage both targets and backups before asking the current app to exit. Transfer only applicable preferences and presets, keep originals and project files untouched, validate the new installations and commit replacement only after all requested targets are ready. If any step fails, restore the unified installation and leave a retryable failure receipt. No manual browser download, DMG mounting or installer wizard for supported installed builds. Store and portable builds require separate packaging decisions; do not pretend they support migration.

## Release gate

Test stable/beta and legacy pins, each route, interrupted download, tampered assets, missing packages, denied OS authorization, insufficient disk space, unsaved work, existing product conflicts, partial failure, restart/recovery and retry on macOS arm64/x64 and installed Windows x64. Do not advertise automatic migration until the real 3.0 installer packages and rollback paths pass these tests.
