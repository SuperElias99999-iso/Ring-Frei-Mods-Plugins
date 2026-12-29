// CrashPhysics 2.0 für Ring Frei!: Knautschzonen, abreißende Teile und Räder, echte Überschläge.
const F = { leicht: 0.6, normal: 1, wild: 1.8 };
const STOSS = 2.2;              // m/s Geschwindigkeitssprung in einem Rechenschritt = Aufprall
const DREHER = 6, FLUG = 16;    // ab dieser Wucht
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const welt = c => { const co = Math.cos(c.h), si = Math.sin(c.h); return { x: co * c.vx - si * c.vy, z: si * c.vx + co * c.vy }; };
const v3 = new URL(import.meta.url).search; // nach Updates auch die Nebendateien neu laden

export default async api => {
  const [{ Softbody }, { Tumble }] = await Promise.all([import('./soft.js' + v3), import('./tumble.js' + v3)]);
  const T = api.THREE;
  const autos = new Map();   // Auto-ID → { soft, flug, schaden, zug, raeder }
  const brocken = [];
  let stun = 0, spin = 0, cool = 0, last = null, fresh = true, base = null, orbit = 0, orbitAn = false;

  const box = api.hud();
  api.css('.plug-crashphysics{position:absolute;left:50%;bottom:110px;transform:translateX(-50%);width:220px;font:italic 800 16px/1.2 "Barlow Condensed",sans-serif;color:#fff;text-align:center;text-transform:uppercase;text-shadow:0 1px 3px #000}.plug-crashphysics i{display:block;height:8px;margin-top:3px;background:#0008}.plug-crashphysics b{display:block;height:100%}.touch .plug-crashphysics{bottom:190px}');
  box.hidden = true;

  const auto = (e) => {
    let a = autos.get(e.id);
    if (!a) autos.set(e.id, a = { e, soft: null, flug: null, schaden: 0, zug: 0, raeder: 0 });
    return a;
  };
  const eigenes = g => g?.me && autos.get(g.me.id);

  const zeige = () => {
    const a = eigenes(api.game);
    const liegt = a?.flug?.liegt && !a.flug.aufrecht;
    box.hidden = !a || !api.settings.schaden || (a.schaden < 0.01 && !a.raeder && !liegt);
    if (box.hidden) return;
    const d = a.schaden;
    box.innerHTML = `${liegt ? 'Totalschaden – R drücken<br>' : ''}Schaden ${Math.round(d * 100)} %${a.raeder ? ` · ${a.raeder} Rad ab` : ''}<i><b style="width:${d * 100}%;background:hsl(${50 - d * 50},100%,50%)"></b></i>`;
  };

  // ---------- lose Teile ----------
  const weg = i => { const b = brocken.splice(i, 1)[0]; b.m.removeFromParent(); if (b.eigen) { b.m.geometry.dispose(); b.m.material.dispose(); } };
  const werfen = (g, e, m, o = {}) => {
    const st = e.st, co = Math.cos(st.h), si = Math.sin(st.h);
    g.scene.add(m);
    brocken.push({ m, eigen: true, rad: false, boden: st.y + (o.r || 0.06), alter: 0,
      vx: co * st.vx * 0.65 + (Math.random() - 0.5) * 8, vy: 2 + Math.random() * 4, vz: si * st.vx * 0.65 + (Math.random() - 0.5) * 8, ...o });
    while (brocken.length > 80) weg(0);
  };
  const splitter = (g, st, n, farbe) => {
    for (let i = 0; i < n; i++) g.parts.emit(st.x + Math.random() - 0.5, st.y + 0.6, st.z + Math.random() - 0.5,
      (Math.random() - 0.5) * 14 + Math.cos(st.h) * st.vx * 0.3, 1 + Math.random() * 6, (Math.random() - 0.5) * 14 + Math.sin(st.h) * st.vx * 0.3,
      farbe || (Math.random() < 0.6 ? [0.08, 0.08, 0.09] : [1, 0.6, 0.15]), 0.14, 0.5 + Math.random() * 0.7, 1, 0);
  };

  // Bauteil oder Rad an der Aufprallstelle abreißen
  const abreissen = (g, a, hx, hz, wucht) => {
    const e = a.e, v = e.v, s = a.soft, los = (name, test) => {
      for (const m of s.abtrennen(name, test)) {
        const lokal = m.position.clone();
        e.model.group.updateMatrixWorld();
        e.model.group.localToWorld(m.position);
        m.quaternion.copy(e.model.group.quaternion);
        werfen(g, e, m);
        if (lokal.y > 1) brocken.at(-1).vy += 3;
      }
    };
    if (wucht > 9 && hx > v.len * 0.3) los('stossv', (x, y) => x > v.len / 2 - 0.4 && y < 0.9);
    if (wucht > 14 && hx > v.len * 0.25) los('haube', (x, y, z) => x > v.len * 0.16 && x <= v.len / 2 - 0.4 && y > 0.6 && Math.abs(z) < v.wid * 0.36);
    if (wucht > 9 && hx < -v.len * 0.3) {
      los('fluegel', (x, y) => x < -v.len / 2 + 0.6 && y > 1);
      los('stossh', (x, y) => x < -v.len / 2 + 0.35 && y <= 1);
    }
    if (wucht > 13) for (const [i, w] of e.model.wheels.entries()) {
      if (!w.h.visible || Math.hypot(w.h.position.x - hx, w.h.position.z - hz) > 1.3) continue;
      if (wucht < 19 || a.raeder >= 2) { w.h.rotation.x = (w.h.position.z > 0 ? 1 : -1) * 0.35; continue; }
      const m = w.m.clone(), R = w.R;
      e.model.group.updateMatrixWorld();
      w.h.getWorldPosition(m.position); w.h.getWorldQuaternion(m.quaternion);
      w.h.visible = false; a.raeder++; a.zug = w.h.position.z > 0 ? 1 : -1;
      werfen(g, e, m, { eigen: false, rad: true, r: R });
    }
  };

  // Alles, was man von einem Treffer sieht (eigenes und fremde Autos)
  const treffer = (g, e, hx, hz, wucht, dach = false) => {
    if (!api.settings.beulen) return;
    const a = auto(e);
    a.soft ||= new Softbody(T, e.model);
    a.soft.stoss(hx, hz, wucht, dach);
    abreissen(g, a, hx, hz, wucht);
    if ((wucht > 10 || dach) && a.soft.scheibenBruch()) splitter(g, e.st, 45, [0.75, 0.85, 0.9]);
  };

  const starte = (e, f) => {
    const a = auto(e);
    a.flug = new Tumble(T, e.v, clamp(f.vy, 1, 9), clamp(f.wx, -10, 10), clamp(f.wy, -4, 4), clamp(f.wz, -7, 7));
  };

  const repariere = a => {
    a.soft?.heile(); a.soft = a.flug = null; a.schaden = a.zug = a.raeder = 0;
  };
  const heil = () => {
    const g = api.game, a = eigenes(g);
    stun = spin = 0; last = null;
    if (a && !g.replay) { repariere(a); api.send({ heil: true }); g.camSnap = true; }
    zeige();
  };
  const neu = () => {
    stun = spin = cool = 0; last = null; orbitAn = false;
    autos.forEach(repariere); autos.clear();
    while (brocken.length) weg(0);
    zeige();
  };
  api.on('start', neu);
  api.on('end', neu);
  api.cleanup(neu);
  api.key('KeyR', 'Reparieren', heil);

  const crash = (dv, ax, az, c, g) => {
    const wucht = dv * F[api.settings.staerke];
    cool = 0.4;
    const k = clamp(wucht * 0.02, 0, 0.45), co = Math.cos(c.h), si = Math.sin(c.h);
    const vor = ax * co + az * si, quer = -ax * si + az * co; // Richtung des Stoßes im Auto
    c.vx += vor * k; c.vy += quer * k;
    if (wucht < 3) return false;
    const v = g.me.v, t = Math.min(v.len / 2 / (Math.abs(vor) || 1e-6), v.wid / 2 / (Math.abs(quer) || 1e-6));
    const hx = -vor * t, hz = -quer * t, a = auto(g.me);
    treffer(g, g.me, hx, hz, wucht);
    let flug = null;
    if (wucht >= DREHER) {
      const s = quer >= 0 ? 1 : -1, l = Math.hypot(vor, quer) || 1;
      spin = s * clamp(wucht * 0.25, 1.5, 6);
      stun = clamp(0.3 + wucht * 0.05, 0.4, 2.2);
      if (api.settings.schaden) a.schaden = Math.min(1, a.schaden + (wucht - DREHER + 1) / 55);
      splitter(g, c, Math.min(40, Math.round(wucht * 1.5)));
      g.shake = 1;
      api.audio.crash(wucht);
      if (api.settings.ueberschlag && wucht >= FLUG && !a.flug) {
        // Seitenstoß → Rollen, Frontalstoß → Nicken; Drehung folgt dem Stoß
        flug = { vy: 2.5 + wucht * 0.11, wx: s * (Math.abs(quer) / l) * wucht * 0.3 + (Math.random() - 0.5) * 5, wy: (Math.random() - 0.5) * 3, wz: (vor < 0 ? -1 : 1) * (Math.abs(vor) / l) * wucht * 0.12 };
        starte(g.me, flug);
        orbit = c.h + 2.3;
      }
    }
    zeige();
    api.send({ hit: { x: hx, z: hz, w: Math.round(wucht) }, flug });
    return true;
  };

  api.on('input', (ctl, g) => {
    if (g.replay || !g.me) return;
    const c = g.cur, inp = ctl.inp, dt = ctl.dt;
    if (fresh) { base = { steer: inp.steer, thr: inp.thr, brk: inp.brk }; fresh = false; }
    cool -= dt;
    let v = welt(c);
    if (last && Math.hypot(c.x - last.px, c.z - last.pz) > 8) heil(); // versetzt worden
    if (last && cool <= 0) {
      const ax = v.x - last.x, az = v.z - last.z, dv = Math.hypot(ax, az);
      if (dv > STOSS) { crash(dv, ax, az, c, g); v = welt(c); }
    }
    last = { x: v.x, z: v.z, px: c.x, pz: c.z };

    let steer = base.steer, thr = base.thr, brk = base.brk;
    const a = eigenes(g);
    if (a && api.settings.schaden && (a.schaden > 0 || a.raeder)) {
      thr *= (1 - 0.45 * a.schaden) * 0.65 ** a.raeder;
      if (Math.abs(c.vx) > 5) steer = clamp(steer + a.zug * (a.schaden * 0.08 + a.raeder * 0.22), -1, 1);
     
    }
    if (stun > 0) {
      stun -= dt; c.r = spin; spin *= Math.exp(-dt * 1.1);
      steer = 0; thr = 0;
    }
    if (a?.flug) {
      const f = a.flug;
      if (!f.liegt) { steer = 0; thr = 0; brk = c.vx > 2 ? 0.25 : 0; } // Bremse im Stand wäre Rückwärtsgang
      else if (!f.aufrecht) { steer = 0; thr = 0; brk = c.vx > 2 ? 1 : 0; }
    }
    // Wrack rutscht aus: liegend schnell, in der Luft langsam
    if (a?.flug && (!a.flug.liegt || !a.flug.aufrecht)) { const k = Math.exp(-dt * (a.flug.liegt ? 3 : 0.6)); c.vx *= k; c.vy *= k; last.x *= k; last.z *= k; }

    inp.steer = steer; inp.thr = thr; inp.brk = brk;
  });

  api.on('message', (m, von) => {
    const g = api.game;
    if (!g || g.replay) return;
    for (const e of g.cars.values()) {
      if (e.pid !== von.id || e === g.me) continue;
      if (m.heil) { const a = autos.get(e.id); if (a) repariere(a); continue; }
      const h = m.hit;
      if (h) { const w = clamp(+h.w || 0, 0, 80); treffer(g, e, clamp(+h.x || 0, -3, 3), clamp(+h.z || 0, -1.5, 1.5), w); splitter(g, e.st, Math.min(30, w)); auto(e).schaden = Math.min(1, auto(e).schaden + w / 60); }
      if (m.flug) starte(e, { vy: +m.flug.vy || 0, wx: +m.flug.wx || 0, wy: +m.flug.wy || 0, wz: +m.flug.wz || 0 });
    }
  });

  api.on('frame', (g, dt) => {
    fresh = true;
    if (g.replay) return;

    for (const [id, a] of autos) {
      const e = g.cars.get(id);
      if (!e) { autos.delete(id); continue; }
      a.soft?.update(dt);
      const f = a.flug;
      if (f) {
        const schlag = f.step(dt);
        if (schlag) { // jeder harte Aufschlag verbeult weiter
          const oben = !f.aufrecht;
          treffer(g, e, (Math.random() - 0.5) * e.v.len * 0.7, (Math.random() - 0.5) * e.v.wid, schlag * 0.8, oben);
          splitter(g, e.st, 14); api.audio.crash(schlag * 1.5); g.shake = Math.max(g.shake, 0.5);
        }
        f.anwenden(e.model.group);
        if (f.liegt && f.aufrecht) a.flug = null;
        if (f.liegt && e === g.me) zeige();
      }
      // Rauch und bei Totalschaden Feuer
      const d = a.schaden;
      if (d > 0.3 && !(e === g.me && g.mode === 'cockpit') && Math.random() < dt * 35 * d) {
        const st = e.st, grau = d > 0.7 ? 0.1 : 0.5, feuer = d >= 1 && Math.random() < 0.3;
        g.parts.emit(st.x + Math.cos(st.h) * e.v.len * 0.33, st.y + 0.8, st.z + Math.sin(st.h) * e.v.len * 0.33,
          Math.random() - 0.5, 1.5 + Math.random(), Math.random() - 0.5, feuer ? [1, 0.45, 0.05] : [grau, grau, grau], 0.6, feuer ? 0.4 : 1.3, 0.55, 3);
      }
    }

    for (let i = brocken.length - 1; i >= 0; i--) {
      const b = brocken[i], p = b.m.position;
      if ((b.alter += dt) > 30) { weg(i); continue; }
      const langsam = Math.hypot(b.vx, b.vz) < 0.4;
      if (p.y <= b.boden && Math.abs(b.vy) < 0.8 && langsam) continue; // liegt
      b.vy -= 9.81 * dt; p.x += b.vx * dt; p.y += b.vy * dt; p.z += b.vz * dt;
      if (b.rad) b.m.rotateZ(-Math.hypot(b.vx, b.vz) / b.r * dt); else { b.m.rotation.x += dt * 7; b.m.rotation.z += dt * 5; }
      if (p.y <= b.boden) {
        p.y = b.boden; b.vy = b.vy < -1.5 ? -b.vy * (b.rad ? 0.55 : 0.3) : 0;
        const reib = Math.exp(-dt * (b.rad ? 0.8 : 9)); b.vx *= reib; b.vz *= reib;
      }
    }

    // Crash-Kamera: kreist während des Überschlags um das Auto
    const a = eigenes(g);
    if (a?.flug && api.settings.kamera) {
      const e = g.me, m = e.model;
      orbit += dt * 0.5; orbitAn = true;
      const hoehe = m.group.position.y; // fliegt das Auto, schaut die Kamera mit nach oben
      g.cam.position.set(e.x + Math.cos(orbit) * 9, e.y + 3.2 + (hoehe - e.y) * 0.4, e.z + Math.sin(orbit) * 9);
      g.cam.up.set(0, 1, 0); g.cam.lookAt(e.x, hoehe + 0.6, e.z);
      if (m.body) m.body.visible = true;
      for (const q of [...m.cabin, ...(m.halo || [])]) q.visible = true;
      if (g.cockpit) g.cockpit.group.visible = false;
      if (g.mirror) g.mirror.visible = false;
    } else if (orbitAn) { orbitAn = false; g.camSnap = true; zeige(); }
  });
};
