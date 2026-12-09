# macOS branding resources

The canonical in-app Mac logo is `assets/chompicon.png`. Mac packaging copies it byte-for-byte into `Contents/Resources/mac-brand/chompicon.png`; unpackaged development reads the asset directly. The titlebar, sidebar, About page and favicon use the same image. No generic placeholder is used, and branding cannot be dragged.

The Dock/Finder icon is compiled from `assets/chomp.icon.zip`. `assets/chompiconmono.png` and `assets/chomp.icon.maclegacy.zip` are retained for future use but are not selected or packaged as app branding. Windows continues generating its PNG and ICO from the unchanged `assets/icon-source.png`.
