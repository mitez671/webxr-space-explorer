import * as Astronomy from 'astronomy-engine';

const SPACE = 'https://spacecatalog.org/api/v1';
const AU_M = 1.495978707e11;
const LY_M = 9.4607304725808e15;
const FETCH_TIMEOUT_MS = 12000;

export function raDecDistToVec(ra, dec, distM) {
  const rar = (ra * Math.PI) / 180;
  const decr = (dec * Math.PI) / 180;
  const cosd = Math.cos(decr);
  return { x: distM * cosd * Math.cos(rar), y: distM * Math.sin(decr), z: distM * cosd * Math.sin(rar) };
}

async function fetchOnce(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error(url + ' ' + r.status);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url) {
  try {
    return await fetchOnce(url);
  } catch (e) {
    // one quick retry for transient network errors (not for aborts)
    if (e && e.name === 'AbortError') throw e;
    return await fetchOnce(url);
  }
}

export async function fetchCategory(category, limit = 60, featuredOnly = false) {
  const params = new URLSearchParams({ category, limit: String(limit), sort: 'mag', order: 'asc' });
  if (featuredOnly) params.set('featured', 'true');
  const d = await fetchJson(`${SPACE}/objects?${params}`);
  return d.objects || [];
}

export const PLANET_INFO = {
  Mercury: { radius_km: 2439.7, color: 0xaaaaaa, desc: 'نزدیک‌ترین سیاره به خورشید.' },
  Venus: { radius_km: 6051.8, color: 0xffcc66, desc: 'سیاره داغ با جو غلیظ.' },
  Earth: { radius_km: 6371, color: 0x2266ff, desc: 'سیاره ما.' },
  Mars: { radius_km: 3389.5, color: 0xcc4422, desc: 'سیاره سرخ.' },
  Jupiter: { radius_km: 69911, color: 0xddaa77, desc: 'بزرگ‌ترین سیاره.' },
  Saturn: { radius_km: 58232, color: 0xeecc88, desc: 'سیاره با حلقه‌های بزرگ.' },
  Uranus: { radius_km: 25362, color: 0x66ccdd, desc: 'غول یخی.' },
  Neptune: { radius_km: 24622, color: 0x3344ff, desc: 'دورترین سیاره بزرگ.' },
  Pluto: { radius_km: 1188.3, color: 0xccbb99, desc: 'سیاره کوتوله.' },
  Moon: { radius_km: 1737.4, color: 0xcccccc, desc: 'ماه زمین.' },
};

export function getPlanetPosition(name, date) {
  // returns heliocentric vector in AU for planet, or geocentric for Moon
  const bodyMap = { Mercury: 'Mercury', Venus: 'Venus', Mars: 'Mars', Jupiter: 'Jupiter', Saturn: 'Saturn', Uranus: 'Uranus', Neptune: 'Neptune', Pluto: 'Pluto' };
  if (name === 'Sun') return { x: 0, y: 0, z: 0 };
  if (name === 'Earth') {
    const v = Astronomy.HelioVector('Earth', date);
    return { x: v.x, y: v.y, z: v.z };
  }
  if (name === 'Moon') {
    const gv = Astronomy.GeoVector('Moon', date, true);
    const ev = Astronomy.HelioVector('Earth', date);
    return { x: ev.x + gv.x, y: ev.y + gv.y, z: ev.z + gv.z };
  }
  const b = bodyMap[name];
  if (!b) return null;
  const v = Astronomy.HelioVector(b, date);
  return { x: v.x, y: v.y, z: v.z };
}

function deepPos(ra_deg, dec_deg, distance_ly) {
  const distM = distance_ly * LY_M;
  const v = raDecDistToVec(ra_deg, dec_deg, 1);
  const logd = Math.log10(Math.max(distM, 1));
  const rScene = Math.min(logd * 3.2, 60);
  return {
    distance_m: distM,
    realPosMeters: { x: v.x * distM, y: v.y * distM, z: v.z * distM },
    scenePos: { x: v.x * rScene, y: v.y * rScene, z: v.z * rScene },
  };
}

function solarObjects() {
  const objects = [];
  const planetNames = ['Sun', 'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto', 'Moon'];
  const now = new Date();
  const SCALE_AU = 8;
  for (const name of planetNames) {
    const info = PLANET_INFO[name] || { radius_km: 1000, color: 0xffffff, desc: '' };
    const posAU = getPlanetPosition(name, now);
    const posM = posAU ? { x: posAU.x * AU_M, y: posAU.y * AU_M, z: posAU.z * AU_M } : { x: 0, y: 0, z: 0 };
    const posScene = { x: posAU ? posAU.x * SCALE_AU : 0, y: posAU ? posAU.y * SCALE_AU : 0, z: posAU ? posAU.z * SCALE_AU : 0 };
    objects.push({
      id: 'planet-' + name,
      name,
      category: name === 'Sun' ? 'star' : 'planet',
      type: name === 'Sun' ? 'G2V yellow main-sequence star' : 'Planet',
      description: info.desc,
      radius_km: info.radius_km,
      mass_kg: null,
      mag: name === 'Sun' ? -26.7 : null,
      ra_deg: null, dec_deg: null,
      distance_m: Math.sqrt(posM.x * posM.x + posM.y * posM.y + posM.z * posM.z),
      color: info.color,
      realPosMeters: posM,
      scenePos: posScene,
      scaleGroup: 'solar',
      url: 'https://spacecatalog.org/object/' + name.toLowerCase(),
    });
  }
  return objects;
}

export async function loadAll(onProgress) {
  const objects = [];
  const failed = [];
  const report = (msg, pct) => onProgress && onProgress(msg, pct);

  // Solar system is computed locally, so it always works, even offline.
  report('سیارات...', 10);
  const solar = solarObjects();
  for (const o of solar) objects.push(o);

  // All online categories are fetched in parallel, each with a timeout.
  const tasks = [
    {
      label: 'ماه‌ها...',
      pct: 20,
      run: async () => {
        const moons = await fetchCategory('moon', 80, true);
        return moons.map((m) => {
          const parentName = m.orbits;
          const parent = solar.find(o => o.name === parentName);
          const r = m.semi_major_axis_km ? m.semi_major_axis_km / 1e6 : 0.5;
          const angle = Math.random() * Math.PI * 2;
          const scenePos = parent
            ? { x: parent.scenePos.x + Math.cos(angle) * (r / 100), y: parent.scenePos.y, z: parent.scenePos.z + Math.sin(angle) * (r / 100) }
            : { x: 0, y: 0, z: 0 };
          return {
            id: 'moon-' + m.slug,
            name: m.name,
            category: 'moon',
            type: m.object_type,
            description: m.description || '',
            radius_km: m.radius_km,
            mass_kg: m.mass_kg,
            mag: m.mag,
            ra_deg: m.ra_deg, dec_deg: m.dec_deg,
            distance_m: m.distance_ly ? m.distance_ly * LY_M : null,
            color: 0xbbbbbb,
            realPosMeters: null,
            scenePos,
            scaleGroup: 'solar',
            url: m.url,
            parent: parentName,
            semi_major_axis_km: m.semi_major_axis_km,
          };
        });
      },
    },
    {
      label: 'ستاره‌ها...',
      pct: 35,
      run: async () => {
        const stars = await fetchCategory('star', 200, false);
        return stars.filter(s => s.ra_deg != null && s.dec_deg != null && s.distance_ly).map((s) => ({
          id: 'star-' + s.slug,
          name: s.name,
          category: 'star',
          type: s.object_type,
          description: s.description || '',
          radius_km: s.radius_km,
          mass_kg: s.mass_kg,
          mag: s.mag,
          ra_deg: s.ra_deg, dec_deg: s.dec_deg,
          color: 0xffffff,
          ...deepPos(s.ra_deg, s.dec_deg, s.distance_ly),
          scaleGroup: 'deep',
          url: s.url,
          spectral: s.properties && s.properties.spectral_type,
          temp_k: s.properties && s.properties.surface_temperature_k,
        }));
      },
    },
    {
      label: 'کهکشان‌ها...',
      pct: 55,
      run: async () => {
        const gals = await fetchCategory('galaxy', 60, false);
        return gals.filter(g => g.ra_deg != null && g.dec_deg != null && g.distance_ly).map((g) => ({
          id: 'galaxy-' + g.slug,
          name: g.name,
          category: 'galaxy',
          type: g.object_type,
          description: g.description || '',
          radius_km: null,
          mass_kg: g.mass_kg,
          mag: g.mag,
          ra_deg: g.ra_deg, dec_deg: g.dec_deg,
          color: 0x9988ff,
          ...deepPos(g.ra_deg, g.dec_deg, g.distance_ly),
          scaleGroup: 'deep',
          url: g.url,
        }));
      },
    },
    {
      label: 'سحابی‌ها...',
      pct: 70,
      run: async () => {
        const nebs = await fetchCategory('nebula', 60, false);
        return nebs.filter(n => n.ra_deg != null && n.dec_deg != null && n.distance_ly).map((n) => ({
          id: 'nebula-' + n.slug,
          name: n.name,
          category: 'nebula',
          type: n.object_type,
          description: n.description || '',
          radius_km: null,
          mass_kg: null,
          mag: n.mag,
          ra_deg: n.ra_deg, dec_deg: n.dec_deg,
          color: 0xff88cc,
          ...deepPos(n.ra_deg, n.dec_deg, n.distance_ly),
          scaleGroup: 'deep',
          url: n.url,
        }));
      },
    },
    {
      label: 'خوشه‌ها...',
      pct: 82,
      run: async () => {
        const cls = await fetchCategory('cluster', 60, false);
        return cls.filter(c => c.ra_deg != null && c.dec_deg != null && c.distance_ly).map((c) => ({
          id: 'cluster-' + c.slug,
          name: c.name,
          category: 'cluster',
          type: c.object_type,
          description: c.description || '',
          radius_km: null,
          mass_kg: null,
          mag: c.mag,
          ra_deg: c.ra_deg, dec_deg: c.dec_deg,
          color: 0xffff88,
          ...deepPos(c.ra_deg, c.dec_deg, c.distance_ly),
          scaleGroup: 'deep',
          url: c.url,
        }));
      },
    },
    {
      label: 'سیاه‌چاله‌ها...',
      pct: 92,
      run: async () => {
        const bhs = await fetchCategory('black_hole', 20, false);
        return bhs.filter(b => b.ra_deg != null && b.dec_deg != null && b.distance_ly).map((b) => ({
          id: 'bh-' + b.slug,
          name: b.name,
          category: 'black_hole',
          type: b.object_type,
          description: b.description || '',
          radius_km: b.radius_km,
          mass_kg: b.mass_kg,
          mag: b.mag,
          ra_deg: b.ra_deg, dec_deg: b.dec_deg,
          color: 0x000000,
          ...deepPos(b.ra_deg, b.dec_deg, b.distance_ly),
          scaleGroup: 'deep',
          url: b.url,
        }));
      },
    },
  ];

  report('دریافت داده از اینترنت...', 15);
  await Promise.all(tasks.map(async (t) => {
    try {
      const list = await t.run();
      for (const o of list) objects.push(o);
      report(t.label, t.pct);
    } catch (e) {
      console.warn(t.label, 'fetch failed', e);
      failed.push(t.label.replace('...', ''));
    }
  }));

  report('آماده', 100);
  return { objects, failed };
}
