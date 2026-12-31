import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { rollup } from 'rollup';

const folder = fileURLToPath( new URL( '.', import.meta.url ) );
const repo = fileURLToPath( new URL( '../', import.meta.url ) );
const tool = join( folder, 'Scene-Exporter.html' );
const text=path=>readFile(path,'utf8');
const pack=async (path,mime)=>'data:'+mime+';base64,'+(await readFile(repo+'examples/jsm/libs/'+path)).toString('base64');
const bundle=await rollup({
 input:join( folder, 'src/studio.js' ),
 plugins:[{
  name:'embedded',
  resolveId(id){
   if(id==='three')return repo+'build/three.module.js';
   if(id.startsWith('three/addons/'))return repo+'examples/jsm/'+id.slice(13);
   if(id==='embedded-decoders')return id;
  },
  async load(id){
   if(id==='embedded-decoders'){
    const draco={js:await pack('draco/gltf/draco_wasm_wrapper.js','text/javascript'),wasm:await pack('draco/gltf/draco_decoder.wasm','application/wasm')};
    return 'export const draco='+JSON.stringify(draco)+';';
   }
  }
 }]
});
const {output}=await bundle.generate({format:'iife'});
const license=await text(repo+'LICENSE');
const apache=await text(repo+'node_modules/@playwright/test/LICENSE');
const credits=license+'\n\n'+license.replace('Copyright © 2010-2026 three.js authors','Meshoptimizer. Copyright (C) 2016-2026, by Arseny Kapoulkine')+'\n\nDraco decoder. Copyright The Draco Authors. Licensed under the Apache License, Version 2.0.\n'+apache;
const js='/*! '+credits+' */\n'+output[0].code;
await writeFile(tool,(await text( join( folder, 'src/studio.html' ) )).replace('/*BUNDLE*/',()=>js.replace(/<\/script/gi,'<\\/script')));
await bundle.close();
console.log(tool, js.length);
