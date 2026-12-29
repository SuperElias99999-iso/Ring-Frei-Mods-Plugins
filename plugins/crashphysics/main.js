// CrashPhysics: Abpraller, Dreher, Überschläge und Schaden für Ring Frei!
const F = { leicht: 0.6, normal: 1, wild: 1.8 };
const STOSS = 2.2;      // m/s Geschwindigkeitssprung in einem Rechenschritt = Aufprall (Bremsen bleibt unter 1)
const DREHER = 6, FLUG = 16; // ab dieser Wucht
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const welt = c => { const co = Math.cos(c.h), si = Math.sin(c.h); return { x: co * c.vx - si * c.vy, z: si * c.vx + co * c.vy }; };

export default api => {
  let damage = 0, pull = 1, stun = 0, spin = 0, cool = 0, last = null, fresh = true, base = null;
  const fliegt = new Map(); // Auto-ID → laufender Überschlag
  const rauch = new Map();  // Auto-ID → Schaden der anderen

  const box = api.hud();
  api.css('.plug-crashphysics{position:absolute;left:50%;bottom:110px;transform:translateX(-50%);width:180px;font:italic 800 16px/1.2 "Barlow Condensed",sans-serif;color:#fff;text-align:center;text-transform:uppercase;text-shadow:0 1px 3px #000}.plug-crashphysics i{display:block;height:8px;margin-top:3px;background:#0008}.plug-crashphysics b{display:block;height:100%}.touch .plug-crashphysics{bottom:190px}');
  box.hidden = true;
  const zeige = () => {
    box.hidden = !api.settings.schaden || damage < 0.01;
    box.innerHTML = `Schaden ${Math.round(damage * 100)} %<i><b style="width:${damage * 100}%;background:hsl(${50 - damage * 50},100%,50%)"></b></i>`;
  };

  const heil = () => { damage = stun = spin = 0; last = null; zeige(); };
  const neu = () => { heil(); cool = 0; fliegt.clear(); rauch.clear(); };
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
    if (wucht < DREHER) return false;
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
    api.send({ w: Math.round(wucht), s, hoch, d: Math.round(damage * 100) / 100 });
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
        if (e) { truemmer(g, e.st, 16); api.audio.crash(8); g.shake = Math.max(g.shake, 0.6); }
        continue;
      }
      const a = f.winkel * u;
      if (e === g.me && innen) g.cam.rotateZ(Math.sin(a) * 0.5);
      else {
        e.model.group.position.y += f.hoch * Math.sin(Math.PI * u) + (1 - Math.cos(a)) * 0.7;
        e.model.group.rotateX(a);
      }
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
