// Shared display-referred matte response. Renderers supply visibility, never a second colour grade.
export const ROOM_SURFACE_GLSL = `
uniform bool uNightFinish;
vec3 roomToLinear(vec3 c) {
 return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));
}
vec3 roomToSRGB(vec3 c) {
 return mix(c*12.92,1.055*pow(max(c,vec3(0)),vec3(1.0/2.4))-.055,step(vec3(.0031308),c));
}
float mineralHash(vec2 p) {
 vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float mineralNoise(vec2 p) {
 vec2 cell=floor(p),fraction=fract(p);
 vec2 smoothFraction=fraction*fraction*(3.0-2.0*fraction);
 return mix(
  mix(mineralHash(cell),mineralHash(cell+vec2(1,0)),smoothFraction.x),
  mix(mineralHash(cell+vec2(0,1)),mineralHash(cell+vec2(1,1)),smoothFraction.x),
  smoothFraction.y);
}
float floatedPlaster(vec2 p) {
 vec2 swept=vec2(p.x+p.y*.32,p.y-p.x*.12);
 float clouds=mineralNoise(swept*vec2(2.6,3.2)+7.31);
 float passes=mineralNoise(swept*vec2(6.5,16.0)+37.23);
 float pores=mineralNoise(p*vec2(28.0,44.0)+11.4);
 return .94*(clouds-.5)+.64*(passes-.5)+.18*(pores-.5);
}
vec3 roomSurface(vec3 coat,float visibility,float kind,float height,vec2 surfacePoint,float skirting,float skirtingDepth,float shadows,float floorReflectance,float floorGrain,vec3 wallTone) {
 bool floorFace=kind<1.5,trim=kind>2.5;
 if(uNightFinish) {
  // All distances are metres in the shared room. Keep the pool under the desk.
  vec2 plane=floorFace?surfacePoint:vec2(surfacePoint.x,height);
  float grain=mineralNoise(plane*125.0)-.5;
  float mineral=floatedPlaster(plane*1.65);
  float stage=exp(-.30*(plane.x+.65)*(plane.x+.65));
  vec3 wall=vec3(.122,.112,.101)+stage*vec3(.036,.031,.024);
  if(!floorFace) return wall+(trim?.006:.014)*mineral+.023*grain;
  vec2 offset=(surfacePoint-vec2(-.65,.08))*vec2(.58,.70);
  float pool=exp(-dot(offset,offset));
  float seam=smoothstep(.0,.31,surfacePoint.y+1.2-skirtingDepth);
  vec3 floorTone=wall+pool*seam*vec3(.21,.156,.105);
  return (floorTone+(mineral*.059+grain*.072)*mix(.30,1.0,pool))*
         mix(.60,1.0,clamp(visibility,0.0,1.0));
 }
 float shade=1.0-shadows*(floorFace?.49:1.0)*(1.0-clamp(visibility,0.0,1.0));
 float albedo=floorFace?floorReflectance*(1.0+floorGrain*floatedPlaster(surfacePoint)):1.0;
 vec3 finish=coat*shade*albedo;
 float stageSide=1.0-smoothstep(.22,1.86,surfacePoint.x);
 float edgeLight=mix(.42,1.0,stageSide);
 vec3 contactTone=vec3(.47,.14,.02);
 if(floorFace){
  // Measure from the foremost edge of the skirting, where it meets the floor.
  float fromToe=max(0.0,surfacePoint.y+1.2-skirtingDepth);
  float contact=.102*exp(-fromToe/.043)+.030*exp(-fromToe/.19);
  return mix(mix(wallTone*.991,finish,stageSide),contactTone,contact*edgeLight);
 }
 if(trim){
  float top=exp(-abs(height-skirting)/(skirting*.06));
  float bottom=exp(-max(0.0,height)/.012);
  return mix(finish*(1.0-.008*top),contactTone,.024*bottom*mix(.75,1.0,stageSide));
 }
 return finish;
}
`;

/** @param {string} source */
export function injectRoomSurface(source) {
  const token = "// SHARED_ROOM_SURFACE";
  if (source.split(token).length !== 2)
    throw Error("Missing shared room colour contract");
  return source.replace(token, ROOM_SURFACE_GLSL);
}
