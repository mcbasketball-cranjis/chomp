# Chomp 2.7 → 3.0 migration contract

The 2.7 updater offers stay on 2.7.x, upgrade to Chomp Convert, or ask later. Stable/beta selection remains independent. The paid Chomp editor is store-only by product direction; neither editor-only nor both-product migration is exposed or authorized by the unified updater. Any future entitlement integration requires an explicit product decision and verified store licensing. No editor package may be staged or opened through the free migration path.

## Required installer work (not yet implemented)

Chomp Convert must have a distinct product identity, data root and update feed. The supported installed-app migration must download and verify the converter package, preserve user projects and applicable presets, stage a backup, block on unsaved work, and replace the unified app only after verifying successful installation. Roll back on errors. No manual browser download or installer wizard for supported installed builds, aside from OS authorization. Store and portable builds need separate packaging decisions. Existing v1 installers are a manual compatibility fallback, not a completed migration.

Test legacy pins, channel selection, editor/both rejection, converter-only offers, tampered or missing packages, insufficient space, existing installation conflicts, interrupted installs and rollback on actual macOS and Windows packages before enabling automatic replacement.
