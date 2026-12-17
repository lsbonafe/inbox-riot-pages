// Noise/scanline/vignette approach adapted from pixi-filters 6.1.5 CRTFilter (MIT).
// See vendor/pixi-crt/LICENSE. Applied to transmitted video, never room reflections.
export const crtGLSL = `
uniform bool crtEnabled;
uniform float crtCurvature,crtLines,crtGrain,crtBrightness;
float crtRandom(vec2 co){return fract(sin(dot(co,vec2(12.9898,78.233)))*43758.5453);}
vec3 videoCode(vec2 uv){vec3 v=texture2D(videoMap,uv).rgb;return mix(v*12.92,1.055*pow(v,vec3(1./2.4))-.055,step(vec3(.0031308),v));}
vec3 crtVideo(vec2 uv,vec2 faceUV){
  if(!crtEnabled)return texture2D(videoMap,uv*videoRepeat+videoOffset).rgb;
  vec2 dir=uv-.5;
  vec2 bent=.5+dir*(1.+crtCurvature*dot(dir,dir)*4.);
  vec2 vuv=bent*videoRepeat+videoOffset;
  // Curved phosphor ends in dark glass, never wrapped or stretched camera pixels.
  if(any(lessThan(vuv,vec2(.002)))||any(greaterThan(vuv,vec2(.998))))return vec3(.0012,.0015,.0013);
  vec3 raw=videoCode(vuv);
  vec3 blur=(videoCode(vuv+vec2(.0018,0.))+videoCode(vuv-vec2(.0018,0.)))*.5;
  float value=dot(mix(raw,blur,.32),vec3(.299,.587,.114));
  value=pow(max(0.,(value-.055)*1.10),1.16)*crtBrightness;
  float line=faceUV.y*crtLines;
  float scan=1.-.105*(.5+.5*cos(line*6.283))* (1.-smoothstep(.30,1.,fwidth(line)));
  float noise=(crtRandom(floor(faceUV*vec2(720.,540.)))-.5)*crtGrain;
  vec2 q=abs(faceUV-.5)-vec2(.452,.433);
  float rounded=length(max(q,0.))+min(max(q.x,q.y),0.)-.045;
  float edge=1.-smoothstep(-.008,.003,rounded);
  float vignette=1.-.48*pow(length((faceUV-.5)*1.35),2.);
  vec3 phosphor=vec3(.83,.96,.92)*clamp((value+noise)*scan*vignette,0.,1.);
  return linearVideo(mix(vec3(.015,.020,.018),phosphor,edge));
}`;
