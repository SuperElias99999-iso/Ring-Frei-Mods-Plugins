// Eigene Werbung auf dem Auto. Aufkleber werden in die Lack-Textur gezeichnet und an alle im Raum geschickt.
const SEITE = { rechts: [0.045, 0], links: [0.455, Math.PI], oben: [0.25, -Math.PI / 2] }; // Umfangsanteil und Grunddrehung wie im Spiel

export default async api => {
  const { drawSponsor } = await import('/js/sponsors.js'), { activeSponsors } = await import('/shared/sponsors.js');
  const app = api.app;
  const zahl = (v, min, max, d) => Number.isFinite(+v) ? Math.min(max, Math.max(min, +v)) : d;
  const farbe = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d;
  const sauber = a => ({ seite: Object.hasOwn(SEITE, a?.seite) ? a.seite : 'rechts', pos: zahl(a?.pos, 0, 100, 50), hoch: zahl(a?.hoch, -50, 50, 0), w: zahl(a?.w, 10, 400, 90), h: zahl(a?.h, 5, 200, 25), rot: zahl(a?.rot, -180, 180, 0),
    sponsor: zahl(a?.sponsor, -1, 100, -1), text: String(a?.text ?? '').slice(0, 30), bg: farbe(a?.bg, '#ffd400'), fg: farbe(a?.fg, '#111111'), bild: /^data:image\/(png|jpeg|webp);base64,/.test(a?.bild) && a.bild.length < 3600 ? a.bild : '' });

  let meine = api.load('aufkleber', []).map(sauber), wahl = 0, ansicht = 'drehen', sendeUhr = null;
  const fremde = new Map(); // Profil-ID → Aufkleber
  const lack = new Map();   // Automodell → unveränderter Lack
  const bilder = new Map();
  const sponsoren = () => activeSponsors(app.cfg.sponsors);
  const bild = url => {
    let i = bilder.get(url);
    if (!i) { bilder.set(url, i = new Image()); i.onload = () => alle(); i.src = url; }
    return i.complete && i.naturalWidth ? i : null;
  };

  const male = (model, liste) => {
    const tex = model.paint?.map, c = tex?.image;
    if (!c?.getContext) return;
    let kopie = lack.get(model);
    if (!kopie) { if (!liste.length) return; kopie = document.createElement('canvas'); kopie.width = c.width; kopie.height = c.height; kopie.getContext('2d').drawImage(c, 0, 0); lack.set(model, kopie); }
    const g = c.getContext('2d');
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(kopie, 0, 0);
    g.scale(c.width / 512, c.height / 256); // Zeichenfläche wie im Spiel: 512 × 256
    for (const a of liste) {
      const [t, dreh] = SEITE[a.seite], x = a.pos / 100 * 512, y = 256 - (t + a.hoch / 500 * (a.seite === 'links' ? -1 : 1)) * 256;
      const W = a.w / 100 * 512 / model.v.len, H = a.h / 100 * 512 / model.v.len;
      for (const o of [-256, 0, 256]) { // die rechte Seite liegt an der Naht der Textur
        g.save(); g.translate(x, y + o); g.scale(1, 0.46); g.rotate(dreh + a.rot * Math.PI / 180);
        const img = a.bild && bild(a.bild);
        if (img) g.drawImage(img, -W / 2, -H / 2, W, H);
        else drawSponsor(g, a.sponsor >= 0 && sponsoren()[a.sponsor] || { text: a.text || ' ', bg: a.bg, fg: a.fg }, -W / 2, -H / 2, W, H);
        g.restore();
      }
    }
    g.restore();
    tex.needsUpdate = true;
  };
  const alle = () => {
    const g = api.game;
    if (!g) { if (app.show.car) male(app.show.car, meine); return; }
    for (const e of g.cars.values()) {
      const liste = e === g.me ? meine : fremde.get(e.pid);
      if (liste) male(e.model, liste);
    }
  };

  // ---------- Verteilen (eine Nachricht je Aufkleber, höchstens 4 KB) ----------
  const senden = () => { if (!app.room) return; api.send({ n: meine.length }); meine.forEach((a, i) => api.send({ i, a })); };
  const geaendert = () => { api.save('aufkleber', meine); alle(); clearTimeout(sendeUhr); sendeUhr = setTimeout(senden, 800); };
  api.on('message', (m, von) => {
    if (m.frage) return senden();
    const liste = fremde.get(von.id) || [];
    if (Number.isInteger(m.n)) liste.length = Math.min(12, Math.max(0, m.n));
    else if (Number.isInteger(m.i) && m.i >= 0 && m.i < 12) liste[m.i] = sauber(m.a);
    fremde.set(von.id, Array.from(liste, a => a || sauber({ text: ' ', w: 10, h: 5 })));
    alle();
  });

  // Eigenes Logo so weit verkleinern, dass es in eine Nachricht passt
  const logo = async datei => {
    const i = await createImageBitmap(datei), c = document.createElement('canvas');
    for (let max = 192; max >= 32; max *= 0.8) {
      const k = Math.min(1, max / Math.max(i.width, i.height));
      c.width = Math.max(1, Math.round(i.width * k)); c.height = Math.max(1, Math.round(i.height * k));
      c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
      const url = c.toDataURL('image/webp', 0.75);
      if (url.length < 3500) return { bild: url, verhaeltnis: c.height / c.width };
    }
    throw new Error('Bild zu groß');
  };

  // ---------- Editor in der Garage ----------
  api.css('.cap label{display:flex;gap:8px;align-items:center;margin:6px 0}.cap label span{width:96px}.cap input[type=range]{flex:1;min-width:0}.cap output{width:40px}.cap select,.cap input[type=text],.cap input[type=file]{flex:1;min-width:0}.cap button{margin:2px}');
  const box = document.createElement('section'); box.className = 'cap';
  const kopf = t => `<h3>Eigene Werbung <small>${t}</small></h3>`;
  const REGLER = [['pos', 'Hinten–vorn', 0, 100], ['hoch', 'Hoch–runter', -50, 50], ['w', 'Breite cm', 10, 400], ['h', 'Höhe cm', 5, 200], ['rot', 'Drehung °', -180, 180]];
  const zeichnen = () => {
    wahl = Math.max(0, Math.min(wahl, meine.length - 1));
    const a = meine[wahl], opt = (v, t, s) => `<option value="${v}" ${v === s ? 'selected' : ''}>${api.esc(t)}</option>`;
    box.innerHTML = `${kopf('Größe und Position frei wählbar')}
      <div>${['drehen', 'rechts', 'links', 'oben', 'vorn', 'hinten'].map(k => `<button class="btn sm" data-ansicht="${k}">${k}</button>`).join('')}</div>
      <button class="btn sm go" data-neu ${meine.length >= 12 ? 'disabled' : ''}>+ Neue Werbung</button>${a ? '<button class="btn sm red" data-weg>Löschen</button>' : ''}
      ${a ? `<label><span>Werbung</span><select data-wahl>${meine.map((x, i) => opt(i, `${i + 1}. ${x.bild ? 'Logo' : x.sponsor >= 0 ? sponsoren()[x.sponsor]?.text || 'Sponsor' : x.text}`, wahl)).join('')}</select></label>
      <label><span>Seite</span><select data-f="seite">${Object.keys(SEITE).map(k => opt(k, k, a.seite)).join('')}</select></label>
      ${REGLER.map(([k, n, min, max]) => `<label><span>${n}</span><input type="range" data-f="${k}" min="${min}" max="${max}" value="${a[k]}"><output>${a[k]}</output></label>`).join('')}
      <label><span>Motiv</span><select data-f="sponsor">${opt(-1, 'Eigener Text', a.sponsor)}${sponsoren().map((s, i) => opt(i, s.text, a.sponsor)).join('')}</select></label>
      <label><span>Text</span><input type="text" data-f="text" maxlength="30" value="${api.esc(a.text)}"></label>
      <label><span>Farben</span><input type="color" data-f="bg" value="${a.bg}" aria-label="Hintergrund"><input type="color" data-f="fg" value="${a.fg}" aria-label="Schrift"></label>
      <label><span>Logo</span><input type="file" accept="image/*" data-logo></label>${a.bild ? '<button class="btn sm" data-ohne>Logo entfernen</button>' : ''}` : '<p>Noch keine Werbung auf dem Auto.</p>'}`;
    const q = s => box.querySelector(s);
    box.querySelectorAll('[data-ansicht]').forEach(b => b.onclick = () => { ansicht = b.dataset.ansicht; });
    q('[data-neu]').onclick = () => { meine.push(sauber({ seite: a?.seite, text: 'Meine Werbung' })); wahl = meine.length - 1; ansicht = meine[wahl].seite; geaendert(); zeichnen(); };
    if (!a) return;
    q('[data-weg]').onclick = () => { meine.splice(wahl, 1); geaendert(); zeichnen(); };
    q('[data-wahl]').onchange = e => { wahl = +e.target.value; ansicht = meine[wahl].seite; zeichnen(); };
    box.querySelectorAll('[data-f]').forEach(e => e.oninput = () => {
      const k = e.dataset.f;
      a[k] = k === 'seite' || e.type === 'text' || e.type === 'color' ? e.value : +e.value;
      if (k === 'seite') ansicht = a.seite;
      if (e.type === 'range') e.nextElementSibling.textContent = a[k];
      geaendert();
    });
    q('[data-logo]').onchange = async e => {
      try { const l = await logo(e.target.files[0]); a.bild = l.bild; a.h = Math.round(Math.min(200, Math.max(5, a.w * l.verhaeltnis))); geaendert(); zeichnen(); }
      catch { api.toast('Dieses Bild konnte nicht verwendet werden.'); }
    };
    if (q('[data-ohne]')) q('[data-ohne]').onclick = () => { a.bild = ''; geaendert(); zeichnen(); };
  };
  // Die Garage wird oft neu gezeichnet, darum den Kasten jedes Mal wieder einsetzen
  const show = app.show, ui = app.ui, altSet = show.set, altFrame = show.frame, altRender = ui.render;
  const inGarage = () => !app.game && ui.view === 'garage' && app.profile;
  const einsetzen = () => {
    if (!inGarage()) { ansicht = 'drehen'; return; }
    const wrap = ui.el.querySelector('.wrap');
    if (wrap && box.parentNode !== wrap) wrap.insertBefore(box, wrap.querySelector('[data-c^="ad:"]')?.closest('section')?.nextSibling || null);
  };
  show.set = function (...args) {
    const vorher = this.car;
    altSet.apply(this, args);
    if (this.car && this.car !== vorher) { if (vorher) lack.delete(vorher); male(this.car, meine); }
  };
  ui.render = function (...args) { const r = altRender.apply(this, args); einsetzen(); return r; };
  // Für die gewählte Ansicht bleibt der Drehteller stehen
  const DREH = { rechts: 0, links: Math.PI, vorn: -Math.PI / 2, hinten: Math.PI / 2, oben: 0 };
  show.frame = function (t) {
    if (!inGarage() || !(ansicht in DREH)) return altFrame.call(this, t);
    const r = app.renderer, rand = ui.el.querySelector('.wrap')?.getBoundingClientRect().right || 0, frei = innerWidth - rand;
    r.shadowMap.enabled = false; r.toneMappingExposure = 1;
    this.table.rotation.y = DREH[ansicht];
    // Abstand und Versatz so, dass das ganze Auto neben dem Menü Platz hat
    const tan = Math.tan(18 * Math.PI / 180), breit = frei > 240;
    const d = Math.max(9.6, breit ? 6 / (frei / innerHeight * 2 * tan) : 5.6 / (innerWidth / innerHeight * 2 * tan));
    const x = breit ? -((rand + innerWidth) / 2 - innerWidth / 2) * 2 * d * tan / innerHeight : 0;
    if (ansicht === 'oben') { this.cam.position.set(x, d, 0.01); this.cam.lookAt(x, 0, 0); }
    else { this.cam.position.set(x, d * 0.18, d); this.cam.lookAt(x, 0.55, 0); }
    this.cam.updateMatrixWorld(); r.render(this.scene, this.cam);
  };
  zeichnen();
  if (show.car) male(show.car, meine);
  einsetzen();

  api.on('start', g => { lack.clear(); if (g.replay) return; alle(); senden(); api.send({ frage: true }); });
  api.on('end', () => { clearTimeout(sendeUhr); lack.clear(); });
  api.cleanup(() => {
    clearTimeout(sendeUhr); box.remove();
    show.set = altSet; show.frame = altFrame; ui.render = altRender;
    for (const m of lack.keys()) male(m, []); // ursprünglichen Lack wiederherstellen
    lack.clear();
  });
};
