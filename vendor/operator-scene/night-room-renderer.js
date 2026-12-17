// powerCableIntegration: source-relative connection and bounded dynamic geometry.
import {darkenComputer} from '../../cable-art.mjs';
import {paintCrt} from '../../crt-glass.mjs';
import {STAGE_SIZE,makeBulbScene,paperCoverage,lightPixel,receiverLighting,sampleCoverage} from './night-room-lighting.js';
import {pageThreadPath} from './night-room-thread-path.js';
const make=(w,h=w)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
function displayPatch(pixels,geometry){
 const panel=make(STAGE_SIZE),ctx=panel.getContext('2d'),emission=ctx.createImageData(STAGE_SIZE,STAGE_SIZE),source=pixels.data;
 const [x0,y0,x1,y1]=geometry.screenSearch,center=geometry.notebook.screen.reduce((p,q)=>[p[0]+q[0]/4,p[1]+q[1]/4],[0,0]),seed=Math.round(center[1])*STAGE_SIZE+Math.round(center[0]),seen=new Uint8Array(STAGE_SIZE*STAGE_SIZE),queue=[seed];seen[seed]=1;
 // Select the display's existing white pixels, preserving its drawn edges.
 for(let n=0;n<queue.length;n++){
  const p=queue[n],at=p*4;emission.data[at]=source[at]*228/255;emission.data[at+1]=source[at+1]*236/255;emission.data[at+2]=source[at+2]*240/255;emission.data[at+3]=source[at+3];
  for(const q of [p-1,p+1,p-STAGE_SIZE,p+STAGE_SIZE]){
   const x=q%STAGE_SIZE,y=Math.floor(q/STAGE_SIZE),i=q*4;if(x<x0||x>x1||y<y0||y>y1||seen[q])continue;
   if(source[i+3]&&(source[i]+source[i+1]+source[i+2])/3>36){seen[q]=1;queue.push(q)}
  }
 }
 ctx.putImageData(emission,0,0);return panel;
}
export function createBulbRenderer(stage,canvas,geometry){
 const scene=makeBulbScene(geometry),ctx=canvas.getContext('2d'),cache=new WeakMap(),frames=[];let rendered=new WeakMap(),layout,generation=0;
 const diagnostics={receiver:'floor-and-curved-backdrop',wholeSceneWallProjection:false,sourceSamples:scene.disk.length,screenLight:true,screenSceneIllumination:false,screenShadows:false,canonicalFrames:true,contactHeights:geometry.table.legs.concat(geometry.chair.legs).map(l=>l.worldFoot[2])};
 function prepare(frame){
  if(cache.has(frame))return cache.get(frame);frames.push(frame);
  const ink=make(STAGE_SIZE),i=ink.getContext('2d',{willReadFrequently:true});i.drawImage(frame.image,0,0,STAGE_SIZE,STAGE_SIZE);const pixels=i.getImageData(0,0,STAGE_SIZE,STAGE_SIZE),display=displayPatch(pixels,geometry);
  for(let at=0;at<pixels.data.length;at+=4){const a=paperCoverage(pixels.data[at],pixels.data[at+1],pixels.data[at+2],pixels.data[at+3]);pixels.data[at]=8;pixels.data[at+1]=9;pixels.data[at+2]=10;pixels.data[at+3]=a}i.putImageData(pixels,0,0);
  i.save();i.globalAlpha=.14;i.filter='blur(3px)';i.drawImage(display,0,0);i.restore();i.drawImage(display,0,0);
  const caster=make(STAGE_SIZE),c=caster.getContext('2d',{willReadFrequently:true});c.drawImage(frame.actor,0,0);
  // Paper apertures retain their original alpha; white paint is not a new hole.
  for(const thread of frame.threads.filter(t=>!t.straight)){c.globalAlpha=thread.opacity;c.lineWidth=thread.width;c.strokeStyle='#000';c.lineCap='round';c.stroke(new Path2D(thread.d))}
  const raw=c.getImageData(0,0,STAGE_SIZE,STAGE_SIZE).data,mask=new Uint8Array(STAGE_SIZE*STAGE_SIZE);for(let p=0;p<mask.length;p++)mask[p]=raw[p*4+3]
  const result={ink,mask};cache.set(frame,result);return result;
 }
 function casterMask(frame,next){
  const base=cache.get(frame).mask,straight=frame.threads.filter(t=>t.straight);if(!straight.length)return base;
  const caster=make(STAGE_SIZE),c=caster.getContext('2d',{willReadFrequently:true}),pixels=c.createImageData(STAGE_SIZE,STAGE_SIZE);
  for(let p=0;p<base.length;p++)pixels.data[p*4+3]=base[p];c.putImageData(pixels,0,0);
  for(const thread of straight){c.globalAlpha=thread.opacity;c.lineWidth=thread.width;c.lineCap='round';c.stroke(new Path2D(pageThreadPath(thread,next)))}
  const raw=c.getImageData(0,0,STAGE_SIZE,STAGE_SIZE).data,mask=new Uint8Array(base.length);for(let p=0;p<mask.length;p++)mask[p]=raw[p*4+3];return mask;
 }
 async function resize(next){
  const masks=new WeakMap(),coverage=new Uint8Array(STAGE_SIZE*STAGE_SIZE);
  for(const frame of frames){const mask=casterMask(frame,next);masks.set(frame,mask);for(let p=0;p<mask.length;p++)coverage[p]=Math.max(coverage[p],mask[p])}
  const thisGeneration=++generation,w=Math.ceil(next.width/2),h=Math.ceil(next.height/2),staticEnergy=new Float32Array(w*h),terms=[];let shadowedFloor=0,shadowedBackdrop=0,dynamicBackdropTerms=0;
  for(let y=0;y<h;y++){
   for(let x=0;x<w;x++){
    const p=y*w+x,sx=(x+.5)*next.width/w,sy=(y+.5)*next.height/h,physical=receiverLighting((sx-next.left)/next.scale,(sy-next.top)/next.scale,scene);staticEnergy[p]=physical.energy;
    if(physical.energy<physical.unoccluded-1e-8){if(physical.receiver.surface==='backdrop')shadowedBackdrop++;else shadowedFloor++}
    for(const term of physical.terms)if(sampleCoverage(coverage,term.x,term.y)>0){terms.push({pixel:p,...term});if(physical.receiver.surface==='backdrop')dynamicBackdropTerms++}
   }
   if(y%8===0){await new Promise(requestAnimationFrame);if(thisGeneration!==generation)return false}
  }
  const nextRendered=new WeakMap();
  for(const frame of frames){
   const mask=masks.get(frame),energy=new Float32Array(staticEnergy);for(const term of terms)energy[term.pixel]-=term.energy*sampleCoverage(mask,term.x,term.y);
   const background=make(w,h),c=background.getContext('2d'),image=c.createImageData(w,h);
   for(let p=0;p<energy.length;p++){const rgb=lightPixel(energy[p]);image.data[p*4]=rgb[0];image.data[p*4+1]=rgb[1];image.data[p*4+2]=rgb[2];image.data[p*4+3]=255}c.putImageData(image,0,0);nextRendered.set(frame,background);
   await new Promise(requestAnimationFrame);if(thisGeneration!==generation)return false;
  }
  rendered=nextRendered;layout=next;const dpr=Math.min(devicePixelRatio||1,2);stage.width=Math.round(layout.width*dpr);stage.height=Math.round(layout.height*dpr);
  Object.assign(diagnostics,{shadowedFloorPixels:shadowedFloor,shadowedBackdropPixels:shadowedBackdrop,dynamicShadowTerms:terms.length,dynamicBackdropTerms,generation:thisGeneration});return true;
 }
 function release(frame){
  const index=frames.indexOf(frame);if(index>=0)frames.splice(index,1);
  cache.delete(frame);rendered.delete(frame);
  if(offFrame===frame){offFrame=null;offInk=null}
 }
 let offFrame,offInk;
 function unpoweredInk(frame){
  if(offFrame===frame)return offInk;offFrame=frame;offInk=make(STAGE_SIZE);const c=offInk.getContext('2d',{willReadFrequently:true});c.drawImage(frame.image,0,0,STAGE_SIZE,STAGE_SIZE);const p=c.getImageData(0,0,STAGE_SIZE,STAGE_SIZE);
  for(let at=0;at<p.data.length;at+=4){const a=paperCoverage(p.data[at],p.data[at+1],p.data[at+2],p.data[at+3]);p.data[at]=8;p.data[at+1]=9;p.data[at+2]=10;p.data[at+3]=a}c.putImageData(p,0,0);return offInk;
 }
 function drawArtwork(frame,darkness=1,{computerPowered=true}={}){
  const prepared=prepare(frame),ink=computerPowered?prepared.ink:unpoweredInk(frame),blend=Math.max(0,Math.min(1,darkness));ctx.clearRect(0,0,canvas.width,canvas.height);ctx.save();ctx.scale(canvas.width/STAGE_SIZE,canvas.height/STAGE_SIZE);
  if(blend===0||blend===1)ctx.drawImage(blend===0?frame.image:ink,0,0,STAGE_SIZE,STAGE_SIZE);
  else{
   // Add weighted premultiplied colours so silhouettes retain their coverage.
   ctx.globalAlpha=blend;ctx.drawImage(ink,0,0);ctx.globalCompositeOperation='lighter';ctx.globalAlpha=1-blend;ctx.drawImage(frame.image,0,0,STAGE_SIZE,STAGE_SIZE);
  }
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  if(geometry.notebook.aperture)paintCrt(ctx,geometry,frame.image,{powered:computerPowered,darkness:blend,size:STAGE_SIZE});
  else if(!computerPowered)darkenComputer(ctx,geometry);
  ctx.restore();
 }
 function draw(frame,theme='dark'){
  drawArtwork(frame,theme==='light'?0:1);if(theme==='light')return;const background=rendered.get(frame);if(!background||!layout)return;
  const c=stage.getContext('2d');c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,stage.width,stage.height);c.drawImage(background,0,0,stage.width,stage.height);
 }
 return {prepare,release,resize,draw,drawArtwork,light:{position:scene.position,image:scene.image,radius:scene.physicalRadius},diagnostics};
}
