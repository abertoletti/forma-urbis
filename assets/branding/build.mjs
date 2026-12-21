// Run from this directory with npm ci && npm run build.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { openSync } from 'fontkit';
import sharp from 'sharp';

process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const read = file => readFileSync(file,'utf8');
const {palette:p,wordmark} = JSON.parse(read('visual-tokens.json'));
const fontPath = 'node_modules/@fontsource/fraunces/';
const font = openSync(fontPath+'files/fraunces-latin-'+wordmark.weight+'-normal.woff');
const inventory = [];
function save(file,content,width,height) {
  mkdirSync(dirname(file),{recursive:true});
  writeFileSync(file,content);
  inventory.push({file,width,height,sha256:createHash('sha256').update(content).digest('hex')});
}
const svg = (w,h,body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>\n`;
const rect = (w,h,fill,rx=0) => `<rect width="${w}" height="${h}" fill="${fill}" rx="${rx}"/>`;
const group = (body,x,y,s=1) => `<g transform="translate(${x} ${y}) scale(${s})">${body}</g>`;
const vector = (file,w,h,body) => save(file,svg(w,h,body),w,h);
async function raster(file,source,w,h=w) {
  const bytes = await sharp(Buffer.from(source),{density:w > 512 && h === w ? 864 : 288}).resize(w,h).png().toBuffer();
  save(file,bytes,w,h);
  return bytes;
}
function lettering(text,color,size,tracking=wordmark.trackingEm) {
  const run = font.layout(text);
  let x=0;
  const paths = run.glyphs.map((g,i) => {
    const path = `<path transform="translate(${x} 0)" d="${g.path.toSVG()}"/>`;
    x+=run.positions[i].xAdvance + Math.round(font.unitsPerEm*tracking);
    return path;
  }).join('');
  const scale = size/font.unitsPerEm;
  return {body:`<g fill="${color}" transform="scale(${scale} ${-scale})">${paths}</g>`,width:Math.ceil(x*scale)};
}
const source = read('source/symbol.svg').split('</title>')[1].split('</svg>')[0].trim();
const mark = (front,side,sun) => source.replaceAll(p.ink,front).replaceAll(p.brick,side).replaceAll(p.sun,sun);
const dark = mark(p.paper,p.clay,p.gold);
const word = (color) => lettering('Forma Urbis',color,77);
const W = word(p.ink).width + 120;
const lockup = (symbol,color) => group(symbol,0,0)+group(word(color).body,111,75);
for (const [variant,symbol,color] of [['color',source,p.ink],['reverse',dark,p.paper],['black',mark('#111','#111','#111'),'#111'],['white',mark('#fff','#fff','#fff'),'#fff']]) {
  vector('brand/symbol-'+variant+'.svg',96,96,symbol);
  vector('brand/wordmark-'+variant+'.svg',W-108,96,group(word(color).body,0,75));
  vector('brand/logo-'+variant+'.svg',W,96,lockup(symbol,color));
  await raster('brand/symbol-'+variant+'-512.png',svg(96,96,symbol),512);
  await raster('brand/logo-'+variant+'-1536.png',svg(W,96,lockup(symbol,color)),1536,Math.round(1536*96/W));
}
const icon = (r,scale=.78) => rect(96,96,p.ink,r)+group(dark,48*(1-scale),48*(1-scale),scale);
vector('masters/app-icon.svg',96,96,icon(0));
await raster('masters/app-icon-1024.png',svg(96,96,icon(0)),1024);
await raster('orca/forma-urbis.png',svg(96,96,icon(20)),1024);
const favicon = svg(96,96,icon(19,.88));
save('web/favicon.svg',favicon,96,96);
for (const size of [16,32,48,192,512]) await raster('web/icons/icon-'+size+'.png',favicon,size);
await raster('web/apple-touch-icon.png',svg(96,96,icon(0)),180);
// Multi-resolution ICO with lossless PNG entries.
const sizes = [16,32,48], header = Buffer.alloc(6+16*sizes.length);
header.writeUInt16LE(1,2);
header.writeUInt16LE(sizes.length,4);
let offset = header.length;
const icons = sizes.map((n,i)=>{
  const png = readFileSync('web/icons/icon-'+n+'.png');
  const pos = 6+16*i;
  header[pos]=header[pos+1]=n;
  header.writeUInt16LE(1,pos+4);
  header.writeUInt16LE(32,pos+6);
  header.writeUInt32LE(png.length,pos+8);
  header.writeUInt32LE(offset,pos+12);
  offset+=png.length;
  return png;
});
save('web/favicon.ico',Buffer.concat([header,...icons]));
const skyline = Array.from({length:10},(_,i)=>group(mark('#285048','#285048','#285048'),32+i*119,517,1.12)).join('');
const social = rect(1200,630,p.ink)+skyline+group(lockup(dark,p.paper),105,170,990/W)
  +group(lettering('Atlante storico delle città italiane',p.paper,44,-.018).body,112,431);
vector('social/cover.svg',1200,630,social);
await raster('social/cover.png',svg(1200,630,social),1200,630);
const palette = Object.values(p).map((hex,i)=>group(rect(154,70,hex,10)
  +group(lettering(hex,p.ink,22,0).body,6,104),64+184*i,749)).join('');
const board = rect(1200,925,'#F1EBDD')+rect(1200,370,p.paper)
 +group(lockup(source,p.ink),95,88,1000/W)
 +group(rect(1200,310,p.ink)+group(lockup(dark,p.paper),70,91,726/W)
 +group(rect(190,190,p.paper,42)+group(icon(20),17,17,1.625),933,60),0,370)+palette;
await raster('preview.png',svg(1200,925,board),1200,925);
save('source/Fraunces-LICENSE.txt',read(fontPath+'LICENSE'));
writeFileSync('inventory.json',JSON.stringify(inventory,null,2)+'\n');
