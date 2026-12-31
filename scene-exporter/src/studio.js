import * as THREE from 'three';
import { HTMLExporter } from 'three/addons/exporters/HTMLExporter.js';
import { createScene } from './showcase3d.js';
import { createFlag } from './ribbon.js';
import { loadModel } from './model.js';

const el = id => document.getElementById(id);
const status = (message, error=false) => { el('status').textContent=message; el('status').classList.toggle('error',error); };
const exporter = new HTMLExporter();
const samples = {};
let renderer, imported, current, currentName, mixer, clip;
let controller = null, loading = false, still = false, position = 0, lastTime = 0;
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let azimuth=.38, elevation=.24, zoom=1, dragging, oldURL='';
const duration = () => THREE.MathUtils.clamp(Number(el('seconds').value)||4,.05,60);
const modelActive = () => currentName==='model';
const clock = t => Math.floor(t/60)+':'+(t%60).toFixed(2).padStart(5,'0');
const clearLink = () => {
 if(oldURL) URL.revokeObjectURL(oldURL);
 oldURL=''; el('last').hidden=true; el('last').removeAttribute('href');
 status('Standalone file · Zero playback scripts');
};
function controls(){
 const button=el('play');
 button.setAttribute('aria-label',playing?'Pause':'Play');
 el('playicon').setAttribute('d',playing?'M5 3h3v14H5zM12 3h3v14h-3z':'M5 3L17 10L5 17z');
 el('clock').textContent=clock(position*duration()); el('total').textContent=clock(duration());
 el('seek').value=Math.round(10000*position);
 el('seek').style.setProperty('--at',100*position+'%');
}
function draw(p){
 const {scene,camera}=current;
 if(clip) mixer.setTime(Math.min(clip.duration-1e-7,p*clip.duration));
 if(modelActive()){
   current.update(p,1,el('camera').value==='orbit',azimuth,elevation,zoom);
 }else current.update(p*current.duration,el('camera').value==='fixed');
 renderer.render(scene,camera);
}
function play(now){
 if(!controller && !loading && playing && now-lastTime >= 1000/60-1){
  position+=Math.min(.12,(now-lastTime)/1000)/duration();
  if(position>=1){
    if(el('loop').checked)position%=1;
    else {position=1; playing=false;}
  }
  draw(position); controls(); lastTime=now;
 }
 requestAnimationFrame(play);
}
function settings(){
 el('motion').setAttribute('aria-pressed', !still);
 el('still').setAttribute('aria-pressed', still);
 el('timing').hidden=el('looplabel').hidden=still;
 el('q').textContent=el('quality').value+'%';
 el('qlabel').hidden=el('format').value==='image/png';
 el('bg').querySelector('[value=alpha]').disabled=el('format').value==='image/jpeg';
 if(el('bg').value==='alpha'&&el('format').value==='image/jpeg')el('bg').value='#f0efeb';
 if(modelActive())current.scene.background=el('bg').value==='alpha'?null:new THREE.Color(el('bg').value);
 const count=still?1:Math.ceil(duration()*Number(el('fps').value))+(el('loop').checked?0:1);
 el('frames').textContent=count+' frame'+(count===1?'':'s');
 const width=Number(el('width').value);
 el('dim').textContent=width+' × '+(width*5/8);
 clearLink();
 if(count*width*width*5/8>125e6)status('Large export. Reduce resolution or frame rate if memory is limited.');
 controls(); draw(position);
}
function bindClip(){
 if(mixer)mixer.stopAllAction();
 clip = modelActive()?current.clips[Number(el('clip').value)] : current.animation;
 if(clip && clip.duration<=0)clip=null;
 mixer=new THREE.AnimationMixer(current.scene);
 if(clip)mixer.clipAction(clip).play();
 position=0;
 el('seconds').value=clip?THREE.MathUtils.clamp(+clip.duration.toFixed(4),.05,60):4;
}
function selectScene(){
 const name=el('scene').value;
 if(name!=='model'&&!samples[name])samples[name]=(name==='flag'?createFlag:createScene)(renderer);
 currentName=name; current=modelActive()?imported:samples[name];
 el('title').textContent=modelActive()?imported.name:(name==='flag'?'Fabric Study':'Beacon Island');
 el('title').title=el('title').textContent;
 el('hint').textContent=modelActive()?'Drag to rotate · Scroll to zoom · Double-click to reset':'Drop a self-contained GLB or glTF file to load your own scene.';
 el('caption').textContent=modelActive()?'Local model':(name==='flag'?'Skinned mesh · 175 bones':'Live Three.js preview');
 renderer.domElement.classList.toggle('grab',modelActive());
 const options=modelActive()?[['orbit','Full orbit'],['fixed','Fixed view']]:[['scene','Scene motion'],['fixed','Fixed view']];
 el('camera').replaceChildren(...options.map(([v,label])=>new Option(label,v)));
 el('cliplabel').hidden=!modelActive() || current.clips.length===0;
 el('bglabel').hidden=!modelActive();
 if(modelActive()){
   el('clip').replaceChildren(...current.clips.map((c,i)=>new Option(c.name||'Clip '+(i+1),String(i))),new Option('No clip','-1'));
   if(current.clips.length)el('camera').value='fixed';
 }
 azimuth=.38; elevation=.24; zoom=1;
 bindClip();settings();
}
function lock(busy){
 for(const id of ['settings','scene','open','play','seek'])el(id).disabled=busy;
}
async function openFile(file){
 if(!file || controller || loading)return;
 if(!/\.(glb|gltf)$/i.test(file.name)){status('Choose a self-contained .glb or .gltf file.',true);return;}
 loading=true;lock(true);el('export').disabled=true;status('Reading local model…');
 try{
   const next=await loadModel(file,renderer);
   next.name=file.name.replace(/\.gl(?:b|tf)$/i,'');
   const old=imported;
   imported=next;
   if(!el('scene').querySelector('option[value=model]'))el('scene').add(new Option('Your model','model'));
   el('scene').value='model';
   selectScene();
   old?.dispose();
 } catch(error){status(error.message,true);}
 finally{loading=false;lock(false);el('export').disabled=false;el('file').value='';}
}
async function save(){
 if(controller){controller.abort();return;}
 if(!still&&!el('seconds').reportValidity())return;
 const abort=new AbortController();
 controller=abort;lock(true);clearLink();
 el('progress').hidden=false;el('bar').style.width='0%';el('action').textContent='Cancel export';el('export').classList.add('cancel');
 const {scene,camera}=current;
 const width=Number(el('width').value), seconds=duration();
 const name=el('title').textContent.replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,90)||'Scene';
 const progress=(n,total)=>{
   el('bar').style.width=(100*n/total)+'%';
   status('Rendering '+n+' of '+total+' frames');
 };
 try{
  renderer.setSize(width,width*5/8,false);
  const html=await exporter.parseAsync(scene,camera,{
   renderer, duration:still?null:seconds, fps:Number(el('fps').value),
   loop:el('loop').checked, type:el('format').value, quality:Number(el('quality').value)/100,
   render:t=>draw(still?position:t/seconds),signal:abort.signal,onProgress:progress
  });
  const blob=new Blob([html],{type:'text/html'});
  const link=el('last');
  oldURL=URL.createObjectURL(blob);link.href=oldURL;
  link.download=name+(still?'-still':'')+'.html';link.hidden=false;link.click();
  status('Exported '+(blob.size/1048576).toFixed(2)+' MB · HTML + CSS');
 } catch(err){status(err.name==='AbortError'?'Export cancelled.':err.message,err.name!=='AbortError');}
 finally{
  controller=null;lock(false);el('progress').hidden=true;el('action').textContent='Export HTML';el('export').classList.remove('cancel');
  renderer.setSize(960,600,false);draw(position);lastTime=performance.now();
 }
}
function start(){
 const probe=document.createElement('canvas');
 probe.width=probe.height=1;
 if(!probe.toDataURL('image/webp').startsWith('data:image/webp;')){
   el('format').querySelector('[value="image/webp"]').remove();
   el('format').value='image/jpeg';
 }
 renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
 renderer.setSize(960,600,false);renderer.setClearColor(0,0);
 const canvas=renderer.domElement;
 el('stage').appendChild(canvas);
 el('scene').onchange=selectScene;
 el('open').onclick=()=>el('file').click();
 el('file').onchange=()=>openFile(el('file').files[0]);
 window.addEventListener('dragover',e=>{e.preventDefault();if(!controller&&!loading)el('drop').hidden=false;});
 window.addEventListener('dragleave',e=>{if(!e.relatedTarget)el('drop').hidden=true;});
 window.addEventListener('drop',e=>{e.preventDefault();el('drop').hidden=true;openFile(e.dataTransfer.files[0]);});
 el('motion').onclick=()=>{still=false;settings();};
 el('still').onclick=()=>{still=true; playing=false;settings();};
 el('settings').oninput=e=>{if(e.target.id==='clip')bindClip();settings();};
 el('play').onclick=()=>{playing=!playing;if(playing&&position>=1)position=0;lastTime=performance.now();controls();};
 el('seek').oninput=()=>{position=Number(el('seek').value)/10000;playing=false;controls();draw(position);};
 el('export').onclick=save;
 canvas.onpointerdown=e=>{if(modelActive()&&!controller&&!loading){dragging=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);}};
 canvas.onpointermove=e=>{
  if(!dragging||controller||loading)return;
  azimuth-=(e.clientX-dragging[0])*.01;elevation=THREE.MathUtils.clamp(elevation+(e.clientY-dragging[1])*.01,-.25,1.45);
  dragging=[e.clientX,e.clientY];clearLink();draw(position);
 };
 canvas.onlostpointercapture=()=>dragging=null;
 canvas.onwheel=e=>{if(!modelActive()||controller||loading)return;e.preventDefault();zoom=THREE.MathUtils.clamp(zoom*Math.exp(-e.deltaY*.001),.6,2.2);clearLink();draw(position);};
 canvas.ondblclick=()=>{if(modelActive()&&!controller&&!loading){azimuth=.38;elevation=.24;zoom=1;clearLink();draw(position);}};
 selectScene();lastTime=performance.now();requestAnimationFrame(play);
}
try{start();}catch(err){status('Unable to start the 3D preview. '+err.message,true);lock(true);el('export').disabled=true;}
