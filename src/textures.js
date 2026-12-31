import * as THREE from 'three';

const cache = new Map();

export function texUrl(file) {
  return import.meta.env.BASE_URL + 'textures/' + file;
}
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function ctx(c) { return c.getContext('2d'); }

function noise(x, y) {
  // simple hash-based value noise
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const h = (a, b) => {
    let n = a * 374761393 + b * 668265263;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

function finalize(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function make(name, w, h, draw) {
  if (cache.has(name)) return cache.get(name);
  const c = canvas(w, h);
  draw(ctx(c), c);
  const t = finalize(c);
  cache.set(name, t);
  return t;
}

export function sunTexture() {
  try {
    const t = new THREE.TextureLoader().load(texUrl('2k_sun.jpg'));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  } catch (e) { /* fallback */ }
  return make('sun', 512, 256, (g, c) => {
    const w = c.width, h = c.height;
    const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grad.addColorStop(0, '#fff7c2');
    grad.addColorStop(0.3, '#ffcc33');
    grad.addColorStop(0.7, '#ff7700');
    grad.addColorStop(1, '#882200');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    // granulation
    for (let i = 0; i < 2000; i++) {
      const x = Math.random() * w, y = Math.random() * h;
      const r = 1 + Math.random() * 3;
      g.fillStyle = Math.random() > 0.5 ? 'rgba(255,200,80,0.35)' : 'rgba(180,60,0,0.25)';
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    // sunspots
    for (let i = 0; i < 8; i++) {
      const x = Math.random() * w, y = Math.random() * h;
      const r = 6 + Math.random() * 14;
      g.fillStyle = 'rgba(60,20,0,0.7)';
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  });
}

function planetBase(name, base, bands, spots) {
  return make('planet:' + name, 512, 256, (g, c) => {
    const w = c.width, h = c.height;
    // base
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    // noise tint
    const img = g.getImageData(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = noise(x / 40, y / 40);
        const i = (y * w + x) * 4;
        const f = 0.85 + n * 0.3;
        img.data[i] = Math.min(255, img.data[i] * f);
        img.data[i + 1] = Math.min(255, img.data[i + 1] * f);
        img.data[i + 2] = Math.min(255, img.data[i + 2] * f);
      }
    }
    g.putImageData(img, 0, 0);
    // bands
    if (bands) {
      for (let b = 0; b < bands.length; b++) {
        const y0 = (b / bands.length) * h;
        const y1 = ((b + 1) / bands.length) * h;
        g.fillStyle = bands[b];
        g.fillRect(0, y0, w, y1 - y0);
        // blend soft
      }
      // re-apply noise lightly
    }
    // spots
    if (spots) {
      for (const sp of spots) {
        const grad = g.createRadialGradient(sp.x * w, sp.y * h, 0, sp.x * w, sp.y * h, sp.r * w);
        grad.addColorStop(0, sp.color);
        grad.addColorStop(1, 'transparent');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(sp.x * w, sp.y * h, sp.r * w, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
}

const PLANET_PATHS = {
  Mercury: texUrl('2k_mercury.jpg'),
  Venus: texUrl('2k_venus_surface.jpg'),
  Earth: texUrl('2k_earth_daymap.jpg'),
  Mars: texUrl('2k_mars.jpg'),
  Jupiter: texUrl('2k_jupiter.jpg'),
  Saturn: texUrl('2k_saturn.jpg'),
  Uranus: texUrl('2k_uranus.jpg'),
  Neptune: texUrl('2k_neptune.jpg'),
};

export function planetTexture(name) {
  if (PLANET_PATHS[name]) {
    const t = new THREE.TextureLoader().load(PLANET_PATHS[name]);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  switch (name) {
    case 'Mercury':
      return make('planet:Mercury', 512, 256, (g, c) => {
        const w = c.width, h = c.height;
        g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, w, h);
        // craters
        for (let i = 0; i < 600; i++) {
          const x = Math.random() * w, y = Math.random() * h;
          const r = 2 + Math.random() * 8;
          g.fillStyle = Math.random() > 0.5 ? 'rgba(40,40,40,0.6)' : 'rgba(140,140,140,0.5)';
          g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        }
      });
    case 'Venus':
      return planetBase('Venus', '#e8c97a', null, null) || make('planet:Venus', 512, 256, (g, c) => {
        const w = c.width, h = c.height;
        const grad = g.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#f5e1a4'); grad.addColorStop(1, '#d4a84b');
        g.fillStyle = grad; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 80; i++) {
          const x = Math.random() * w, y = Math.random() * h;
          g.fillStyle = 'rgba(255,240,200,0.15)';
          g.beginPath(); g.ellipse(x, y, 40 + Math.random() * 60, 8 + Math.random() * 16, Math.random() * Math.PI, 0, Math.PI * 2); g.fill();
        }
      });
    case 'Earth':
      return make('planet:Earth', 512, 256, (g, c) => {
        const w = c.width, h = c.height;
        g.fillStyle = '#1a4a8a'; g.fillRect(0, 0, w, h); // ocean
        // continents
        for (let i = 0; i < 40; i++) {
          const x = Math.random() * w, y = Math.random() * h;
          const r = 20 + Math.random() * 60;
          g.fillStyle = Math.random() > 0.5 ? '#2d6b3f' : '#8b6b3f';
          g.beginPath();
          for (let a = 0; a < Math.PI * 2; a += 0.4) {
            const rr = r * (0.6 + Math.random() * 0.8);
            const px = x + Math.cos(a) * rr;
            const py = y + Math.sin(a) * rr * 0.7;
            if (a === 0) g.moveTo(px, py); else g.lineTo(px, py);
          }
          g.closePath(); g.fill();
        }
        // clouds
        for (let i = 0; i < 60; i++) {
          const x = Math.random() * w, y = Math.random() * h;
          g.fillStyle = 'rgba(255,255,255,0.35)';
          g.beginPath(); g.ellipse(x, y, 30 + Math.random() * 50, 6 + Math.random() * 12, Math.random() * Math.PI, 0, Math.PI * 2); g.fill();
        }
        // ice caps
        g.fillStyle = 'rgba(255,255,255,0.7)';
        g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14);
      });
    case 'Mars':
      return make('planet:Mars', 512, 256, (g, c) => {
        const w = c.width, h = c.height;
        g.fillStyle = '#c1440e'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 300; i++) {
          const x = Math.random() * w, y = Math.random() * h;
          const r = 3 + Math.random() * 20;
          g.fillStyle = Math.random() > 0.5 ? 'rgba(80,20,0,0.4)' : 'rgba(220,120,60,0.3)';
          g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        }
        // polar caps
        g.fillStyle = 'rgba(255,255,255,0.8)';
        g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10);
      });
    case 'Jupiter':
      return make('planet:Jupiter', 512, 256, (g, c) => {
        const w = c.width, h = c.height;
        const bands = ['#e8d0a0', '#c9a56b', '#f0e0b0', '#b88a55', '#e0c890', '#a87840', '#d8b878', '#c09060'];
        let y = 0;
        const bh = h / bands.length;
        bands.forEach((col, i) => {
          g.fillStyle = col; g.fillRect(0, y, w, bh); y += bh;
        });
        // turbulence
        for (let i = 0; i < 60; i++) {
          const x = Math.random() * w, yy = Math.random() * h;
          g.fillStyle = 'rgba(255,255,255,0.08)';
          g.beginPath(); g.ellipse(x, yy, 20 + Math.random() * 40, 4 + Math.random() * 8, 0, 0, Math.PI * 2); g.fill();
        }
        // great red spot
        const grad = g.createRadialGradient(w * 0.7, h * 0.6, 0, w * 0.7, h * 0.6, 40);
        grad.addColorStop(0, '#cc3322'); grad.addColorStop(0.7, '#aa2211'); grad.addColorStop(1, 'transparent');
        g.fillStyle = grad;
        g.beginPath(); g.ellipse(w * 0.7, h * 0.6, 45, 28, 0, 0, Math.PI * 2); g.fill();
      });
    case 'Saturn':
      return make('planet:Saturn', 512, 256, (g, c) => {
        const w = c.width, h = c.height;
        const bands = ['#f0e2b0', '#d8c890', '#e8d8a0', '#c8b078', '#e0cc98'];
        let y = 0; const bh = h / bands.length;
        bands.forEach(col => { g.fillStyle = col; g.fillRect(0, y, w, bh); y += bh; });
      });
    case 'Uranus':
      return make('planet:Uranus', 512, 256, (g, c) => {
        const w = c.width, h = c.height;
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#7fd4e8'); grad.addColorStop(1, '#4fb0cc');
        g.fillStyle = grad; g.fillRect(0, 0, w, h);
      });
    case 'Neptune':
      return make('planet:Neptune', 512, 256, (g, c) => {
        const w = c.width, h = c.height;
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#3366ff'); grad.addColorStop(1, '#1a3399');
        g.fillStyle = grad; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 20; i++) {
          const x = Math.random() * w, y = Math.random() * h;
          g.fillStyle = 'rgba(255,255,255,0.12)';
          g.beginPath(); g.ellipse(x, y, 15 + Math.random() * 30, 3 + Math.random() * 6, 0, 0, Math.PI * 2); g.fill();
        }
      });
    case 'Pluto':
      return make('planet:Pluto', 512, 256, (g, c) => {
        const w = c.width, h = c.height;
        g.fillStyle = '#b8a888'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 200; i++) {
          const x = Math.random() * w, y = Math.random() * h;
          const r = 2 + Math.random() * 6;
          g.fillStyle = 'rgba(90,80,60,0.5)';
          g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        }
      });
    default:
      return make('planet:default', 256, 128, (g, c) => {
        g.fillStyle = '#8888ff'; g.fillRect(0, 0, c.width, c.height);
      });
  }
}

export function moonTexture() {
  try {
    const t = new THREE.TextureLoader().load(texUrl('2k_moon.jpg'));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  } catch (e) { /* fallback */ }
  return make('moon', 512, 256, (g, c) => {
    const w = c.width, h = c.height;
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) {
      const x = Math.random() * w, y = Math.random() * h;
      const r = 1 + Math.random() * 7;
      g.fillStyle = Math.random() > 0.5 ? 'rgba(40,40,40,0.7)' : 'rgba(170,170,170,0.5)';
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    // maria
    for (let i = 0; i < 8; i++) {
      const x = Math.random() * w, y = Math.random() * h;
      const r = 20 + Math.random() * 40;
      g.fillStyle = 'rgba(60,60,60,0.35)';
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  });
}

export function starSpriteTexture() {
  return make('starSprite', 128, 128, (g, c) => {
    const w = c.width, h = c.height;
    const cx = w / 2, cy = h / 2;
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, w / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.2, 'rgba(200,220,255,0.9)');
    grad.addColorStop(0.5, 'rgba(120,160,255,0.4)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });
}

export function galaxyTexture() {
  return make('galaxy', 256, 256, (g, c) => {
    const w = c.width, h = c.height;
    const cx = w / 2, cy = h / 2;
    g.fillStyle = '#000010'; g.fillRect(0, 0, w, h);
    // spiral arms
    for (let arm = 0; arm < 3; arm++) {
      const offset = (arm / 3) * Math.PI * 2;
      for (let i = 0; i < 1200; i++) {
        const t = Math.random() * 4;
        const r = t * 22 + Math.random() * 8;
        const a = t * 1.2 + offset + (Math.random() - 0.5) * 0.6;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r * 0.6;
        const bright = Math.max(0, 1 - r / 110);
        g.fillStyle = `rgba(200,180,255,${0.3 + bright * 0.7})`;
        g.fillRect(x, y, 1.5, 1.5);
      }
    }
    // core
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, 30);
    grad.addColorStop(0, 'rgba(255,240,200,0.9)');
    grad.addColorStop(1, 'transparent');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    // stars
    for (let i = 0; i < 200; i++) {
      const x = Math.random() * w, y = Math.random() * h;
      g.fillStyle = 'rgba(255,255,255,0.8)';
      g.fillRect(x, y, 1, 1);
    }
  });
}

export function nebulaTexture() {
  return make('nebula', 256, 256, (g, c) => {
    const w = c.width, h = c.height;
    g.fillStyle = 'rgba(0,0,0,0)'; g.fillRect(0, 0, w, h);
    const colors = ['#ff44aa', '#44aaff', '#aa44ff', '#ffaa44', '#44ffaa'];
    for (let i = 0; i < 8; i++) {
      const x = Math.random() * w, y = Math.random() * h;
      const r = 40 + Math.random() * 70;
      const col = colors[i % colors.length];
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, col + 'cc');
      grad.addColorStop(1, col + '00');
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  });
}

export function accretionDiskTexture() {
  return make('disk', 256, 64, (g, c) => {
    const w = c.width, h = c.height;
    for (let x = 0; x < w; x++) {
      const t = x / w;
      const intensity = Math.sin(t * Math.PI);
      const r = Math.round(255 * intensity);
      const gg = Math.round(180 * intensity);
      const b = Math.round(60 * intensity);
      g.fillStyle = `rgba(${r},${gg},${b},${intensity})`;
      g.fillRect(x, 0, 1, h);
    }
    // add noise
    for (let i = 0; i < 400; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      g.fillStyle = 'rgba(255,220,150,0.4)';
      g.fillRect(x, y, 2, 1);
    }
  });
}

export function ringTexture() {
  return make('saturnRing', 256, 64, (g, c) => {
    const w = c.width, h = c.height;
    for (let x = 0; x < w; x++) {
      const t = x / w;
      const v = 0.4 + 0.6 * Math.abs(Math.sin(t * 18));
      g.fillStyle = `rgba(220,200,160,${v * 0.8})`;
      g.fillRect(x, 0, 1, h);
    }
    // gaps
    for (let i = 0; i < 6; i++) {
      const x = (i / 6) * w + 10;
      g.fillStyle = 'rgba(0,0,0,0.6)';
      g.fillRect(x, 0, 6, h);
    }
  });
}
