/* 3.21 fast boot. On a slow line nothing that can wait races the page and the first Home row. MkRow1.ok(name) is true
   once the first row shows 3 posters (True Minimalist: a card picture), another screen is open, a key or tap came after the start cover, or 15 s after
   the cover left. Work that can wait runs through MkRow1.then(f): spread out, from 250 ms after that moment (lz/ from 800 ms) so a
   first key or tap is not slowed by it. Rollback per item: localStorage mkc:<name>Off=1
   (heroSweepLate, logoAheadLate, focusAheadLate, nextPicLate, esWarmLate, netRowLate, swLate, coverFontCap, fontLite,
   row1 = every gate); all of 3.21 fast boot: mkc:fastBootOff=1 */
(function(){var w=window,d=document,ls=null;try{ls=w.localStorage}catch(e){}
function flag(k){try{return !!ls&&ls.getItem(k)==='1'}catch(e){return false}}
var all=flag('mkc:fastBootOff'),gate=all||flag('mkc:row1Off'),done=gate,q=[],gone=0,iv=0,fc=0,memo={},relAt=0,nq=0;
if(all||flag('mkc:fontLiteOff')){var l=d.querySelector('link[data-mk-fl]');if(l)l.href=l.getAttribute('data-mk-fl')}
try{var t=ls&&ls.getItem('mkc:toured');w.MkToured0=t!=null&&t!=='false'&&t!=='null'&&t!=='0'}catch(e){}
function run(f){var t=relAt+250+60*(nq++)-Date.now();setTimeout(function(){try{f()}catch(e){}},t>0?t:0)}
function rel(){if(done)return;done=true;relAt=Date.now();if(iv)clearInterval(iv);var c=q;q=[];for(var i=0;i<c.length;i++)run(c[i])}
function check(){if(done)return true;var h=d.documentElement;if(performance.now()>120000){rel();return true}if(h.classList.contains('booting')||d.getElementById('bootCover'))return false;if(!gone)gone=Date.now();var v='';try{v=S.view}catch(e){}if(v&&v!=='home'){rel();return true}var r=d.querySelector('#homeRows .row'),need=3;if(!r&&h.classList.contains('tm-v-home')){r=d.getElementById('tmHome');need=1}if(r){var im=r.getElementsByTagName('img'),n=0;for(var i=0;i<im.length&&n<need;i++)if(im[i].complete&&im[i].naturalWidth)n++;if(n>=need){rel();return true}}if(Date.now()-gone>15000){rel();return true}return false}
var R={ok:function(n){if(n){if(!(n in memo))memo[n]=flag('mkc:'+n+'Off');if(memo[n])return true}if(!done&&!check())return false;return gate||Date.now()-relAt>=(n==='lzLate'?800:250)},
then:function(f){if(done)run(f);else q.push(f)},
fontCap:function(){if(all||flag('mkc:coverFontCapOff'))return false;if(!fc)fc=Date.now();return Date.now()-fc>500},
off:gate};w.MkRow1=R;if(gate)return;
function start(){if(!iv&&!done)iv=setInterval(check,150)}if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start);else start();
function poke(){if(done){d.removeEventListener('keydown',poke,true);d.removeEventListener('pointerdown',poke,true);return}if(d.readyState!=='loading'&&!d.documentElement.classList.contains('booting')&&!d.getElementById('bootCover'))rel()}
d.addEventListener('keydown',poke,true);d.addEventListener('pointerdown',poke,true)})();