// roomFinishIntegration: shared reader/writer white finish and physical skirting.
import {injectRoomSurface} from "../../room-surface.mjs";
import {finishedReceiver} from "../../reader-room-finish.mjs";
import {finishPixels,finishRGB,wallTone} from "../../room-finish.mjs";
// powerCableIntegration: source-relative connection and bounded dynamic geometry.
import {CableShadow} from '../../cable-mesh.mjs';
import {makeBulbScene} from './night-room-lighting.js';
import {makeDaylight} from './day-room-lighting.js';
import {createBulbRenderer} from './night-room-renderer.js';
import {pageThreadPath} from './night-room-thread-path.js';
import {cross,sub,unit,makeBVH} from './screen-room-lighting.js';
const N=724;
export function packScene(tree){
 const nodes=[],triangles=[];
 function visit(branch){
  const index=nodes.length;nodes.push(null);const first=triangles.length;
  if(branch.items)triangles.push(...branch.items);else{visit(branch.left);visit(branch.right)}
  nodes[index]=[...branch.min.map(v=>v-.001),nodes.length,...branch.max.map(v=>v+.001),first,branch.items?.length||0,0,0,0];return index;
 }
 visit(tree);return {nodes:new Float32Array(nodes.flat()),triangles:new Float32Array(triangles.flatMap(t=>[...t.a,0,...sub(t.b,t.a),0,...sub(t.c,t.a),0])),nodeCount:nodes.length,triangleCount:triangles.length};
}
function compile(gl,type,source){const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {const error=gl.getShaderInfoLog(shader);gl.deleteShader(shader);throw Error(error)}return shader}
export async function createSwingRenderer(stage,puppet,geometry,options={}){
 const gl=stage.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:true});if(!gl)throw Error('WebGL 2 is unavailable');
 const ownedTextures=new Set(),ownedShaders=new Set();let program,vao,disposed=false;
 const deleteTexture=t=>{if(t){gl.deleteTexture(t);ownedTextures.delete(t)}};
 function dispose(){if(disposed)return;disposed=true;for(const t of ownedTextures)gl.deleteTexture(t);ownedTextures.clear();for(const s of ownedShaders)gl.deleteShader(s);ownedShaders.clear();if(program)gl.deleteProgram(program);if(vao)gl.deleteVertexArray(vao)}
 try{
 const response=await fetch(options.shaderURL||new URL('./swing-light.frag',import.meta.url),{signal:options.signal});if(!response.ok)throw Error('Could not load the lighting shader');
 const fragment=injectRoomSurface(await response.text()),vertex='#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.0-1.0,0,1);}',vs=compile(gl,gl.VERTEX_SHADER,vertex);ownedShaders.add(vs);const fs=compile(gl,gl.FRAGMENT_SHADER,fragment);ownedShaders.add(fs);program=gl.createProgram();
 gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);vao=gl.createVertexArray();gl.bindVertexArray(vao);
 const scene=makeBulbScene(geometry),cable=geometry.cable.dynamic?new CableShadow(scene,options.connection().points,geometry.cable.worldRadius,geometry.table.projection,makeBVH):null,packed=packScene(scene.tree),art=createBulbRenderer(document.createElement('canvas'),puppet,geometry),frames=[],masks=new WeakMap();let positions,normals,maskTop=0,maskHeight=N,layout,samples=0;
 if(options.finish?.enabled)scene.receiverAt=finishedReceiver(scene.camera,options.finish);
 const locations=new Map(),at=name=>{if(!locations.has(name))locations.set(name,gl.getUniformLocation(program,name));return locations.get(name)};
 const texture=(data,width,height,internal=gl.RGBA32F,format=gl.RGBA,type=gl.FLOAT,linear=false)=>{
  if(width>gl.getParameter(gl.MAX_TEXTURE_SIZE)||height>gl.getParameter(gl.MAX_TEXTURE_SIZE))throw Error('Lighting texture exceeds this device limit');const t=gl.createTexture();ownedTextures.add(t);gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,linear?gl.LINEAR:gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,linear?gl.LINEAR:gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,internal,width,height,0,format,type,data);return t;
 };
 const nodes=texture(packed.nodes,packed.nodeCount*3,1),triangles=texture(packed.triangles,packed.triangleCount*3,1),camera=scene.camera,angle=camera.azimuth*Math.PI/180,paperPoint=scene.actor.point(319,690),paperNormal=unit(cross(sub(scene.actor.point(440,455),paperPoint),sub(scene.actor.point(300,280),paperPoint)));
 gl.uniform4f(at('uCamera'),Math.sin(angle),Math.cos(angle),camera.distance,camera.eyeHeight);gl.uniform3f(at('uProjection'),camera.focalLength,camera.horizon,camera.centerX);gl.uniform3fv(at('uPaperPoint'),paperPoint);gl.uniform3fv(at('uPaperNormal'),paperNormal);gl.uniform1i(at('uNodeCount'),packed.nodeCount);gl.uniform1f(at('uRadius'),scene.physicalRadius);
 const daylight=makeDaylight(camera);gl.uniform3fv(at('uDayLight'),daylight.position);gl.uniform1f(at('uDayRadius'),daylight.physicalRadius);gl.uniform1f(at('uDayPower'),daylight.power);gl.uniform1f(at('uDayAmbient'),daylight.ambient);gl.uniform1f(at('uDayFloor'),daylight.floorAlbedo);
 const bind=(name,unit,t)=>{gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(at(name),unit)};
 const finish=options.finish?.enabled?options.finish:null;
 gl.uniform1f(at('uRoomEnabled'),finish?1:0);
 let wallFinish,floorFinish;
 if(finish){
  const upload=floor=>{const t=texture(finishPixels(finish,floor),finish.textureSize,finish.textureSize,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,true);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.generateMipmap(gl.TEXTURE_2D);return t;};
  wallFinish=upload(false);floorFinish=upload(true);
  gl.uniform1f(at('uDayFloor'),finish.floorReflectance);gl.uniform1f(at('uFloorGrain'),finish.floorGrain);gl.uniform1f(at('uRoomShadows'),finish.shadowStrength);gl.uniform1f(at('uRoomTile'),finish.tileMetres);gl.uniform1f(at('uSkirtingHeight'),finish.skirtingHeight);gl.uniform1f(at('uSkirtingDepth'),finish.skirtingDepth);
  gl.uniform3fv(at('uTrimColor'),finishRGB(finish.trimColor).map(v=>v/255));gl.uniform3fv(at('uWallTone'),wallTone(finish));
 }
 function uploadMask(frame){
   const previous=masks.get(frame);if(previous)deleteTexture(previous);
   const c=document.createElement('canvas');c.width=N;c.height=maskHeight;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.translate(0,-maskTop);ctx.drawImage(frame.actor,0,0);
   for(const thread of frame.threads){ctx.globalAlpha=thread.opacity;ctx.lineWidth=thread.width;ctx.strokeStyle='#000';ctx.lineCap='round';ctx.stroke(new Path2D(pageThreadPath(thread,layout)))}
   const raw=ctx.getImageData(0,0,N,maskHeight).data,alpha=new Uint8Array(N*maskHeight);for(let i=0;i<alpha.length;i++)alpha[i]=raw[i*4+3];masks.set(frame,texture(alpha,N,maskHeight,gl.R8,gl.RED,gl.UNSIGNED_BYTE,true));
 }
 function prepare(frame){
  if(frames.includes(frame))return;
  frames.push(frame);art.prepare(frame);
  if(layout)uploadMask(frame);
 }
 function setFrames(next){
  for(const frame of frames.slice()){
   if(next.includes(frame))continue;
   frames.splice(frames.indexOf(frame),1);deleteTexture(masks.get(frame));masks.delete(frame);art.release(frame);
  }
  for(const frame of next)prepare(frame);
 }
 function resize(next){
  layout=next;const scale=Math.min(options.resolutionScale??.5,Math.sqrt((options.maxPixels??1048576)/(next.width*next.height))),width=Math.max(1,Math.round(next.width*scale)),height=Math.max(1,Math.round(next.height*scale));stage.width=width;stage.height=height;gl.viewport(0,0,width,height);
  const p=new Float32Array(width*height*4),n=new Float32Array(p.length);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const receiver=scene.receiverAt(((x+.5)*next.width/width-next.left)/next.scale,((y+.5)*next.height/height-next.top)/next.scale),i=(y*width+x)*4;
   if(receiver){p.set([...receiver.point,receiver.surface==='skirting'?3:receiver.surface==='floor'?1:2],i);n.set(receiver.normal,i)}
  }
  if(positions)deleteTexture(positions);if(normals)deleteTexture(normals);positions=texture(p,width,height);normals=texture(n,width,height);gl.uniform2f(at('uResolution'),width,height);
  maskTop=Math.floor(Math.min(-24,(-next.top-4)/next.scale));maskHeight=N-maskTop;gl.uniform2f(at('uMaskSize'),N,maskHeight);gl.uniform1f(at('uMaskTop'),maskTop);
  for(const frame of frames)uploadMask(frame);
  diagnostics.preparations++;diagnostics.resolution=[width,height];
 }
 const diagnostics={backend:'WebGL2',triangles:packed.triangleCount,nodes:packed.nodeCount,preparations:0,draws:0,screenShadows:false,lastLight:null,finish:finish?{...finish}:null,daylight:{position:daylight.position,radius:daylight.physicalRadius,receiver:'shared-floor-and-curved-backdrop'}};
 Object.defineProperty(diagnostics,'resources',{enumerable:true,get:()=>({textures:ownedTextures.size,shaders:ownedShaders.size,programs:disposed?0:1,frames:frames.length,disposed})});
 function draw(frame,{position=scene.position,darkness=1,nightFinish=false,on=true,moving=false,connection=options.connection?.(),computerPowered=connection?.connected??true}={}){
  if(cable&&connection&&cable.update(connection.points,connection.revision,packed)){
   gl.bindTexture(gl.TEXTURE_2D,nodes);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,packed.nodeCount*3,1,gl.RGBA,gl.FLOAT,packed.nodes);
   gl.bindTexture(gl.TEXTURE_2D,triangles);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,packed.triangleCount*3,1,gl.RGBA,gl.FLOAT,packed.triangles);
   diagnostics.cableRevision=connection.revision;
  }
  art.drawArtwork(frame,darkness,{computerPowered,connection});gl.useProgram(program);bind('uPositions',0,positions);bind('uNormals',1,normals);bind('uNodes',2,nodes);bind('uTriangles',3,triangles);bind('uPaper',4,masks.get(frame));
  if(finish){bind('uWallFinish',5,wallFinish);bind('uFloorFinish',6,floorFinish);}
  const count=12;if(samples!==count){const offsets=new Float32Array(36);for(let i=0;i<count;i++){const radius=Math.sqrt((i+.5)/count),a=i*Math.PI*(3-Math.sqrt(5));offsets.set([radius*Math.cos(a),radius*Math.sin(a),Math.sqrt(1-radius*radius)],i*3)}gl.uniform3fv(at('uDisk[0]'),offsets);gl.uniform1i(at('uSampleCount'),count);samples=count}
  gl.uniform3fv(at('uLight'),position);gl.uniform1f(at('uDarkness'),darkness);gl.uniform1i(at('uNightFinish'),nightFinish?1:0);gl.uniform1f(at('uPower'),on?scene.power:0);gl.drawArrays(gl.TRIANGLES,0,3);diagnostics.draws++;diagnostics.lastLight=[...position];diagnostics.samples=count;
 }
 function pixelAt(x,y){const bytes=new Uint8Array(4);gl.readPixels(Math.max(0,Math.min(stage.width-1,Math.round(x*stage.width/layout.width))),Math.max(0,Math.min(stage.height-1,stage.height-1-Math.round(y*stage.height/layout.height))),1,1,gl.RGBA,gl.UNSIGNED_BYTE,bytes);return [...bytes]}
 return {prepare,setFrames,resize,draw,scene,diagnostics,pixelAt,dispose,getError:()=>gl.getError(),finish:()=>gl.finish()};
 }catch(error){dispose();throw error}
}
