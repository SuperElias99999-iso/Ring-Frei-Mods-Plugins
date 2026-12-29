// Ränge: Wer fährt, sammelt Punkte. Der Rang bestimmt die Farbe des Namens.
const RAENGE = [ // ab Punkten, Name, Farbe, dunkle Farbe für die gelbe Zeile
  [0, 'Fahrschüler', '#b9c0c7', '#3d434a'],
  [50, 'Sonntagsfahrer', '#4ddc6b', '#00661f'],
  [200, 'Rennfahrer', '#4fb4ff', '#004f8f'],
  [600, 'Profi', '#c07bff', '#5a159c'],
  [1500, 'Meister', '#ff8c2e', '#9a3d00'],
  [3000, 'Legende', 'regenbogen'],
];
const BUNT = ['#ff4d4d', '#ffa033', '#ffe733', '#4dff6a', '#33e0ff', '#6a8cff', '#d86bff'];
const rang = xp => RAENGE.findLastIndex(r => xp >= r[0]);

export default api => {
  const app = api.app;
  const stand = api.load('punkte', {}); // Profil-ID → Punkte
  const andere = new Map();             // Fahrername → Rangstufe
  const xp = () => stand[app.profile?.id] || 0;
  let meter = 0, gefahren = false, gezaehlt = false;

  const stufe = name => app.profile && name === app.profile.name ? rang(xp()) : andere.get(name);
  const senden = () => { if (app.room && app.profile) api.send({ n: app.profile.name, r: rang(xp()) }); };

  const punkte = n => {
    if (!app.profile || n <= 0) return;
    const alt = rang(xp());
    stand[app.profile.id] = xp() + n;
    api.save('punkte', stand);
    const neu = rang(xp());
    if (neu > alt) { api.toast(`Neuer Rang: ${RAENGE[neu][1]}!`); senden(); faerben(); }
  };

  // ---------- Namen färben ----------
  api.css(RAENGE.map((r, i) => r[2] === 'regenbogen'
    ? `.rg${i}{background:linear-gradient(90deg,${BUNT},${BUNT[0]}) 0 0/200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:none;animation:rg-lauf 2.5s linear infinite}#tower li.me .rg${i}{background-image:linear-gradient(90deg,#c00018,#b34700,#6b6000,#00701a,#006a80,#1736c4,#8a0f9e,#c00018)}`
    : `.rg${i}{color:${r[2]}}#tower li.me .rg${i}{color:${r[3]}}`).join('') + '@keyframes rg-lauf{to{background-position:-200% 0}}.rg-tab{width:100%;border-collapse:collapse}.rg-tab td{padding:4px 6px;border-bottom:1px solid #8884}');

  const faerben = () => {
    document.querySelectorAll('[data-rang]').forEach(s => { const i = stufe(s.dataset.rang); if (i >= 0 && s.className !== 'rg' + i) s.className = 'rg' + i; });
    const namen = new Set([app.profile?.name, ...andere.keys()].filter(Boolean));
    if (!namen.size) return;
    const lauf = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), treffer = [];
    for (let t = lauf.nextNode(); t; t = lauf.nextNode()) {
      if (namen.has(t.nodeValue.replace(' ⇄', '').trim()) && !t.parentElement.closest('[data-rang],option,textarea,script,style')) treffer.push(t);
    }
    for (const t of treffer) {
      const name = t.nodeValue.replace(' ⇄', '').trim(), span = document.createElement('span');
      span.dataset.rang = name; span.className = 'rg' + stufe(name);
      t.before(span); span.append(t);
    }
  };
  const waechter = new MutationObserver(faerben);
  waechter.observe(document.body, { childList: true, subtree: true, characterData: true });
  api.cleanup(() => { waechter.disconnect(); document.querySelectorAll('[data-rang]').forEach(s => s.replaceWith(...s.childNodes)); });

  // Namensschild über dem Auto (ein Titel aus Custom Cups bleibt regenbogenfarben davor)
  const schild = (e, name, i) => {
    const tex = e.tag.material.map, c = tex.image, x = c.getContext('2d');
    const titel = e.name.endsWith(name) ? e.name.slice(0, -name.length) : '';
    x.clearRect(0, 0, c.width, c.height);
    x.font = '700 30px "Barlow Condensed",sans-serif';
    const a = x.measureText(titel).width, b = x.measureText(name).width, k = Math.min(1, 236 / (a + b));
    const verlauf = (von, breit) => { const g = x.createLinearGradient(von, 0, von + breit, 0); BUNT.forEach((f, n) => g.addColorStop(n / (BUNT.length - 1), f)); return g; };
    x.save(); x.translate(128 - (a + b) * k / 2, 24); x.scale(k, 1); x.textAlign = 'left'; x.textBaseline = 'middle';
    x.lineWidth = 5; x.lineJoin = 'round'; x.strokeStyle = 'rgba(0,0,0,.75)'; x.strokeText(titel, 0, 0); x.strokeText(name, a, 0);
    if (titel) { x.fillStyle = verlauf(0, a); x.fillText(titel, 0, 0); }
    x.fillStyle = RAENGE[i][2] === 'regenbogen' ? verlauf(a, b) : RAENGE[i][2]; x.fillText(name, a, 0);
    x.restore();
    tex.needsUpdate = true;
  };
  api.on('frame', g => {
    for (const e of g.cars.values()) {
      if (!e.pid) continue; // KI-Fahrer haben keinen Rang
      const name = e.ohneTitel ?? e.name, i = stufe(name);
      if (!(i >= 0)) continue;
      const merk = e.name + '|' + i;
      if (e.rangSchild !== merk) { e.rangSchild = merk; schild(e, name, i); }
    }
  });

  // ---------- Punkte sammeln: 1 Punkt je 100 m, ohne Autopilot ----------
  api.on('input', (ctl, g) => {
    if (g.replay || !g.me || ctl.auto) return;
    meter += Math.max(0, g.cur.vx) * ctl.dt; // rückwärts zählt nicht
    gefahren = true;
    if (meter >= 100) { punkte(Math.floor(meter / 100)); meter %= 100; }
  });
  // Bonus für die Platzierung im Rennen
  const uhr = setInterval(() => {
    const r = app.room;
    if (r?.phase === 'race') { gezaehlt = false; return; }
    if (r?.phase !== 'results' || gezaehlt || !gefahren || !r.results) return;
    gezaehlt = true; gefahren = false;
    const zeile = r.results.rows.find(z => z.name === app.profile?.name);
    if (zeile && r.results.rows.length > 1) {
      const bonus = [50, 30, 20][zeile.pos - 1] || 10;
      api.toast(`+${bonus} Rangpunkte für Platz ${zeile.pos}`);
      punkte(bonus);
    }
  }, 700);
  api.cleanup(() => clearInterval(uhr));

  // ---------- Verteilen ----------
  let gesendet = '';
  const teilen = setInterval(() => {
    const stempel = app.room ? app.room.id + app.room.players?.length + rang(xp()) : '';
    if (stempel && stempel !== gesendet) senden();
    gesendet = stempel;
  }, 1500);
  api.cleanup(() => clearInterval(teilen));
  api.on('message', m => {
    if (typeof m.n !== 'string' || !RAENGE[m.r] || m.n === app.profile?.name) return;
    const neu = !andere.has(m.n);
    andere.set(m.n, m.r); faerben();
    if (neu) senden(); // damit auch der Neue meinen Rang kennt
  });
  api.on('start', senden);

  api.action('home', 'Mein Rang', 'Ränge erfahren', () => {
    const p = xp(), i = rang(p), weiter = RAENGE[i + 1];
    api.modal(`<h2>Mein Rang</h2><p><span class="rg${i}">${RAENGE[i][1]}</span> · ${p} Punkte${weiter ? ` · noch ${weiter[0] - p} bis ${weiter[1]}` : ' · höchster Rang'}</p>
      <table class="rg-tab">${RAENGE.map((r, n) => `<tr><td><span class="rg${n}">${r[1]}</span></td><td>ab ${r[0]} Punkten</td><td>${n === i ? '◀ du' : ''}</td></tr>`).join('')}</table>
      <p>100 m fahren = 1 Punkt. Rennen: Platz 1 = 50, Platz 2 = 30, Platz 3 = 20, sonst 10 Punkte extra.</p><button class="btn go" data-zu>Schließen</button>`);
    document.querySelector('#modal [data-zu]').onclick = api.closeModal;
  });
  faerben();
};
