// Straßenrennen: Punkte auf der OpenStreetMap-Karte setzen, die Route folgt echten Straßen und wird zur Strecke.
const LEAFLET = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/';
const ROUTER = 'https://routing.openstreetmap.de/routed-car/route/v1/driving/';
const SUCHE = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=';
const v = new URL(import.meta.url).search;

export default async api => {
  const [{ baueStrecke }, { layout }, { einbauen }] = await Promise.all([import('./route.js' + v), import('/shared/build.js'), import('./welt.js' + v)]);
  const app = api.app;
  // Wo liegt welche Strecke auf der Erde? Ohne diesen Anker gibt es keine echten Häuser.
  const anker = api.load('anker', {});
  const merken = (id, a) => { anker[id] = a; api.save('anker', anker); };
  api.cleanup(await einbauen(api, id => anker[id]));
  const teilen = track => { if (anker[track] && app.room) api.send({ geo: { track, a: anker[track] } }); };
  api.on('message', m => {
    if (m.frage) return teilen(String(m.frage));
    const g = m.geo;
    if (g && typeof g.track === 'string' && Array.isArray(g.a) && g.a.length === 2 && g.a.every(Number.isFinite)) merken(g.track, g.a);
  });
  // Anker im Raum verteilen, sobald eine eigene Strecke gewählt ist, damit alle die Häuser schon beim Laden haben
  let geteilt = '';
  const uhr = setInterval(() => {
    const r = app.room, t = r?.settings.track;
    if (!r || !t || !app.cfg.tracks[t]?.custom) { geteilt = ''; return; }
    const stand = t + r.phase + (r.members || r.players || []).length + !!anker[t];
    if (stand === geteilt) return;
    geteilt = stand;
    if (anker[t]) teilen(t); else api.send({ frage: t });
  }, 800);
  api.cleanup(() => clearInterval(uhr));
  let box = null, map = null, punkte = [], marker = [], linie = null, fehlerPunkt = null, fertig = null, anfrage = 0;

  api.css('.osm-box{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;background:#15171a;color:#fff;font:600 16px "Barlow Condensed",sans-serif}.osm-bar{display:flex;flex-wrap:wrap;gap:6px;padding:8px;align-items:center}.osm-bar input,.osm-bar select{font:inherit;padding:6px;min-width:0}.osm-map{flex:1;min-height:0}.osm-info{padding:0 8px 8px}');
  const skript = () => window.L ? Promise.resolve() : new Promise((ok, no) => {
    const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = LEAFLET + 'leaflet.min.css'; document.head.append(c);
    const s = document.createElement('script'); s.src = LEAFLET + 'leaflet.min.js'; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('Karte nicht ladbar. Ist dieses Gerät im Internet?')); }; document.head.append(s);
  });
  const $ = s => box.querySelector(s);
  const info = t => { if (box) $('.osm-info').textContent = t; };
  const zu = () => { map?.remove(); box?.remove(); box = map = linie = fehlerPunkt = fertig = null; punkte = []; marker = []; anfrage++; };
  api.cleanup(zu);

  const route = async () => {
    const nr = ++anfrage;
    fertig = null; $('[data-ok]').disabled = true;
    linie?.remove(); fehlerPunkt?.remove();
    if (punkte.length < 3) return info(`Setze noch ${3 - punkte.length} Punkt(e). Am besten im Uhrzeigersinn rund um ein paar Häuserblocks oder Dörfer.`);
    info('Route wird gesucht …');
    try {
      const r = await fetch(ROUTER + [...punkte, punkte[0]].map(p => `${p[1].toFixed(6)},${p[0].toFixed(6)}`).join(';') + '?overview=full&geometries=geojson&continue_straight=true');
      const j = await r.json();
      if (nr !== anfrage || !box) return;
      if (j.code !== 'Ok') return info('Zwischen diesen Punkten wurde keine Straße gefunden.');
      const geo = j.routes[0].geometry.coordinates;
      linie = window.L.polyline(geo.map(p => [p[1], p[0]]), { color: '#e8112d', weight: 5 }).addTo(map);
      const e = baueStrecke(geo, +$('[data-breit]').value, layout);
      if (!e.ok) { if (e.wo) fehlerPunkt = window.L.circle(e.wo, { radius: 35, color: '#ffb000' }).addTo(map); return info(e.grund); }
      fertig = e; $('[data-ok]').disabled = false;
      info(`Passt: ${(e.length / 1000).toFixed(2)} km. Jetzt Namen eingeben und speichern.`);
    } catch (err) { console.error(err); if (nr === anfrage) info('Der Routendienst antwortet nicht. Bitte gleich noch einmal versuchen.'); }
  };

  const punkt = ll => {
    punkte.push([ll.lat, ll.lng]);
    marker.push(window.L.circleMarker(ll, { radius: 8, color: '#111', fillColor: '#ffd400', fillOpacity: 1 }).bindTooltip(String(punkte.length), { permanent: true }).addTo(map));
    route();
  };

  const speichern = () => {
    const name = $('[data-name]').value.trim();
    if (!name) return info('Die Strecke braucht noch einen Namen.');
    if (!fertig) return;
    const spec = { name, pts: fertig.pts, half: +$('[data-breit]').value, land: $('[data-land]').value, hills: 'flach', runoff: $('[data-rand]').value, seed: 1 + Math.floor(Math.random() * 99998), classes: Object.keys(app.cfg.classes) };
    app.net.send({ t: 'saveTrack', spec });
    const ankerNeu = fertig.anker;
    info('Strecke wird gebaut …'); $('[data-ok]').disabled = true;
    const start = Date.now(), nr = anfrage;
    const warte = setInterval(() => {
      const gefunden = Object.entries(app.cfg.tracks).find(([, t]) => t.custom && t.name === spec.name && t.owner === app.profile?.id);
      if (nr !== anfrage) return clearInterval(warte);
      if (gefunden) {
        clearInterval(warte); merken(gefunden[0], ankerNeu); zu();
        api.modal(`<h2>Strecke fertig</h2><p>${api.esc(spec.name)} steht jetzt bei den Strecken.</p><button class="btn go" data-jetzt>Jetzt fahren</button><button class="btn" data-spaeter>Später</button>`);
        document.querySelector('#modal [data-jetzt]').onclick = () => {
          api.closeModal();
          if (app.room) app.net.send({ t: 'settings', patch: { track: gefunden[0] } }); else app.net.send({ t: 'create', settings: { mode: 'rennen', track: gefunden[0] } });
        };
        document.querySelector('#modal [data-spaeter]').onclick = api.closeModal;
      } else if (Date.now() - start > 30000) { clearInterval(warte); info('Speichern hat nicht geklappt. Gibt es den Namen schon?'); $('[data-ok]').disabled = false; }
    }, 500);
    api.cleanup(() => clearInterval(warte));
  };

  const oeffnen = async () => {
    if (box) return;
    try { await skript(); } catch (e) { return api.toast(e.message); }
    box = document.createElement('div'); box.className = 'osm-box';
    box.innerHTML = `<div class="osm-bar"><input data-ort placeholder="Ort suchen" aria-label="Ort suchen"><button class="btn sm" data-such>Suchen</button><button class="btn sm" data-zurueck>Punkt zurück</button><button class="btn sm" data-leer>Alles löschen</button><button class="btn sm red" data-zu>Schließen</button></div>
      <div class="osm-bar"><input data-name maxlength="24" placeholder="Name der Strecke" aria-label="Name"><select data-breit aria-label="Breite"><option value="4.5">Schmale Straße</option><option value="6" selected>Normal</option><option value="7.5">Breit</option></select><select data-land aria-label="Umgebung"><option value="stadt">Stadt</option><option value="felder">Felder</option><option value="wald">Wald</option><option value="kueste">Küste</option></select><select data-rand aria-label="Rand"><option value="mauer" selected>Mauer</option><option value="gras">Gras</option><option value="kies">Kies</option></select><button class="btn sm go" data-ok disabled>Speichern</button></div>
      <div class="osm-info"></div><div class="osm-map"></div>`;
    for (const e of ['keydown', 'keyup']) box.addEventListener(e, ev => ev.stopPropagation()); // Tippen steuert nicht das Spiel
    document.body.append(box);
    map = window.L.map($('.osm-map')).setView(api.load('ort', [49.567, 10.886]), 15);
    window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap-Mitwirkende' }).addTo(map);
    map.on('click', e => punkt(e.latlng));
    map.on('moveend', () => { const c = map.getCenter(); api.save('ort', [c.lat, c.lng]); });
    const suche = async () => {
      const t = $('[data-ort]').value.trim(); if (!t) return;
      try { const j = await (await fetch(SUCHE + encodeURIComponent(t))).json(); if (!map) return; if (!j[0]) return info('Ort nicht gefunden.'); map.setView([+j[0].lat, +j[0].lon], 15); }
      catch { info('Die Ortssuche antwortet nicht.'); }
    };
    $('[data-such]').onclick = suche; $('[data-ort]').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') suche(); };
    $('[data-zurueck]').onclick = () => { punkte.pop(); marker.pop()?.remove(); route(); };
    $('[data-leer]').onclick = () => { punkte = []; marker.forEach(m => m.remove()); marker = []; route(); };
    $('[data-zu]').onclick = zu; $('[data-ok]').onclick = speichern;
    $('[data-breit]').onchange = route;
    route();
  };

  api.action('home', 'Rennen auf echten Straßen', 'Strecke aus OpenStreetMap bauen', oeffnen);
};
