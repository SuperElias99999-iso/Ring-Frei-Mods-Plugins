// Eigene Cups. Der Gastgeber führt den Cup, die Punkte werden in seinem Browser gespeichert.
const PUNKTE = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

export default api => {
  const app = api.app, esc = s => api.esc(String(s));
  let cups = api.load('cups', []), aktiv = api.load('aktiv', null), wartet = null, entwurf = null;
  const speichern = () => { api.save('cups', cups); api.save('aktiv', aktiv); };
  const cup = () => cups.find(c => c.id === aktiv);
  const strecke = id => app.cfg.tracks[id];
  const host = () => app.room && app.room.hostId === app.profile?.id;
  const q = s => document.querySelector('#modal ' + s);
  let titel = api.load('titel', {}); // Fahrername → Titel
  const voll = name => Object.hasOwn(titel, name) ? `[${titel[name]}] ${name}` : name;
  const titelSpeichern = () => { api.save('titel', titel); app.ui.render(); };

  api.css('.cc-row{display:flex;gap:6px;align-items:center;margin:4px 0}.cc-row span{flex:1}.cc-row select,.cc-name,.cc-titel{font:inherit;padding:4px;max-width:100%}.cc-tab{width:100%;border-collapse:collapse}.cc-tab td{padding:3px 6px;border-bottom:1px solid #8884}');

  const tabelle = c => {
    const l = Object.values(c.stand).sort((a, b) => b.punkte - a.punkte || b.siege - a.siege);
    return l.length ? `<table class="cc-tab">${l.map((e, i) => `<tr><td>${i + 1}.</td><td>${esc(e.name)}</td><td>${e.punkte} P</td><td>${e.siege} Siege</td></tr>`).join('')}</table>` : '<p>Noch keine Punkte.</p>';
  };

  const liste = () => {
    api.modal(`<h2>Eigene Cups</h2>${cups.map(c => `<div class="cc-row"><span><b>${esc(c.name)}</b><br><small>${c.idx >= c.runden.length ? 'Beendet' : `Lauf ${c.idx + 1} von ${c.runden.length}`}</small></span><button class="btn sm go" data-los="${c.id}">Auswählen</button><button class="btn sm red" data-weg="${c.id}">Löschen</button></div>`).join('') || '<p>Noch kein Cup angelegt.</p>'}${Object.entries(titel).map(([n, t]) => `<div class="cc-row"><span>🏆 ${esc(t)}: ${esc(n)}</span><button class="btn sm" data-titelweg="${esc(n)}">Titel entfernen</button></div>`).join('')}<button class="btn go" data-neu>Neuer Cup</button><button class="btn" data-zu>Schließen</button>`);
    document.querySelectorAll('#modal [data-los]').forEach(b => b.onclick = () => { aktiv = b.dataset.los; speichern(); stand(); });
    document.querySelectorAll('#modal [data-weg]').forEach(b => b.onclick = () => { cups = cups.filter(c => c.id !== b.dataset.weg); speichern(); app.ui.render(); liste(); });
    document.querySelectorAll('#modal [data-titelweg]').forEach(b => b.onclick = () => { delete titel[b.dataset.titelweg]; titelSpeichern(); liste(); });
    q('[data-neu]').onclick = () => { entwurf = { name: 'Mein Cup', titel: 'Champion', runden: [] }; editor(); };
    q('[data-zu]').onclick = api.closeModal;
  };

  const editor = () => {
    const tracks = Object.entries(app.cfg.tracks);
    api.modal(`<h2>Neuer Cup</h2><input class="cc-name" maxlength="30" value="${esc(entwurf.name)}" aria-label="Name"><div class="cc-row"><span>Titel für den Sieger</span><input class="cc-titel" maxlength="16" value="${esc(entwurf.titel)}" aria-label="Titel"></div>
      ${entwurf.runden.map((r, i) => `<div class="cc-row"><span>${i + 1}. ${esc(strecke(r.track)?.name)} · ${esc(app.cfg.classes[r.class]?.name)}${r.wet ? ' · Regen' : ''} · ${r.time}</span><button class="btn sm red" data-raus="${i}">✕</button></div>`).join('')}
      <div class="cc-row"><select id="cc-t" aria-label="Strecke">${tracks.map(([id, t]) => `<option value="${id}">${esc(t.name)}</option>`).join('')}</select><select id="cc-c" aria-label="Klasse"></select></div>
      <div class="cc-row"><select id="cc-z" aria-label="Tageszeit"><option value="tag">Tag</option><option value="abend">Abend</option><option value="nacht">Nacht</option></select><label><input type="checkbox" id="cc-w"> Regen</label><button class="btn sm" data-add>Lauf hinzufügen</button></div>
      <button class="btn go" data-ok ${entwurf.runden.length ? '' : 'disabled'}>Cup speichern</button><button class="btn" data-ab>Abbrechen</button>`);
    const t = q('#cc-t'), c = q('#cc-c'), klassen = () => { c.innerHTML = strecke(t.value).classes.map(k => `<option value="${k}">${esc(app.cfg.classes[k].name)}</option>`).join(''); };
    t.value = entwurf.letzte || tracks[0][0]; klassen(); t.onchange = klassen;
    q('.cc-name').oninput = e => { entwurf.name = e.target.value; };
    q('.cc-titel').oninput = e => { entwurf.titel = e.target.value; };
    q('[data-add]').onclick = () => { entwurf.letzte = t.value; entwurf.runden.push({ track: t.value, class: c.value, time: q('#cc-z').value, wet: q('#cc-w').checked }); editor(); };
    document.querySelectorAll('#modal [data-raus]').forEach(b => b.onclick = () => { entwurf.runden.splice(+b.dataset.raus, 1); editor(); });
    q('[data-ok]').onclick = () => { const neu = { id: Date.now().toString(36), name: entwurf.name.trim() || 'Cup', titel: entwurf.titel.trim(), runden: entwurf.runden, idx: 0, stand: {} }; cups.push(neu); aktiv = neu.id; speichern(); app.ui.render(); stand(); };
    q('[data-ab]').onclick = liste;
  };

  const stand = () => {
    const c = cup(); if (!c) return liste();
    const r = c.runden[c.idx];
    api.modal(`<h2>${esc(c.name)}</h2><p>${r ? `Nächster Lauf ${c.idx + 1}/${c.runden.length}: <b>${esc(strecke(r.track)?.name || 'Strecke fehlt')}</b>` : 'Cup beendet!'}</p>${tabelle(c)}
      ${r ? `<button class="btn go" data-fahr>${app.room ? 'Lauf starten' : 'Raum öffnen'}</button>` : '<button class="btn" data-neustart>Cup neu starten</button>'}<button class="btn" data-liste>Alle Cups</button><button class="btn" data-zu>Schließen</button>`);
    if (r) q('[data-fahr]').onclick = fahren; else q('[data-neustart]').onclick = () => { c.idx = 0; c.stand = {}; delete c.meister; speichern(); app.ui.render(); stand(); };
    q('[data-liste]').onclick = liste; q('[data-zu]').onclick = api.closeModal;
  };

  const fahren = () => {
    const c = cup(), r = c?.runden[c.idx]; if (!r) return stand();
    if (!strecke(r.track)) return api.toast('Diese Strecke gibt es nicht mehr.');
    api.closeModal();
    if (!app.room) { app.net.send({ t: 'create', settings: { mode: 'rennen', track: r.track, class: r.class } }); return api.toast('Raum offen. Wenn alle da sind: „Cup: Lauf starten“.'); }
    if (!host()) return api.toast('Nur der Gastgeber kann den Cup-Lauf starten.');
    if (app.room.phase === 'race') return;
    wartet = { cup: c.id, idx: c.idx, track: r.track, class: r.class, lief: false };
    app.net.send({ t: 'settings', patch: { mode: 'rennen', track: r.track, class: r.class, time: r.time, wet: r.wet } });
    app.net.send({ t: 'start' });
  };

  // Ergebnis abholen, sobald das gestartete Rennen ausgewertet ist
  const uhr = setInterval(() => {
    const room = app.room;
    if (!wartet) return;
    if (!room) { wartet = null; return; }
    if (room.phase === 'race') { wartet.lief = true; return; }
    if (!wartet.lief) return;
    const res = room.results, c = cups.find(x => x.id === wartet.cup);
    if (room.phase === 'results' && res && c && c.idx === wartet.idx && res.track === wartet.track && res.class === wartet.class) {
      for (const z of res.rows) {
        const e = c.stand[z.key] ||= { name: z.name, punkte: 0, siege: 0 };
        e.punkte += (PUNKTE[z.pos - 1] || 0) + (z.fast && z.pos <= 10 ? 1 : 0);
        if (z.pos === 1) e.siege++;
      }
      c.idx++;
      if (c.idx >= c.runden.length) {
        const sieger = Object.values(c.stand).sort((a, b) => b.punkte - a.punkte || b.siege - a.siege)[0];
        c.meister = sieger?.name;
        if (sieger && c.titel) { titel[sieger.name] = c.titel; titelSpeichern(); api.toast(`${sieger.name} gewinnt den Titel „${c.titel}“!`); }
      }
      speichern(); app.ui.render();
      api.send({ name: c.name, idx: c.idx, n: c.runden.length, stand: c.stand });
      wartet = null; stand();
    } else wartet = null; // abgebrochen: Lauf zählt nicht
  }, 500);
  api.cleanup(() => clearInterval(uhr));

  // Titel an alle im Raum schicken, sobald sich Raum, Mitspieler oder Titel ändern
  let gesendet = '';
  const teilen = setInterval(() => {
    if (!host()) { gesendet = ''; return; }
    const stempel = app.room.id + app.room.players.length + JSON.stringify(titel);
    if (stempel !== gesendet) { gesendet = stempel; api.send({ titel: Object.entries(titel).slice(-40) }); }
  }, 1500);
  api.cleanup(() => clearInterval(teilen));

  api.on('message', (m, von) => {
    if (app.room?.hostId !== von.id) return;
    if (Array.isArray(m.titel) && !host()) {
      for (const [n, t] of m.titel) if (typeof n === 'string' && typeof t === 'string') Object.defineProperty(titel, n.slice(0, 30), { value: t.slice(0, 16), enumerable: true, writable: true, configurable: true });
      return titelSpeichern();
    }
    if (!m.stand) return;
    api.toast(`${String(m.name).slice(0, 30)}: Zwischenstand nach Lauf ${+m.idx} von ${+m.n} – vorne: ${Object.values(m.stand).sort((a, b) => b.punkte - a.punkte)[0]?.name || '?'}`);
  });

  const zeile = c => {
    const fertig = c.idx >= c.runden.length;
    return `<div class="row"><span class="g"><b>${esc(c.name)}</b><small>${fertig ? `Champion: ${esc(voll(c.meister || '?'))}` : `${c.idx} von ${c.runden.length} Läufen gefahren`}${c.titel ? ` · Titel: ${esc(c.titel)}` : ''}</small></span><button class="btn sm" data-cc="stand:${c.id}">Tabelle</button>${!fertig && (!app.room || host()) ? `<button class="btn sm go" data-cc="fahr:${c.id}">${c.idx ? 'Weiter' : 'Starten'}</button>` : ''}</div>`;
  };
  const einsetzen = () => {
    const el = app.ui.el;
    el.querySelectorAll('.cc-inj').forEach(x => x.remove());
    if (app.game) return;
    const inRaum = app.ui.vk === 'lobby' && app.room?.settings.mode === 'meisterschaft';
    if (cups.length && (app.ui.vk === 'home' || inRaum)) {
      const box = document.createElement(inRaum ? 'div' : 'section'); box.className = 'cc-inj';
      box.innerHTML = `${inRaum ? '' : '<h3>Meisterschaften: Eigene Cups</h3>'}${cups.map(zeile).join('')}`;
      box.querySelectorAll('[data-cc]').forEach(b => b.onclick = () => { const [was, id] = b.dataset.cc.split(':'); aktiv = id; speichern(); was === 'fahr' ? fahren() : stand(); });
      const meisterschaft = [...el.querySelectorAll('section')].find(x => x.querySelector('h3')?.textContent === 'Meisterschaft');
      if (inRaum) meisterschaft?.querySelector('h3').after(box);
      else { const wrap = el.querySelector('.wrap'); wrap?.insertBefore(box, wrap.querySelectorAll('section')[1] || null); }
    }
  };
  // Regenbogen-Titel vor jeden Namen setzen, egal wo er auftaucht (Menüs, Rangliste, Fenster)
  api.css('.cc-pille{display:inline-block;margin-right:5px}.cc-rb{background:linear-gradient(90deg,#ff4d4d,#ffa033,#ffe733,#4dff6a,#33e0ff,#6a8cff,#d86bff,#ff4d4d) 0 0/200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:none;animation:cc-lauf 2.5s linear infinite}@keyframes cc-lauf{to{background-position:-200% 0}}#tower li.me .cc-rb{background-image:linear-gradient(90deg,#c00018,#b34700,#6b6000,#00701a,#006a80,#1736c4,#8a0f9e,#c00018)}');
  const faerben = () => {
    const namen = new Map();
    for (const n of Object.keys(titel)) { namen.set(n, n); namen.set(voll(n), n); }
    if (!namen.size) return;
    const lauf = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), treffer = [];
    for (let n = lauf.nextNode(); n; n = lauf.nextNode()) if (namen.has(n.nodeValue) && !/^(OPTION|SCRIPT|STYLE|TEXTAREA)$/.test(n.parentElement.tagName)) treffer.push(n);
    for (const n of treffer) {
      const name = namen.get(n.nodeValue), pille = document.createElement('span'), farbe = document.createElement('span');
      pille.className = 'cc-pille'; farbe.className = 'cc-rb'; farbe.textContent = `[${titel[name]}]`; pille.append(farbe);
      n.nodeValue = ' ' + name; n.before(pille); // danach passt der Text nicht mehr, also keine Schleife
    }
  };
  // Rangliste so breit wie der längste Eintrag, damit Titel und Name ganz zu sehen sind
  api.css('#tower{width:max-content;min-width:218px;max-width:60vw}#tower li span{overflow:visible}#tower li em{margin-left:6px}@media (max-width:900px),(max-height:520px){#tower{min-width:158px}}');
  const waechter = new MutationObserver(faerben);
  waechter.observe(document.body, { childList: true, subtree: true, characterData: true });
  api.cleanup(() => { waechter.disconnect(); document.querySelectorAll('.cc-pille').forEach(x => x.remove()); });

  const altRender = app.ui.render;
  const neuRender = function (...a) { const r = altRender.apply(this, a); einsetzen(); return r; };
  app.ui.render = neuRender;
  api.cleanup(() => { if (app.ui.render === neuRender) app.ui.render = altRender; app.ui.el.querySelectorAll('.cc-inj').forEach(x => x.remove()); });
  app.ui.render();
  faerben();

  // Im Rennen: Titel in der Rangliste und auf dem Namensschild
  api.on('frame', g => {
    for (const e of g.cars.values()) {
      if (e.ohneTitel === undefined) e.ohneTitel = e.name;
      const name = voll(e.ohneTitel);
      if (name === e.name || !Object.hasOwn(titel, e.ohneTitel)) continue;
      e.name = name;
      const tex = e.tag.material.map, c = tex.image, x = c.getContext('2d');
      x.clearRect(0, 0, c.width, c.height);
      x.font = '700 30px "Barlow Condensed",sans-serif';
      const vorn = `[${titel[e.ohneTitel]}] `, a = x.measureText(vorn).width, ganz = a + x.measureText(e.ohneTitel).width, k = Math.min(1, 236 / ganz);
      x.save(); x.translate(128 - ganz * k / 2, 24); x.scale(k, 1); x.textAlign = 'left'; x.textBaseline = 'middle';
      const bunt = x.createLinearGradient(0, 0, a, 0);
      ['#ff4d4d', '#ffa033', '#ffe733', '#4dff6a', '#33e0ff', '#6a8cff', '#d86bff'].forEach((f, i) => bunt.addColorStop(i / 6, f));
      x.lineWidth = 5; x.lineJoin = 'round'; x.strokeStyle = 'rgba(0,0,0,.75)'; x.strokeText(vorn, 0, 0); x.strokeText(e.ohneTitel, a, 0); // dünner Rand statt Kasten, damit man es vor dem Himmel liest
      x.fillStyle = bunt; x.fillText(vorn, 0, 0);
      x.fillStyle = '#fff'; x.fillText(e.ohneTitel, a, 0);
      x.restore();
      tex.needsUpdate = true;
    }
  });

  api.action('home', 'Eigene Cups', 'Meisterschaften selbst zusammenstellen', liste);
  api.action(['room', 'results'], 'Cup: Lauf starten', 'Nächster Lauf deines ausgewählten Cups', stand, () => host() && !!cup());
};
