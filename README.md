# WebXR Space Explorer

A WebXR app for Meta Quest. Explore stars, planets, galaxies, nebulae and clusters in 3D with real (or compressed) distances and info panels. Data comes from [spacecatalog.org](https://spacecatalog.org) and [astronomy-engine](https://github.com/cosinekitty/astronomy).

## Run

```bash
npm install
npm run dev
```

Open the URL in a browser. On desktop you can click and drag. For VR, open on a device that supports WebXR (Meta Quest browser) over HTTPS.

## Build

```bash
npm run build
```

The output goes to `dist/`. Upload `dist/` to any static host (HTTPS is required for WebXR).

## Controls

- Desktop: drag = rotate, scroll = zoom, click = select
- VR: left stick = move, right stick = turn, trigger = select

## Data

- Planets: positions from astronomy-engine (heliocentric), physical data curated.
- Stars, galaxies, nebulae, clusters, black holes: from spacecatalog.org API.
- Solar system: linear scale (1 AU ≈ 8 units). Deep-sky objects: logarithmic compression so they stay reachable.

## License

MIT
