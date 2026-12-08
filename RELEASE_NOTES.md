# Chomp 2.6.0 Beta 6

Focused document-import reliability patch for Beta 5.

- Retry transient busy/locked file errors when reading or copying PDFs, EPS and extracted images.
- Keep converter scratch files separate from queued images. A file that cannot yet be renamed or deleted no longer prevents successful extraction.
- Avoid holding the conversion folder as a child process working directory.
- Defer unsuccessful temporary cleanup instead of losing extracted pictures or masking the actual conversion error.
- Report persistent original-document locks separately from output and manifest locks.
- Add fault-injection regression tests for transient and persistent file locks.
- Includes all Studio features from Beta 5.

The exact release source and pinned document engine source materials are provided in the accompanying archive and checksum. Beta software; keep backups of projects.
