/* Cenas 3D da MedicMais. Cada página tem uma função que monta a cena e devolve frame(p,t):
   p = progresso da rolagem (0 a 1), t = tempo em segundos. */
const T = THREE;
const RED = 0xd3121a, V = (x, y, z) => new T.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const mix = (a, b, k) => a + (b - a) * k;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const rr = (a, b) => a + (b - a) * rnd();
const PHONE = Math.min(innerWidth, innerHeight) < 700, MATS = new Map();
/* Material leve por padrão; verniz (clearcoat) só nas peças de destaque e fora do celular. Materiais iguais são reaproveitados. */
function phys(color, roughness = .4, metalness = 0, more = {}) {
  const { clearcoat = 0, clearcoatRoughness = 0, sheen, sheenColor, ...rest } = more, shiny = clearcoat >= .9 && !PHONE, key = more.map ? null : JSON.stringify([color, roughness, metalness, rest, shiny && clearcoatRoughness]);
  if (key && MATS.has(key)) return MATS.get(key);
  const m = shiny ? new T.MeshPhysicalMaterial({ color, roughness, metalness, clearcoat, clearcoatRoughness, ...rest }) : new T.MeshStandardMaterial({ color, roughness: clearcoat ? roughness * .8 : roughness, metalness, ...rest });
  m.forceSinglePass = true; if (key) MATS.set(key, m); return m;
}
/* Junta em uma só peça tudo o que não se mexe e usa o mesmo material: centenas de desenhos viram poucos. */
const free = o => (o.userData.free = true, o);
function fuse(scene) {
  scene.updateMatrixWorld(true); const sets = new Map(), v = V(0, 0, 0), n3 = new T.Matrix3();
  scene.traverse(o => { if (!o.isMesh || o.isInstancedMesh || !o.geometry.attributes.uv || o.material.isShaderMaterial) return; for (let q = o; q; q = q.parent) if (q.userData.free) return; const k = o.material.uuid + o.castShadow; (sets.get(k) || sets.set(k, []).get(k)).push(o); });
  for (const list of sets.values()) { if (list.length < 2) continue; let nv = 0, ni = 0; for (const o of list) { nv += o.geometry.attributes.position.count; ni += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = new Uint32Array(ni); let a = 0, b = 0;
    for (const o of list) { const g = o.geometry, p = g.attributes.position, n = g.attributes.normal; n3.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).toArray(P, (a + i) * 3); v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize().toArray(N, (a + i) * 3); }
      U.set(g.attributes.uv.array, a * 2); const c = g.index ? g.index.count : p.count; for (let i = 0; i < c; i++) I[b + i] = a + (g.index ? g.index.getX(i) : i); a += p.count; b += c; o.removeFromParent(); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(new T.BufferAttribute(I, 1));
    const m = new T.Mesh(g, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; m.matrixAutoUpdate = false; scene.add(m); }
}
function put(parent, geo, mat, x = 0, y = 0, z = 0, shadow = true) {
  const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = shadow; parent.add(m); return m;
}
const box = (g, mat, w, h, d, x, y, z) => put(g, new T.BoxGeometry(w, h, d), mat, x, y, z);
/* câmera por quadros-chave: [p, posição, alvo] */
function rail(cam, keys) {
  const tgt = V(0, 0, 0);
  return p => {
    let i = 0; while (i < keys.length - 2 && p > keys[i + 1][0]) i++;
    const [a, pa, ta] = keys[i], [b, pb, tb] = keys[i + 1], k = ease(a, b, p);
    cam.position.lerpVectors(pa, pb, k); tgt.lerpVectors(ta, tb, k); cam.lookAt(tgt);
  };
}
/* estúdio de luz usado nos reflexos */
function studio(renderer) {
  const s = new T.Scene(), g = new T.BoxGeometry(1, 1, 1);
  const wall = new T.Mesh(g, new T.MeshBasicMaterial({ color: 0x3a3536, side: T.BackSide })); wall.scale.set(20, 14, 20); s.add(wall);
  const panel = (x, y, z, w, h, d, v) => { const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: new T.Color(v, v, v) })); m.position.set(x, y, z); m.scale.set(w, h, d); s.add(m); };
  panel(0, 6.8, 0, 9, .1, 6, 9); panel(-9.8, 1, 2, .1, 8, 4, 6); panel(9.8, 2, -3, .1, 9, 2, 9); panel(3, 1, 9.8, 5, 6, .1, 2.5); panel(-4, 2, -9.8, 2, 8, .1, 5);
  const pm = new T.PMREMGenerator(renderer), tex = pm.fromScene(s, .03).texture; pm.dispose(); return tex;
}
function base(env, fov, envI = 1) {
  const scene = new T.Scene(); scene.environment = env;
  scene.userData.envI = envI;
  return { scene, cam: new T.PerspectiveCamera(fov, 1, .05, 160) };
}
function sun(scene, color, power, pos, size) {
  const l = new T.DirectionalLight(color, power); l.position.copy(pos); l.castShadow = true;
  l.shadow.mapSize.set(...(PHONE ? [1024, 1024] : [1536, 1536])); const c = l.shadow.camera; c.left = c.bottom = -size; c.right = c.top = size; c.far = 90; l.shadow.bias = -.0006; l.shadow.normalBias = .03;
  scene.add(l); return l;
}
let GT; function glowTex() {
  if (GT) return GT;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.3, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return GT = new T.CanvasTexture(c);
}
function glow(parent, color, size, x, y, z, o = .7) {
  const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false })); s.scale.setScalar(size); s.position.set(x, y, z); parent.add(s); return s;
}
function words(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
/* superfície paramétrica f(u,v) */
function surf(nu, nv, f) {
  const p = [], ix = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...f(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
  /* fecha a costura das normais */
  const n = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu, v = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  return g;
}

const CENAS = {

/* ---------- INÍCIO: glóbulos formam um coração, viram corrente e terminam em um sinal de mais ---------- */
inicio(env, small) {
  const { scene, cam } = base(env, 38);
  const N = small ? 900 : 1300;
  const prof = [[0, .035], [.2, .04], [.42, .085], [.68, .15], [.86, .145], [.97, .08], [1, 0], [.97, -.08], [.86, -.145], [.68, -.15], [.42, -.085], [.2, -.04], [0, -.035]].map(a => new T.Vector2(a[0], a[1]));
  const geo = new T.LatheGeometry(new T.SplineCurve(prof).getPoints(small ? 8 : 10), small ? 10 : 14);
  const mat = new T.MeshStandardMaterial({ color: 0xc40d14, roughness: .27, envMapIntensity: .85 });
  
  const f = (x, y, z) => { const a = x * x + 2.25 * z * z + y * y - 1; return a * a * a - x * x * y * y * y - .1125 * z * z * y * y * y; };
  const C = [], up = V(0, 1, 0), tmpN = V(0, 0, 0);
  while (C.length < N) {
    const x = rr(-1.2, 1.2), y = rr(-1.05, 1.3), z = rr(-.72, .72); if (f(x, y, z) > 0 || f(x * 1.13, y * 1.13, z * 1.13) < 0) continue;
    const e = .01; tmpN.set(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize();
    tmpN.add(V(rr(-.35, .35), rr(-.35, .35), rr(-.35, .35))).normalize();
    const c = { h: V(x, y - .1, z).multiplyScalar(1.5), qh: new T.Quaternion().setFromUnitVectors(up, tmpN) };
    const a = rr(0, 6.283), r = Math.sqrt(rr(.35, 1)) * 2.9; c.v = V(Math.cos(a) * r, Math.sin(a) * r, 0); c.z = rr(0, 40); c.sp = rr(.8, 1.3);
    c.ax = V(rr(-1, 1), rr(-1, 1), rr(-1, 1)).normalize(); c.w = rr(.3, 1.2); c.s = small ? rr(.12, .16) : rr(.115, .15); c.d = rr(0, .18);
    let X, Y; do { X = rr(-1.5, 1.5); Y = rr(-1.5, 1.5); } while (Math.abs(X) > .52 && Math.abs(Y) > .52);
    c.m = V(X, Y, rr(-.42, .42)); c.qm = new T.Quaternion().setFromUnitVectors(up, V(rr(-.4, .4), rr(-.4, .4), 1).normalize()); C.push(c);
  }
  /* cada glóbulo leva seus três destinos; quem move é a placa de vídeo, não o processador */
  const ig = new T.InstancedBufferGeometry(); ig.index = geo.index; ig.setAttribute('position', geo.attributes.position); ig.setAttribute('normal', geo.attributes.normal); ig.instanceCount = N;
  const at = (name, size, get) => { const a = new Float32Array(N * size); C.forEach((c, i) => a.set(get(c), i * size)); ig.setAttribute(name, new T.InstancedBufferAttribute(a, size)); };
  at('aH', 4, c => [c.h.x, c.h.y, c.h.z, c.s]); at('aQ', 4, c => c.qh.toArray()); at('aV', 4, c => [c.v.x, c.v.y, c.z, c.sp]); at('aX', 4, c => [c.ax.x, c.ax.y, c.ax.z, c.w]); at('aM', 4, c => [c.m.x, c.m.y, c.m.z, c.d]); at('aR', 4, c => c.qm.toArray());
  const U = { uT: { value: 0 }, uP: { value: 0 }, uB: { value: 0 } };
  mat.onBeforeCompile = k => { Object.assign(k.uniforms, U); k.vertexShader = k.vertexShader.replace('#include <common>', `#include <common>
    attribute vec4 aH,aQ,aV,aX,aM,aR;uniform float uT,uP,uB;
    vec3 rot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
    vec4 mul(vec4 a,vec4 b){return vec4(a.w*b.xyz+b.w*a.xyz+cross(a.xyz,b.xyz),a.w*b.w-dot(a.xyz,b.xyz));}
    vec4 nl(vec4 a,vec4 b,float k){return normalize(mix(a,dot(a,b)<0.?-b:b,k));}`)
    .replace('#include <beginnormal_vertex>', `float d=aM.w,kA=smoothstep(.2+d,.42+d,uP),kB=smoothstep(.66+d*.6,.86+d*.6,uP),sp=sin(uT*.35)*.175+uP*.6,mt=sin(uT*.5)*.15-.125,ra=(uT*aX.w+aV.z)*.5;
    vec4 qs=vec4(0.,sin(sp),0.,cos(sp)),Q=mul(qs,aQ);vec3 C0=rot(qs,aH.xyz*(1.+uB*(1.-kA)*(1.+d*2.)));
    Q=nl(Q,vec4(aX.xyz*sin(ra),cos(ra)),kA);C0=mix(C0,vec3(aV.xy,-33.+mod(aV.z+uT*aV.w*1.6+uP*26.*aV.w,40.)),kA);
    Q=nl(Q,aR,kB);C0=mix(C0,rot(vec4(0.,sin(mt),0.,cos(mt)),aM.xyz),kB);float S0=aH.w*mix(1.,1.5,kA*(1.-kB));vec3 objectNormal=rot(Q,normal);`)
    .replace('#include <begin_vertex>', 'vec3 transformed=C0+rot(Q,position)*S0;'); };
  const cells = new T.Mesh(ig, mat); cells.frustumCulled = false; scene.add(cells);
  const vessel = new T.Mesh(surf(44, 60, (u, v) => { const a = u * 6.28319, z = 8 - v * 54, r = 3.7 + .3 * Math.sin(z * .8 + Math.sin(a * 2)) + .14 * Math.sin(a * 5 + z * 1.3); return [Math.cos(a) * r, Math.sin(a) * r, z]; }), phys(0x8a0a10, .42, 0, { side: T.DoubleSide, clearcoat: .6, transparent: true, envMapIntensity: .35 })); scene.add(vessel);
  scene.add(new T.HemisphereLight(0xffd9d0, 0x3a0005, 1.1));
  const key = new T.DirectionalLight(0xffffff, 2.6); key.position.set(-3, 5, 6); scene.add(key);
  const rim = new T.PointLight(0xff3b2e, 60, 20); rim.position.set(3.5, 1, -3); scene.add(rim);
  const deep = new T.PointLight(0xff6a50, 0, 40); deep.position.set(0, 0, -18); scene.add(deep);
  const halo = glow(scene, 0xff2a20, 8, 0, 0, -2.4, .5);
  scene.fog = new T.Fog(0x4a0309, 9, 34);
  const red = new T.Color(0xc40d14), white = new T.Color(0xfff4ee);
  return { scene, cam, frame(p, t) {
    const beat = Math.pow(Math.max(0, Math.sin(t * 3.4)), 12) * .06 + Math.pow(Math.max(0, Math.sin(t * 3.4 - .75)), 14) * .035;
    U.uT.value = t; U.uP.value = p; U.uB.value = beat;
    const a = ease(.3, .55, p), b = ease(.7, .92, p); mat.color.copy(red).lerp(white, b);
    vessel.material.opacity = a * (1 - b); vessel.visible = vessel.material.opacity > .01; vessel.rotation.z = t * .02;
    deep.intensity = 260 * a * (1 - b); halo.material.opacity = .5 * (1 - a * (1 - b));
    cam.position.set(0, 0, mix(7.4, 6.2, a * (1 - b))); cam.lookAt(0, 0, 0); cam.rotation.z = a * (1 - b) * .25;
  } };
},

/* ---------- CONSULTAS: estetoscópio ---------- */
consultas(env) {
  const { scene, cam } = base(env, 34), g = free(new T.Group()); scene.add(g);
  const rubber = phys(0xc8101a, .28, 0, { clearcoat: .9, clearcoatRoughness: .12 }), chrome = phys(0xe9e9ec, .13, 1), dark = phys(0x2a2829, .35, 0, { clearcoat: .5 });
  const tube = (pts, r, m, seg = 48) => put(g, new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(a => V(...a))), seg, r, 14), m);
  tube([[.98, -1.02, .02], [.7, -.62, .12], [-.1, -.5, .34], [-1.05, -.95, .22], [-1.12, -1.75, .02], [-.3, -2.05, -.12], [.28, -1.3, -.16], [.1, -.35, -.1], [0, .35, 0]], .088, rubber, 130);
  for (const s of [-1, 1]) {
    tube([[0, .3, 0], [s * .12, .58, 0], [s * .42, 1.0, .02], [s * .62, 1.42, .03]], .078, rubber);
    tube([[s * .6, 1.36, .03], [s * .72, 1.75, .04], [s * .7, 2.15, .02], [s * .42, 2.42, -.02], [s * .27, 2.46, -.02]], .042, chrome);
    put(g, new T.CapsuleGeometry(.062, .16, 8, 20), chrome, s * .625, 1.45, .03).rotation.z = s * -.3;
    const tip = put(g, new T.SphereGeometry(.105, 28, 20), dark, s * .2, 2.46, -.02); tip.scale.set(1.15, .95, .95);
  }
  put(g, new T.SphereGeometry(.13, 28, 20), rubber, 0, .32, 0).scale.set(1, 1.3, .8);
  const head = new T.Group(); head.position.set(1.12, -1.5, .06); g.add(head);
  const lathe = (pts, m, n = 96) => { const a = put(head, new T.LatheGeometry(pts.map(q => new T.Vector2(...q)), n), m); a.rotation.x = Math.PI / 2; return a; };
  lathe([[0, -.2], [.2, -.2], [.24, -.16], [.22, -.08], [.3, -.04], [.5, .02], [.54, .06], [.54, .13], [.5, .16], [.47, .165]], chrome);
  lathe([[.455, .13], [.5, .135], [.515, .16], [.5, .185], [.455, .18]], dark);
  const face = words(512, 512, (x, w, h) => {
    x.fillStyle = '#f7f4f1'; x.fillRect(0, 0, w, h); x.strokeStyle = '#d9d3cf'; x.lineWidth = 2; for (let r = 60; r < 256; r += 22) { x.beginPath(); x.arc(256, 256, r, 0, 7); x.stroke(); }
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 62px "Red Hat Display",sans-serif'; const a = x.measureText('Medic').width, b = x.measureText('Mais').width; x.textAlign = 'left'; x.fillStyle = '#3b3839'; x.fillText('Medic', 256 - (a + b) / 2, 256); x.fillStyle = '#d3121a'; x.fillText('Mais', 256 - (a + b) / 2 + a, 256);
  });
  const disc = put(head, new T.CircleGeometry(.47, 80), phys(0xffffff, .3, 0, { map: face, clearcoat: 1, clearcoatRoughness: .08 }), 0, 0, .165);
  const stem = put(head, new T.CylinderGeometry(.075, .095, .36, 28), chrome, -.07, .36, -.06); stem.rotation.z = .25;
  head.rotation.set(-.12, -.12, 0);
  const rings = [0, 1, 2, 3].map(() => { const m = new T.Mesh(new T.RingGeometry(.985, 1, 128), new T.MeshBasicMaterial({ color: RED, transparent: true, side: T.DoubleSide, depthWrite: false })); m.position.copy(head.position); m.position.z += .2; g.add(m); return m; });
  const ecg = []; for (let i = 0; i <= 480; i++) { const u = i / 480, x = (u * 5) % 1, b = (c, w, h) => h * Math.exp(-((x - c) ** 2) / (w * w)); ecg.push(V(-9 + u * 18, b(.25, .035, .12) - b(.405, .014, .14) + b(.44, .017, 1.1) - b(.475, .016, .3) + b(.66, .05, .2), 0)); }
  const line = free(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(ecg), 900, .022, 6), new T.MeshStandardMaterial({ color: RED, roughness: .3 }))); line.position.set(0, -1.5, -.75); scene.add(line); const total = line.geometry.index.count;
  const floor = new T.Mesh(new T.PlaneGeometry(40, 40), new T.ShadowMaterial({ opacity: .17 })); floor.position.z = -1.3; floor.receiveShadow = true; scene.add(floor);
  sun(scene, 0xffffff, 2.3, V(-3, 5, 8), 5); scene.add(new T.HemisphereLight(0xffffff, 0xd8c8c4, .5));
  const go = rail(cam, [[0, V(0, .2, 9.6), V(0, .12, 0)], [.5, V(-2.6, .9, 6.4), V(.1, .5, 0)], [1, V(1.35, -1.35, 3.6), V(1.1, -1.42, 0)]]);
  return { scene, cam, live: true, frame(p, t) {
    go(p); const q = 1 - ease(.5, .9, p); g.rotation.y = (Math.sin(t * .5) * .16 + ease(0, .5, p) * .5) * q; g.rotation.z = Math.sin(t * .4) * .03 * q; g.position.y = Math.sin(t * .8) * .05 * q;
    const w = ease(.62, .9, p); rings.forEach((m, i) => { const k = (t * .32 + i / 4) % 1; m.scale.setScalar(.55 + k * 1.3); m.material.opacity = w * (1 - k) * .75; });
    line.geometry.setDrawRange(0, Math.floor(total * ease(.5, .95, p) / 18) * 18);
  } };
},

/* ---------- ODONTOLOGIA: implante que se abre em partes e encaixa no sorriso ---------- */
odontologia(env, small, labels) {
  const { scene, cam } = base(env, 33);
  const enamel = phys(0xfffaf2, .16, 0, { clearcoat: 1, clearcoatRoughness: .06, sheen: .4, sheenColor: new T.Color(0xffe2cf), envMapIntensity: .85 });
  const titan = phys(0xb9bcc4, .24, 1), gold = phys(0xd9b36a, .22, 1);
  const pw = (c, e) => Math.sign(c) * Math.abs(c) ** e;
  const crownGeo = (nu, nv) => surf(nu, nv, (u, v) => {
    const a = u * 6.28319, f = Math.min(1, v * 1.02) * Math.PI, c = Math.cos(f), s = Math.sin(f);
    let x = pw(Math.cos(a), .78) * pw(s, .62), z = pw(Math.sin(a), .78) * pw(s, .62), y = pw(c, .8);
    const n = y < 0 ? mix(1, .72, (-y) ** 1.4) : mix(1, .86, y ** 2); x *= n; z *= n;
    if (y > 0) { const k = ease(.25, .95, y); let h = 0; for (const [cx, cz, hh] of [[.42, .4, .3], [-.42, .42, .27], [.43, -.4, .26], [-.43, -.4, .29]]) h += hh * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / .085); h -= .2 * Math.exp(-(x * x) / .012) * .55 + .2 * Math.exp(-(z * z) / .012) * .6 + .1 * Math.exp(-(x * x + z * z) / .05); y = y * .8 + h * k; }
    else x *= 1 - .07 * Math.exp(-(z * z) / .03) * -y;
    return [x * .98, y * .78, -z * .92];
  });
  const crownG = crownGeo(small ? 64 : 88, small ? 48 : 64), g = free(new T.Group()); scene.add(g);
  const crown = put(g, crownG, enamel);
  const post = new T.Group(); g.add(post);
  const lathe = (grp, pts, m) => put(grp, new T.LatheGeometry(pts.map(a => new T.Vector2(...a)), 72), m);
  lathe(post, [[0, .55], [.2, .55], [.24, .5], [.31, -.1], [.46, -.22], [.47, -.3], [.36, -.46], [.3, -.48], [.28, -.7], [0, -.7]], gold);
  put(post, new T.CylinderGeometry(.1, .1, .05, 6), phys(0x4a3a1c, .4, 1), 0, .555, 0);
  const screw = new T.Group(); g.add(screw);
  put(screw, surf(small ? 36 : 48, 260, (u, v) => {
    const a = u * 6.28319, y = -v * 2.15, taper = v < .06 ? mix(.0, .4, v / .06) : v > .97 ? mix(.2, 0, (v - .97) / .03) : mix(.4, .2, ((v - .06) / .91) ** 1.5);
    let th = 0; if (v > .1 && v < .96) { const q = ((v * 12 - u) % 1 + 1) % 1; th = .085 * Math.max(0, 1 - Math.abs(q - .5) * 3) * ease(.1, .16, v) * (1 - ease(.9, .96, v)); }
    const r = taper + th; return [Math.cos(a) * r, y, -Math.sin(a) * r];
  }), titan);
  /* arcada */
  const arch = free(new T.Group()); scene.add(arch); const curve = [], gum = phys(0xe2686c, .32, 0, { clearcoat: .8, clearcoatRoughness: .2 });
  const at = a => V(Math.sin(a) * 4.1, 0, Math.cos(a) * 5.2 - 5.2);
  const small2 = crownGeo(36, 28), fade = [];
  for (let i = -6; i <= 6; i++) { const q = at(i * .262); if (i) { const m = put(arch, small2, enamel, q.x, 0, q.z); m.rotation.y = i * .262; const k = mix(1, .92, Math.abs(i) / 6); m.scale.set(k * .62, k * .95, k * .66); fade.push(m); } }
  for (let i = -20; i <= 20; i++) curve.push(at(i * .086));
  const gm = put(arch, new T.TubeGeometry(new T.CatmullRomCurve3(curve), 90, .62, 18), gum, 0, -1.02, 0); gm.scale.y = 1;
  scene.add(new T.HemisphereLight(0xffffff, 0x7a0a10, .9)); sun(scene, 0xffffff, 2.4, V(-4, 7, 6), 7);
  const rim = new T.PointLight(0xffc9b8, 50, 18); rim.position.set(4, 2, -3); scene.add(rim);
  const spark = glow(scene, 0xffffff, .01, -.35, .5, .9, 1);
  const go = rail(cam, [[0, V(0, 1.6, 8.6), V(0, -.75, 0)], [.5, V(2.2, 1.2, 10.8), V(0, -.35, 0)], [.8, V(-1.2, 3.6, 9.5), V(0, -.2, -1)], [1, V(0, 5, 13.2), V(0, -.7, -1.8)]]);
  const tags = [[crown, V(.75, .1, 0)], [post, V(.45, 0, 0)], [screw, V(.4, -1, 0)]], pv = V(0, 0, 0);
  return { scene, cam, live: true, frame(p, t, w, h) {
    go(p); const o = ease(.14, .42, p) * (1 - ease(.6, .78, p)), fit = ease(.72, .95, p);
    crown.position.y = mix(.12, 1.5, o); post.position.y = mix(-.1, .12, o); screw.position.y = mix(-.62, -1.05, o);
    crown.rotation.y = 0; g.rotation.y = (t * .28 + p * 3) * (1 - fit) + Math.PI * 2 * fit * 0; g.rotation.x = .12 * (1 - fit); screw.rotation.y = -o * 5;
    const s = mix(1, .64, fit); g.scale.set(s, mix(1, .95, fit), s); g.position.y = mix(Math.sin(t * .9) * .06, -.1, fit); 
    arch.visible = fit > .001; arch.position.y = mix(-5, 0, ease(.66, .9, p)); arch.position.z = mix(-5, 0, ease(.66, .9, p));
    post.visible = screw.visible = fit < .97;
    const tw = ease(.93, 1, p) * (.6 + .4 * Math.sin(t * 3)); spark.scale.setScalar(.01 + tw * 1.3); spark.position.set(-.3, .35, .75); spark.material.rotation = t * .4;
    g.updateMatrixWorld(); cam.updateMatrixWorld();
    labels.forEach((el, i) => { pv.copy(tags[i][1]); pv.x = 0; pv.applyMatrix4(tags[i][0].matrixWorld); pv.x += [.95, .55, .5][i]; pv.project(cam); el.style.transform = `translate(${(pv.x * .5 + .5) * w}px,${(-pv.y * .5 + .5) * h}px)`; el.style.opacity = ease(.75, 1, o); });
  } };
},

/* ---------- EXAMES: corpo em pontos de luz atravessa o tomógrafo ---------- */
exames(env, small) {
  const { scene, cam } = base(env, 36);
  const P = [], K = [], add = (x, y, z, k) => { P.push(x, y, z); K.push(k); }, D = small ? .45 : .7;
  /* cone elíptico entre dois pontos: z0,x0,y0,rx0,ry0 -> z1... */
  const limb = (a, b, n, k, shell = 1) => { n *= D; for (let i = 0; i < n; i++) { const u = rnd(), f = rr(0, 6.283), r = shell ? 1 : Math.sqrt(rnd()), s = u * u * (3 - 2 * u); add(mix(a[1], b[1], u) + Math.cos(f) * mix(a[3], b[3], s) * r, mix(a[2], b[2], u) + Math.sin(f) * mix(a[4], b[4], s) * r, mix(a[0], b[0], u), k); } };
  const ball = (x, y, z, a, b, c, n, k) => { n *= D; for (let i = 0; i < n; i++) { const q = rr(-1, 1), f = rr(0, 6.283), r = Math.sqrt(1 - q * q); add(x + a * r * Math.cos(f), y + b * r * Math.sin(f), z + c * q, k); } };
  ball(0, .06, -1.72, .155, .19, .225, 3200, 0); limb([-1.54, 0, 0, .085, .09], [-1.36, 0, 0, .12, .11], 700, 0);
  limb([-1.38, 0, 0, .16, .11], [-1.2, 0, 0, .42, .19], 1800, 0); limb([-1.2, 0, 0, .42, .19], [-.85, 0, 0, .38, .22], 3200, 0); limb([-.85, 0, 0, .38, .22], [-.45, 0, 0, .3, .18], 3000, 0); limb([-.45, 0, 0, .3, .18], [-.12, 0, 0, .36, .2], 2600, 0);
  for (const s of [-1, 1]) {
    ball(s * .44, 0, -1.2, .12, .13, .14, 900, 0); limb([-1.2, s * .46, 0, .11, .11], [-.7, s * .54, -.02, .085, .085], 1700, 0); limb([-.7, s * .54, -.02, .085, .085], [-.18, s * .58, .02, .052, .048], 1400, 0); limb([-.18, s * .58, .02, .05, .03], [.04, s * .58, .03, .06, .02], 500, 0);
    limb([-.14, s * .18, 0, .19, .19], [.62, s * .19, 0, .115, .12], 3000, 0); limb([.62, s * .19, 0, .115, .12], [.9, s * .19, -.02, .12, .125], 1200, 0); limb([.9, s * .19, -.02, .12, .125], [1.5, s * .19, 0, .06, .065], 2000, 0); limb([1.5, s * .19, 0, .06, .06], [1.6, s * .19, .16, .06, .05], 600, 0);
    limb([-1.18, s * .45, 0, .032, .032], [-.7, s * .54, -.02, .028, .028], 700, 1); limb([-.68, s * .525, -.02, .016, .016], [-.2, s * .56, .02, .014, .014], 350, 1); limb([-.68, s * .56, -.02, .016, .016], [-.2, s * .6, .02, .014, .014], 350, 1);
    limb([-.08, s * .2, 0, .04, .04], [.6, s * .19, .01, .036, .036], 1000, 1); ball(s * .19, .02, .64, .055, .06, .055, 300, 1); limb([.7, s * .18, 0, .034, .034], [1.48, s * .19, 0, .024, .024], 800, 1); limb([-1.24, s * .04, .08, .018, .018], [-1.22, s * .4, .04, .018, .018], 350, 1);
    ball(s * .17, .0, -.94, .11, .12, .22, 900, 3); limb([-.2, s * .05, -.08, .09, .09], [-.06, s * .2, 0, .07, .06], 700, 1);
    for (let r = 0; r < 10; r++) { const z = -1.2 + r * .06, w = mix(.2, .31, Math.sin(Math.min(1, r / 6) * 1.57)), n = 190 * D; for (let i = 0; i < n; i++) { const f = rnd() * (r > 7 ? 2 : 2.75), e = rr(0, 6.283); add(s * Math.sin(f) * w + Math.cos(e) * .011, -Math.cos(f) * .165 + Math.sin(e) * .011, z + f * .035 + rr(-.011, .011), 1); } }
  }
  for (let i = 0; i < 24; i++) ball(0, -.12, -1.48 + i * .06, .045, .045, .021, 110, 1);
  ball(0, .07, -1.74, .13, .16, .19, 1500, 1); limb([-1.18, 0, .16, .025, .012], [-.86, 0, .18, .022, .012], 350, 1); ball(.05, .04, -.95, .085, .08, .105, 1500, 2);
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setAttribute('k', new T.Float32BufferAttribute(K, 1));
  const U = { px: { value: 1 }, beat: { value: 0 } };
  const pts = new T.Points(geo, new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `attribute float k;uniform float px,beat;varying vec4 c;void main(){vec3 q=position;if(k>1.5&&k<2.5)q=vec3(.05,.04,-.95)+(q-vec3(.05,.04,-.95))*(1.+beat*.18);vec4 w=modelMatrix*vec4(q,1.);vec4 m=viewMatrix*w;gl_Position=projectionMatrix*m;
      float done=smoothstep(.06,-.1,w.z),line=exp(-w.z*w.z/.0035);vec3 skin=vec3(.98,.88,.84),bone=vec3(1.,.97,.92),heart=vec3(1.,.1,.08);
      if(k<.5)c=vec4(skin,mix(.2,.03,done));else if(k<1.5)c=vec4(bone,.3*done);else if(k<2.5)c=vec4(heart,.7*done);else c=vec4(vec3(1.,.45,.4),.1*done);
      c.rgb=mix(c.rgb,vec3(1.,.16,.12),line);c.a=max(c.a,line*.95);gl_PointSize=px*(k<.5?1.:1.25)*(1.+line*.7)/-m.z;}`,
    fragmentShader: `varying vec4 c;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(c.rgb,c.a*smoothstep(.5,.15,d));}` })); pts.frustumCulled = false;
  const bed = free(new T.Group()); scene.add(bed); bed.add(pts); pts.position.y = .02;
  const plastic = phys(0xefeceb, .32, 0, { clearcoat: .6, clearcoatRoughness: .2, envMapIntensity: .6 }), dark = phys(0x2b2a2d, .4, .2);
  const rounded = (w, h, r) => { const s = new T.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; };
  const slab = new T.ExtrudeGeometry(rounded(.78, .055, .027), { depth: 4.1, bevelEnabled: false, curveSegments: 12 }); put(bed, slab, dark, 0, -.26, -2.05);
  const prof = [[.92, -.34], [.98, -.4], [1.1, -.43], [1.66, -.4], [1.78, -.32], [1.82, -.2], [1.82, .2], [1.78, .32], [1.66, .4], [1.1, .43], [.98, .4], [.92, .34], [.92, -.34]].map(a => new T.Vector2(...a));
  const ring = put(scene, new T.LatheGeometry(prof, 88), plastic); ring.rotation.x = Math.PI / 2;
  box(scene, plastic, 2.5, .9, .74, 0, -1.72, 0); box(scene, dark, 2.9, .12, 1, 0, -2.18, 0); box(scene, plastic, .62, 1.5, 1.5, 0, -1.12, 2.6); box(scene, dark, .8, .12, 1.7, 0, -1.9 - .28, 2.6);
  const led = new T.MeshBasicMaterial({ color: 0xff2a22 }), hoop = r => { const m = new T.Mesh(new T.TorusGeometry(r, .012, 10, 160), led); scene.add(m); return m; };
  hoop(.925); hoop(1.02).position.z = .415; hoop(1.02).position.z = -.415;
  const spin = free(new T.Group()); scene.add(spin); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, m = new T.Mesh(new T.BoxGeometry(.1, .018, .05), new T.MeshBasicMaterial({ color: new T.Color(1, .92, .88).multiplyScalar(i < 5 ? 1 : .22) })); m.position.set(Math.cos(a) * 1.18, Math.sin(a) * 1.18, .432); m.rotation.z = a; spin.add(m); }
  const fan = new T.Mesh(new T.CircleGeometry(.915, 96), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform float t;void main(){float a=atan(v.y,v.x)-t*2.4,s=pow(.5+.5*cos(a),6.),r=length(v)/.915;gl_FragColor=vec4(1.,.16,.12,(.05+.2*s)*(.35+.65*r));}' })); scene.add(fan);
  const floor = put(scene, new T.CircleGeometry(14, 64), phys(0x1d1b1e, .26, .1, { envMapIntensity: .35 }), 0, -2.24, 0); floor.rotation.x = -Math.PI / 2;
  scene.add(new T.HemisphereLight(0xffffff, 0x201a1c, .35)); sun(scene, 0xfff3ec, 1.5, V(-4, 6, 5), 5);
  const pl = new T.PointLight(0xff2a22, 14, 6); scene.add(pl); glow(scene, 0xff2a22, 5.5, 0, 0, -.6, .28); scene.fog = new T.Fog(0x161417, 8, 18);
  const go = rail(cam, [[0, V(4.6, 1.8, 6), V(0, -.25, .3)], [.5, V(-3.6, 1.9, -3.6), V(0, -.1, -.6)], [1, V(-2.1, 3.1, -4.6), V(0, -.1, -.85)]]);
  return { scene, cam, live: true, frame(p, t, w, h, dpr) {
    go(p); bed.position.z = mix(2.0, -.35, ease(0, .85, p)) + Math.sin(t * .5) * .05; spin.rotation.z = -t * 2; fan.material.uniforms.t.value = -t;
    U.px.value = h * dpr * (small ? .019 : .0165); U.beat.value = Math.pow(Math.max(0, Math.sin(t * 3.4)), 8);
  } };
},

/* ---------- A CLÍNICA: fachada e recepção modeladas a partir das fotos públicas ---------- */
clinica(env, small) {
  const { scene, cam } = base(env, 46);
  const white = phys(0xf3f0ec, .6), red = phys(0xd0101a, .34, 0, { clearcoat: .5, clearcoatRoughness: .25, envMapIntensity: .55 }), beige = phys(0xb9a68c, .92), brick = phys(0x9a4f37, .9), dark = phys(0x232124, .5), wood = phys(0x3a231a, .5), glass = phys(0x1c2428, .06, .1, { transparent: true, opacity: .62, envMapIntensity: 1.2 });
  const stone = phys(0xb7ab9b, .95), asphalt = phys(0x474442, .95), gold = phys(0xc9b07a, .55), gray = phys(0x8d8c8d, .8), floorM = phys(0xcfc2ad, .22, 0, { envMapIntensity: .5 });
  /* céu */
  const sky = new T.Mesh(new T.SphereGeometry(80, 40, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 v;uniform float t;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float b(vec2 p){float a=0.,s=.5;for(int i=0;i<4;i++){a+=s*n(p);p=p*2.03+7.;s*=.5;}return a;}
    void main(){float y=max(v.y,0.);vec3 c=mix(vec3(.46,.66,.88),vec3(.05,.17,.46),pow(y,.55));vec2 q=v.xz/(y+.22)*1.25+vec2(t*.008,0.);float k=b(q);float m=smoothstep(.5,.74,k)*smoothstep(.02,.16,y);c=mix(c,mix(vec3(.72,.76,.84),vec3(1.),smoothstep(.52,.8,k)),m);gl_FragColor=vec4(c,1.);}` })); sky.renderOrder = 5; scene.add(sky);
  box(scene, asphalt, 70, .1, 46, 0, -.05, 20);
  /* térreo */
  const facade = new T.Group(); scene.add(facade);
  for (const s of [-1, 1]) { box(facade, white, 8.6, .85, .3, s * 7.7, .42, 0); box(facade, glass, 8.6, 2.1, .06, s * 7.7, 1.9, 0); for (let i = 0; i < 4; i++) box(facade, white, .16, 3, .34, s * (3.45 + i * 2.82), 1.5, 0); box(facade, glass, 1.9, 2.95, .06, s * 2.45, 1.48, 0); box(facade, dark, .08, 2.95, .1, s * 1.5, 1.48, 0); box(facade, white, .3, 3, 12, s * 12, 1.5, -6); }
  box(facade, white, 24.3, .22, .5, 0, 3.05, .05); box(facade, white, 9.4, .24, 1.5, 0, 3.12, .75);
  box(facade, red, 24.5, 1.75, .4, 0, 4.05, .1); box(facade, red, 8.6, 2.5, .6, 0, 4.48, .35); for (let x = -12; x <= 12; x += 1.5) if (Math.abs(x) > 4.4) box(facade, phys(0x9d0b12, .5), .02, 1.75, .01, x, 4.05, .305);
  const name = (x, w, h, size, cx = w / 2) => { x.font = `800 ${size}px "Red Hat Display",sans-serif`; x.textBaseline = 'middle'; const a = x.measureText('Medic').width, b = x.measureText('Mais').width; return [cx - (a + b) / 2, a]; };
  const sign = words(1400, 420, (x, w, h) => { x.fillStyle = '#faf8f6'; x.fillRect(0, 0, w, h); const [l, a] = name(x, w, h, 230); x.fillStyle = '#3b3839'; x.fillText('Medic', l, 175); x.fillStyle = '#d0101a'; x.fillText('Mais', l + a, 175); x.fillStyle = '#3b3839'; x.textAlign = 'center'; x.font = '700 58px "Red Hat Display",sans-serif'; x.fillText('Clínica médica e odontológica', w / 2, 340); });
  box(facade, white, 4.9, 1.5, .12, 0, 4.55, .72); put(facade, new T.PlaneGeometry(4.8, 1.42), new T.MeshStandardMaterial({ map: sign, roughness: .4 }), 0, 4.55, .785);
  const side = (txt, x) => put(facade, new T.PlaneGeometry(6.4, 1), new T.MeshStandardMaterial({ map: words(1024, 160, (c, w, h) => { c.fillStyle = '#fff'; c.font = 'italic 800 104px "Red Hat Display",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, w / 2, h / 2); }), transparent: true, roughness: .5 }), x, 4.05, .315, false); side('EXAMES   DENTISTA', -8.2); side('CONSULTAS', 8.2);
  const doors = [-1, 1].map(s => free(box(facade, phys(0xbfd0d4, .03, 0, { transparent: true, opacity: .28 }), 1.45, 2.9, .05, s * .73, 1.46, .05)));
  /* prédio de cima */
  const top = new T.Group(); scene.add(top); box(top, beige, 15.6, 9.4, 8, 0, 9, -4.6); for (const s of [-1, 1]) { box(top, brick, .5, 9.5, .16, s * 7.6, 9, -.55); box(top, brick, .14, 9.2, .1, s * 3.9, 9, .4); }
  box(top, brick, 15.9, .45, .3, 0, 13.6, -.55);
  const win = new T.MeshStandardMaterial({ roughness: .35, map: words(256, 256, (x) => { x.fillStyle = '#8f4b36'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#20262b'; x.fillRect(20, 20, 216, 216); x.fillStyle = '#3c4850'; x.fillRect(26, 26, 98, 204); x.strokeStyle = '#0c0c0d'; x.lineWidth = 7; for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo(20 + i * 36, 20); x.lineTo(20 + i * 36, 236); x.stroke(); } x.beginPath(); x.moveTo(20, 90); x.lineTo(236, 90); x.moveTo(20, 170); x.lineTo(236, 170); x.stroke(); }) });
  const rail2 = new T.MeshStandardMaterial({ transparent: true, side: T.DoubleSide, map: words(512, 160, x => { x.strokeStyle = '#151314'; x.lineWidth = 7; for (let i = 0; i <= 16; i++) { x.beginPath(); x.moveTo(4 + i * 31.5, 0); x.lineTo(4 + i * 31.5, 160); x.stroke(); } x.lineWidth = 12; x.beginPath(); x.moveTo(0, 6); x.lineTo(512, 6); x.moveTo(0, 150); x.lineTo(512, 150); x.stroke(); }) });
  for (let f = 0; f < 3; f++) { const y = 6.9 + f * 2.75; for (const x of [-6.2, -1.25, 1.25, 6.2]) put(top, new T.PlaneGeometry(1.3, 1.25), win, x, y + .2, -.585, false);
    for (const s of [-1, 1]) { box(top, dark, 2.9, 2.1, .05, s * 3.9, y, -.6); box(top, beige, 3.1, .18, 1.2, s * 3.9, y - 1.12, 0); for (const k of [-.78, .78]) { const r = put(top, new T.PlaneGeometry(1.5, .85), rail2, s * 3.9 + k, y - .58, .56, false); } } }
  for (const s of [-1, 1]) { const sh = new T.Shape(); sh.moveTo(-1.75, 0); sh.lineTo(0, .75); sh.lineTo(1.75, 0); put(top, new T.ExtrudeGeometry(sh, { depth: 1.3, bevelEnabled: false }), beige, s * 3.9, 13.4, -.7); }
  /* jardim */
  box(scene, stone, 11, .7, .35, 0, .35, 15.2); box(scene, stone, .35, .7, 5, -5.4, .35, 12.8); box(scene, stone, .35, .7, 5, 5.4, .35, 12.8); const soil = put(scene, new T.SphereGeometry(1, 40, 20, 0, 6.3, 0, 1.57), phys(0x4b2a1c, 1), 0, .35, 12.8); soil.scale.set(5.1, .55, 2.3);
  const blade = new T.ConeGeometry(.05, 1, 4); blade.translate(0, .5, 0); const NB = small ? 320 : 560, leaves = new T.InstancedMesh(blade, phys(0x7f9468, .7), NB), O = new T.Object3D(), tufts = [[0, 12.6, 1.45]]; for (let i = 0; i < 13; i++) tufts.push([rr(-4.5, 4.5), rr(11.4, 14.2), rr(.55, .95)]);
  const lc = new T.Color(); for (let i = 0; i < NB; i++) { const q = tufts[i % tufts.length]; O.position.set(q[0], .75, q[1]); O.rotation.set(rr(.1, 1.25), rr(0, 6.283), 0, 'YXZ'); O.scale.set(1, q[2] * rr(.8, 1.3), 1); O.updateMatrix(); leaves.setMatrixAt(i, O.matrix); leaves.setColorAt(i, lc.setHSL(rr(.2, .28), rr(.18, .4), rr(.35, .62))); } leaves.castShadow = true; scene.add(leaves);
  const fl = new T.InstancedMesh(new T.IcosahedronGeometry(.085, 0), phys(0xd81b72, .6), 130); for (let i = 0; i < 130; i++) { O.position.set(rr(-4.6, 4.6), rr(.85, 1.1), rr(11.1, 14.5)); O.rotation.set(0, 0, 0); O.scale.setScalar(rr(.7, 1.4)); O.updateMatrix(); fl.setMatrixAt(i, O.matrix); } scene.add(fl);
  for (const s of [-1, 1]) { put(scene, new T.LatheGeometry([[0, 0], [.22, 0], [.36, .45], [.3, .85], [.24, .95]].map(a => new T.Vector2(...a)), 32), phys(0x2c6f74, .3, 0, { clearcoat: .8 }), s * 2.3, 0, 1.5); const b = put(scene, new T.IcosahedronGeometry(.42, 2), phys(0x6f8a3c, .9), s * 2.3, 1.3, 1.5); b.scale.y = 1.2; }
  /* interior */
  const inn = new T.Group(); scene.add(inn); box(inn, floorM, 24, .06, 12, 0, .0, -6); box(inn, white, 24, .16, 12, 0, 3.1, -6.05); box(inn, gray, 24, 3.1, .15, 0, 1.55, -11.6); box(inn, gold, 6.6, 3.05, .08, 0, 1.55, -11.48);
  box(inn, white, 1.5, 3.1, .5, -4.2, 1.55, -11.2); box(inn, white, 1.5, 3.1, .5, 4.2, 1.55, -11.2);
  const lamp = new T.MeshBasicMaterial({ color: 0xfffaf0 }); for (const x of [-6, -2, 2, 6]) for (const z of [-2.5, -5.5, -8.5]) { const m = new T.Mesh(new T.BoxGeometry(.9, .03, .9), lamp); m.position.set(x, 3.01, z); inn.add(m); }
  const desk = new T.Group(); desk.position.set(0, 0, -8); inn.add(desk); box(desk, white, 5.4, .16, 1.1, 0, 1.2, 0); box(desk, white, 5.4, .2, .9, 0, .1, 0); for (const s of [-1, 1]) box(desk, white, .22, 1.2, 1, s * 2.59, .6, 0); for (let i = 0; i < 41; i++) box(desk, wood, .105, .9, .06 + (i % 3) * .025, -2.4 + i * .12, .66, .34);
  const let3 = words(1400, 300, (x, w, h) => { const [l, a] = name(x, w, h, 230); x.fillStyle = '#fff'; x.fillText('Medic', l, 120); x.fillText('Mais', l + a, 120); x.textAlign = 'center'; x.font = '700 56px "Red Hat Display",sans-serif'; x.fillText('Clínica médica e odontológica', w / 2, 262); });
  put(desk, new T.PlaneGeometry(3, .643), new T.MeshBasicMaterial({ map: let3, transparent: true }), 0, .67, .47, false);
  for (const x of [-1.3, 1.1]) { box(desk, dark, .62, .38, .03, x, 1.62, -.1).rotation.y = .2; box(desk, dark, .08, .2, .08, x, 1.36, -.1); }
  const pot = (x, z) => { box(inn, white, .5, .6, .5, x, .3, z); for (let i = 0; i < 16; i++) { const l = put(inn, blade, phys(0x4c7a3a, .7), x, .6, z); l.rotation.set(rr(.1, .8), rr(0, 6.3), 0, 'YXZ'); l.scale.set(1.8, rr(.7, 1.2), 1.8); } }; pot(-3.3, -8.2); pot(3.4, -8.2);
  const seat = new T.BoxGeometry(.52, .06, .5), back = new T.BoxGeometry(.52, .5, .05), leg = phys(0xc7c7ca, .25, 1);
  for (const s of [-1, 1]) for (const z of [-3.2, -5]) for (let i = 0; i < 4; i++) { const x = s * (3.4 + i * .62); put(inn, seat, red, x, .48, z); const b = put(inn, back, red, x, .82, z - .26); b.rotation.x = -.12; if (i % 2 == 0) { box(inn, leg, .05, .45, .4, x, .23, z); } }
  scene.add(new T.HemisphereLight(0xdfeaff, 0x8a7a68, .75)); sun(scene, 0xfff1dc, 3.3, V(-14, 22, 24), 22);
  const il = [[0, -3.6], [0, -7.4]].map(a => { const l = new T.PointLight(0xfff2e0, 24, 15, 1.6); l.position.set(a[0], 2.7, a[1]); scene.add(l); return l; });
  const go = rail(cam, [[0, V(-5.5, 1.5, 21.5), V(-.6, 5.2, 0)], [.4, V(0, 1.9, 13), V(0, 3.1, 0)], [.5, V(0, 1.8, 9), V(0, 2.5, 0)], [.64, V(0, 1.65, 1.2), V(0, 1.4, -8)], [1, V(-.9, 1.6, -2.4), V(0, 1.15, -8)]]);
  return { scene, cam, frame(p, t) {
    go(p); sky.material.uniforms.t.value = t; const o = ease(.34, .52, p); doors.forEach((d, i) => d.position.x = (i ? 1 : -1) * mix(.73, 2.15, o)); cam.position.y += Math.sin(t * .7) * .03; cam.position.x += Math.sin(t * .23) * .12 * (1 - p);
  } };
},

/* ---------- CONTATO: maquete noturna da região ---------- */
contato(env, small) {
  const { scene, cam } = base(env, 34);
  const O = new T.Object3D(), c = new T.Color(), ground = put(scene, new T.PlaneGeometry(120, 120), phys(0x2a2022, .85, 0, { envMapIntensity: .15 })); ground.rotation.x = -Math.PI / 2;
  const road = phys(0x4b4143, .8, 0, { envMapIntensity: .2 }); box(scene, road, 120, .03, 2, 0, .015, 2.6); const houses = [], trees = [], lots = [];
  for (let col = -9; col <= 9; col++) { const x = col * 3.5; box(scene, road, .75, .024, 60, x, .012, -18 + (col % 2) * .4); box(scene, road, .75, .024, 40, x + .8, .012, 23);
    for (const [z0, z1] of [[-30, .6], [4.4, 30]]) for (let z = z0; z < z1; z += .92) for (const s of [-1, 1]) { const X = x + (z0 > 0 ? .8 : 0) + s * rr(1.02, 1.14); if (Math.hypot(X, z + .5) < 3.1) continue; if (rnd() < .07) { trees.push([X, z]); continue; } houses.push([X, z, rr(1.0, 1.2), rr(.28, .72), rr(.74, .86)]); } }
  const H = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), phys(0xffffff, .82, 0, { envMapIntensity: .25 }), houses.length), W = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: 0xffc98a }), houses.length);
  houses.forEach((h, i) => { O.rotation.set(0, 0, 0); O.position.set(h[0], h[3] / 2, h[1]); O.scale.set(h[2], h[3], h[4]); O.updateMatrix(); H.setMatrixAt(i, O.matrix); H.setColorAt(i, c.set(rnd() < .28 ? 0x9c5a48 : 0xb5a9a6).multiplyScalar(rr(.6, 1.05))); const on = rnd() < .4; O.position.set(h[0] + rr(-.25, .25), h[3] * .5, h[1] + h[4] / 2 + .006); O.scale.set(on ? .2 : .0001, on ? .14 : .0001, 1); O.updateMatrix(); W.setMatrixAt(i, O.matrix); }); H.castShadow = H.receiveShadow = true; scene.add(H, W);
  for (let i = 0; i < 70; i++) trees.push([rr(-34, 34), rnd() < .5 ? rr(1.2, 1.45) : rr(3.75, 4.0)]);
  const Tr = new T.InstancedMesh(new T.IcosahedronGeometry(.3, 1), phys(0x4c6b45, .95, 0, { envMapIntensity: .2 }), trees.length); trees.forEach((q, i) => { O.position.set(q[0], rr(.32, .5), q[1]); O.scale.setScalar(rr(.7, 1.4)); O.rotation.set(rr(0, 3), rr(0, 3), 0); O.updateMatrix(); Tr.setMatrixAt(i, O.matrix); }); Tr.castShadow = true; scene.add(Tr);
  /* clínica em miniatura */
  const k = new T.Group(); scene.add(k); const red = phys(0xe0141d, .4, 0, { emissive: 0xb00810, emissiveIntensity: .7 }), beige = phys(0xc7b496, .9), w = phys(0xffffff, .6, 0, { emissive: 0xfff0dc, emissiveIntensity: .25 });
  box(k, w, 3.7, .42, 1.7, 0, .21, -.4); box(k, red, 3.8, .34, 1.8, 0, .56, -.4); box(k, red, 1.3, .5, .12, 0, .62, .52); box(k, beige, 2.4, 1.5, 1.2, 0, 1.46, -.6); box(k, phys(0xa05038, .9), 2.5, .08, 1.28, 0, 2.23, -.6);
  for (let f = 0; f < 3; f++) for (let i = 0; i < 6; i++) { const m = new T.Mesh(new T.PlaneGeometry(.2, .22), new T.MeshBasicMaterial({ color: (f * 5 + i * 3) % 4 ? 0x3b2f2c : 0xffcf94 })); m.position.set(-1 + i * .4, 1 + f * .45, .006); k.add(m); }
  const label = put(k, new T.PlaneGeometry(1.1, .33), new T.MeshBasicMaterial({ map: words(700, 210, (x, ww, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, ww, h); x.font = '800 130px "Red Hat Display",sans-serif'; x.textBaseline = 'middle'; const a = x.measureText('Medic').width, b = x.measureText('Mais').width, l = (ww - a - b) / 2; x.fillStyle = '#3b3839'; x.fillText('Medic', l, 110); x.fillStyle = '#d0101a'; x.fillText('Mais', l + a, 110); }) }), 0, .64, .585, false);
  const pin = free(new T.Group()); scene.add(pin); const pm = phys(0xe8141e, .2, 0, { clearcoat: 1, emissive: 0x8a0008, emissiveIntensity: .6 });
  put(pin, new T.LatheGeometry(new T.SplineCurve([[0, 0], [.1, .25], [.42, .85], [.52, 1.2], [.42, 1.55], [.2, 1.72], [0, 1.75]].map(a => new T.Vector2(...a))).getPoints(28), 36), pm); put(pin, new T.SphereGeometry(.2, 32, 24), phys(0xffffff, .3, 0, { emissive: 0xffffff, emissiveIntensity: .5 }), 0, 1.2, .38);
  const beam = new T.Mesh(new T.CylinderGeometry(.5, 1.5, 14, 48, 1, true), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;void main(){gl_FragColor=vec4(1.,.12,.1,.2*pow(1.-v.y,1.6));}' })); beam.position.set(0, 7, -.4); scene.add(beam);
  const rings = [0, 1, 2].map(() => { const m = free(new T.Mesh(new T.RingGeometry(.97, 1, 96), new T.MeshBasicMaterial({ color: 0xff2a22, transparent: true, depthWrite: false, side: T.DoubleSide }))); m.rotation.x = -Math.PI / 2; m.position.y = .06; scene.add(m); return m; });
  const cars = []; for (let i = 0; i < (small ? 7 : 12); i++) { const g = free(new T.Group()), d = i % 2 ? 1 : -1; const b = box(g, phys([0xd8d4d2, 0x8f2a2a, 0x58606b, 0xf1efed][i % 4], .3, .3), .46, .13, .2, 0, .11, 0); box(g, phys(0x1b1b1e, .2), .24, .1, .18, -.02 * d, .21, 0); const hl = new T.Mesh(new T.BoxGeometry(.01, .04, .15), new T.MeshBasicMaterial({ color: 0xfff3d8 })); hl.position.set(.235 * d, .12, 0); g.add(hl); const tl = new T.Mesh(new T.BoxGeometry(.01, .04, .15), new T.MeshBasicMaterial({ color: 0xff2010 })); tl.position.set(-.235 * d, .12, 0); g.add(tl); glow(g, 0xffe6b8, .9, .5 * d, .12, 0, .4); g.position.z = 2.6 + d * .42; scene.add(g); cars.push([g, d, rr(-34, 34), rr(1.6, 2.6)]); }
  const pl = new T.PointLight(0xffb090, 9, 12); pl.position.set(0, 3, 2.2); scene.add(pl); for (let i = -4; i <= 4; i++) { const l = glow(scene, 0xffc890, 1.5, i * 3.5 + 1.7, .75, 3.75, .35); }
  scene.add(new T.HemisphereLight(0xffb9a8, 0x201014, .9)); sun(scene, 0xffc2a0, 1.5, V(-12, 12, 8), 18); scene.fog = new T.Fog(0x2b1014, 20, 46);
  return { scene, cam, frame(p, t) {
    const a = mix(-.7, .55, ease(0, 1, p)) + Math.sin(t * .12) * .08, d = mix(21, 9.5, ease(0, .95, p)), y = mix(13, 3.6, ease(0, .95, p)); cam.position.set(Math.sin(a) * d, y, Math.cos(a) * d); cam.lookAt(0, mix(.6, 1.9, p), 0);
    pin.position.set(0, 2.75 + Math.abs(Math.sin(t * 1.6)) * .35, -.5); pin.rotation.y = a; rings.forEach((m, i) => { const q = (t * .25 + i / 3) % 1; m.scale.setScalar(2 + q * 4); m.material.opacity = (1 - q) * .8; });
    for (const q of cars) q[0].position.x = ((q[2] + t * q[3] * q[1] + 34) % 68 + 68) % 68 - 34;
  } };
}
};
window.CENAS_OK = true;
