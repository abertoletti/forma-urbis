import { fileURLToPath } from 'node:url';
import { validatePart } from '../protocol/shapes/index.mjs';

// Editable starting geometry only. All dimensions in metres are illustrative.
const box = (u,v,h) => ({shape:'cuboid',u,v,h});
const roof = (u,v,h) => ({shape:'gable',axis:'v',u,v,h});
const arcade = (width,bays) => ({shape:'arcade',width,bays,height:5.8,depth:1,pier:.56,spring:3,rise:2});
const tower = (x,y) => ({shape:'prism',center:[x,y],radius:5,sides:4,rotation:45,h:[0,26]});
const group = (name,parts,options) => ({shape:'component',name,parts,...options});
const court = height => ({shape:'polygon',points:[[-15,-14],[15,-14],[15,14],[-15,14]],holes:[[[-8,-7],[8,-7],[8,7],[-8,7]]],h:[0,height]});

export const templates = {
  bay:[arcade(5,1),box([0,5],[0,1],[5.8,6.1])],
  roofSlope:[{shape:'profile',points:[[0,0],[6,2.4],[6,2.65],[0,.25]],depth:9}],
  portal:[{shape:'arcade',width:4,bays:1,height:6,depth:.5,pier:.45,spring:3.7,rise:1.55}],
  bifora:[{shape:'arcade',width:2.5,bays:2,height:2.7,depth:.3,pier:.18,spring:1.8,rise:.49},
    box([-.1,2.6],[-.08,.38],[-.16,0])],
  palace:[court(16),group('cornice',[box([-15.3,15.3],[-14.3,-13.7],[15,16])],{detail:'square',material:'stone'})],
  tower:[tower(0,0),group('merlons',[box([-3.5,-2.6],[-3.5,-2.6],[26,27])],{repeat:4,turn:90,detail:'square'})],
  basilica:[box([-6,6],[-18,18],[0,16]),roof([-6,6],[-18,18],[16,16.3,20]),
    {shape:'apse',center:[0,18],radius:6,direction:'+v',h:[0,14]},
    group('aisles',[box([6,11],[-18,18],[0,10])],{repeat:2,turn:180})],
  townHall:[arcade(24,5),box([0,24],[0,13],[5.8,14]),tower(19,8)],
  portico:[arcade(24,5),box([0,24],[0,4],[5.8,6.2])],
  gate:[{...arcade(10,1),height:10,pier:2,depth:5,rise:3},tower(-3,2),tower(13,2)],
  theatre:[box([-12,12],[-16,-8],[0,14]),{shape:'horseshoe',center:[0,0],semiaxes:[11,10],thickness:2,arc_half_angle:125,h:[0,13]}],
  cloister:[court(9),group('gallery',[{shape:'colonnade',from:[-6,-6],to:[6,-6],n:7,radius:.22,h:[0,4]}],{repeat:4,turn:90,detail:'district'})],
};

export function template(name) {
  if (!Object.hasOwn(templates,name)) throw new Error('Choose a template: ' + Object.keys(templates).join(', '));
  const result = group(name,structuredClone(templates[name]),{offset:[0,0,0],rotation:0,scale:[1,1,1],
    basis:{illustrative:'Schema iniziale da adattare alle misure e alle fonti del luogo.'}});
  const issues = validatePart(result);
  if (issues.length) throw new Error(issues.join('; '));
  return result;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { console.log(JSON.stringify(template(process.argv[2]),null,2)); }
  catch (e) { console.error(e.message); process.exitCode = 1; }
}
