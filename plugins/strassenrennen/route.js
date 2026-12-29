// Macht aus einer Straßenroute (Länge/Breite) die Stützpunkte einer Rundstrecke für Ring Frei!
export function projektion(route) {
  const lon0 = route.reduce((s, p) => s + p[0], 0) / route.length, lat0 = route.reduce((s, p) => s + p[1], 0) / route.length, kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 110540;
  return { anker: [lat0, lon0], hin: ([lon, lat]) => [(lon - lon0) * kx, -(lat - lat0) * ky], zurueck: ([x, z]) => [lat0 - z / ky, lon0 + x / kx] };
}
const abstand = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function gleichmaessig(P, step) {
  const n = P.length, cum = [0];
  for (let i = 1; i <= n; i++) cum.push(cum[i - 1] + abstand(P[i % n], P[i - 1]));
  const L = cum[n], N = Math.max(8, Math.round(L / step)), out = [];
  for (let i = 0, j = 0; i < N; i++) {
    const t = i * L / N; while (cum[j + 1] < t) j++;
    const u = (t - cum[j]) / (cum[j + 1] - cum[j] || 1), a = P[j], b = P[(j + 1) % n];
    out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
  }
  return { pts: out, L };
}
// Stichwege (hin und gleich wieder zurück, etwa an einem Wegpunkt) abschneiden
function ohneStiche(P) {
  for (let i = 0; i < P.length; i++) for (let k = Math.min(40, P.length >> 2); k >= 4; k--) {
    const d = abstand(P[i], P[(i + k) % P.length]);
    if (d < 9 && k * 8 > d * 3 + 24) { const weg = new Set(); for (let j = 1; j < k; j++) weg.add((i + j) % P.length); P = P.filter((_, x) => !weg.has(x)); break; }
  }
  return P;
}
// höchstens 80 Stützpunkte, dort dichter, wo die Straße abbiegt
function stuetzpunkte(P) {
  const n = P.length, gew = new Set();
  for (let i = 0; i < 16; i++) gew.add(Math.floor(i * n / 16));
  while (gew.size < 80) {
    const s = [...gew].sort((a, b) => a - b); let best = -1, max = 1.5;
    s.forEach((a, k) => {
      const b = s[(k + 1) % s.length], len = (b - a + n) % n, A = P[a], B = P[b], dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz) || 1;
      for (let j = 2; j < len - 1; j++) { const p = P[(a + j) % n], d = Math.max(Math.abs((p[0] - A[0]) * dz - (p[1] - A[1]) * dx) / l, len > 22 && j === len >> 1 ? 1.6 : 0); if (d > max) { max = d; best = (a + j) % n; } }
    });
    if (best < 0) break;
    gew.add(best);
  }
  return [...gew].sort((a, b) => a - b).map(i => [P[i][0], P[i][1], 0]);
}

// layout: die Streckenprüfung des Spiels (shared/build.js)
export function baueStrecke(route, half, layout) {
  const pr = projektion(route);
  let P = route.map(pr.hin);
  if (abstand(P[0], P.at(-1)) < 3) P.pop();
  P = gleichmaessig(P, 8).pts;
  P = ohneStiche(P);
  let r = gleichmaessig(P, 8); P = r.pts;
  if (r.L < 800) return { ok: false, grund: `Die Runde ist nur ${Math.round(r.L)} m lang, mindestens 800 m.` };
  if (r.L > 12000) return { ok: false, grund: `Die Runde ist ${(r.L / 1000).toFixed(1)} km lang, höchstens 12 km.` };
  const glaetten = (idx, mal) => { for (let m = 0; m < mal; m++) { const Q = P.slice(), n = P.length; for (const i of idx) { const a = Q[(i - 1 + n) % n], b = Q[(i + 1) % n]; P[i] = [(a[0] + Q[i][0] * 2 + b[0]) / 4, (a[1] + Q[i][1] * 2 + b[1]) / 4]; } } };
  glaetten([...P.keys()], 2);
  // Start und Ziel auf das geradeste Stück legen
  const n = P.length, knick = P.map((p, i) => { const a = P[(i - 1 + n) % n], b = P[(i + 1) % n]; return Math.abs(Math.atan2((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]), (p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1]))); });
  let start = 0, min = 1e9;
  for (let i = 0; i < n; i++) { let s = 0; for (let j = -12; j <= 12; j++) s += knick[(i + j + n) % n]; if (s < min) { min = s; start = i; } }
  P = [...P.slice(start), ...P.slice(0, start)];
  let lay, pts;
  for (let lauf = 0; lauf < 120; lauf++) {
    pts = stuetzpunkte(P);
    lay = layout({ pts, half });
    if (lay.ok) return { ok: true, pts, length: lay.length, anker: pr.anker };
    const eng = lay.problems.filter(p => p.msg === 'Kurve zu eng');
    if (!eng.length) break;
    const idx = new Set();
    for (const e of eng) { const q = lay.pts[e.i]; P.forEach((p, i) => { if (abstand(p, q) < 30) idx.add(i); }); }
    glaetten([...idx], 4);
    P = gleichmaessig(P, 8).pts;
  }
  const p = lay.problems[0], wo = p.i >= 0 && lay.pts[p.i] ? pr.zurueck(lay.pts[p.i]) : null;
  const tipp = p.msg.startsWith('Streckenteile') ? 'Die Route kreuzt sich oder nutzt eine Straße doppelt. Setze die Punkte als Ring.' : p.msg === 'Kurve zu eng' ? 'Hier ist eine zu enge Ecke. Wähle dort eine andere Straße.' : p.msg;
  return { ok: false, grund: tipp, wo };
}
