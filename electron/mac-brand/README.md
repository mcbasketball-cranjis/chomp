# macOS branding resources

Place supplied Mac artwork here. Files are packaged by the existing electron/**/* inclusion rule.

- brand-light.png: optional light appearance logo
- brand-dark.png: optional dark appearance logo
- brand.png: shared logo (fallback)
- app-icon.png: optional explicitly supplied app-icon rendering

Use transparent PNGs at 2x or higher. If no usable asset is supplied, the app displays its name without an icon. The existing Icon Composer bundle at build/chomp.icon remains the Dock/Finder icon. No generic system placeholder or Windows icon is used. Branding is not draggable.
