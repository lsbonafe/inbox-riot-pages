import {add,mul,receiverFrame,visible} from './screen-room-lighting.js';
import {incidentAt} from './night-room-lighting.js';
const srgb=v=>255*(v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055);
export function makeDaylight(camera){
 const axes=receiverFrame(camera),position=add(add(mul(axes.right,-450),mul(axes.front,camera.distance-1250)),[0,0,1050]),disk=Array.from({length:12},(_,i)=>{const r=Math.sqrt((i+.5)/12),a=i*Math.PI*(3-Math.sqrt(5));return [r*Math.cos(a),r*Math.sin(a),Math.sqrt(1-r*r)]});
 return {position,physicalRadius:220,power:240000,ambient:.84,floorAlbedo:.84,disk};
}
export function daylightAt(receiver,scene,source,coverage=()=>0){
 let energy=0,unoccluded=0;
 for(const term of incidentAt(receiver.point,receiver.normal,source)){
  unoccluded+=term.energy;if(!term.energy||!visible(scene.tree,term.sample,receiver.point))continue;
  let opacity=0;for(const [x,y]of scene.actor.crossings(term.sample,receiver.point))opacity=Math.max(opacity,coverage(x,y));energy+=term.energy*(1-opacity);
 }
 const albedo=1+(source.floorAlbedo-1)*receiver.normal[2],linear=albedo*(source.ambient+energy);
 return {energy,unoccluded,linear,pixel:Math.min(255,srgb(linear))};
}
