// Live status panels, event feed, alerts and floating combat text.
window.Hud = (() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const FEED_MAX = 6, FEED_LIFE = 8;
  let feed = [], floats = [], hurtLife = 0, hurtYaw = 0, visible = true;

  const text = (id, v) => { const el = $(id); v = String(v); if (el.textContent !== v) el.textContent = v; };
  const cls = (id, v) => { const el = $(id); if (el.className !== v) el.className = v; };
  const fmtTime = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

  // kind: 'good' | 'bad' | 'info' | 'heal'. Repeats with the same key merge into one line.
  function log(msg, kind = 'info', key = null, amount = 0) {
    const last = key && feed.find((f) => f.key === key && f.age < 2.5);
    if (last) {
      feed.splice(feed.indexOf(last), 1);
      feed.unshift(last);
      $('feed').prepend(last.el);
      last.count++;
      last.amount += amount;
      last.age = 0;
      last.el.textContent = msg(last.amount, last.count);
      last.el.style.opacity = 1;
      return;
    }
    const el = document.createElement('li');
    el.className = kind;
    el.textContent = key ? msg(amount, 1) : msg;
    $('feed').prepend(el);
    feed.unshift({ el, key, amount, count: 1, age: 0 });
    while (feed.length > FEED_MAX) feed.pop().el.remove();
  }

  function float(label, kind, world) {
    const el = document.createElement('div');
    el.className = 'float ' + kind;
    el.textContent = label;
    $('floats').appendChild(el);
    floats.push({ el, world, age: 0, drift: (Math.random() - 0.5) * 50 });
  }

  function hurt(yaw) { hurtYaw = yaw; hurtLife = 1; }

  function clear() {
    feed.forEach((f) => f.el.remove());
    floats.forEach((f) => f.el.remove());
    feed = []; floats = []; hurtLife = 0;
  }

  function setup(info) {
    clear();
    text('intel-name', info.name.toUpperCase());
    text('intel-level', info.level.toUpperCase());
    $('intel').style.setProperty('--a', info.color);
    $('intel-traits').innerHTML = info.traits.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  }

  function tick(dt) {
    for (const f of feed) {
      f.age += dt;
      f.el.style.opacity = Math.max(0, Math.min(1, FEED_LIFE - f.age));
    }
    feed = feed.filter((f) => { if (f.age < FEED_LIFE) return true; f.el.remove(); return false; });
    for (const f of floats) f.age += dt;
    floats = floats.filter((f) => { if (f.age < 0.9) return true; f.el.remove(); return false; });
    hurtLife = Math.max(0, hurtLife - dt * 1.2);
  }

  function update(s, project) {
    text('round-time', fmtTime(s.time));
    text('intel-action', s.action);
    cls('intel-action', s.actionKind);
    text('intel-sight', s.sight ? 'Can see you' : 'No line of sight');
    cls('intel-sight', s.sight ? 'bad' : 'good');
    text('intel-fire', s.fireText);
    $('intel-fire-bar').style.width = `${Math.round(s.fireReady * 100)}%`;
    text('stat-live-acc', s.shots ? `${Math.round((s.hits / s.shots) * 100)}% (${s.hits}/${s.shots})` : '–');
    text('stat-dealt', s.dealt);
    text('stat-taken', s.taken);
    text('stat-packs', s.packs);

    text('alert', s.alert || '');
    cls('alert', s.alert ? s.alertKind : '');

    const tag = $('foe-tag');
    const p = s.tag && project(s.tag.x, s.tag.y, s.tag.z);
    tag.style.display = p ? 'block' : 'none';
    if (p) {
      tag.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
      $('foe-tag-bar').style.width = `${s.tag.hp * 100}%`;
      text('foe-tag-name', s.tag.label);
    }

    for (const f of floats) {
      const q = f.world ? project(f.world.x, f.world.y, f.world.z) : { x: innerWidth / 2, y: innerHeight * 0.6 };
      f.el.style.display = q ? 'block' : 'none';
      if (!q) continue;
      f.el.style.transform = `translate(${q.x + f.drift}px, ${q.y - f.age * 60}px) translate(-50%, -50%)`;
      f.el.style.opacity = 1 - f.age / 0.9;
    }

    const h = $('hurt-dir');
    h.style.opacity = hurtLife;
    if (hurtLife > 0) h.style.transform = `rotate(${-(hurtYaw - s.yaw)}rad)`;
  }

  function toggle() {
    visible = !visible;
    $('hud').classList.toggle('compact', !visible);
    return visible;
  }

  return { log, float, hurt, clear, setup, tick, update, toggle };
})();
