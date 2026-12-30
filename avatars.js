// Enemy avatar definitions. Each model faces -z, stands on y = 0, and has a
// solid torso at eye height (y = 1.6) so it lines up with the crosshair.
// Multipliers (speed, cooldown, damage, dodge, shotSpeed) scale the chosen difficulty.
window.ENEMY_AVATARS = (() => {
  'use strict';

  function kit(color) {
    const root = new THREE.Group();
    const mats = [];
    const mat = (c, extra = {}) => {
      const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.2, emissive: 0x000000, ...extra });
      mats.push(m);
      return m;
    };
    const glow = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    const add = (geo, m, x, y, z, parent = root) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };
    const box = (w, h, d, m, x, y, z, p) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, p);
    const ball = (r, m, x, y, z, sx = 1, sy = 1, sz = 1, p) => {
      const b = add(new THREE.SphereGeometry(r, 20, 16), m, x, y, z, p);
      b.scale.set(sx, sy, sz);
      return b;
    };
    const cyl = (rt, rb, h, m, x, y, z, seg = 16, p) => add(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z, p);
    const group = (x, y, z, p = root) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      p.add(g);
      return g;
    };
    return { root, mats, mat, glow, add, box, ball, cyl, group };
  }

  // Armoured combat robot (the original opponent).
  function buildSentinel(color) {
    const k = kit(color);
    const { box, group, glow } = k;
    const armor = k.mat(0xb8c0d0, { roughness: 0.35, metalness: 0.4 });
    const joints = k.mat(0x2a2f40, { roughness: 0.5, metalness: 0.4 });
    box(0.8, 0.75, 0.5, armor, 0, 1.35, 0);
    box(0.5, 0.2, 0.36, joints, 0, 0.9, 0);
    box(0.24, 0.24, 0.06, glow, 0, 1.42, -0.27).rotation.z = Math.PI / 4;
    box(0.3, 0.4, 0.06, glow, 0, 1.35, 0.27);
    box(0.46, 0.38, 0.42, armor, 0, 1.98, 0);
    box(0.4, 0.1, 0.06, glow, 0, 2.0, -0.22);
    box(0.04, 0.3, 0.04, joints, 0.15, 2.3, 0);
    box(0.08, 0.08, 0.08, glow, 0.15, 2.47, 0);
    const legs = [-0.2, 0.2].map((x) => {
      const leg = group(x, 0.85, 0);
      box(0.24, 0.8, 0.28, joints, 0, -0.4, 0, leg);
      box(0.28, 0.3, 0.32, armor, 0, -0.5, 0, leg);
      box(0.3, 0.12, 0.42, armor, 0, -0.79, -0.05, leg);
      return leg;
    });
    [-0.55, 0.55].forEach((x) => {
      box(0.3, 0.28, 0.4, armor, x, 1.62, 0);
      box(0.18, 0.5, 0.2, joints, x, 1.3, -0.05);
    });
    box(0.2, 0.2, 0.8, joints, 0.55, 1.3, -0.4);
    box(0.22, 0.22, 0.08, glow, 0.55, 1.3, -0.8);
    return {
      ...k, muzzle: 0.55,
      animate(walk) {
        const s = Math.sin(walk) * 0.6;
        legs[0].rotation.x = s; legs[1].rotation.x = -s;
        k.root.position.y = Math.abs(Math.sin(walk)) * 0.06;
      },
    };
  }

  // Big-headed alien with a ray gun.
  function buildAlien(color) {
    const k = kit(color);
    const { ball, cyl, group, glow, add } = k;
    const skin = k.mat(0x7bd65a, { roughness: 0.5, metalness: 0 });
    const suit = k.mat(0x6a3fb5, { roughness: 0.4, metalness: 0.3 });
    const eye = new THREE.MeshStandardMaterial({ color: 0x050508, roughness: 0.1, metalness: 0.5 });
    const metal = k.mat(0xc0c8d8, { metalness: 0.5, roughness: 0.3 });
    ball(0.42, suit, 0, 1.3, 0, 1, 1.15, 0.75);
    cyl(0.36, 0.36, 0.1, glow, 0, 1.08, 0).scale.z = 0.8;
    ball(0.12, glow, 0, 1.4, -0.3, 1, 1, 0.5);
    cyl(0.1, 0.13, 0.25, skin, 0, 1.8, 0);
    const head = group(0, 2.15, 0);
    ball(0.45, skin, 0, 0.12, 0, 1.1, 0.95, 1, head);
    ball(0.3, skin, 0, -0.15, -0.05, 0.95, 1, 0.95, head);
    [-1, 1].forEach((s) => {
      const e = ball(0.15, eye, s * 0.2, 0.05, -0.38, 1.25, 0.7, 0.5, head);
      e.rotation.z = s * 0.45;
      e.rotation.y = -s * 0.35;
      const ant = cyl(0.02, 0.025, 0.4, skin, s * 0.25, 0.62, 0, 8, head);
      ant.rotation.z = -s * 0.4;
      ball(0.07, glow, s * 0.33, 0.82, 0, 1, 1, 1, head);
    });
    const legs = [-0.18, 0.18].map((x) => {
      const leg = group(x, 0.95, 0);
      cyl(0.11, 0.08, 0.85, suit, 0, -0.42, 0, 12, leg);
      ball(0.14, skin, 0, -0.86, -0.08, 1, 0.65, 1.6, leg);
      return leg;
    });
    const arm = group(-0.45, 1.55, 0);
    cyl(0.08, 0.07, 0.6, suit, 0, -0.28, 0, 10, arm);
    ball(0.11, skin, 0, -0.62, 0, 1, 1, 1, arm);
    cyl(0.08, 0.07, 0.5, suit, 0.48, 1.42, -0.2, 10).rotation.x = Math.PI / 2 - 0.3;
    cyl(0.1, 0.13, 0.45, metal, 0.5, 1.38, -0.55, 14).rotation.x = Math.PI / 2;
    [0, 1, 2].forEach((i) => add(new THREE.TorusGeometry(0.14 - i * 0.02, 0.03, 8, 18), glow, 0.5, 1.38, -0.6 - i * 0.1));
    ball(0.08, glow, 0.5, 1.38, -0.92);
    return {
      ...k, muzzle: 0.5,
      animate(walk, t) {
        const s = Math.sin(walk * 1.2) * 0.7;
        legs[0].rotation.x = s; legs[1].rotation.x = -s;
        arm.rotation.x = -s;
        head.rotation.z = Math.sin(t * 3) * 0.08;
        k.root.position.y = Math.abs(Math.sin(walk * 1.2)) * 0.08;
      },
    };
  }

  // Hulking lava golem.
  function buildGolem(color) {
    const k = kit(color);
    const { add, group, glow, box } = k;
    const rock = k.mat(0x8a7468, { roughness: 0.95, metalness: 0, flatShading: true });
    const dark = k.mat(0x5a4a46, { roughness: 0.95, metalness: 0, flatShading: true });
    const chunk = (r, m, x, y, z, sx = 1, sy = 1, sz = 1, p) => {
      const c = add(new THREE.DodecahedronGeometry(r, 0), m, x, y, z, p);
      c.scale.set(sx, sy, sz);
      c.rotation.set(x * 3 + y, y * 2 + z, z * 5 + x);
      return c;
    };
    chunk(0.62, rock, 0, 1.6, 0, 1.15, 1, 0.8);
    chunk(0.42, dark, 0, 1.0, 0, 1.1, 0.8, 0.8);
    add(new THREE.OctahedronGeometry(0.2), glow, 0, 1.6, -0.48);
    box(0.5, 0.05, 0.1, glow, 0.3, 1.75, -0.4).rotation.z = 0.5;
    box(0.45, 0.05, 0.1, glow, -0.3, 1.42, -0.4).rotation.z = 0.5;
    box(0.6, 0.06, 0.1, glow, 0, 1.6, 0.48).rotation.z = -0.4;
    chunk(0.32, dark, 0, 2.3, -0.08, 1.1, 0.85, 1);
    [-0.13, 0.13].forEach((x) => { box(0.13, 0.07, 0.08, glow, x, 2.33, -0.38).rotation.z = x * 2.5; });
    box(0.24, 0.05, 0.08, glow, 0, 2.17, -0.36);
    [-1, 1].forEach((s) => {
      const spike = add(new THREE.ConeGeometry(0.13, 0.55, 5), glow, s * 0.75, 2.35, 0.05);
      spike.rotation.z = -s * 0.4;
    });
    const legs = [-0.32, 0.32].map((x) => {
      const leg = group(x, 0.9, 0);
      chunk(0.3, dark, 0, -0.3, 0, 1, 1.3, 1, leg);
      chunk(0.32, rock, 0, -0.65, -0.05, 1.05, 0.9, 1.2, leg);
      return leg;
    });
    const arms = [-1, 1].map((s) => {
      const arm = group(s * 0.85, 1.95, 0);
      chunk(0.4, rock, 0, 0, 0, 1, 0.9, 1, arm);
      chunk(0.25, dark, s * 0.08, -0.5, 0, 1, 1.4, 1, arm);
      chunk(0.34, rock, s * 0.1, -0.95, -0.1, 1, 1, 1, arm);
      add(new THREE.TorusGeometry(0.25, 0.04, 6, 12), glow, s * 0.1, -0.72, -0.05, arm).rotation.x = Math.PI / 2;
      return arm;
    });
    return {
      ...k, muzzle: 0.6,
      animate(walk, t) {
        const s = Math.sin(walk * 0.8);
        legs[0].rotation.x = s * 0.4; legs[1].rotation.x = -s * 0.4;
        arms[0].rotation.x = -s * 0.35 + 0.15; arms[1].rotation.x = s * 0.35 + 0.15;
        k.root.rotation.z = s * 0.04;
        k.root.position.y = Math.abs(s) * 0.05 + Math.sin(t * 2) * 0.01;
      },
    };
  }

  // Hovering one-eyed drone with orbiting rings.
  function buildDrone(color) {
    const k = kit(color);
    const { add, ball, cyl, group, glow, box } = k;
    const shell = k.mat(0xe8e2d0, { roughness: 0.3, metalness: 0.3 });
    const dark = k.mat(0x23283a, { roughness: 0.4, metalness: 0.5 });
    const core = group(0, 1.6, 0);
    ball(0.58, shell, 0, 0, 0, 1, 0.9, 1, core);
    add(new THREE.TorusGeometry(0.58, 0.06, 10, 32), dark, 0, 0, 0, core).rotation.x = Math.PI / 2;
    cyl(0.3, 0.34, 0.2, dark, 0, 0.02, -0.5, 24, core).rotation.x = Math.PI / 2;
    ball(0.2, glow, 0, 0.02, -0.6, 1, 1, 0.5, core);
    ball(0.07, dark, 0, 0.02, -0.7, 1, 1, 0.5, core);
    cyl(0.25, 0.15, 0.3, dark, 0, -0.6, 0, 16, core);
    const flame = add(new THREE.ConeGeometry(0.14, 0.5, 12), glow, 0, -0.98, 0, core);
    flame.rotation.x = Math.PI;
    const halo = group(0, 0, 0, core);
    const ring = add(new THREE.TorusGeometry(0.85, 0.035, 8, 40), glow, 0, 0, 0, halo);
    ring.rotation.x = Math.PI / 2.4;
    const ring2 = add(new THREE.TorusGeometry(0.95, 0.03, 8, 40), dark, 0, 0, 0, halo);
    ring2.rotation.x = -Math.PI / 2.6;
    const pods = [-1, 1].map((s) => {
      const pod = group(s * 1.0, -0.15, -0.1);
      pod.position.y = 1.4;
      ball(0.2, dark, 0, 0, 0, 1, 1, 1.5, pod);
      cyl(0.07, 0.09, 0.45, shell, 0, 0, -0.4, 10, pod).rotation.x = Math.PI / 2;
      ball(0.09, glow, 0, 0, -0.64, 1, 1, 1, pod);
      box(0.04, 0.3, 0.3, glow, 0, 0.25, 0.1, pod);
      return pod;
    });
    return {
      ...k, muzzle: 0,
      animate(walk, t) {
        core.position.y = 1.6 + Math.sin(t * 3) * 0.08;
        halo.rotation.y = t * 2;
        flame.scale.y = 0.8 + Math.sin(t * 30) * 0.2;
        pods.forEach((p, i) => { p.position.y = 1.4 + Math.sin(t * 3 + 1 + i * 2) * 0.1; });
      },
    };
  }

  return [
    {
      id: 'sentinel', name: 'Sentinel', role: 'Balanced', color: 0xff3d6e,
      desc: 'Combat robot with steady aim and even stats.',
      hp: 100, speed: 1, cooldown: 1, damage: 1, dodge: 1, shotSpeed: 1, burst: 1,
      ratings: { Health: 3, Speed: 3, Power: 3 }, build: buildSentinel,
    },
    {
      id: 'alien', name: 'Zorblax', role: 'Agile', color: 0xc77dff,
      desc: 'Quick alien that dodges often but has less health.',
      hp: 80, speed: 1.3, cooldown: 0.9, damage: 0.9, dodge: 1.6, shotSpeed: 1.1, burst: 1,
      ratings: { Health: 2, Speed: 5, Power: 2 }, build: buildAlien,
    },
    {
      id: 'golem', name: 'Magma Golem', role: 'Tank', color: 0xff7a1a,
      desc: 'Slow and tough. Its fireballs hit hard.',
      hp: 150, speed: 0.7, cooldown: 1.5, damage: 1.6, dodge: 0.2, shotSpeed: 0.85, burst: 1, shotSize: 1.6,
      ratings: { Health: 5, Speed: 1, Power: 5 }, build: buildGolem,
    },
    {
      id: 'drone', name: 'Wisp Drone', role: 'Burst fire', color: 0xffd23d,
      desc: 'Hovering drone that fires in three-shot bursts.',
      hp: 90, speed: 1.1, cooldown: 1.8, damage: 0.55, dodge: 1.1, shotSpeed: 1.15, burst: 3, shotSize: 0.8,
      ratings: { Health: 2, Speed: 4, Power: 3 }, build: buildDrone,
    },
  ];
})();
