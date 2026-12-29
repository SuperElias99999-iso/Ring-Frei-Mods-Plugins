// Echte Umgebung: Häuser und Straßen aus OpenStreetMap in die Spielwelt einbauen, Abzweigungen absperren.
const SERVER = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const BREITE = { motorway: 10, trunk: 9, primary: 8, secondary: 7.5, tertiary: 7, unclassified: 6, residential: 5.5, living_street: 5, service: 3.5, pedestrian: 5, track: 3, motorway_link: 6, trunk_link: 6, primary_link: 6, secondary_link: 5.5, tertiary_link: 5.5 };
const speicher = new Map();

async function laden(id, anker, tr) {
  if (speicher.has(id)) return speicher.get(id);
  const [lat0, lon0] = anker, kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 110540;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < tr.n; i++) { x0 = Math.min(x0, tr.x[i]); x1 = Math.max(x1, tr.x[i]); z0 = Math.min(z0, tr.z[i]); z1 = Math.max(z1, tr.z[i]); }
  // nur ein Schlauch um die Strecke, damit auch lange Runden nicht riesig werden
  const um = [];
  for (let i = 0; i < tr.n; i += Math.max(1, Math.round(60 / tr.ds))) um.push((lat0 - tr.z[i] / ky).toFixed(5), (lon0 + tr.x[i] / kx).toFixed(5));
  um.push(um[0], um[1]);
  const q = `[out:json][timeout:40];(way["building"](around:130,${um});way["highway"](around:110,${um}););out geom;`;
  let daten;
  for (const s of SERVER) {
    try {
      const r = await fetch(s, { method: 'POST', body: new URLSearchParams({ data: q }), signal: AbortSignal.timeout(45000) });
      if (r.ok) { daten = await r.json(); break; }
    } catch (e) { console.warn(e); }
  }
  if (!daten) throw new Error('OpenStreetMap antwortet nicht');
  const haeuser = [], strassen = [];
  for (const w of daten.elements) {
    if (!w.geometry) continue;
    const P = w.geometry.map(p => [(p.lon - lon0) * kx, -(p.lat - lat0) * ky]), t = w.tags || {};
    if (t.building) {
      if (P.length < 4) continue;
      P.pop();
      const art = /church|chapel|cathedral/.test(t.building) ? 2 : /industrial|warehouse|retail|commercial|supermarket|hangar/.test(t.building) ? 3 : 0;
      const hoch = parseFloat(t.height) || (parseFloat(t['building:levels']) * 3 + 1.5) || (/garage|shed|carport|hut/.test(t.building) ? 3 : art === 2 ? 12 : 7);
      haeuser.push({ art, hoch: Math.min(80, Math.max(2.5, hoch)), P });
    } else if (BREITE[t.highway] && t.tunnel !== 'yes') strassen.push({ b: Math.min(14, parseFloat(t.width) || BREITE[t.highway]), P });
  }
  const d = { haeuser, strassen };
  speicher.set(id, d);
  return d;
}

// Abstand zur Mittellinie samt nächstem Punkt
function sucher(tr) {
  const G = 40, netz = new Map();
  for (let i = 0; i < tr.n; i++) { const k = Math.floor(tr.x[i] / G) + ',' + Math.floor(tr.z[i] / G); (netz.get(k) || netz.set(k, []).get(k)).push(i); }
  return (x, z) => {
    let d = 1e9, i = -1;
    const a = Math.floor(x / G), b = Math.floor(z / G);
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const j of netz.get((a + u) + ',' + (b + v)) || []) { const e = Math.hypot(x - tr.x[j], z - tr.z[j]); if (e < d) { d = e; i = j; } }
    return { d, i };
  };
}
const punkte = (P, schritt, zu) => {
  const out = [];
  for (let k = 0; k < P.length - (zu ? 0 : 1); k++) {
    const a = P[k], b = P[(k + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / schritt));
    for (let j = 0; j < n; j++) out.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]);
  }
  if (!zu) out.push(P.at(-1));
  return out;
};

export async function einbauen(api, ankerVon) {
  const { World, Geo, canvasTex } = await import('/js/world.js');
  const T = api.THREE, W = World.prototype, alt = { barriers: W.barriers, build: W.build, prepLand: W.prepLand, stands: W.stands, free: W.free };

  W.prepLand = function () {
    alt.prepLand.call(this);
    if (this.osm) for (let i = 0; i < this.ras.length; i++) if (this.ras[i] === 5) this.ras[i] = 4; // erfundenes Straßenraster entfernen
  };
  // Mauer, Zaun und Werbung an den Abzweigungen nicht bauen
  W.barriers = function () {
    const luecken = this.osm?.luecken;
    if (!luecken?.length) return alt.barriers.call(this);
    const face = Geo.prototype.face;
    Geo.prototype.face = function (q, ...rest) {
      const x = (q[0][0] + q[1][0]) / 2, z = (q[0][2] + q[1][2]) / 2;
      if (luecken.some(o => Math.hypot(o.x - x, o.z - z) < o.b / 2 + 0.3)) return;
      return face.call(this, q, ...rest);
    };
    try { return alt.barriers.call(this); } finally { Geo.prototype.face = face; }
  };
  W.stands = function () { if (this.osm) { this.standPos = []; return; } return alt.stands.call(this); };
  W.free = function (x, z, r) { return alt.free.call(this, x, z, r) && !(this.osm?.belegt.has(Math.floor(x / 4) + ',' + Math.floor(z / 4))); };

  W.build = async function (progress) {
    const tr = this.tr, anker = ankerVon(String(tr.id).split('@')[0]);
    if (!anker) return alt.build.call(this, progress);
    let d;
    try { progress?.('Häuser und Straßen von OpenStreetMap', 0); d = await laden(tr.id, anker, tr); }
    catch (e) { console.warn(e); api.toast('Echte Umgebung nicht geladen: ' + e.message); return alt.build.call(this, progress); }

    const nah = sucher(tr), half = tr.data.half || tr.half;
    // Abzweigungen: wo eine Straße die Mauerlinie der Rennstrecke quert
    const ausser = p => { const n = nah(...p); if (n.i < 0) return { a: 10 }; const lat = (p[0] - tr.x[n.i]) * -tr.tz[n.i] + (p[1] - tr.z[n.i]) * tr.tx[n.i]; return { a: n.d - (lat > 0 ? tr.br[n.i] : tr.bl[n.i]), i: n.i }; };
    const orte = [];
    for (const s of d.strassen) {
      const P = punkte(s.P, 1.5);
      for (let k = 0; k + 1 < P.length; k++) {
        const a = ausser(P[k]), b = ausser(P[k + 1]);
        if ((a.a < 0) === (b.a < 0) || a.i === undefined || b.i === undefined) continue;
        const u = a.a / (a.a - b.a), x = P[k][0] + (P[k + 1][0] - P[k][0]) * u, z = P[k][1] + (P[k + 1][1] - P[k][1]) * u;
        // führt der Weg wirklich weg und quer zur Strecke?
        const raus = a.a < 0 ? 1 : -1;
        let weit = false;
        for (let m = a.a < 0 ? k + 1 : k; m >= 0 && m < P.length && Math.abs(m - k) < 30; m += raus) if (ausser(P[m]).a > 6) { weit = true; break; }
        const i = a.i, tx = tr.tx[i], tz = tr.tz[i], vx = P[k + 1][0] - P[k][0], vz = P[k + 1][1] - P[k][1], quer = Math.abs(vx * tz - vz * tx) / (Math.hypot(vx, vz) || 1);
        if (!weit || quer < 0.45 || orte.some(o => Math.hypot(o.x - x, o.z - z) < Math.max(7, s.b))) continue;
        orte.push({ x, z, y: tr.y[i], tx, tz, b: Math.min(10, s.b / Math.max(0.6, quer) + 1) });
      }
    }

    // Häuser, die in die Fahrbahn ragen würden, weglassen
    const haeuser = d.haeuser.filter(h => punkte(h.P, 3, true).every(p => { const n = nah(...p); return n.i < 0 || n.d > half + 2; }));
    const belegt = new Set();
    for (const s of d.strassen) for (const p of punkte(s.P, 2)) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) belegt.add((Math.floor(p[0] / 4) + a) + ',' + (Math.floor(p[1] / 4) + b));
    this.osm = { belegt };
    const vorher = tr.data.buildings;
    tr.data.buildings = haeuser.map(h => [Math.round(h.hoch * 10), h.art, 0, ...h.P.flatMap(p => [Math.round(p[0] * 10), Math.round(p[1] * 10)])]);
    this.osm.luecken = orte;
    try { await alt.build.call(this, progress); }
    finally { tr.data.buildings = vorher; }

    // ---------- Nebenstraßen ----------
    const zellen = new Map(), geo = (x, z) => { const k = Math.floor(x / 300) + ',' + Math.floor(z / 300); return zellen.get(k) || zellen.set(k, new Geo()).get(k); };
    const hoehe = (x, z) => { const n = nah(x, z); return n.i >= 0 && n.d < half + 6 ? tr.y[n.i] - 0.015 : this.height(x, z) + 0.12; };
    const grau = new T.Color('#4a4c50');
    for (const s of d.strassen) {
      const P = punkte(s.P, 4);
      for (let k = 0; k + 1 < P.length; k++) {
        const a = P[k], b = P[k + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * s.b / 2, nz = (b[0] - a[0]) / l * s.b / 2;
        const na = nah(...a), nb = nah(...b);
        if (na.d < half && nb.d < half) continue; // liegt unter der Rennstrecke
        const Q = [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]].map(p => [p[0], hoehe(...p), p[1]]);
        geo(...a).face(Q, null, grau);
      }
    }
    const asphalt = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 });
    for (const g of zellen.values()) if (g.i.length) this.add(new T.Mesh(g.build(true), asphalt), false, true, 0.8);

    // ---------- Absperrungen in den Mauerlücken ----------
    const streifen = canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#d6131f'; for (let x = -h; x < w; x += 48) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 24, h); g.lineTo(x + 24 + h, 0); g.lineTo(x + h, 0); g.fill(); } });
    const schild = canvasTex(256, 96, (g, w, h) => { g.fillStyle = '#ffd400'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.font = 'bold 50px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('GESPERRT', w / 2, h / 2, w - 16); });
    const brett = new T.MeshLambertMaterial({ map: streifen }), tafel = new T.MeshLambertMaterial({ map: schild }), fuss = new T.MeshLambertMaterial({ color: '#33363b' }), huetchen = new T.MeshLambertMaterial({ color: '#ff6a00' });
    const kegel = new T.ConeGeometry(0.22, 0.7, 10), bein = new T.BoxGeometry(0.1, 1.05, 0.6);
    for (const o of orte) {
      const setze = (geom, mat, entlang, y, aus = 0) => {
        const x = o.x + o.tx * entlang, z = o.z + o.tz * entlang, m = new T.Mesh(geom, mat);
        m.position.set(x - o.tz * aus, o.y + y, z + o.tx * aus); m.rotation.y = -Math.atan2(o.tz, o.tx);
        this.add(m, true, true, 0.5);
      };
      setze(new T.BoxGeometry(o.b, 0.32, 0.08), brett, 0, 0.95);
      setze(new T.BoxGeometry(o.b, 0.22, 0.08), brett, 0, 0.5);
      setze(new T.BoxGeometry(1.5, 0.56, 0.1), tafel, 0, 1.42);
      for (const s of [-1, 1]) { setze(bein, fuss, s * o.b * 0.42, 0.52); setze(kegel, huetchen, s * (o.b / 2 + 0.5), 0.35); }
    }
    this.osm.zahl = { haeuser: haeuser.length, strassen: d.strassen.length, sperren: orte.length };
    console.info('Straßenrennen: ' + JSON.stringify(this.osm.zahl) + ' © OpenStreetMap-Mitwirkende');
    api.toast('Umgebung: © OpenStreetMap-Mitwirkende');
    return this;
  };

  return () => Object.assign(W, alt);
}
