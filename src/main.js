import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadAll } from './data.js';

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

scene.add(new THREE.AmbientLight(0xffffff, 0.4));
const sunLight = new THREE.PointLight(0xffffff, 2, 200);
scene.add(sunLight);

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

let objects = [];
const objectMeshes = [];
let selected = null;

const fill = document.getElementById('fill');
const lstatus = document.getElementById('lstatus');
const panel = document.getElementById('panel');
const loading = document.getElementById('loading');

function progress(msg, pct) {
  fill.style.width = pct + '%';
  lstatus.textContent = msg + ' ' + pct + '%';
}

function sizeScale(o) {
  if (o.scaleGroup === 'solar') {
    const r = o.radius_km || 100;
    return Math.max(Math.pow(r, 0.4) * 0.012, 0.05);
  }
  if (o.category === 'galaxy') return 0.6;
  if (o.category === 'nebula') return 0.5;
  if (o.category === 'cluster') return 0.4;
  if (o.category === 'black_hole') return 0.3;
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

  if (starObjs.length) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(starObjs.length * 3);
    const col = new Float32Array(starObjs.length * 3);
    const sizes = new Float32Array(starObjs.length);
    starObjs.forEach((o, i) => {
      pos[i*3] = o.scenePos.x; pos[i*3+1] = o.scenePos.y; pos[i*3+2] = o.scenePos.z;
      const c = new THREE.Color(colorFor(o));
      col[i*3] = c.r; col[i*3+1] = c.g; col[i*3+2] = c.b;
      const m = o.mag != null ? o.mag : 6;
      sizes[i] = Math.max(0.5, (6 - m) * 0.6);
    });
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    const mat = new THREE.PointsMaterial({ size: 1.2, vertexColors: true, sizeAttenuation: true });
    const pts = new THREE.Points(geo, mat);
    pts.userData.isStars = true;
    pts.userData.starObjs = starObjs;
    scene.add(pts);
    objectMeshes.push({ obj: null, mesh: pts, isPoints: true, starObjs });
  }

  for (const o of otherObjs) {
    const r = sizeScale(o);
    let geo;
    if (o.category === 'galaxy') {
      geo = new THREE.SphereGeometry(r, 12, 12);
    } else {
      geo = new THREE.SphereGeometry(r, 16, 16);
    }
    const mat = new THREE.MeshStandardMaterial({ color: colorFor(o), emissive: o.category === 'star' ? colorFor(o) : 0x000000, emissiveIntensity: o.category === 'star' ? 1.5 : 0, roughness: 0.6 });
    if (o.name === 'Sun') { mat.emissiveIntensity = 3; }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(o.scenePos.x, o.scenePos.y, o.scenePos.z);
    mesh.userData.obj = o;
    scene.add(mesh);
    objectMeshes.push({ obj: o, mesh });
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
}

const raycaster = new THREE.Raycaster();
raycaster.params.Points = { threshold: 1.5 };
const mouse = new THREE.Vector2();

function onPointerDown(e) {
  if (renderer.xr.isPresenting) return;
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(scene.children, true);
  for (const h of hits) {
    if (h.object.userData && h.object.userData.obj) { showInfo(h.object.userData.obj); return; }
    if (h.object.userData && h.object.userData.isStars) {
      const starObjs = h.object.userData.starObjs;
      if (h.index != null && starObjs[h.index]) { showInfo(starObjs[h.index]); return; }
    }
  }
}
window.addEventListener('pointerdown', onPointerDown);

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
  const tempMatrix = new THREE.Matrix4();
  tempMatrix.identity().extractRotation(controller.matrixWorld);
  const ray = new THREE.Ray();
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

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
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
        const axes = gp.axes;
        if (axes.length >= 2) {
          const isLeft = src.handedness === 'left';
          if (isLeft) {
            const x = axes[2] !== undefined ? axes[2] : axes[0];
            const y = axes[3] !== undefined ? axes[3] : axes[1];
            const speed = 4;
            const forward = new THREE.Vector3();
            camera.getWorldDirection(forward);
            forward.y = 0; forward.normalize();
            const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0), forward).normalize();
            dolly.position.addScaledVector(forward, -y * speed * dt);
            dolly.position.addScaledVector(right, x * speed * dt);
          } else {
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

(async () => {
  try {
    objects = await loadAll(progress);
    buildMeshes();
    loading.style.display = 'none';
    const cats = {};
    objects.forEach(o => { cats[o.category] = (cats[o.category]||0)+1; });
    document.getElementById('legend').innerHTML = Object.entries(cats).map(([k,v])=>`${k}: ${v}`).join('<br>');
  } catch (e) {
    console.error(e);
    lstatus.textContent = 'خطا: ' + e.message;
  }
})();
