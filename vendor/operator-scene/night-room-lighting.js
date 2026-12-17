import {add,sub,mul,dot,cross,unit,cameraOrigin,cameraDepth,projectWorld,unprojectAtDepth,receiverFrame,makeScreenLight,stationTriangles,makeBVH,visible,makeActorSurface} from './screen-room-lighting.js';
export {projectWorld,cameraDepth,visible};
export const STAGE_SIZE=724,BACKDROP=[23,25,27];
export const BULB_IMAGE=Object.freeze({x:468,y:148});
const linear=v=>v/255<=.04045?v/255/12.92:((v/255+.055)/1.055)**2.4;
const srgb=v=>255*(v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055);
const baseLinear=BACKDROP.map(linear),silver=[.96,1,1.025];
export const paperCoverage=(r,g,b,a)=>Math.max(0,a*(1-(r*.2126+g*.7152+b*.0722)/255));
export const lightPixel=energy=>baseLinear.map((v,c)=>Math.min(255,srgb(v+Math.max(0,energy)*silver[c])));
export function projectOntoFloor(light,point){
 if(light[2]<=0||point[2]<0||point[2]>=light[2])return null;
 const t=light[2]/(light[2]-point[2]);return [light[0]+(point[0]-light[0])*t,light[1]+(point[1]-light[1])*t,0];
}
export function sceneLayout(width,height){
 const size=Math.min(650,height*.76,width*1.28),bottom=Math.max(14,Math.min(28,height*.025)),left=Math.max(18,Math.min(44,width*.03))-144/STAGE_SIZE*size,top=height-bottom-size,scale=size/STAGE_SIZE;
 return {width,height,size,bottom,left,top,scale,lamp:{x:left+BULB_IMAGE.x*scale,y:top+BULB_IMAGE.y*scale}};
}
export function makeReceiver(camera,{wallDepth=2100,cornerRadius=40}={}){
 const eye=cameraOrigin(camera),frame=receiverFrame(camera),back=mul(frame.front,-1),radius=cornerRadius,curveDepth=wallDepth-radius;
 return function receiverAt(x,y){
  const direction=sub(unprojectAtDepth([x,y],camera.distance,camera),eye),dv=dot(direction,back),dh=direction[2],candidates=[];
  if(dh<0){const t=-eye[2]/dh,p=add(eye,mul(direction,t));if(t>0&&cameraDepth(p,camera)<=curveDepth+1e-6)candidates.push({point:p,normal:[0,0,1],surface:'floor',t})}
  if(dv>0){const t=wallDepth/dv,p=add(eye,mul(direction,t));if(p[2]>=radius-1e-6)candidates.push({point:p,normal:frame.front,surface:'backdrop',t})}
  if(radius>0){
   const a=dv*dv+dh*dh,b=2*(-curveDepth*dv+(eye[2]-radius)*dh),c=curveDepth*curveDepth+(eye[2]-radius)**2-radius*radius,discriminant=b*b-4*a*c;
   if(discriminant>=0)for(const t of [(-b-Math.sqrt(discriminant))/(2*a),(-b+Math.sqrt(discriminant))/(2*a)]){
    const depth=t*dv,h=eye[2]+t*dh;if(t<=0||depth<curveDepth-1e-6||depth>wallDepth+1e-6||h<0||h>radius)continue;
    candidates.push({point:add(eye,mul(direction,t)),normal:add(mul(frame.front,(depth-curveDepth)/radius),[0,0,(radius-h)/radius]),surface:'curve',t});
   }
  }
  return candidates.sort((a,b)=>a.t-b.t)[0]||null;
 };
}
export function makeBulbScene(geometry,{image=BULB_IMAGE,depth=1900,radius=19,sampleCount=12,power=12000}={}){
 const camera=geometry.table.projection,position=unprojectAtDepth([image.x,image.y],depth,camera),physicalRadius=radius*depth/camera.focalLength;
 // Invisible furniture uses the same camera and dimensions as its original drawing.
 const triangles=stationTriangles(geometry,makeScreenLight(geometry)),tree=makeBVH(triangles),actor=makeActorSurface(geometry),receiverAt=makeReceiver(camera);
 const disk=[];for(let i=0;i<sampleCount;i++){const r=Math.sqrt((i+.5)/sampleCount),a=i*Math.PI*(3-Math.sqrt(5));disk.push([r*Math.cos(a),r*Math.sin(a),Math.sqrt(1-r*r)])}
 return {camera,position,image,physicalRadius,disk,power,tree,actor,receiverAt,triangles,wallDepth:2100};
}
export function incidentAt(point,normal,scene){
 const toward=unit(sub(point,scene.position)),right=unit(cross(toward,Math.abs(toward[2])>.95?[0,1,0]:[0,0,1])),up=cross(toward,right);
 return scene.disk.map(([x,y,z])=>{
  const offset=add(add(mul(right,x),mul(up,y)),mul(toward,z)),sample=add(scene.position,mul(offset,scene.physicalRadius)),direction=sub(sample,point),distance2=dot(direction,direction),cosine=Math.max(0,dot(normal,unit(direction))),energy=cosine*scene.power/(distance2*scene.disk.length);return {sample,energy};
 });
}
export function receiverLighting(x,y,scene){
 const receiver=scene.receiverAt(x,y);if(!receiver)return {receiver:null,energy:0,terms:[],unoccluded:0};
 let energy=0,unoccluded=0;const terms=[];
 for(const sample of incidentAt(receiver.point,receiver.normal,scene)){
  unoccluded+=sample.energy;if(!sample.energy||!visible(scene.tree,sample.sample,receiver.point))continue;energy+=sample.energy;
  for(const [u,v]of scene.actor.crossings(sample.sample,receiver.point))if(u>=0&&u<STAGE_SIZE-1&&v>=0&&v<STAGE_SIZE-1)terms.push({x:u,y:v,energy:sample.energy});
 }
 return {receiver,energy,terms,unoccluded};
}
export function sampleCoverage(mask,x,y){
 const xx=Math.floor(x),yy=Math.floor(y);if(xx<0||yy<0||xx>=STAGE_SIZE-1||yy>=STAGE_SIZE-1)return 0;
 const p=yy*STAGE_SIZE+xx,fx=x-xx,fy=y-yy;return ((mask[p]*(1-fx)+mask[p+1]*fx)*(1-fy)+(mask[p+STAGE_SIZE]*(1-fx)+mask[p+STAGE_SIZE+1]*fx)*fy)/255;
}
