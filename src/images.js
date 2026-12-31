import * as THREE from 'three';

// Real sky images for stars, galaxies and nebulae, cut at the object's RA/Dec
// from the DSS2 all-sky survey through the CDS HiPS2FITS service.
const HIPS_ENDPOINT = 'https://alasky.cds.unistra.fr/hips-image-services/hips2fits';
const HIPS_SURVEY = 'CDS/P/DSS2/color';
const CACHE_NAME = 'space-hips-cutouts-v1';
const IMAGE_SIZE = 128;
const FOV_DEG = { galaxy: 0.6, nebula: 1.5 };
const FETCH_TIMEOUT_MS = 15000;

// Very bright stars (mag < 1) saturate the survey plate, so use a wider field
// for them; normal stars get a tight field around the star.
function fovFor(o) {
  if (o.category === 'star') return o.mag != null && o.mag < 1 ? 2.5 : 0.4;
  return FOV_DEG[o.category] || 0;
}

export function hipCutoutUrl(o) {
  if (o.ra_deg == null || o.dec_deg == null) return null;
  const fov = fovFor(o);
  if (!fov) return null;
  const q = new URLSearchParams({
    hips: HIPS_SURVEY,
    width: String(IMAGE_SIZE),
    height: String(IMAGE_SIZE),
    fov: String(fov),
    projection: 'TAN',
    ra: Number(o.ra_deg).toFixed(5),
    dec: Number(o.dec_deg).toFixed(5),
    format: 'jpg',
  });
  return `${HIPS_ENDPOINT}?${q.toString()}`;
}

// Radial fade mask: the square cutout turns into a soft round disc, so the
// sprite edges do not show against the sky.
let maskTex;
export function cutoutMask() {
  if (maskTex) return maskTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, '#ffffff');
  grd.addColorStop(0.62, '#ffffff');
  grd.addColorStop(1, '#000000');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  maskTex = new THREE.CanvasTexture(c);
  return maskTex;
}

let cachePromise;
function openCache() {
  if (cachePromise === undefined) {
    cachePromise = (typeof caches !== 'undefined' ? caches.open(CACHE_NAME) : Promise.reject())
      .catch(() => null);
  }
  return cachePromise;
}

const memBlobs = new Map(); // url -> Promise<Blob>

async function getBlob(url) {
  if (memBlobs.has(url)) return memBlobs.get(url);
  const p = (async () => {
    const cache = await openCache();
    if (cache) {
      const hit = await cache.match(url);
      if (hit) return await hit.blob();
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) throw new Error('HiPS ' + res.status);
      if (cache) {
        try { await cache.put(url, res.clone()); } catch (e) { /* cache full or blocked */ }
      }
      return await res.blob();
    } finally {
      clearTimeout(timer);
    }
  })();
  memBlobs.set(url, p);
  p.catch(() => memBlobs.delete(url));
  return p;
}

const texLoader = new THREE.TextureLoader();
function blobToTexture(blob) {
  return new Promise((resolve, reject) => {
    const objUrl = URL.createObjectURL(blob);
    texLoader.load(objUrl, (tex) => {
      URL.revokeObjectURL(objUrl);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      resolve(tex);
    }, undefined, (err) => {
      URL.revokeObjectURL(objUrl);
      reject(err);
    });
  });
}

// Loads images one by one in the background (a few at a time) so the scene
// stays smooth. Each image is cached in the browser, so the next visit is fast.
export function loadCutoutsInBackground(items, onTexture, { concurrency = 4, startDelayMs = 600 } = {}) {
  const queue = items.slice();
  let active = 0;
  let stopped = false;
  let ok = 0;
  let failed = 0;

  const pump = () => {
    if (stopped) return;
    while (active < concurrency && queue.length) {
      const item = queue.shift();
      active++;
      loadCutoutTexture(item.url)
        .then((tex) => {
          ok++;
          if (!stopped) onTexture(item, tex);
        })
        .catch((e) => {
          failed++;
          console.warn('HiPS image failed', item.url, e);
          // service unreachable or offline: do not hammer it
          if (ok === 0 && failed >= 5) { stopped = true; queue.length = 0; }
        })
        .finally(() => { active--; pump(); });
    }
  };
  const timer = setTimeout(pump, startDelayMs);
  return () => { stopped = true; clearTimeout(timer); queue.length = 0; };
}

async function loadCutoutTexture(url) {
  const blob = await getBlob(url);
  return blobToTexture(blob);
}
