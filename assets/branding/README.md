# Forma Urbis artwork

[Visual identity and usage](../../growth/brand.md) · [Preview](preview.png) · [Orca icon](orca/forma-urbis.png)

The website imports the checked-in SVG and PNG exports directly. A normal site build needs no extra packages. To regenerate the artwork from the repository root, use a current Node.js LTS release and run

```sh
npm --prefix assets/branding ci
npm --prefix assets/branding run build
```

Edit the original 96-unit drawing in `source/symbol.svg`. Keep its three fill values aligned with `visual-tokens.json` when changing the palette. The generator outlines Fraunces from the locked Fontsource package using fontkit and rasterizes exports with sharp. The [SIL Open Font License](source/Fraunces-LICENSE.txt) accompanies the typeface.

- `brand/` contains full logos, symbols and lettering in colour, reverse, black and white. Use SVG where possible.
- `masters/` contains the unmasked app icon in SVG and PNG. `orca/` contains the rounded project icon.
- `web/` contains the SVG favicon, multi-size ICO, PNG icons and opaque Apple touch icon.
- `social/` contains the cover in SVG and PNG.
- `inventory.json` records SHA-256 digests and applicable dimensions for generated files.

Inspect `preview.png`, check the favicon at 16 px and review both light and dark headers after regeneration. Keep the sources and generated assets together.
