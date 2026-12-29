// Knautschgerüst nach dem Knoten-Balken-Prinzip: Federn, die sich bleibend verbiegen, tragen die Karosserie.
const NX = 9, NY = 4, NZ = 5, N = NX * NY * NZ;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const zufall = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
const id = (i, j, k) => (i * NY + j) * NZ + k;

// Dreiecke teilen, bis keine Kante länger als max ist (ohne Risse, da Mittelpunkte geteilt werden)
function verfeinern(THREE, geo, max) {
  const namen = Object.keys(geo.attributes).filter(n => n !== 'normal');
  const A = Object.fromEntries(namen.map(n => [n, { size: geo.attributes[n].itemSize, a: Array.from(geo.attributes[n].array) }]));
  let tri = geo.index ? Array.from(geo.index.array) : Array.from({ length: geo.attributes.position.count }, (_, i) => i);
  const P = A.position.a;
  for (let pass = 0; pass < 3; pass++) {
    const mitte = new Map(), neu = [];
    const m = (a, b) => {
      if (Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]) <= max) return -1;
      const key = a < b ? a * 1e7 + b : b * 1e7 + a;
      let i = mitte.get(key);
      if (i === undefined) {
        i = P.length / 3;
        for (const n of namen) { const { size, a: arr } = A[n]; for (let c = 0; c < size; c++) arr.push((arr[a * size + c] + arr[b * size + c]) / 2); }
        mitte.set(key, i);
      }
      return i;
    };
    for (let t = 0; t < tri.length; t += 3) {
      let v = [tri[t], tri[t + 1], tri[t + 2]], e = [m(v[0], v[1]), m(v[1], v[2]), m(v[2], v[0])];
      const n = e.filter(x => x >= 0).length;
      if (!n) { neu.push(...v); continue; }
      // so drehen, dass die geteilten Kanten vorne stehen
      for (let r = 0; r < 3 && !(n === 3 || (e[0] >= 0 && (n === 1 || e[1] >= 0))); r++) { v = [v[1], v[2], v[0]]; e = [e[1], e[2], e[0]]; }
      const [a, b, c] = v, [ab, bc, ca] = e;
      if (n === 1) neu.push(a, ab, c, ab, b, c);
      else if (n === 2) neu.push(ab, b, bc, a, ab, bc, a, bc, c);
      else neu.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    tri = neu;
  }
  const g = new THREE.BufferGeometry();
  for (const n of namen) g.setAttribute(n, new THREE.Float32BufferAttribute(A[n].a, A[n].size));
  g.setIndex(tri);
  g.computeVertexNormals();
  return g;
}

export class Softbody {
  constructor(THREE, model) {
    this.T = THREE; this.model = model; this.aktiv = 0; this.weich = []; this.glas = []; this.ab = new Set(); this.lack = null;
    const v = model.v;
    this.min = [-v.len / 2 - 0.25, 0, -v.wid / 2 - 0.15];
    this.dim = [v.len + 0.5, 1.6, v.wid + 0.3];
    // Knoten und Balken
    this.p = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.fest = new Uint8Array(N);
    for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) for (let k = 0; k < NZ; k++) {
      const n = id(i, j, k);
      [i / (NX - 1), j / (NY - 1), k / (NZ - 1)].forEach((f, c) => this.p[n * 3 + c] = this.min[c] + f * this.dim[c]);
      if (i >= 3 && i <= 5 && j <= 1 && k === 2) this.fest[n] = 1; // Fahrgastzelle
    }
    this.p0 = this.p.slice();
    this.b = [];
    for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) for (let k = 0; k < NZ; k++)
      for (let di = 0; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (let dk = -1; dk <= 1; dk++) {
        if (di === 0 && (dj < 0 || (dj === 0 && dk <= 0))) continue;
        const I = i + di, J = j + dj, K = k + dk;
        if (I >= NX || J < 0 || J >= NY || K < 0 || K >= NZ) continue;
        const a = id(i, j, k), b = id(I, J, K), l = this.abstand(a, b);
        this.b.push({ a, b, l, l0: l });
      }
    // Karosserie verfeinern und an das Gerüst hängen
    for (const m of model.group.children.filter(o => o.isMesh && o.geometry?.attributes.position && !o.rotation.x && !o.rotation.y && !o.rotation.z && o.scale.x === 1)) {
      const alt = m.geometry, geo = verfeinern(THREE, alt, 0.3);
      m.geometry = geo;
      this.weich.push({ m, alt, geo, orig: geo.attributes.position.array.slice(), index: Array.from(geo.index.array) });
    }
    // Innenleben, damit man nach dem Abreißen nicht durch ein hohles Auto schaut
    this.kern = new THREE.Mesh(new THREE.BoxGeometry(v.len * 0.6, 0.24, v.wid * 0.46), new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.8, metalness: 0.4 }));
    this.kern.position.set(0, 0.34, 0);
    model.group.add(this.kern);
    if (model.paint) { model.paint.side = THREE.DoubleSide; model.paint.needsUpdate = true; }
    const tex = model.paint?.map, bild = tex?.image;
    if (bild?.getContext) {
      const kopie = document.createElement('canvas'); kopie.width = bild.width; kopie.height = bild.height;
      kopie.getContext('2d').drawImage(bild, 0, 0);
      this.lack = { tex, bild, kopie };
    }
  }

  abstand(a, b) { const p = this.p; return Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]); }

  // Stoß bei (hx, hz) in Autokoordinaten, wucht in m/s; dach = Aufschlag von oben
  stoss(hx, hz, wucht, dach = false) {
    const tiefe = clamp(wucht * 0.028, 0.06, 0.75), R = dach ? 1.9 : 1.1 + wucht * 0.02, l = Math.hypot(hx, hz) || 1;
    const dir = dach ? [0, -1, 0] : [-hx / l, 0, -hz / l];
    for (let n = 0; n < N; n++) {
      if (this.fest[n]) continue;
      const x = this.p[n * 3], y = this.p[n * 3 + 1], z = this.p[n * 3 + 2];
      const d = Math.hypot(x - hx, z - hz);
      if (d > R || (dach && y < 0.8)) continue;
      const f = (1 - d / R) * (0.5 + zufall(x + wucht, y, z)) * (y < 0.3 ? 0.5 : 1);
      for (let c = 0; c < 3; c++) { this.p[n * 3 + c] = clamp(this.p[n * 3 + c] + dir[c] * tiefe * f, this.p0[n * 3 + c] - (c === 1 ? 0.3 : 0.55), this.p0[n * 3 + c] + (c === 1 ? 0.3 : 0.55)); this.v[n * 3 + c] += dir[c] * wucht * 0.12 * f; }
      this.v[n * 3 + 1] += (zufall(z, x, wucht) - 0.45) * wucht * 0.06 * f;
    }
    this.aktiv = 1.2;
    this.kratzer(hx, hz, tiefe);
    return tiefe;
  }

  update(dt) {
    if (this.aktiv <= 0) return;
    this.aktiv -= dt;
    const { p, v, p0 } = this, h = Math.min(dt, 1 / 30) / 4;
    for (let s = 0; s < 4; s++) {
      for (const b of this.b) {
        const a = b.a * 3, c = b.b * 3, dx = p[c] - p[a], dy = p[c + 1] - p[a + 1], dz = p[c + 2] - p[a + 2];
        const l = Math.hypot(dx, dy, dz) || 1e-4, dehnung = (l - b.l) / b.l0;
        // Fließen: über der Grenze bleibt die Verformung
        if (Math.abs(dehnung) > 0.035) b.l = clamp(b.l + (l - b.l - Math.sign(dehnung) * 0.035 * b.l0) * 0.35, b.l0 * 0.4, b.l0 * 1.35);
        const rel = ((v[c] - v[a]) * dx + (v[c + 1] - v[a + 1]) * dy + (v[c + 2] - v[a + 2]) * dz) / l;
        const f = (700 * (l - b.l) + 9 * rel) * h / l;
        v[a] += dx * f; v[a + 1] += dy * f; v[a + 2] += dz * f;
        v[c] -= dx * f; v[c + 1] -= dy * f; v[c + 2] -= dz * f;
      }
      const daempf = Math.exp(-h * 7);
      for (let n = 0; n < N; n++) for (let c = 0; c < 3; c++) {
        const q = n * 3 + c;
        if (this.fest[n]) { v[q] = 0; continue; }
        v[q] = clamp(v[q] * daempf, -20, 20);
        p[q] = clamp(p[q] + v[q] * h, p0[q] - (c === 1 ? 0.3 : 0.55), p0[q] + (c === 1 ? 0.3 : 0.55));
        if (c === 1 && p[q] < 0) p[q] = 0;
      }
    }
    this.haut();
  }

  // Jeden Eckpunkt mit den 8 umliegenden Knoten verschieben, dazu Knitterfalten
  haut() {
    const { p, p0, min, dim } = this, teile = [NX - 1, NY - 1, NZ - 1], step = [NY * NZ, NZ, 1], d = [0, 0, 0];
    for (const w of this.weich) {
      const pos = w.geo.attributes.position, o = w.orig, off = w.m.position, off3 = [off.x, off.y, off.z];
      for (let i = 0; i < pos.count; i++) {
        let basis = 0; const t = [0, 0, 0];
        for (let c = 0; c < 3; c++) {
          const u = clamp((o[i * 3 + c] + off3[c] - min[c]) / dim[c], 0, 0.9999) * teile[c], z = Math.floor(u);
          basis += z * step[c]; t[c] = u - z;
        }
        d[0] = d[1] = d[2] = 0;
        for (let e = 0; e < 8; e++) {
          const n = basis + (e & 1 ? step[0] : 0) + (e & 2 ? step[1] : 0) + (e & 4 ? step[2] : 0);
          const g = (e & 1 ? t[0] : 1 - t[0]) * (e & 2 ? t[1] : 1 - t[1]) * (e & 4 ? t[2] : 1 - t[2]);
          for (let c = 0; c < 3; c++) d[c] += g * (p[n * 3 + c] - p0[n * 3 + c]);
        }
        const x = o[i * 3], y = o[i * 3 + 1], z = o[i * 3 + 2], knick = Math.min(0.09, Math.hypot(d[0], d[1], d[2]) * 0.22); // Falten: benachbarte Punkte fast gleich
        pos.setXYZ(i, x + d[0] + Math.sin(y * 11 + z * 7) * knick, Math.max(0.05 - off.y, y + d[1] + Math.sin(z * 9 + x * 8) * knick), z + d[2] + Math.sin(x * 10 + y * 6) * knick);
      }
      pos.needsUpdate = true;
      w.geo.computeVertexNormals();
      w.geo.computeBoundingSphere();
    }
  }

  // Ein Bauteil herauslösen: alle Dreiecke, deren Mitte den Test besteht. Liefert lose Meshes.
  abtrennen(name, test) {
    if (this.ab.has(name)) return [];
    this.ab.add(name);
    const T = this.T, lose = [];
    for (const w of this.weich) {
      const o = w.orig, off = w.m.position, bleibt = [], weg = [], ix = w.geo.index.array;
      for (let t = 0; t < ix.length; t += 3) {
        const tri = [ix[t], ix[t + 1], ix[t + 2]], mitte = c => (o[tri[0] * 3 + c] + o[tri[1] * 3 + c] + o[tri[2] * 3 + c]) / 3;
        (test(mitte(0) + off.x, mitte(1) + off.y, mitte(2) + off.z) ? weg : bleibt).push(...tri);
      }
      if (!weg.length) continue;
      const g = new T.BufferGeometry();
      for (const [n, a] of Object.entries(w.geo.attributes)) g.setAttribute(n, new T.Float32BufferAttribute(weg.flatMap(i => Array.from(a.array.slice(i * a.itemSize, (i + 1) * a.itemSize))), a.itemSize));
      g.computeBoundingBox();
      const c = g.boundingBox.getCenter(new T.Vector3());
      g.translate(-c.x, -c.y, -c.z);
      const mat = w.m.material.clone(); mat.side = T.DoubleSide;
      const m = new T.Mesh(g, mat);
      m.position.copy(c).add(off);
      m.castShadow = true;
      lose.push(m);
      w.geo.setIndex(bleibt);
    }
    return lose;
  }

  scheibenBruch() {
    if (this.glas.length) return false;
    for (const m of this.model.cabin) {
      if (m.material === this.model.paint) continue;
      const neu = m.material.clone();
      neu.color.set('#aebdc6'); neu.roughness = 0.9; neu.metalness = 0; neu.transparent = true; neu.opacity = 0.22; neu.depthWrite = false;
      this.glas.push({ m, alt: m.material, neu });
      m.material = neu;
    }
    return true;
  }

  kratzer(hx, hz, tiefe) {
    if (!this.lack) return;
    const v = this.model.v, { bild, tex } = this.lack, g = bild.getContext('2d'), W = bild.width, H = bild.height;
    const u = clamp(hx / v.len + 0.5, 0, 1), seiten = Math.abs(hz) > v.wid * 0.3 ? [hz > 0 ? 0.04 : 0.46] : [0.15, 0.25, 0.35];
    g.save();
    for (const t of seiten) {
      const X = u * W, Y = H - t * H;
      for (let i = 0; i < 40; i++) {
        g.strokeStyle = ['#15161a', '#6d7278', '#c9ced3', '#3a2a1c'][i % 4];
        g.lineWidth = (0.3 + Math.random() * 2) * W / 512;
        g.beginPath();
        let x = X + (Math.random() - 0.5) * W * 0.22, y = Y + (Math.random() - 0.5) * H * 0.14;
        g.moveTo(x, y);
        for (let j = 0; j < 3; j++) g.lineTo(x += (Math.random() - 0.5) * W * 0.06, y += (Math.random() - 0.5) * H * 0.04);
        g.stroke();
      }
      g.globalAlpha = clamp(tiefe * 1.5, 0, 0.7);
      g.fillStyle = '#1a1714';
      for (let i = 0; i < 8; i++) { g.beginPath(); g.ellipse(X + (Math.random() - 0.5) * W * 0.14, Y + (Math.random() - 0.5) * H * 0.08, Math.random() * W * 0.025, Math.random() * H * 0.025, Math.random() * 3, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    }
    g.restore();
    tex.needsUpdate = true;
  }

  heile() {
    for (const w of this.weich) { if (w.m.geometry === w.geo) w.m.geometry = w.alt; w.geo.dispose(); }
    for (const { m, alt, neu } of this.glas) { m.material = alt; neu.dispose(); }
    if (this.lack) { const g = this.lack.bild.getContext('2d'); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.lack.kopie, 0, 0); g.restore(); this.lack.tex.needsUpdate = true; }
    for (const w of this.model.wheels) { w.h.visible = true; w.h.rotation.x = 0; }
    this.kern.removeFromParent(); this.kern.geometry.dispose(); this.kern.material.dispose();
    if (this.model.paint) { this.model.paint.side = this.T.FrontSide; this.model.paint.needsUpdate = true; }
  }
}
