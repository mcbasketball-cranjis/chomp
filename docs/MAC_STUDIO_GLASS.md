# Native Studio Liquid Glass

Chomp 2.7 Beta 3 overlays the artwork viewport with independent floating control groups on macOS. The Layers panel, Inspector, tool rail, file controls and editing command group can be moved using their drag grips. Placement snaps near workspace edges and centers; Option bypasses snapping. Double-click a grip or press Home while it is focused to reset it. Arrow keys move a focused grip. Workspace reset clears saved panel positions. Placement is local to the application, not the artwork document.

On macOS 26 and later the AppKit bridge creates NSGlassEffectView instances underneath interactive Chromium controls. The native artwork mirror is bounded to 1024 pixels per edge and refreshed at most about eight times a second during edits. The renderer uses its own translucent material while dragging, for intersecting panel cutouts or when a moved group crosses native material boundaries. Dialogs, canvas-only and live-edit modes, reduced transparency, unsupported systems and failed native calls suspend native glass. Windows layout is unchanged.

## Visual validation
Check real macOS hardware in light and dark appearance, Clear/Tinted and Reduce Transparency settings. Drag each group, bypass snapping, overlap panels, reset, reopen, resize and toggle panel visibility. Verify artwork remains accessible at high zoom, panel controls remain clickable, and no stale glass holes appear. HTML controls are not AppKit controls and do not automatically receive native content-view vibrancy.
