(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  // ---------- Config ----------
  const HALF = 24;            // arena spans -HALF..HALF on x and z
  const EYE = 1.6;
  const RADIUS = 0.6;
  const WIN_ROUNDS = 3;
  const PLAYER_SPEED = 9;
  const TURN_SPEED = 2.5;
  const PLAYER_COOLDOWN = 0.28;
  const PLAYER_DAMAGE = 12;
  const SHOT_SPEED = 70;
  const FOE_SHOT_SPEED = 30;

  const LEVELS = {
    easy:   { speed: 4.5, cooldown: 1.25, damage: 7,  spread: 0.11,  lead: 0.2,  reaction: 0.8,  dodge: 0.1 },
    normal: { speed: 6,   cooldown: 0.85, damage: 10, spread: 0.065, lead: 0.55, reaction: 0.5,  dodge: 0.35 },
    hard:   { speed: 7.5, cooldown: 0.6,  damage: 12, spread: 0.035, lead: 0.9,  reaction: 0.3,  dodge: 0.6 },
  };
  const LEVEL_ORDER = ['easy', 'normal', 'hard'];

  // Cover layout, mirrored for fairness. [x, z, width, depth, height]
  const OBSTACLES = [
    [0, 0, 6, 6, 5],
    [-12, -10, 3, 3, 4], [12, 10, 3, 3, 4],
    [12, -10, 3, 3, 4], [-12, 10, 3, 3, 4],
    [-16, 0, 2, 7, 3.2], [16, 0, 2, 7, 3.2],
    [0, -12, 6, 1.6, 3], [0, 12, 6, 1.6, 3],
  ].map(([x, z, w, d, h]) => ({ x, z, w, d, h, minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 }));

  const SPAWNS = [
    [[-6, 20], [6, -20]],
    [[-20, -20], [20, 20]],
    [[20, -18], [-20, 18]],
  ];

  // ---------- Renderer ----------
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch (e) {
    $('menu').classList.add('hidden');
    $('error').classList.remove('hidden');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  $('game').appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070a18);
  scene.fog = new THREE.Fog(0x070a18, 30, 90);

  const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 200);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  scene.add(new THREE.HemisphereLight(0x9fc4ff, 0x1a1030, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(10, 30, 8);
  scene.add(sun);
  const glowA = new THREE.PointLight(0x2ee6ff, 60, 40);
  glowA.position.set(0, 8, 14);
  const glowB = new THREE.PointLight(0xff3d6e, 60, 40);
  glowB.position.set(0, 8, -14);
  scene.add(glowA, glowB);

  // ---------- Arena ----------
  function canvasTexture(draw, repeatX = 1, repeatY = 1) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    draw(c.getContext('2d'), 256);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  }

  const floorTex = canvasTexture((g, s) => {
    g.fillStyle = '#141a2e'; g.fillRect(0, 0, s, s);
    g.strokeStyle = '#1f2a48'; g.lineWidth = 2;
    g.strokeRect(s / 4, s / 4, s / 2, s / 2);
    g.strokeStyle = '#2b6f9a'; g.lineWidth = 6;
    g.strokeRect(0, 0, s, s);
  }, 12, 12);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.6, metalness: 0.2 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const panelDraw = (g, s) => {
    g.fillStyle = '#2a3350'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#222a44'; g.fillRect(16, 16, s - 32, s - 32);
    g.strokeStyle = '#3d4a72'; g.lineWidth = 4; g.strokeRect(16, 16, s - 32, s - 32);
    g.fillStyle = '#3d4a72';
    for (let i = 0; i < 4; i++) g.fillRect(60, 90 + i * 22, s - 120, 8);
  };

  const neon = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const box = (w, h, d, mat, x = 0, y = 0, z = 0, parent = scene) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  const cyanMat = neon(0x2ee6ff), redMat = neon(0xff3d6e), violetMat = neon(0x9b6bff);
  const WALL_H = 7;
  [[0, -HALF - 0.5, HALF * 2 + 2, 1, redMat], [0, HALF + 0.5, HALF * 2 + 2, 1, cyanMat],
   [-HALF - 0.5, 0, 1, HALF * 2 + 2, violetMat], [HALF + 0.5, 0, 1, HALF * 2 + 2, violetMat]]
    .forEach(([x, z, w, d, strip]) => {
      const tex = canvasTexture(panelDraw, 12, 2);
      box(w, WALL_H, d, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }), x, WALL_H / 2, z);
      box(w + 0.08, 0.15, d + 0.08, strip, x, 0.3, z);
      box(w + 0.08, 0.2, d + 0.08, strip, x, WALL_H, z);
    });

  OBSTACLES.forEach((o, i) => {
    const tex = canvasTexture(panelDraw, Math.max(1, Math.round(Math.max(o.w, o.d) / 3)), Math.max(1, Math.round(o.h / 3)));
    box(o.w, o.h, o.d, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, metalness: 0.3 }), o.x, o.h / 2, o.z);
    const strip = i === 0 ? neon(0xffc23d) : (o.z > 0 ? cyanMat : o.z < 0 ? redMat : violetMat);
    box(o.w + 0.06, 0.12, o.d + 0.06, strip, o.x, o.h - 0.2, o.z);
    box(o.w + 0.06, 0.1, o.d + 0.06, strip, o.x, 0.15, o.z);
  });

  // Rotating beacon above the central block
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(1.4), neon(0xffc23d));
  beacon.position.set(0, 7.5, 0);
  scene.add(beacon);

  // Skyline and stars
  const towerMat = new THREE.MeshBasicMaterial({ color: 0x121833 });
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const r = 45 + Math.random() * 15;
    const h = 10 + Math.random() * 25;
    const t = box(4 + Math.random() * 5, h, 4 + Math.random() * 5, towerMat, Math.cos(a) * r, h / 2, Math.sin(a) * r);
    t.rotation.y = -a;
  }
  const starPos = [];
  for (let i = 0; i < 500; i++) {
    const a = Math.random() * Math.PI * 2, e = 0.15 + Math.random() * 1.4;
    starPos.push(Math.cos(a) * Math.cos(e) * 120, Math.sin(e) * 120, Math.sin(a) * Math.cos(e) * 120);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xaabbff, size: 0.6, fog: false })));

  // ---------- Weapon ----------
  const gun = new THREE.Group();
  const gunBody = new THREE.MeshStandardMaterial({ color: 0x3a4560, roughness: 0.4, metalness: 0.5 });
  const gunDark = new THREE.MeshStandardMaterial({ color: 0x151a28, roughness: 0.5, metalness: 0.5 });
  box(0.12, 0.13, 0.5, gunBody, 0, 0, 0, gun);
  box(0.06, 0.06, 0.3, gunDark, 0, 0.02, -0.38, gun);
  box(0.13, 0.02, 0.36, cyanMat, 0, 0.03, -0.02, gun);
  box(0.04, 0.04, 0.16, gunDark, 0, 0.085, 0.02, gun);
  box(0.07, 0.18, 0.09, gunDark, 0, -0.14, 0.12, gun).rotation.x = -0.25;
  box(0.08, 0.02, 0.08, cyanMat, 0, 0.02, -0.52, gun);
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), neon(0x9ff6ff));
  flash.position.set(0, 0.02, -0.6);
  flash.visible = false;
  gun.add(flash);
  // Kept inside the player's collision radius so it never pokes through walls.
  const GUN_POS = new THREE.Vector3(0.13, -0.12, -0.25);
  gun.scale.setScalar(0.36);
  gun.position.copy(GUN_POS);
  camera.add(gun);

  // ---------- Opponent model ----------
  const AVATARS = window.ENEMY_AVATARS;
  const foeModel = new THREE.Group();
  scene.add(foeModel);
  const foeRing = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.85, 32), new THREE.MeshBasicMaterial({ color: 0xff3d6e, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
  foeRing.rotation.x = -Math.PI / 2;
  foeRing.position.y = 0.03;
  foeModel.add(foeRing);

  const models = AVATARS.map((a) => {
    const m = a.build(a.color);
    m.animate(0, 0);
    m.root.visible = false;
    foeModel.add(m.root);
    return m;
  });
  let avatarIndex = 0, avatar = AVATARS[0], model = models[0];
  const hex = (c) => '#' + c.toString(16).padStart(6, '0');

  // Difficulty settings adjusted by the chosen avatar's traits.
  let cfg = LEVELS.normal;
  function computeCfg() {
    const base = LEVELS[level];
    cfg = {
      ...base,
      speed: base.speed * avatar.speed,
      cooldown: base.cooldown * avatar.cooldown,
      damage: Math.max(1, Math.round(base.damage * avatar.damage)),
      dodge: Math.min(0.9, base.dodge * avatar.dodge),
    };
  }

  // ---------- Pickups ----------
  const pickups = [[-20, 0], [20, 0], [-8, 0], [8, 0]].map(([x, z]) => {
    const g = new THREE.Group();
    g.position.set(x, 1, z);
    const m = neon(0x4dffa0);
    box(0.7, 0.22, 0.22, m, 0, 0, 0, g);
    box(0.22, 0.7, 0.22, m, 0, 0, 0, g);
    scene.add(g);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1, 0.08, 24), new THREE.MeshStandardMaterial({ color: 0x1d4a38, emissive: 0x0a3a22 }));
    pad.position.set(x, 0.04, z);
    scene.add(pad);
    return { x, z, mesh: g, cooldown: 0 };
  });

  // ---------- Audio ----------
  let audio = null, muted = false;
  function initAudio() {
    if (!audio) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audio = new AC();
    }
    if (audio && audio.state === 'suspended') audio.resume();
  }
  function tone(type, f0, f1, dur, vol = 0.12, delay = 0) {
    if (!audio || muted) return;
    const t = audio.currentTime + delay;
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(audio.destination);
    o.start(t); o.stop(t + dur);
  }
  function noise(dur, vol, freq) {
    if (!audio || muted) return;
    const buf = audio.createBuffer(1, audio.sampleRate * dur, audio.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
    src.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
    src.connect(f).connect(g).connect(audio.destination);
    src.start();
  }
  const sfx = {
    shoot: () => { tone('square', 900, 120, 0.14, 0.05); noise(0.08, 0.08, 3000); },
    foeShoot: (v) => tone('sawtooth', 420, 90, 0.2, 0.06 * v),
    hit: () => tone('triangle', 1400, 1800, 0.07, 0.12),
    hurt: () => { tone('sawtooth', 160, 60, 0.25, 0.12); noise(0.15, 0.15, 800); },
    pickup: () => { tone('sine', 500, 700, 0.1, 0.12); tone('sine', 700, 1100, 0.15, 0.12, 0.1); },
    boom: () => { noise(1.2, 0.35, 900); tone('sine', 120, 30, 0.8, 0.25); },
    tick: () => tone('sine', 440, 440, 0.15, 0.12),
    go: () => tone('square', 880, 880, 0.3, 0.06),
    win: () => [523, 659, 784, 1046].forEach((f, i) => tone('triangle', f, f, 0.25, 0.12, 0.4 + i * 0.12)),
    lose: () => [392, 330, 262].forEach((f, i) => tone('triangle', f, f * 0.95, 0.3, 0.12, 0.4 + i * 0.18)),
  };

  // ---------- Geometry helpers ----------
  function blocked(x, z, r = RADIUS) {
    if (Math.abs(x) > HALF - r || Math.abs(z) > HALF - r) return true;
    for (const o of OBSTACLES) {
      const cx = Math.max(o.minX, Math.min(x, o.maxX));
      const cz = Math.max(o.minZ, Math.min(z, o.maxZ));
      if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return true;
    }
    return false;
  }

  function moveBody(b, dx, dz) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2));
    for (let i = 0; i < steps; i++) {
      if (!blocked(b.x + dx / steps, b.z)) b.x += dx / steps;
      if (!blocked(b.x, b.z + dz / steps)) b.z += dz / steps;
    }
  }

  // Distance along a ray to the first obstacle or wall (Infinity if none within maxT).
  function rayWall(x, z, dx, dz, maxT = 200, pad = 0) {
    let best = Infinity;
    const test = (t) => { if (t >= 0 && t < best && t <= maxT) best = t; };
    if (dx > 1e-9) test((HALF - x) / dx); else if (dx < -1e-9) test((-HALF - x) / dx);
    if (dz > 1e-9) test((HALF - z) / dz); else if (dz < -1e-9) test((-HALF - z) / dz);
    for (const o of OBSTACLES) {
      let t0 = 0, t1 = maxT;
      const axes = [[x, dx, o.minX - pad, o.maxX + pad], [z, dz, o.minZ - pad, o.maxZ + pad]];
      let hit = true;
      for (const [p, d, lo, hi] of axes) {
        if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) { hit = false; break; } continue; }
        let a = (lo - p) / d, b = (hi - p) / d;
        if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, b);
        if (t0 > t1) { hit = false; break; }
      }
      if (hit) test(t0);
    }
    return best;
  }

  function clearPath(ax, az, bx, bz, pad = 0) {
    const d = Math.hypot(bx - ax, bz - az);
    if (d < 1e-6) return true;
    return rayWall(ax, az, (bx - ax) / d, (bz - az) / d, d, pad) === Infinity;
  }

  // Distance along segment to a circle, or Infinity.
  function segCircle(x, z, dx, dz, len, cx, cz, r) {
    const t = Math.max(0, Math.min(len, (cx - x) * dx + (cz - z) * dz));
    return Math.hypot(x + dx * t - cx, z + dz * t - cz) <= r ? t : Infinity;
  }

  const fwdX = (yaw) => -Math.sin(yaw);
  const fwdZ = (yaw) => -Math.cos(yaw);
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  // ---------- Navigation grid ----------
  const N = HALF * 2;
  const walkable = new Uint8Array(N * N);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) walkable[i * N + j] = blocked(i - HALF + 0.5, j - HALF + 0.5, RADIUS + 0.1) ? 0 : 1;
  const cellOf = (v) => Math.max(0, Math.min(N - 1, Math.floor(v + HALF)));
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

  function nearestCell(x, z) {
    const ci = cellOf(x), cj = cellOf(z);
    if (walkable[ci * N + cj]) return [ci, cj];
    let best = [ci, cj], bd = Infinity;
    for (let i = ci - 2; i <= ci + 2; i++) for (let j = cj - 2; j <= cj + 2; j++) {
      if (i < 0 || j < 0 || i >= N || j >= N || !walkable[i * N + j]) continue;
      const d = Math.hypot(i - HALF + 0.5 - x, j - HALF + 0.5 - z);
      if (d < bd) { bd = d; best = [i, j]; }
    }
    return best;
  }

  function canStep(i, j, di, dj) {
    const a = i + di, b = j + dj;
    if (a < 0 || b < 0 || a >= N || b >= N || !walkable[a * N + b]) return false;
    return !(di && dj) || (walkable[a * N + j] && walkable[i * N + b]);
  }

  function findPath(sx, sz, tx, tz) {
    const [si, sj] = nearestCell(sx, sz), [ti, tj] = nearestCell(tx, tz);
    const prev = new Int16Array(N * N).fill(-1);
    const start = si * N + sj, goal = ti * N + tj;
    const queue = [start];
    prev[start] = start;
    for (let q = 0; q < queue.length && prev[goal] < 0; q++) {
      const c = queue[q], i = (c / N) | 0, j = c % N;
      for (const [di, dj] of DIRS) {
        if (!canStep(i, j, di, dj)) continue;
        const n = (i + di) * N + j + dj;
        if (prev[n] < 0) { prev[n] = c; queue.push(n); }
      }
    }
    if (prev[goal] < 0) return [];
    const path = [];
    for (let c = goal; c !== start; c = prev[c]) path.push({ x: ((c / N) | 0) - HALF + 0.5, z: (c % N) - HALF + 0.5 });
    return path.reverse();
  }

  // ---------- State ----------
  let level = 'normal';
  let state = 'menu'; // menu | countdown | playing | roundEnd | matchEnd
  let paused = false;
  let timer = 0, lastCount = 0, round = 0, matchTime = 0, endLock = 0;
  let score = { you: 0, foe: 0 };
  let stats = { shots: 0, hits: 0, dealt: 0, taken: 0 };
  let roundTime = 0;
  let damageFx = 0, shake = 0, recoil = 0, bob = 0, hitFlash = 0, clock = 0;
  const keys = new Set();

  const player = { x: 0, z: 0, yaw: 0, hp: 100, cooldown: 0, vx: 0, vz: 0, turn: 0 };
  const foe = { x: 0, z: 0, yaw: 0, hp: 100 };

  const shots = [], particles = [];
  const shotGeo = new THREE.BoxGeometry(0.1, 0.1, 1.4);
  const foeShotGeo = new THREE.SphereGeometry(0.22, 10, 10);
  const shotMat = neon(0x7af3ff), foeShotMat = neon(0xff3d6e);
  const partGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
  const partMats = {};

  function burst(x, y, z, color, count = 10, power = 5, size = 1) {
    const mat = partMats[color] || (partMats[color] = neon(color));
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(partGeo, mat);
      m.position.set(x, y, z);
      m.scale.setScalar(size * (0.6 + Math.random() * 0.8));
      scene.add(m);
      particles.push({ m, vx: (Math.random() - 0.5) * power * 2, vy: Math.random() * power * 1.3, vz: (Math.random() - 0.5) * power * 2, life: 0.4 + Math.random() * 0.5 * size, s: m.scale.x });
    }
  }

  function clearEffects() {
    shots.forEach((s) => scene.remove(s.mesh));
    particles.forEach((p) => scene.remove(p.m));
    shots.length = particles.length = 0;
  }

  function fire(owner, x, z, yaw) {
    const isPlayer = owner === 'player';
    const mesh = new THREE.Mesh(isPlayer ? shotGeo : foeShotGeo, isPlayer ? shotMat : foeShotMat);
    mesh.rotation.y = yaw;
    if (!isPlayer) mesh.scale.setScalar(avatar.shotSize || 1);
    scene.add(mesh);
    // Collision travels along the true aim line; the visual converges from the muzzle.
    const right = isPlayer ? 0.13 : model.muzzle;
    const s = { owner, x, z, dx: fwdX(yaw), dz: fwdZ(yaw), speed: isPlayer ? SHOT_SPEED : FOE_SHOT_SPEED * avatar.shotSpeed, mesh, travelled: 0, ox: Math.cos(yaw) * right, oz: -Math.sin(yaw) * right };
    placeShot(s);
    shots.push(s);
  }

  function placeShot(s) {
    const k = Math.max(0, 1 - s.travelled / 8);
    const isPlayer = s.owner === 'player';
    const ahead = isPlayer ? Math.max(0, 1.2 - s.travelled) : 0;
    s.mesh.position.set(s.x + s.ox * k + s.dx * ahead, EYE - (isPlayer ? 0.12 : 0.25) * k, s.z + s.oz * k + s.dz * ahead);
  }

  // ---------- UI helpers ----------
  function show(id, on) { $(id).classList.toggle('hidden', !on); }
  function retrigger(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  function banner(text, cls = '') {
    const b = $('banner');
    b.textContent = text;
    b.className = cls;
    if (text) retrigger(b, 'pop');
  }
  function toast(text) { const t = $('toast'); t.textContent = text; retrigger(t, 'show'); }

  function setLevel(l) {
    level = l;
    document.querySelectorAll('.difficulty button').forEach((b) => {
      const on = b.dataset.level === l;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on);
    });
  }

  // Render each model once into a thumbnail for the menu.
  function renderThumbnails() {
    const size = 256;
    const stage = new THREE.Scene();
    stage.add(new THREE.HemisphereLight(0xffffff, 0x404060, 2.2));
    const key = new THREE.DirectionalLight(0xffffff, 2.5);
    key.position.set(2, 4, -4);
    stage.add(key);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    const viewDir = new THREE.Vector3(-0.4, 0.12, -1).normalize();
    const prevSize = renderer.getSize(new THREE.Vector2()), prevRatio = renderer.getPixelRatio();
    renderer.setPixelRatio(1);
    renderer.setSize(size, size, false);
    renderer.setClearColor(0x000000, 0);
    const urls = models.map((m) => {
      stage.add(m.root);
      m.root.visible = true;
      const bounds = new THREE.Box3().setFromObject(m.root);
      const center = bounds.getCenter(new THREE.Vector3()), ext = bounds.getSize(new THREE.Vector3());
      const dist = (Math.max(ext.x, ext.y) / 2) / Math.tan(THREE.MathUtils.degToRad(15)) + ext.z / 2;
      cam.position.copy(center).addScaledVector(viewDir, dist);
      cam.lookAt(center);
      renderer.render(stage, cam);
      const url = renderer.domElement.toDataURL();
      m.root.visible = false;
      foeModel.add(m.root);
      return url;
    });
    renderer.setClearColor(0x000000, 1);
    renderer.setPixelRatio(prevRatio);
    renderer.setSize(prevSize.x, prevSize.y);
    return urls;
  }

  const thumbs = renderThumbnails();
  AVATARS.forEach((a, i) => {
    const b = document.createElement('button');
    b.className = 'avatar';
    b.setAttribute('role', 'radio');
    b.style.setProperty('--a', hex(a.color));
    b.innerHTML = `<img src="${thumbs[i]}" alt=""><b>${a.name}</b><span>${a.role}</span>`;
    b.addEventListener('click', () => { setAvatar(i); b.blur(); });
    $('avatars').appendChild(b);
  });

  function setAvatar(i) {
    avatarIndex = (i + AVATARS.length) % AVATARS.length;
    avatar = AVATARS[avatarIndex];
    model.root.visible = false;
    model = models[avatarIndex];
    model.root.visible = true;
    foeRing.material.color.setHex(avatar.color);
    foeShotMat.color.setHex(avatar.color);
    document.querySelectorAll('.avatar').forEach((b, j) => {
      b.classList.toggle('active', j === avatarIndex);
      b.setAttribute('aria-checked', j === avatarIndex);
    });
    $('avatar-desc').textContent = avatar.desc;
    $('avatar-stats').innerHTML = Object.entries(avatar.ratings).map(([name, v]) =>
      `<div><span>${name}</span><i>${[1, 2, 3, 4, 5].map((n) => `<em class="${n <= v ? 'on' : ''}"></em>`).join('')}</i></div>`).join('');
    $('avatar-info').style.setProperty('--a', hex(avatar.color));
    $('foe-label').textContent = avatar.name.toUpperCase();
  }

  // ---------- Match flow ----------
  function placeFighters() {
    const [[px, pz], [fx, fz]] = SPAWNS[(round - 1 + SPAWNS.length) % SPAWNS.length];
    Object.assign(player, { x: px, z: pz, yaw: yawTo(-px, -pz), hp: 100, cooldown: 0, vx: 0, vz: 0, turn: 0 });
    Object.assign(foe, {
      x: fx, z: fz, yaw: yawTo(-fx, -fz), hp: avatar.hp, cooldown: 1, seen: 0, burstLeft: 0, action: 'idle', visible: false, spotted: false, lostFor: 0, healing: false,
      strafe: Math.random() < 0.5 ? 1 : -1, strafeTimer: 1, path: [], repath: 0, walk: 0, dodge: 0, stuck: 0,
    });
    foeModel.visible = true;
    foeModel.position.set(fx, 0, fz);
    foeModel.rotation.y = foe.yaw;
    pickups.forEach((p) => { p.cooldown = 0; p.mesh.visible = true; });
    clearEffects();
    damageFx = shake = recoil = hitFlash = 0;
    gun.visible = true;
  }

  function startMatch() {
    initAudio();
    if (document.activeElement) document.activeElement.blur();
    score = { you: 0, foe: 0 };
    stats = { shots: 0, hits: 0, dealt: 0, taken: 0 };
    round = 0; matchTime = 0; paused = false;
    computeCfg();
    Hud.setup({
      name: avatar.name, level, color: hex(avatar.color),
      traits: [
        ['Speed', cfg.speed.toFixed(1)],
        ['Damage', avatar.burst > 1 ? `${avatar.burst}×${cfg.damage}` : cfg.damage],
        ['Shot delay', `${cfg.cooldown.toFixed(2)}s`],
        ['Aim error', `±${THREE.MathUtils.radToDeg(cfg.spread).toFixed(1)}°`],
        ['Reaction', `${cfg.reaction}s`],
        ['Dodge', `${Math.round(cfg.dodge * 100)}%`],
      ],
    });
    keys.clear();
    show('menu', false); show('end', false); show('pause', false); show('hud', true);
    startRound();
  }

  function startRound() {
    round++;
    roundTime = 0;
    placeFighters();
    Hud.log(score.you === WIN_ROUNDS - 1 || score.foe === WIN_ROUNDS - 1 ? `Round ${round}: match point` : `Round ${round} starting`);
    state = 'countdown';
    timer = 3;
    lastCount = 0;
    $('round-label').textContent = `ROUND ${round}`;
    updateHud();
  }

  function endRound(won) {
    state = 'roundEnd';
    timer = 2.8;
    sfx.boom();
    foe.action = won ? 'down' : 'won';
    Hud.log(won ? `You destroyed ${avatar.name}` : `${avatar.name} destroyed you`, won ? 'good' : 'bad');
    if (won) {
      score.you++;
      foeModel.visible = false;
      burst(foe.x, 1.3, foe.z, avatar.color, 50, 9, 2);
      burst(foe.x, 1.3, foe.z, 0xffc23d, 30, 7, 1.5);
      banner('ROUND WON', 'win');
      sfx.win();
    } else {
      score.foe++;
      gun.visible = false;
      damageFx = 1;
      banner('ROUND LOST', 'lose');
      sfx.lose();
    }
    shots.forEach((s) => scene.remove(s.mesh));
    shots.length = 0;
    $('threat').style.opacity = 0;
    $('crosshair').classList.remove('locked');
  }

  function endMatch() {
    state = 'matchEnd';
    endLock = 1;
    banner('');
    const won = score.you > score.foe;
    $('end-title').textContent = won ? 'VICTORY' : 'DEFEAT';
    $('end-title').className = won ? 'win' : 'lose';
    $('end-eyebrow').textContent = `${level.toUpperCase()} · VS ${avatar.name.toUpperCase()}`;
    $('end-score').textContent = `${score.you} – ${score.foe}`;
    $('stat-acc').textContent = `${stats.shots ? Math.round((stats.hits / stats.shots) * 100) : 0}%`;
    $('stat-shots').textContent = stats.shots;
    const t = Math.floor(matchTime);
    $('stat-time').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    show('hud', false);
    show('end', true);
  }

  function toMenu() {
    state = 'menu';
    paused = false;
    keys.clear();
    round = 1;
    placeFighters();
    banner('');
    $('damage').style.opacity = 0;
    ['hud', 'pause', 'end'].forEach((id) => show(id, false));
    show('menu', true);
    if (document.activeElement) document.activeElement.blur();
  }

  function setPaused(p) {
    if (!['countdown', 'playing', 'roundEnd'].includes(state)) return;
    paused = p;
    keys.clear();
    show('pause', p);
    if (document.activeElement) document.activeElement.blur();
  }

  // ---------- Input ----------
  const GAME_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
  addEventListener('keydown', (e) => {
    if (GAME_KEYS.includes(e.code)) e.preventDefault();
    const confirm = (e.code === 'Space' || e.code === 'Enter') && !e.repeat;

    if (state === 'menu') {
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        const i = LEVEL_ORDER.indexOf(level) + (e.code === 'ArrowRight' ? 1 : -1);
        setLevel(LEVEL_ORDER[Math.max(0, Math.min(2, i))]);
      } else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
        setAvatar(avatarIndex + (e.code === 'ArrowDown' ? 1 : -1));
      } else if (confirm) { e.preventDefault(); startMatch(); }
      return;
    }
    if (state === 'matchEnd') {
      if (confirm && endLock <= 0) {
        e.preventDefault();
        if (document.activeElement === $('to-menu')) toMenu(); else startMatch();
      } else if (e.code === 'Escape') toMenu();
      return;
    }
    if (e.code === 'KeyM' && !e.repeat) { muted = !muted; toast(muted ? 'SOUND OFF' : 'SOUND ON'); return; }
    if (e.code === 'KeyH' && !e.repeat) { toast(Hud.toggle() ? 'FULL HUD' : 'COMPACT HUD'); return; }
    if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) { setPaused(!paused); return; }
    if (paused) {
      if (confirm) {
        e.preventDefault();
        if (document.activeElement === $('quit')) toMenu(); else setPaused(false);
      }
      return;
    }
    if (GAME_KEYS.includes(e.code)) keys.add(e.code);
    if (e.code === 'Space' && state === 'playing') tryShoot();
  });
  addEventListener('keyup', (e) => {
    if (e.code === 'Space') e.preventDefault();
    keys.delete(e.code);
  });
  addEventListener('blur', () => setPaused(true));

  document.querySelectorAll('.difficulty button').forEach((b) => b.addEventListener('click', () => { setLevel(b.dataset.level); b.blur(); }));
  $('start').addEventListener('click', startMatch);
  $('again').addEventListener('click', startMatch);
  $('resume').addEventListener('click', () => setPaused(false));
  $('quit').addEventListener('click', toMenu);
  $('to-menu').addEventListener('click', toMenu);

  // ---------- Simulation ----------
  function tryShoot() {
    if (player.cooldown > 0) return;
    player.cooldown = PLAYER_COOLDOWN;
    stats.shots++;
    recoil = 1;
    fire('player', player.x, player.z, player.yaw);
    sfx.shoot();
    // The opponent may sidestep when fired upon.
    if (aimingAtFoe(2) && foe.dodge <= 0 && Math.random() < cfg.dodge) {
      foe.dodge = 0.5;
      if (foe.action === 'strafe' || foe.action === 'advance' || foe.action === 'retreat') {
        Hud.log((a, n) => `${avatar.name} dodged${n > 1 ? ` ×${n}` : ''}`, 'info', 'dodge');
      }
      foe.strafe = Math.random() < 0.5 ? 1 : -1;
      foe.strafeTimer = 0.8;
    }
  }

  function aimingAtFoe(r = 0.75) {
    const dx = fwdX(player.yaw), dz = fwdZ(player.yaw);
    const t = segCircle(player.x, player.z, dx, dz, 100, foe.x, foe.z, r);
    return t !== Infinity && rayWall(player.x, player.z, dx, dz, t) === Infinity;
  }

  function updatePlayer(dt) {
    const turnIn = (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0);
    // Ramp turn speed up so short taps allow fine aim.
    player.turn = turnIn ? Math.min(1, player.turn + dt * 5) : 0;
    const assist = aimingAtFoe(1.6) ? 0.6 : 1;
    player.yaw = wrap(player.yaw + turnIn * TURN_SPEED * (0.4 + 0.6 * player.turn) * assist * dt);

    const move = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
    const sp = PLAYER_SPEED * (move < 0 ? 0.75 : 1) * move;
    const ox = player.x, oz = player.z;
    moveBody(player, fwdX(player.yaw) * sp * dt, fwdZ(player.yaw) * sp * dt);
    const d = Math.hypot(player.x - foe.x, player.z - foe.z);
    if (d < RADIUS * 2 && d > 0) moveBody(player, ((player.x - foe.x) / d) * (RADIUS * 2 - d), ((player.z - foe.z) / d) * (RADIUS * 2 - d));
    if (dt > 0) {
      player.vx += ((player.x - ox) / dt - player.vx) * Math.min(1, dt * 10);
      player.vz += ((player.z - oz) / dt - player.vz) * Math.min(1, dt * 10);
    }
    bob += Math.hypot(player.x - ox, player.z - oz) * 1.3;

    player.cooldown = Math.max(0, player.cooldown - dt);
    if (keys.has('Space')) tryShoot();
  }

  function followPath(tx, tz, dt) {
    if (clearPath(foe.x, foe.z, tx, tz, RADIUS * 0.9)) {
      foe.path = [];
      const d = Math.hypot(tx - foe.x, tz - foe.z) || 1;
      return [(tx - foe.x) / d, (tz - foe.z) / d];
    }
    foe.repath -= dt;
    if (foe.repath <= 0 || !foe.path.length) {
      foe.path = findPath(foe.x, foe.z, tx, tz);
      foe.repath = 0.4;
    }
    while (foe.path.length > 1 && Math.hypot(foe.path[0].x - foe.x, foe.path[0].z - foe.z) < 0.6) foe.path.shift();
    // Look ahead to smooth corners.
    let target = foe.path[0] || { x: tx, z: tz };
    for (let i = Math.min(foe.path.length - 1, 6); i > 0; i--) {
      if (clearPath(foe.x, foe.z, foe.path[i].x, foe.path[i].z, RADIUS * 0.9)) { target = foe.path[i]; break; }
    }
    const d = Math.hypot(target.x - foe.x, target.z - foe.z) || 1;
    return [(target.x - foe.x) / d, (target.z - foe.z) / d];
  }

  function updateFoe(dt) {
    const dx = player.x - foe.x, dz = player.z - foe.z;
    const dist = Math.hypot(dx, dz) || 1;
    const ux = dx / dist, uz = dz / dist;
    const visible = clearPath(foe.x, foe.z, player.x, player.z);
    foe.seen = visible ? foe.seen + dt : 0;
    foe.visible = visible;
    // Debounce sight changes so peeking around corners doesn't flood the feed.
    foe.lostFor = visible ? 0 : foe.lostFor + dt;
    if (visible && !foe.spotted) { foe.spotted = true; Hud.log(`${avatar.name} spotted you`, 'warn'); }
    else if (foe.spotted && foe.lostFor > 1) { foe.spotted = false; Hud.log(`${avatar.name} lost sight of you`); }
    foe.cooldown -= dt;
    foe.dodge -= dt;
    foe.strafeTimer -= dt;
    if (foe.strafeTimer <= 0) {
      foe.strafe = Math.random() < 0.5 ? 1 : -1;
      foe.strafeTimer = 0.7 + Math.random() * 1.3;
    }

    let mx = 0, mz = 0, speed = cfg.speed;
    let heal = null;
    if (foe.hp <= avatar.hp / 2) {
      let best = 28;
      for (const p of pickups) {
        const d = Math.hypot(p.x - foe.x, p.z - foe.z);
        if (p.cooldown <= 0 && d < best) { best = d; heal = p; }
      }
    }

    if (heal && !foe.healing) Hud.log(`${avatar.name} is going for health`, 'warn');
    foe.healing = !!heal;

    if (heal) {
      foe.action = 'heal';
      [mx, mz] = followPath(heal.x, heal.z, dt);
    } else if (!visible || dist > 22) {
      foe.action = visible ? 'advance' : 'hunt';
      [mx, mz] = followPath(player.x, player.z, dt);
    } else {
      foe.path = [];
      const approach = dist > 14 ? 0.7 : dist < 7 ? -0.8 : 0;
      mx = ux * approach - uz * foe.strafe;
      mz = uz * approach + ux * foe.strafe;
      const len = Math.hypot(mx, mz) || 1;
      mx /= len; mz /= len;
      if (blocked(foe.x + mx * 1.2, foe.z + mz * 1.2)) {
        foe.strafe *= -1;
        foe.strafeTimer = 0.8;
        mx = ux * approach - uz * foe.strafe;
        mz = uz * approach + ux * foe.strafe;
      }
      speed *= foe.dodge > 0 ? 1.5 : 0.75;
      foe.action = foe.dodge > 0 ? 'dodge' : approach > 0 ? 'advance' : approach < 0 ? 'retreat' : 'strafe';
    }

    const ox = foe.x, oz = foe.z;
    moveBody(foe, mx * speed * dt, mz * speed * dt);
    const moved = Math.hypot(foe.x - ox, foe.z - oz);
    foe.walk += moved * 2.2;
    foe.stuck = moved < speed * dt * 0.2 ? foe.stuck + dt : 0;
    if (foe.stuck > 0.5) { foe.repath = 0; foe.path = []; foe.strafe *= -1; foe.stuck = 0; }

    // Lead the target.
    const tt = (dist / (FOE_SHOT_SPEED * avatar.shotSpeed)) * cfg.lead;
    const aimYaw = yawTo(player.x + player.vx * tt - foe.x, player.z + player.vz * tt - foe.z);
    const want = visible ? aimYaw : yawTo(mx, mz);
    const diff = wrap(want - foe.yaw);
    foe.yaw = wrap(foe.yaw + Math.max(-6 * dt, Math.min(6 * dt, diff)));

    if (!visible) foe.burstLeft = 0;
    const ready = foe.burstLeft > 0 || (foe.seen > cfg.reaction && Math.abs(diff) < 0.25);
    if (visible && ready && foe.cooldown <= 0) {
      const err = (Math.random() * 2 - 1) * cfg.spread;
      fire('foe', foe.x, foe.z, aimYaw + err);
      if (foe.burstLeft === 0) foe.burstLeft = avatar.burst;
      foe.burstLeft--;
      foe.cooldown = foe.burstLeft > 0 ? 0.14 : cfg.cooldown * (0.8 + Math.random() * 0.4);
      sfx.foeShoot(Math.max(0.25, 1 - dist / 45));
    }
  }

  function updateShots(dt) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      const len = s.speed * dt;
      const isPlayer = s.owner === 'player';
      const target = isPlayer ? foe : player;
      const tw = rayWall(s.x, s.z, s.dx, s.dz, len);
      const tc = segCircle(s.x, s.z, s.dx, s.dz, len, target.x, target.z, isPlayer ? 0.75 : 0.6);
      if (tc !== Infinity && tc <= tw) {
        scene.remove(s.mesh); shots.splice(i, 1);
        if (isPlayer) {
          stats.hits++;
          const dmg = Math.min(foe.hp, PLAYER_DAMAGE);
          foe.hp -= dmg;
          stats.dealt += dmg;
          Hud.float(`-${dmg}`, 'warn', { x: foe.x, y: 2.2, z: foe.z });
          Hud.log((a, n) => `You hit ${avatar.name} for ${a}${n > 1 ? ` (${n} hits)` : ''}`, 'good', 'hit', dmg);
          hitFlash = 1;
          burst(s.x + s.dx * tc, EYE, s.z + s.dz * tc, 0xffc23d, 10, 4, 0.7);
          retrigger($('hitmarker'), 'show');
          sfx.hit();
          if (foe.hp <= 0) return endRound(true);
        } else {
          const dmg = Math.min(player.hp, cfg.damage);
          player.hp -= dmg;
          stats.taken += dmg;
          Hud.float(`-${dmg}`, 'bad', null);
          Hud.hurt(yawTo(-s.dx, -s.dz));
          Hud.log((a, n) => `${avatar.name} hit you for ${a}${n > 1 ? ` (${n} hits)` : ''}`, 'bad', 'hurt', dmg);
          if (player.hp > 0 && player.hp <= 30 && player.hp + dmg > 30) Hud.log('Health critical! Find a health pack', 'warn');
          damageFx = 1; shake = 1;
          sfx.hurt();
          if (player.hp <= 0) return endRound(false);
        }
      } else if (tw !== Infinity) {
        burst(s.x + s.dx * (tw - 0.1), EYE, s.z + s.dz * (tw - 0.1), isPlayer ? 0x2ee6ff : avatar.color, 8, 3, 0.5);
        scene.remove(s.mesh); shots.splice(i, 1);
      } else {
        if (!isPlayer && !s.passed) {
          const along = (player.x - s.x) * s.dx + (player.z - s.z) * s.dz;
          if (along < 0) {
            s.passed = true;
            if (Math.hypot(s.x - player.x, s.z - player.z) < 3) {
              Hud.log((a, n) => `Near miss! You avoided ${n > 1 ? `${n} shots` : 'a shot'}`, 'info', 'near');
            }
          }
        }
        s.x += s.dx * len; s.z += s.dz * len; s.travelled += len;
        placeShot(s);
      }
    }
  }

  function updatePickups(dt) {
    for (const p of pickups) {
      if (p.cooldown > 0) {
        p.cooldown -= dt;
        if (p.cooldown <= 0) { p.mesh.visible = true; Hud.log('A health pack respawned', 'heal'); }
        continue;
      }
      for (const who of [player, foe]) {
        const maxHp = who === player ? 100 : avatar.hp;
        if (who.hp < maxHp && Math.hypot(who.x - p.x, who.z - p.z) < 1.4) {
          const gain = Math.min(35, maxHp - who.hp);
          who.hp += gain;
          Hud.log(who === player ? `You healed +${gain}` : `${avatar.name} healed +${gain}`, who === player ? 'heal' : 'warn');
          p.cooldown = 15;
          p.mesh.visible = false;
          burst(p.x, 1, p.z, 0x4dffa0, 16, 4);
          if (who === player) { sfx.pickup(); toast(`+${gain} HEALTH`); } else toast(`${avatar.name.toUpperCase()} GRABBED HEALTH`);
          break;
        }
      }
    }
  }

  function update(dt) {
    if (state === 'countdown') {
      timer -= dt;
      const c = Math.ceil(timer);
      if (c !== lastCount && c > 0) { lastCount = c; banner(String(c)); sfx.tick(); }
      if (timer <= 0) { state = 'playing'; timer = 0.8; banner('FIGHT!', 'win'); sfx.go(); }
    } else if (state === 'playing') {
      if (timer > 0) { timer -= dt; if (timer <= 0) banner(''); }
      matchTime += dt;
      roundTime += dt;
      updatePlayer(dt);
      updateFoe(dt);
      updatePickups(dt);
      updateShots(dt);
    } else if (state === 'roundEnd') {
      timer -= dt;
      if (timer <= 0) {
        if (score.you >= WIN_ROUNDS || score.foe >= WIN_ROUNDS) endMatch(); else startRound();
      }
    } else if (state === 'matchEnd') {
      endLock -= dt;
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { scene.remove(p.m); particles.splice(i, 1); continue; }
      p.vy -= 14 * dt;
      p.m.position.x += p.vx * dt; p.m.position.y = Math.max(0.05, p.m.position.y + p.vy * dt); p.m.position.z += p.vz * dt;
      p.m.rotation.x += dt * 8;
      p.m.scale.setScalar(p.s * Math.min(1, p.life * 3));
    }

    Hud.tick(dt);
    damageFx = Math.max(0, damageFx - dt * 2.2);
    shake = Math.max(0, shake - dt * 3);
    recoil = Math.max(0, recoil - dt * 6);
    hitFlash = Math.max(0, hitFlash - dt * 6);
  }

  // ---------- Rendering ----------
  const mm = $('minimap').getContext('2d');
  function drawMinimap() {
    const S = 180, k = S / (HALF * 2), m = (v) => (v + HALF) * k;
    mm.clearRect(0, 0, S, S);
    mm.fillStyle = 'rgba(140,160,200,.55)';
    OBSTACLES.forEach((o) => mm.fillRect(m(o.minX), m(o.minZ), o.w * k, o.d * k));
    mm.fillStyle = '#4dffa0';
    pickups.forEach((p) => { if (p.cooldown <= 0) mm.fillRect(m(p.x) - 3, m(p.z) - 3, 6, 6); });
    shots.forEach((s) => { mm.fillStyle = s.owner === 'player' ? '#7af3ff' : '#ff8aa5'; mm.fillRect(m(s.x) - 1.5, m(s.z) - 1.5, 3, 3); });
    if (foe.hp > 0) {
      if (state === 'playing' && foe.visible) {
        mm.strokeStyle = 'rgba(255,61,110,.6)'; mm.lineWidth = 1.5; mm.setLineDash([4, 4]);
        mm.beginPath(); mm.moveTo(m(foe.x), m(foe.z)); mm.lineTo(m(player.x), m(player.z)); mm.stroke();
        mm.setLineDash([]);
      }
      mm.fillStyle = '#ff3d6e';
      mm.beginPath(); mm.arc(m(foe.x), m(foe.z), 5.5, 0, Math.PI * 2); mm.fill();
    }
    mm.save();
    mm.translate(m(player.x), m(player.z));
    mm.rotate(-player.yaw);
    mm.fillStyle = 'rgba(46,230,255,.18)';
    mm.beginPath(); mm.moveTo(0, 0); mm.arc(0, 0, 40, -Math.PI / 2 - 0.7, -Math.PI / 2 + 0.7); mm.fill();
    mm.fillStyle = '#2ee6ff';
    mm.beginPath(); mm.moveTo(0, -8); mm.lineTo(6, 6); mm.lineTo(0, 3); mm.lineTo(-6, 6); mm.fill();
    mm.restore();
  }

  const ACTIONS = {
    idle: ['Waiting', ''], hunt: ['Hunting you', 'warn'], advance: ['Advancing', 'bad'],
    strafe: ['Strafing', 'bad'], retreat: ['Backing off', 'warn'], dodge: ['Dodging!', 'warn'],
    heal: ['Seeking health', 'heal'], down: ['Destroyed', 'good'], won: ['Victorious', 'bad'],
  };
  const projV = new THREE.Vector3();
  function project(x, y, z) {
    projV.set(x, y, z).project(camera);
    if (projV.z > 1 || Math.abs(projV.x) > 1.1 || Math.abs(projV.y) > 1.1) return null;
    return { x: (projV.x + 1) / 2 * innerWidth, y: (1 - projV.y) / 2 * innerHeight };
  }

  function incomingFire() {
    return shots.some((s) => {
      if (s.owner !== 'foe') return false;
      const t = segCircle(s.x, s.z, s.dx, s.dz, 30, player.x, player.z, 1.2);
      return t !== Infinity && rayWall(s.x, s.z, s.dx, s.dz, t) === Infinity;
    });
  }

  function updateStatusHud() {
    const playing = state === 'playing';
    const sight = playing && foe.visible;
    const wait = Math.max(0, foe.cooldown, cfg.reaction - foe.seen);
    let fireText = '–', fireReady = 0;
    if (playing) {
      if (!sight) fireText = 'No target';
      else if (foe.burstLeft > 0) { fireText = 'Firing burst'; fireReady = 1; }
      else {
        fireText = foe.seen <= cfg.reaction ? `Aiming ${wait.toFixed(1)}s` : wait > 0.05 ? `${wait.toFixed(1)}s` : 'Ready';
        fireReady = 1 - Math.min(1, wait / Math.max(cfg.cooldown, cfg.reaction));
      }
    }
    const ready = pickups.filter((p) => p.cooldown <= 0);
    let packs = `${ready.length}/${pickups.length}`;
    if (!ready.length) packs += ` (${Math.ceil(Math.min(...pickups.map((p) => p.cooldown)))}s)`;

    let alert = '', alertKind = '';
    if (playing) {
      if (incomingFire()) { alert = 'INCOMING FIRE'; alertKind = 'bad'; }
      else if (player.hp <= 30) {
        const near = Math.min(...ready.map((p) => Math.hypot(p.x - player.x, p.z - player.z)));
        alert = ready.length ? `LOW HEALTH · PACK ${Math.round(near)}m AWAY` : 'LOW HEALTH';
        alertKind = 'warn';
      } else if (foe.action === 'heal') { alert = `${avatar.name.toUpperCase()} IS GOING FOR HEALTH`; alertKind = 'warn'; }
    } else if (state === 'countdown') {
      alert = score.you === WIN_ROUNDS - 1 || score.foe === WIN_ROUNDS - 1 ? 'MATCH POINT' : 'GET READY';
      alertKind = 'good';
    } else if (state === 'roundEnd') {
      const over = score.you >= WIN_ROUNDS || score.foe >= WIN_ROUNDS;
      alert = `${over ? 'RESULTS' : 'NEXT ROUND'} IN ${Math.max(1, Math.ceil(timer))}`;
      alertKind = 'good';
    }

    const [action, actionKind] = ACTIONS[foe.action];
    Hud.update({
      time: roundTime, action, actionKind, sight, fireText, fireReady, packs, alert, alertKind,
      ...stats, yaw: player.yaw,
      tag: sight && foe.hp > 0 ? { x: foe.x, y: 3.1, z: foe.z, hp: foe.hp / avatar.hp, label: `${avatar.name} ${foe.hp}` } : null,
    }, project);
  }

  const setText = (id, v) => { const el = $(id); v = String(v); if (el.textContent !== v) el.textContent = v; };
  function updateHud() {
    setText('score-you', score.you);
    setText('score-foe', score.foe);
    setText('hp-you-text', player.hp);
    setText('hp-foe-text', foe.hp);
    $('hp-you').style.width = player.hp + '%';
    $('hp-foe').style.width = (foe.hp / avatar.hp) * 100 + '%';
    document.querySelector('.meter.left').classList.toggle('low', player.hp <= 30);
    $('charge').style.width = (1 - player.cooldown / PLAYER_COOLDOWN) * 100 + '%';
    setText('charge-text', player.cooldown > 0 ? 'CHARGING' : 'READY');
    setText('distance', Math.round(Math.hypot(foe.x - player.x, foe.z - player.z)) + 'm');
    if (state === 'playing') {
      $('crosshair').classList.toggle('locked', aimingAtFoe());
      const rel = wrap(yawTo(foe.x - player.x, foe.z - player.z) - player.yaw);
      const th = $('threat');
      th.style.opacity = Math.abs(rel) > 0.8 ? 0.9 : 0;
      th.style.transform = `rotate(${-rel}rad)`;
    } else {
      $('threat').style.opacity = 0;
    }
    const low = player.hp <= 30 && state === 'playing' ? 0.25 + Math.sin(clock * 5) * 0.1 : 0;
    $('damage').style.opacity = Math.max(damageFx * 0.8, low);
    drawMinimap();
    camera.updateMatrixWorld();
    updateStatusHud();
  }

  function render(dt) {
    clock += dt;
    beacon.rotation.y += dt;
    beacon.position.y = 7.5 + Math.sin(clock * 2) * 0.3;
    pickups.forEach((p, i) => { p.mesh.rotation.y += dt * 2; p.mesh.position.y = 1 + Math.sin(clock * 3 + i) * 0.15; });

    foeModel.position.set(foe.x, 0, foe.z);
    foeModel.rotation.y = foe.yaw;
    model.animate(foe.walk, clock);
    model.mats.forEach((m) => m.emissive.setRGB(hitFlash, hitFlash * 0.6, hitFlash * 0.3));

    if (state === 'menu' || state === 'matchEnd') {
      gun.visible = false;
      const a = clock * 0.08;
      camera.position.set(Math.cos(a) * 20, 11, Math.sin(a) * 20);
      camera.lookAt(0, 1, 0);
      $('damage').style.opacity = 0;
    } else {
      const dead = player.hp <= 0;
      const eye = dead ? Math.max(0.5, EYE - (2.8 - timer) * 3) : EYE;
      camera.position.set(player.x + (Math.random() - 0.5) * shake * 0.12, eye + Math.sin(bob) * 0.03, player.z);
      camera.rotation.set(0, player.yaw, dead ? Math.min(0.35, (2.8 - timer)) : 0);
      const narrow = camera.aspect < 1 ? 0.6 : 1;
      gun.position.set(GUN_POS.x * narrow + Math.cos(bob * 0.5) * 0.004, GUN_POS.y + Math.abs(Math.sin(bob * 0.5)) * 0.005, GUN_POS.z + recoil * 0.03);
      gun.rotation.x = recoil * 0.08;
      flash.visible = recoil > 0.7;
      updateHud();
    }
    renderer.render(scene, camera);
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (!paused) update(dt);
    render(paused ? 0 : dt);
    requestAnimationFrame(frame);
  }

  setAvatar(0);
  toMenu();
  requestAnimationFrame(frame);

  // Read-only snapshot of the match, handy for debugging from the console.
  window.neonDuel = {
    get state() {
      return { state, paused, level, avatar: avatar.id, round, score: { ...score }, stats: { ...stats },
        player: { x: player.x, z: player.z, yaw: player.yaw, hp: player.hp },
        foe: { x: foe.x, z: foe.z, hp: foe.hp, action: foe.action } };
    },
  };
})();
