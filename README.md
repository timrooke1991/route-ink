# Route Ink

Turn GPX routes into transparent artwork. Drop one or more GPX files, pick a line colour and thickness, and export each route as a PNG or SVG image (or all of them as a ZIP).

## Features

- Single, self-contained HTML file: no build step, no dependencies, no server.
- Works fully offline. Your GPX files never leave your device.
- Batch export of multiple routes as a ZIP.
- PNG (transparent) or scalable SVG output.
- Light/dark preview against a transparency grid.

## Usage

Open `index.html` in any modern browser, or use the hosted version at:

https://timrooke1991.github.io/route-ink/

Then choose or drag in your `.gpx` files.

## Hosting

Because it is one static file, it can be hosted anywhere:

- **GitHub Pages** (what this repo uses): Settings → Pages → deploy from `main` / root.
- Netlify, Cloudflare Pages or Vercel: drag the folder in, no config needed.
- Or just share the `index.html` file itself; it runs offline by double-clicking.

## License

MIT
