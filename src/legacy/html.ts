/**
 * The two plain pages of the legacy path. Both are served `no-store` so a
 * reload always gets the newest bundle, and neither uses a service worker or a cookie.
 * The inline scripts are ES5 on purpose: they must run on the engine being repaired,
 * so they can say what is wrong even when the bundle cannot even be parsed.
 */

/** Runs first. Paints at once, shows the last error for 60 s, talks to Screen Shell if present. */
export const BOOT_SCRIPT = String.raw`(function(){
var t0=new Date().getTime(),d=document,de=d.documentElement,err=null,tick=null,ready=false;
function mk(id,css,txt){var e=d.createElement('div');e.id=id;e.style.cssText=css;e.appendChild(d.createTextNode(txt||''));de.appendChild(e);return e;}
var boot=mk('wb-boot','position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483000;background:#121722;color:#e6c06f;font:600 28px Georgia,serif;letter-spacing:.08em;text-align:center;padding-top:40%;',"WestBrook starting");
function tell(m){try{if(window.__sspage&&window.__sspage.error)window.__sspage.error(String(m).substring(0,300));}catch(e){}}
function show(m){
 tell(m);
 if(new Date().getTime()-t0>60000)return;
 if(!err)err=mk('wb-err','position:fixed;left:0;bottom:0;right:0;z-index:2147483002;background:#7a1010;color:#fff;font:12px monospace;padding:4px 6px;word-break:break-all;max-height:30%;overflow:hidden;','');
 err.firstChild.nodeValue=String(m);
}
window.__wbErr=show;
window.onerror=function(msg,src,line){show(msg+(line?' ('+String(src||'').split('/').pop()+':'+line+')':''));return false;};
try{window.addEventListener('error',function(e){var t=e&&e.target;if(t&&t!==window&&(t.tagName==='SCRIPT'||t.tagName==='LINK'))show('failed to load '+(t.src||t.href||t.tagName));},true);}catch(e){}
try{window.addEventListener('unhandledrejection',function(e){var r=e&&e.reason;show('promise: '+(r&&r.message?r.message:r));});}catch(e){}
setTimeout(function(){if(err&&err.parentNode)err.parentNode.removeChild(err);err=null;},60000);
try{if(navigator.serviceWorker&&navigator.serviceWorker.getRegistrations){navigator.serviceWorker.getRegistrations().then(function(rs){for(var i=0;i<rs.length;i++)rs[i].unregister();});}}catch(e){}
tick=setInterval(function(){if(!ready&&boot.firstChild)boot.firstChild.nodeValue="WestBrook starting "+Math.round((new Date().getTime()-t0)/1000)+'s';},1000);
window.__wbReady=function(){
 if(ready)return;ready=true;clearInterval(tick);
 if(boot.parentNode)boot.parentNode.removeChild(boot);
 try{if(window.__sspage&&window.__sspage.ready)window.__sspage.ready();}catch(e){}
};
})();`;

const FONTS = `@font-face{font-family:"Cormorant Garamond";font-style:normal;font-weight:600;font-display:swap;src:url("/fonts/cormorant-garamond-600.woff2") format("woff2")}
@font-face{font-family:"DM Sans";font-style:normal;font-weight:400;font-display:swap;src:url("/fonts/dm-sans-400.woff2") format("woff2")}
@font-face{font-family:"DM Sans";font-style:normal;font-weight:500;font-display:swap;src:url("/fonts/dm-sans-500.woff2") format("woff2")}
*{box-sizing:border-box}
html,body{margin:0;padding:0;height:100%;overflow:hidden;background:#121722;color:#f3ede2;font-family:"DM Sans",system-ui,sans-serif}
#root{height:100%}`;

export function legacyPlayerHtml(o: { buildId: string; jsUrl: string; css: string }): string {
  const bid = JSON.stringify(o.buildId).replace(/</g, "\\u003c");
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta name="theme-color" content="#121722">
<title>WestBrook Wall</title>
<style>${FONTS}
${o.css}</style>
<script>${BOOT_SCRIPT}</script>
<script>window.__WB_BUILD_ID=${bid};</script>
</head><body><div id="root"></div>
<script src="${o.jsUrl}"></script>
</body></html>`;
}

/** The check page: plain ES5, no dependencies. */
const CHECK_SCRIPT = String.raw`(function(){
var d=document,t0=new Date().getTime();
function el(id){return d.getElementById(id);}
function set(id,t){var e=el(id);if(e)e.firstChild.nodeValue=String(t);}
function syn(src){try{new Function(src);return true;}catch(e){return false;}}
function has(o,k){try{return typeof o[k]!=='undefined';}catch(e){return false;}}
function css(p,v){try{return !!(window.CSS&&CSS.supports&&CSS.supports(p,v));}catch(e){return false;}}
function sel(s){try{return !!(window.CSS&&CSS.supports&&CSS.supports('selector('+s+')'));}catch(e){return false;}}
var ua=navigator.userAgent,m=/Chrome\/(\d+)/.exec(ua),chrome=m?parseInt(m[1],10):0;
var feats=[
['JS: Promise',function(){return has(window,'Promise');},32],
['JS: async/await syntax',function(){return syn('return (async function(){await 1})');},55],
['JS: object spread',function(){return syn('var a={x:1};return {...a}');},60],
['JS: optional chaining a?.b',function(){return syn('return ({a:1})?.a');},80],
['JS: nullish a ?? b',function(){return syn('return null ?? 1');},80],
['JS: class fields',function(){return syn('class A{x=1}');},72],
['JS: fetch',function(){return has(window,'fetch');},42],
['JS: AbortController',function(){return has(window,'AbortController');},66],
['JS: URL',function(){return has(window,'URL');},32],
['JS: URLSearchParams',function(){return has(window,'URLSearchParams');},49],
['JS: Promise.allSettled',function(){return !!(window.Promise&&Promise.allSettled);},76],
['JS: Array.prototype.flat',function(){return !!Array.prototype.flat;},69],
['JS: Array.prototype.at',function(){return !!Array.prototype.at;},92],
['JS: Object.fromEntries',function(){return !!Object.fromEntries;},73],
['JS: structuredClone',function(){return has(window,'structuredClone');},98],
['JS: queueMicrotask',function(){return has(window,'queueMicrotask');},71],
['JS: globalThis',function(){return has(window,'globalThis');},71],
['JS: ResizeObserver',function(){return has(window,'ResizeObserver');},64],
['JS: IntersectionObserver',function(){return has(window,'IntersectionObserver');},51],
['JS: BroadcastChannel',function(){return has(window,'BroadcastChannel');},54],
['JS: MessageChannel',function(){return has(window,'MessageChannel');},4],
['JS: localStorage',function(){try{localStorage.setItem('wbchk','1');localStorage.removeItem('wbchk');return true;}catch(e){return false;}},4],
['JS: Cache API (caches)',function(){return has(window,'caches');},43],
['JS: service worker',function(){return !!navigator.serviceWorker;},45],
['JS: crypto.subtle',function(){return !!(window.crypto&&crypto.subtle);},37],
['JS: requestAnimationFrame',function(){return has(window,'requestAnimationFrame');},24],
['CSS: flexbox',function(){return css('display','flex');},29],
['CSS: variables var()',function(){return css('color','var(--a)');},49],
['CSS: gap on flex',function(){try{var p=d.createElement('div');p.style.cssText='display:flex;gap:10px;position:absolute;left:-999px';p.innerHTML='<i style=\"width:5px;height:5px\"></i><i style=\"width:5px;height:5px\"></i>';d.body.appendChild(p);var ok=p.lastChild.offsetLeft===15;d.body.removeChild(p);return ok;}catch(e){return false;}},84],
['CSS: aspect-ratio',function(){return css('aspect-ratio','1/1');},88],
['CSS: inset',function(){return css('inset','0');},87],
['CSS: clamp()',function(){return css('width','clamp(1px,2px,3px)');},79],
['CSS: min()/max()',function(){return css('width','min(1px,2px)');},79],
['CSS: :is() / :where()',function(){return sel(':is(a)');},88],
['CSS: backdrop-filter',function(){return css('backdrop-filter','blur(1px)');},76],
['CSS: filter: blur',function(){return css('filter','blur(1px)');},53],
['CSS: dvh / svh units',function(){return css('height','100dvh');},108],
['CSS: color-mix()',function(){return css('color','color-mix(in srgb,red,blue)');},111],
['CSS: nesting',function(){return sel('&');},112],
['CSS: object-fit',function(){return css('object-fit','cover');},32],
['CSS: transform',function(){return css('transform','scale(1)');},36]
];
var rows='',i;
for(i=0;i<feats.length;i++){var ok=false;try{ok=!!feats[i][1]();}catch(e){}
 rows+='<tr><td>'+feats[i][0]+'</td><td style="color:'+(ok?'#6f6':'#f66')+';font-weight:700">'+(ok?'ok':'MISSING')+'</td><td style="color:#aaa">Chrome '+feats[i][2]+'+</td></tr>';}
el('feats').innerHTML=rows;
set('ua',ua);
set('chrome',chrome?('Chrome '+chrome):'not found in user agent');
set('shell',/ScreenShell\//.test(ua)?'Screen Shell: yes':'Screen Shell: no (plain browser)');
function size(){set('size','screen '+screen.width+'x'+screen.height+'   window '+window.innerWidth+'x'+window.innerHeight+'   devicePixelRatio '+window.devicePixelRatio);}
size();window.onresize=size;
var cols=['#1d4ed8','#b91c1c','#15803d','#a16207','#7e22ce','#0f766e'],ci=0;
function paint(){d.body.style.background=cols[ci%cols.length];ci++;}
paint();setInterval(paint,2000);
setInterval(function(){set('secs','JS running: '+Math.round((new Date().getTime()-t0)/1000)+' s   (background colour changes every 2 s)');},250);
try{var x=new XMLHttpRequest();x.open('GET','/api/time',true);x.onreadystatechange=function(){if(x.readyState===4)set('net','Server /api/time: '+(x.status===200?'ok (HTTP 200)':'HTTP '+x.status));};x.onerror=function(){set('net','Server /api/time: network error');};x.send();}catch(e){set('net','Server /api/time: '+e);}
window.onerror=function(msg,src,line){set('err','Last error: '+msg+(line?' (line '+line+')':''));return false;};
setTimeout(function(){try{if(window.__sspage&&window.__sspage.ready)window.__sspage.ready();}catch(e){}},500);
})();`;

export function legacyCheckHtml(): string {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>WestBrook screen check</title>
<style>html,body{margin:0;padding:0;height:100%;overflow:hidden;font-family:sans-serif;color:#fff;background:#1d4ed8}
#box{position:absolute;left:2%;right:2%;top:1%;bottom:1%;background:rgba(0,0,0,.72);padding:1.2vw;overflow:hidden;font-size:2vw;line-height:1.35}
h1{margin:0 0 .4vw;font-size:3vw;color:#e6c06f;font-family:Georgia,serif}
td{padding:0 1.5vw 0 0;font-size:1.7vw;white-space:nowrap}
#ua{word-break:break-all;color:#ddd;font-size:1.4vw}
#secs{font-size:2.4vw;font-weight:700;color:#ffe9a8;margin:6px 0}
#err{color:#f88}</style></head>
<body><div id="box">
<h1>WestBrook screen check</h1>
<div id="secs">JS not running yet</div>
<div id="chrome" style="font-size:2.8vw;font-weight:700">?</div>
<div id="shell">?</div>
<div id="size">?</div>
<div id="net">Server /api/time: checking</div>
<div id="err">Last error: none</div>
<div id="ua">?</div>
<table id="feats" style="margin-top:6px"></table>
</div>
<script>${CHECK_SCRIPT}</script>
</body></html>`;
}
