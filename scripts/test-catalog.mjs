import assert from 'node:assert/strict';
import fs from 'node:fs';
import {catalog} from '../public/map/catalog.js';
import {resorts} from '../public/map/geo.js';
for(const id in resorts){
 const input=JSON.parse(fs.readFileSync('public/map/'+id+'.json'));
 const {items,choices}=catalog(input);
 const names=choices.map(({main:f})=>f.kind+':'+(f.name||f.label));
 assert.equal(new Set(names).size,names.length);
 assert(items.every(f=>(f.name||f.label)&&choices.some(c=>c.key===f.choice)));
 assert.equal(items.length,input.length);
 if(id==='foppolo'){
  assert.equal(choices.find(g=>g.main.name==='Canalino per Foppolo').parts.length,5);
  assert(!items.some(f=>f.area));
 }
 console.log(id,choices.length,'voci univoche');
}
