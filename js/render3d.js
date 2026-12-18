// 3D renderer (Three.js). Turns the level's tile map and entities into a low-poly world.
// One tile = one world unit. Game positions are in pixels (16 per tile): x -> X, y -> Z.
(() => {
  const T = 16, THREE = window.THREE;
  const canvas = document.getElementById('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, .1, 120);
  let scene, sun, water, playerM, player2M = null, meshes = new Map(), shotPool = [], marker, clouds = [], size = '';
  const rnd = (x, y, s) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };
  const mat = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 1, flatShading: true }, o));

  function fit() {
    const w = canvas.clientWidth, h = canvas.clientHeight, key = w + 'x' + h;
    if (key === size || !w) return; size = key;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setSize(w, h, false);
  }

  // Many identical shapes drawn as one instanced mesh.
  function instanced(geo, list, o) {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(geo, mat(0xffffff, o), list.length), d = new THREE.Object3D(), c = new THREE.Color();
    list.forEach((b, i) => {
      d.position.set(b.x, b.y, b.z); d.scale.set(b.sx || 1, b.sy || 1, b.sz || 1); d.rotation.set(0, b.ry || 0, 0); d.updateMatrix();
      m.setMatrixAt(i, d.matrix); m.setColorAt(i, c.set(b.c));
    });
    m.castShadow = m.receiveShadow = true; scene.add(m); return m;
  }
  const shade = (hex, k) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return c.getHex(); };

  function person(look) {
    const G = new THREE.Group(), box = (w, h, d, col, x, y, z, parent) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(col)); m.position.set(x, y, z); m.castShadow = true; (parent || G).add(m); return m;
    };
    const limb = (x, y, col, len) => { const p = new THREE.Group(); p.position.set(x, y, 0); G.add(p); box(.13, len, .14, col, 0, -len / 2, 0, p); return p; };
    const skin = look.skin || '#e8b98a', pants = look.pants || '#3a3a4a';
    G.legs = [limb(-.09, .42, pants, .42), limb(.09, .42, pants, .42)];
    box(.36, .42, .22, look.coat, 0, .63, 0); box(.08, .42, .23, look.trim || look.coat, 0, .63, 0);
    G.arms = [limb(-.25, .82, look.coat, .38), limb(.25, .82, look.coat, .38)];
    box(.24, .24, .24, skin, 0, .97, 0);
    box(.3, .08, .3, look.hat || '#3a2a1a', 0, 1.12, 0); box(.4, .03, .4, look.hat || '#3a2a1a', 0, 1.08, 0);
    box(.04, .04, .02, '#222', -.06, .99, .125); box(.04, .04, .02, '#222', .06, .99, .125);
    G.flag = new THREE.Group(); box(.03, .9, .03, '#c8b8a0', .3, .9, 0, G.flag); box(.34, .22, .02, '#ffffff', .48, 1.22, 0, G.flag); G.flag.visible = false; G.add(G.flag);
    G.walk = 0; G.last = null;
    return G;
  }
  function animate(G, x, z, faceX, faceZ) {
    const moved = G.last ? Math.hypot(x - G.last.x, z - G.last.z) : 0;
    if (moved > .002) { G.walk += moved * 9; if (faceX === undefined) { faceX = x - G.last.x; faceZ = z - G.last.z; } }
    else G.walk *= .8;
    const s = moved > .002 ? Math.sin(G.walk) * .7 : 0;
    G.legs[0].rotation.x = s; G.legs[1].rotation.x = -s; G.arms[0].rotation.x = -s * .8; G.arms[1].rotation.x = s * .8;
    if (faceX || faceZ) { const want = Math.atan2(faceX, faceZ); let d = want - G.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); G.rotation.y += d * .25; }
    G.position.set(x, Math.abs(Math.sin(G.walk)) * .04 * (moved > .002 ? 1 : 0), z); G.last = { x, z };
  }

  function build(L, map, ents) {
    const th = Object.assign({ sky: 0x9fd0ef, grass: 0x5a9a44, dirt: 0xa58454, road: 0xc0aa80, floor: 0x9a8466, wall: 0x7a5a3c, leaf: 0x2f7332, sand: 0xd9c48e, snow: 0xf2f4f8, paved: 0x8c8e92, mud: 0x6e5a40, house: 0xb9a48a, roof: 0x7a3f32, rock: 0x8c8c86, water: 0x3f86c4, sun: 0xfff2d6 }, L.theme);
    scene = new THREE.Scene(); scene.background = new THREE.Color(th.sky); scene.fog = new THREE.Fog(th.sky, 20, 48);
    meshes = new Map(); shotPool = []; clouds = []; player2M = null; markPool = { lamp: [], rope: [], beacon: [], ring: [] };
    scene.add(new THREE.HemisphereLight(0xdfeeff, 0x566a3a, .6));
    sun = new THREE.DirectionalLight(th.sun, 1.05); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 }); sun.shadow.bias = -.0005;
    scene.add(sun, sun.target);

    const h = map.length, w = map[0].length, blocks = [], trunks = [], leaves = [], tufts = [];
    for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
      const ch = map[ty][tx], x = tx + .5, z = ty + .5, r = rnd(tx, ty, 1), r2 = rnd(tx, ty, 2);
      const ground = (c, top) => blocks.push({ x, y: top - .5, z, c: shade(c, .92 + r * .16) });
      if (ch === '~' || ch === 'B') ground(0xb9a878, -.45); else if (ch === ',') ground(th.dirt, -.03); else if (ch === '=') ground(th.road, -.02);
      else if (ch === '_') ground(th.floor, 0); else if (ch === 's') ground(th.sand, 0); else if (ch === 'w') ground(th.snow, .03); else if (ch === 'P') ground(th.paved, 0);
      else if (ch === 'M') ground(th.mud, -.04); else ground(th.grass, 0);
      if (ch === 'B') { blocks.push({ x, y: .02, z, sy: .08, c: 0x8a6238 }); const wat = (dx, dy) => (map[ty + dy] || [])[tx + dx] === '~';   // rails only on the sides that face water
        for (const s of [-1, 1]) { if (wat(s, 0)) blocks.push({ x: x + s * .46, y: .3, z, sx: .06, sy: .5, c: 0x6e4c2a }); if (wat(0, s)) blocks.push({ x, y: .3, z: z + s * .46, sz: .06, sy: .5, c: 0x6e4c2a }); } }
      if (ch === '#') blocks.push({ x, y: .9, z, sy: 1.8, c: shade(th.wall, .9 + r * .2) });
      if (ch === 'F') { for (const s of [-.4, .4]) blocks.push({ x: x + s, y: .3, z, sx: .09, sy: .6, sz: .09, c: 0x6e5234 }); for (const y of [.25, .48]) blocks.push({ x, y, z, sy: .07, sz: .05, c: 0x8a6a44 }); }
      if (ch === 'T') {
        const s = .8 + r * .7, ox = (r2 - .5) * .3, oz = (r - .5) * .3;
        trunks.push({ x: x + ox, y: .45 * s, z: z + oz, sx: s, sy: s, sz: s, c: 0x5a3c22 });
        leaves.push({ x: x + ox, y: 1.5 * s, z: z + oz, sx: s, sy: s, sz: s, ry: r * 6, c: shade(th.leaf, .8 + r2 * .4) });
        leaves.push({ x: x + ox, y: 2.2 * s, z: z + oz, sx: s * .7, sy: s * .8, sz: s * .7, ry: r2 * 6, c: shade(th.leaf, .95 + r * .3) });
      }
      if (ch === 'A') {
        const tent = new THREE.Mesh(new THREE.ConeGeometry(.75, 1.1, 4), mat(0xe6dcc0)); tent.position.set(x, .55, z); tent.rotation.y = Math.PI / 4; tent.castShadow = true; scene.add(tent);
        const door = new THREE.Mesh(new THREE.BoxGeometry(.22, .5, .05), mat(0x4a3a2a)); door.position.set(x, .25, z + .42); scene.add(door);
      }
      if (ch === 'H') { blocks.push({ x, y: .85, z, sy: 1.7, c: shade(th.house, .92 + r * .16) }); blocks.push({ x, y: 1.8, z, sx: 1.06, sy: .22, sz: 1.06, c: th.roof }); }
      if (ch === 'R') blocks.push({ x: x + (r - .5) * .2, y: .25, z, sx: .6 + r * .35, sy: .5 + r2 * .4, sz: .6 + r2 * .3, ry: r * 3, c: shade(th.rock, .85 + r * .3) });
      if (ch === 'C') { blocks.push({ x, y: .33, z, sx: .66, sy: .66, sz: .66, ry: (r - .5) * .5, c: 0x9a7444 }); blocks.push({ x, y: .68, z, sx: .7, sy: .05, sz: .7, ry: (r - .5) * .5, c: 0x7a5a34 }); }
      if (ch === 'S') { blocks.push({ x, y: .14, z, sy: .28, sz: .6, c: 0xb8a67a }); blocks.push({ x, y: .4, z, sx: .9, sy: .24, sz: .5, c: 0xa89668 }); }
      if (ch === 'J') {
        trunks.push({ x, y: 1.1, z, sx: .6, sy: 2.4, sz: .6, c: 0x7a6040 });
        leaves.push({ x, y: 2.35, z, sx: 1.5, sy: .3, sz: 1.5, ry: r * 6, c: shade(th.leaf, 1 + r2 * .3) });
        leaves.push({ x, y: 2.55, z, sx: .9, sy: .35, sz: .9, ry: r2 * 6, c: shade(th.leaf, 1.2) });
      }
      if (ch === '.' && r > .55) tufts.push({ x: x + (r2 - .5) * .7, y: .06, z: z + (r - .75) * 1.2, sx: .05, sy: .14, sz: .05, c: r2 > .85 ? 0xf0dc50 : shade(th.grass, 1.25) });
      if (ch === '.' && r < .04) tufts.push({ x, y: .08, z, sx: .3, sy: .18, sz: .25, ry: r2 * 3, c: 0x8c8c86 });
    }
    instanced(new THREE.BoxGeometry(1, 1, 1), blocks);
    instanced(new THREE.BoxGeometry(1, 1, 1), tufts);
    instanced(new THREE.CylinderGeometry(.1, .16, .9, 6), trunks);
    instanced(new THREE.ConeGeometry(.75, 1.5, 7), leaves);
    const far = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), mat(shade(th.grass, .85))); far.rotation.x = -Math.PI / 2; far.position.set(w / 2, -.5, h / 2); scene.add(far);
    water = new THREE.Mesh(new THREE.PlaneGeometry(w, h, w, h), mat(th.water, { transparent: true, opacity: .78, roughness: .25, metalness: .1 }));
    water.rotation.x = -Math.PI / 2; water.position.set(w / 2, -.14, h / 2); water.receiveShadow = true; scene.add(water);
    for (let i = 0; i < 7; i++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(3 + rnd(i, 1, 5) * 3, .5, 1.6 + rnd(i, 2, 5) * 1.5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .85, fog: false }));
      c.position.set(rnd(i, 3, 5) * (w + 20) - 10, 11 + rnd(i, 4, 5) * 3, rnd(i, 5, 5) * h - 6); scene.add(c); clouds.push(c);
    }

    playerM = person(L.player); scene.add(playerM);
    for (const e of ents) {
      let m;
      if (e.kind === 'npc' || e.kind === 'enemy') m = person(e.look);
      else if (e.kind === 'item') { m = new THREE.Mesh(new THREE.OctahedronGeometry(.22), mat(0xffd24a, { emissive: 0x7a5a00, roughness: .3, metalness: .6 })); m.castShadow = true; }
      else if (e.kind === 'barrier') { m = new THREE.Group(); for (const y of [.3, .65]) { const b = new THREE.Mesh(new THREE.BoxGeometry(1, .12, .1), mat(e.needs ? 0x2d3a6a : 0x6e5234)); b.position.y = y; b.castShadow = true; m.add(b); } const k = new THREE.Mesh(new THREE.BoxGeometry(.2, .25, .14), mat(0xcc3333)); k.position.y = .48; m.add(k); m.rotation.y = Math.PI / 2; }
      else if (e.kind === 'exit') { m = new THREE.Mesh(new THREE.TorusGeometry(.4, .07, 8, 20), mat(0xffffff, { emissive: 0xffd76a })); }
      if (m) { m.position.set(e.x / T, 0, e.y / T); scene.add(m); meshes.set(e, m); }
    }
    marker = new THREE.Mesh(new THREE.ConeGeometry(.1, .22, 4), mat(0xffd76a, { emissive: 0x806000 })); marker.rotation.x = Math.PI; scene.add(marker);
    camera.position.set(0, -100, 0);
  }

  // Gear marks (engine.js): lanterns, a rope, a waypoint beacon and the Spyglass rings. A small pool of meshes is reused, one per kind.
  let markPool = { lamp: [], rope: [], beacon: [], ring: [] };
  function markMesh(type) {
    if (type === 'lamp') { const g = new THREE.Group(), post = new THREE.Mesh(new THREE.CylinderGeometry(.04, .05, .5, 6), mat(0x4a3a2a)), bulb = new THREE.Mesh(new THREE.SphereGeometry(.14, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe9a0 }));
      post.position.y = .25; bulb.position.y = .6; const halo = new THREE.Mesh(new THREE.CircleGeometry(1.4, 24), new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: .22, depthWrite: false })); halo.rotation.x = -Math.PI / 2; halo.position.y = .04; g.add(post, bulb, halo); return g; }
    if (type === 'rope') return new THREE.Mesh(new THREE.BoxGeometry(1, .04, .05), mat(0xc8a064));
    if (type === 'beacon') { const g = new THREE.Group(), c = new THREE.Mesh(new THREE.ConeGeometry(.16, .9, 6), new THREE.MeshBasicMaterial({ color: 0x4aa8ff })); c.position.y = .45; g.add(c); return g; }
    const r = new THREE.Mesh(new THREE.RingGeometry(.96, 1, 48), new THREE.MeshBasicMaterial({ color: 0xff6a5a, transparent: true, opacity: .8, side: THREE.DoubleSide })); r.rotation.x = -Math.PI / 2; r.position.y = .05; return r;
  }
  function drawMarks(marks, t) {
    const used = { lamp: 0, rope: 0, beacon: 0, ring: 0 };
    for (const k of marks) {
      const pool = markPool[k.type]; if (!pool) continue;
      let m = pool[used[k.type]++]; if (!m) { m = markMesh(k.type); scene.add(m); pool.push(m); }
      m.visible = true;
      if (k.type === 'rope') { const dx = (k.x2 - k.x) / T, dz = (k.y2 - k.y) / T, len = Math.hypot(dx, dz); m.scale.x = len; m.position.set((k.x + k.x2) / 2 / T, .3, (k.y + k.y2) / 2 / T); m.rotation.y = -Math.atan2(dz, dx); }
      else if (k.type === 'ring') { const r = k.r / T; m.scale.set(r, r, 1); m.position.set(k.x / T, .05, k.y / T); }
      else { m.position.set(k.x / T, k.type === 'beacon' ? Math.sin(t * 3) * .05 : 0, k.y / T); if (k.type === 'lamp') m.children[2].material.opacity = .16 + Math.sin(t * 5) * .04; }
    }
    for (const type in markPool) for (let i = used[type]; i < markPool[type].length; i++) markPool[type][i].visible = false;
  }
  function setLook(look) { if (!scene || !playerM) return; scene.remove(playerM); playerM = person(look); scene.add(playerM); }

  function draw(st) {
    if (!scene) return;
    fit();
    const { P, ents, shots, flags, frame } = st, px = P.x / T, pz = P.y / T, t = frame / 60, fx = (st.focus || P).x / T, fz = (st.focus || P).y / T;
    animate(playerM, px, pz, P.dx, P.dy); if (P.hop) playerM.position.y += Math.sin(Math.min(1, P.hop.t / 14) * Math.PI) * .45; playerM.visible = !(P.inv > 0 && (frame >> 2) % 2);
    // Player 2 (co-op): the same model in another coat, built when it joins and removed when it leaves.
    const P2 = st.P2;
    if (P2 && !player2M) { player2M = person(P2.look); scene.add(player2M); }
    if (!P2 && player2M) { scene.remove(player2M); player2M = null; }
    if (P2) { animate(player2M, P2.x / T, P2.y / T, P2.dx, P2.dy); if (P2.hop) player2M.position.y += Math.sin(Math.min(1, P2.hop.t / 14) * Math.PI) * .45; player2M.visible = P2.out === 0 && !(P2.inv > 0 && (frame >> 2) % 2); }
    for (const [e, m] of meshes) {
      if (!ents.includes(e)) { scene.remove(m); meshes.delete(e); continue; }
      m.visible = !e.appears || !!flags[e.appears]; if (!m.visible) continue;
      if (e.kind === 'enemy') { animate(m, e.x / T, e.y / T); m.flag.visible = e.state === 'flee'; if (window.Arms) Arms.pose(e, m); }   // weapons: cartoon exit, sleeper's tilt
      else if (e.kind === 'npc') { if (st.near === e) animate(m, e.x / T, e.y / T, px - e.x / T, pz - e.y / T); }
      else if (e.kind === 'item') { m.visible = !flags[e.flag]; m.rotation.y = t * 2; m.position.y = .5 + Math.sin(t * 3) * .08; }
      else if (e.kind === 'barrier') m.visible = !(flags[e.requires] || e.open);
      else if (e.kind === 'exit') { m.rotation.y = t * 1.5; m.position.y = .6; }
    }
    marker.visible = !!st.near && st.near.kind === 'npc';
    if (marker.visible) marker.position.set(st.near.x / T, 1.5 + Math.sin(t * 4) * .05, st.near.y / T);
    while (shotPool.length < shots.length) { const s = new THREE.Mesh(new THREE.SphereGeometry(.2, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe066 })); s.castShadow = true; scene.add(s); shotPool.push(s); }
    shotPool.forEach((s, i) => { s.visible = i < shots.length; if (s.visible) { s.position.set(shots[i].x / T, .6, shots[i].y / T + .25); if (st.pulse) s.material.color.setHex(st.pulse); } });
    drawMarks(st.marks || [], t);

    const pos = water.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 1.7 + t * 1.6) * .03 + Math.cos(pos.getY(i) * 2.1 + t * 1.2) * .03);
    pos.needsUpdate = true;
    for (const c of clouds) { c.position.x += .004; if (c.position.x > 60) c.position.x = -20; }

    const want = new THREE.Vector3(fx, 7.2, fz + 7.6);
    if (camera.position.y < 0) camera.position.copy(want); else camera.position.lerp(want, .08);
    camera.lookAt(camera.position.x, .6, camera.position.z - 7.2);
    sun.target.position.set(fx, 0, fz); sun.position.set(fx + 9, 16, fz + 6);
    if (window.Arms) Arms.draw(THREE, scene, st);   // weapon shots, markers, clouds, paper and puffs (js/arms.js)
    renderer.render(scene, camera);
  }
  window.R3D = { build, draw, setLook };
})();
