/* 3.20.1 back where you were: a start soon after the page was dropped in the background reopens that screen (see mk-3201-resume). Rollback: mkc:resumeOff=1 */(function(){try{var ls=localStorage,K='mkc:resumeAt',q=location.search,fl=/[?&]rebuilt=1(&|$)/.test(q);
if(fl){try{var nq=q.replace(/([?&])rebuilt=1(&|$)/,function(a,b,c){return c?b:''}).replace(/^\?$/,'');history.replaceState(history.state,'',location.pathname+nq+location.hash)}catch(e){}}
if(ls.getItem('mkc:resumeOff')==='1'){ls.removeItem(K);return}var raw=ls.getItem(K);if(!raw)return;ls.removeItem(K);
var r=JSON.parse(raw),n=Date.now();if(!r||r.v!==1||!(r.t>0)||n-r.t<0||n-r.t>(fl?30:10)*60000)return;
if((r.seat||'')!==(ls.getItem('mkc:seat')||''))return;
var h=location.hash.replace(/^#/,'');if(h&&!/^[a-z]+$/.test(h))return;
if(/MKCinemaAndroid/.test(navigator.userAgent)){var L=JSON.parse(ls.getItem('mkc:seatLive')||'null'),H=JSON.parse(ls.getItem('mkc:tvHandoff')||'null');if(L&&n-L.at<12e4)return;if(H&&H.meta&&n-H.at<144e5)return}
r.rebuilt=fl;r.state=r.title||r.set||(r.view&&r.view!=='home')?'wait':'go';window.MkResume=r;
try{sessionStorage.setItem('mkc:seatOk','1')}catch(e){}try{if(!sessionStorage.getItem('mkc:prompt1'))sessionStorage.setItem('mkc:prompt1','resume')}catch(e){}
}catch(e){}})();