// Pingu Client: Modmenü (Umschalt rechts), Replays, Freelook, Shader, HUD-Editor und leichtere Gegner
export default function (api) {
  if (window.pinguClient) return; // läuft schon in diesem Tab
  window.pinguClient = true;
  api.cleanup(() => api.toast('Lade die Seite neu, um den Pingu Client zu ändern oder abzuschalten.'));
// Pingu Client: Modmenü (Rechte Umschalttaste) und Freelook
(() => {
  'use strict';
  const cfg = { nametag: true, easy: false, botLevel: 40, hud: {}, shader: 'medium', replay: true, freelook: true, key: 'AltLeft', toggle: false, sens: 1 };
  // Cookie statt localStorage: gilt für alle Ports desselben Rechners, also für beide Spiele
  const read = () => { try { const c = document.cookie.match(/(?:^|; )pingu=([^;]*)/); Object.assign(cfg, JSON.parse(c ? decodeURIComponent(c[1]) : localStorage.getItem('rfr-mods'))); } catch { /* Standard */ } };
  read();
  window.rfrMods = { cfg };
  const save = () => { try { const v = JSON.stringify(cfg); localStorage.setItem('rfr-mods', v); document.cookie = `pingu=${encodeURIComponent(v)}; max-age=34560000; path=/; SameSite=Lax`; } catch { /* egal */ } };
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const look = { on: false, yaw: 0, pitch: 0 };
  let menu;

  // ---------- Freelook ----------
  function setLook(on) {
    if (on === look.on) return;
    look.on = on; look.yaw = 0; look.pitch = 0;
    if (on) document.getElementById('gl').requestPointerLock?.()?.catch?.(() => {});
    else if (document.pointerLockElement) document.exitPointerLock();
  }
  // Dreht die Kamera nur für das Zeichnen und stellt sie danach zurück: So bleibt jede Perspektive des Spiels unverändert.
  const ring = () => /Ring Frei/.test(document.title);
  function hook(app) {
    const r = app.renderer, render = r.render.bind(r);
    r.render = (scene, cam) => {
      const g = app.game;
      // eigenes Namensschild: das Spiel blendet es jedes Bild aus, deshalb erst direkt vor dem Zeichnen setzen
      const own = cfg.nametag && ring() && g && scene === g.scene && cam === g.cam && !r.getRenderTarget() && (g.me || g.focus?.());
      if (own?.tag && !['cockpit', 'haube'].includes((g.app || app).prefs.cam)) {
        const p = own.model.group.position, k = Math.tan(cam.fov * Math.PI / 360) / 0.6;
        own.tag.visible = true; own.tag.scale.set(0.16 * k, 0.03 * k, 1); own.tag.position.set(p.x, p.y + 2.1, p.z); own.tag.material.opacity = 1;
      }
      if (!look.on || !g || scene !== g.scene || cam !== g.cam || r.getRenderTarget()) return render(scene, cam);
      const pos = cam.position.clone(), rot = cam.quaternion.clone();
      const f = g.focus?.(), at = f?.fig?.root.position || f?.st; // Skateboarder oder Auto
      const firstPerson = ['cockpit', 'haube', 'kopf', 'frei', 'fahrt'].includes((g.app || app).prefs.cam);
      const orbit = !firstPerson && at && Math.hypot(pos.x - at.x, pos.z - at.z) > 1.5;
      const pitch = orbit ? Math.max(-0.25, look.pitch) : look.pitch;
      const turn = rot.clone().setFromAxisAngle(pos.clone().set(0, 1, 0), -look.yaw)
        .multiply(rot.clone().setFromAxisAngle(pos.clone().set(1, 0, 0).applyQuaternion(rot), -pitch));
      if (orbit) { const p = pos.clone().set(at.x, (at.y || 0) + 1, at.z); cam.position.sub(p).applyQuaternion(turn).add(p); }
      cam.quaternion.premultiply(turn); cam.updateMatrixWorld();
      try { render(scene, cam); } finally { cam.position.copy(pos); cam.quaternion.copy(rot); cam.updateMatrixWorld(); }
    };
  }

  addEventListener('keydown', e => {
    if (e.code === 'ShiftRight' && !e.repeat && menu) { menu.hidden = !menu.hidden; if (!menu.hidden) { setLook(false); read(); render(); } return; }
    if (e.code === cfg.key && cfg.freelook && window.app?.game && menu?.hidden) { e.preventDefault(); if (!e.repeat) setLook(cfg.toggle ? !look.on : true); }
  }, true);
  addEventListener('keyup', e => { if (e.code === cfg.key) { e.preventDefault(); if (!cfg.toggle) setLook(false); } }, true);
  addEventListener('blur', () => setLook(false));
  addEventListener('mousemove', e => {
    if (!look.on) return;
    look.yaw += e.movementX * 0.004 * cfg.sens; look.pitch = clamp(look.pitch + e.movementY * 0.004 * cfg.sens, -1.2, 1.2);
  });

  // ---------- Modmenü ----------
  function render() {
    const card = (title, text, ...kids) => el('div', { className: 'card' }, el('b', {}, title), el('small', {}, text), ...kids);
    const sw = k => el('button', { className: cfg[k] ? 'go' : '', textContent: cfg[k] ? 'AN' : 'AUS', onclick: () => { cfg[k] = !cfg[k]; if (!cfg.freelook) setLook(false); save(); render(); } });
    const key = el('button', { textContent: 'Taste: ' + cfg.key, onclick: () => {
      key.textContent = 'Taste drücken …';
      addEventListener('keydown', e => { e.preventDefault(); e.stopImmediatePropagation(); if (!['Escape', 'ShiftRight'].includes(e.code)) cfg.key = e.code; save(); render(); }, { capture: true, once: true });
    } });
    const mode = el('button', { textContent: cfg.toggle ? 'Umschalten' : 'Gedrückt halten', onclick: () => { cfg.toggle = !cfg.toggle; setLook(false); save(); render(); } });
    const sens = el('input', { type: 'range', min: 0.2, max: 3, step: 0.1, value: cfg.sens, oninput: () => { cfg.sens = +sens.value; save(); } });
    menu.replaceChildren(el('div', { className: 'win' },
      el('div', { className: 'head' }, el('b', {}, '🐧 PINGU CLIENT 9.1'), el('button', { textContent: '✕', onclick: () => { menu.hidden = true; } })),
      el('div', { className: 'grid' }, ...[
        card('Shader', 'Status: ' + (window.rfrMods.shaderInfo || 'wartet auf ein Rennen'), ...[['off', 'Aus'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']].map(([v, t]) => el('button', { textContent: t, className: cfg.shader === v ? 'go' : '', onclick: () => { cfg.shader = v; save(); render(); } }))),
        card('HUD-Editor', 'Alle Anzeigen mit der Maus verschieben', el('button', { className: 'go', textContent: 'Bearbeiten', onclick: () => { menu.hidden = true; editHud(); } })),
        ring() ? card('Leichtere Gegner', 'Training: 5 eigene, langsame Gegner. Rennen: Server-KI auf „Leicht“', sw('easy'),
          (() => { const out = el('label', {}, `Tempo im Training: ${cfg.botLevel} %`), r = el('input', { type: 'range', min: 20, max: 100, step: 5, value: cfg.botLevel, oninput: () => { cfg.botLevel = +r.value; out.firstChild.textContent = `Tempo im Training: ${r.value} %`; save(); } }); out.append(r); return out; })()) : '',
        ring() ? card('Eigenes Nametag', 'Zeigt dein Namensschild in den Außenkameras', sw('nametag')) : '',
        card('Auto-Replay', 'Nimmt Training, Rennen und Meisterschaft auf', sw('replay')),
        card('Freelook', 'Umschauen, ohne die Fahrtrichtung zu ändern', sw('freelook'), key, mode, el('label', {}, 'Maustempo', sens))].filter((c, i) => ring() || c))));
  }

  // ---------- HUD-Editor ----------
  const HUD = { tower: 'Rangliste', clock: 'Rundenzeit', mapbox: 'Karte', laps: 'Runden', dash: 'Tacho', lamps: 'Startampel', note: 'Hinweise', flash: 'Rundenmeldung' };
  // feste Anzeigen des Spiels und alles, was Spiel-Plugins ins HUD hängen
  const SKATE = { pos: 'Platz', clock: 'Zeit', bar: 'Streckenleiste', speed: 'Tempo', flash: 'Meldung', count: 'Countdown', note: 'Hinweise', fin: 'Zielanzeige' };
  const spots = () => ring() ? (cfg.hud ||= {}) : (cfg.hudSkate ||= {});
  const items = () => [
    ...Object.entries(ring() ? HUD : SKATE).map(([id, name]) => [id, document.getElementById(id), name]),
    ...[...document.querySelectorAll('#hud .plug')].map(n => [n.className, n, 'Plugin ' + [...n.classList].slice(1).join(' ').replace('plug-', '')]),
  ].filter(x => x[1]);
  const place = () => { for (const [key, n, name] of items()) { const p = spots()[key], t = p ? `${p[0]}px ${p[1]}px` : ''; n.dataset.rfr = name; n.classList.add('rfr-item'); if (n.style.translate !== t) n.style.translate = t; } };
  let toolbar;
  function editHud() {
    if (toolbar) return;
    const done = () => { document.body.classList.remove('rfr-edit'); toolbar.remove(); toolbar = null; removeEventListener('pointerdown', down, true); save(); };
    const down = e => {
      const hit = items().find(x => x[1].contains(e.target)); if (!hit) return;
      const [key, n] = hit;
      e.preventDefault(); e.stopPropagation();
      const [x0, y0] = spots()[key] || [0, 0], box = n.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
      const move = m => { // innerhalb des Fensters halten
        const dx = clamp(m.clientX - sx, -box.left, innerWidth - box.right), dy = clamp(m.clientY - sy, -box.top, innerHeight - box.bottom);
        spots()[key] = [Math.round(x0 + dx), Math.round(y0 + dy)]; place();
      };
      const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); save(); };
      addEventListener('pointermove', move); addEventListener('pointerup', up);
    };
    toolbar = el('div', { id: 'rfr-hudbar', className: 'rfr' }, 'Anzeigen ziehen ',
      el('button', { textContent: 'Zurücksetzen', onclick: () => { cfg.hud = {}; cfg.hudSkate = {}; place(); save(); } }),
      el('button', { className: 'go', textContent: 'Fertig', onclick: done }));
    document.body.append(toolbar); place(); document.body.classList.add('rfr-edit');
    addEventListener('pointerdown', down, true);
  }

  const CSS = `
  .rfr{font:600 16px/1.3 "Barlow Condensed","Arial Narrow",sans-serif;color:#f3f0e8}
  .rfr button{background:#2b2f37;color:#f3f0e8;border:0;border-radius:3px;padding:8px 12px;font:inherit;cursor:pointer}.rfr button.go{background:#ffd400;color:#14161a}
  #rfr-hudbar{position:fixed;left:50%;top:70%;translate:-50% -50%;z-index:27;background:#10141d;padding:12px;border-radius:10px;display:flex;gap:8px;align-items:center}
  body.rfr-edit #ui{visibility:hidden}
  body.rfr-edit #hud{display:block!important;opacity:1!important;z-index:26}
  body.rfr-edit #flash{left:30%;right:30%}
  body.rfr-edit #hud .plug[hidden]{display:block!important}
  body.rfr-edit #hud .rfr-item,body.rfr-edit #note{display:block!important;opacity:1!important;visibility:visible!important;pointer-events:auto!important;cursor:move;outline:2px dashed #ffd400;min-width:110px;min-height:34px;user-select:none}
  body.rfr-edit #hud .plug{opacity:1!important;visibility:visible!important;pointer-events:auto!important;cursor:move;outline:2px dashed #ffd400;min-width:110px;min-height:34px;user-select:none}
  body.rfr-edit [data-rfr]::before{content:attr(data-rfr);display:block;font:600 13px sans-serif;color:#ffd400}  
  #rfr-menu{position:fixed;inset:0;z-index:29;display:grid;place-items:center;background:rgba(5,8,14,.7);backdrop-filter:blur(6px)}#rfr-menu[hidden]{display:none}
  #rfr-menu .win{width:min(760px,94vw);max-height:90vh;overflow:auto;background:#10141d;border:1px solid #2c3650;border-radius:14px;padding:18px;display:grid;gap:14px}
  #rfr-menu .head{display:flex;justify-content:space-between;align-items:center;letter-spacing:.15em}
  #rfr-menu .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}
  #rfr-menu .card{background:#1a2030;border-radius:10px;padding:14px;display:flex;flex-direction:column;gap:8px}
  #rfr-menu small{color:#9aa6bd;flex:1}
  #rfr-mbtn{position:fixed;left:16px;bottom:16px;z-index:25}`;
  let tries = 0;
  function setup() {
    const app = window.app;
    if (!app?.renderer || !app.prefs || !window.rfrMods.shaderHooked) { if (++tries < 120) setTimeout(setup, 500); return; }
    hook(app); // nach den Shadern, damit diese die gedrehte Kamera sehen
    const open = el('button', { textContent: '🐧 Pingu Client 9.1 (Umschalt rechts)', onclick: () => { read(); menu.hidden = false; render(); } });
    menu = el('div', { id: 'rfr-menu', className: 'rfr', hidden: true });
    document.head.append(el('style', {}, CSS));
    document.body.append(el('div', { id: 'rfr-mbtn', className: 'rfr' }, open), menu);
    setInterval(() => {
      const room = app.room;
      if (!cfg.easy || !ring() || !room || room.hostId !== app.profile?.id || room.phase === 'race') return;
      const level = Object.hasOwn(app.cfg.difficulty || {}, 'sehrleicht') ? 'sehrleicht' : 'leicht';
      if (room.settings.difficulty !== level) app.net.send({ t: 'settings', patch: { difficulty: level } });
    }, 1000);
    setInterval(() => { open.hidden = !!(app.game || app.editor?.on); place(); if (!app.game) setLook(false); }, 200);
  }
  setup();
})();

// Pingu Client: Shader-Mod. Das fertige Spielbild wird kopiert und neu gezeichnet (Farben, Leuchten, Sonnenstrahlen).
(() => {
  'use strict';
  const LEVELS = { // bloom, Sonnenstrahlen, Sättigung, Kontrast, Wärme, Randschatten, Schärfe, Schattenauflösung
    low: [0.3, 0, 1.2, 1.08, 0.04, 0.22, 0, 0],
    medium: [0.9, 0.3, 1.3, 1.14, 0.07, 0.32, 0.3, 2048],
    high: [1.5, 0.8, 1.4, 1.18, 0.1, 0.42, 0.4, 4096],
  };
  const frag = `
    uniform sampler2D map; uniform vec2 px, sun; uniform float bloom, rays, sat, con, warm, vig, sharp, sunOn; varying vec2 v;
    float lum(vec3 c){ return dot(c, vec3(.299,.587,.114)); }
    void main(){
      vec3 c = texture(map, v).rgb;
      if (sharp > 0.) c += (4.*c - texture(map, v+vec2(px.x,0)).rgb - texture(map, v-vec2(px.x,0)).rgb - texture(map, v+vec2(0,px.y)).rgb - texture(map, v-vec2(0,px.y)).rgb) * sharp * .25;
      if (bloom > 0.) {
        vec3 b = vec3(0);
        for (int l = 2; l <= 5; l++) { vec3 s = vec3(0); vec2 o = px * exp2(float(l)) * .75;
          for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) s += textureLod(map, v + o * vec2(x, y), float(l)).rgb;
          b += max(s / 9. - .62, 0.); }
        c += b * bloom * .6;
      }
      if (rays > 0. && sunOn > 0.) {
        vec2 step = (sun - v) / 40., p = v; float a = 0., w = 1.;
        for (int i = 0; i < 40; i++) { p += step; a += max(lum(textureLod(map, p, 1.).rgb) - .7, 0.) * w; w *= .95; }
        c += vec3(1., .82, .55) * a * rays * sunOn * .22 * smoothstep(1.2, 0., length(sun - v));
      }
      float l = lum(c);
      c = mix(vec3(l), c, sat); c = (c - .5) * con + .5;
      c += warm * vec3(1., .35, -.8) * smoothstep(.2, .9, l);          // warme Lichter
      c += warm * .6 * vec3(-.6, 0., 1.) * (1. - smoothstep(0., .45, l)); // kühle Schatten
      c *= 1. - vig * smoothstep(.35, .85, length(v - .5));
      gl_FragColor = vec4(c, 1.);
    }`;
  let T, loading = false, hooked = false;

  // Himmel und Wasser der Strecke durch eigene Shader ersetzen, dazu goldeneres Sonnenlicht
  const noise = `float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
    float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<OCT;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
    uniform vec3 top,hor,sunC,dir; uniform float time,night,cover;
    vec3 sky(vec3 v){ float y=max(v.y,0.), s=max(dot(v,dir),0.);
      vec3 c=mix(hor,top*.75,pow(y,.45));
      c+=sunC*(pow(s,1400.)*12.+pow(s,60.)*.5+pow(s,6.)*.25*(1.-y));
      if(night>.5) c+=step(.997,h(floor(v.xz/(y+.3)*260.)))*y*(.7+.3*sin(time*3.+v.x*90.));
      vec2 p=v.xz/(y+.1)*1.4+time*.012;
      float d=fbm(p+fbm(p*1.7-time*.01)*.6), k=smoothstep(1.-cover-.12,1.-cover+.3,d)*smoothstep(0.,.12,y);
      float lit=clamp((d-fbm(p+dir.xz*.18))*3.+.55,0.,1.);
      vec3 cloud=mix(hor*.55+top*.15, vec3(night>.5?.12:1.05)+sunC*.35, lit)+sunC*pow(s,8.)*.6;
      return mix(c,cloud,k*.95); }`;
  const skyFrag = `varying vec3 d; void main(){ gl_FragColor=vec4(sky(normalize(d)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
  const seaFrag = `varying vec3 w; uniform vec3 deep; uniform float near,far;
    float wave(vec2 p){ return fbm(p*.09+vec2(time*.11,time*.07))+.5*fbm(p*.33-vec2(time*.23,time*.17)); }
    void main(){ vec3 V=cameraPosition-w; float dist=length(V); V/=dist; vec2 p=w.xz; float e=.35, a=wave(p), flat_=1./(1.+dist*.006);
      vec3 N=normalize(vec3((a-wave(p+vec2(e,0)))*3.2*flat_,1.,(a-wave(p+vec2(0,e)))*3.2*flat_));
      vec3 R=reflect(-V,N); R.y=abs(R.y);
      float f=.03+.97*pow(1.-max(dot(N,V),0.),4.);
      vec3 c=mix(deep*(.6+.7*a), sky(R), clamp(f,0.,1.));
      c+=sunC*pow(max(dot(R,dir),0.),220.)*5.;                    // Glitzern
      c+=smoothstep(.95,1.12,a)*.18*flat_;                        // Schaumkronen
      c=mix(c,hor,smoothstep(near,far,dist));
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  const done = new WeakMap();
  function swap(world, name) {
    let s = done.get(world);
    if (!s) {
      // Ring Frei und Kurvenkratzer benennen Himmel, Meer und Licht verschieden
      const sea = world.group.children.find(o => o.geometry?.parameters?.width === (world.t ? 4000 : 16000) && o.material.isMeshStandardMaterial);
      const dome = world.dome || world.sky, hemi = world.hemi || world.group.children.find(o => o.isHemisphereLight), t = world.t;
      world.sunDir ||= world.sun.position.clone().sub(world.sun.target.position).normalize();
      s = { sea, dome, hemi, mood: world.mood || { top: t.sky[0], hor: t.sky[1], sun: t.sun }, name: 'off', sky0: dome?.material, sea0: sea?.material, sun: world.sun.color.clone(), sunI: world.sun.intensity, hemiI: hemi.intensity };
      done.set(world, s);
    }
    if (s.name === name) { if (s.u) s.u.time.value = performance.now() / 1000 % 3600; return; }
    s.name = name; s.mats?.forEach(m => m.dispose()); s.mats = s.u = null;
    if (s.sky0) s.dome.material = s.sky0;
    if (s.sea) s.sea.material = s.sea0;
    const look = { low: [1.15, 0.95, 0.15, 3], medium: [1.35, 0.8, 0.3, 4], high: [1.6, 0.65, 0.45, 6] }[name];
    const [si, hi, warm, oct] = look || [1, 1, 0];
    world.sun.intensity = s.sunI * si; s.hemi.intensity = s.hemiI * hi; world.sun.color.copy(s.sun).lerp(new T.Color('#ffb45a'), world.night ? 0 : warm);
    if (!look) return;
    const m = s.mood, C = x => ({ value: new T.Color(x) });
    s.u = { top: C(m.top), hor: C(m.hor), sunC: C(m.sun), dir: { value: world.sunDir }, time: { value: 0 }, night: { value: world.night ? 1 : 0 }, cover: { value: world.wet ? 0.95 : 0.48 },
      deep: C(world.night ? '#03101c' : '#06506b'), near: { value: world.fog.near }, far: { value: world.fog.far } };
    const make = (vs, fs, o) => new T.ShaderMaterial({ uniforms: s.u, defines: { OCT: oct }, vertexShader: vs, fragmentShader: noise + fs, fog: false, ...o });
    s.mats = [make('varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', skyFrag, { side: T.BackSide, depthWrite: false }),
      make('varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}', seaFrag)];
    if (s.sky0) s.dome.material = s.mats[0];
    if (s.sea) s.sea.material = s.mats[1];
  }

  function hook(app) {
    hooked = true; window.rfrMods.shaderHooked = true;
    const r = app.renderer, render = r.render.bind(r), size = new T.Vector2(), pos = new T.Vector3(), fwd = new T.Vector3();
    const u = Object.fromEntries(['bloom', 'rays', 'sat', 'con', 'warm', 'vig', 'sharp', 'sunOn'].map(k => [k, { value: 0 }]));
    Object.assign(u, { map: { value: null }, px: { value: new T.Vector2() }, sun: { value: new T.Vector2() } });
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: frag }));
    quad.frustumCulled = false;
    const post = new T.Scene(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); post.add(quad);
    let tex = null;
    r.render = (scene, camera) => {
      const g = app.game, name = window.rfrMods?.cfg.shader, level = LEVELS[name];
      if (g?.world?.sun && scene === g.scene) try { swap(g.world, name); window.rfrMods.shaderInfo = level ? 'aktiv (' + name + ')' : 'ausgeschaltet'; } catch (e) { window.rfrMods.shaderInfo = 'Fehler: ' + e.message; console.warn('Shader', e); }
      render(scene, camera);
      // nur das Hauptbild im Rennen oder Replay, nicht Spiegel oder Menü
      if (!level || !g?.world || scene !== g.scene || r.getRenderTarget()) return;
      const [bloom, rays, sat, con, warm, vig, sharp, shadow] = level;
      r.getDrawingBufferSize(size);
      if (!tex || tex.image.width !== size.x || tex.image.height !== size.y) {
        tex?.dispose(); tex = new T.FramebufferTexture(size.x, size.y);
        tex.generateMipmaps = true; tex.minFilter = T.LinearMipmapLinearFilter; tex.magFilter = T.LinearFilter;
      }
      r.copyFramebufferToTexture(tex);
      const s = g.world.sun;
      if (s?.castShadow && shadow && s.shadow.mapSize.x < shadow) { s.shadow.mapSize.set(shadow, shadow); s.shadow.map?.dispose(); s.shadow.map = null; }
      let sunOn = 0;
      if (rays && g.world.sunDir && camera.getWorldDirection(fwd).dot(g.world.sunDir) > 0.15) {
        pos.copy(g.world.sunDir).multiplyScalar(1000).add(camera.position).project(camera);
        u.sun.value.set(pos.x * 0.5 + 0.5, pos.y * 0.5 + 0.5); sunOn = Math.min(1, (fwd.dot(g.world.sunDir) - 0.15) * 2);
      }
      for (const [k, v] of Object.entries({ bloom, rays, sat, con, warm, vig, sharp, sunOn })) u[k].value = v;
      u.map.value = tex; u.px.value.set(1 / size.x, 1 / size.y);
      render(post, cam);
    };
  }
  setInterval(() => {
    const app = window.app;
    if (hooked || loading || !app?.renderer || !/Ring Frei|Kurvenkratzer/.test(document.title)) return;
    loading = true;
    import(location.origin + '/lib/three/three.module.min.js').then(m => { T = m; hook(app); }).catch(e => { window.rfrMods.shaderInfo = 'Fehler: ' + e.message; }).finally(() => { loading = false; });
  }, 500);
})();

// Ring Frei! Replay: schneidet den WebSocket-Verkehr jedes Trainings mit und spielt ihn mit der Spiel-Grafik wieder ab.
(() => {
  'use strict';
  const NativeWS = window.WebSocket;
  if (!NativeWS) return;
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
  const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const lapFmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(3).padStart(6, '0')}`;

  // ---------- Speicher ----------
  let dbp;
  const db = () => dbp ||= new Promise((ok, no) => {
    const r = indexedDB.open('ringfrei-replay', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('meta', { keyPath: 'id' }); r.result.createObjectStore('chunks'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(['meta', 'chunks'], mode); const q = fn(t.objectStore('meta'), t.objectStore('chunks')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); };
  const range = id => IDBKeyRange.bound([id, 0], [id, 1e9]);
  const listMeta = () => tx('readonly', m => m.getAll());
  const loadItems = async id => (await tx('readonly', (m, c) => c.getAll(range(id)))).flat();
  const saveMeta = meta => tx('readwrite', m => { m.put(meta); });
  const remove = id => tx('readwrite', (m, c) => { m.delete(id); c.delete(range(id)); });

  // ---------- Aufnahme ----------
  let rec = null, warned = false;
  const skate = () => /Kurvenkratzer/.test(document.title);
  // Kurvenkratzer: der Server schickt alle Fahrer (auch den eigenen) als Schnappschüsse
  function skateIn(m) {
    if (Array.isArray(m)) { if (rec && m[0] === 'w') { rec.t = Math.max(rec.t, m[1]); rec.moved = true; add(['w', m[1], m[2]]); } return; }
    if (m.t === 'race') {
      if (window.rfrMods?.cfg.replay === false) return stop();
      if (rec && Math.abs(rec.meta.start.startAt - m.startAt) < 1) return;
      stop();
      const t = m.now ?? window.app.net.time();
      rec = { buf: [], n: 0, t, moved: false, meta: { id: Date.now(), date: new Date().toISOString(), name: window.app.cfg.tracks.find(x => x.id === m.track)?.name || m.track, car: 'Skateboard', dur: 0, laps: [], keys: [], start: { ...m, now: t } } };
    } else if (!rec) return;
    else if (m.t === 'joined') add(['j', rec.t, m.rider]);
    else if (m.t === 'gone') add(['g', rec.t, m.id]);
    else if ((m.t === 'room' && m.phase !== 'race') || m.t === 'kicked') stop();
  }
  function start(msg) {
    const app = window.app, info = app?.cfg?.tracks?.[msg.track], mine = msg.cars.find(c => c.id === msg.me);
    rec = { buf: [], n: 0, t: msg.now, moved: false, meta: { id: Date.now(), date: new Date().toISOString(), name: info?.name || msg.track, rev: info?.rev || 0, car: app?.cfg?.vehicles?.find(v => v.id === mine?.vid)?.name || '', dur: 0, laps: [], keys: [], start: msg } };
  }
  function flush() {
    const r = rec; if (!r || !r.moved || !r.buf.length) return;
    const chunk = r.buf; r.buf = [];
    const n = r.n++, meta = structuredClone(r.meta);
    tx('readwrite', (m, c) => { c.put(chunk, [meta.id, n]); m.put(meta); }).catch(e => { console.warn('Replay nicht gespeichert', e); if (!warned) { warned = true; window.app?.ui?.toast('Replay konnte nicht gespeichert werden (Speicher voll?)'); } });
  }
  function stop() { flush(); rec = null; }
  function add(item) { rec.buf.push(item); rec.meta.dur = Math.max(0, (rec.t - rec.meta.start.now) / 1000); }
  function incoming(m) {
    if (skate()) return skateIn(m);
    if (Array.isArray(m)) {
      if (!rec || m[0] !== 'w') return;
      rec.t = Math.max(rec.t, m[1]);
      const others = m[2].filter(s => s[0] !== rec.meta.start.me).map(s => s.slice(0, 14));
      if (others.length) add(['w', m[1], others]);
      return;
    }
    if (m.t === 'race') {
      if (window.rfrMods?.cfg.replay === false) return stop();
      const s = rec?.meta.start;
      if (s && s.track === m.track && s.class === m.class && Math.abs(s.startAt - m.startAt) < 1) { for (const c of m.cars) add(['j', rec.t, c]); return; }
      stop(); start(m); return;
    }
    if (!rec) return;
    if (m.t === 'joined') add(['j', rec.t, m.car]);
    else if (m.t === 'gone') add(['g', rec.t, m.id]);
    else if (m.t === 'timing') add(['T', rec.t, m.rows]);
    else if (m.t === 'lap') { if (m.id === rec.meta.start.me) rec.meta.laps.push({ t: (rec.t - rec.meta.start.now) / 1000, time: m.time, valid: m.valid }); add(['L', rec.t, m]); }
    else if ((m.t === 'room' && m.phase !== 'race') || m.t === 'kicked') stop();
  }
  function outgoing(m) {
    if (!rec) return;
    if (Array.isArray(m) && m[0] === 's' && rec.meta.start.me != null) {
      rec.t = Math.max(rec.t, m[1]);
      if (Math.abs(m[5]) > 3) rec.moved = true; // erst speichern, wenn wirklich gefahren wird
      add(['w', m[1], [[rec.meta.start.me, ...m.slice(2, 15)]]]);
    } else if (m.t === 'leave') stop();
  }
  // Als Mod läuft die Verbindung schon: Nachrichten des Spiels mitlesen statt WebSocket ersetzen
  const net = window.app.net, on = net.on, send = net.send;
  net.on = m => { try { if (m.t === 'closed') stop(); else incoming(m); } catch (e) { console.warn('Replay', e); } on(m); };
  net.send = function (o) { send.call(this, o); if (rec) try { outgoing(o); } catch (e) { console.warn('Replay', e); } };
  setInterval(flush, 3000);
  addEventListener('pagehide', flush);

  // ---------- Oberfläche ----------
  const CSS = `
  .rfr{font:600 16px/1.3 "Barlow Condensed","Arial Narrow",sans-serif;color:#f3f0e8}
  .rfr button,.rfr select,.rfr label.f{background:#2b2f37;color:#f3f0e8;border:0;border-radius:3px;padding:8px 12px;font:inherit;cursor:pointer}
  .rfr button:hover{background:#3a3f49}.rfr button.go{background:#ffd400;color:#14161a}
  #rfr-open{position:fixed;right:16px;bottom:16px;z-index:25}
  #rfr-list{position:fixed;inset:0;z-index:28;background:rgba(10,11,13,.8);display:grid;place-items:center;padding:16px}
  #rfr-list[hidden],#rfr-open[hidden]{display:none}
  #rfr-list>div{background:#14161a;width:min(720px,100%);max-height:100%;overflow:auto;padding:20px;display:grid;gap:8px}
  #rfr-list .row{display:flex;gap:8px;align-items:center;background:#1e2127;padding:8px 12px}#rfr-list .row span{flex:1}#rfr-list small{display:block;color:#a5acb6}
  #rfr-bar{position:fixed;left:50%;transform:translateX(-50%);bottom:12px;z-index:25;width:min(900px,calc(100% - 24px));background:rgba(20,22,26,.9);padding:10px;display:grid;gap:8px}
  #rfr-bar .l{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
  #rfr-time{position:relative}#rfr-time input{width:100%;accent-color:#ffd400}#rfr-marks i{position:absolute;top:-3px;width:2px;height:8px;background:#2fd36b;pointer-events:none}#rfr-marks i.k{background:#b26bff;top:auto;bottom:-6px;width:6px;height:12px;margin-left:-3px}
  body.rfr-on #ui,body.rfr-on #note,body.rfr-on #touch{display:none!important}
  body.rfr-on #dash{bottom:170px!important}
  body.nohud #rfr-bar{display:none}`;
  let listEl, openBtn, R = null, opening = false;
  const el = (tag, attrs = {}, text) => { const e = Object.assign(document.createElement(tag), attrs); if (text != null) e.textContent = text; return e; };
  const btn = (text, fn, cls = '') => { const b = el('button', { type: 'button', className: cls }, text); b.onclick = () => { b.blur(); fn(b); }; return b; };

  function setup() {
    const app = window.app;
    if (!app?.net || !app.renderer || !$('gl') || !(app.cfg?.vehicles || app.cfg?.boards)) return setTimeout(setup, 500);
    document.head.append(el('style', {}, CSS));
    openBtn = btn('🎬 Replays', showList); openBtn.id = 'rfr-open';
    listEl = el('div', { id: 'rfr-list', className: 'rfr', hidden: true });
    const wrap = el('div', { className: 'rfr' }); wrap.append(openBtn); document.body.append(wrap, listEl);
    setInterval(() => { openBtn.hidden = !!(app.game || app.editor?.on); }, 300);
  }
  setup();

  async function showList() {
    flush();
    const all = (await listMeta()).sort((a, b) => b.id - a.id), box = el('div');
    const head = el('div', { className: 'row' }); head.append(el('span', {}, `Replays (${all.length})`));
    const file = el('input', { type: 'file', accept: '.json', hidden: true }); file.onchange = () => importFile(file.files[0]);
    head.append(btn('Importieren', () => file.click()), btn('Schließen', () => { listEl.hidden = true; }), file); box.append(head);
    if (!all.length) box.append(el('div', {}, 'Noch keine Aufnahme. Fahr los, die Aufnahme läuft automatisch.'));
    for (const m of all) {
      const row = el('div', { className: 'row' }), info = el('span'), best = Math.min(...m.laps.filter(l => l.valid).map(l => l.time));
      info.append(`${({ training: 'Training', rennen: 'Rennen' })[m.start.mode] || 'Meisterschaft'}: ${m.name} – ${m.car}`, el('small', {}, `${new Date(m.date).toLocaleString('de-DE')} · ${mmss(m.dur)} min · ${m.laps.length} Runden${Number.isFinite(best) ? ' · beste ' + lapFmt(best) : ''}`));
      row.append(info, btn('▶ Ansehen', () => open(m), 'go'), btn('Export', () => exportRec(m)), btn('Löschen', b => { if (b.dataset.sure) remove(m.id).then(showList); else { b.dataset.sure = 1; b.textContent = 'Wirklich?'; } }));
      box.append(row);
    }
    listEl.replaceChildren(box); listEl.hidden = false;
  }
  function download(blob, name) { const a = el('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); }
  async function exportRec(m) { download(new Blob([JSON.stringify({ app: 'ringfrei-replay', meta: m, items: await loadItems(m.id) })], { type: 'application/json' }), `ringfrei-${m.start.track}-${m.date.slice(0, 16).replace(/:/g, '-')}.json`); }
  async function importFile(f) {
    try {
      const d = JSON.parse(await f.text()); if (d.app !== 'ringfrei-replay' || !Array.isArray(d.items) || !d.meta?.start?.cars) throw new Error('Keine Replay-Datei');
      await tx('readwrite', (m, c) => { c.delete(range(d.meta.id)); c.put(d.items, [d.meta.id, 0]); m.put(d.meta); }); showList();
    } catch (e) { window.app.ui.toast('Import fehlgeschlagen: ' + e.message); }
  }

  // ---------- Wiedergabe ----------
  async function open(meta) {
    const app = window.app; if (opening || app.game) return; opening = true; listEl.hidden = true;
    const load = $('load');
    try {
      const items = await loadItems(meta.id);
      if (!(skate() ? app.cfg.tracks.some(x => x.id === meta.start.track) : app.cfg.tracks[meta.start.track])) throw new Error('Diese Strecke gibt es auf dem Server nicht mehr');
      const K = skate(), [{ Game }, phys, cars3d] = await Promise.all((K ? ['/js/game.js'] : ['/js/game.js', '/shared/physics.js', '/js/cars.js']).map(p => import(location.origin + p)));
      const sync = phys?.sync, makeCockpit = cars3d?.makeCockpit;
      const cars = new Map((meta.start.cars || meta.start.riders).map(c => [c.id, c])), samples = new Map(), join = new Map(), gone = new Map(), timing = [];
      const t0 = meta.start.now; let end = t0;
      for (const [k, t, d] of items) {
        if (k === 'w') { end = Math.max(end, t); for (const s of d) { if (K && !cars.has(s[0])) continue; let a = samples.get(s[0]); if (!a) samples.set(s[0], a = []); if (!a.length || t > a[a.length - 1].t) a.push({ t, s }); } }
        else if (k === 'j') { if (!cars.has(d.id)) { cars.set(d.id, d); join.set(d.id, t); } }
        else if (k === 'g') gone.set(d, t);
        else if (k === 'T') timing.push({ t, rows: d });
      }
      const S = { meta, t0, end, T: t0, playing: true, speed: 1, last: performance.now(), v: 1000, rdt: 0, keys: meta.keys || [], held: new Set(), free: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 60 }, mode: null, cock: null, recorder: null };
      const view = { plugins: { pressed() {}, emit() {} }, renderer: app.renderer, cfg: app.cfg, prefs: { ...app.prefs, line: false, ghost: false, cam: 'nah' }, setPref(k, v) { this.prefs[k] = v; }, resize: () => app.resize(), ui: { pause() {} }, net: { time: () => S.T, send() {} } };
      if (K) { clearTimeout(app.bt); app.demo?.dispose(); app.demo = null; }
      app.endGame(true);
      const g = S.g = app.game = new Game(view, { ...meta.start, me: null, ghost: null, [K ? 'riders' : 'cars']: [...cars.values()] });
      S.view = view; load.hidden = false; load.querySelector('h2').textContent = meta.name;
      await g.init((t, p) => { load.querySelector('p').textContent = t + ' …'; load.querySelector('i').style.width = p * 100 + '%'; });
      if (app.game !== g) return;
      load.hidden = true; app.resize(); g.handle = () => {}; document.body.classList.add('rfr-on'); R = S;
      buildBar(S);
      const frame = g.frame.bind(g), camera = g.camera.bind(g), dispose = g.dispose.bind(g);

      if (K) g.others = () => {};
      const apply = () => {
        if (K) {
          for (const e of g.riders.values()) {
            const a = samples.get(e.id); if (!a) continue;
            let lo = 0, hi = a.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m].t <= S.T) lo = m; else hi = m - 1; }
            const A = a[lo], B = a[Math.min(lo + 1, a.length - 1)], u = B.t > A.t ? clamp((S.T - A.t) / (B.t - A.t), 0, 1) : 0;
            e.st = g.unpack(A.s.map((v, i) => i >= 1 && i <= 6 ? v + (B.s[i] - v) * u : v));
          }
          return;
        }
        for (const e of g.cars.values()) {
          const a = samples.get(e.id), c = e.st; if (!a) continue;
          let lo = 0, hi = a.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m].t <= S.T) lo = m; else hi = m - 1; }
          const A = a[lo], B = a[Math.min(lo + 1, a.length - 1)], span = B.t - A.t, u = span > 0 && span < 1000 ? clamp((S.T - A.t) / span, 0, 1) : 0, L = i => A.s[i] + (B.s[i] - A.s[i]) * u;
          const x = L(1), z = L(2), jump = Math.hypot(x - c.x, z - c.z) > 12, vx = L(4), vy = L(5), r = L(6);
          c.x = x; c.z = z; c.h = A.s[3] + wrapA(B.s[3] - A.s[3]) * u; c.vx = vx; c.vy = vy; c.r = r; c.steer = L(7); c.thr = L(8); c.brk = L(9); c.gear = A.s[10]; c.rpm = L(11); c.off = A.s[13];
          c.ax = span > 0 && span < 1000 ? clamp((B.s[4] - A.s[4]) / span * 1000, -30, 20) : 0; c.ay = vx * r;
          if (jump) { const i = g.tr.nearest(x, z, 200); if (i >= 0) c.i = i; }
          sync(c, g.tr); c.prog = L(12); c.slip = clamp(Math.abs(vy) / 2.6 - 0.55, 0, 1); c.surf = c.off > 0.3 ? (c.lat > 0 ? g.tr.sr : g.tr.sl)[c.i] : 'r';
          if (S.T < (join.get(e.id) ?? t0) || S.T > (gone.get(e.id) ?? Infinity)) c.y = -1e5;
        }
        let row = null; for (const q of timing) { if (q.t > S.T) break; row = q.rows; }
        g.order = row || [...g.cars.keys()].map(id => [id, 0, 0, null, null, 0, null, null, 1]);
      };

      g.camera = (dt, inp) => {
        const mode = view.prefs.cam, e = g.focus(); if (!e) return;
        // Cockpit für das gerade verfolgte Auto
        if (mode === 'cockpit' && S.cock !== e) {
          if (g.cockpit) { g.cockpit.group.removeFromParent(); g.cockpit.dispose(); }
          if (S.cock?.model.body) S.cock.model.body.visible = true;
          g.cockpit = makeCockpit(e.model, e.color); e.model.group.add(g.cockpit.group); S.cock = e;
        }
        if (mode !== 'frei' && mode !== 'fahrt') { if (mode === 'cockpit') g.me = e; try { camera(dt, inp); } finally { g.me = null; } S.mode = mode; return; }
        const cam = g.cam, f = S.free;
        if (S.mode !== 'frei' && S.mode !== 'fahrt') { const d = cam.getWorldDirection(g.cam.position.clone()); Object.assign(f, { x: cam.position.x, y: cam.position.y, z: cam.position.z, yaw: Math.atan2(-d.x, -d.z), pitch: Math.asin(clamp(d.y, -1, 1)), fov: cam.fov }); }
        S.mode = mode; camera(dt, inp);
        if (mode === 'fahrt' && S.keys.length > 1) Object.assign(f, path(S.keys, (S.T - t0) / 1000));
        else {
          const k = c => S.held.has(c) ? 1 : 0, v = S.rdt * 20 * (k('ShiftLeft') || k('ShiftRight') ? 4 : 1), fw = k('KeyW') - k('KeyS'), sd = k('KeyD') - k('KeyA'), cp = Math.cos(f.pitch);
          f.x += (-Math.sin(f.yaw) * cp * fw + Math.cos(f.yaw) * sd) * v; f.z += (-Math.cos(f.yaw) * cp * fw - Math.sin(f.yaw) * sd) * v; f.y += (Math.sin(f.pitch) * fw + k('KeyE') - k('KeyQ')) * v;
        }
        cam.position.set(f.x, f.y, f.z); cam.rotation.set(f.pitch, f.yaw, 0, 'YXZ'); cam.fov = f.fov; cam.near = 0.25; cam.updateProjectionMatrix();
      };

      g.frame = () => {
        const n = performance.now(); S.rdt = Math.min(0.1, (n - S.last) / 1000); S.last = n;
        if (S.playing) { const step = S.rdt * S.speed; S.T += step * 1000; S.v += step * 1000; const stop = S.stopAt ?? S.end; if (S.T >= stop) { S.T = stop; play(S, false); S.recorder?.stop(); } }
        apply(); frame(S.v); updateBar(S);
      };

      g.dispose = () => { cleanup(S); dispose(); };

      // Eingaben
      const canvas = $('gl'); let drag = null;
      const key = ev => {
        if (/^(INPUT|SELECT)$/.test(ev.target.tagName) && ev.target.type !== 'range') return;
        if (ev.type === 'keyup') return void S.held.delete(ev.code);
        S.held.add(ev.code);
        if (ev.code === 'ArrowLeft' || ev.code === 'ArrowRight') { ev.preventDefault(); seek(S, S.T + (ev.code === 'ArrowLeft' ? -5000 : 5000)); }
        if (ev.code === 'KeyP' && !ev.repeat) play(S, !S.playing);
        if (ev.code === 'KeyK' && !ev.repeat) addKey(S);
      };
      const down = ev => { drag = [ev.clientX, ev.clientY]; canvas.setPointerCapture(ev.pointerId); };
      const move = ev => { if (!drag || view.prefs.cam !== 'frei') return; S.free.yaw -= (ev.clientX - drag[0]) * 0.004; S.free.pitch = clamp(S.free.pitch - (ev.clientY - drag[1]) * 0.004, -1.5, 1.5); drag = [ev.clientX, ev.clientY]; };
      const up = () => { drag = null; };
      const wheel = ev => { if (view.prefs.cam === 'frei') { ev.preventDefault(); S.free.fov = clamp(S.free.fov + Math.sign(ev.deltaY) * 3, 10, 100); } };
      const blur = () => S.held.clear();
      const hooks = [[window, 'keydown', key], [window, 'keyup', key], [window, 'blur', blur], [canvas, 'pointerdown', down], [canvas, 'pointermove', move], [canvas, 'pointerup', up], [canvas, 'wheel', wheel, { passive: false }]];
      for (const [o, n, f, x] of hooks) o.addEventListener(n, f, x);
      S.unhook = () => { for (const [o, n, f, x] of hooks) o.removeEventListener(n, f, x); };
    } catch (e) {
      console.error(e); load.hidden = true; app.endGame(); app.ui.render(); app.ui.toast('Replay nicht ladbar: ' + e.message);
    } finally { opening = false; }
  }

  // Kamerafahrt: Catmull-Rom durch die gesetzten Punkte
  function path(K, t) {
    if (t <= K[0].t) return K[0]; if (t >= K[K.length - 1].t) return K[K.length - 1];
    let i = 0; while (K[i + 1].t < t) i++;
    const p1 = K[i], p2 = K[i + 1], p0 = K[i - 1] || p1, p3 = K[i + 2] || p2, u = (t - p1.t) / (p2.t - p1.t || 1), out = {};
    const spline = (a, b, c, d) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
    for (const k of ['x', 'y', 'z', 'pitch', 'fov']) out[k] = spline(p0[k], p1[k], p2[k], p3[k]);
    const y1 = p1.yaw, y0 = y1 + wrapA(p0.yaw - y1), y2 = y1 + wrapA(p2.yaw - y1), y3 = y2 + wrapA(p3.yaw - y2);
    out.yaw = spline(y0, y1, y2, y3);
    return out;
  }
  function addKey(S) {
    const cam = S.g.cam, d = cam.getWorldDirection(S.g.cam.position.clone());
    const pose = { x: cam.position.x, y: cam.position.y, z: cam.position.z, yaw: Math.atan2(-d.x, -d.z), pitch: Math.asin(clamp(d.y, -1, 1)), fov: cam.fov };
    let t = (S.T - S.t0) / 1000, shifted = false, hit;
    // Liegt hier schon ein Punkt, kommt der neue 3 s dahinter, damit er den alten nicht ersetzt
    while ((hit = S.keys.find(k => Math.abs(k.t - t) < 0.5))) { t = hit.t + 3; shifted = true; }
    const dur = (S.end - S.t0) / 1000;
    if (t > dur) { if (S.keys.some(k => Math.abs(k.t - dur) < 0.5)) return say('Kein Platz mehr am Ende – schieb die Zeitleiste zurück.'); t = dur; }
    S.keys = S.keys.concat({ t, ...pose }).sort((a, b) => a.t - b.t);
    if (shifted) { play(S, false); seek(S, S.t0 + t * 1000); }
    saveKeys(S);
    say(`Kamerapunkt bei ${mmss(t)} gesetzt (${S.keys.length} insgesamt)` + (S.keys.length < 2 ? ' – für eine Fahrt braucht es mindestens 2.' : ''));
  }
  const say = text => window.app.ui.toast(text);
  // Fährt alle Kamerapunkte vom ersten bis zum letzten ab und speichert das als Video
  function renderPath(S) {
    if (S.recorder) return S.recorder.stop();
    if (S.keys.length < 2) return say('Setz zuerst mindestens 2 Kamerapunkte (Taste K).');
    play(S, false); S.view.prefs.cam = 'fahrt'; S.held.clear();
    seek(S, S.t0 + S.keys[0].t * 1000);
    video(S, S.pathBtn, S.t0 + S.keys[S.keys.length - 1].t * 1000);
  }
  function saveKeys(S) { S.meta.keys = S.keys; if (rec?.meta.id === S.meta.id) rec.meta.keys = S.keys; saveMeta(S.meta).catch(console.warn); marks(S); }

  function play(S, on) {
    if (on && S.T >= S.end) seek(S, S.t0);
    S.playing = on; S.playBtn.textContent = on ? '⏸' : '▶';
    import(location.origin + '/js/audio.js').then(m => { if (R === S) m.audio.suspend(!S.playing); });
  }
  function seek(S, T) { S.T = clamp(T, S.t0, S.end); S.g.camSnap = S.g.snap = true; S.g.skids?.last.clear(); S.g.parts?.life.fill(0); S.g.parts?.a.fill(0); }

  function video(S, b, stopAt = null) {
    if (S.recorder) return S.recorder.stop();
    try {
      const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
      const stream = $('gl').captureStream(60), r = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12e6 }), parts = [], label = b.textContent;
      r.ondataavailable = e => e.data.size && parts.push(e.data);
      r.onstop = () => {
        S.recorder = null; S.stopAt = null; b.textContent = label; stream.getTracks().forEach(t => t.stop());
        if (R === S) play(S, false);
        if (!parts.length) return say('Das Video ist leer – die Aufnahme hat nicht geklappt.');
        download(new Blob(parts, { type: 'video/webm' }), `ringfrei-${Date.now()}.webm`); say('Video liegt in deinen Downloads.');
      };
      r.start(1000); S.recorder = r; S.stopAt = stopAt; b.textContent = '⏹ Stopp und speichern'; play(S, true);
    } catch (e) { say('Videoaufnahme geht nicht: ' + e.message); }
  }

  function buildBar(S) {
    const bar = el('div', { id: 'rfr-bar', className: 'rfr' }), tl = el('div', { id: 'rfr-time' }), l = el('div', { className: 'l' });
    S.range = el('input', { type: 'range', min: 0, max: Math.round(S.end - S.t0), step: 1, value: 0 }); S.range.oninput = () => seek(S, S.t0 + +S.range.value); S.range.onchange = () => S.range.blur();
    S.marks = el('div', { id: 'rfr-marks' }); tl.append(S.range, S.marks);
    S.pathBtn = btn('🎥 Kamerafahrt als Video', () => renderPath(S), 'go');
    S.playBtn = btn('⏸', () => play(S, !S.playing), 'go');
    const select = (opts, value, fn) => { const s = el('select'); for (const [v, t] of opts) s.append(el('option', { value: v }, t)); s.value = value; s.onchange = () => { fn(s.value); s.blur(); }; return s; };
    const speed = select([0.1, 0.25, 0.5, 1, 2, 4, 8].map(v => [v, v + '×']), 1, v => { S.speed = +v; });
    S.camSel = select((skate() ? [['nah', 'Verfolger'], ['fern', 'Verfolger weit'], ['kopf', 'Kopfkamera']] : [['cockpit', 'Cockpit'], ['haube', 'Haube'], ['nah', 'Verfolger'], ['fern', 'Verfolger weit'], ['heli', 'Helikopter'], ['tv', 'TV-Kamera']]).concat([['frei', 'Freie Kamera'], ['fahrt', 'Kamerafahrt']]), 'nah', v => { S.view.prefs.cam = v; S.g.camSnap = true; });
    S.clock = el('span');
    const lapJump = dir => { const now = (S.T - S.t0) / 1000, starts = [0, ...S.meta.laps.map(x => x.t)]; const t = dir > 0 ? starts.find(x => x > now + 0.5) : starts.filter(x => x < now - 2).pop(); seek(S, S.t0 + (t ?? (dir > 0 ? S.end - S.t0 : 0) / 1000) * 1000); };
    l.append(S.playBtn, btn('⏮ Runde', () => lapJump(-1)), btn('Runde ⏭', () => lapJump(1)), speed, S.camSel, btn('◆ Kamerapunkt (K)', () => addKey(S)), btn('Punkte löschen', () => { S.keys = []; saveKeys(S); }), S.pathBtn, btn('⏺ Ansicht aufnehmen', b => video(S, b)), btn('✕ Beenden', () => { window.app.endGame(); window.app.ui.render(); showList(); }), S.clock);
    bar.append(tl, l, el('small', {}, 'P Pause · ←/→ 5 s · Tab anderes Auto · H alles ausblenden · Freie Kamera: WASD, Q/E, Shift, Maus ziehen, Mausrad'));
    S.bar = bar; document.body.append(bar); marks(S);
  }
  function marks(S) {
    const dur = (S.end - S.t0) / 1000 || 1, mk = (t, cls) => { const i = el('i', { className: cls }); i.style.left = clamp(t / dur, 0, 1) * 100 + '%'; return i; };
    S.marks.replaceChildren(...S.meta.laps.map(l => mk(l.t, '')), ...S.keys.map(k => mk(k.t, 'k')));
  }
  function updateBar(S) {
    if (S.camSel.value !== S.view.prefs.cam) S.camSel.value = S.view.prefs.cam; // Taste C
    const t = (S.T - S.t0) / 1000; S.range.value = S.T - S.t0; S.clock.textContent = `${mmss(t)} / ${mmss((S.end - S.t0) / 1000)}`;
    if (skate()) return;
    const f = S.g.focus(), row = f && S.g.order.find(r => r[0] === f.id), lap = row?.[7] != null && S.T >= row[7] ? (S.T - row[7]) / 1000 : 0;
    $('time').textContent = `${Math.floor(lap / 60)}:${(lap % 60).toFixed(1).padStart(4, '0')}`;
  }
  function cleanup(S) {
    if (R !== S) return; R = null;
    S.recorder?.stop(); S.unhook?.(); S.bar.remove(); document.body.classList.remove('rfr-on', 'nohud');
    import(location.origin + '/js/audio.js').then(m => m.audio.suspend(false));
  }
})();

// Pingu Client: eigene, schwache Gegner im Training. Sie laufen nur in deinem Browser, der Server bleibt unverändert.
(() => {
  'use strict';
  const COUNT = 5, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let lib, loading = false;
  function remove(g) {
    for (const e of g.pinguBots || []) { e.sound?.stop(); g.scene.remove(e.model.group); g.cars.delete(e.id); }
    g.pinguBots = null;
  }
  function spawn(g) {
    const { P, AI } = lib, me = g.me, colors = ['#1d6fd8', '#2fa84f', '#f08a1d', '#8a3fd1', '#d8d8d8'];
    g.pinguBots = colors.slice(0, COUNT).map((color, k) => {
      const id = 9000 + k, s = me.st.s + 14 * (k + 1), lat = (k % 2 ? 1 : -1) * 2, at = g.tr.at(s, lat);
      g.addCar({ id, name: 'Dummi ' + (k + 1), number: 40 + k, vid: me.vid, color, color2: '#ffffff', ads: {}, setup: {}, st: [id, at.x, at.z, at.h, 0, 0, 0, 0, 0, 0, 1, 900, me.st.prog + 14 * (k + 1), 0, 1] });
      const e = g.cars.get(id); P.placeAt(e.st, g.tr, s, lat); e.brain = AI.newBrain(); e.inp = {};
      return e;
    });
  }
  function drive(g, level, dt) {
    const { P, AI } = lib, tr = g.tr, wet = g.m.wet, list = [...g.cars.values()].map(e => e.st);
    for (const e of g.pinguBots) {
      const c = e.st, stuck = AI.drive(c, e.brain, tr, list, 1, wet, dt, e.inp);
      // nur "level" des möglichen Tempos: etwas vorausschauen, sonst Gas weg oder bremsen
      const top = Math.max(8, AI.speedProfile(tr, c.spec, wet)[Math.floor((c.s + c.vx * 0.8) / tr.ds) % tr.n] * level);
      if (c.vx > top) { e.inp.thr = 0; e.inp.brk = clamp((c.vx - top) * 0.3, 0, 1); }
      P.step(c, e.inp, tr, dt, { wet, assist: 2 });
      for (const o of list) if (o !== c) P.collide(c, o === g.me.st ? { ...o } : o); // dein Auto verschiebt das Spiel selbst
      if (stuck) { P.placeAt(c, tr, c.s, tr.at(c.s, 0).line); e.brain = AI.newBrain(); c.vx = 8; }
      e.rpm = c.rpm;
    }
  }
  function hook(app, g) {
    g.pinguHooked = true;
    const frame = g.frame.bind(g);
    let last = performance.now(), acc = 0;
    g.frame = t => {
      const now = performance.now(), cfg = window.rfrMods.cfg; acc += Math.min(0.1, (now - last) / 1000); last = now;
      try {
        if (!cfg.easy) { if (g.pinguBots) remove(g); acc = 0; }
        else {
          if (!g.pinguBots) spawn(g);
          for (; acc >= lib.P.DT; acc -= lib.P.DT) drive(g, cfg.botLevel / 100, lib.P.DT);
        }
      } catch (e) { console.warn('Gegner', e); window.rfrMods.cfg.easy = false; app.ui.toast('Gegner gehen nicht: ' + e.message); }
      frame(t);
    };
  }
  setInterval(() => {
    const app = window.app, g = app?.game;
    // nur im eigenen Training (nicht im Replay, nicht in Rennen)
    if (!/Ring Frei/.test(document.title) || !window.rfrMods?.cfg.easy || !g?.ready || g.pinguHooked || g.m.mode !== 'training' || !g.me) return;
    if (lib) return hook(app, g);
    if (loading) return;
    loading = true;
    Promise.all(['/shared/physics.js', '/shared/ai.js'].map(p => import(location.origin + p)))
      .then(([P, AI]) => { lib = { P, AI }; }).catch(e => console.warn('Gegner', e)).finally(() => { loading = false; });
  }, 500);
})();
}
