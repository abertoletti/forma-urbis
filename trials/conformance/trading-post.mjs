
import fs from 'node:fs';
import {execFileSync,spawnSync} from 'node:child_process';
import {join, resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const repo=resolve(process.argv[2] ?? '.'), cli=join(repo,"tools/city.mjs");
const directory=fs.mkdtempSync(join(tmpdir(),'conformita-emporio-'));
process.chdir(directory);
console.log('Pacchetti temporanei:', directory);
const run=(...args)=>JSON.parse(execFileSync(process.execPath,[cli,...args],{encoding:'utf8'}));
const raw=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8'});
const write=(file,obj)=>fs.writeFileSync(file,JSON.stringify(obj,null,2)+'\n');
const collections=Object.fromEntries(["sources","evidence","claims","revisions","scenes"].map(k=>[k,k+'.json']));
const manifest={protocol:"2.0",id:'emporio-fittizio',name:'Emporio fittizio (vettore sintetico)',origin:[10,45],years:[-7,5],collections};
const sources=['lapide',"edition1","edition2"].map(id=>({id,title:'Fonte sintetica '+id,author:'Autore fittizio',reference:'Fondo simulato '+id,version:'Edizione simulata 1',reuse:'Materiale sintetico'}));
const e=(id,source,observation)=>({id,source,witness:'lapide',locator:'Riga simulata '+id,observation,limits:'Caso sintetico senza valore storico'});
const evidence=[e("before","edition1",'Menziona l’argine nel 6 a.C. e data i lavori tra 2 a.C. e 2 d.C.')];
const a=(id,property,value,evidence,opposing=[])=>({id,subject:'argine',property,value,precision:"estimated",evidence,opposing,rationale:'Cronologia del vettore sintetico'});
const claims=[a("start","constructionPeriod",[-2,2],["before"]),a('attestato',"attestation",-6,["before"])];
const r=(id,claim,evidence,previous=null,state="accepted",data='2026-01-01')=>({id,claim,previous,state,author:'Curatore simulato',date: data,rationale:'Revisione del vettore sintetico',evidence});
const revisions=[r('inizio-r1',"start",["before"]),r('attestato-r1','attestato',["before"])];
const phases=[{id:'registro',type:"event",year:-6,base:{revision:'attestato-r1'}},{id:"constructionPeriod",type:"construction",from:-2,to:2,base:{revision:'inizio-r1'}}];
const scenes=[{id:'porto',name:'Porto simulato',objects:[{id:'argine',name:'Argine simulato',geometry:{type:"line",points:[[0,0],[10,0],[10,8]],width:2},bases:{points:{illustrative:'Tracciato di prova'},width:{illustrative:'Misura di prova'}},phases}]}];
const p={manifest,sources,evidence,claims,revisions,scenes};
const writeCityPackage=()=>{for(const [k,f] of Object.entries(collections)) write(f,p[k]);};
write("city.json",manifest);
writeCityPackage();
console.log("before",run("validate","city.json","--publication"));
execFileSync(process.execPath,[cli,"export","city.json",'--output','prima.json']);
evidence.push(e("rereading","edition2",'Lettura corretta: termine nel 3 d.C.'));
claims.push({...a('data-corretta',"constructionPeriod",[-2,3],["rereading"],["before"]),uncertainty:{to:[2,4]}});
revisions.push({...r('inizio-r2',"start",["rereading"],'inizio-r1',"contested",'2026-01-02'),roles:{rereading:"opposing"}});
write('durante.json',p);
const during=raw("impact",'durante.json',"sources",'lapide');
assert.equal(during.status,0);
assert.match(during.stderr,/outdated revision inizio-r1/);
const impact=JSON.parse(during.stdout);
assert.ok(impact.uses.some(use=>use.field==="phases/costruzione" && use.revision==='inizio-r1'));
console.log("during",during.status,during.stderr.trim(),impact);
revisions.push({...r('inizio-r3',"start",["rereading"],'inizio-r2',"superseded",'2026-01-03'),replacedBy:'data-corretta'},r('corretta-r1','data-corretta',["rereading"],null,"accepted",'2026-01-03'));
Object.assign(phases[1],{to:3,base:{revision:'corretta-r1'}});
writeCityPackage();
console.log("after",run("validate","city.json","--publication"),run("history","city.json",'prima.json'));
execFileSync(process.execPath,[cli,"export","city.json",'--output','dopo.json']);
for(const [year,...expected] of [[-7,"presence_unknown",0,false,[]],[-6,"presence_unknown",0,false,['registro']],[-5,"presence_unknown",0,false,[]],[-2,"under_construction",0,false,[]],[-1,"under_construction",.25,true,[]],[1,"under_construction",.5,true,[]],[2,"under_construction",.75,true,[]],[3,"present",1,true,[]],[5,"present",1,true,[]]]){
 const result=run("state","city.json",String(year));
 assert.deepEqual(result,run("state",'dopo.json',String(year)));
 const {condition,value,visible,events}=result.scenes[0].objects[0];
 assert.deepEqual([condition,value,visible,events],expected);
 console.log(year,condition,value,visible,events);
}
const zero=raw("state",'dopo.json','0');
assert.equal(zero.status,1);
console.log('zero',zero.status,zero.stderr.trim());
const Ajv=(await import(pathToFileURL(join(repo,'node_modules/ajv/dist/ajv.js')))).default;
const schema=JSON.parse(fs.readFileSync(join(repo,"protocol/schema.json")));
const validate=new Ajv().compile(schema);
for(const name of ["before","during","after"]) assert.ok(validate(JSON.parse(fs.readFileSync(name+'.json'))));
console.log('Schema draft-07 con Ajv caricato direttamente: prima, durante, dopo validi');
p.scenes[0].objects[0].geometry.points[1]=[0,0];
assert.ok(validate(p));
write('linea-degenere.json',p);
const line=raw("validate",'linea-degenere.json');
assert.equal(line.status,1);
console.log('linea degenere',line.status,line.stderr.trim());

const {yearIndex,yearFromIndex,prepareCity,cityStateAt}=await import(pathToFileURL(join(repo,"protocol/engine.mjs")));
const published=JSON.parse(fs.readFileSync('dopo.json'));
const engine=prepareCity(published);
const selections=[];
for(let i=yearIndex(-3);i<=yearIndex(4);i++) {
 const year=yearFromIndex(i);
 selections.push(year);
 assert.deepEqual(cityStateAt(engine,year),run("state",'dopo.json',String(year)));
}
assert.deepEqual(selections,[-3,-2,-1,1,2,3,4]);
for(const year of [3,-1,2,1]) {
 assert.deepEqual(cityStateAt(engine,year),run("state",'dopo.json',String(year)));
}
console.log('Indici del cursore e salti',selections);
const long=structuredClone(published);
long.manifest.years[1]=1999;
long.claims.find(a=>a.id==='data-corretta').value[1]=1999;
delete long.claims.find(a=>a.id==='data-corretta').uncertainty;
long.scenes[0].objects[0].phases[1].to=1999;
write('cantiere-lungo.json',long);

// Lettore indipendente, limitato alle fasi presenti in questo vettore.
// Enumera gli anni civili senza chiamare motore o conversione del cursore.
function interpreteOfVettore(object,year) {
 const construction=object.phases.find(phase=>phase.type==="construction");
 const years=[];
 for(let current=construction.from;current<=construction.to;current++) {
  if(current!==0) years.push(current);
 }
 const started=year>=construction.from;
 const finished=year>=construction.to;
 const value=finished ? 1 : started ? years.indexOf(year)/(years.length-1) : 0;
 return {
  id:object.id,
  condition:finished ? "present" : started ? "under_construction" : "presence_unknown",
  value,
  visible:value>0,
  phase:started ? construction.id : null,
  events:object.phases.filter(phase=>phase.type==="event" && phase.year===year).map(phase=>phase.id),
 };
}

for(const [file,cityPackage,years] of [
 ['dopo.json',published,[-7,-6,-5,-2,-1,1,2,3,5]],
 ['cantiere-lungo.json',long,[-2,-1,1,2]],
]) {
 for(const year of years) {
  const {description,...data}=run("state",file,String(year)).scenes[0].objects[0];
  assert.equal(typeof description,'string');
  assert.deepEqual(data,interpreteOfVettore(cityPackage.scenes[0].objects[0],year),file+' / '+year);
  console.log('Lettore indipendente',file,year,data.value,data.visible);
 }
}
