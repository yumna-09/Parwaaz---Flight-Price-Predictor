import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/RoundedBoxGeometry.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const THEMES = {
  sunrise: { top: '#5873a8', hor: '#f7c7b2', cloud: '#fff0ea', shade: '#9a8cae', sun: '#ffd2a8', dir: [.7, .22, -.6], power: 2.1, amb: 1.0, stars: 0 },
  morning: { top: '#3c6ea3', hor: '#cfe0ee', cloud: '#ffffff', shade: '#8ea6c0', sun: '#fff6e8', dir: [.4, .75, .5], power: 2.5, amb: 1.1, stars: 0 },
  sunset:  { top: '#34406f', hor: '#f49a6c', cloud: '#ffc29a', shade: '#6c5276', sun: '#ff9a55', dir: [-.75, .14, -.5], power: 2.4, amb: .75, stars: 0 },
  night:   { top: '#030716', hor: '#27395a', cloud: '#5d7195', shade: '#141f38', sun: '#aec4ef', dir: [-.4, .55, -.6], power: .8, amb: .42, stars: 1 },
};

export function createScene(stage, canvas, { onSeat, onHover, onPlane }) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.25 : 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, .05, 900);

  /* ---------- sky with procedural clouds ---------- */
  const U = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, cloud: { value: new THREE.Color() }, shade: { value: new THREE.Color() },
    sunC: { value: new THREE.Color() }, sunD: { value: V(0, 1, 0) }, stars: { value: 0 }, time: { value: 0 } };
  const skyMat = new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `
    uniform vec3 top,hor,cloud,shade,sunC,sunD; uniform float stars,time; varying vec3 d;
    float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
    float fbm(vec2 p){ float v=0.,a=.5; for(int i=0;i<6;i++){ v+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return v; }
    void main(){
      vec3 r=normalize(d); vec3 sd=normalize(sunD);
      vec3 col=mix(hor,top,pow(clamp(r.y,0.,1.),.55));
      float s=max(dot(r,sd),0.); col+=sunC*(pow(s,900.)*2.+pow(s,24.)*.28);
      if(stars>0. && r.y>0.){ vec2 g=floor(r.xz/(r.y+.4)*260.); col+=vec3(step(.9975,h(g)))*stars*r.y; }
      if(r.y<.02){
        vec2 p=r.xz/(-r.y+.16)*1.5+vec2(time*.035,0.);
        float a=fbm(p+fbm(p*.7)); float b=fbm(p+fbm(p*.7)+sd.xz*.22);
        float cover=smoothstep(.34,.72,a); float light=clamp(.55+(a-b)*3.2,0.,1.);
        vec3 sea=mix(shade,cloud,light); sea=mix(mix(shade,top,.45),sea,cover);
        col=mix(hor,sea,smoothstep(-.02,.22,-r.y));
      } else {
        vec2 p=r.xz/(r.y+.22)*1.3+vec2(time*.02,3.);
        float a=fbm(p*1.4+fbm(p)); col=mix(col,cloud,smoothstep(.56,.86,a)*.6*smoothstep(.02,.2,r.y));
      }
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 32), skyMat);
  scene.add(sky);
  const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(sky.geometry, skyMat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x54657e, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  scene.add(hemi, sun);

  /* ---------- fuselage surface ---------- */
  const R = 1.6, X0 = -13, X1 = 11.6;
  const profile = x => {
    if (x > 7.8) { const t = Math.min((x - 7.8) / 3.8, 1); return [R * Math.pow(Math.max(1 - t * t, 0), .55), -.34 * t * t]; }
    if (x < -7) { const t = (-7 - x) / 6; return [R * (1 - .9 * Math.pow(t, 1.5)), .95 * Math.pow(t, 1.5)]; }
    return [R, 0];
  };
  function shell(a0, a1, scale = 1, xa = X0, xb = X1) {
    const nx = 120, nt = 48, pos = [], uv = [], idx = [];
    for (let i = 0; i <= nx; i++) {
      const x = xa + (xb - xa) * i / nx, [r, cy] = profile(x);
      for (let j = 0; j <= nt; j++) {
        const t = a0 + (a1 - a0) * j / nt;
        pos.push(x, cy + r * scale * Math.sin(t), r * scale * Math.cos(t));
        uv.push((x - X0) / (X1 - X0), (t + Math.PI / 2) / (Math.PI * 2));
      }
    }
    for (let i = 0; i < nx; i++) for (let j = 0; j < nt; j++) {
      const a = i * (nt + 1) + j, b = a + nt + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  const paint = (w, h, draw, srgb = true) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapT = THREE.RepeatWrapping; return t;
  };
  const TW = 4096, TH = 1024, px = x => (x - X0) / (X1 - X0) * TW, py = t => TH * (1 - (t + Math.PI / 2) / (Math.PI * 2));
  const windowXs = []; for (let x = -7.4; x <= 7.3; x += .46) windowXs.push(x);
  const win = (g, x, t, w, h) => { g.beginPath(); g.roundRect(px(x) - w / 2, py(t) - h / 2, w, h, w / 2.2); };
  function livery(lit) {
    return paint(TW, TH, g => {
      if (lit) { g.fillStyle = '#000'; g.fillRect(0, 0, TW, TH); }
      else {
        g.fillStyle = '#f4f7fa'; g.fillRect(0, 0, TW, TH);
        g.fillStyle = '#26374D'; g.fillRect(0, py(-.55), TW, py(-Math.PI + .55) * 0 + TH - py(-.55));
        g.fillRect(0, 0, TW, py(Math.PI + .55));
        [[-.47, '#536D82', 12], [-.39, '#9DB2BF', 6]].forEach(([t, c, h]) => { g.fillStyle = c; [t, Math.PI - t].forEach(a => g.fillRect(0, py(a) - h / 2, TW, h)); });
        g.strokeStyle = '#b9c6d2'; g.lineWidth = 3;
        [-8.3, -.2, 8.1].forEach(x => [.04, Math.PI - .04].forEach(t => { g.beginPath(); g.roundRect(px(x) - 34, py(t) - 58, 68, 112, 16); g.stroke(); }));
        g.fillStyle = '#26374D'; g.font = '800 78px Head, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('parwaaz', px(3.6), py(.66));
        g.save(); g.translate(px(3.6), py(Math.PI - .66)); g.rotate(Math.PI); g.fillText('parwaaz', 0, 0); g.restore();
      }
      [.2, Math.PI - .2].forEach(t => windowXs.forEach(x => {
        win(g, x, t, 36, 46); g.fillStyle = lit ? '#ffd9a0' : '#1b2a41'; g.fill();
        if (!lit) { g.strokeStyle = '#8fa3b8'; g.lineWidth = 4; g.stroke(); }
      }));
      if (!lit) [[.5, 1.02], [Math.PI - 1.02, Math.PI - .5], [1.12, 1.52], [Math.PI - 1.52, Math.PI - 1.12]].forEach(([a, b]) => {
        g.fillStyle = '#16233a'; g.beginPath(); g.moveTo(px(9.15), py(a)); g.lineTo(px(9.95), py(a + .03)); g.lineTo(px(9.7), py(b)); g.lineTo(px(9.05), py(b)); g.closePath(); g.fill(); });
    });
  }

  const plane = new THREE.Group(); scene.add(plane);
  const skin = (extra = {}) => new THREE.MeshPhysicalMaterial({ roughness: .32, metalness: .15, clearcoat: .8, clearcoatRoughness: .2, ...extra });
  const paintMap = livery(false), glowMap = livery(true);
  const bodyMat = skin({ map: paintMap, emissive: 0xffffff, emissiveMap: glowMap, emissiveIntensity: 0 });
  const roofMat = bodyMat.clone(); roofMat.transparent = true;
  const CUT = -.04;
  const roof = new THREE.Mesh(shell(CUT, Math.PI - CUT), roofMat);
  const belly = new THREE.Mesh(shell(Math.PI - CUT, Math.PI * 2 + CUT), bodyMat);
  plane.add(roof, belly);
  // open edge of the cut
  const rimMat = new THREE.MeshStandardMaterial({ color: '#b7c4d1', side: THREE.DoubleSide });
  const floorMat = new THREE.MeshStandardMaterial({ color: '#6c7b90', roughness: .95 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(16.6, .06, 2.96), floorMat); floor.position.set(.1, -.55, 0); plane.add(floor);
  const aisle = new THREE.Mesh(new THREE.BoxGeometry(16.4, .02, .4), new THREE.MeshStandardMaterial({ color: '#26374D', roughness: 1 })); aisle.position.set(.1, -.51, 0); plane.add(aisle);
  [1, -1].forEach(k => { const rim = new THREE.Mesh(new THREE.BoxGeometry(14.8, .04, .07), rimMat); rim.position.set(.4, CUT * R, k * (R - .035)); plane.add(rim); });

  /* ---------- wings, tail, engines ---------- */
  const foil = []; for (let i = 0; i <= 16; i++) foil.push(i / 16);
  function loft(sections) { // [x of leading edge, y, z, chord, thickness, vertical]
    const pos = [], idx = [], n = foil.length * 2;
    sections.forEach(([x, y, z, c, th, vert]) => [1, -1].forEach(side => foil.forEach((_, i) => {
      const u = side > 0 ? foil[i] : foil[foil.length - 1 - i];
      const t = side * th * c * 2.6 * (.3 * Math.sqrt(u) - .13 * u - .35 * u * u + .28 * u ** 3 - .1 * u ** 4);
      pos.push(x - u * c, y + (vert ? 0 : t), z + (vert ? t : 0));
    })));
    for (let s = 0; s < sections.length - 1; s++) for (let i = 0; i < n; i++) {
      const a = s * n + i, b = s * n + (i + 1) % n, c = a + n, d = b + n;
      idx.push(a, c, b, b, c, d);
    }
    for (let i = 1; i < n - 1; i++) { const l = (sections.length - 1) * n; idx.push(l, l + i, l + i + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const wingMat = skin({ color: '#cdd8e2', metalness: .45, side: THREE.DoubleSide });
  const navyMat = skin({ color: '#26374D', side: THREE.DoubleSide });
  const chrome = skin({ color: '#e6edf4', metalness: 1, roughness: .18 });
  const dark = new THREE.MeshStandardMaterial({ color: '#111a29', roughness: .5, metalness: .6, side: THREE.DoubleSide });
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = plane) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const fans = [];
  [1, -1].forEach(k => {
    add(loft([[2.6, -.75, k * 1.2, 4.6, .11], [.4, -.55, k * 4.2, 2.8, .1], [-3.3, -.05, k * 10.6, 1.15, .09]]), wingMat);
    add(loft([[-3.3, -.05, k * 10.6, 1.15, .09], [-3.85, .25, k * 10.95, .85, .08], [-4.6, 1.35, k * 11.15, .42, .07]]), navyMat);
    add(loft([[-9.4, .55, k * .7, 2.3, .09], [-11.9, .85, k * 4.3, .8, .08]]), wingMat);
    const e = new THREE.Group(); e.position.set(1.35, -1.55, k * 3.7); plane.add(e);
    const lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 48).rotateZ(-Math.PI / 2);
    add(lathe([[.5, -1.25], [.66, -.6], [.75, .4], [.73, .9], [.64, 1.08]]), navyMat, 0, 0, 0, e);
    add(lathe([[.64, 1.08], [.6, 1.12], [.54, 1.05], [.52, .5]]), chrome, 0, 0, 0, e);
    add(lathe([[.52, .5], [.5, -1.2]]), dark, 0, 0, 0, e);
    add(lathe([[.34, -1.7], [.46, -1.1]]), chrome, 0, 0, 0, e);
    const fan = new THREE.Group(); fan.position.x = .62; e.add(fan); fans.push(fan);
    for (let i = 0; i < 18; i++) { const b = new THREE.Group(); b.rotation.x = i * Math.PI / 9; fan.add(b); add(new THREE.BoxGeometry(.03, .4, .11), chrome, 0, .31, 0, b).rotation.y = .6; }
    add(new THREE.ConeGeometry(.15, .34, 24).rotateZ(-Math.PI / 2), chrome, .14, 0, 0, fan);
    add(new RoundedBoxGeometry(1.5, .6, .13, 2, .05), wingMat, -.3, .72, 0, e);
    add(new THREE.SphereGeometry(.06), new THREE.MeshBasicMaterial({ color: k > 0 ? '#36ff8a' : '#ff4450' }), -4, .27, k * 10.98);
  });
  add(loft([[-7.9, 1.1, 0, 3.7, .1, true], [-11.7, 5, 0, 1.35, .08, true]]), navyMat);
  const emblem = paint(256, 256, g => { g.fillStyle = '#DDE6ED'; g.beginPath(); g.moveTo(20, 140); g.lineTo(230, 40); g.lineTo(170, 215); g.lineTo(125, 165); g.fill(); g.fillStyle = '#9DB2BF'; g.beginPath(); g.moveTo(125, 165); g.lineTo(230, 40); g.lineTo(90, 135); g.fill(); });
  const emblemMat = new THREE.MeshBasicMaterial({ map: emblem, transparent: true });
  [1, -1].forEach(k => { const m = add(new THREE.PlaneGeometry(1.3, 1.3), emblemMat, -10.95, 3.25, k * .16); if (k < 0) m.rotation.y = Math.PI; });

  // wing-root belly fairing, flap track fairings, antennas
  add(new THREE.SphereGeometry(1, 40, 20), bodyMat.clone(), -.2, -1.22, 0).scale.set(3.4, .55, 1.5);
  plane.children[plane.children.length - 1].material = skin({ color: '#26374D' });
  [1, -1].forEach(k => [[-.6, 3.3], [-1.75, 5.6], [-2.8, 7.9]].forEach(([x, z]) => add(new THREE.CapsuleGeometry(.11, 1.1, 6, 12).rotateZ(Math.PI / 2), wingMat, x - .55, -.72 + (z - 3) * .1, k * z)));
  const antennas = [[3.4, 1.72], [-3.2, 1.72]].map(([x, y]) => add(loft([[x, y - .14, 0, .5, .08, true], [x - .3, y + .3, 0, .18, .08, true]]), navyMat));

  /* ---------- seats ---------- */
  const seats = [], cabin = new THREE.Group(); plane.add(cabin);
  const cloth = c => new THREE.MeshStandardMaterial({ color: c, roughness: .85 });
  const econ = cloth('#536D82'), biz = cloth('#26374D'), shellMat = cloth('#dfe6ee'), head = cloth('#DDE6ED'), leather = cloth('#8a6a52'), picked = new THREE.MeshStandardMaterial({ color: '#ffb36b', emissive: '#c85f1c', emissiveIntensity: .7 });
  const screenTex = paint(256, 160, g => { g.fillStyle = '#0e1b30'; g.fillRect(0, 0, 256, 160); g.fillStyle = '#DDE6ED'; g.font = '700 24px sans-serif'; g.fillText('Welcome aboard', 18, 38);
    g.strokeStyle = '#9DB2BF'; g.lineWidth = 3; g.beginPath(); g.moveTo(30, 105); g.quadraticCurveTo(128, 45, 226, 105); g.stroke(); g.fillStyle = '#536D82'; [18, 98, 178].forEach(x => g.fillRect(x, 122, 62, 24)); });
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex });
  const geo = w => ({ base: new RoundedBoxGeometry(.4, .14, w, 3, .05), back: new RoundedBoxGeometry(.13, .62, w, 3, .06), head: new RoundedBoxGeometry(.11, .19, w * .72, 3, .05),
    shell: new RoundedBoxGeometry(.06, .66, w * 1.02, 2, .025), arm: new RoundedBoxGeometry(.34, .08, .05, 2, .02), scr: new THREE.PlaneGeometry(w * .68, w * .44) });
  const GE = geo(.36), GB = geo(.52);
  function seat(label, x, z, business, row) {
    const G = business ? GB : GE, g = new THREE.Group(); g.position.set(x, -.34, z); cabin.add(g);
    const main = business ? biz : econ;
    const soft = [add(G.base, main, 0, 0, 0, g), add(G.back, main, -.2, .34, 0, g)];
    add(G.head, business ? leather : head, -.17, .62, 0, g);
    add(G.shell, shellMat, -.29, .34, 0, g);
    add(G.scr, screenMat, -.323, .42, 0, g).rotation.y = -Math.PI / 2;
    const w = business ? .52 : .36; [1, -1].forEach(k => add(G.arm, business ? leather : shellMat, -.02, .14, k * (w / 2 + .012), g));
    const data = { label, business, row, x, z, soft, main };
    soft.forEach(m => m.userData = data); seats.push(data);
  }
  // nose is +x, so row 1 sits at the front; seat A is on the +z window
  for (let r = 1; r <= 4; r++) [['A', 1.1], ['C', .52], ['D', -.52], ['F', -1.1]].forEach(([l, z]) => seat(r + l, 7.2 - (r - 1) * .95, z, true, r));
  for (let r = 5; r <= 24; r++) [['A', 1.2], ['B', .82], ['C', .44], ['D', -.44], ['E', -.82], ['F', -1.2]].forEach(([l, z]) => seat(r + l, 3 - (r - 5) * .545, z, false, r));
  add(new RoundedBoxGeometry(.12, 1.2, 1.15, 2, .03), shellMat, 3.55, .05, .85, cabin);
  add(new RoundedBoxGeometry(.12, 1.2, 1.15, 2, .03), shellMat, 3.55, .05, -.85, cabin);

  /* ---------- inner walls (inside views only) ---------- */
  const inside = new THREE.Group(); plane.add(inside);
  const holes = paint(TW, TH, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, TW, TH); g.fillStyle = '#000'; [.2, Math.PI - .2].forEach(t => windowXs.forEach(x => { win(g, x, t, 46, 62); g.fill(); })); }, false);
  const wallTex = paint(TW, TH, g => { g.fillStyle = '#e8edf3'; g.fillRect(0, 0, TW, TH); g.strokeStyle = '#b6c3d1'; g.lineWidth = 9; [.2, Math.PI - .2].forEach(t => windowXs.forEach(x => { win(g, x, t, 54, 70); g.stroke(); })); });
  const liner = new THREE.Mesh(shell(-.4, Math.PI + .4, .975, -8.4, 8.2), new THREE.MeshStandardMaterial({ map: wallTex, alphaMap: holes, alphaTest: .5, side: THREE.BackSide, roughness: .7, emissive: '#cdd8e6', emissiveIntensity: .12 }));
  inside.add(liner);
  const strip = new THREE.MeshBasicMaterial({ color: '#fff3dc' });
  [1, -1].forEach(k => {
    add(new RoundedBoxGeometry(15.6, .34, .5, 3, .12), shellMat, -.1, .98, k * .93, inside);
    add(new THREE.BoxGeometry(15.6, .025, .05), strip, -.1, .8, k * .72, inside);
  });
  add(new THREE.BoxGeometry(15.8, .02, .12), strip, -.1, 1.53, 0, inside);
  const wallMat = new THREE.MeshStandardMaterial({ color: '#c3cedb', side: THREE.DoubleSide });
  [-8.35, 8.15].forEach(x => add(new THREE.CircleGeometry(1.56, 48), wallMat, x, 0, 0, inside).rotation.y = Math.PI / 2);

  /* ---------- state, camera, input ---------- */
  let mode = 'outside', zone = 'all', chosen = null, hovered = null, open = 0, walk = 0, yaw = 0, pitch = 0, spin = 0, tiltY = 0;
  const mouse = { x: 0, y: 0 }, camPos = V(12, 6, 30), camLook = V(0, 0, 0), up = V(0, 1, 0);
  const paintSeat = (s, on) => s && s.soft.forEach(m => m.material = on ? picked : s.main);
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  function hit(e, list) {
    const b = canvas.getBoundingClientRect();
    ptr.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1);
    ray.setFromCamera(ptr, camera); return ray.intersectObjects(list, false)[0];
  }
  const softs = () => seats.flatMap(s => s.soft);
  const all = softs();
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, moved: 0 }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    const b = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - b.left) / b.width - .5; mouse.y = (e.clientY - b.top) / b.height - .5;
    if (down) {
      const dx = e.clientX - down.px, dy = e.clientY - down.py; down.px = e.clientX; down.py = e.clientY; down.moved += Math.abs(dx) + Math.abs(dy);
      if (mode === 'outside') spin += dx * .006;
      else if (mode === 'seats') walk = THREE.MathUtils.clamp(walk + (camera.aspect < .9 ? dy : -dx) * .02, -7, 7);
      else { yaw = THREE.MathUtils.clamp(yaw + dx * .004, -1.6, 1.6); pitch = THREE.MathUtils.clamp(pitch + dy * .003, -.5, .5); }
    }
    if (mode === 'seats' && e.pointerType === 'mouse' && !down) {
      const h = hit(e, all); hovered = h ? h.object.userData : null;
      canvas.style.cursor = hovered ? 'pointer' : 'grab'; onHover(hovered, e.clientX - b.left, e.clientY - b.top);
    }
  });
  canvas.addEventListener('pointerleave', () => onHover(null));
  canvas.addEventListener('pointerup', e => {
    const tap = down && down.moved < 8; down = null; if (!tap) return;
    if (mode === 'seats') { const h = hit(e, all); if (h) select(h.object.userData); }
    else if (mode === 'outside' && hit(e, [roof, belly])) onPlane();
  });
  canvas.addEventListener('pointercancel', () => down = null);
  function select(s) { paintSeat(chosen, false); chosen = s; paintSeat(s, true); onSeat(s); }
  function setMode(m) {
    mode = m; yaw = pitch = 0; onHover(null); canvas.style.cursor = 'grab';
    walk = m === 'cabin' ? 0 : walk;
    if (m === 'seats') setZone(camera.aspect < .9 ? '1' : 'all');
  }
  function setZone(z) { zone = z; walk = { 0: 5.8, 1: .9, 2: -4.6, all: -.3 }[z]; }
  let night = 0;
  function setTheme(name) {
    const t = THEMES[name];
    U.top.value.set(t.top); U.hor.value.set(t.hor); U.cloud.value.set(t.cloud); U.shade.value.set(t.shade); U.sunC.value.set(t.sun);
    U.sunD.value.set(...t.dir).normalize(); U.stars.value = t.stars;
    sun.color.set(t.sun); sun.intensity = t.power; sun.position.set(t.dir[0], Math.max(t.dir[1], .35), Math.abs(t.dir[2])).multiplyScalar(30);
    hemi.intensity = t.amb; hemi.color.set(t.hor); night = name === 'night' ? 1 : name === 'sunset' ? .45 : 0;
    bodyMat.emissiveIntensity = roofMat.emissiveIntensity = night;
    const rt = pmrem.fromScene(envScene, 0, .1, 600); scene.environment?.dispose(); scene.environment = rt.texture; scene.environmentIntensity = .75;
  }


  /* ---------- footer: wahi 3D plane utar kar park hota hai (alag transparent canvas) ---------- */
  function createDock(el, sceneEl, onParked) {
    const r2 = new THREE.WebGLRenderer({ canvas: el, antialias: true, alpha: true });
    r2.setPixelRatio(Math.min(devicePixelRatio, 1.75)); r2.toneMapping = THREE.ACESFilmicToneMapping;
    const world = new THREE.Scene(), cam = new THREE.OrthographicCamera(0, 1, 1, 0, 1, 6000); cam.position.z = 3000;
    const amb = new THREE.HemisphereLight(0xffffff, 0x54657e, 1), key = new THREE.DirectionalLight(0xffffff, 2);
    world.add(amb, key);
    plane.remove(cabin, inside);                 // seats ka userData clone nahi ho sakta
    const jet = plane.clone(true); world.add(jet);
    plane.add(cabin, inside);
    jet.traverse(o => { if (o.material === roofMat) o.material = bodyMat; o.visible = true; });
    const mesh = (g, m, x, y, z, parent) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); parent.add(o); return o; };
    const metal = new THREE.MeshStandardMaterial({ color: '#b9c6d2', metalness: .8, roughness: .3 });
    const tyre = new THREE.MeshStandardMaterial({ color: '#141b28', roughness: .8 });
    const gear = new THREE.Group(); jet.add(gear);
    [[8.7, 0, .3, -1.3], [-.8, 1.5, .42, -1], [-.8, -1.5, .42, -1]].forEach(([x, z, rad, topY]) => {
      const cy = -2.6 + rad; mesh(new THREE.CylinderGeometry(.09, .09, topY - cy, 12), metal, x, (topY + cy) / 2, z, gear);
      [-.19, .19].forEach(k => mesh(new THREE.CylinderGeometry(rad, rad, .2, 28).rotateX(Math.PI / 2), tyre, x, cy, z + k, gear));
    });
    // khula darwaza aur seerhi (camera wali side local -z hai)
    const door = new THREE.Group(); jet.add(door);
    mesh(new RoundedBoxGeometry(1.08, 1.62, .1, 3, .05), navyMat, 8.1, .2, -1.57, door);
    mesh(new RoundedBoxGeometry(.9, 1.46, .1, 3, .05), new THREE.MeshBasicMaterial({ color: '#ffd9a0' }), 8.1, .2, -1.6, door);
    const sill = -.53, foot = 11.5, N = 9, stairZ = -1.95;
    for (let i = 0; i < N; i++) {
      const u = (i + .5) / N;
      mesh(new THREE.BoxGeometry((foot - 8.5) / N * 1.15, .1, .8), metal, foot + (8.5 - foot) * u, -2.6 + (sill + 2.6) * (i + 1) / N - .05, stairZ, door);
    }
    mesh(new THREE.BoxGeometry(1, .1, .8), metal, 8.1, sill - .05, stairZ, door);
    const len = Math.hypot(foot - 8.5, sill + 2.6), ang = -Math.atan2(sill + 2.6, foot - 8.5);
    mesh(new THREE.BoxGeometry(len, .07, .07), metal, (foot + 8.5) / 2, (sill - 2.6) / 2 + .95, stairZ - .4, door).rotation.z = ang;
    mesh(new THREE.BoxGeometry(len, .22, .06), navyMat, (foot + 8.5) / 2, (sill - 2.6) / 2 - .12, stairZ - .4, door).rotation.z = ang;

    let t = 0, on = false, parked = false, W = 0, H = 0, envFor = '', from = null;
    const v = V(0, 0, 0), ease = x => x * x * x * (x * (x * 6 - 15) + 10);
    function frame(dt) {
      const box = sceneEl.getBoundingClientRect();
      const seen = Math.max(0, Math.min(box.bottom, innerHeight) - Math.max(box.top, 0)) / Math.min(box.height, innerHeight);
      if (!on && seen > .55) {
        on = true; t = reduce ? 1 : 0;
        // shuru wahin se jahan scroll wala plane is waqt nazar aa raha hai
        v.copy(plane.position).project(camera);
        const dist = camera.position.distanceTo(plane.position);
        from = { x: (v.x + 1) / 2 * innerWidth, y: (v.y + 1) / 2 * innerHeight,
          s: innerHeight / 2 / (dist * Math.tan(camera.fov * Math.PI / 360)) * plane.scale.x, yaw: plane.rotation.y };
      } else if (on && seen < .12) { on = false; t = 0; if (parked) { parked = false; onParked(null); } r2.clear(); }
      el.style.display = on ? 'block' : 'none';
      if (!on) return false;
      if (W !== innerWidth || H !== innerHeight) {
        W = innerWidth; H = innerHeight; r2.setSize(W, H, false); cam.right = W; cam.top = H; cam.updateProjectionMatrix();
        if (parked) parked = false;
      }
      const name = document.documentElement.dataset.theme;
      if (envFor !== name) {
        envFor = name; const th = THEMES[name], pm = new THREE.PMREMGenerator(r2);
        world.environment?.dispose(); world.environment = pm.fromScene(envScene, 0, .1, 600).texture; pm.dispose(); world.environmentIntensity = .8;
        key.color.set(th.sun); key.intensity = th.power; key.position.set(-.3, .8, 1); amb.color.set(th.hor); amb.intensity = th.amb;
      }
      t = Math.min(1, t + dt / 3.2);
      const e = ease(t), narrow = box.width < 700;
      const length = box.width * (narrow ? 1.12 : .7), s = Math.min(length / 24.6, box.height * .64 / 7.6);
      const ground = innerHeight - box.bottom + 40;            // neeche se px
      const noseX = box.left + box.width * (narrow ? .2 : .29);
      const end = { x: noseX + 11.6 * s, y: ground + 2.6 * s };
      // Bezier: daayein upar se aa kar runway par seedha utarta hai
      const c1 = { x: end.x + box.width * .55, y: end.y + box.height * .55 }, c2 = { x: end.x + box.width * .34, y: end.y };
      const u = 1 - e, bez = k => u * u * u * from[k] + 3 * u * u * e * c1[k] + 3 * u * e * e * c2[k] + e * e * e * end[k];
      jet.position.set(bez('x'), bez('y'), 0);
      jet.scale.setScalar(from.s + (s - from.s) * e);
      const turn = ease(Math.min(1, t * 1.7));
      let dy = (Math.PI - .09) - from.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      jet.rotation.set(.07, from.yaw + dy * turn, Math.sin(Math.PI * Math.min(1, t * 1.1)) * -.07);
      gear.visible = t > .35; door.visible = t >= 1;
      r2.render(world, cam);
      if (t >= 1 && !parked) {
        parked = true; jet.updateMatrixWorld(true);
        const at = (x, y, z) => { v.set(x, y, z).applyMatrix4(jet.matrixWorld); return { x: v.x - box.left, y: v.y - ground + 40 }; };
        onParked({ door: at(8.1, sill, stairZ), foot: at(foot, -2.6, stairZ), top: at(8.1, sill + 1.46, -1.6), ground: 40 });
      }
      return true;
    }
    return { frame, busy: () => on };
  }
  let dock = null;
  // Keep the 3D scene alive as a shared atmosphere during the scroll journey.
  let visible = true, journeyProgress = 0;
  const want = V(0, 0, 0), aim = V(0, 0, 0), wantUp = V(0, 1, 0), clock = new THREE.Clock();
  let time = 0, last = mode, size = '', skip = false;
  renderer.setAnimationLoop(() => {
    // hero se neeche 30fps kaafi hai (battery aur scroll dono ke liye)
    if (scrollY > innerHeight && !dock?.busy() && (skip = !skip)) return;
    const dt = Math.min(clock.getDelta(), .05); if (!visible) return; if (!reduce) time += dt;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (size !== w + 'x' + h) { size = w + 'x' + h; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    const tall = camera.aspect < .9, k = reduce ? 1 : 1 - Math.exp(-dt * 3.2);
    U.time.value = time;
    fans.forEach(f => f.rotation.x += reduce ? 0 : dt * 14);
    open += ((mode === 'seats' ? 1 : 0) - open) * (reduce ? 1 : 1 - Math.exp(-dt * 2.6));
    roof.position.y = open * 4.2; roof.rotation.x = open * -.35; roofMat.opacity = Math.max(1 - open * 1.25, 0);
    roof.visible = (mode === 'outside' || mode === 'seats') && roofMat.opacity > .01;
    belly.visible = mode === 'outside' || mode === 'seats';
    antennas.forEach(a => a.visible = mode === 'outside');
    inside.visible = mode === 'cabin' || mode === 'window';
    cabin.visible = mode !== 'outside' || open > .02;
    wantUp.set(0, 1, 0);
    if (mode === 'outside') {
      tiltY += ((spin) - tiltY) * k;
      plane.rotation.set(Math.sin(time * .5) * .035 - mouse.y * .08, -.62 + tiltY + mouse.x * .18, .045 + Math.sin(time * .7) * .012);
      plane.position.set(0, Math.sin(time * .8) * .18, 0);
      const d = tall ? 66 : 33;
      want.set(mouse.x * 3, 5.5 - mouse.y * 3, d);
      aim.set(tall ? 0 : -6.5, tall ? 7 : 1, 0);
      if (journeyProgress > .002) {
        const stops = [
          [0, 0, 0, 1], [.16, 4.8, -1.8, .78], [.33, -5.2, -2.8, .62],
          [.50, 5.3, -4.0, .52], [.68, -4.8, -5.1, .44],
          [.84, 3.7, -5.4, .37], [1, 0, -6.8, .28]
        ];
        let j = 0; while (j < stops.length - 2 && journeyProgress > stops[j + 1][0]) j++;
        const a = stops[j], b = stops[j + 1], u0 = Math.max(0, Math.min(1, (journeyProgress - a[0]) / (b[0] - a[0])));
        const u = u0 * u0 * (3 - 2 * u0);
        plane.position.set(a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, 0);
        plane.rotation.set(.025 * Math.sin(time * .6), -.62 + .34 * Math.sin(journeyProgress * Math.PI * 5), .045 + .07 * Math.sin(journeyProgress * Math.PI * 4));
        const scale = a[3] + (b[3] - a[3]) * u;
        plane.scale.setScalar(scale);
      } else plane.scale.setScalar(1);
    } else {
      plane.scale.setScalar(1);
      plane.rotation.set(0, 0, 0); plane.position.set(0, 0, 0);
      if (mode === 'seats') {
        const whole = zone === 'all';
        const span = whole ? (tall ? 18 : 17) : (tall ? 6.2 : 8);
        const tan = Math.tan(camera.fov * Math.PI / 360), d = span / 2 / tan / (tall ? 1 : camera.aspect);
        const dist = Math.max(d, tall ? 4.6 / 2 / tan / camera.aspect : 5.5);
        if (tall) { wantUp.set(1, 0, 0); want.set(walk - 2.2, dist, mouse.x * .8); aim.set(walk, -.4, 0); }
        else { want.set(walk + mouse.x * 1.5, dist * .94, dist * .36 + mouse.y * 1.5); aim.set(walk, -.3, .25); }
      } else if (mode === 'cabin') {
        const x = 8 - ((time * .7 + walk) % 14);
        want.set(x, .72, 0);
        const a = -yaw - mouse.x * .9; aim.set(x - Math.cos(a) * 3, .5 - (pitch + mouse.y * .4) * 2.5, Math.sin(a) * 3);
      } else {
        const s = chosen || seats.find(q => q.label === '12A'), side = s.z >= 0 ? 1 : -1;
        const sx = windowXs.reduce((a, b) => Math.abs(b - s.x) < Math.abs(a - s.x) ? b : a);
        want.set(sx + .03, .5, side * 1.06);
        aim.set(sx - (yaw + mouse.x * .5) * 1.4 * side, .24 - (pitch + mouse.y * .35), side * 2);
      }
    }
    const fov = mode === 'window' ? (tall ? 64 : 52) : mode === 'cabin' ? 68 : 40;
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    const snap = last !== mode && (mode === 'cabin' || mode === 'window' || last === 'cabin' || last === 'window'); last = mode;
    const q = snap || reduce || (mode === 'cabin' && want.distanceTo(camPos) > 4) ? 1 : k;
    camPos.lerp(want, q); camLook.lerp(aim, q); up.lerp(wantUp, q).normalize();
    camera.position.copy(camPos); camera.up.copy(up); camera.lookAt(camLook);
    const docking = dock?.frame(dt);
    plane.visible = !docking;
    renderer.render(scene, camera);
  });

  function setJourneyProgress(value) { journeyProgress = Math.max(0, Math.min(1, value)); }
  return { attachDock: (el, box, cb) => { dock = createDock(el, box, cb); }, setMode, setZone, setTheme, setJourneyProgress, get seat() { return chosen; }, selectByLabel: l => select(seats.find(s => s.label === l)) };
}
