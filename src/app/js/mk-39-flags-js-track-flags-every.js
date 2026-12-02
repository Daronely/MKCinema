
/* 3.9 track flags: every audio and subtitle row shows its language's flag, same languages sit together, your language
   first and the rest A to Z. A flag only comes from the track's own language tag or its name; a track without one gets
   a plain globe, never a guessed flag. Nothing about which track plays changes. */
(() => {
  if (typeof P === 'undefined') return;
  /* iso 639-1 | other codes | English name | native names | flag (file in flags/) */
  const T = [["en","eng","English","english","c-us"],["es","spa esp","Spanish","español|espanol|castellano|castilian|latino","es"],["fr","fre fra","French","français|francais","fr"],["de","ger deu","German","deutsch","de"],["it","ita","Italian","italiano","it"],["pt","por","Portuguese","português|portugues","pt"],["ru","rus","Russian","русский","ru"],["ja","jpn jap","Japanese","日本語","ja"],["ko","kor","Korean","한국어","ko"],["zh","chi zho cmn chn","Chinese","中文|普通话|國語|国语|mandarin|cantonese|粵語|粤语","zh"],["ar","ara","Arabic","العربية","ar"],["hi","hin","Hindi","हिन्दी|हिंदी","hi"],["nl","dut nld","Dutch","nederlands|flemish|vlaams","nl"],["pl","pol","Polish","polski","pl"],["tr","tur","Turkish","türkçe|turkce","tr"],["sv","swe","Swedish","svenska","sv"],["no","nor nob nno nb nn","Norwegian","norsk|bokmål|nynorsk","no"],["da","dan","Danish","dansk","da"],["fi","fin","Finnish","suomi","fi"],["el","gre ell","Greek","ελληνικά","el"],["he","heb","Hebrew","עברית","he"],["cs","cze ces","Czech","čeština|cestina","cs"],["hu","hun","Hungarian","magyar","hu"],["ro","rum ron","Romanian","română|romana","ro"],["vi","vie","Vietnamese","tiếng việt","vi"],["th","tha","Thai","ไทย","th"],["id","ind","Indonesian","bahasa indonesia","id"],["ms","may msa zsm","Malay","bahasa melayu|melayu","ms"],["uk","ukr","Ukrainian","українська","uk"],["bg","bul","Bulgarian","български","bg"],["hr","hrv","Croatian","hrvatski","hr"],["sr","srp scc","Serbian","српски|srpski","sr"],["bs","bos","Bosnian","bosanski","bs"],["sk","slo slk","Slovak","slovenčina|slovencina","sk"],["sl","slv","Slovenian","slovenščina|slovenscina|slovene","sl"],["et","est","Estonian","eesti","et"],["lv","lav","Latvian","latviešu","lv"],["lt","lit","Lithuanian","lietuvių","lt"],["is","ice isl","Icelandic","íslenska","is"],["ga","gle","Irish","gaeilge","ga"],["cy","wel cym","Welsh","cymraeg","cy"],["gd","gla","Scottish Gaelic","gàidhlig","gd"],["ca","cat","Catalan","català|catala","ca"],["eu","baq eus","Basque","euskara","eu"],["gl","glg","Galician","galego","gl"],["sq","alb sqi","Albanian","shqip","sq"],["mk","mac mkd","Macedonian","македонски","mk"],["be","bel","Belarusian","беларуская","be"],["ka","geo kat","Georgian","ქართული","ka"],["hy","arm hye","Armenian","հայերեն","hy"],["az","aze","Azerbaijani","azərbaycan","az"],["kk","kaz","Kazakh","қазақ","kk"],["uz","uzb","Uzbek","oʻzbek|o'zbek","uz"],["mn","mon","Mongolian","монгол","mn"],["fa","per fas prs","Persian","فارسی|farsi","fa"],["ur","urd","Urdu","اردو","ur"],["ps","pus","Pashto","پښتو","ps"],["ku","kur kmr","Kurdish","kurdî","ku"],["bn","ben","Bengali","বাংলা|bangla","bn"],["ta","tam","Tamil","தமிழ்","ta"],["te","tel","Telugu","తెలుగు","te"],["ml","mal","Malayalam","മലയാളം","ml"],["kn","kan","Kannada","ಕನ್ನಡ","kn"],["mr","mar","Marathi","मराठी","mr"],["gu","guj","Gujarati","ગુજરાતી","gu"],["pa","pan","Punjabi","ਪੰਜਾਬੀ","pa"],["ne","nep","Nepali","नेपाली","ne"],["si","sin","Sinhala","සිංහල","si"],["my","bur mya","Burmese","မြန်မာ","my"],["km","khm","Khmer","ខ្មែរ","km"],["lo","lao","Lao","ລາວ","lo"],["tl","tgl fil","Filipino","tagalog|pilipino","fil"],["sw","swa swh","Swahili","kiswahili","sw"],["am","amh","Amharic","አማርኛ","am"],["so","som","Somali","soomaali","so"],["ha","hau","Hausa","","ha"],["yo","yor","Yoruba","yorùbá","yo"],["ig","ibo","Igbo","","ig"],["zu","zul","Zulu","isizulu","zu"],["xh","xho","Xhosa","isixhosa","xh"],["af","afr","Afrikaans","","af"],["mt","mlt","Maltese","malti","mt"],["lb","ltz","Luxembourgish","lëtzebuergesch","lb"],["fo","fao","Faroese","føroyskt","fo"],["tg","tgk","Tajik","тоҷикӣ","tg"],["ky","kir","Kyrgyz","кыргызча","ky"],["tk","tuk","Turkmen","türkmen","tk"],["tt","tat","Tatar","татар","tt"],["yi","yid","Yiddish","ייִדיש","yi"],["la","lat","Latin","latina","la"],["eo","epo","Esperanto","","eo"],["mi","mao mri","Maori","māori","mi"],["sm","smo","Samoan","gagana samoa","sm"],["haw","","Hawaiian","ʻōlelo hawaiʻi","haw"],["jv","jav","Javanese","basa jawa","jv"],["su","sun","Sundanese","basa sunda","su"],["ht","hat","Haitian Creole","kreyòl","ht"],["qu","que","Quechua","runasimi","qu"],["rw","kin","Kinyarwanda","","rw"],["mg","mlg","Malagasy","","mg"],["ceb","","Cebuano","","ceb"],["ug","uig","Uyghur","","ug"],["or","ori","Odia","ଓଡ଼ିଆ|oriya","or"],["as","asm","Assamese","অসমীয়া","as"],["sd","snd","Sindhi","","sd"],["dv","div","Dhivehi","","dv"]];
  const BY = new Map(), NAMES = [], INFO = {};
  T.forEach(([c, alt, name, nat, flag]) => {
    INFO[c] = { name, flag };
    [c, ...alt.split(' ').filter(Boolean)].forEach((k) => BY.set(k, c));
    [name, ...nat.split('|').filter(Boolean)].forEach((n) => NAMES.push([n.toLowerCase(), c]));
  });
  NAMES.sort((a, b) => b[0].length - a[0].length);
  /* language names the app didn't know yet (so "sv" and "swe" both read Swedish and sit in one group); only adds */
  try { if (typeof LANGS === 'object') T.forEach(([c, alt, name]) => [c, ...alt.split(' ')].forEach((k) => { if (k && /^[a-z]{2,3}$/.test(k) && !(k in LANGS)) LANGS[k] = name; }));
    // tags with a region read as one name, so they sort next to their language instead of at the end
    const R = { 'en-us': 'English (US)', 'en-gb': 'English (UK)', 'es-419': 'Spanish (Latin America)', 'es-la': 'Spanish (Latin America)', 'es-mx': 'Spanish (Latin America)', 'es-es': 'Spanish (Spain)', spl: 'Spanish (Latin America)', ea: 'Spanish (Latin America)',
      'pt-br': 'Portuguese (BR)', pb: 'Portuguese (BR)', 'pt-pt': 'Portuguese (Portugal)', 'fr-ca': 'French (Canada)', 'fr-fr': 'French', 'de-de': 'German', 'it-it': 'Italian', 'ja-jp': 'Japanese', 'ko-kr': 'Korean',
      'zh-hans': 'Chinese (Simplified)', 'zh-cn': 'Chinese (Simplified)', chs: 'Chinese (Simplified)', zhs: 'Chinese (Simplified)', 'zh-hant': 'Chinese (Traditional)', 'zh-tw': 'Chinese (Traditional)', cht: 'Chinese (Traditional)', zht: 'Chinese (Traditional)', ze: 'Chinese', zhe: 'Chinese', 'zh-hk': 'Chinese (Hong Kong)', yue: 'Chinese (Cantonese)', 'nl-be': 'Dutch (Flemish)' };
    Object.keys(R).forEach((k) => { if (!(k in LANGS)) LANGS[k] = R[k]; });
  } catch (e) {}

  /* regions: [the tag's region, words in the track's name, flag] per language; the first match wins */
  const REGION = {
    en: [[/^(us|usa)$/, /\bamerican\b|\(us\)/, 'c-us'], [/^(gb|uk)$/, /\bbritish\b|\(uk\)|\(gb\)/, 'c-gb'], [/^au$/, /\baustralian?\b/, 'c-au'], [/^ca$/, /\bcanadian\b/, 'c-ca'], [/^ie$/, /\birish\b/, 'c-ie'], [/^in$/, /\bindian\b/, 'c-in'], [/^nz$/, /new zealand/, 'c-nz'], [/^za$/, /south africa/, 'c-za']],
    es: [[/^(419|la|lat|xl|mx)$/, /latin|latino|latam|lat\.? ?am|hispano|mexic|\(la\)|\(lat\)/, 'c-mx'], [/^es$/, /castil|castellano|spain|españa|espana|european|\(es\)|\(eu\)/, 'es']],
    pt: [[/^br$/, /brazil|brasil|\(br\)|\bpt-?br\b/, 'c-br'], [/^pt$/, /portugal|european|\(pt\)|\bpt-?pt\b/, 'c-pt']],
    fr: [[/^ca$/, /canad|qu[ée]b|\bvfq\b|\(ca\)/, 'c-ca'], [/^be$/, /belg/, 'c-be'], [/^ch$/, /swiss|suisse/, 'c-ch'], [/^fr$/, /\bvff\b|\bvf2\b|\(fr\)/, 'fr']],
    zh: [[/^(hk|mo|yue)$/, /cantonese|粵|粤|廣東|广东|hong ?kong|\(hk\)/, 'c-hk'], [/^(tw|hant)$/, /traditional|繁|taiwan|\bcht\b|\(tw\)/, 'c-tw'], [/^(cn|sg|hans)$/, /simplified|简|mandarin|\bchs\b|\(cn\)/, 'zh']],
    de: [[/^at$/, /austria|österreich/, 'c-at'], [/^ch$/, /swiss|schweiz/, 'c-ch']],
    nl: [[/^be$/, /flemish|vlaams|belg/, 'c-be']],
  };
  const SPECIAL = { pob: ['pt', 'br'], pb: ['pt', 'br'], 'pt-br': ['pt', 'br'], spl: ['es', 'la'], ea: ['es', 'la'], 'es-la': ['es', 'la'], spn: ['es', 'es'],
    chs: ['zh', 'hans'], zhs: ['zh', 'hans'], cht: ['zh', 'hant'], zht: ['zh', 'hant'], ze: ['zh', ''], zhe: ['zh', ''], yue: ['zh', 'yue'], fil: ['tl', ''], iw: ['he', ''], in: ['id', ''], ji: ['yi', ''], mo: ['ro', ''] };
  const FILES = new Set(["af","am","ar","as","az","be","bg","bn","bs","c-ar","c-at","c-au","c-be","c-br","c-ca","c-ch","c-cl","c-co","c-cu","c-gb","c-hk","c-ie","c-in","c-lu","c-mx","c-nz","c-pe","c-ph","c-pt","c-sg","c-tw","c-us","c-ve","c-za","ca","ceb","cs","cy","da","de","dv","el","eo","es","et","eu","fa","fi","fil","fo","fr","ga","gd","gl","gu","ha","haw","he","hi","hr","ht","hu","hy","id","ig","is","it","ja","jv","ka","kk","km","kn","ko","ku","ky","la","lb","lo","lt","lv","mg","mi","mk","ml","mn","mr","ms","mt","my","ne","nl","no","or","pa","pl","ps","pt","qu","ro","ru","rw","sd","si","sk","sl","sm","so","sq","sr","su","sv","sw","ta","te","tg","th","tk","tr","tt","ug","uk","ur","uz","vi","xh","yi","yo","zh","zu"]);
  const UNK = /^(und|unk|unknown|mis|mul|zxx|qaa|xx|none|n\/a|other|-)?$/i;

  /* { base, flag, name } for a track, or null when nothing says its language */
  const info = (tag, text) => {
    let t = String(tag || '').trim().toLowerCase().replace(/_/g, '-'), base = '', reg = '';
    const words = String(text || '').toLowerCase();
    if (t && !UNK.test(t)) {
      if (SPECIAL[t]) [base, reg] = SPECIAL[t];
      else {
        const p = t.split('-'); base = BY.get(p[0]) || '';
        reg = p.slice(1).find((x) => /^([a-z]{2}|\d{3}|hans|hant)$/.test(x)) || '';
        if (!base && SPECIAL[p[0]]) [base, reg] = [SPECIAL[p[0]][0], reg || SPECIAL[p[0]][1]];
      }
    }
    if (!base && words) {
      // the track's own name, as "Spanish · 5.1" or a title such as "Español (Latino)"; only its first words count,
      // so "English commentary" never turns a French row English
      const head = words.split(/ · |\s[-|·•]\s|[,;/]/)[0].trim().replace(/[()[\]]/g, ' ').trim();
      for (const [n, c] of NAMES) {
        const at = head.indexOf(n);
        if (at === 0 && (head.length === n.length || /[\s\-(.]/.test(head[n.length] || '') || /[^\x00-\x7f]/.test(n))) { base = c; break; }
      }
      if (!base) { const m = /^\s*\[?([a-z]{2,3})(?:[-_]([a-z]{2}))?\]?(?:\s|$)/i.exec(head); if (m && BY.has(m[1]) && m[1].length === 3) { base = BY.get(m[1]); reg = m[2] || ''; } }
    }
    if (!base || !INFO[base]) return null;
    let flag = INFO[base].flag;
    const rules = REGION[base];
    if (rules) {
      const byTag = reg && rules.find(([r]) => r.test(reg));
      if (byTag) flag = byTag[2];
      else if (reg && /^[a-z]{2}$/.test(reg) && FILES.has(`c-${reg}`)) flag = `c-${reg}`;
      else if (base === 'es' && reg && reg !== 'es') flag = 'c-mx'; // any other American Spanish
      else { const byWord = rules.find(([, w]) => w.test(words)); if (byWord) flag = byWord[2]; }
    } else if (reg && /^[a-z]{2}$/.test(reg) && FILES.has(`c-${reg}`)) flag = `c-${reg}`;
    return { base, flag, name: INFO[base].name };
  };

  const want = (kind) => {
    let w = '';
    try {
      if (kind === 'sub' && CFG.subLang && !/^(off|sub|none|auto)$/i.test(CFG.subLang)) w = CFG.subLang;
      if (!w && typeof window.MkAudioWant === 'function') w = window.MkAudioWant() || '';
      if (!w && CFG.audioOnly && CFG.audioOnly !== 'any') w = CFG.audioOnly;
      if (!w) w = (window.I18N && I18N.code) || navigator.language || 'en';
    } catch (e) { w = 'en'; }
    const i = info(w, ''); return i ? i.base : '';
  };
  /* your language first, then A to Z by language, a track nobody named last; the file's own order inside a language */
  const rank = (a, b, me) => {
    const x = a.f, y = b.f;
    if (!x || !y) return x ? -1 : y ? 1 : a.n - b.n;
    if ((x.base === me) !== (y.base === me)) return x.base === me ? -1 : 1;
    if (x.base !== y.base) return x.name.localeCompare(y.name);
    if (x.flag !== y.flag) return x.flag === INFO[x.base].flag ? -1 : y.flag === INFO[y.base].flag ? 1 : x.flag.localeCompare(y.flag);
    return a.n - b.n;
  };
  const GLOBE = '<svg class="mkf mkf-g" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
  const img = (f) => (f ? `<img class="mkf" src="flags/${f.flag}.svg" alt="" width="18" height="18" decoding="async" draggable="false">` : GLOBE);
  const unesc = (h) => String(h).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();

  /* the language of one audio row, from what the player itself says about that track */
  const audioOf = (attrs, label) => {
    const g = (k) => { const m = new RegExp(`\\b${k}="([^"]*)"`).exec(attrs); return m ? m[1] : null; };
    let tag = '', text = label;
    try {
      const pick = g('data-mkapick'); if (pick != null) tag = pick;
      const i = Number(g('data-avaudio') != null ? g('data-avaudio') : g('data-alang')), how = g('data-avhow') || (g('data-alang') != null ? 'al' : '');
      if (how === 'hls' && P.hls && P.hls.audioTracks && P.hls.audioTracks[i]) { const t = P.hls.audioTracks[i]; tag = t.lang || ''; text = `${t.name || ''} ${label}`; }
      else if (how === 'media' && video.audioTracks && video.audioTracks[i]) { const t = video.audioTracks[i]; tag = t.language || ''; text = `${t.label || ''} ${label}`; }
      else if (how === 'al' && typeof AudioLang !== 'undefined' && P.stream) { const st = AudioLang.info.get(P.stream), t = st && st.tracks && st.tracks.find((x) => x.i === i); if (t && t._lg) { tag = t._lg; text = `${t._tt || ''} ${label}`; } }
    } catch (e) {}
    return info(tag, text);
  };
  /* audio html: flags on every language row, rows that sit together sorted (a row keeps its own track number) */
  const ROW = /<button\b([^>]*\bdata-(?:avaudio|alang|mkapick)="[^"]*"[^>]*)>(\s*<i\b[^>]*><\/i>)([\s\S]*?)<\/button>/g;
  const FIXED = /<button\b([^>]*\bav-fixed\b[^>]*)>(\s*<i\b[^>]*><\/i>)([^<]*)<\/button>/g;
  const audio = (h) => {
    if (typeof h !== 'string' || h.indexOf('mkf') >= 0) return h;
    const me = want('audio'); let n = 0;
    const rows = []; let m; ROW.lastIndex = 0;
    while ((m = ROW.exec(h))) { const [all, attrs, icon, body] = m; if (/data-alang="-1"|data-avaudio="-1"/.test(attrs)) continue; rows.push({ at: m.index, end: m.index + all.length, attrs, icon, body, f: audioOf(attrs, unesc(body)), n: n++ }); }
    if (rows.length) {
      // runs: rows with nothing but spaces between them are one list
      const runs = []; rows.forEach((r, k) => { if (k && !h.slice(rows[k - 1].end, r.at).trim()) runs[runs.length - 1].push(r); else runs.push([r]); });
      let out = '', from = 0;
      runs.forEach((run) => {
        const sorted = run.length > 1 ? [...run].sort((a, b) => rank(a, b, me)) : run;
        out += h.slice(from, run[0].at) + sorted.map((r) => `<button${r.attrs.replace(/\bclass="/, 'class="mkf-row ')}${/\bclass="/.test(r.attrs) ? '' : ' class="mkf-row"'}>${r.icon}${img(r.f)}<span class="mkf-t">${r.body}</span></button>`).join('');
        from = run[run.length - 1].end;
      });
      h = out + h.slice(from);
    }
    // a file with one language: its row gets the flag too, but "This copy's audio" (no language known) stays as it is
    return h.replace(FIXED, (all, attrs, icon, body) => { const f = info('', unesc(body)); return f ? `<button${attrs.replace(/\bclass="/, 'class="mkf-row ')}>${icon}${img(f)}<span class="mkf-t">${body}</span></button>` : all; });
  };

  /* subtitles: the list arrives ranked; it is put in language order (ranking kept inside a language), then flagged */
  const subInfo = (s) => { if (!s) return null; if (s._mkf === undefined) { try { s._mkf = info(s.lang, `${s._label || ''} ${s.label || ''} ${s.name || ''} ${s.title || ''}`); } catch (e) { s._mkf = null; } } return s._mkf; };
  const subSort = (list) => {
    if (!Array.isArray(list)) return list;
    const me = want('sub'); const top = list.slice(0, 200);
    return top.map((e, n) => ({ e, f: subInfo(e[0]), n })).sort((a, b) => rank(a, b, me)).map((x) => x.e);
  };
  const subFlags = (h) => {
    if (typeof h !== 'string') return h;
    h = h.replace(/(<button\b[^>]*\bdata-sub="(\d+)"[^>]*>)(\s*<i\b[^>]*><\/i>)/g, (all, open, i, icon) => { const s = P.subs && P.subs[Number(i)]; return `${open.replace(/\bclass="/, 'class="mkf-row ')}${icon}${img(subInfo(s))}`; });
    // a language's own heading ("Spanish  3") gets the flag of that language's first row
    return h.replace(/(<button\b[^>]*\bdata-avfold="([^"]+)"[^>]*><span>\s*<i\b[^>]*><\/i>)\s*(<span translate="no">)([^<]*)(<\/span>)/g, (all, open, key, sp, name, end) => {
      if (key === '__other') return all;
      const s = (P.subs || []).find((x) => x && langName(x.lang) === unesc(name));
      const f = subInfo(s) || info('', unesc(name));
      return `${open}${img(f)}${sp}${name}${end}`;
    });
  };

  try {
    if (typeof AudioLang !== 'undefined' && AudioLang.tracks) {
      const tr = AudioLang.tracks.bind(AudioLang);
      AudioLang.tracks = function (list) {
        const out = tr(list);
        try { (Array.isArray(out) ? out : []).forEach((t, n) => { const r = Array.isArray(list) ? list[n] : null; if (!r || typeof r !== 'object' || !t) return; const g = r.tags || {}; t._lg = r.language || r.lang || r.language_code || g.language || ''; t._tt = r.title || r.name || g.title || ''; }); } catch (e) {}
        return out;
      };
    }
  } catch (e) {}
  const wrapHtml = (o, k) => { try { if (o && typeof o[k] === 'function') { const f = o[k]; o[k] = function () { const h = f.apply(this, arguments); try { return audio(h); } catch (e) { return h; } }; } } catch (e) {} };
  /* installed after every other player patch has wrapped these, so the flags go on the finished rows */
  const install = () => {
    if (install.done) return; install.done = true;
    if (typeof AvTracks !== 'undefined') wrapHtml(AvTracks, 'html');
    if (typeof AudioLang !== 'undefined') wrapHtml(AudioLang, 'section');
    try {
      if (typeof subRowsHTML === 'function') {
        const f = subRowsHTML;
        // eslint-disable-next-line no-global-assign
        subRowsHTML = function (list) { let h; try { h = f.call(this, subSort(list)); } catch (e) { return f.call(this, list); } try { return subFlags(h); } catch (e) { return h; } };
      }
    } catch (e) {}
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(install, 0)); else setTimeout(install, 0);
  window.MkFlag = { info, img, audio, subSort, subFlags, install };
})();
