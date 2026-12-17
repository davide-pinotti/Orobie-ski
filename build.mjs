import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {extname} from 'node:path';
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.webp':'image/webp','.woff2':'font/woff2'};
const assets={};
for(const name of await readdir('public',{recursive:true,withFileTypes:true})){
 if(!name.isFile())continue;
 const path=name.parentPath+'/'+name.name;
 assets[path.slice('public'.length)]=[types[extname(path)]||'text/plain',(await readFile(path)).toString('base64')];
}
await mkdir('dist/server',{recursive:true});
await writeFile('dist/server/index.js','const assets='+JSON.stringify(assets)+';\n'+await readFile('worker/index.js','utf8'));
