/* 3.12.1 older TV WebViews (before Chrome 88): their CSS lacks inset, :is()/:where(), padding-inline and friends, so
   every panel (details, settings, sources, the walkthrough...) was drawn far below the screen and the remote moved an
   invisible highlight. Only on those engines, the page's own CSS is rewritten into the older spelling as it arrives.
   Written for Chrome 63+ (no newer syntax). Rollback: localStorage mkc:owvOff=1 or ?owvOff=1 */
(function () {
  try {
    if (!window.CSS || !CSS.supports || CSS.supports('inset', '0')) return; // Chrome 87+, Safari 14.1+, Firefox 66+
    if (/[?&]owvOff=1\b/.test(location.search) || localStorage.getItem('mkc:owvOff') === '1') return;
  } catch (e) { return; }
  var de = document.documentElement; de.classList.add('mk-owv');
  var fv = true; try { document.querySelector(':focus-visible'); } catch (e) { fv = false; } // Chrome 86
  var isSel = true; try { document.querySelector(':is(a)'); } catch (e) { isSel = false; } // Chrome 88
  var any = true; try { document.querySelector(':-webkit-any(a)'); } catch (e) { any = false; }
  // split "a calc(b + c) d" on top-level spaces
  function parts(v) { var out = [], d = 0, cur = ''; for (var i = 0; i < v.length; i++) { var c = v[i]; if (c === '(') d++; else if (c === ')') d--; if (/\s/.test(c) && !d) { if (cur) out.push(cur); cur = ''; } else cur += c; } if (cur) out.push(cur); return out; }
  function box(v, imp) { var p = parts(v), t = p[0], r = p[1] || t, b = p[2] || t, l = p[3] || r; return 'top:' + t + imp + ';right:' + r + imp + ';bottom:' + b + imp + ';left:' + l + imp; }
  function pair(names, v, imp) { var p = parts(v), a = p[0], b = p[1] || a; return names[0] + ':' + a + imp + ';' + names[1] + ':' + b + imp; }
  var MAP = {
    'inset': function (v, i) { return box(v, i); },
    'inset-inline': function (v, i) { return pair(['left', 'right'], v, i); },
    'inset-block': function (v, i) { return pair(['top', 'bottom'], v, i); },
    'padding-inline': function (v, i) { return pair(['padding-inline-start', 'padding-inline-end'], v, i); },
    'margin-inline': function (v, i) { return pair(['margin-inline-start', 'margin-inline-end'], v, i); },
    'padding-block': function (v, i) { return pair(['padding-block-start', 'padding-block-end'], v, i); },
    'margin-block': function (v, i) { return pair(['margin-block-start', 'margin-block-end'], v, i); }
  };
  // a declaration: start of block/after ; or {, property name, value up to ; } or end
  var DECL = /(^|[{;\s])(inset|inset-inline|inset-block|padding-inline|margin-inline|padding-block|margin-block)\s*:\s*([^;{}]+?)\s*(!important)?\s*(?=[;}]|$)/g;
  function decls(css) { return css.replace(DECL, function (m, pre, prop, val, imp) { return pre + MAP[prop](val, imp ? '!important' : ''); }); }
  function sels(css) {
    if (!isSel && any) css = css.replace(/:(is|where)\(/g, ':-webkit-any(');
    if (!fv) css = css.replace(/:focus-visible/g, ':focus'); // TVs are driven by keys: :focus is the same thing there
    return css;
  }
  // aspect-ratio (Chrome 88) and flex gap (Chrome 84) cannot be spelled the old way: their rules are noted here and
  // applied after layout (below)
  var RATIOS = [], GAPS = [], seenR = {}, seenG = {};
  function note(css) {
    if (!/aspect-ratio|gap/.test(css)) return;
    var media = [], i = 0, n = css.length;
    while (i < n) {
      var o = css.indexOf('{', i), c = css.indexOf('}', i);
      if (c !== -1 && (o === -1 || c < o)) { media.pop(); i = c + 1; continue; }
      if (o === -1) break;
      var pre = css.slice(i, o).replace(/\/\*[\s\S]*?\*\//g, '').trim();
      if (pre.charAt(0) === '@') { media.push(/^@media/.test(pre) ? pre.slice(6).trim() : '@'); i = o + 1; continue; }
      var e = css.indexOf('}', o); if (e === -1) break;
      var body = css.slice(o + 1, e); i = e + 1;
      if (media.indexOf('@') !== -1) continue;
      var mq = media.join(') and (') ? media.map(function (m) { return '(' + m + ')'; }).join(' and ') : '';
      var ar = body.match(/(?:^|;)\s*aspect-ratio\s*:\s*([\d.]+)\s*(?:\/\s*([\d.]+))?/);
      if (ar && pre && !seenR[pre + mq]) { seenR[pre + mq] = 1; RATIOS.push([pre, +ar[1] / (+ar[2] || 1), mq]); }
      if (needGap) {
        var g = body.match(/(?:^|;)\s*gap\s*:\s*([^;!]+)/), rg = body.match(/(?:^|;)\s*row-gap\s*:\s*([^;!]+)/), cg = body.match(/(?:^|;)\s*column-gap\s*:\s*([^;!]+)/);
        if ((g || rg || cg) && pre && !seenG[pre + mq]) { var gp = g ? parts(g[1].trim()) : []; var row = rg ? rg[1].trim() : gp[0], col = cg ? cg[1].trim() : (gp[1] || gp[0]); if (/^0(px)?$/.test(row || '0') && /^0(px)?$/.test(col || '0')) continue; seenG[pre + mq] = 1; GAPS.push([pre, row || '0', col || '0', mq]); }
      }
    }
  }
  var needGap = false; // set from a real flex test once the body exists
  function fixCss(css) { try { note(css); } catch (e) { /* layout notes only */ } if (!/inset|-inline|-block|:is\(|:where\(|:focus-visible/.test(css)) return css; return sels(decls(css)); }
  var done = typeof WeakSet === 'function' ? new WeakSet() : null;
  // while the page is still being read, a big <style> can arrive in pieces: rewriting it then could cut it, so those wait
  // for DOMContentLoaded (panels and posters are not shown before that)
  var loading = document.readyState === 'loading';
  function fixStyle(s) { if (loading) return; if (done) { if (done.has(s)) return; done.add(s); } var t = s.textContent; if (!t) return; var n = fixCss(t); if (n !== t) s.textContent = n; }
  function fixAttr(el) { var st = el.getAttribute('style'); if (!st || !/inset|-inline|-block/.test(st)) return; var n = decls(st); if (n !== st) el.setAttribute('style', n); }
  function scan(root) {
    if (root.nodeType !== 1) return;
    if (root.tagName === 'STYLE') { fixStyle(root); return; }
    if (root.hasAttribute('style')) fixAttr(root);
    if (!root.firstElementChild) return;
    var a = root.querySelectorAll('style,[style*="inset"],[style*="-inline"],[style*="-block"]');
    for (var i = 0; i < a.length; i++) { if (a[i].tagName === 'STYLE') fixStyle(a[i]); else fixAttr(a[i]); }
  }
  // the page's style blocks arrive while it is read; panels and posters are added by scripts later
  try {
    new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) { var m = list[i];
        if (m.type === 'attributes') { if (m.target.nodeType === 1) fixAttr(m.target); continue; }
        if (m.target.tagName === 'STYLE') { if (done) done.delete(m.target); fixStyle(m.target); continue; }
        for (var j = 0; j < m.addedNodes.length; j++) scan(m.addedNodes[j]);
      }
    }).observe(de, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
  } catch (e) { /* no observer: the sweep below still runs */ }
  document.addEventListener('DOMContentLoaded', function () { loading = false; scan(de); });
  // ---- layout after the fact: heights from aspect-ratio, flex gaps as margins (like tools/legacy-tv/layout.js) ----
  var sheet = null, gapDone = {}, timer = 0, lastRun = 0;
  function rule(css) { try { if (!sheet) { var st = document.createElement('style'); st.id = 'mk-owv-layout'; done && done.add(st); document.head.appendChild(st); sheet = st.sheet; } sheet.insertRule(css, sheet.cssRules.length); } catch (e) { /* a selector this engine cannot read */ } }
  function gaps() {
    for (var i = 0; i < GAPS.length; i++) {
      var g = GAPS[i], key = g[0] + '|' + g[3]; if (gapDone[key]) continue;
      if (g[3] && !matchMedia(g[3]).matches) continue;
      var el; try { el = document.querySelector(g[0]); } catch (e) { gapDone[key] = 1; continue; }
      if (!el) continue;
      var cs = getComputedStyle(el);
      if (cs.display !== 'flex' && cs.display !== 'inline-flex') { if (cs.display !== 'none') gapDone[key] = 1; continue; }
      gapDone[key] = 1; if (cs.flexDirection === 'row' && cs.flexWrap === 'nowrap') { flexSels.push(g[0]); flexGapOf[g[0]] = g[2]; }
      var dir = cs.flexDirection, wrap = cs.flexWrap !== 'nowrap', sel = g[0].split(','), row = g[1], col = g[2];
      var kids = function (sfx) { return sel.map(function (x) { return x + ' > ' + sfx; }).join(','); };
      var css = wrap ? kids('*') + '{margin-right:' + col + ';margin-bottom:' + row + '}'
        : dir === 'row' ? kids('* + *') + '{margin-left:' + col + '}'
        : dir === 'row-reverse' ? kids('* + *') + '{margin-right:' + col + '}'
        : dir === 'column' ? kids('* + *') + '{margin-top:' + row + '}' : kids('* + *') + '{margin-bottom:' + row + '}';
      rule(g[3] ? '@media ' + g[3] + '{' + css + '}' : css);
    }
  }
  // a gap also separates loose text from an icon ("[icon] Trailer"): the element just before loose text gets the gap as
  // its right margin (the text itself is never touched: app code rewrites it)
  var flexSels = [], flexGapOf = {};
  function wrapText() {
    for (var i = 0; i < flexSels.length; i++) {
      var list; try { list = document.querySelectorAll(flexSels[i]); } catch (e) { continue; }
      var col = flexGapOf[flexSels[i]];
      for (var j = 0; j < list.length; j++) {
        var el = list[j]; if (!el.firstElementChild) continue;
        for (var n = el.firstChild; n; n = n.nextSibling) {
          if (n.nodeType !== 3 || !/\S/.test(n.nodeValue)) continue;
          var prev = n.previousSibling; while (prev && prev.nodeType === 3) prev = prev.previousSibling;
          if (prev && prev.nodeType === 1 && !prev.__mkg) { prev.style.marginRight = col; prev.__mkg = 1; }
        }
      }
    }
  }
  var ringNow = null;
  // outlines only follow rounded corners from Chrome 94: on a rounded button the TV highlight was a square box, so
  // there it is drawn as a ring that follows the corners (same colour and place)
  try {
    var ringSt = document.createElement('style'); ringSt.id = 'mk-owv-ring'; if (done) done.add(ringSt);
    ringSt.textContent = 'html .mk-owv-r.mk-owv-r:not(#mk-owv-x){box-shadow:0 0 0 3px rgba(0,0,0,.55),0 0 0 6px var(--owv-ring,#f2f2f3),0 0 0 12px rgba(0,0,0,.45)!important}';
    (document.head || de).appendChild(ringSt);
    var ringEl = null;
    var unring = function (el) { el.classList.remove('mk-owv-r'); el.style.removeProperty('outline-color'); el.style.removeProperty('--owv-ring'); };
    var ring = function () {
      var a = document.activeElement; if (ringEl && ringEl !== a) { unring(ringEl); ringEl = null; }
      if (!a || a === document.body || !a.classList) return;
      if (a === ringEl) a.style.removeProperty('outline-color'); // read the colour again (the look can change it)
      var cs = getComputedStyle(a); if (cs.outlineStyle === 'none' || !parseFloat(cs.outlineWidth) || parseFloat(cs.borderTopLeftRadius) < 6) { if (a === ringEl) { unring(a); ringEl = null; } return; }
      a.style.setProperty('--owv-ring', cs.outlineColor); a.style.setProperty('outline-color', 'transparent', 'important'); a.classList.add('mk-owv-r'); ringEl = a;
    };
    var later = function () { requestAnimationFrame(ring); setTimeout(ring, 350); };
    ringNow = later; // the first highlight is placed before the page's CSS has been rewritten
    document.addEventListener('focusin', later, true);
    document.addEventListener('focusout', later, true);
  } catch (e) { /* square highlight, as before */ }
  // only boxes that collapsed (no height of their own) get one; read every width first, then write
  function ratios() {
    var todo = [];
    for (var i = 0; i < RATIOS.length; i++) {
      var r = RATIOS[i], list; if (r[2] && !matchMedia(r[2]).matches) continue;
      try { list = document.querySelectorAll(r[0]); } catch (e) { continue; }
      for (var j = 0; j < list.length; j++) {
        var el = list[j], w = el.offsetWidth; if (!w) continue;
        var want = Math.round(w / r[1]); if (el.__mkr === want) continue;
        if (el.__mkr || el.offsetHeight < want * 0.9) todo.push([el, want]);
      }
    }
    for (var k = 0; k < todo.length; k++) { var e2 = todo[k][0]; if (e2.__mkr || !e2.style.height) { e2.style.height = todo[k][1] + 'px'; e2.__mkr = todo[k][1]; } }
  }
  function run() { timer = 0; lastRun = Date.now(); try { if (needGap) { gaps(); wrapText(); } ratios(); } catch (e) { /* layout stays as it was */ } }
  function soon() { if (!timer) timer = setTimeout(run, Math.max(150, 400 - (Date.now() - lastRun))); }
  function startLayout() {
    try { var d = document.createElement('div'); d.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden'; d.appendChild(document.createElement('div')); d.appendChild(document.createElement('div')); document.body.appendChild(d); needGap = d.scrollHeight !== 1; d.parentNode.removeChild(d); } catch (e) { needGap = false; }
    if (needGap) { GAPS.length = 0; seenG = {}; var all = document.querySelectorAll('style'); for (var i = 0; i < all.length; i++) try { note(all[i].textContent || ''); } catch (e) { /* skip */ } }
    run(); if (ringNow) { ringNow(); setTimeout(ringNow, 1500); }
    try { new MutationObserver(function (l) { for (var i = 0; i < l.length; i++) if (l[i].target !== sheet && (l[i].addedNodes.length || l[i].type === 'attributes')) { soon(); return; } }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] }); } catch (e) { /* fine */ }
    addEventListener('resize', soon);
  }
  document.addEventListener('DOMContentLoaded', startLayout);

  // el.style.inset = '0' from scripts
  try {
    var SD = CSSStyleDeclaration.prototype;
    if (!('inset' in SD)) Object.defineProperty(SD, 'inset', { configurable: true, get: function () { return this.top; }, set: function (v) { var p = parts(String(v)); this.top = p[0]; this.right = p[1] || p[0]; this.bottom = p[2] || p[0]; this.left = p[3] || p[1] || p[0]; } });
  } catch (e) { /* fine */ }
  // a silent count of how many TVs need this (Health is defined later)
  var tries = 0; (function count() { try { if (window.Health && Health.add) { var m = navigator.userAgent.match(/Chrome\/(\d+)/); Health.add('note:old_webview:' + (m ? m[1] : '?'), 20); return; } } catch (e) { return; } if (tries++ < 40) setTimeout(count, 1500); })();
})();