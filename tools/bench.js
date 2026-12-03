// Geliştirme ölçümü: oyun döngüsünü (simülasyon + çizim) eşzamanlı sürer, işlev başına süreleri toplar.
// Kullanım (tarayıcı konsolu, oyun localhost'ta açıkken):  await import('/tools/bench.js').then(m=>m.bench({map:'anadolu'}))
export async function bench({map='anadolu',warm=2500,frames=400,speed=4,seed=7,flush=true,pan=false}={}){
 // tekrarlanabilir sonuç için Math.random'u tohumla
 let a=seed;Math.random=()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 const P={},names=['step','stepAttack','stepTrade','stepFleets','stepBlocks','stepLoyalty','stepAges','stepMercs','stepSiege','computeAdj','computeSupply','aiStep','buildCands','rebuildOwnership','draw','drawOverlays','drawArmies','drawRoutes','drawDeco','drawPeaks','updateHud','capture','launchAttack','frontSupply','refreshTowns'];
 const orig={};
 for(const n of names){const f=window[n];if(typeof f!=='function')continue;orig[n]=f;
  window[n]=function(...x){const t=performance.now();try{return f.apply(this,x)}finally{const p=P[n]||(P[n]={ms:0,n:0,max:0}),d=performance.now()-t;p.ms+=d;p.n++;if(d>p.max)p.max=d}}}
 try{
  await loadMap(map);newGame();$('menu').hidden=true;$('hud').hidden=false;fitCam();
  let t0=-1;for(let k=0;k<20000;k++){const t=(Math.random()*N)|0;if(goodSpot(t)){t0=t;break}}tap(t0);
  const p=S.player;
  for(let i=0;i<warm;i++){step();p.pop=Math.max(p.pop,3000)} // oyuncu ayakta kalsın
  S.over=false;S.paused=true; // gerçek döngü karışmasın
  for(const k in P)delete P[k];
  const res={},views=[['uzak',()=>fitCam()],['orta',()=>{cam.s=8;centerOn(p.cx,p.cy);cam.s=8;clampCam()}],['yakin',()=>{cam.s=20;cam.x=p.cx-innerWidth/40;cam.y=p.cy-innerHeight/40;clampCam()}]];
  let now=performance.now(),acc=0;
  for(const[vn,set]of views){set();const fr=[];
   for(let f=0;f<frames;f++){const t=performance.now();acc+=speed*10/60;while(acc>=1){step();p.pop=Math.max(p.pop,3000);acc--}
    now+=1000/60;if(pan){cam.x+=Math.sin(f*.05)*.6;clampCam()}draw(now);if(flush)mainCtx.getImageData(0,0,1,1);if(f%8===0)updateHud();fr.push(performance.now()-t)}
   fr.sort((x,y)=>x-y);res[vn]={avg:+(fr.reduce((x,y)=>x+y,0)/fr.length).toFixed(2),p95:+fr[fr.length*.95|0].toFixed(1),max:+fr[fr.length-1].toFixed(1),over16:fr.filter(x=>x>16.7).length}}
  const top=Object.entries(P).sort((x,y)=>y[1].ms-x[1].ms).slice(0,16).map(([k,v])=>`${k}: top ${v.ms.toFixed(0)}ms, n=${v.n}, ort ${(v.ms/v.n).toFixed(2)}, max ${v.max.toFixed(1)}`);
  return{map,frames,res,top,attacks:S.attacks.length,towns:S.towns.length,realms:S.realms.filter(r=>r.alive).length}
 }finally{for(const n in orig)window[n]=orig[n]}
}
