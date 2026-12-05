// MKCinema for Mac: the MKCinema web app in its own window, using the WebKit built into macOS.
// Runs with the system's JavaScript for Automation (osascript -l JavaScript), so it needs no compiled code.
ObjC.import('Cocoa');
ObjC.import('WebKit');

// The app opens HOME (its saved sign-in and settings live on that origin). Both of the web app's hosts count as
// MKCinema wherever a page is checked: app.mkcinema.app is the public home, mkcinema.pages.dev serves the apps.
const HOME = 'https://mkcinema.pages.dev/';
const HOST = 'mkcinema.pages.dev';
const HOSTS = [HOST, 'app.mkcinema.app'];
const isAppHost = (h) => HOSTS.indexOf(String(h || '').toLowerCase()) >= 0;
const VERSION = '1.4.0';
// Each launch writes its steps to ~/Library/Logs/MKCinema/launch.log, so a start that fails leaves something readable.
const LOG = $.NSHomeDirectory().js + '/Library/Logs/MKCinema/launch.log';
$.NSFileManager.defaultManager.createDirectoryAtPathWithIntermediateDirectoriesAttributesError(LOG.replace(/\/[^/]+$/, ''), true, $(), null);
$.NSFileManager.defaultManager.removeItemAtPathError(LOG, null);
function logLine(text) {
  try {
    const f = $.NSFileManager.defaultManager;
    if (!f.fileExistsAtPath(LOG)) f.createFileAtPathContentsAttributes(LOG, $(), $());
    const h = $.NSFileHandle.fileHandleForWritingAtPath(LOG);
    if (h.isNil()) return;
    h.seekToEndOfFile;
    h.writeData($(new Date().toISOString() + ' ' + text + '\n').dataUsingEncoding($.NSUTF8StringEncoding));
    h.closeFile;
  } catch (e) { /* logging never stops the app */ }
}
logLine('started ' + VERSION + ' on macOS ' + $.NSProcessInfo.processInfo.operatingSystemVersionString.js);
// MKC_ARCH comes from the launcher (MKCinema.sh): which processor type this run uses, so a slow start can be traced.
(function () { const a = $.NSProcessInfo.processInfo.environment.objectForKey('MKC_ARCH'); logLine('running as ' + (a.isNil() ? 'unknown' : a.js)); })();
// The launch test (.github/workflows/mac-smoke.yml) sets this flag: once the page has loaded, ping the bridge, then quit.
const SELFTEST = $.NSFileManager.defaultManager.fileExistsAtPath($.NSHomeDirectory().js + '/Library/Caches/MKCinema/selftest');
const app = $.NSApplication.sharedApplication;
app.setActivationPolicy($.NSApplicationActivationPolicyRegular);

const res = $.NSBundle.mainBundle.resourcePath.js;
const here = $.NSProcessInfo.processInfo.environment.objectForKey('MKC_RES');
const iconPath = (here.isNil() ? res : here.js) + '/MKCinema.icns';
const icon = $.NSImage.alloc.initWithContentsOfFile(iconPath);
if (!icon.isNil()) app.applicationIconImage = icon;

// Only these kinds of links are handed to other apps: web and mail links, magnet and Stremio links, and the video
// players the web app offers. file:, smb:, afp: and any other scheme are dropped, so a link can never open a file,
// a network share or a program.
const OUTSIDE = ['http', 'https', 'mailto', 'magnet', 'stremio', 'vlc', 'vlc-x-callback', 'iina', 'infuse', 'mpv', 'potplayer', 'outplayer', 'nplayer-http', 'nplayer-https'];
function openOutside(url) {
  const scheme = url.isNil() || url.scheme.isNil() ? '' : url.scheme.js.toLowerCase();
  if (OUTSIDE.indexOf(scheme) < 0) return;
  $.NSWorkspace.sharedWorkspace.openURL(url);
}

// The same address on HOME's host: app.mkcinema.app links open on the app's own origin, where the user is signed in.
function atHome(url) {
  const c = $.NSURLComponents.componentsWithURLResolvingAgainstBaseURL(url, false);
  if (c.isNil()) return url;
  c.scheme = 'https'; c.host = HOST; c.port = $(); c.user = $(); c.password = $();
  return c.URL.isNil() ? url : c.URL;
}

// ---- Torrents on this Mac (window.MKDesktop.p2p) ----
// The engine is the separate mkp2p program in Resources. It only downloads (never uploads or seeds), listens on
// 127.0.0.1 with a random token, and deletes what it downloaded when it stops. It stops when its input closes, which
// also happens when this app quits or crashes. The web app starts it only after the user agrees in Settings.
const fm = $.NSFileManager.defaultManager;
const engineBin = (here.isNil() ? res : here.js) + '/mkp2p';
const hasEngine = fm.isExecutableFileAtPath(engineBin);
let eng = null, engIn = null, engBase = '';

function engineStop() {
  if (engIn) { try { engIn.fileHandleForWriting.closeFile; } catch (e) { /* already closed */ } }
  eng = null; engIn = null; engBase = '';
}

// Starts mkp2p with these arguments and returns [task, input pipe, the address it printed]. With want, the first
// line must be exactly that instead of an address. With Private DNS on, every helper gets the choice in MKC_DNS and
// looks names up over DNS-over-HTTPS too.
function spawnHelper(args, want, dnsCfg, errLog, extraEnv) {
  const t = $.NSTask.alloc.init;
  t.launchPath = engineBin;
  t.arguments = $(args);
  const cfg = dnsCfg || (dnsNow.mode !== 'off' ? dnsNow : null);
  if (cfg || extraEnv) {
    const env = $.NSMutableDictionary.dictionaryWithDictionary($.NSProcessInfo.processInfo.environment);
    if (cfg) env.setObjectForKey($(JSON.stringify(cfg)), $('MKC_DNS'));
    Object.keys(extraEnv || {}).forEach((k) => env.setObjectForKey($(extraEnv[k]), $(k)));
    t.environment = env;
  }
  if (errLog) {
    fm.createFileAtPathContentsAttributes(errLog, $(), $());
    const h = $.NSFileHandle.fileHandleForWritingAtPath(errLog);
    if (!h.isNil()) t.standardError = h;
  }
  const pin = $.NSPipe.pipe, pout = $.NSPipe.pipe;
  t.standardInput = pin;
  t.standardOutput = pout;
  t.launch;
  // the helper prints its address (or "error: ...") as its first line, within a second
  const rd = pout.fileHandleForReading;
  let out = '';
  while (out.indexOf('\n') < 0) {
    const d = rd.availableData;
    if (d.length === 0) break;
    out += $.NSString.alloc.initWithDataEncoding(d, $.NSUTF8StringEncoding).js;
  }
  const line = out.split('\n')[0].trim();
  if (want ? line !== want : line.indexOf('http://127.0.0.1:') !== 0) {
    try { pin.fileHandleForWriting.closeFile; } catch (e) { /* already closed */ }
    throw new Error(line.replace(/^error:\s*/, '') || 'the helper closed');
  }
  return [t, pin, line];
}

function engineStart() {
  if (engBase && eng && eng.running) return engBase;
  engineStop();
  const cache = $.NSHomeDirectory().js + '/Library/Caches/MKCinema';
  fm.createDirectoryAtPathWithIntermediateDirectoriesAttributesError(cache, true, $(), null);
  [eng, engIn, engBase] = spawnHelper(['-dir', cache, '-keep', '2', '-reserve-mb', '1024', '-conns', '50']);
  return engBase;
}

// ---- Pass server (window.MKDesktop.pass) ----
// The same mkp2p program with -pass: a 127.0.0.1 server with a random token that lets MKCinema's own page read
// video hosts that send no CORS header, and open the person's own TV service when it is on plain http:// (browsers
// refuse http:// inside an https page, but may talk to 127.0.0.1). Public hosts only, nothing stored. It is
// started the first time the page asks and stops when the app quits.
let pas = null, pasIn = null, pasBase = '';
function passStop() {
  if (pasIn) { try { pasIn.fileHandleForWriting.closeFile; } catch (e) { /* already closed */ } }
  pas = null; pasIn = null; pasBase = '';
}
function passStart() {
  if (pasBase && pas && pas.running) return pasBase;
  passStop();
  [pas, pasIn, pasBase] = spawnHelper(['-pass']);
  return pasBase;
}

// ---- Your files (window.MKDesktop.lan, 1.4.0) ----
// The same mkp2p program with -lan: reads the person's own films, music and books from folders on this Mac and its
// drives, from network shares (SMB, NFS) and from WebDAV folders, and serves them to MKCinema's own player on
// 127.0.0.1 behind a random token. Folders on this Mac are limited to the ones lanVolumes lists. Started the first
// time the page asks (Settings › Your files), stopped when the app quits.
let lanT = null, lanIn = null, lanBase = '';
function lanStop() {
  if (lanIn) { try { lanIn.fileHandleForWriting.closeFile; } catch (e) { /* already closed */ } }
  lanT = null; lanIn = null; lanBase = '';
}
function lanVolumes() {
  const home = $.NSHomeDirectory().js, out = [];
  [['Movies', 'Movies'], ['Music', 'Music'], ['Downloads', 'Downloads'], ['Documents', 'Documents']].forEach(([d, n]) => {
    const p = home + '/' + d; if (fm.fileExistsAtPath(p)) out.push({ name: n, path: p });
  });
  const vols = fm.contentsOfDirectoryAtPathError('/Volumes', null);
  if (!vols.isNil()) {
    for (let i = 0; i < vols.count; i++) {
      const n = vols.objectAtIndex(i).js, p = '/Volumes/' + n;
      if (n.charAt(0) === '.') continue;
      const dest = fm.destinationOfSymbolicLinkAtPathError(p, null); // the startup disk shows up as a link to /
      if (!dest.isNil() && dest.js === '/') continue;
      out.push({ name: n, path: p, removable: true });
    }
  }
  return out;
}
function lanStart() {
  if (lanBase && lanT && lanT.running) return lanBase;
  lanStop();
  [lanT, lanIn, lanBase] = spawnHelper(['-lan'], null, null, null, { MKC_LAN_ROOTS: lanVolumes().map((v) => v.path).join(':') });
  return lanBase;
}

// ---- Private DNS (window.MKDesktop.dns, 1.3.3) ----
// Settings › Streams & addons › Private DNS. When it is on, the same mkp2p program with -dns runs a small proxy on
// 127.0.0.1 that looks names up over DNS-over-HTTPS (Cloudflare, Quad9, Google or the person's own address) and then
// connects straight to the site; HTTPS stays encrypted end to end. This window's web views use it through
// WKWebsiteDataStore.proxyConfigurations (macOS 14 and later), with failover to a direct connection allowed, so a
// stopped helper never cuts the app off. The choice is read when the app starts; the page offers a restart.
const DNS_FILE = $.NSHomeDirectory().js + '/Library/Application Support/MKCinema/dns.json';
const DNS_MODES = ['off', 'cloudflare', 'quad9', 'google', 'custom'];
function dnsClean(c) {
  c = c || {};
  const mode = DNS_MODES.indexOf(c.mode) >= 0 ? c.mode : 'off';
  const url = String(c.url || '').trim();
  if (mode === 'custom' && !(/^https:\/\/[^\s/@]+(\/[^\s]*)?$/i.test(url) && url.length <= 300)) return null;
  return mode === 'custom' ? { mode, url } : { mode };
}
function dnsLoad() {
  try {
    const t = $.NSString.stringWithContentsOfFileEncodingError(DNS_FILE, $.NSUTF8StringEncoding, null);
    return (!t.isNil() && dnsClean(JSON.parse(t.js))) || { mode: 'off' };
  } catch (e) { return { mode: 'off' }; }
}
function dnsSave(c) {
  const ok = dnsClean(c);
  if (!ok) throw new Error('Type a DNS-over-HTTPS address starting with https://');
  fm.createDirectoryAtPathWithIntermediateDirectoriesAttributesError(DNS_FILE.replace(/\/[^/]+$/, ''), true, $(), null);
  if (!$(JSON.stringify(ok)).writeToFileAtomicallyEncodingError(DNS_FILE, true, $.NSUTF8StringEncoding, null)) throw new Error('could not save');
  return ok;
}
const dnsCan = hasEngine && $.WKWebsiteDataStore.defaultDataStore.respondsToSelector('setProxyConfigurations:');
let dnsNow = { mode: 'off' }, dnsTask = null, dnsIn = null;
// The Network framework calls that build the proxy setting. They are plain C functions reached through
// ObjC.bindFunction, which can take the whole process down if a call doesn't match this macOS, so dnsProbe first runs
// the same source in a separate osascript (killed after 8 s); the app only makes the calls itself when that worked.
// v picks how the C values are handed over (JXA's conversions differ between macOS versions); the probe tries each.
function nwProxy(port, step, ds, v) {
  step('bind');
  ObjC.bindFunction('nw_endpoint_create_host', ['id', ['char *', 'char *']]);
  ObjC.bindFunction('nw_endpoint_create_url', ['id', ['char *']]);
  ObjC.bindFunction('nw_endpoint_get_hostname', ['char *', ['id']]);
  ObjC.bindFunction('nw_endpoint_get_port', ['int', ['id']]);
  if (v === 0) ObjC.bindFunction('nw_proxy_config_create_http_connect', ['id', ['id', 'id']]);
  else ObjC.bindFunction('nw_proxy_config_create_http_connect', ['id', ['id', 'void *']]);
  step('endpoint');
  const ep = v === 2 ? $.nw_endpoint_create_url('http://127.0.0.1:' + port) : $.nw_endpoint_create_host('127.0.0.1', String(port));
  if (!ep || (ep.isNil && ep.isNil())) throw new Error('no endpoint');
  try { step('host ' + $.nw_endpoint_get_hostname(ep) + ' port ' + $.nw_endpoint_get_port(ep)); } catch (e) { step('host ?'); }
  step('config');
  const pc = v === 0 ? $.nw_proxy_config_create_http_connect(ep, $()) : $.nw_proxy_config_create_http_connect(ep, null);
  if (!pc || (pc.isNil && pc.isNil())) throw new Error('no proxy configuration');
  step('failover');
  try { ObjC.bindFunction('nw_proxy_config_set_failover_allowed', ['void', ['id', 'bool']]); $.nw_proxy_config_set_failover_allowed(pc, true); } catch (e) { /* no failover setting */ }
  step('store');
  ds.proxyConfigurations = $([pc]);
  step('set');
}
// Returns the first way (v) that worked in a separate osascript, or -1.
function dnsProbe() {
  for (let v = 0; v < 3; v++) {
    const code = "ObjC.import('Foundation');ObjC.import('WebKit');function step(x){$.NSFileHandle.fileHandleWithStandardOutput.writeData($(x+'\\n').dataUsingEncoding($.NSUTF8StringEncoding))}"
      + nwProxy.toString() + ";try{nwProxy(9,step,$.WKWebsiteDataStore.nonPersistentDataStore," + v + ");step('ok')}catch(e){step('error '+e)}";
    const t = $.NSTask.alloc.init;
    t.launchPath = '/usr/bin/perl';
    t.arguments = $(['-e', 'alarm 8; exec @ARGV', '/usr/bin/osascript', '-l', 'JavaScript', '-e', code]);
    const pout = $.NSPipe.pipe;
    t.standardOutput = pout;
    t.launch;
    const d = pout.fileHandleForReading.readDataToEndOfFile;
    const out = $.NSString.alloc.initWithDataEncoding(d, $.NSUTF8StringEncoding).js.trim().split('\n');
    logLine('private dns: probe ' + v + ': ' + out.join(' > '));
    if (out[out.length - 1] === 'ok') return v;
  }
  return -1;
}
// Starts the proxy and points the web views at it. Returns true when it is in use.
function dnsStart() {
  const want = dnsLoad();
  if (want.mode === 'off' || !dnsCan) { if (want.mode !== 'off') logLine('private dns: needs macOS 14 or later'); return false; }
  try {
    const v = dnsProbe();
    if (v < 0) throw new Error('this Mac refused the proxy setting');
    let url;
    [dnsTask, dnsIn, url] = spawnHelper(['-dns'], null, want, LOG.replace(/[^/]+$/, 'dns.log'));
    nwProxy(/:(\d+)$/.exec(url)[1], function () {}, $.WKWebsiteDataStore.defaultDataStore, v);
    dnsNow = want;
    logLine('private dns: on (' + want.mode + ')');
    return true;
  } catch (e) {
    logLine('private dns: not started: ' + (e && e.message || e));
    if (dnsIn) { try { dnsIn.fileHandleForWriting.closeFile; } catch (x) { /* closed */ } }
    dnsTask = null; dnsIn = null; dnsNow = { mode: 'off' };
    return false;
  }
}
function dnsStop() { if (dnsIn) { try { dnsIn.fileHandleForWriting.closeFile; } catch (e) { /* closed */ } } dnsTask = null; dnsIn = null; }
function dnsState() {
  const saved = dnsLoad();
  return { mode: saved.mode, url: saved.url || '', active: dnsNow.mode, needs: 'restart', supported: dnsCan,
    restart: saved.mode !== dnsNow.mode || (saved.mode === 'custom' && saved.url !== dnsNow.url) };
}
// Asks the service for one well-known name, through the helper (-dns-test prints one line of JSON).
function dnsTest(c) {
  const cfg = dnsClean(c) || dnsLoad();
  if (cfg.mode === 'off') return { ok: false, why: 'off' };
  const t = $.NSTask.alloc.init;
  t.launchPath = engineBin;
  t.arguments = $(['-dns-test']);
  const env = $.NSMutableDictionary.dictionaryWithDictionary($.NSProcessInfo.processInfo.environment);
  env.setObjectForKey($(JSON.stringify(cfg)), $('MKC_DNS'));
  t.environment = env;
  const pout = $.NSPipe.pipe;
  t.standardOutput = pout;
  t.launch;
  const d = pout.fileHandleForReading.readDataToEndOfFile;
  const line = $.NSString.alloc.initWithDataEncoding(d, $.NSUTF8StringEncoding).js.split('\n')[0];
  try { return JSON.parse(line); } catch (e) { return { ok: false, why: line || 'no answer' }; }
}
// Closes this window and opens the app again, so the saved choice applies.
function dnsRestart() {
  const bundle = (here.isNil() ? res : here.js).replace(/\/Contents\/Resources\/?$/, '');
  const t = $.NSTask.alloc.init;
  t.launchPath = '/bin/sh';
  t.arguments = $(['-c', 'sleep 1; /usr/bin/open -n "$0"', bundle]);
  t.launch;
  app.performSelectorWithObjectAfterDelay('terminate:', $(), 0.2);
}

// ---- Discord status (window.MKDesktop.setPresence) ----
// The same mkp2p program with -discord: it shows "Watching" and the title on the person's Discord profile through
// the Discord app's own local socket, nothing else. Started the first time the page sends a status (only after the
// person turns it on in Settings); each status is one line on its input; closing the input clears it.
let dsc = null, dscIn = null;
function discordStop() {
  if (dscIn) { try { dscIn.fileHandleForWriting.closeFile; } catch (e) { /* already closed */ } }
  dsc = null; dscIn = null;
}
function discordSend(json) {
  if (!(dsc && dsc.running)) { discordStop(); if (!json) return; [dsc, dscIn] = spawnHelper(['-discord'], 'ready'); }
  const line = String(json || '').replace(/[\r\n]+/g, ' ').slice(0, 8000) + '\n';
  dscIn.fileHandleForWriting.writeData($(line).dataUsingEncoding($.NSUTF8StringEncoding));
}

const bridgeJs = "(function(){if(location.protocol!=='https:'||" + JSON.stringify(HOSTS) + ".indexOf(location.hostname)<0)return;var h=window.webkit.messageHandlers.mkd,n=0,w={};"
  + "Object.defineProperty(window,'__mkdDone',{value:function(i,e,v){var p=w[i];delete w[i];if(p){if(e)p[1](new Error(e));else p[0](v)}}});"
  + "function call(c,x){return new Promise(function(a,b){var i=++n,m={id:i,cmd:c};for(var k in x)m[k]=String(x[k]);w[i]=[a,b];h.postMessage(m)})}"
  + "var d={platform:'mac',version:'" + VERSION + "'};"
  + "d.savePlaylist=function(name,text){return call('save-m3u',{name:name,text:text})};"
  + (dnsCan ? "d.dns={get:function(){return call('dns-get').then(JSON.parse)},set:function(c){return call('dns-set',{json:JSON.stringify(c)}).then(JSON.parse)},test:function(c){return call('dns-test',{json:c?JSON.stringify(c):''}).then(JSON.parse)},restart:function(){return call('dns-restart')}};" : '')
  + (hasEngine ? "d.p2p={start:function(){return call('p2p-start')},stop:function(){return call('p2p-stop')}};d.pass={start:function(){return call('pass-start')}};d.lan={start:function(){return call('lan-start')},volumes:function(){return call('lan-vols').then(JSON.parse)}};d.setPresence=function(a){return call('presence',{json:a?JSON.stringify(a):''})};" : '')
  + "window.MKDesktop=d;"
  // the guard (see "Pop-ups and moves away from MKCinema" below): the page tells the app what it opens, a moment before
  + "var ask=function(u){try{u=new URL(String(u==null?'':u),location.href).href;call('out',{url:u}).catch(function(){});}catch(x){}};"
  + "var op=window.open;window.open=function(u){ask(u);return op.apply(window,arguments);};"
  + "document.addEventListener('click',function(e){var a=e.target;while(a&&a.nodeName!=='A'&&a.nodeName!=='AREA')a=a.parentNode;if(a&&a.href)ask(a.href);},true);"
  + "var nav=!!(window.navigation&&window.navigation.addEventListener);"
  + "if(nav)window.navigation.addEventListener('navigate',function(e){ask(e.destination&&e.destination.url);});"
  + "var off=false;try{off=localStorage.getItem('mkc:guardOff')==='1';}catch(x){}"
  + "call('guard',{how:(nav?'nav':'legacy')+(off?':off':'')}).catch(function(){});"
  + (SELFTEST ? "var get=function(u){return fetch(u,{mode:'no-cors',cache:'no-store'}).then(function(x){return x.type==='opaque'?'loaded':String(x.status)},function(){return 'blocked'})};"
    + "var pg=function(){setTimeout(function(){Promise.all([get('https://popads.net/'),get('https://cdn.doubleverify.com/'),get('https://example.com/')]).then(function(r){"
    + "call('ping',{json:JSON.stringify({popads:r[0],doubleverify:r[1],control:r[2]})})})},1500)};if(document.readyState==='complete')pg();else addEventListener('load',pg,{once:true});" : '') + "})();";

// ---- Request filter ----
// The same blocked-domain list as MKCinema's other apps (blocklist/blocklist.txt, with blocklist/keep.txt always
// allowed), as WebKit content rule lists made when the app is packaged (tools/blocklist/webkit_rules.py writes
// Resources/rules/blocklist-N.json and blocklist.id). WebKit compiles each list once and keeps the compiled copy;
// later starts look it up in a few ms. Requests to a listed domain or any of its subdomains are not made, from the
// page or from any frame in it. localStorage 'mkc:guardOff' = '1' on MKCinema's page turns the filter and the guard off.
const RULES = (here.isNil() ? res : here.js) + '/rules';
const ruleLists = [];
let rulesDue = 0, rulesCompiled = 0, rulesFailed = 0, rulesT0 = 0, rulesThen = null, guardOff = false, guardLegacy = false, guardTold = false;
function rulesDone() {
  if (--rulesDue > 0) return;
  logLine('request filter: ' + ruleLists.length + ' lists ready in ' + (Date.now() - rulesT0) + ' ms (' + rulesCompiled + ' compiled now' + (rulesFailed ? ', some failed' : '') + ')');
  try { // compiled lists from earlier versions of the list are deleted
    const store = $.WKContentRuleListStore.defaultStore;
    store.getAvailableContentRuleListIdentifiers(function (have) {
      try {
        const keep = rulesIds();
        for (let i = 0; have && !have.isNil() && i < have.count; i++) {
          const id = have.objectAtIndex(i).js;
          if (id.indexOf('mkc-block-') === 0 && keep.indexOf(id) < 0) store.removeContentRuleListForIdentifierCompletionHandler(id, function () {});
        }
      } catch (e) { /* tidying only */ }
    });
  } catch (e) { /* tidying only */ }
  const t = rulesThen; rulesThen = null; if (t) t();
}
function rulesIds() {
  const t = $.NSString.stringWithContentsOfFileEncodingError(RULES + '/blocklist.id', $.NSUTF8StringEncoding, null);
  return t.isNil() ? [] : t.js.split('\n').map((x) => x.trim()).filter(Boolean);
}
function rulesAdd(ucc, list) {
  ruleLists.push(list);
  if (!guardOff) ucc.addContentRuleList(list);
}
// loads (or compiles) every list into ucc, then runs then()
function rulesStart(ucc, then) {
  const ids = rulesIds();
  if (!ids.length) { logLine('request filter: no rules in the app, nothing is filtered'); then(); return; }
  rulesThen = then; rulesDue = ids.length; rulesT0 = Date.now();
  const store = $.WKContentRuleListStore.defaultStore;
  ids.forEach((id, n) => {
    store.lookUpContentRuleListForIdentifierCompletionHandler(id, function (list) {
      if (list && !list.isNil()) { rulesAdd(ucc, list); rulesDone(); return; }
      const json = $.NSString.stringWithContentsOfFileEncodingError(RULES + '/blocklist-' + n + '.json', $.NSUTF8StringEncoding, null);
      if (json.isNil()) { rulesFailed++; logLine('request filter: list ' + n + ' missing'); rulesDone(); return; }
      store.compileContentRuleListForIdentifierEncodedContentRuleListCompletionHandler(id, json, function (made, why) {
        if (made && !made.isNil()) { rulesCompiled++; rulesAdd(ucc, made); }
        else { rulesFailed++; logLine('request filter: list ' + n + ' not compiled: ' + (why && !why.isNil() ? why.localizedDescription.js : '?')); }
        rulesDone();
      });
    });
  });
}

// ---- Pop-ups and moves away from MKCinema ----
// A pop-up, a link to another site or an outside app (magnet:, stremio:) opens only when MKCinema's own page asked for
// it: its script tells the app about window.open calls, link clicks and, where WebKit has the Navigation API, the
// page's own moves, a moment before they happen. Pop-ups also must come from MKCinema's top page (WebKit says which
// frame). A frame inside the page (a player, an ad) can't ask, so what it opens or where it sends the window is
// dropped. Without the Navigation API the page's own moves to other sites keep the old behaviour (they open outside).
const asked = {}; // origin (or the whole address for other schemes) -> until (ms)
let guardStopped = 0;
function askKey(u) {
  const m = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]+)/i.exec(String(u));
  if (!m) return String(u);
  const host = m[2].replace(/^[^@]*@/, '').toLowerCase();
  return m[1].toLowerCase() + '://' + (/:\d+$/.test(host) ? host : host + (m[1].toLowerCase() === 'http' ? ':80' : ':443'));
}
function pageAsks(u) { if (u) asked[askKey(u)] = Date.now() + 4000; }
function pageAsked(u) { return (asked[askKey(u)] || 0) > Date.now(); }
function guardSet(how) {
  const off = /:off$/.test(how), legacy = /^legacy/.test(how);
  if (!guardTold || legacy !== guardLegacy) logLine('guard: on, ' + (legacy ? "the page's own moves can't be told apart (no Navigation API)" : 'the page reports its own moves'));
  guardTold = true; guardLegacy = legacy;
  if (off === guardOff) return;
  guardOff = off;
  if (off) config.userContentController.removeAllContentRuleLists;
  else ruleLists.forEach((l) => config.userContentController.addContentRuleList(l));
  logLine('request filter and guard ' + (off ? 'off (mkc:guardOff)' : 'on'));
}
function guardStop(url) {
  guardStopped++;
  logLine('guard: stopped ' + (url.host.isNil() ? (url.scheme.isNil() ? '?' : url.scheme.js + ':') : url.host.js) + ' (' + guardStopped + ' so far)');
}
// a moment later (the page's word travels separately), opens what the page asked for and drops the rest
const held = {};
let heldN = 0;
function hold(url, inWindow, legacyOk) {
  const k = String(++heldN);
  held[k] = { url, inWindow, legacyOk };
  delegate.performSelectorWithObjectAfterDelay('mkHeld:', $(k), pageAsked(url.absoluteString.js) || guardOff ? 0 : 0.4);
}
function heldCheck(k) {
  const h = held[k]; delete held[k];
  if (!h) return;
  if (guardOff || pageAsked(h.url.absoluteString.js) || (h.legacyOk && guardLegacy)) {
    if (h.inWindow) web.loadRequest($.NSURLRequest.requestWithURL(atHome(h.url)));
    else openOutside(h.url);
  } else guardStop(h.url);
}
// MyAnimeList sign-in opens in the window on purpose (it can only send people back to MKCinema).
const signInHost = (h) => /(^|\.)myanimelist\.net$/i.test(String(h || ''));
let inApp = true, firstLoaded = false;

// Only MKCinema's own top-level page may use the bridge: not frames inside it (trailers and their ads), not other
// sites.
function fromApp(msg) {
  try {
    const f = msg.frameInfo;
    if (f.isNil() || !f.isMainFrame) return false;
    const o = f.securityOrigin;
    return !o.isNil() && o.protocol.js === 'https' && isAppHost(o.host.js) && Number(o.port) === 0;
  } catch (e) { return false; }
}

// Sends the answer back to the page. The completion handler must be a real function: passing null crashes the app
// (SIGABRT) on macOS 26, which stopped torrent playback before it started (issue #302).
let replied = false;
function reply(webView, js) {
  webView.evaluateJavaScriptCompletionHandler(js, function () {
    if (!replied) { replied = true; logLine('bridge reply ok'); }
  });
}

// .m3u playlists: WebKit in this window can't download files, so the page hands the playlist to the app, which saves
// it in Downloads and opens it with the Mac's player for .m3u files (VLC, IINA...). Only a short .m3u text is accepted.
function savePlaylist(name, text) {
  if (typeof text !== 'string' || text.length > 16384 || !/^#EXTM3U/.test(text)) throw new Error('not a playlist');
  // every entry must be a web address: a playlist can never point a player at a file or a share on this Mac
  if (text.split(/\r?\n/).some((l) => l.trim() && l[0] !== '#' && !/^https?:\/\//i.test(l.trim()))) throw new Error('not a playlist');
  const base = String(name || 'stream').replace(/[^\w\- ]+/g, '').trim().slice(0, 80) || 'stream';
  const dir = $.NSHomeDirectory().js + '/Downloads';
  fm.createDirectoryAtPathWithIntermediateDirectoriesAttributesError(dir, true, $(), null);
  const file = dir + '/' + base + '.m3u';
  if (!$(text).writeToFileAtomicallyEncodingError(file, true, $.NSUTF8StringEncoding, null)) throw new Error('could not save the playlist');
  $.NSWorkspace.sharedWorkspace.openURL($.NSURL.fileURLWithPath(file));
  return file;
}

function bridge(msg) {
  const body = msg.body;
  let id = 0, cmd = '';
  try { id = body.objectForKey('id').js; cmd = body.objectForKey('cmd').js; } catch (e) { return; }
  let err = '', val = null;
  if (!fromApp(msg)) {
    // answer the main frame so its promise settles; frames get nothing
    try { if (msg.frameInfo.isMainFrame) reply(msg.webView, 'window.__mkdDone&&window.__mkdDone(' + JSON.stringify(id) + ',"not allowed on this page",null)'); } catch (e) { /* nothing */ }
    return;
  }
  try {
    if (cmd === 'out') { const v = body.objectForKey('url'); if (!v.isNil()) pageAsks(v.js); }
    else if (cmd === 'guard') { const v = body.objectForKey('how'); guardSet(v.isNil() ? '' : v.js); }
    else if (cmd === 'ping') {
      val = 'pong'; logLine('bridge ping ok');
      if (SELFTEST) { const v = body.objectForKey('json'); logLine('selftest: ' + (v.isNil() ? '' : v.js)); }
      if (SELFTEST) { logLine('selftest: quitting'); app.performSelectorWithObjectAfterDelay('terminate:', $(), 1.0); }
    } else if (cmd === 'p2p-start') val = engineStart();
    else if (cmd === 'p2p-stop') engineStop();
    else if (cmd === 'pass-start') val = passStart();
    else if (cmd === 'lan-start') val = lanStart();
    else if (cmd === 'lan-vols') val = JSON.stringify(lanVolumes());
    else if (cmd === 'dns-get') val = JSON.stringify(dnsState());
    else if (cmd === 'dns-set') { const v = body.objectForKey('json'); dnsSave(JSON.parse(v.isNil() ? '{}' : v.js)); val = JSON.stringify(dnsState()); }
    else if (cmd === 'dns-test') { const v = body.objectForKey('json'); let c = null; try { c = v.isNil() || !v.js ? null : JSON.parse(v.js); } catch (e) { c = null; } val = JSON.stringify(dnsTest(c)); }
    else if (cmd === 'dns-restart') { dnsRestart(); val = true; }
    else if (cmd === 'presence') { const v = body.objectForKey('json'); discordSend(v.isNil() ? '' : v.js); val = true; }
    else if (cmd === 'save-m3u') {
      const arg = (k) => { const v = body.objectForKey(k); return v.isNil() ? '' : v.js; };
      savePlaylist(arg('name'), arg('text')); val = true;
    }
  } catch (e) { err = String(e && e.message || e) || 'the engine did not start'; }
  reply(msg.webView, 'window.__mkdDone&&window.__mkdDone(' + JSON.stringify(id) + ',' + JSON.stringify(err) + ',' + JSON.stringify(val) + ')');
}

const offlinePage = '<!doctype html><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#000;color:#f2f2f3;font:16px -apple-system,system-ui;text-align:center">'
  + '<div><div style="font:500 32px Didot,Georgia,serif;margin-bottom:10px">You’re offline</div>'
  + '<div style="color:#bdbdc5;margin-bottom:26px">MKCinema needs a connection to load. Check your network, then try again.</div>'
  + '<a href="' + HOME + '" style="display:inline-block;padding:14px 26px;border-radius:999px;background:#e9e6de;color:#0b0b0c;font-weight:600;text-decoration:none">Try again</a></div>';

function failed(webView, error) {
  const url = error.userInfo.objectForKey('NSErrorFailingURLKey');
  if (!url.isNil()) {
    const scheme = url.scheme.isNil() ? '' : url.scheme.js;
    // Player hand-offs (infuse://, iina://) and other non-web links open in their own app.
    if (scheme !== 'http' && scheme !== 'https') { hold(url, false, true); return; }
  }
  if (error.code === -999) return; // cancelled
  if (error.domain.js === 'NSURLErrorDomain') webView.loadHTMLStringBaseURL(offlinePage, $.NSURL.URLWithString(HOME));
}

function leaving(webView, redirected) {
  const url = webView.URL;
  if (url.isNil() || url.scheme.isNil() || !/^https?$/i.test(url.scheme.js)) return;
  const h = url.host.isNil() ? '' : url.host.js;
  if (isAppHost(h)) { inApp = true; return; }
  if (!inApp || signInHost(h)) { inApp = false; return; }
  webView.stopLoading;
  if (redirected) { if (guardOff) openOutside(url); else guardStop(url); return; }
  hold(url, false, true);
}

try {
ObjC.registerSubclass({
  name: 'MKCinemaDelegate',
  // Only protocols the JXA bridge can find at this point are declared. WKScriptMessageHandler is not registered
  // until WebKit uses it (declaring it fails with "protocol does not exist"), and NSApplicationDelegate's BOOL
  // methods do not match JXA's type strings. Cocoa and WebKit only check that the methods exist, so both still work.
  protocols: ['WKUIDelegate', 'WKNavigationDelegate'],
  methods: {
    'userContentController:didReceiveScriptMessage:': {
      types: ['void', ['id', 'id']],
      implementation: function (ucc, msg) { bridge(msg); }
    },
    'applicationWillTerminate:': {
      types: ['void', ['id']],
      implementation: function () { engineStop(); passStop(); lanStop(); discordStop(); dnsStop(); }
    },
    // Pop-ups (window.open, target=_blank): never a second window. Only MKCinema's top page may open one, and only
    // what it asked for: MKCinema pages load here, other sites open in the default browser.
    'webView:createWebViewWithConfiguration:forNavigationAction:windowFeatures:': {
      types: ['id', ['id', 'id', 'id', 'id']],
      implementation: function (webView, config, action, features) {
        const url = action.request.URL;
        if (url.isNil() || url.scheme.isNil() || /^(about|blob|data|javascript)$/i.test(url.scheme.js)) return null;
        let fromPage = false;
        try {
          const f = action.sourceFrame, o = f.isNil() ? null : f.securityOrigin;
          fromPage = !f.isNil() && f.isMainFrame && o && !o.isNil() && o.protocol.js === 'https' && isAppHost(o.host.js);
        } catch (e) { fromPage = false; }
        if (!fromPage && !guardOff) { guardStop(url); return null; }
        hold(url, !url.host.isNil() && isAppHost(url.host.js), false);
        return null;
      }
    },
    // The window's own page: MKCinema pages and a sign-in hop stay; a move to another site opens in the browser when
    // MKCinema's page made it, and is dropped when a frame or a redirect did.
    'webView:didStartProvisionalNavigation:': {
      types: ['void', ['id', 'id']],
      implementation: function (webView) { leaving(webView, false); }
    },
    'webView:didReceiveServerRedirectForProvisionalNavigation:': {
      types: ['void', ['id', 'id']],
      implementation: function (webView) { leaving(webView, true); }
    },
    'mkHeld:': {
      types: ['void', ['id']],
      implementation: function (k) { heldCheck(k.js); }
    },
    'mkLoadFirst:': {
      types: ['void', ['id']],
      implementation: function () { loadFirst(); }
    },
    'webView:didFailProvisionalNavigation:withError:': {
      types: ['void', ['id', 'id', 'id']],
      implementation: function (webView, nav, error) { failed(webView, error); }
    },
    'webView:didFinishNavigation:': {
      types: ['void', ['id', 'id']],
      implementation: function (webView) { logLine('page loaded ' + (webView.URL.isNil() ? '' : webView.URL.host.js)); }
    },
    'webView:didFailNavigation:withError:': {
      types: ['void', ['id', 'id', 'id']],
      implementation: function (webView, nav, error) { failed(webView, error); }
    },
    'applicationShouldTerminateAfterLastWindowClosed:': {
      types: ['bool', ['id']],
      implementation: function () { return true; }
    }
  }
});
} catch (e) { logLine('error: native setup failed: ' + e); throw e; }
const delegate = $.MKCinemaDelegate.alloc.init;
app.delegate = delegate;

// Menus: standard app, edit (copy and paste in text fields), view and window commands.
function menu(title, items) {
  const m = $.NSMenu.alloc.initWithTitle(title);
  items.forEach(i => {
    if (!i) { m.addItem($.NSMenuItem.separatorItem); return; }
    const it = m.addItemWithTitleActionKeyEquivalent(i[0], i[1], i[2] || '');
    if (i[3]) it.keyEquivalentModifierMask = i[3];
  });
  const holder = $.NSMenuItem.alloc.init;
  holder.submenu = m;
  return holder;
}
const bar = $.NSMenu.alloc.init;
bar.addItem(menu('MKCinema', [['Hide MKCinema', 'hide:', 'h'], ['Hide Others', 'hideOtherApplications:', 'h', (1 << 20) | (1 << 19)], ['Show All', 'unhideAllApplications:'], null, ['Quit MKCinema', 'terminate:', 'q']]));
bar.addItem(menu('Edit', [['Undo', 'undo:', 'z'], ['Redo', 'redo:', 'Z'], null, ['Cut', 'cut:', 'x'], ['Copy', 'copy:', 'c'], ['Paste', 'paste:', 'v'], ['Select All', 'selectAll:', 'a']]));
bar.addItem(menu('View', [['Reload', 'reload:', 'r'], ['Back', 'goBack:', '['], ['Forward', 'goForward:', ']'], null, ['Enter Full Screen', 'toggleFullScreen:', 'f', (1 << 20) | (1 << 18)]]));
bar.addItem(menu('Window', [['Minimize', 'performMiniaturize:', 'm'], ['Zoom', 'performZoom:'], null, ['Close', 'performClose:', 'w']]));
app.mainMenu = bar;

// Window
const win = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer($.NSMakeRect(0, 0, 1440, 900), 1 | 2 | 4 | 8, $.NSBackingStoreBuffered, false);
win.title = 'MKCinema';
win.backgroundColor = $.NSColor.blackColor;
win.appearance = $.NSAppearance.appearanceNamed('NSAppearanceNameDarkAqua');
win.collectionBehavior = 1 << 7; // full-screen primary
win.minSize = $.NSMakeSize(900, 600);
win.center;
win.setFrameAutosaveName('MKCinemaMain');

dnsStart(); // before the first web view, so the very first page load goes through it
const config = $.WKWebViewConfiguration.alloc.init;
config.mediaTypesRequiringUserActionForPlayback = 0;
config.applicationNameForUserAgent = 'Version/17.0 Safari/605.1.15 MKCinemaMac/' + VERSION;
config.userContentController.addUserScript($.WKUserScript.alloc.initWithSourceInjectionTimeForMainFrameOnly(bridgeJs, 0, true)); // at document start
config.userContentController.addScriptMessageHandlerName(delegate, 'mkd');
const prefs = config.preferences;
if (prefs.respondsToSelector('setElementFullscreenEnabled:')) prefs.setElementFullscreenEnabled(true);
const web = $.WKWebView.alloc.initWithFrameConfiguration(win.contentView.bounds, config);
web.autoresizingMask = 2 | 16; // width + height
web.UIDelegate = delegate;
web.navigationDelegate = delegate;
if (web.respondsToSelector('setInspectable:')) web.setInspectable(false);
web.setValueForKey($.NSNumber.numberWithBool(false), 'drawsBackground');
win.contentView.addSubview(web);
// the first page waits for the lists: a few ms, or a few seconds when they are compiled (first start after an
// install or a list update), at most 10 s
function loadFirst() {
  if (firstLoaded) return;
  firstLoaded = true;
  web.loadRequest($.NSURLRequest.requestWithURL($.NSURL.URLWithString(HOME)));
}
try { rulesStart(config.userContentController, loadFirst); } catch (e) { logLine('request filter: not started: ' + e); }
delegate.performSelectorWithObjectAfterDelay('mkLoadFirst:', $(), 10);

win.makeKeyAndOrderFront(null);
app.activateIgnoringOtherApps(true);
logLine('window shown');
app.run;
