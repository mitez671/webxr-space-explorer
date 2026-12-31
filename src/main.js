import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadAll } from './data.js';
import { sunTexture, planetTexture, moonTexture, starSpriteTexture, galaxyTexture, nebulaTexture, accretionDiskTexture, texUrl } from './textures.js';
import { hipCutoutUrl, loadCutoutsInBackground, cutoutMask } from './images.js';

const canvas = document.getElementById('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.xr.enabled = true;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000011);
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 1000);
const dolly = new THREE.Group();
dolly.add(camera);
scene.add(dolly);
dolly.position.set(0, 5, 30);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 0, 0);
controls.enablePan = true;

// lights
scene.add(new THREE.AmbientLight(0xffffff, 0.4));
const sunLight = new THREE.PointLight(0xffffff, 2, 200);
scene.add(sunLight);

// starfield background
function addStarfield() {
  const geo = new THREE.BufferGeometry();
  const N = 4000;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const r = 300 + Math.random() * 200;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    pos[i*3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i*3+1] = r * Math.sin(phi) * Math.sin(theta);
    pos[i*3+2] = r * Math.cos(phi);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.6, sizeAttenuation: false });
  scene.add(new THREE.Points(geo, mat));
}
addStarfield();

// state
let objects = [];
const objectMeshes = []; // {obj, mesh}
let selected = null;

const fill = document.getElementById('fill');
const lstatus = document.getElementById('lstatus');
const panel = document.getElementById('panel');
const loading = document.getElementById('loading');

function progress(msg, pct) {
  fill.style.width = pct + '%';
  lstatus.textContent = msg + ' ' + pct + '%';
}

const spinMeshes = [];

function sizeScale(o) {
  if (o.scaleGroup === 'solar') {
    const r = o.radius_km || 100;
    return Math.max(Math.pow(r, 0.4) * 0.012, 0.05);
  }
  if (o.category === 'galaxy') return 2.2;
  if (o.category === 'nebula') return 2.0;
  if (o.category === 'cluster') return 0.4;
  if (o.category === 'black_hole') return 0.6;
  return 0.08;
}

function colorFor(o) {
  if (o.color != null) return o.color;
  const map = { star: 0xffffff, planet: 0x8888ff, moon: 0xbbbbbb, galaxy: 0x9988ff, nebula: 0xff88cc, cluster: 0xffff88, black_hole: 0x222222 };
  return map[o.category] || 0xffffff;
}

function buildMeshes() {
  const starObjs = objects.filter(o => o.category === 'star' && o.scaleGroup === 'deep');
  const otherObjs = objects.filter(o => !(o.category === 'star' && o.scaleGroup === 'deep'));

  // Stars as additive sprites: a glow at first, then the real HiPS image
  for (const o of starObjs) {
    const m = o.mag != null ? o.mag : 6;
    const s = Math.max(0.9, (6 - m) * 0.7);
    const mat = new THREE.SpriteMaterial({ map: starSpriteTexture(), color: colorFor(o), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const spr = new THREE.Sprite(mat);
    spr.position.set(o.scenePos.x, o.scenePos.y, o.scenePos.z);
    spr.scale.set(s, s, 1);
    spr.userData.obj = o;
    scene.add(spr);
    objectMeshes.push({ obj: o, mesh: spr });
  }

  for (const o of otherObjs) {
    const r = sizeScale(o);
    let mesh = null;
    if (o.category === 'galaxy') {
      const mat = new THREE.SpriteMaterial({ map: galaxyTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const spr = new THREE.Sprite(mat);
      spr.scale.set(r * 2, r * 2, 1);
      spr.position.set(o.scenePos.x, o.scenePos.y, o.scenePos.z);
      spr.userData.obj = o;
      scene.add(spr);
      mesh = spr;
    } else if (o.category === 'nebula') {
      const mat = new THREE.SpriteMaterial({ map: nebulaTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85 });
      const spr = new THREE.Sprite(mat);
      spr.scale.set(r * 2.5, r * 2.5, 1);
      spr.position.set(o.scenePos.x, o.scenePos.y, o.scenePos.z);
      spr.userData.obj = o;
      scene.add(spr);
      mesh = spr;
    } else if (o.category === 'black_hole') {
      // black sphere
      const g = new THREE.SphereGeometry(r, 24, 24);
      const m = new THREE.MeshBasicMaterial({ color: 0x000000 });
      const sph = new THREE.Mesh(g, m);
      sph.position.set(o.scenePos.x, o.scenePos.y, o.scenePos.z);
      sph.userData.obj = o;
      scene.add(sph);
      // accretion disk
      const ringGeo = new THREE.RingGeometry(r * 1.6, r * 3.2, 64);
      const ringMat = new THREE.MeshBasicMaterial({ map: accretionDiskTexture(), side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.copy(sph.position);
      ring.rotation.x = Math.PI / 2.2;
      ring.userData.obj = o;
      scene.add(ring);
      // glow
      const glowGeo = new THREE.SphereGeometry(r * 1.3, 16, 16);
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xff8844, transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, depthWrite: false });
      const glow = new THREE.Mesh(glowGeo, glowMat);
      glow.position.copy(sph.position);
      scene.add(glow);
      mesh = sph;
      spinMeshes.push(ring);
    } else if (o.category === 'cluster') {
      // cluster as small group of points
      const g = new THREE.SphereGeometry(r, 8, 8);
      const m = new THREE.MeshStandardMaterial({ color: colorFor(o), emissive: colorFor(o), emissiveIntensity: 0.6, roughness: 0.5 });
      const sph = new THREE.Mesh(g, m);
      sph.position.set(o.scenePos.x, o.scenePos.y, o.scenePos.z);
      sph.userData.obj = o;
      scene.add(sph);
      mesh = sph;
    } else {
      // solar + stars (sun) spheres
      const isSun = o.name === 'Sun';
      const seg = isSun ? 48 : 32;
      const geo = new THREE.SphereGeometry(r, seg, seg);
      let mat;
      if (isSun) {
        mat = new THREE.MeshBasicMaterial({ map: sunTexture() });
      } else if (o.category === 'star') {
        mat = new THREE.MeshBasicMaterial({ color: colorFor(o), map: null });
        // emissive via basic with color
      } else if (o.category === 'moon') {
        mat = new THREE.MeshStandardMaterial({ map: moonTexture(), roughness: 0.9, metalness: 0.0 });
      } else if (o.category === 'planet') {
        mat = new THREE.MeshStandardMaterial({ map: planetTexture(o.name), roughness: 0.7, metalness: 0.05 });
      } else {
        mat = new THREE.MeshStandardMaterial({ color: colorFor(o), roughness: 0.6 });
      }
      if (o.category === 'star' && !isSun) {
        mat = new THREE.MeshBasicMaterial({ color: colorFor(o) });
      }
      const sph = new THREE.Mesh(geo, mat);
      sph.position.set(o.scenePos.x, o.scenePos.y, o.scenePos.z);
      sph.userData.obj = o;
      scene.add(sph);
      mesh = sph;
      spinMeshes.push(sph);
      // Saturn ring
      if (o.name === 'Saturn') {
        const ringGeo = new THREE.RingGeometry(r * 1.5, r * 2.6, 64);
        const ringTex = new THREE.TextureLoader().load(texUrl('2k_saturn_ring_alpha.png'));
        ringTex.colorSpace = THREE.SRGBColorSpace;
        const ringMat = new THREE.MeshBasicMaterial({ map: ringTex, alphaMap: ringTex, side: THREE.DoubleSide, transparent: true, depthWrite: false, color: 0xddccaa });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.copy(sph.position);
        ring.rotation.x = Math.PI / 2.3;
        ring.userData.obj = o;
        scene.add(ring);
        spinMeshes.push(ring);
      }
    }
    if (mesh) {
      mesh.userData.obj = o;
      objectMeshes.push({ obj: o, mesh });
    }
  }
}

function showInfo(o) {
  selected = o;
  const r2 = [];
  const add2 = (k, v) => { if (v != null && v !== '') r2.push(`<div class="row"><span class="k">${k}</span><span>${v}</span></div>`); };
  add2('نوع', o.type || o.category);
  add2('دسته', o.category);
  add2('قدر ظاهری', o.mag);
  add2('شعاع (km)', o.radius_km ? o.radius_km.toLocaleString() : null);
  add2('جرم (kg)', o.mass_kg ? o.mass_kg.toExponential(3) : null);
  add2('RA (deg)', o.ra_deg != null ? o.ra_deg.toFixed(4) : null);
  add2('Dec (deg)', o.dec_deg != null ? o.dec_deg.toFixed(4) : null);
  add2('فاصله (ly)', o.distance_m ? (o.distance_m / 9.4607304725808e15).toFixed(2) : null);
  add2('فاصله (m)', o.distance_m ? o.distance_m.toExponential(3) : null);
  if (o.scaleGroup === 'solar' && o.realPosMeters) {
    const d = Math.sqrt(o.realPosMeters.x**2+o.realPosMeters.y**2+o.realPosMeters.z**2);
    add2('فاصله از خورشید (AU)', (d/1.495978707e11).toFixed(4));
  }
  add2('دمای سطح (K)', o.temp_k);
  add2('طیف', o.spectral);
  if (o.parent) add2('پدر', o.parent);
  if (o.description) add2('توضیح', o.description);
  if (o.url) add2('منبع', `<a href="${o.url}" target="_blank" style="color:#4af">spacecatalog</a>`);
  panel.innerHTML = `<h2>${o.name}</h2>` + r2.join('');
  // move camera? no
}

// Raycaster interaction
const raycaster = new THREE.Raycaster();
raycaster.params.Points = { threshold: 1.5 };
const mouse = new THREE.Vector2();

function onPointerDown(e) {
  if (renderer.xr.isPresenting) return; // handled by controllers
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(scene.children, true);
  // find first hit with userData.obj or points
  for (const h of hits) {
    if (h.object.userData && h.object.userData.obj) { showInfo(h.object.userData.obj); return; }
    if (h.object.userData && h.object.userData.isStars) {
      // find nearest star
      const starObjs = h.object.userData.starObjs;
      // use index if available
      if (h.index != null && starObjs[h.index]) { showInfo(starObjs[h.index]); return; }
    }
  }
}
window.addEventListener('pointerdown', onPointerDown);

// WebXR controllers
const controller0 = renderer.xr.getController(0);
const controller1 = renderer.xr.getController(1);
scene.add(controller0, controller1);

function makeRay(controller) {
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,0,0), new THREE.Vector3(0,0,-10)]);
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x44aaff }));
  line.name = 'ray';
  controller.add(line);
}
makeRay(controller0); makeRay(controller1);

function onSelect(controller) {
  // raycast from controller
  const tempMatrix = new THREE.Matrix4();
  tempMatrix.identity().extractRotation(controller.matrixWorld);
  const ray = new THREE.Ray();
  // origin = controller position
  const origin = new THREE.Vector3();
  controller.getWorldPosition(origin);
  const dir = new THREE.Vector3(0,0,-1).applyMatrix4(tempMatrix);
  ray.origin.copy(origin); ray.direction.copy(dir);
  raycaster.ray.copy(ray);
  const hits = raycaster.intersectObjects(scene.children, true);
  for (const h of hits) {
    if (h.object.userData && h.object.userData.obj) { showInfo(h.object.userData.obj); return; }
    if (h.object.userData && h.object.userData.isStars) {
      const starObjs = h.object.userData.starObjs;
      if (h.index != null && starObjs[h.index]) { showInfo(starObjs[h.index]); return; }
    }
  }
}
controller0.addEventListener('select', () => onSelect(controller0));
controller1.addEventListener('select', () => onSelect(controller1));

// Locomotion via gamepads
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  // gentle spin
  for (const m of spinMeshes) {
    m.rotation.y += dt * 0.3;
  }
  if (renderer.xr.isPresenting) {
    controls.enabled = false;
  } else {
    controls.enabled = true;
    controls.update();
  }
  if (renderer.xr.isPresenting) {
    const session = renderer.xr.getSession();
    if (session) {
      for (const src of session.inputSources) {
        const gp = src.gamepad;
        if (!gp) continue;
        // left stick move
        const axes = gp.axes;
        if (axes.length >= 2) {
          // determine hand
          const isLeft = src.handedness === 'left';
          if (isLeft) {
            const x = axes[2] !== undefined ? axes[2] : axes[0];
            const y = axes[3] !== undefined ? axes[3] : axes[1];
            // move dolly
            const speed = 4;
            // forward/back in camera direction
            const forward = new THREE.Vector3();
            camera.getWorldDirection(forward);
            forward.y = 0; forward.normalize();
            const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0), forward).normalize();
            dolly.position.addScaledVector(forward, -y * speed * dt);
            dolly.position.addScaledVector(right, x * speed * dt);
          } else {
            // right stick snap turn
            const x = axes[2] !== undefined ? axes[2] : axes[0];
            if (Math.abs(x) > 0.6) {
              dolly.rotation.y -= x * 2.5 * dt;
            }
          }
        }
      }
    }
  }
  renderer.render(scene, camera);
});

// VR button
document.getElementById('entervr').addEventListener('click', async () => {
  if (navigator.xr) {
    const supported = await navigator.xr.isSessionSupported('immersive-vr');
    if (supported) {
      const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor','bounded-floor'] });
      renderer.xr.setSession(session);
    } else {
      alert('WebXR VR not supported on this device/browser');
    }
  } else {
    alert('WebXR not available');
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Load data
(async () => {
  let failed = [];
  try {
    const res = await loadAll(progress);
    objects = res.objects;
    failed = res.failed || [];
    buildMeshes();
    // legend
    const cats = {};
    objects.forEach(o => { cats[o.category] = (cats[o.category]||0)+1; });
    let legendHtml = Object.entries(cats).map(([k,v])=>`${k}: ${v}`).join('<br>');
    if (failed.length) {
      legendHtml += `<div style="margin-top:6px;color:#fa4">دریافت از اینترنت کامل نشد: ${failed.join('، ')}</div>`;
    }
    legendHtml += '<div id="imgstat" style="margin-top:6px;color:#8cf">عکس واقعی: 0</div>';
    document.getElementById('legend').innerHTML = legendHtml;

    // Real images from HiPS2FITS (DSS2) for stars, galaxies and nebulae.
    const order = { galaxy: 0, nebula: 1, star: 2 };
    const cutoutItems = objectMeshes
      .filter(({ obj }) => obj && ['star', 'galaxy', 'nebula'].includes(obj.category))
      .map(({ obj, mesh }) => ({ obj, mesh, url: hipCutoutUrl(obj) }))
      .filter((it) => it.url)
      .sort((a, b) => (order[a.obj.category] - order[b.obj.category]) || ((a.obj.mag ?? 9) - (b.obj.mag ?? 9)));
    const imgstat = document.getElementById('imgstat');
    const total = cutoutItems.length;
    let loadedCount = 0;
    loadCutoutsInBackground(cutoutItems, ({ mesh }, tex) => {
      const mat = mesh.material;
      mat.map = tex;
      mat.alphaMap = cutoutMask();
      mat.color.set(0xffffff);
      mat.opacity = 1;
      mat.needsUpdate = true;
      loadedCount++;
      if (imgstat) imgstat.textContent = `عکس واقعی: ${loadedCount} از ${total}`;
    });
  } catch (e) {
    console.error(e);
    lstatus.textContent = 'خطا: ' + e.message;
  } finally {
    // never stay stuck on the loading screen
    loading.style.display = 'none';
  }
})();
