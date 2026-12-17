// powerCableIntegration: source-relative connection and bounded dynamic geometry.
export const add=(a,b)=>a.map((v,i)=>v+b[i]);
export const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export const mul=(a,k)=>a.map(v=>v*k);
export const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const unit=a=>mul(a,1/(Math.hypot(...a)||1));
const mean=points=>mul(points.reduce((a,p)=>add(a,p),[0,0,0]),1/points.length);
export function cameraDepth(p,c){const a=c.azimuth*Math.PI/180;return c.distance-Math.sin(a)*p[0]+Math.cos(a)*p[1]}
export function projectWorld(p,c){const a=c.azimuth*Math.PI/180,z=cameraDepth(p,c);return [c.centerX+c.focalLength*(Math.cos(a)*p[0]+Math.sin(a)*p[1])/z,c.horizon+c.focalLength*(c.eyeHeight-p[2])/z]}
export function unprojectAtDepth(p,z,c){const a=c.azimuth*Math.PI/180,x=(p[0]-c.centerX)*z/c.focalLength;return [Math.cos(a)*x-Math.sin(a)*(z-c.distance),Math.sin(a)*x+Math.cos(a)*(z-c.distance),c.eyeHeight-(p[1]-c.horizon)*z/c.focalLength]}
export function unprojectAtHeight(p,h,c){return unprojectAtDepth(p,c.focalLength*(c.eyeHeight-h)/(p[1]-c.horizon),c)}
export function cameraOrigin(c){const a=c.azimuth*Math.PI/180;return [Math.sin(a)*c.distance,-Math.cos(a)*c.distance,c.eyeHeight]}
export function intersectPlane(origin,direction,point,normal){const d=dot(direction,normal);return Math.abs(d)<1e-9?null:dot(sub(point,origin),normal)/d}

export function makeScreenLight(g){
 if (g.notebook.shell) {
  const polygon=g.notebook.worldScreen, position=mean(polygon), keyboard=unprojectAtHeight(g.keyboardContact,g.table.height+5,g.table.projection);
  const crossSection=cross(sub(polygon[1],polygon[0]),sub(polygon[3],polygon[0]));
  let normal=unit(crossSection);if(dot(normal,sub(keyboard,position))<0)normal=mul(normal,-1);
  return {intensity:8,position,normal,polygon:g.notebook.screen,worldPolygon:polygon,center:projectWorld(position,g.table.projection),area:Math.hypot(...crossSection),samples:polygon.map(p=>mean([p,position])),keyboard,topHeight:g.notebook.worldLid[0][2],base:mean(g.notebook.worldLid.slice(2))};
 }
 const c=g.table.projection,lid=g.notebook.lid,hinge=lid.slice(2).reverse().map(p=>unprojectAtHeight(p,g.table.height+4,c)),base=mean(hinge),right=sub(hinge[1],hinge[0]);
 const topAt=h=>mean(lid.slice(0,2).map(p=>unprojectAtHeight(p,h,c))),f0=dot(right,sub(topAt(0),base)),f1=dot(right,sub(topAt(1),base)),topHeight=-f0/(f1-f0);
 const up=sub(topAt(topHeight),base);let normal=unit(cross(right,up));
 const keyboard=unprojectAtHeight(g.keyboardContact,g.table.height+5.25,c);if(dot(normal,sub(keyboard,base))<0)normal=mul(normal,-1);
 const eye=cameraOrigin(c),onPlane=p=>{const d=sub(unprojectAtDepth(p,c.distance,c),eye),t=intersectPlane(eye,d,base,normal);return add(eye,mul(d,t))};
 const worldPolygon=g.notebook.screen.map(onPlane),position=mean(worldPolygon),area=Math.hypot(...cross(sub(worldPolygon[1],worldPolygon[0]),sub(worldPolygon[3],worldPolygon[0])));
 const samples=[];for(let j=0;j<2;j++)for(let i=0;i<2;i++){const u=(i+.5)/2,v=(j+.5)/2;const a=add(mul(worldPolygon[0],1-u),mul(worldPolygon[1],u)),b=add(mul(worldPolygon[3],1-u),mul(worldPolygon[2],u));samples.push(add(mul(a,1-v),mul(b,v)))}
 return {intensity:8,position,normal,polygon:g.notebook.screen,worldPolygon,center:projectWorld(position,c),area,samples,keyboard,topHeight,base};
}
function triangle(a,b,c,id){const normal=unit(cross(sub(b,a),sub(c,a)));return {a,b,c,normal,id,min:a.map((v,i)=>Math.min(v,b[i],c[i])),max:a.map((v,i)=>Math.max(v,b[i],c[i]))}}
function quad(out,a,b,c,d,id){out.push(triangle(a,b,c,id),triangle(a,c,d,id))}
function prism(out,top,bottom,id){for(let i=1;i<top.length-1;i++){out.push(triangle(top[0],top[i],top[i+1],id));out.push(triangle(bottom[0],bottom[i+1],bottom[i],id))}for(let i=0;i<top.length;i++){const j=(i+1)%top.length;quad(out,top[i],bottom[i],bottom[j],top[j],id)}}
export function stationTriangles(g,source){
 const out=[],lower=(points,h)=>points.map(p=>[p[0],p[1],p[2]-h]);
 prism(out,g.table.worldTop,lower(g.table.worldTop,g.table.thickness),'desk');prism(out,g.chair.worldSeat,lower(g.chair.worldSeat,g.chair.seatThickness),'seat');
 for(const [kind,legs]of [['desk-leg',g.table.legs],['chair-leg',g.chair.legs]])for(const leg of legs)prism(out,leg.vertices.slice(0,8),leg.vertices.slice(8),kind);
 const back=g.chair.backVertices;prism(out,back.filter((_,i)=>i%2===0),back.filter((_,i)=>i%2===1),'chair-back');
 const c=g.table.projection,eye=cameraOrigin(c),lid=g.notebook.lid.map(p=>{const d=sub(unprojectAtDepth(p,c.distance,c),eye);return add(eye,mul(d,intersectPlane(eye,d,source.base,source.normal)))});if(g.notebook.shell)for(const face of g.notebook.shell)quad(out,...face,'display');else quad(out,...lid,'display');
 const outline=g.notebook.base,base=[outline[0],outline[1],outline[2],[outline[4][0],outline[4][1]-5]].map(p=>unprojectAtHeight(p,g.table.height+5,c));prism(out,base,lower(base,5),'keyboard');
 if(g.cable?.worldPoints){
  const points=g.cable.worldPoints,r=g.cable.worldRadius;
  if(!g.cable.dynamic)for(let i=0;i<points.length-1;i++){
   const a=points[i],b=points[i+1],tangent=unit(sub(b,a)),right=unit(cross(tangent,Math.abs(tangent[2])>.95?[0,1,0]:[0,0,1])),up=cross(tangent,right),ring=p=>Array.from({length:4},(_,n)=>add(p,add(mul(right,r*Math.cos(n*Math.PI/2)),mul(up,r*Math.sin(n*Math.PI/2)))));
   const front=ring(a),back=ring(b);for(let n=0;n<4;n++)quad(out,front[n],back[n],back[(n+1)%4],front[(n+1)%4],'power-cord');
  }
  const socket=g.cable.outlet,axes=receiverFrame(c),rectangle=(center,w,h)=>[[-1,1],[1,1],[1,-1],[-1,-1]].map(([x,y])=>add(center,add(mul(axes.right,x*w/2),[0,0,y*h/2]))),face=rectangle(socket.center,socket.width,socket.height);
  prism(out,face,face.map(p=>add(p,mul(axes.front,-socket.depth))),'power-outlet');
  const plugCenter=add(socket.center,mul(axes.front,socket.plugDepth)),plug=rectangle(plugCenter,socket.plugWidth,socket.plugHeight);if(!g.cable.dynamic)prism(out,plug,plug.map(p=>add(p,mul(axes.front,-socket.plugDepth))),'power-plug');
  if(g.cable.integrated){const contact=g.cable.anchor,connector=[[contact[0],contact[1]-1.2],[578,466],[577.8,469.4],[contact[0],468.2]].map(p=>unprojectAtHeight(p,g.table.height+4,c));prism(out,connector,connector.map(p=>add(p,[0,0,-2])),'laptop-plug');}
 }
 return out;
}
export function rayTriangle(origin,direction,t){
 const e1=sub(t.b,t.a),e2=sub(t.c,t.a),p=cross(direction,e2),d=dot(e1,p);if(Math.abs(d)<1e-9)return null;
 const inv=1/d,s=sub(origin,t.a),u=dot(s,p)*inv;if(u<0||u>1)return null;const q=cross(s,e1),v=dot(direction,q)*inv;if(v<0||u+v>1)return null;const distance=dot(e2,q)*inv;return distance>1e-6?distance:null;
}
function bounds(items){return {min:[0,1,2].map(i=>Math.min(...items.map(t=>t.min[i]))),max:[0,1,2].map(i=>Math.max(...items.map(t=>t.max[i])))}}
export function makeBVH(triangles){const b=bounds(triangles);if(triangles.length<=8)return {...b,items:triangles};const axis=b.max.map((v,i)=>v-b.min[i]).indexOf(Math.max(...b.max.map((v,i)=>v-b.min[i]))),sorted=triangles.toSorted((a,b)=>(a.min[axis]+a.max[axis])-(b.min[axis]+b.max[axis])),middle=Math.floor(sorted.length/2);return {...b,left:makeBVH(sorted.slice(0,middle)),right:makeBVH(sorted.slice(middle))}}
function hitsBounds(o,d,b,limit){let lo=0,hi=limit;for(let i=0;i<3;i++){if(Math.abs(d[i])<1e-12){if(o[i]<b.min[i]||o[i]>b.max[i])return false;continue}let a=(b.min[i]-o[i])/d[i],z=(b.max[i]-o[i])/d[i];if(a>z)[a,z]=[z,a];lo=Math.max(lo,a);hi=Math.min(hi,z);if(lo>hi)return false}return true}
export function intersectScene(tree,origin,direction,limit=Infinity){
 let result=null,best=limit;
 const visit=node=>{
  if(!hitsBounds(origin,direction,node,best))return;
  if(node.items){
   for(const t of node.items){
    const distance=rayTriangle(origin,direction,t);
    if(distance!==null&&distance<best){best=distance;result={point:add(origin,mul(direction,distance)),normal:t.normal,id:t.id,distance}}
   }
  }else{visit(node.left);visit(node.right)}
 };
 visit(tree);return result;
}
export function visible(tree,from,to){
 const direction=sub(to,from),limit=1-1e-4;
 const blocked=node=>{if(!hitsBounds(from,direction,node,limit))return false;if(node.items)return node.items.some(t=>{const d=rayTriangle(from,direction,t);return d!==null&&d<limit});return blocked(node.left)||blocked(node.right)};
 return !blocked(tree);
}
export function sampleIncident(point,source,tree){
 return source.samples.map(sample=>{const d=sub(sample,point),r=Math.hypot(...d);if(r<1e-6)return {direction:[0,0,0],energy:0,sample};const toward=mul(d,1/r),emission=Math.max(0,-dot(source.normal,toward));if(!emission||!visible(tree,sample,point))return {direction:toward,energy:0,sample};return {direction:toward,energy:(source.intensity??1)*source.area*emission/(Math.PI*r*r*source.samples.length),sample}});
}
export function irradiance(incident,normal){return incident.reduce((e,s)=>e+s.energy*Math.max(0,dot(normal,s.direction)),0)}
export function receiverFrame(camera){const a=camera.azimuth*Math.PI/180;return {right:[Math.cos(a),Math.sin(a),0],up:[0,0,1],front:[Math.sin(a),-Math.cos(a),0]}}

export function makeActorSurface(g){
 const camera=g.table.projection,eye=cameraOrigin(camera),foot=unprojectAtHeight(g.actorSupport??[319,690],0,camera),contact=unprojectAtHeight(g.keyboardContact,g.table.height+6,camera),span=sub(contact,foot);
 let normal=unit(cross([span[0],span[1],0],[0,0,1]));if(dot(normal,sub(eye,foot))<0)normal=mul(normal,-1);
 const point=(x,y)=>{const d=sub(unprojectAtDepth([x,y],camera.distance,camera),eye),t=intersectPlane(eye,d,foot,normal);return add(eye,mul(d,t))};
 const crossings=(from,to)=>{const d=sub(to,from),t=intersectPlane(from,d,foot,normal);return t!==null&&t>1e-3&&t<.997?[projectWorld(add(from,mul(d,t)),camera)]:[]};
 return {point,front:()=>normal,depthAt:x=>cameraDepth(point(x,camera.horizon),camera),crossings,bodyDepth:cameraDepth(foot,camera),contactDepth:cameraDepth(contact,camera)};
}
