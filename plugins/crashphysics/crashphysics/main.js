// CrashPhysics: Abpraller, Dreher, Überschläge und Schaden für Ring Frei!
const F = { leicht: 0.6, normal: 1, wild: 1.8 };
const STOSS = 2.2;      // m/s Geschwindigkeitssprung in einem Rechenschritt = Aufprall (Bremsen bleibt unter 1)
const DREHER = 6, FLUG = 16; // ab dieser Wucht
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const welt = c => { const co = Math.cos(c.h), si = Math.sin(c.h); return { x: co * c.vx - si * c.vy, z: si * c.vx + co * c.vy }; };

// ---------- Demoliertes Aussehen ----------
const zufall = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };

export function demolierer(THREE) {
  const kaputt = new Map(); // Automodell → gemerkter Originalzustand
  const teile = (model) => model.group.children.filter(o => o.isMesh && o.geometry?.attributes.position
    && o.rotation.x === 0 && o.rotation.y === 0 && o.rotation.z === 0 && o.scale.x === 1);

  const merke = model => {
    let k = kaputt.get(model);
    if (k) return k;
    k = { meshes: teile(model).map(m => ({ m, pos: m.geometry.attributes.position.array.slice() })), glas: [], lack: null, treffer: 0 };
    const tex = model.paint?.map, bild = tex?.image;
    if (bild?.getContext) {
      const kopie = document.createElement('canvas'); kopie.width = bild.width; kopie.height = bild.height;
      kopie.getContext('2d').drawImage(bild, 0, 0);
      k.lack = { tex, bild, kopie };
    }
    kaputt.set(model, k);
    return k;
  };

  // hx: vorne (+) / hinten, hz: rechts (+) / links, in Metern vom Automittelpunkt
  const beule = (model, hx, hz, tiefe, dach = false) => {
    const k = merke(model), v = model.v, R = dach ? 1.6 : 1.25;
    k.treffer++;
    for (const { m } of k.meshes) {
      const a = m.geometry.attributes.position, o = m.position;
      for (let i = 0; i < a.count; i++) {
        let x = a.getX(i) + o.x, y = a.getY(i) + o.y, z = a.getZ(i) + o.z;
        const d = Math.hypot(x - hx, z - hz);
        if (d > R || (dach && y < 0.65)) continue;
        const f = (1 - d / R) ** 0.7, n = zufall(x, y, z), n2 = zufall(z, x, y);
        if (dach) {
          y -= tiefe * f * (0.5 + n);
          x += (n2 - 0.5) * tiefe * f;
        } else {
          const l = Math.hypot(hx, hz) || 1;
          x -= hx / l * tiefe * f * (0.4 + 1.2 * n);
          z -= hz / l * tiefe * f * (0.4 + 1.2 * n);
          y += (n2 - 0.55) * tiefe * f * 0.9; // zerknittert
        }
        a.setXYZ(i, x - o.x, Math.max(0.06, y) - o.y, z - o.z);
      }
      a.needsUpdate = true;
      m.geometry.computeVertexNormals();
      m.geometry.computeBoundingSphere();
    }
    kratzer(k, v, hx, hz, tiefe);
    // Räder an der Aufprallstelle stehen schief
    if (tiefe > 0.18) for (const w of model.wheels) {
      if (Math.hypot(w.h.position.x - hx, w.h.position.z - hz) < 1.4) w.h.rotation.x = (w.h.position.z > 0 ? 1 : -1) * Math.min(0.35, tiefe);
    }
    if (k.treffer >= 2 || tiefe > 0.25) splittern(k, model);
  };

  const kratzer = (k, v, hx, hz, tiefe) => {
    if (!k.lack) return;
    const { bild, tex } = k.lack, g = bild.getContext('2d'), W = bild.width, H = bild.height;
    const u = Math.min(1, Math.max(0, hx / v.len + 0.5));
    // Höhe in der Textur: 0 = rechte Seite, 0.25 = oben, 0.5 = linke Seite
    const seite = Math.abs(hz) > v.wid * 0.3 ? (hz > 0 ? [0.04] : [0.46]) : [0.15, 0.25, 0.35];
    g.save();
    for (const t of seite) {
      const X = u * W, Y = H - t * H;
      for (let i = 0; i < 22; i++) {
        g.strokeStyle = ['#15161a', '#6d7278', '#c9ced3', '#3a2a1c'][i % 4];
        g.lineWidth = (0.4 + Math.random() * 2.2) * W / 512;
        g.beginPath();
        let x = X + (Math.random() - 0.5) * W * 0.2, y = Y + (Math.random() - 0.5) * H * 0.12;
        g.moveTo(x, y);
        for (let j = 0; j < 3; j++) g.lineTo(x += (Math.random() - 0.5) * W * 0.06, y += (Math.random() - 0.5) * H * 0.04);
        g.stroke();
      }
      g.globalAlpha = Math.min(0.75, tiefe * 2);
      g.fillStyle = '#1a1714';
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.ellipse(X + (Math.random() - 0.5) * W * 0.14, Y + (Math.random() - 0.5) * H * 0.08, Math.random() * W * 0.025, Math.random() * H * 0.025, Math.random() * 3, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    g.restore();
    tex.needsUpdate = true;
  };

  // Scheiben werden matt und rissig (eigenes Material, das Original teilen sich alle Autos)
  const splittern = (k, model) => {
    if (k.glas.length) return;
    for (const m of model.cabin) {
      if (m.material === model.paint) continue;
      const neu = m.material.clone();
      neu.color.set('#7f8d96'); neu.roughness = 0.75; neu.metalness = 0.15;
      k.glas.push({ m, alt: m.material, neu });
      m.material = neu;
    }
  };

  const heile = model => {
    const k = kaputt.get(model);
    if (!k) return;
    for (const { m, pos } of k.meshes) {
      m.geometry.attributes.position.array.set(pos);
      m.geometry.attributes.position.needsUpdate = true;
      m.geometry.computeVertexNormals();
      m.geometry.computeBoundingSphere();
    }
    if (k.lack) {
      const g = k.lack.bild.getContext('2d');
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(k.lack.kopie, 0, 0); g.restore();
      k.lack.tex.needsUpdate = true;
    }
    for (const { m, alt, neu } of k.glas) { m.material = alt; neu.dispose(); }
    for (const w of model.wheels) w.h.rotation.x = 0;
    kaputt.delete(model);
  };

  return { beule, heile, alle: () => [...kaputt.keys()].forEach(heile) };
}

export default api => {
  let damage = 0, pull = 1, stun = 0, spin = 0, cool = 0, last = null, fresh = true, base = null;
  const fliegt = new Map(); // Auto-ID → laufender Überschlag
  const rauch = new Map();  // Auto-ID → Schaden der anderen

  const demo = demolierer(api.THREE);
  const brocken = []; // abgerissene Blechteile auf der Strecke
  const weg = i => { const b = brocken.splice(i, 1)[0]; b.m.removeFromParent(); b.m.geometry.dispose(); b.m.material.dispose(); };
  const raeumen = () => { while (brocken.length) weg(0); };
  api.cleanup(() => { demo.alle(); raeumen(); });
  const abreissen = (g, e, n) => {
    const T = api.THREE, st = e.st;
    if (!g.scene) return;
    for (let i = 0; i < n; i++) {
      const m = new T.Mesh(new T.BoxGeometry(0.25 + Math.random() * 0.6, 0.04, 0.15 + Math.random() * 0.4),
        new T.MeshStandardMaterial({ color: Math.random() < 0.7 ? e.color : '#141518', roughness: 0.5, metalness: 0.4 }));
      m.position.set(st.x, st.y + 0.8, st.z);
      g.scene.add(m);
      brocken.push({ m, boden: st.y + 0.05, alter: 0,
        vx: Math.cos(st.h) * st.vx * 0.4 + (Math.random() - 0.5) * 9, vy: 2 + Math.random() * 5, vz: Math.sin(st.h) * st.vx * 0.4 + (Math.random() - 0.5) * 9 });
    }
    while (brocken.length > 60) weg(0);
  };

  const box = api.hud();
  api.css('.plug-crashphysics{position:absolute;left:50%;bottom:110px;transform:translateX(-50%);width:180px;font:italic 800 16px/1.2 "Barlow Condensed",sans-serif;color:#fff;text-align:center;text-transform:uppercase;text-shadow:0 1px 3px #000}.plug-crashphysics i{display:block;height:8px;margin-top:3px;background:#0008}.plug-crashphysics b{display:block;height:100%}.touch .plug-crashphysics{bottom:190px}');
  box.hidden = true;
  const zeige = () => {
    box.hidden = !api.settings.schaden || damage < 0.01;
    box.innerHTML = `Schaden ${Math.round(damage * 100)} %<i><b style="width:${damage * 100}%;background:hsl(${50 - damage * 50},100%,50%)"></b></i>`;
  };

  const heil = () => {
    const g = api.game;
    damage = stun = spin = 0; last = null; zeige();
    if (g?.me && !g.replay) { demo.heile(g.me.model); fliegt.delete(g.me.id); api.send({ heil: true }); }
  };
  const neu = () => { damage = stun = spin = cool = 0; last = null; fliegt.clear(); rauch.clear(); demo.alle(); raeumen(); zeige(); };
  api.on('start', neu);
  api.on('end', neu);

  const truemmer = (g, st, n) => {
    for (let i = 0; i < n; i++) g.parts.emit(st.x + Math.random() - 0.5, st.y + 0.5, st.z + Math.random() - 0.5,
      (Math.random() - 0.5) * 14, 2 + Math.random() * 6, (Math.random() - 0.5) * 14,
      Math.random() < 0.5 ? [0.08, 0.08, 0.09] : [1, 0.6, 0.15], 0.16, 0.5 + Math.random() * 0.6, 1, 0);
  };
  const flug = (id, wucht, s) => {
    const drehungen = wucht > 32 ? 2 : 1;
    fliegt.set(id, { t: 0, dauer: 0.9 + 0.5 * drehungen, winkel: s * drehungen * Math.PI * 2, hoch: clamp(wucht * 0.09, 1.2, 4) });
  };

  const crash = (dv, ax, az, c, g) => {
    const wucht = dv * F[api.settings.staerke];
    cool = 0.5;
    // Zusätzlicher Abpraller in Richtung des Stoßes
    const k = clamp(wucht * 0.02, 0, 0.45), co = Math.cos(c.h), si = Math.sin(c.h);
    c.vx += (ax * co + az * si) * k;
    c.vy += (-ax * si + az * co) * k;
    // Beule dort, woher der Stoß kam
    let beulen = null;
    if (api.settings.beulen && wucht >= 3) {
      const vor = ax * co + az * si, quer = -ax * si + az * co, v = g.me.model.v;
      const t = Math.min(v.len / 2 / (Math.abs(vor) || 1e-6), v.wid / 2 / (Math.abs(quer) || 1e-6));
      beulen = { x: -vor * t, z: -quer * t, t: clamp(wucht * 0.022, 0.1, 0.55) };
      demo.beule(g.me.model, beulen.x, beulen.z, beulen.t);
      abreissen(g, g.me, Math.min(8, Math.floor(wucht / 4)));
    }
    if (wucht < DREHER) { if (beulen) api.send({ w: 0, beulen }); return false; }
    // Drehrichtung: von welcher Seite kam der Stoß?
    const s = (-ax * si + az * co) >= 0 ? 1 : -1;
    spin = s * clamp(wucht * 0.3, 2, 7);
    stun = clamp(0.3 + wucht * 0.05, 0.4, 2.2);
    if (api.settings.schaden) { damage = Math.min(1, damage + (wucht - DREHER + 1) / 55); pull = -s; zeige(); }
    truemmer(g, c, Math.min(40, Math.round(wucht * 1.5)));
    g.shake = 1;
    api.audio.crash(wucht);
    const hoch = api.settings.ueberschlag && wucht >= FLUG;
    if (hoch) { flug(g.me.id, wucht, s); stun = Math.max(stun, fliegt.get(g.me.id).dauer); g.hud.say('Überschlag!'); }
    api.send({ beulen, w: Math.round(wucht), s, hoch, d: Math.round(damage * 100) / 100 });
    return true;
  };

  api.on('input', (ctl, g) => {
    if (g.replay || !g.me) return;
    const c = g.cur, inp = ctl.inp, dt = ctl.dt;
    if (fresh) { base = { steer: inp.steer, thr: inp.thr }; fresh = false; }
    cool -= dt;

    let v = welt(c), getroffen = false;
    if (last && Math.hypot(c.x - last.px, c.z - last.pz) > 8) heil(); // versetzt worden
    if (last && cool <= 0) {
      const ax = v.x - last.x, az = v.z - last.z, dv = Math.hypot(ax, az);
      if (dv > STOSS) { getroffen = crash(dv, ax, az, c, g); v = welt(c); }
    }
    last = { x: v.x, z: v.z, px: c.x, pz: c.z };

    let steer = base.steer, thr = base.thr;
    if (damage > 0 && api.settings.schaden) {
      thr *= 1 - 0.45 * damage;                                      // weniger Leistung
      if (Math.abs(c.vx) > 5) steer = clamp(steer + pull * damage * 0.16, -1, 1); // Lenkung zieht schief
      ctl.auto = true;
    }
    if (stun > 0) {
      stun -= dt;
      c.r = spin;
      spin *= Math.exp(-dt * 1.1);
      steer = 0; thr = 0;
      ctl.auto = true;
    }
    if (getroffen) ctl.auto = true; // veränderte Physik zählt nicht als Bestzeit
    inp.steer = steer; inp.thr = thr;
  });

  api.on('message', (m, von) => {
    const g = api.game;
    if (!g || g.replay) return;
    for (const e of g.cars.values()) {
      if (e.pid !== von.id || e === g.me) continue;
      if (m.heil) { demo.heile(e.model); rauch.delete(e.id); fliegt.delete(e.id); continue; }
      const b = m.beulen;
      if (b && api.settings.beulen) {
        demo.beule(e.model, clamp(+b.x || 0, -3, 3), clamp(+b.z || 0, -1.5, 1.5), clamp(+b.t || 0, 0, 0.55));
        abreissen(g, e, 3);
      }
      const wucht = clamp(+m.w || 0, 0, 80);
      rauch.set(e.id, clamp(+m.d || 0, 0, 1));
      truemmer(g, e.st, Math.min(30, wucht));
      if (m.hoch) flug(e.id, wucht, m.s > 0 ? 1 : -1);
    }
  });

  // R setzt zurück und repariert (greift vor dem Zurücksetzen)
  api.key('KeyR', 'Reparieren', heil);

  api.on('frame', (g, dt) => {
    fresh = true;
    if (g.replay) return;
    const innen = g.mode === 'cockpit' || g.mode === 'haube';

    for (const [id, f] of fliegt) {
      const e = g.cars.get(id);
      f.t += dt;
      const u = f.t / f.dauer;
      if (!e || u >= 1) {
        fliegt.delete(id);
        if (e) {
          truemmer(g, e.st, 16); api.audio.crash(8); g.shake = Math.max(g.shake, 0.6);
          if (api.settings.beulen) { // Dach eingedrückt
            demo.beule(e.model, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.6, 0.28, true);
            abreissen(g, e, 6);
          }
        }
        continue;
      }
      const a = f.winkel * u;
      if (e === g.me && innen) g.cam.rotateZ(Math.sin(a) * 0.5);
      else {
        e.model.group.position.y += f.hoch * Math.sin(Math.PI * u) + (1 - Math.cos(a)) * 0.7;
        e.model.group.rotateX(a);
      }
    }

    for (let i = brocken.length - 1; i >= 0; i--) {
      const b = brocken[i], p = b.m.position;
      if ((b.alter += dt) > 25) { weg(i); continue; }
      if (p.y <= b.boden && Math.abs(b.vy) < 1) continue; // liegt
      b.vy -= 9.81 * dt; p.x += b.vx * dt; p.y += b.vy * dt; p.z += b.vz * dt;
      b.m.rotation.x += dt * 7; b.m.rotation.z += dt * 5;
      if (p.y <= b.boden) { p.y = b.boden; b.vy *= -0.3; b.vx *= 0.5; b.vz *= 0.5; if (Math.abs(b.vy) < 1) { b.vy = 0; b.m.rotation.set(0, Math.random() * 6, 0); } }
    }

    for (const e of g.cars.values()) {
      const d = e === g.me ? damage : rauch.get(e.id) || 0;
      if (d < 0.3 || (e === g.me && g.mode === 'cockpit') || Math.random() > dt * 30 * d) continue;
      const st = e.st, grau = d > 0.7 ? 0.12 : 0.5;
      g.parts.emit(st.x + Math.cos(st.h) * e.v.len * 0.35, st.y + 0.8, st.z + Math.sin(st.h) * e.v.len * 0.35,
        Math.random() - 0.5, 1.5 + Math.random(), Math.random() - 0.5, [grau, grau, grau], 0.6, 1.2, 0.45, 3);
    }
  });
};
