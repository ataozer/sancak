// Sancak harita üretici
// Kaynaklar: Natural Earth (kara, göl, nehir), AWS Terrarium (yükseklik + deniz derinliği),
// NASA GIBS MODIS IGBP (arazi örtüsü). Çıktı: ../maps/<id>.js ve ../maps/index.js
// Kullanım: node build-maps.mjs [haritaId ...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const OUT = path.join(ROOT, 'maps');
fs.mkdirSync(OUT, { recursive: true });

const F = 3; // yüksek çözünürlük çarpanı (oyun karosu başına 3x3 piksel)
export const MAPS = [
  { id: 'anadolu',     name: 'Anadolu',            region: 'Avrupa', bbox: [25.5, 34.4, 45.0, 43.6], W: 320 },
  { id: 'balkanlar',   name: 'Balkanlar ve Ege',   region: 'Avrupa', bbox: [13.0, 34.6, 30.0, 47.0], W: 260 },
  { id: 'italya',      name: 'İtalya',             region: 'Avrupa', bbox: [6.0, 36.4, 19.5, 47.3],  W: 240 },
  { id: 'iberya',      name: 'İberya',             region: 'Avrupa', bbox: [-10.2, 35.6, 4.6, 44.2], W: 300 },
  { id: 'britanya',    name: 'Britanya Adaları',   region: 'Avrupa', bbox: [-11.0, 49.8, 2.6, 59.6], W: 220 },
  { id: 'iskandinavya',name: 'İskandinavya',       region: 'Avrupa', bbox: [4.0, 54.2, 31.5, 71.2],  W: 230 },
  { id: 'japonya',     name: 'Japonya ve Kore',    region: 'Asya',   bbox: [124.0, 30.6, 146.0, 45.8], W: 290 },
  { id: 'kafkasya',    name: 'Kafkasya ve İran',   region: 'Asya',   bbox: [36.0, 25.5, 62.0, 45.0],  W: 300 },
];

// ---------- biyomlar ----------
export const B = { SEA: 0, GRASS: 1, FARM: 2, WOOD: 3, FOREST: 4, SHRUB: 5, DESERT: 6, WET: 7, SNOW: 8, LAKE: 9 };
const IGBP = [ // [r,g,b, biyom]
  [33,138,33,B.FOREST],[49,204,49,B.FOREST],[152,204,49,B.FOREST],[150,250,150,B.WOOD],[141,186,141,B.WOOD],
  [186,141,141,B.SHRUB],[245,222,179,B.SHRUB],[218,235,157,B.WOOD],[255,213,0,B.GRASS],[240,185,103,B.GRASS],
  [71,131,181,B.WET],[250,239,115,B.FARM],[255,0,0,B.FARM],[153,147,86,B.FARM],[255,255,255,B.SNOW],
  [191,191,189,B.DESERT],[134,202,227,-1],[100,100,100,-1],
];
function classify(r, g, b, a) {
  if (a < 128) return -1;
  let best = -1, bd = 1e9;
  for (const c of IGBP) { const d = (c[0]-r)**2 + (c[1]-g)**2 + (c[2]-b)**2; if (d < bd) { bd = d; best = c[3]; } }
  return bd < 900 ? best : -1;
}

// ---------- indirme ----------
async function download(url, file) {
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return fs.readFileSync(file);
  for (let k = 0; k < 3; k++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(r.status + ' ' + url);
      const buf = Buffer.from(await r.arrayBuffer());
      fs.writeFileSync(file, buf);
      return buf;
    } catch (e) { if (k === 2) throw e; await new Promise(r => setTimeout(r, 1500)); }
  }
}

// ---------- Terrarium yükseklik ----------
const DZ = 6;
const tileCache = new Map();
async function demTile(x, y) {
  const n = 1 << DZ; x = ((x % n) + n) % n;
  const k = x + ',' + y;
  if (tileCache.has(k)) return tileCache.get(k);
  const f = path.join(DATA, 'dem', `${DZ}_${x}_${y}.png`);
  const buf = await download(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${DZ}/${x}/${y}.png`, f);
  const png = PNG.sync.read(buf);
  const e = new Float32Array(256 * 256);
  for (let i = 0; i < e.length; i++) e[i] = png.data[i*4] * 256 + png.data[i*4+1] + png.data[i*4+2] / 256 - 32768;
  tileCache.set(k, e);
  return e;
}
const mercX = lon => (lon + 180) / 360 * (256 << DZ);
const mercY = lat => { const s = Math.sin(lat * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * (256 << DZ); };

async function sampleDEM(lons, lats, w, h) {
  // önce gereken karoları yükle
  const x0 = Math.floor(mercX(lons[0]) / 256) - 1, x1 = Math.floor(mercX(lons[w-1]) / 256) + 1;
  const y0 = Math.floor(mercY(lats[0]) / 256) - 1, y1 = Math.floor(mercY(lats[h-1]) / 256) + 1;
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) await demTile(tx, ty);
  const get = (px, py) => {
    const tx = Math.floor(px / 256), ty = Math.floor(py / 256);
    const t = tileCache.get((((tx % 64) + 64) % 64) + ',' + ty);
    return t ? t[(py - ty*256) * 256 + (px - tx*256)] : 0;
  };
  const out = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    const py = mercY(lats[j]) - 0.5, iy = Math.floor(py), fy = py - iy;
    for (let i = 0; i < w; i++) {
      const px = mercX(lons[i]) - 0.5, ix = Math.floor(px), fx = px - ix;
      const a = get(ix, iy), b = get(ix+1, iy), c = get(ix, iy+1), d = get(ix+1, iy+1);
      out[j*w+i] = (a*(1-fx) + b*fx) * (1-fy) + (c*(1-fx) + d*fx) * fy;
    }
  }
  return out;
}

// ---------- vektör rasterleştirme ----------
function fillRings(mask, w, h, rings, toPx, value) {
  // çift-tek kuralıyla tarama doldurma (tüm halkalar birlikte)
  const edges = [];
  for (const ring of rings) {
    for (let k = 0; k < ring.length - 1; k++) {
      const [x1, y1] = toPx(ring[k]), [x2, y2] = toPx(ring[k+1]);
      if (y1 === y2) continue;
      edges.push(y1 < y2 ? [x1, y1, x2, y2] : [x2, y2, x1, y1]);
    }
  }
  if (!edges.length) return;
  let minY = Infinity, maxY = -Infinity;
  for (const e of edges) { if (e[1] < minY) minY = e[1]; if (e[3] > maxY) maxY = e[3]; }
  const ys = Math.max(0, Math.floor(minY)), ye = Math.min(h - 1, Math.ceil(maxY));
  if (ys > ye) return;
  edges.sort((a, b) => a[1] - b[1]);
  let active = [], ei = 0;
  for (let y = ys; y <= ye; y++) {
    const sy = y + 0.5;
    while (ei < edges.length && edges[ei][1] <= sy) active.push(edges[ei++]);
    active = active.filter(e => e[3] > sy);
    const xs = [];
    for (const e of active) if (e[1] <= sy) xs.push(e[0] + (sy - e[1]) / (e[3] - e[1]) * (e[2] - e[0]));
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const a = Math.max(0, Math.ceil(xs[k] - 0.5)), b = Math.min(w - 1, Math.floor(xs[k+1] - 0.5));
      for (let x = a; x <= b; x++) mask[y*w + x] = value;
    }
  }
}
function polysOf(geom) {
  if (!geom) return [];
  if (geom.type === 'Polygon') return [geom.coordinates];
  if (geom.type === 'MultiPolygon') return geom.coordinates;
  return [];
}
function linesOf(geom) {
  if (!geom) return [];
  if (geom.type === 'LineString') return [geom.coordinates];
  if (geom.type === 'MultiLineString') return geom.coordinates;
  return [];
}
function bboxHit(coords, bb) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const ring of coords) for (const p of (typeof ring[0] === 'number' ? [ring] : ring)) { if (p[0]<a)a=p[0]; if (p[1]<b)b=p[1]; if (p[0]>c)c=p[0]; if (p[1]>d)d=p[1]; }
  return !(c < bb[0]-1 || a > bb[2]+1 || d < bb[1]-1 || b > bb[3]+1);
}
function drawLine(mask, w, h, pts, toPx, value, thick) {
  for (let k = 0; k < pts.length - 1; k++) {
    const [x1, y1] = toPx(pts[k]), [x2, y2] = toPx(pts[k+1]);
    const n = Math.ceil(Math.hypot(x2-x1, y2-y1) * 2) + 1;
    for (let s = 0; s <= n; s++) {
      const x = x1 + (x2-x1) * s / n, y = y1 + (y2-y1) * s / n;
      for (let dy = -thick; dy <= thick; dy++) for (let dx = -thick; dx <= thick; dx++) {
        if (dx*dx + dy*dy > thick*thick + .5) continue;
        const xi = Math.floor(x + dx), yi = Math.floor(y + dy);
        if (xi >= 0 && yi >= 0 && xi < w && yi < h) mask[yi*w + xi] = Math.max(mask[yi*w + xi], value);
      }
    }
  }
}

// ---------- ana üretim ----------
let NE = null;
function loadNE() {
  if (NE) return NE;
  const rd = f => JSON.parse(fs.readFileSync(path.join(DATA, 'ne', f)));
  NE = { land: rd('ne_10m_land.geojson'), lakes: rd('ne_10m_lakes.geojson'), rivers: rd('ne_10m_rivers_lake_centerlines.geojson'), riversEu: rd('ne_10m_rivers_europe.geojson') };
  return NE;
}

async function build(m) {
  const t0 = Date.now();
  const [lon1, lat1, lon2, lat2] = m.bbox;
  const midLat = (lat1 + lat2) / 2, cos = Math.cos(midLat * Math.PI / 180);
  const W = m.W, H = Math.round(W * (lat2 - lat1) / ((lon2 - lon1) * cos));
  const w = W * F, h = H * F;
  const lons = Float64Array.from({ length: w }, (_, i) => lon1 + (i + .5) / w * (lon2 - lon1));
  const lats = Float64Array.from({ length: h }, (_, j) => lat2 - (j + .5) / h * (lat2 - lat1));
  const toPx = p => [(p[0] - lon1) / (lon2 - lon1) * w, (lat2 - p[1]) / (lat2 - lat1) * h];
  const ne = loadNE();

  // kara maskesi, göller
  const land = new Uint8Array(w * h);
  for (const f of ne.land.features) for (const poly of polysOf(f.geometry)) if (bboxHit(poly, m.bbox)) fillRings(land, w, h, poly, toPx, 1);
  const lake = new Uint8Array(w * h);
  for (const f of ne.lakes.features) if ((f.properties.scalerank ?? 0) <= 8) for (const poly of polysOf(f.geometry)) if (bboxHit(poly, m.bbox)) fillRings(lake, w, h, poly, toPx, 1);
  // nehirler (2 = büyük, 1 = küçük)
  const river = new Uint8Array(w * h);
  const addRivers = (fc, maxRank, bigRank) => { for (const f of fc.features) { const sr = f.properties.scalerank ?? 9; if (sr > maxRank || f.properties.featurecla === 'Lake Centerline') continue;
    for (const ln of linesOf(f.geometry)) if (bboxHit([ln], m.bbox)) drawLine(river, w, h, ln, toPx, sr <= bigRank ? 2 : 1, sr <= bigRank - 3 ? 1 : 0); } };
  addRivers(ne.rivers, 9, 6);
  if (m.region === 'Avrupa') addRivers(ne.riversEu, 10, 0);

  // yükseklik
  const elev = await sampleDEM(lons, lats, w, h);

  // arazi örtüsü
  const lcFile = path.join(DATA, 'lc', `${m.id}_${w}x${h}.png`);
  const lcUrl = `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual&STYLES=&CRS=EPSG:4326&BBOX=${lat1},${lon1},${lat2},${lon2}&WIDTH=${w}&HEIGHT=${h}&FORMAT=image/png&TIME=2020-01-01`;
  const lc = PNG.sync.read(await download(lcUrl, lcFile));
  const biome = new Int8Array(w * h).fill(-1);
  for (let i = 0; i < w * h; i++) biome[i] = classify(lc.data[i*4], lc.data[i*4+1], lc.data[i*4+2], lc.data[i*4+3]);
  // karada sınıfsız kalan pikselleri komşulardan doldur
  for (let pass = 0; pass < 12; pass++) {
    let left = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y*w + x; if (!land[i] || lake[i] || biome[i] >= 0) continue;
      const nb = [x>0?i-1:-1, x<w-1?i+1:-1, y>0?i-w:-1, y<h-1?i+w:-1];
      let v = -1; for (const n of nb) if (n >= 0 && land[n] && biome[n] >= 0 && biome[n] !== B.LAKE) { v = biome[n]; break; }
      if (v >= 0) biome[i] = -2 - v; else left++;
    }
    for (let i = 0; i < w*h; i++) if (biome[i] <= -2) biome[i] = -2 - biome[i];
    if (!left) break;
  }

  // paketle: R,G = yükseklik+11000 (uint16), B = biyom(4 bit) | göl<<4 | nehir(2 bit)<<5 | kara<<7
  const png = new PNG({ width: w, height: h });
  const stats = { land: 0 };
  for (let i = 0; i < w * h; i++) {
    const isLand = land[i] && !lake[i];
    let bio = isLand ? (biome[i] >= 0 ? biome[i] : B.GRASS) : (lake[i] && land[i] ? B.LAKE : B.SEA);
    if (isLand) stats.land++;
    let e = Math.round(elev[i]);
    if (isLand && e < 1) e = 1; // kıyı ovaları deniz seviyesinin altına inmesin
    if (!isLand && !lake[i] && e > -2) e = -2;
    const ev = Math.max(0, Math.min(65535, e + 11000));
    png.data[i*4] = ev >> 8; png.data[i*4+1] = ev & 255;
    png.data[i*4+2] = (bio & 15) | ((lake[i] && land[i]) ? 16 : 0) | ((isLand ? river[i] : 0) << 5) | (isLand ? 128 : 0);
    png.data[i*4+3] = 255;
  }
  const buf = PNG.sync.write(png, { colorType: 6, deflateLevel: 9 });
  const meta = { id: m.id, name: m.name, region: m.region, bbox: m.bbox, W, H, F };

  // vektör çizgiler (karo biriminde ×20 tamsayı): nehirler ve kıyılar
  const toTile = p => [(p[0] - lon1) / (lon2 - lon1) * W, (lat2 - p[1]) / (lat2 - lat1) * H];
  const inside = q => q[0] >= -1 && q[1] >= -1 && q[0] <= W + 1 && q[1] <= H + 1;
  const vec = (pts, tol, minLen) => { // bbox içinde parçalara böl, sadeleştir, kodla
    const out = []; let cur = [];
    const flush = () => { if (cur.length >= 2) { const s = simplify(cur, tol); let len = 0; for (let k = 1; k < s.length; k++) len += Math.hypot(s[k][0]-s[k-1][0], s[k][1]-s[k-1][1]); if (len >= minLen) out.push(s.flatMap(q => [Math.round(q[0]*20), Math.round(q[1]*20)])); } cur = []; };
    for (const p of pts) { const q = toTile(p); if (inside(q)) cur.push(q); else flush(); }
    flush(); return out;
  };
  const rivers = [];
  const addRiv = (fc, maxRank, bigRank) => { for (const f of fc.features) { const sr = f.properties.scalerank ?? 9; if (sr > maxRank || f.properties.featurecla === 'Lake Centerline') continue;
    for (const ln of linesOf(f.geometry)) if (bboxHit([ln], m.bbox)) for (const p of vec(ln, .18, 2)) rivers.push([sr <= bigRank - 3 ? 3 : sr <= bigRank ? 2 : 1, p]); } };
  addRiv(ne.rivers, 9, 6);
  if (m.region === 'Avrupa') addRiv(ne.riversEu, 10, 0);
  const coast = [];
  for (const f of ne.land.features) for (const poly of polysOf(f.geometry)) if (bboxHit(poly, m.bbox)) for (const ring of poly) for (const p of vec(ring, .12, .6)) coast.push(p);
  for (const f of ne.lakes.features) if ((f.properties.scalerank ?? 0) <= 8) for (const poly of polysOf(f.geometry)) if (bboxHit(poly, m.bbox)) for (const ring of poly) for (const p of vec(ring, .12, .6)) coast.push(p);

  fs.writeFileSync(path.join(OUT, `${m.id}.js`),
    `(window.SANCAK_MAPS=window.SANCAK_MAPS||{})[${JSON.stringify(m.id)}]=${JSON.stringify({ ...meta, rivers, coast, img: 'data:image/png;base64,' + buf.toString('base64') })};\n`);

  // küçük önizleme (menü kartı)
  const tw = 200, th = Math.round(200 * h / w);
  const th_ = new PNG({ width: tw, height: th });
  const PAL = [[64,104,128],[196,176,112],[214,196,128],[132,150,84],[86,116,64],[176,160,110],[222,200,150],[110,140,110],[240,240,240],[90,140,170]];
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
    const sx = Math.floor(x * w / tw), sy = Math.floor(y * h / th), i = sy*w + sx;
    const isLand = land[i] && !lake[i];
    let c = isLand ? PAL[biome[i] >= 0 ? biome[i] : 1] : lake[i] ? PAL[9] : PAL[0];
    const e = elev[i], e2 = elev[Math.min(w*h-1, i + w + 1)];
    let k = isLand ? 1 + clamp((e - e2) * 0.004, -0.35, 0.35) : 1 + clamp(e / 6000, -0.4, 0);
    const o = (y*tw + x) * 4;
    th_.data[o] = clamp(c[0]*k, 0, 255); th_.data[o+1] = clamp(c[1]*k, 0, 255); th_.data[o+2] = clamp(c[2]*k, 0, 255); th_.data[o+3] = 255;
  }
  const thumb = 'data:image/png;base64,' + PNG.sync.write(th_).toString('base64');
  console.log(`${m.id}: ${W}x${H} karo, ${w}x${h} px, kara %${(stats.land / (w*h) * 100).toFixed(0)}, ${(buf.length/1024).toFixed(0)} KB, ${((Date.now()-t0)/1000).toFixed(1)} sn`);
  return { ...meta, thumb };
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
function simplify(pts, tol) { // Douglas–Peucker
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let md = 0, mi = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-9;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / L; if (d > md) { md = d; mi = i; } }
    if (md > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

const only = process.argv.slice(2);
const idxFile = path.join(OUT, 'index.js');
let index = [];
if (fs.existsSync(idxFile)) { try { index = JSON.parse(fs.readFileSync(idxFile, 'utf8').replace(/^window\.SANCAK_MAP_LIST=/, '').replace(/;\s*$/, '')); } catch {} }
for (const m of MAPS) {
  if (only.length && !only.includes(m.id)) continue;
  const meta = await build(m);
  index = index.filter(x => x.id !== m.id); index.push(meta);
}
index.sort((a, b) => MAPS.findIndex(m => m.id === a.id) - MAPS.findIndex(m => m.id === b.id));
fs.writeFileSync(idxFile, 'window.SANCAK_MAP_LIST=' + JSON.stringify(index) + ';\n');
console.log('tamam:', index.map(m => m.id).join(', '));
