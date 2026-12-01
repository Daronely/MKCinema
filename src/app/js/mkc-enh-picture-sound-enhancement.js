
/* 3.5.1 Picture and sound enhancement. Everything is off until it is picked, and every part steps aside on devices
   that can't keep up, so a film never stutters because of it.
   Sound (player › Sound › Equalizer): ten bands from 31 Hz to 16 kHz with presets (More bass, Voices, More treble,
     Warm, Cinema) and your own curve. Browser: Web Audio filters on the same audio graph as Sound modes, so the
     same rules apply (a source must let the browser read its sound; a reconnect only ever follows a tap). MKCinema
     player on Windows and Android, TVs included: mpv's equalizer (apps 1.6.6 / 1.17.21+). Formats sent untouched
     to a receiver skip it, as they skip every sound change.
   Picture (player › Picture):
     FSR              3.5.2: AMD FidelityFX Super Resolution 1 (MIT): edge-aware EASU upscale (up to x2) + RCAS
                      sharpening, on the picture's luma; for live action. Browser: WebGL 2; apps: mpv shader.
     Anime upscaling  Anime4K's neural line-art restore and x2 upscale (MIT, bloc97). Browser: WebGL 2 runs the
                      small model; MKCinema player on Windows runs the bigger one, Android phones the small one.
     Smoother gradients  removes colour banding in skies and dark scenes (browser: a dithered deband pass;
                      apps: mpv's deband).
     Vibrance         lifts dull colours more than rich ones and leaves skin tones alone.
     Smooth motion    apps only: frames are blended to the screen's refresh rate, so slow pans don't judder. It is
                      not frame generation, so films keep their film look.
     HDR look         apps only, and only when an HDR film is converted for a normal screen: Natural, Brighter, Film.
                      An HDR screen gets HDR untouched; TVs always get HDR and Dolby Vision untouched.
   Never on: HDR and Dolby Vision films in the browser (the picture would lose its HDR), TVs (their decoder draws
   straight onto the screen), and anything after the device starts dropping frames. */
const Enh = {
  BANDS: [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000],
  LBL: ['31', '62', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'],
  EQ: {
    flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    bass: [6, 5, 3.5, 1.5, 0, 0, 0, 0, 0, 0],
    voices: [-3, -2.5, -1, 0, 1.5, 3, 4, 3, 1, 0],
    treble: [0, 0, 0, 0, 0, 0, 1, 3, 4.5, 5],
    music: [3, 2.5, 1.5, 0.5, -0.5, 0, 1, 2, 2.5, 2],
    cinema: [4, 3, 1.5, 0, -1, -1, 0, 1.5, 3, 3.5],
  },
  NAMES: [['flat', 'Off'], ['bass', 'More bass'], ['voices', 'Voices'], ['treble', 'More treble'], ['music', 'Music'], ['cinema', 'Cinema']],
  /* ---------- settings ---------- */
  gains() {
    const g = CFG.eqGains;
    if (Array.isArray(g) && g.length === 10) return g.map((x) => Math.max(-12, Math.min(12, Number(x) || 0)));
    return (this.EQ[CFG.eqPreset] || this.EQ.flat).slice();
  },
  preset() { const g = this.gains(); const hit = Object.keys(this.EQ).find((k) => this.EQ[k].every((v, i) => v === g[i])); return hit || 'custom'; },
  eqOn() { return this.gains().some((v) => v !== 0); },
  vibe() { return { light: 1, strong: 2 }[CFG.pxVibe] || 0; },
  deband() { return CFG.pxDeband === true; },
  picOn() { return this.deband() || this.vibe() > 0; },
  hdr() { const s = P.stream; return !!(s && s._tel && s._tel.hdr); },
  caps() { return (typeof NvUp !== 'undefined' && NvUp.caps) || null; },
  native() { return !!(window.MkNative && MkNative.active); },
  fx() { const c = this.caps(); return !!(c && Number(c.fx) >= 1); },
  /* ---------- sound: browser ---------- */
  /* called by DSP.attach between the presence EQ and the compressor */
  wire(ctx, from, to, n) {
    try {
      const pre = ctx.createGain(), b = this.BANDS.map((f, i) => {
        const x = ctx.createBiquadFilter(); x.type = i === 0 ? 'lowshelf' : i === 9 ? 'highshelf' : 'peaking';
        x.frequency.value = f; x.Q.value = 1.41; x.gain.value = 0; return x;
      });
      from.connect(pre); pre.connect(b[0]); for (let i = 0; i < 9; i++) b[i].connect(b[i + 1]); b[9].connect(to);
      n.eqf = { pre, b };
    } catch (e) { try { from.connect(to); } catch (e2) { /* the graph stays as it was */ } }
  },
  apply(t) {
    const n = typeof DSP !== 'undefined' && DSP.n, ctx = DSP.ctx; if (!n || !n.eqf || !ctx) return;
    if (t == null) t = ctx.currentTime;
    const g = this.gains(), top = Math.max(0, ...g), k = 0.06;
    n.eqf.b.forEach((x, i) => { x.gain.cancelScheduledValues(t); x.gain.setTargetAtTime(g[i], t, k); });
    // head-room for boosts, so loud scenes don't clip
    n.eqf.pre.gain.cancelScheduledValues(t); n.eqf.pre.gain.setTargetAtTime(Math.pow(10, (-0.6 * top) / 20), t, k);
  },
  /* the graph is live, or can start now, or the stream must reconnect once (the same safe path Sound modes use) */
  async start() {
    if (this.native()) { this.nativeSound(); return; }
    if (typeof SoundModes === 'undefined') return;
    SoundModes.wake();
    if (SoundModes.tryNow()) { this.apply(); return; }
    if (!this.eqOn()) return;
    if (DSP.clean()) { setTimeout(() => { if (SoundModes.tryNow()) this.apply(); else toast('Tap the preset once more to start it', 'info', 2600, 'eqst'); this.redraw(); }, 350); return; }
    const s = P.stream;
    if (!s || !s.url || s._local || P.hls || SoundModes.bad.has(SoundModes.host(s))) { toast('This source doesn’t let the equalizer change its sound. Another source will.', 'err', 4200, 'eqst'); return; }
    SoundModes.need = true; await DSP.prepare(s);
    if (P.stream !== s) return;
    if (s._cors === 'none') { SoundModes.bad.add(SoundModes.host(s)); toast('This source doesn’t let the equalizer change its sound. Another source will.', 'err', 4200, 'eqst'); this.redraw(); return; }
    SoundModes.pending = s; toast('Starting the equalizer…', 'info', 2200, 'eqst');
    SoundModes.watch(s); playStream(P.ctx, s, { startAt: pNow() });
  },
  setGains(g, quiet) {
    const flat = g.every((v) => v === 0), hit = Object.keys(this.EQ).find((k) => this.EQ[k].every((v, i) => v === g[i]));
    if (hit) { setCfg('eqPreset', hit); setCfg('eqGains', null); } else setCfg('eqGains', g.slice());
    if (DSP.n && DSP.n.eqf) this.apply(); else if (!quiet || !flat) this.start();
    if (this.native()) this.nativeSound();
  },
  pick(k) {
    if (!this.EQ[k]) return;
    setCfg('eqGains', null); setCfg('eqPreset', k);
    if (this.native()) this.nativeSound(); else if (DSP.n && DSP.n.eqf) this.apply(); else if (k !== 'flat') this.start();
    toast(k === 'flat' ? 'Equalizer off' : `Equalizer: ${(this.NAMES.find((x) => x[0] === k) || ['', ''])[1]}`, 'info', 1200, 'eqst');
    this.redraw();
  },
  /* ---------- sound: MKCinema player ---------- */
  nativeSound() {
    if (!this.native() || !this.fx()) return;
    MkNative.cmd('aeq', JSON.stringify({ g: this.gains() })).catch(() => {});
  },
  /* ---------- sound: menu ---------- */
  eqHtml() {
    if (!P.stream || (typeof TvPlayer !== 'undefined' && TvPlayer.cur)) return '';
    if (this.native() && !this.fx()) return '';
    const cur = this.preset(), g = this.gains(), bands = !PX_TV;
    const chips = this.NAMES.map(([k, l]) => `<button type="button" role="radio" aria-checked="${cur === k}" class="${cur === k ? 'on' : ''}" data-nav data-eqp="${k}">${esc(l)}</button>`).join('')
        ;
    const cols = bands ? `<div class="eq-bands" role="group" aria-label="Equalizer bands">${g.map((v, i) => `<label class="eq-b"><output class="tnum">${v > 0 ? '+' : ''}${Math.round(v)}</output><input type="range" min="-12" max="12" step="1" value="${v}" data-eqb="${i}" aria-label="${esc(this.LBL[i])} Hz"><span>${esc(this.LBL[i])}</span></label>`).join('')}</div>` : '';
    const st = !this.native() && typeof SoundModes !== 'undefined' && this.eqOn() && !SoundModes.live() ? '<p class="px-note eq-note">Starts when you pick a preset.</p>' : '';
    return `<div class="snd-h">Equalizer</div><div class="eq-box"><div class="seg-row eq-pre" role="radiogroup" aria-label="Equalizer">${chips}</div>${cols}${st}</div>`;
  },
  eqBind(m) {
    $$('[data-eqp]', m).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); this.pick(b.dataset.eqp); }));
    $$('[data-eqb]', m).forEach((r) => {
      r.addEventListener('input', () => {
        const g = this.gains(); g[Number(r.dataset.eqb)] = Number(r.value);
        const o = r.previousElementSibling; if (o) o.textContent = `${r.value > 0 ? '+' : ''}${r.value}`;
        this.setGains(g, true);
        $$('[data-eqp]', m).forEach((b) => { const on = b.dataset.eqp === this.preset(); b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
      });
    });
  },
  redraw() { const m = $('#optMenu'); if (m && !m.hidden && typeof PxMenu !== 'undefined' && PxMenu.tab === 'audio') renderOptMenu(); },
  /* ---------- picture: browser (runs inside Sharp upscaling's WebGL canvas) ---------- */
  PRE: `precision highp float;varying vec2 uv;uniform sampler2D t;uniform vec2 px;uniform float db,vb,seed;
    float rnd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+seed)*43758.5453);}
    void main(){
      vec3 c=texture2D(t,uv).rgb;
      if(db>0.5){
        for(int i=0;i<2;i++){
          float fi=float(i),r=(i==0?7.0:16.0)*(0.5+0.5*rnd(uv+fi)),a=6.2831*rnd(uv*1.7+fi*3.1);
          vec2 o=vec2(cos(a),sin(a))*r*px,q=vec2(-o.y,o.x);
          vec3 s=(texture2D(t,uv+o).rgb+texture2D(t,uv-o).rgb+texture2D(t,uv+q).rgb+texture2D(t,uv-q).rgb)*0.25;
          vec3 d=abs(s-c);if(max(d.r,max(d.g,d.b))<0.0125)c=s;
        }
        c+=(rnd(uv*3.3+seed)-0.5)/255.0;
      }
      if(vb>0.0){
        float l=dot(c,vec3(0.2126,0.7152,0.0722)),mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b)),sat=mx-mn;
        float h=(c.g-c.b)/max(sat,1e-4),skin=step(c.b,c.g)*step(c.g,c.r)*smoothstep(0.1,0.3,h)*smoothstep(0.8,0.5,h);
        c=mix(vec3(l),c,1.0+vb*(1.0-sat)*(1.0-0.75*skin));
      }
      gl_FragColor=vec4(clamp(c,0.0,1.0),1.0);}`,
  pg: null, pt: null, pf: null, pw: 0, ph: 0,
  /* smoother gradients and vibrance at the video's own size; returns the texture to carry on with */
  pre(gl, up, src, w, h) {
    try {
      if (!this.pg) {
        const sh = (type, s) => { const x = gl.createShader(type); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
        const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 uv;void main(){uv=p*0.5+0.5;gl_Position=vec4(p,0.0,1.0);}')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, this.PRE));
        gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
        this.pg = p; this.pt = up.mkTex(); this.pf = gl.createFramebuffer();
      }
      if (this.pw !== w || this.ph !== h) {
        gl.bindTexture(gl.TEXTURE_2D, this.pt); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.pf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.pt, 0);
        this.pw = w; this.ph = h;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.pf); gl.viewport(0, 0, w, h); gl.useProgram(this.pg);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src);
      const u = (k) => gl.getUniformLocation(this.pg, k);
      gl.uniform1i(u('t'), 0); gl.uniform2f(u('px'), 1 / w, 1 / h); gl.uniform1f(u('db'), this.deband() ? 1 : 0);
      gl.uniform1f(u('vb'), [0, 0.22, 0.45][this.vibe()]); gl.uniform1f(u('seed'), (video.currentTime * 7.31) % 1);
      up.quad(); return this.pt;
    } catch (e) { MKLog.add('error', `enhance: ${e.message}`); setCfg('pxDeband', false); setCfg('pxVibe', 'off'); return src; }
  },
  /* ---------- Anime4K in WebGL 2: a small runner for mpv user shaders (//!HOOK MAIN only) ---------- */
  A4K: ['Anime4K_Clamp_Highlights.glsl', 'Anime4K_Restore_CNN_S.glsl', 'Anime4K_Upscale_CNN_x2_S.glsl'],
  FSR: ['mk-fsr-web.glsl'],   // 3.5.2: AMD FidelityFX Super Resolution 1 (MIT), luma EASU + RCAS
  ak: null, akErr: '', akLoad: null, chs: {}, chErr: {}, chLoad: {},
  animeOk(k = 'anime') {
    if (k === 'anime' ? this.akErr : this.chErr[k]) return false;
    if (typeof PxUp === 'undefined' || !PxUp.gl || !(window.WebGL2RenderingContext && PxUp.gl instanceof WebGL2RenderingContext)) return false;
    if (navigator.deviceMemory && navigator.deviceMemory < 3) return false;
    return !!(PxUp.gl.getExtension('EXT_color_buffer_float') || PxUp.gl.getExtension('EXT_color_buffer_half_float'));
  },
  /* another chain of mpv MAIN-hook shaders, in file order (FSR) */
  chainLoad(k) {
    if (this.chs[k] || this.chLoad[k]) return this.chLoad[k];
    this.chLoad[k] = (async () => {
      try {
        const files = { fsr: ['vendor/fsr/', this.FSR] }[k];
        const srcs = await Promise.all(files[1].map((f) => fetch(files[0] + f).then((r) => { if (!r.ok) throw new Error(`${f} ${r.status}`); return r.text(); })));
        const passes = [];
        srcs.forEach((x) => x.split(/(?=^\/\/!DESC)/m).forEach((blk) => { if ((blk.match(/^\/\/!HOOK (\w+)/m) || [])[1] === 'MAIN') passes.push(this.parse(blk)); }));
        this.chs[k] = { passes, prog: [], tex: [], fb: [], size: [] };
      } catch (e) { this.chErr[k] = e.message; MKLog.add('error', `${k} upscaling: ${e.message}`); }
    })();
    return this.chLoad[k];
  },
  async animeLoad(k = 'anime') {
    if (k !== 'anime') return this.chainLoad(k);
    if (this.ak || this.akLoad) return this.akLoad;
    this.akLoad = (async () => {
      try {
        const srcs = await Promise.all(this.A4K.map((f) => fetch(`vendor/anime4k/${f}`).then((r) => { if (!r.ok) throw new Error(`${f} ${r.status}`); return r.text(); })));
        const passes = [];
        // MAIN passes in file order, then PREKERNEL ones (Clamp_Highlights' de-ring runs on the upscaled picture)
        srcs.forEach((s) => s.split(/(?=^\/\/!DESC)/m).forEach((blk) => { const h = (blk.match(/^\/\/!HOOK (\w+)/m) || [])[1]; if (h === 'MAIN' || h === 'PREKERNEL') passes.push(Object.assign(this.parse(blk), { pre: h === 'PREKERNEL' })); }));
        passes.sort((x, y) => (x.pre ? 1 : 0) - (y.pre ? 1 : 0));
        this.ak = { passes, prog: [], tex: [], fb: [], size: [] };
      } catch (e) { this.akErr = e.message; MKLog.add('error', `anime upscaling: ${e.message}`); }
    })();
    return this.akLoad;
  },
  parse(blk) {
    const d = (k) => { const m = blk.match(new RegExp(`^//!${k} (.+)$`, 'm')); return m ? m[1].trim() : ''; };
    return { bind: [...blk.matchAll(/^\/\/!BIND (\S+)/gm)].map((m) => m[1]), save: d('SAVE') || 'MAIN', w: d('WIDTH'), h: d('HEIGHT'), when: d('WHEN'), comp: Number(d('COMPONENTS')) || 4, body: blk.replace(/^\/\/!.*$/gm, '') };
  },
  /* mpv's reverse-polish size and WHEN expressions */
  rpn(ex, env) {
    if (!ex) return null; const st = [];
    for (const t of ex.split(/\s+/)) {
      if (/^[-\d.]+$/.test(t)) st.push(Number(t));
      else if (/^\w+\.[wh]$/.test(t)) { const [n, k] = t.split('.'); const v = env[n]; st.push(v ? v[k === 'w' ? 0 : 1] : 0); }
      else { const b = st.pop(), a = t === '!' ? 0 : st.pop(); st.push({ '+': a + b, '-': a - b, '*': a * b, '/': a / b, '>': +(a > b), '<': +(a < b), '=': +(a === b), '!': +!b }[t] || 0); }
    }
    return st.pop();
  },
  prog(gl, i, ps) {
    const a = this.ak; if (a.prog[i]) return a.prog[i];
    const names = ps.bind.slice();
    const mac = (n, u) => `#define ${n}_pos v_uv\n#define ${n}_pt (1.0/${u}_size)\n#define ${n}_mul 1.0\n#define ${n}_tex(p) texture(${u}_raw,(p))\n#define ${n}_texOff(o) ${n}_tex(${n}_pos+${n}_pt*vec2(o))\n`;
    // the hooked picture is also there under its own name (MAIN), as in mpv
    let head = names.map((n) => `uniform sampler2D ${n}_raw;uniform vec2 ${n}_size;\n${mac(n, n)}`).join('');
    if (names.includes('HOOKED') && !names.includes('MAIN')) head += `${mac('MAIN', 'HOOKED')}#define MAIN_raw HOOKED_raw\n#define MAIN_size HOOKED_size\n`;
    const fs = `#version 300 es\nprecision highp float;\nin vec2 v_uv;out vec4 o_c;\n${head}${ps.body}\nvoid main(){o_c=hook();}`;
    const vs = '#version 300 es\nin vec2 p;out vec2 v_uv;void main(){v_uv=p*0.5+0.5;gl_Position=vec4(p,0.0,1.0);}';
    const sh = (type, s) => { const x = gl.createShader(type); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    a.prog[i] = { p, names, u: names.map((n) => [gl.getUniformLocation(p, `${n}_raw`), gl.getUniformLocation(p, `${n}_size`)]) };
    return a.prog[i];
  },
  target(gl, i, w, h) {
    const a = this.ak;
    if (!a.tex[i]) { a.tex[i] = gl.createTexture(); a.fb[i] = gl.createFramebuffer(); a.size[i] = [0, 0]; }
    if (a.size[i][0] !== w || a.size[i][1] !== h) {
      gl.bindTexture(gl.TEXTURE_2D, a.tex[i]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
      gl.bindFramebuffer(gl.FRAMEBUFFER, a.fb[i]); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a.tex[i], 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('no float render target');
      a.size[i] = [w, h];
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, a.fb[i]); gl.viewport(0, 0, w, h);
    return a.tex[i];
  },
  FLIP: { bind: ['MAIN'], save: 'MAIN', w: '', h: '', when: '', body: 'vec4 hook(){return MAIN_tex(vec2(MAIN_pos.x,1.0-MAIN_pos.y));}' },
  /* src: the frame (bottom-up, as Sharp upscaling uploads it). Runs the chain top-down like mpv, then flips back.
     Returns {tex, w, h} at twice the size, or null (not ready, or not wanted at this screen size). */
  anime(gl, up, src, w, h, outW, outH, k = 'anime') {
    const ch = k === 'anime' ? this.ak : this.chs[k];
    if (!ch) { this.animeLoad(k).then(() => { if (PxUp.live) PxUp.draw(); }); return null; }
    if (k === 'anime' ? this.akErr : this.chErr[k]) return null;
    const keep = this.ak; this.ak = ch;   // prog() and target() keep their programs and textures per chain
    try {
      const tex = { MAIN: [src, w, h] }, env = () => { const e = { OUTPUT: [outW, outH] }; Object.keys(tex).forEach((k) => { e[k] = [tex[k][1], tex[k][2]]; }); return e; };
      const all = [this.FLIP, ...this.ak.passes, this.FLIP];
      let n = 0;
      all.forEach((ps, i) => {
        if (ps.when && !this.rpn(ps.when, env())) return;
        const e = env(), W = Math.round(this.rpn(ps.w, e) || tex.MAIN[1]), H = Math.round(this.rpn(ps.h, e) || tex.MAIN[2]);
        const pr = this.prog(gl, i, ps);
        const out = this.target(gl, i, W, H);
        gl.useProgram(pr.p);
        pr.names.forEach((nm, j) => { const t = tex[nm === 'HOOKED' ? 'MAIN' : nm]; gl.activeTexture(gl.TEXTURE0 + j); gl.bindTexture(gl.TEXTURE_2D, t[0]); gl.uniform1i(pr.u[j][0], j); gl.uniform2f(pr.u[j][1], t[1], t[2]); });
        up.quad(); tex[ps.save] = [out, W, H]; n++;
      });
      gl.activeTexture(gl.TEXTURE0);
      return n > 2 ? { tex: tex.MAIN[0], w: tex.MAIN[1], h: tex.MAIN[2] } : null;
    } catch (e) { if (k === 'anime') this.akErr = e.message; else this.chErr[k] = e.message; MKLog.add('error', `${k} upscaling: ${e.message}`); return null; } finally { this.ak = keep; }
  },
  /* ---------- picture: MKCinema player ---------- */
  nativePicture() {
    if (!this.native() || !this.fx()) return;
    const c = this.caps(), pic = c && c.up && !PX_TV;
    if (pic) MkNative.cmd('picfx', JSON.stringify({ deband: this.deband(), vibe: this.hdrNative() ? 0 : this.vibe() })).catch(() => {});
    // Smooth motion needs the sound to be resampled: not while formats go to a receiver untouched
    const rx = window.MkAudioRx && MkAudioRx.on && (MkAudioRx.on() || []).length;
    if (pic) MkNative.cmd('motion', CFG.pxMotion === true && !rx && !(typeof PxUp !== 'undefined' && PxUp.blocked) ? '1' : '0').catch(() => {});
    if (pic) MkNative.cmd('tmstyle', ['natural', 'bright', 'film'].includes(CFG.hdrLook) ? CFG.hdrLook : 'natural').catch(() => {});
  },
  hdrNative() { const st = (window.MkNative && MkNative.st) || {}; return /pq|hlg/i.test(String(st.gamma || '')) || this.hdr(); },
  /* ---------- picture: menu ---------- */
  picHtml() {
    if (PX_TV) return '';
    const nat = this.native(), c = this.caps();
    if (nat && !(this.fx() && c && c.up)) return '';
    const seg = (key, opts, cur) => `<div class="seg-row">${opts.map(([k, l]) => `<button type="button" class="${cur === k ? 'on' : ''}" data-enh="${key}" data-v="${k}">${esc(l)}</button>`).join('')}</div>`;
    let h = `<h5>Smoother gradients</h5>${seg('pxDeband', [['off', 'Off'], ['on', 'On']], this.deband() ? 'on' : 'off')}`;
    h += `<h5>Vibrance</h5>${seg('pxVibe', [['off', 'Off'], ['light', 'Low'], ['strong', 'High']], CFG.pxVibe === 'light' || CFG.pxVibe === 'strong' ? CFG.pxVibe : 'off')}`;
    if (nat) {
      h += `<h5>Smooth motion</h5>${seg('pxMotion', [['off', 'Off'], ['on', 'On']], CFG.pxMotion === true ? 'on' : 'off')}`;
      h += `<h5>HDR look</h5>${seg('hdrLook', [['natural', 'Natural'], ['bright', 'Brighter'], ['film', 'Cinematic']], ['bright', 'film'].includes(CFG.hdrLook) ? CFG.hdrLook : 'natural')}`;
    }
    return `${h}<p class="pxup-note enh-note">${esc(this.status())}</p>`;
  },
  status() {
    const nat = this.native();
    if (typeof PxUp !== 'undefined' && PxUp.blocked) return 'Switched off for now: this device was dropping frames.';
    if (!nat && this.hdr() && (this.picOn() || (typeof PxUp !== 'undefined' && PxUp.mode() !== 'off'))) return 'HDR films play untouched, so they keep their HDR.';
    if (nat) {
      if (this.hdrNative() && this.vibe()) return 'Vibrance waits for normal films: HDR keeps its own colour. HDR look applies when an HDR film is converted for this screen.';
      return CFG.pxMotion === true ? 'Smooth motion blends frames to your screen’s refresh rate. HDR look applies when an HDR film is converted for this screen.' : 'HDR look applies when an HDR film is converted for this screen. HDR screens get HDR untouched.';
    }
    if (typeof PxUp !== 'undefined' && PxUp.why === 'cors' && this.picOn()) return 'This source does not let the browser process its picture, so it plays as it is.';
    return this.picOn() ? 'On: done on this device’s graphics chip.' : 'Gradients and colour are as the film was made.';
  },
  picBind(m) {
    $$('[data-enh]', m).forEach((b) => b.addEventListener('click', async (e) => {
      e.stopPropagation();
      const k = b.dataset.enh, v = b.dataset.v;
      if (typeof PxUp !== 'undefined') PxUp.blocked = false;
      setCfg(k, k === 'pxDeband' || k === 'pxMotion' ? v === 'on' : v);
      if (this.native()) this.nativePicture();
      else if ((k === 'pxDeband' || k === 'pxVibe') && typeof PxUp !== 'undefined') await PxUp.set(PxUp.mode(), true);
      renderOptMenu();
    }));
  },
  /* Settings › Playback rows (next to Sharp upscaling) */
  rows() {
    if (IS_TV) return [];
    const r = [
      { key: 'pxDeband', label: 'Smoother gradients', help: 'Removes the colour banding you see in skies, fog and dark scenes. Done on this device’s graphics chip; it turns itself off if frames start dropping.', type: 'toggle', get: () => this.deband(), set: (v) => { setCfg('pxDeband', !!v); this.nativePicture(); } },
      { key: 'pxVibe', label: 'Vibrance', help: 'Lifts dull colours more than rich ones and leaves skin tones alone. Normal films only: HDR films keep their own colour.', type: 'seg', options: [['off', 'Off'], ['light', 'Low'], ['strong', 'High']], get: () => (CFG.pxVibe === 'light' || CFG.pxVibe === 'strong' ? CFG.pxVibe : 'off'), set: (v) => { setCfg('pxVibe', v); this.nativePicture(); } },
    ];
    if (window.MkNative && MkNative.bridge && MkNative.bridge()) {
      r.push({ key: 'pxMotion', label: 'Smooth motion', help: 'In the MKCinema player on Windows and Android: frames are blended to your screen’s refresh rate, so slow pans don’t judder. It doesn’t invent frames, so films keep their film look.', type: 'toggle', get: () => CFG.pxMotion === true, set: (v) => { setCfg('pxMotion', !!v); this.nativePicture(); } });
      r.push({ key: 'hdrLook', label: 'HDR look', help: 'How HDR films look when they are converted for a normal screen. HDR screens and TVs get HDR and Dolby Vision untouched.', type: 'seg', options: [['natural', 'Natural'], ['bright', 'Brighter'], ['film', 'Cinematic']], get: () => (['bright', 'film'].includes(CFG.hdrLook) ? CFG.hdrLook : 'natural'), set: (v) => { setCfg('hdrLook', v); this.nativePicture(); } });
    }
    return r;
  },
};
window.MkEnh = Enh;
CFG_HOOKS.push((k) => { if ((k === 'pxDeband' || k === 'pxVibe') && typeof PxUp !== 'undefined') PxUp.eval(); });
