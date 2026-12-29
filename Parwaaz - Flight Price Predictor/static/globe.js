import * as THREE from 'three';
// [latitude, longitude]
const CITY = { Karachi: [24.9, 67], Lahore: [31.5, 74.4], Islamabad: [33.7, 73.1], Peshawar: [34, 71.5], Quetta: [30.2, 67], Multan: [30.2, 71.4], Dubai: [25.2, 55.3], Jeddah: [21.5, 39.2], Istanbul: [41, 29], Delhi: [28.6, 77.2], Mumbai: [19.1, 72.9], Bangalore: [13, 77.6], Kolkata: [22.6, 88.4], Hyderabad: [17.4, 78.5], Chennai: [13.1, 80.3] };
const pos = (lat, lon, r = 1) => new THREE.Vector3().setFromSphericalCoords(r, (90 - lat) * Math.PI / 180, lon * Math.PI / 180);

export function createGlobe(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, .1, 20), world = new THREE.Group();
  scene.add(world);
  const mat = color => new THREE.MeshBasicMaterial({ color });
  const tex = new THREE.TextureLoader().load(window.EARTH || '/static/earth.jpg');
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const earth = new THREE.Mesh(new THREE.SphereGeometry(.995, 96, 64), new THREE.MeshBasicMaterial({ map: tex }));
  earth.rotation.y = -Math.PI / 2;
  world.add(earth, new THREE.Mesh(new THREE.SphereGeometry(1.03, 64, 48), new THREE.MeshBasicMaterial({ color: '#6fb7ff', transparent: true, opacity: .16, side: THREE.BackSide })));
  const plane = new THREE.Group(), white = mat('#ffffff'), gold = mat('#ffc08f');
  const part = (geo, m, x, y, z) => { const p = new THREE.Mesh(geo, m); p.position.set(x, y, z); plane.add(p); return p; };
  part(new THREE.CapsuleGeometry(.013, .085, 6, 12), white, 0, 0, 0).rotation.x = Math.PI / 2;
  part(new THREE.BoxGeometry(.12, .004, .024), white, 0, 0, 0);
  part(new THREE.BoxGeometry(.05, .004, .014), white, 0, 0, -.045);
  part(new THREE.BoxGeometry(.004, .032, .018), gold, 0, .018, -.045);
  const label = (text, at) => {
    const c = document.createElement('canvas'); c.width = 320; c.height = 80;
    const x = c.getContext('2d'); x.font = '700 36px system-ui'; const w = x.measureText(text).width + 40;
    x.fillStyle = 'rgba(8,16,32,.78)'; x.beginPath(); x.roundRect(160 - w / 2, 10, w, 60, 30); x.fill();
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 160, 41);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) }));
    s.scale.set(.36, .09, 1); s.position.copy(at).multiplyScalar(1.09); return s;
  };
  let curve, extra = new THREE.Group(), dist = 3.8, drag = null;
  world.add(extra, plane);
  function route(a, b) {
    if (a === 'orbit' && b === 'orbit') {
      const points = Array.from({ length: 97 }, (_, i) => pos(8 * Math.sin(i / 96 * Math.PI * 2), i / 96 * 360, 1.012));
      curve = new THREE.CatmullRomCurve3(points, true, 'centripetal');
      extra.clear();
      extra.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 160, .0045, 8), mat('#ffc08f')));
      world.rotation.set(.12, -.5, 0);
      dist = 3.8;
      return;
    }
    if (!CITY[a] || !CITY[b] || a === b) return;
    const A = pos(...CITY[a]), B = pos(...CITY[b]), angle = A.angleTo(B);
    const q = new THREE.Quaternion().setFromUnitVectors(A.clone(), B.clone()), id = new THREE.Quaternion();
    curve = new THREE.CatmullRomCurve3(Array.from({ length: 41 }, (_, i) => A.clone().applyQuaternion(id.clone().slerp(q, i / 40)).multiplyScalar(1.01 + Math.sin(Math.PI * i / 40) * Math.max(angle * .25, .07))));
    extra.clear();
    extra.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 64, .007, 8), mat('#ffc08f')));
    for (const P of [A, B]) { const m = new THREE.Mesh(new THREE.SphereGeometry(.015, 12, 8), mat('#ffc08f')); m.position.copy(P); extra.add(m); }
    extra.add(label(a, A.clone().add(new THREE.Vector3(0, .07, 0))), label(b, B.clone().add(new THREE.Vector3(0, -.09, 0))));
    // route ko camera ke saamne laayein
    const mid = A.clone().add(B).normalize(), yaw = -Math.atan2(mid.x, mid.z);
    world.rotation.set(Math.asin(mid.y), yaw, 0);
    dist = 3.8;
  }
  canvas.onpointerdown = e => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = e => { if (drag != null) { world.rotation.y += (e.clientX - drag) * .006; drag = e.clientX; } };
  canvas.onpointerup = canvas.onpointercancel = () => drag = null;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const draw = time => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    if (curve) {
      const t = still ? .5 : (time / 6000) % 1;
      plane.position.copy(curve.getPointAt(t));
      plane.up.copy(plane.position).normalize();
      plane.lookAt(world.localToWorld(curve.getPointAt(Math.min(t + .01, 1))));
    }
    cam.position.z = dist / Math.min(cam.aspect || 1, 1); renderer.render(scene, cam);
  };
  // nazar se bahar ho to globe ruk jata hai
  new IntersectionObserver(e => renderer.setAnimationLoop(e[0].isIntersecting ? draw : null)).observe(canvas);
  return { route };
}
