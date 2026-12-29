// Ringfrei Mod: Autopilot, Turbo bis 10×, Noclip und Fliegen. Menü mit der Taste #
export default async function (api) {
  const ai = await import(location.origin + '/shared/ai.js');
  const phys = await import(location.origin + '/shared/physics.js');
  const cfg = Object.assign({ auto: false, tempo: 100, turbo: false, faktor: 1.5, fly: false, flyKmh: 250, noclip: false, walls: false }, api.load('cfg', {}));
  cfg.fly = false; // nie direkt in der Luft starten
  const keys = new Set();
  let brain = ai.newBrain(), alt = 0, clip = null;

  // ---------- Menü ----------
  const menu = document.createElement('div');
  menu.id = 'rfmod';
  menu.hidden = true;
  const sw = (id, text) => `<label><span>${text}</span><input type="checkbox" data-k="${id}"></label>`;
  const sl = (id, text, min, max, step, unit) => `<label class="sl"><span>${text}: <b data-v="${id}"></b>${unit}</span><input type="range" data-k="${id}" min="${min}" max="${max}" step="${step}"></label>`;
  menu.innerHTML = `<h2>Ringfrei Mod</h2>
    ${sw('auto', 'Autopilot')}${sl('tempo', 'Autopilot-Tempo', 60, 100, 5, ' %')}
    ${sw('turbo', 'Schneller fahren')}${sl('faktor', 'Turbo', 1.1, 10, 0.1, '×')}
    ${sw('noclip', 'Noclip: durch Autos')}${sw('walls', 'Noclip: durch Banden')}
    ${sw('fly', 'Fliegen')}${sl('flyKmh', 'Flugtempo', 50, 360, 10, ' km/h')}
    <small>Flug: W/S vor und zurück, A/D drehen, Leertaste hoch, Umschalt runter<br># schließt das Menü</small>`;
  const show = () => {
    for (const el of menu.querySelectorAll('[data-k]')) el.type === 'checkbox' ? el.checked = cfg[el.dataset.k] : el.value = cfg[el.dataset.k];
    for (const el of menu.querySelectorAll('[data-v]')) el.textContent = cfg[el.dataset.v];
  };
  menu.addEventListener('input', e => {
    const k = e.target.dataset.k;
    cfg[k] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value;
    if (k === 'auto') brain = ai.newBrain();
    api.save('cfg', cfg);
    show();
  });
  menu.addEventListener('change', e => e.target.blur()); // sonst schluckt der Regler die Fahrtasten
  document.body.append(menu);
  api.css(`#rfmod{position:fixed;z-index:9999;top:50%;left:50%;transform:translate(-50%,-50%);width:300px;max-height:90vh;overflow:auto;padding:16px 20px;background:rgba(14,16,20,.94);color:#fff;border:2px solid #ffd400;border-radius:12px;font:15px system-ui,sans-serif}
    #rfmod[hidden]{display:none}#rfmod h2{margin:0 0 8px;color:#ffd400;font-size:20px}
    #rfmod label{display:flex;justify-content:space-between;align-items:center;margin:8px 0}
    #rfmod label.sl{display:block;opacity:.85}#rfmod input[type=range]{width:100%}
    #rfmod input[type=checkbox]{width:20px;height:20px}#rfmod small{opacity:.7}`);
  const info = api.hud('rfmod-info');
  api.css('.rfmod-info{position:absolute;left:50%;top:12%;transform:translateX(-50%);color:#ffd400;font-weight:700;text-shadow:0 1px 4px #000;white-space:nowrap}');

  const down = e => {
    if (e.key === '#') {
      if (/^(text|password|search|number)$/.test(e.target.type) || e.target.tagName === 'TEXTAREA') return;
      e.preventDefault();
      if (!e.repeat) { menu.hidden = !menu.hidden; show(); }
      return;
    }
    keys.add(e.code);
  };
  const up = e => keys.delete(e.code);
  const blur = () => keys.clear();
  addEventListener('keydown', down);
  addEventListener('keyup', up);
  addEventListener('blur', blur);

  // ---------- Noclip und Fliegen: Kollisionen und Banden abschalten ----------
  function restore() {
    if (!clip) return;
    const { g, tr, bl, br, col } = clip;
    tr.bl.set(bl); tr.br.set(br); g.m.collisions = col;
    clip = null;
  }
  function toTrack(g) { // auf die nächste Stelle der Strecke setzen
    if (!g.me) return;
    const c = g.cur, i = g.tr.nearest(c.x, c.z, 600);
    if (i >= 0) c.i = i;
    phys.sync(c, g.tr);
    phys.placeAt(c, g.tr, c.s, 0);
    g.prev = { ...c };
  }
  let flew = false, noWalls = false;
  function update(g) {
    const walls = cfg.walls || cfg.fly, cars = cfg.noclip || cfg.fly;
    if (!clip && (walls || cars)) clip = { g, tr: g.tr, bl: g.tr.bl.slice(), br: g.tr.br.slice(), col: g.m.collisions };
    if (!clip) return;
    if (walls) { g.tr.bl.fill(1e5); g.tr.br.fill(1e5); } else { g.tr.bl.set(clip.bl); g.tr.br.set(clip.br); }
    g.m.collisions = cars ? false : clip.col;
    // nach dem Flug, oder wenn die Banden angehen und du dahinter stehst: zurück auf die Strecke
    const c = g.cur, outside = c && (c.lat > g.tr.br[c.i] || -c.lat > g.tr.bl[c.i]);
    if ((flew && !cfg.fly) || (noWalls && !walls && outside)) toTrack(g);
    flew = cfg.fly; noWalls = walls;
    if (!cfg.fly) alt = 0;
    if (!walls && !cars) restore();
  }

  // ---------- Eingaben ändern ----------
  api.on('input', (ctl, g) => {
    const c = g.cur, inp = ctl.inp, dt = ctl.dt;
    update(g);
    if (cfg.noclip || cfg.walls) ctl.auto = true;
    if (cfg.fly) {
      const raw = g.raw;
      c.h += raw.steer * 1.8 * dt;
      c.vx = (raw.thr - raw.brk) * cfg.flyKmh / 3.6;
      c.vy = c.r = c.steer = 0;
      inp.steer = inp.thr = inp.brk = 0; inp.hand = false;
      ctl.auto = true;
      return;
    }
    if (cfg.auto) {
      const others = [...g.cars.values()].filter(e => e !== g.me).map(e => e.st);
      const stuck = ai.drive(c, brain, g.tr, others, cfg.tempo / 100, g.m.wet, dt, inp);
      if (stuck) { g.reset(); brain = ai.newBrain(); }
      ctl.auto = true;
    }
    if (cfg.turbo) {
      ctl.auto = true; // Runde zählt nicht als Bestzeit
      // ab etwa 450 km/h nimmt der Server die Positionen nur noch in Sprüngen an
      const max = c.spec.vmax * cfg.faktor;
      if (inp.thr > 0.9 && inp.brk < 0.1 && c.vx >= 0 && c.vx < max)
        c.vx += (14 * (cfg.faktor - 1) + c.spec.drag * c.vx * c.vx / c.spec.mass) * dt;
    }
  });

  // ---------- Höhe und Anzeige ----------
  api.on('frame', (g, dt) => {
    if (cfg.fly && clip && g.me) {
      alt = Math.max(0, Math.min(300, alt + ((keys.has('Space') ? 1 : 0) - (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0)) * 25 * dt));
      g.me.model.group.position.y += alt;
      g.cam.position.y += alt;
    }
    const on = [cfg.auto && 'AUTOPILOT', cfg.turbo && `TURBO ${cfg.faktor}×`, (cfg.noclip || cfg.walls) && 'NOCLIP', cfg.fly && `FLUG ${Math.round(alt)} m`].filter(Boolean);
    info.textContent = on.join(' · ');
  });
  api.on('start', () => { brain = ai.newBrain(); flew = noWalls = false; });
  api.on('end', () => { restore(); alt = 0; cfg.fly = false; show(); });

  api.cleanup(() => {
    if (clip) { const g = clip.g; restore(); toTrack(g); }
    removeEventListener('keydown', down);
    removeEventListener('keyup', up);
    removeEventListener('blur', blur);
    menu.remove();
  });
}
