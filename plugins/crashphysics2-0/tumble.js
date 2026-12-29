// Starrkörper für Überschläge: Höhe und Drehung des Autos, Bodenkontakt an den acht Ecken.
const H0 = 0.55, I = 1.1; // Schwerpunkthöhe, Trägheit je Masse

export class Tumble {
  constructor(THREE, v, vy, wx, wy, wz) {
    this.T = THREE;
    this.q = new THREE.Quaternion(); this.w = new THREE.Vector3(wx, wy, wz);
    this.y = 0; this.vy = vy; this.t = 0; this.ruhe = 0; this.liegt = false;
    this.ecken = [];
    for (const x of [-v.len / 2, v.len / 2]) for (const [y, f] of [[-H0 + 0.08, 1], [0.65, 0.65]]) for (const z of [-v.wid / 2, v.wid / 2])
      this.ecken.push(new THREE.Vector3(x * f, y, z * (f < 1 ? 0.8 : 1)));
    this.r = new THREE.Vector3(); this.a = new THREE.Vector3(); this.n = new THREE.Vector3(0, 1, 0);
    this.ziel = null;
  }
  get aufrecht() { return this.a.set(0, 1, 0).applyQuaternion(this.q).y > 0.7; }

  // liefert die Aufschlaggeschwindigkeit (für Krach und neue Beulen), sonst 0
  step(dt) {
    if (this.liegt) return 0;
    const T = this.T; let schlag = 0;
    dt = Math.min(dt, 0.25);
    const teile = Math.max(1, Math.ceil(dt * 120)); dt /= teile; // auch bei wenigen Bildern in Echtzeit
    for (let s = 0; s < teile && !this.liegt; s++) {
      this.t += dt;
      this.vy -= 9.81 * dt; this.y += this.vy * dt;
      const w = this.w.length();
      if (w > 1e-4) this.q.premultiply(new T.Quaternion().setFromAxisAngle(this.a.copy(this.w).divideScalar(w), w * dt)).normalize();
      let tief = 0, kontakt = false;
      for (const e of this.ecken) {
        const r = this.r.copy(e).applyQuaternion(this.q), h = this.y + H0 + r.y;
        if (h >= 0) continue;
        kontakt = true; tief = Math.min(tief, h);
        const vn = this.vy + this.a.crossVectors(this.w, r).y;
        if (vn >= 0) continue;
        const arm = this.a.crossVectors(r, this.n), j = -(1 + (vn < -3 ? 0.22 : 0)) * vn / (1 + arm.lengthSq() / I);
        this.vy += j; this.w.addScaledVector(arm, j / I);
        schlag = Math.max(schlag, -vn);
      }
      this.y -= tief;
      if (kontakt) this.w.multiplyScalar(Math.exp(-dt * 1.6));
      this.ruhe = kontakt && Math.abs(this.vy) < 1 && this.w.length() < 1.2 ? this.ruhe + dt : 0;
      if (this.ruhe > 0.35 || this.t > 7) this.setze();
    }
    return schlag > 2.5 ? schlag : 0;
  }

  // auf die nächstliegende Seite legen (Räder, Dach oder Flanke)
  setze() {
    const T = this.T, achsen = [[0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(a => new T.Vector3(...a));
    const oben = this.n.clone().applyQuaternion(this.q.clone().invert());
    const a = achsen.reduce((b, c) => c.dot(oben) > b.dot(oben) ? c : b);
    this.q.premultiply(new T.Quaternion().setFromUnitVectors(a.clone().applyQuaternion(this.q), this.n));
    const tief = Math.min(...this.ecken.map(e => this.r.copy(e).applyQuaternion(this.q).y));
    this.y = -H0 - tief; this.vy = 0; this.w.set(0, 0, 0); this.liegt = true;
    if (this.aufrecht) this.y = 0;
  }

  // auf das Modell anwenden, nachdem das Spiel es gesetzt hat: Drehung um den Schwerpunkt
  anwenden(group) {
    const d = this.a.set(0, H0, 0).applyQuaternion(this.q).negate();
    d.y += H0 + this.y;
    group.position.add(d.applyQuaternion(group.quaternion));
    group.quaternion.multiply(this.q);
  }
}
