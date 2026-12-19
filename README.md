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

https://route-ink.netlify.app/

Then choose or drag in your `.gpx` files.

## Development

The app is still a single file (`index.html`); tests load it in jsdom so they exercise exactly what ships.

```sh
npm install
npm test
```

## Hosting

Because it is one static file, it can be hosted anywhere:

- **Netlify** (what this deployment uses): `netlify deploy --prod --dir=.`
- Cloudflare Pages, Vercel or GitHub Pages: point them at the repo root, no build step needed.
- Or just share the `index.html` file itself; it runs offline by double-clicking.

## License

MIT
