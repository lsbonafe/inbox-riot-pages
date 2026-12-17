#version 300 es
// roomFinishIntegration: shared reader/writer white finish and physical skirting.
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uPositions,uNormals,uNodes,uTriangles,uPaper,uWallFinish,uFloorFinish;
uniform float uRoomEnabled,uRoomTile,uSkirtingHeight,uSkirtingDepth,uRoomShadows,uFloorGrain;
uniform vec3 uTrimColor,uWallTone;
uniform vec2 uResolution,uMaskSize;
uniform vec3 uLight,uDayLight,uPaperPoint,uPaperNormal,uDisk[12];
uniform float uPower,uRadius,uDarkness,uMaskTop,uDayRadius,uDayPower,uDayAmbient,uDayFloor;
uniform vec4 uCamera;
uniform vec3 uProjection;
uniform int uSampleCount,uNodeCount;
out vec4 color;
vec4 node(int n,int component){return texelFetch(uNodes,ivec2(n*3+component,0),0);}
bool boxHit(vec3 o,vec3 d,vec3 low,vec3 high){
 float first=0.0,last=.9999;
 for(int a=0;a<3;a++){
  if(abs(d[a])<1e-7){if(o[a]<low[a]||o[a]>high[a])return false;}
  else{float x=(low[a]-o[a])/d[a],y=(high[a]-o[a])/d[a];first=max(first,min(x,y));last=min(last,max(x,y));if(first>last)return false;}
 }
 return true;
}
bool triangleHit(vec3 o,vec3 d,int index){
 vec3 a=texelFetch(uTriangles,ivec2(index*3,0),0).xyz;
 vec3 e1=texelFetch(uTriangles,ivec2(index*3+1,0),0).xyz;
 vec3 e2=texelFetch(uTriangles,ivec2(index*3+2,0),0).xyz;
 vec3 p=cross(d,e2);float determinant=dot(e1,p);if(abs(determinant)<1e-7)return false;
 vec3 s=o-a;float u=dot(s,p)/determinant;if(u<0.0||u>1.0)return false;
 vec3 q=cross(s,e1);float v=dot(d,q)/determinant;if(v<0.0||u+v>1.0)return false;
 float t=dot(e2,q)/determinant;return t>1e-6&&t<.9999;
}
bool blocked(vec3 origin,vec3 point){
 vec3 direction=point-origin;int index=0;
 for(int iteration=0;iteration<512;iteration++){
  if(index>=uNodeCount)break;
  vec4 low=node(index,0),high=node(index,1);vec4 meta=node(index,2);int escape=int(low.w+.5),count=int(meta.x+.5);
  if(!boxHit(origin,direction,low.xyz,high.xyz)){index=escape;continue;}
  if(count==0){index++;continue;}
  int first=int(high.w+.5);for(int n=0;n<8;n++){if(n>=count)break;if(triangleHit(origin,direction,first+n))return true;}index=escape;
 }
 return false;
}
float paperCoverage(vec3 origin,vec3 point){
 vec3 direction=point-origin;float denominator=dot(direction,uPaperNormal);if(abs(denominator)<1e-7)return 0.0;
 float t=dot(uPaperPoint-origin,uPaperNormal)/denominator;if(t<=.001||t>=.997)return 0.0;
 vec3 p=origin+direction*t;float sine=uCamera.x,cosine=uCamera.y,depth=uCamera.z-sine*p.x+cosine*p.y;
 if(depth<=0.0)return 0.0;
 vec2 pixel=vec2(uProjection.z+uProjection.x*(cosine*p.x+sine*p.y)/depth,uProjection.y+uProjection.x*(uCamera.w-p.z)/depth);
 vec2 uv=vec2(pixel.x+.5,pixel.y-uMaskTop+.5)/uMaskSize;
 if(any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(1))))return 0.0;
 return texture(uPaper,uv).r;
}
vec3 srgb(vec3 v){return mix(12.92*v,1.055*pow(max(v,vec3(0)),vec3(1.0/2.4))-.055,step(vec3(.0031308),v));}
vec2 illumination(vec3 point,vec3 normal,vec3 light,float radius,float power){
 float energy=0.0,total=0.0;
 if(power>0.0){
  vec3 toward=normalize(point-light),axis=abs(toward.z)>.95?vec3(0,1,0):vec3(0,0,1),right=normalize(cross(toward,axis)),up=cross(toward,right);
  for(int n=0;n<12;n++){
   if(n>=uSampleCount)break;vec3 samplePoint=light+radius*(right*uDisk[n].x+up*uDisk[n].y+toward*uDisk[n].z);
   vec3 difference=samplePoint-point;float distance2=dot(difference,difference),cosine=max(0.0,dot(normal,difference/sqrt(distance2)));
   float term=power*cosine/(distance2*float(uSampleCount));total+=term;
   if(cosine>0.0&&!blocked(samplePoint,point))energy+=term*(1.0-paperCoverage(samplePoint,point));
  }
 }
 return vec2(energy,total);
}
// SHARED_ROOM_SURFACE
void main(){
 ivec2 pixel=ivec2(int(gl_FragCoord.x),int(uResolution.y)-1-int(gl_FragCoord.y));vec4 receiver=texelFetch(uPositions,pixel,0);vec3 normal=texelFetch(uNormals,pixel,0).xyz;
 float energy=receiver.w>0.0&&uDarkness>0.0?illumination(receiver.xyz,normal,uLight,uRadius,uPower).x:0.0;
 vec3 day=vec3(1);float dayVisibility=1.0;
 if(receiver.w>0.0&&uDarkness<1.0){vec2 light=illumination(receiver.xyz,normal,uDayLight,uDayRadius,uDayPower);day=vec3(mix(1.0,uDayFloor,normal.z)*(uDayAmbient+light.x));dayVisibility=light.y>1e-6?light.x/light.y:1.0;}
 vec3 base=vec3(.0085681256,.0097212173,.0109600940),lit=base+energy*vec3(.96,1,1.025);
 vec3 result=srgb(mix(day,lit,uDarkness));
 if(uRoomEnabled>0.0&&receiver.w>0.0){
  vec3 p=receiver.xyz*.004;
  float right=uCamera.y*p.x+uCamera.x*p.y,front=uCamera.x*p.x-uCamera.y*p.y;
  bool floorFace=receiver.w<1.5,trim=receiver.w>2.5;
  vec2 uv=vec2(right,floorFace?front:p.z)/uRoomTile;
  vec3 coat=trim?uTrimColor:(floorFace?texture(uFloorFinish,uv).rgb:texture(uWallFinish,uv).rgb);
  vec3 matte=roomSurface(coat,dayVisibility,receiver.w,p.z,vec2(right,front),uSkirtingHeight,uSkirtingDepth,uRoomShadows,uDayFloor,uFloorGrain,uWallTone);
  result=mix(matte,min(result,vec3(1))*coat,uDarkness);
 }
 if(uNightFinish && uRoomEnabled==0.0){
  vec3 p=receiver.xyz*.004;
  vec2 axes=vec2(uCamera.y*p.x+uCamera.x*p.y,uCamera.x*p.x-uCamera.y*p.y);
  result=roomSurface(vec3(1),dayVisibility,receiver.w,p.z,axes,0.0,0.0,0.0,1.0,0.0,vec3(1));
 }
 color=vec4(result,1);
}
