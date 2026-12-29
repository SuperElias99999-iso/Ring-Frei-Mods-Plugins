// Optisches Tuning: Anbauteile am Automodell. Am Fahrverhalten ändert sich nichts.
const AUSWAHL = {
  fluegel: ['Heckflügel', { '': 'Serie', lippe: 'Abrisskante', gt: 'GT-Flügel', doppel: 'Doppeldecker' }],
  splitter: ['Frontsplitter', { '': 'Keiner', flach: 'Splitter', zaehne: 'Mit Canards' }],
  schweller: ['Schweller', { '': 'Serie', breit: 'Breit' }],
  hutze: ['Hutze', { '': 'Keine', haube: 'Haube', dach: 'Dach', beide: 'Beide' }],
  auspuff: ['Auspuff', { '': 'Serie', doppel: 'Doppelrohr', vierfach: 'Vier Rohre', seite: 'Sidepipes' }],
  felgen: ['Felgen', { '': 'Serie', fuenf: '5 Speichen', viel: '12 Speichen', scheibe: 'Scheibe' }],
  licht: ['Unterbodenlicht', { '': 'Aus', farbe: 'Eine Farbe', regenbogen: 'Regenbogen' }],
  extra: ['Extra', { '': 'Nichts', rally: 'Rallye-Lampen', wimpel: 'Antenne mit Wimpel' }],
};
const FARBEN = { teile: ['Farbe der Teile', '#17181b'], felge: ['Felgenfarbe', '#ffd400'], neon: ['Lichtfarbe', '#00e5ff'] };
const HAKEN = { flammen: 'Auspuffflammen beim Gaswegnehmen', toenung: 'Getönte Scheiben' };
const sauber = a => {
  const o = {};
  for (const [k, [, w]] of Object.entries(AUSWAHL)) o[k] = Object.hasOwn(w, a?.[k]) ? a[k] : '';
  for (const [k, [, d]] of Object.entries(FARBEN)) o[k] = /^#[0-9a-f]{6}$/i.test(a?.[k]) ? a[k] : d;
  for (const k in HAKEN) o[k] = !!a?.[k];
  return o;
};

export default api => {
  const app = api.app, T = api.THREE;
  let meins = sauber(api.load('teile', {}));
  const andere = new Map();   // Profil-ID → Teile
  const gebaut = new Map();   // Automodell → { weg(), licht, rohre }

  const abbauen = m => { gebaut.get(m)?.weg(); gebaut.delete(m); };

  const bauen = (model, c) => {
    abbauen(model);
    const v = model.v, L = v.len, B = v.wid, G = new T.Group(), dinge = [], rohre = [];
    // Höhe der Karosserie an einer Stelle messen (Auto dafür kurz gerade hinstellen)
    const g0 = model.group, alt = [g0.position.clone(), g0.quaternion.clone()];
    g0.position.set(0, 0, 0); g0.quaternion.identity(); g0.updateMatrixWorld(true);
    const koerper = g0.children.filter(o => o.isMesh), strahl = new T.Raycaster();
    const hoehe = (x, z = 0) => { strahl.set(new T.Vector3(x, 6, z), new T.Vector3(0, -1, 0)); return strahl.intersectObjects(koerper, false)[0]?.point.y ?? 0.7; };
    // Ein neuer Flügel ersetzt den Serienflügel: dessen Dreiecke vorübergehend ausblenden
    const ohne = [];
    if (c.fluegel && !['formula', 'cigar'].includes(v.body)) {
      const grenze = hoehe(-L * 0.31) + 0.07;
      for (const m of koerper) {
        const geo = m.geometry, ix = geo.index, p = geo.attributes.position;
        if (!ix) continue;
        const bleibt = [];
        for (let i = 0; i < ix.count; i += 3) {
          const d = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)];
          const x = (p.getX(d[0]) + p.getX(d[1]) + p.getX(d[2])) / 3 + m.position.x, y = (p.getY(d[0]) + p.getY(d[1]) + p.getY(d[2])) / 3 + m.position.y;
          if (!(x < -L * 0.36 && y > grenze)) bleibt.push(...d);
        }
        if (bleibt.length < ix.count) { ohne.push([geo, ix]); geo.setIndex(bleibt); geo.computeBoundingSphere(); geo.computeBoundingBox(); }
      }
    }
    const h = { heck: hoehe(-L * 0.43), haube: hoehe(L * 0.24), dach: hoehe(-L * 0.06) };
    g0.position.copy(alt[0]); g0.quaternion.copy(alt[1]);

    const mat = (color, opt = {}) => new T.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.35, ...opt });
    const teil = mat(c.teile), chrom = mat('#d8dde2', { metalness: 0.95, roughness: 0.15 }), dunkel = mat('#0b0c0e'), felge = mat(c.felge, { metalness: 0.8, roughness: 0.25 });
    const lege = (geo, m, x, y, z, eltern = G) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; eltern.add(o); if (eltern !== G) dinge.push(o); return o; };
    const box = (l, hh, b, m, x, y, z) => lege(new T.BoxGeometry(l, hh, b), m, x, y, z);

    if (c.fluegel === 'lippe') box(0.2, 0.09, B * 0.78, teil, -L * 0.46, h.heck + 0.05, 0).rotation.z = -0.35;
    if (c.fluegel === 'gt' || c.fluegel === 'doppel') {
      const x = -L * 0.46, oben = h.heck + 0.42;
      for (const s of [-1, 1]) { box(0.1, 0.45, 0.05, dunkel, x + 0.04, h.heck + 0.2, s * B * 0.27); box(0.42, 0.26, 0.04, teil, x, oben + 0.02, s * B * 0.52); }
      box(0.36, 0.05, B * 1.04, teil, x, oben, 0).rotation.z = -0.14;
      if (c.fluegel === 'doppel') box(0.24, 0.04, B * 1.04, teil, x - 0.12, oben + 0.17, 0).rotation.z = -0.3;
    }
    if (c.splitter) box(0.42, 0.045, B * 1.02, teil, L * 0.5, 0.14, 0);
    if (c.splitter === 'zaehne') for (const s of [-1, 1]) for (const y of [0.34, 0.48]) { const o = box(0.34, 0.025, 0.18, teil, L * 0.45, y, s * B * 0.5); o.rotation.z = -0.3; o.rotation.x = s * 0.2; }
    if (c.schweller) for (const s of [-1, 1]) { box(L * 0.46, 0.13, 0.14, teil, 0, 0.2, s * (B / 2 + 0.03)); box(L * 0.46, 0.02, 0.16, chrom, 0, 0.27, s * (B / 2 + 0.03)); }
    const hutze = (x, y) => { box(0.55, 0.13, B * 0.26, teil, x, y + 0.05, 0).rotation.z = 0.06; box(0.03, 0.08, B * 0.2, dunkel, x + 0.28, y + 0.08, 0); };
    if (c.hutze === 'haube' || c.hutze === 'beide') hutze(L * 0.24, h.haube);
    if (c.hutze === 'dach' || c.hutze === 'beide') hutze(-L * 0.06, h.dach);
    const rohr = (x, y, z, r, lang, quer) => {
      const o = lege(new T.CylinderGeometry(r, r, lang, 14, 1, true), mat('#cfd4da', { metalness: 0.95, roughness: 0.2, side: T.DoubleSide }), x, y, z);
      o.rotation.z = Math.PI / 2; if (quer) o.rotation.set(Math.PI / 2, 0, 0);
    };
    if (c.auspuff === 'doppel' || c.auspuff === 'vierfach') for (const s of c.auspuff === 'doppel' ? [-0.28, 0.28] : [-0.33, -0.22, 0.22, 0.33]) { rohr(-L / 2 - 0.04, 0.32, s * B, 0.075, 0.28); rohre.push([-L / 2 - 0.2, 0.32, s * B]); }
    if (c.auspuff === 'seite') for (const s of [-1, 1]) { const z = s * (B / 2 + 0.12); const o = lege(new T.CylinderGeometry(0.07, 0.07, L * 0.42, 12), chrom, 0, 0.27, z); o.rotation.z = Math.PI / 2; rohre.push([-L * 0.22, 0.27, z]); }
    if (c.extra === 'rally') { box(0.1, 0.05, B * 0.6, dunkel, L * 0.02, h.dach + 0.04, 0); for (let i = -1.5; i <= 1.5; i++) { const o = lege(new T.CylinderGeometry(0.09, 0.09, 0.09, 14), dunkel, L * 0.02, h.dach + 0.15, i * B * 0.16); o.rotation.z = Math.PI / 2; const glas = lege(new T.CircleGeometry(0.075, 14), new T.MeshBasicMaterial({ color: '#fff6c8' }), L * 0.02 + 0.047, h.dach + 0.15, i * B * 0.16); glas.rotation.y = Math.PI / 2; } }
    let wimpel = null;
    if (c.extra === 'wimpel') {
      lege(new T.CylinderGeometry(0.012, 0.018, 1.3, 6), dunkel, -L * 0.38, h.heck + 0.65, B * 0.34);
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 0, -0.24, 0, -0.45, -0.12, 0], 3)); geo.computeVertexNormals();
      wimpel = lege(geo, mat(c.felge, { side: T.DoubleSide }), -L * 0.38, h.heck + 1.3, B * 0.34);
    }

    // Felgen drehen sich mit den Rädern
    if (c.felgen) for (const w of model.wheels) {
      w.m.geometry.computeBoundingBox();
      const tief = w.m.geometry.boundingBox.max.z, R = w.R * 0.66;
      for (const s of [-1, 1]) {
        const z = s * (tief + 0.012);
        lege(new T.TorusGeometry(R, w.R * 0.05, 8, 28), felge, 0, 0, z, w.m);
        lege(new T.CircleGeometry(R, 28), c.felgen === 'scheibe' ? felge : dunkel, 0, 0, z - s * 0.008, w.m).rotation.y = s < 0 ? Math.PI : 0;
        const n = c.felgen === 'fuenf' ? 5 : c.felgen === 'viel' ? 12 : 3;
        for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; const sp = lege(new T.BoxGeometry(R, w.R * (n > 8 ? 0.05 : 0.12), 0.02), c.felgen === 'scheibe' ? dunkel : felge, Math.cos(a) * R / 2, Math.sin(a) * R / 2, z, w.m); sp.rotation.z = a; }
        lege(new T.CircleGeometry(w.R * 0.13, 14), chrom, 0, 0, z + s * 0.012, w.m).rotation.y = s < 0 ? Math.PI : 0;
      }
    }

    let licht = null;
    if (c.licht) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 128;
      const x = cv.getContext('2d'), grad = x.createRadialGradient(64, 64, 10, 64, 64, 64);
      grad.addColorStop(0, '#fff'); grad.addColorStop(0.6, '#fffa'); grad.addColorStop(1, '#fff0'); x.fillStyle = grad; x.fillRect(0, 0, 128, 128);
      licht = lege(new T.PlaneGeometry(L * 1.35, B * 1.9), new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv), color: c.neon, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }), 0, 0.04, 0);
      licht.rotation.x = -Math.PI / 2; licht.castShadow = false;
    }

    const scheiben = [];
    if (c.toenung) for (const m of model.cabin) {
      if (m.material === model.paint) continue;
      const neu = m.material.clone(); neu.color.set(c.neon).multiplyScalar(0.18); neu.metalness = 0.9; neu.roughness = 0.08;
      scheiben.push([m, m.material, neu]); m.material = neu;
    }

    g0.add(G);
    gebaut.set(model, {
      G, licht, regenbogen: c.licht === 'regenbogen', rohre, wimpel, flammen: c.flammen,
      weg() {
        for (const [geo, ix] of ohne) { geo.setIndex(ix); geo.computeBoundingSphere(); geo.computeBoundingBox(); }
        for (const o of [G, ...dinge]) { o.removeFromParent(); o.traverse(x => { x.geometry?.dispose(); x.material?.map?.dispose(); x.material?.dispose(); }); }
        for (const [m, altes, neu] of scheiben) { if (m.material === neu) m.material = altes; neu.dispose(); }
      },
    });
  };

  // ---------- Verteilen ----------
  const senden = () => { if (app.room) api.send({ t: meins }); };
  const anbauen = (g = api.game) => {
    if (!g) { if (app.show.car) bauen(app.show.car, meins); return; }
    for (const e of g.cars.values()) { const c = e === g.me ? meins : andere.get(e.pid); if (c) bauen(e.model, c); }
  };
  api.on('message', (m, von) => {
    if (m.frage) return senden();
    andere.set(von.id, sauber(m.t));
    const g = api.game;
    if (g) for (const e of g.cars.values()) if (e.pid === von.id && e !== g.me) bauen(e.model, andere.get(von.id));
  });

  // ---------- Im Rennen ----------
  let zeit = 0, gasVorher = 0, knall = 0;
  api.on('input', ctl => { if (gasVorher > 0.6 && ctl.inp.thr < 0.3) knall = 0.35; gasVorher = ctl.inp.thr; });
  api.on('frame', (g, dt) => {
    zeit += dt; knall -= dt;
    for (const e of g.cars.values()) {
      const t = gebaut.get(e.model); if (!t) continue;
      t.G.visible = !(e === g.me && g.mode === 'cockpit');
      if (t.regenbogen) t.licht.material.color.setHSL((zeit * 0.25) % 1, 1, 0.55);
      if (t.wimpel) t.wimpel.rotation.y = Math.sin(zeit * 13) * 0.25;
      if (e === g.me && t.flammen && knall > 0 && t.rohre.length && Math.abs(g.cur.vx) > 15) for (const r of t.rohre) {
        const p = e.model.group.localToWorld(new T.Vector3(...r));
        g.parts.emit(p.x, p.y, p.z, -Math.cos(e.st.h) * 4 + Math.cos(e.st.h) * g.cur.vx * 0.8, Math.random() * 0.4, -Math.sin(e.st.h) * 4 + Math.sin(e.st.h) * g.cur.vx * 0.8,
          Math.random() < 0.7 ? [1, 0.5, 0.05] : [0.3, 0.5, 1], 0.28, 0.12, 0.9, 1);
      }
    }
  });

  // ---------- Menü in der Garage ----------
  api.css('.tun label{display:flex;gap:8px;align-items:center;margin:6px 0}.tun label span{width:130px}.tun select{flex:1;min-width:0}');
  const box = document.createElement('section'); box.className = 'tun';
  const zeichnen = () => {
    box.innerHTML = `<h3>Tuning <small>nur Optik</small></h3>
      ${Object.entries(AUSWAHL).map(([k, [n, w]]) => `<label><span>${n}</span><select data-k="${k}">${Object.entries(w).map(([x, t]) => `<option value="${x}" ${meins[k] === x ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`).join('')}
      ${Object.entries(FARBEN).map(([k, [n]]) => `<label><span>${n}</span><input type="color" data-k="${k}" value="${meins[k]}"></label>`).join('')}
      ${Object.entries(HAKEN).map(([k, n]) => `<label><input type="checkbox" data-k="${k}" ${meins[k] ? 'checked' : ''}> ${n}</label>`).join('')}
      <button class="btn sm" data-serie>Alles zurück auf Serie</button>`;
    box.querySelectorAll('[data-k]').forEach(e => e.oninput = () => { meins[e.dataset.k] = e.type === 'checkbox' ? e.checked : e.value; speichern(); });
    box.querySelector('[data-serie]').onclick = () => { meins = sauber({}); speichern(); zeichnen(); };
  };
  const speichern = () => { api.save('teile', meins); anbauen(); senden(); };

  const show = app.show, ui = app.ui, altSet = show.set, altRender = ui.render;
  const neuSet = function (...a) { const vorher = this.car; altSet.apply(this, a); if (this.car && this.car !== vorher) { if (vorher) abbauen(vorher); bauen(this.car, meins); } };
  const neuRender = function (...a) {
    const r = altRender.apply(this, a);
    if (!app.game && ui.view === 'garage') { const wrap = ui.el.querySelector('.wrap'); if (wrap && box.parentNode !== wrap) wrap.append(box); }
    return r;
  };
  show.set = neuSet; ui.render = neuRender;
  api.on('start', g => { gebaut.clear(); anbauen(g); senden(); api.send({ frage: true }); });
  api.on('end', () => gebaut.clear());
  api.cleanup(() => {
    box.remove(); for (const m of [...gebaut.keys()]) abbauen(m);
    if (show.set === neuSet) show.set = altSet;
    if (ui.render === neuRender) ui.render = altRender;
  });
  zeichnen(); anbauen(); ui.render();
};
