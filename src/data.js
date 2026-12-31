import * as Astronomy from 'astronomy-engine';

const SPACE = 'https://spacecatalog.org/api/v1';
const AU_M = 1.495978707e11;
const LY_M = 9.4607304725808e15;

export function raDecDistToVec(ra, dec, distM) {
  const rar = (ra * Math.PI) / 180;
  const decr = (dec * Math.PI) / 180;
  const cosd = Math.cos(decr);
  return { x: distM * cosd * Math.cos(rar), y: distM * Math.sin(decr), z: distM * cosd * Math.sin(rar) };
}

async function fetchJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.json();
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

export async function loadAll(onProgress) {
  const objects = [];
  const push = (o) => objects.push(o);
  const report = (msg, pct) => onProgress && onProgress(msg, pct);

  report('سیارات...', 5);
  const planetNames = ['Sun', 'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto', 'Moon'];
  const now = new Date();
  for (const name of planetNames) {
    const info = PLANET_INFO[name] || { radius_km: 1000, color: 0xffffff, desc: '' };
    const posAU = getPlanetPosition(name, now);
    const posM = posAU ? { x: posAU.x * AU_M, y: posAU.y * AU_M, z: posAU.z * AU_M } : { x: 0, y: 0, z: 0 };
    const SCALE_AU = 8;
    const posScene = { x: posAU ? posAU.x * SCALE_AU : 0, y: posAU ? posAU.y * SCALE_AU : 0, z: posAU ? posAU.z * SCALE_AU : 0 };
    push({
      id: 'planet-' + name,
      name,
      category: name === 'Sun' ? 'star' : 'planet',
      type: name === 'Sun' ? 'G2V yellow main-sequence star' : 'Planet',
      description: info.desc,
      radius_km: info.radius_km,
      mass_kg: null,
      mag: name === 'Sun' ? -26.7 : null,
      ra_deg: null, dec_deg: null,
      distance_m: Math.sqrt(posM.x*posM.x+posM.y*posM.y+posM.z*posM.z),
      color: info.color,
      realPosMeters: posM,
      scenePos: posScene,
      scaleGroup: 'solar',
      url: 'https://spacecatalog.org/object/' + name.toLowerCase(),
    });
  }

  report('ماه‌ها...', 15);
  try {
    const moons = await fetchCategory('moon', 80, true);
    for (const m of moons) {
      const parentName = m.orbits;
      const parent = objects.find(o => o.name === parentName && o.scaleGroup === 'solar');
      const r = m.semi_major_axis_km ? m.semi_major_axis_km / 1e6 : 0.5;
      const angle = Math.random() * Math.PI * 2;
      const scenePos = parent ? { x: parent.scenePos.x + Math.cos(angle)* (r/100), y: parent.scenePos.y, z: parent.scenePos.z + Math.sin(angle)*(r/100) } : { x:0,y:0,z:0 };
      push({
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
      });
    }
  } catch (e) { console.warn('moons fetch failed', e); }

  report('ستاره‌ها...', 30);
  try {
    const stars = await fetchCategory('star', 200, false);
    for (const s of stars) {
      if (s.ra_deg == null || s.dec_deg == null || !s.distance_ly) continue;
      const distM = s.distance_ly * LY_M;
      const v = raDecDistToVec(s.ra_deg, s.dec_deg, 1);
      const logd = Math.log10(Math.max(distM, 1));
      const rScene = Math.min(logd * 3.2, 60);
      const scenePos = { x: v.x * rScene, y: v.y * rScene, z: v.z * rScene };
      push({
        id: 'star-' + s.slug,
        name: s.name,
        category: 'star',
        type: s.object_type,
        description: s.description || '',
        radius_km: s.radius_km,
        mass_kg: s.mass_kg,
        mag: s.mag,
        ra_deg: s.ra_deg, dec_deg: s.dec_deg,
        distance_m: distM,
        color: 0xffffff,
        realPosMeters: { x: v.x*distM, y: v.y*distM, z: v.z*distM },
        scenePos,
        scaleGroup: 'deep',
        url: s.url,
        spectral: s.properties && s.properties.spectral_type,
        temp_k: s.properties && s.properties.surface_temperature_k,
      });
    }
  } catch (e) { console.warn('stars fetch failed', e); }

  report('کهکشان‌ها...', 50);
  try {
    const gals = await fetchCategory('galaxy', 60, false);
    for (const g of gals) {
      if (g.ra_deg == null || g.dec_deg == null || !g.distance_ly) continue;
      const distM = g.distance_ly * LY_M;
      const v = raDecDistToVec(g.ra_deg, g.dec_deg, 1);
      const logd = Math.log10(Math.max(distM, 1));
      const rScene = Math.min(logd * 3.2, 60);
      push({
        id: 'galaxy-' + g.slug,
        name: g.name,
        category: 'galaxy',
        type: g.object_type,
        description: g.description || '',
        radius_km: null,
        mass_kg: g.mass_kg,
        mag: g.mag,
        ra_deg: g.ra_deg, dec_deg: g.dec_deg,
        distance_m: distM,
        color: 0x9988ff,
        realPosMeters: { x: v.x*distM, y: v.y*distM, z: v.z*distM },
        scenePos: { x: v.x * rScene, y: v.y * rScene, z: v.z * rScene },
        scaleGroup: 'deep',
        url: g.url,
      });
    }
  } catch (e) { console.warn('galaxies fetch failed', e); }

  report('سحابی‌ها...', 65);
  try {
    const nebs = await fetchCategory('nebula', 60, false);
    for (const n of nebs) {
      if (n.ra_deg == null || n.dec_deg == null || !n.distance_ly) continue;
      const distM = n.distance_ly * LY_M;
      const v = raDecDistToVec(n.ra_deg, n.dec_deg, 1);
      const logd = Math.log10(Math.max(distM, 1));
      const rScene = Math.min(logd * 3.2, 60);
      push({
        id: 'nebula-' + n.slug,
        name: n.name,
        category: 'nebula',
        type: n.object_type,
        description: n.description || '',
        radius_km: null,
        mass_kg: null,
        mag: n.mag,
        ra_deg: n.ra_deg, dec_deg: n.dec_deg,
        distance_m: distM,
        color: 0xff88cc,
        realPosMeters: { x: v.x*distM, y: v.y*distM, z: v.z*distM },
        scenePos: { x: v.x * rScene, y: v.y * rScene, z: v.z * rScene },
        scaleGroup: 'deep',
        url: n.url,
      });
    }
  } catch (e) { console.warn('nebulae fetch failed', e); }

  report('خوشه‌ها...', 75);
  try {
    const cls = await fetchCategory('cluster', 60, false);
    for (const c of cls) {
      if (c.ra_deg == null || c.dec_deg == null || !c.distance_ly) continue;
      const distM = c.distance_ly * LY_M;
      const v = raDecDistToVec(c.ra_deg, c.dec_deg, 1);
      const logd = Math.log10(Math.max(distM, 1));
      const rScene = Math.min(logd * 3.2, 60);
      push({
        id: 'cluster-' + c.slug,
        name: c.name,
        category: 'cluster',
        type: c.object_type,
        description: c.description || '',
        radius_km: null,
        mass_kg: null,
        mag: c.mag,
        ra_deg: c.ra_deg, dec_deg: c.dec_deg,
        distance_m: distM,
        color: 0xffff88,
        realPosMeters: { x: v.x*distM, y: v.y*distM, z: v.z*distM },
        scenePos: { x: v.x * rScene, y: v.y * rScene, z: v.z * rScene },
        scaleGroup: 'deep',
        url: c.url,
      });
    }
  } catch (e) { console.warn('clusters fetch failed', e); }

  report('سیاه‌چاله‌ها...', 85);
  try {
    const bhs = await fetchCategory('black_hole', 20, false);
    for (const b of bhs) {
      if (b.ra_deg == null || b.dec_deg == null || !b.distance_ly) continue;
      const distM = b.distance_ly * LY_M;
      const v = raDecDistToVec(b.ra_deg, b.dec_deg, 1);
      const logd = Math.log10(Math.max(distM, 1));
      const rScene = Math.min(logd * 3.2, 60);
      push({
        id: 'bh-' + b.slug,
        name: b.name,
        category: 'black_hole',
        type: b.object_type,
        description: b.description || '',
        radius_km: b.radius_km,
        mass_kg: b.mass_kg,
        mag: b.mag,
        ra_deg: b.ra_deg, dec_deg: b.dec_deg,
        distance_m: distM,
        color: 0x000000,
        realPosMeters: { x: v.x*distM, y: v.y*distM, z: v.z*distM },
        scenePos: { x: v.x * rScene, y: v.y * rScene, z: v.z * rScene },
        scaleGroup: 'deep',
        url: b.url,
      });
    }
  } catch (e) { console.warn('bh fetch failed', e); }

  report('آماده', 100);
  return objects;
}
