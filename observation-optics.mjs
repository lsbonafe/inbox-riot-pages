import * as T from "./vendor/three/three.module.min.js";
import { crtGLSL } from "./crt-effect.mjs";
import { glassReflectance } from "./glass-optics.mjs";

// Flat parallel glazing: transmitted ray exits parallel, with a thickness-dependent offset.
export function observationOptics(plan, settings, worldToRoom) {
  const optical = settings.optics;
  return new T.ShaderMaterial({
    side: T.FrontSide,
    uniforms: {
      roomInverse: { value: worldToRoom },
      reflectionMatrix: { value: new T.Matrix4() },
      reflectionMap: { value: null },
      videoMap: { value: null },
      live: { value: false },
      crtEnabled: { value: settings.crt.enabled },
      crtCurvature: { value: settings.crt.curvature },
      crtLines: { value: settings.crt.scanlines },
      crtGrain: { value: settings.crt.grain },
      crtBrightness: { value: settings.crt.brightness },
      videoRepeat: { value: new T.Vector2(1, 1) },
      videoOffset: { value: new T.Vector2() },
      aperture: { value: new T.Vector2(plan.glass.width, plan.glass.height) },
      imageSize: { value: new T.Vector2(plan.glass.width, plan.glass.height) },
      centerY: { value: plan.height / 2 },
      thickness: { value: settings.thickness },
      recess: { value: settings.recess },
      ior: { value: optical.ior },
      reflectance: {
        value: glassReflectance(
          1,
          optical.ior,
          optical.mode === "coated" ? optical.coating : 0,
        ),
      },
      absorption: { value: new T.Color(settings.tint) },
      attenuationDistance: { value: optical.attenuationDistance },
      reflectionTexel: {
        value: new T.Vector2(
          1 / optical.reflectionSize,
          plan.glass.width / (optical.reflectionSize * plan.glass.height),
        ),
      },
    },
    vertexShader: `varying vec3 pointRoom;varying vec4 reflected;varying vec2 glassUV;
      uniform mat4 roomInverse,reflectionMatrix;
      void main(){vec4 world=modelMatrix*vec4(position,1.);pointRoom=(roomInverse*world).xyz;
      reflected=reflectionMatrix*world;glassUV=uv;gl_Position=projectionMatrix*viewMatrix*world;}`,
    fragmentShader: `
      varying vec3 pointRoom;varying vec4 reflected;varying vec2 glassUV;
      uniform mat4 roomInverse;uniform sampler2D reflectionMap,videoMap;uniform bool live;
      uniform vec2 videoRepeat,videoOffset,aperture,imageSize,reflectionTexel;
      uniform float centerY,thickness,recess,ior,reflectance,attenuationDistance;uniform vec3 absorption;
      vec3 linearVideo(vec3 v){return mix(v/12.92,pow((v+.055)/1.055,vec3(2.4)),step(vec3(.04045),v));}
      ${crtGLSL}
      void main(){
        vec3 eye=(roomInverse*vec4(cameraPosition,1.)).xyz;
        vec3 ray=normalize(pointRoom-eye),inside=refract(ray,vec3(0.,0.,-1.),1./ior);
        vec3 imagePoint=pointRoom+inside*(thickness/max(inside.z,.001))+ray*(recess/max(ray.z,.001));
        vec2 imageUV=vec2(-imagePoint.x,imagePoint.y-centerY)/imageSize+.5;
        vec3 transmitted=live?crtVideo(imageUV,glassUV):vec3(.025,.031,.029);
        float path=thickness/max(inside.z,.001);
        transmitted*=pow(absorption,vec3(path/attenuationDistance));
        vec2 ruv=clamp(reflected.xy/reflected.w,vec2(.001),vec2(.999));
        vec3 reflection=texture2D(reflectionMap,ruv).rgb*.5;
        reflection+=(texture2D(reflectionMap,ruv+reflectionTexel*vec2(1.,0.)).rgb+texture2D(reflectionMap,ruv-reflectionTexel*vec2(1.,0.)).rgb+texture2D(reflectionMap,ruv+reflectionTexel*vec2(0.,1.)).rgb+texture2D(reflectionMap,ruv-reflectionTexel*vec2(0.,1.)).rgb)*.125;
        float fresnel=reflectance+(1.-reflectance)*pow(1.-abs(ray.z),5.);
        float border=min(min(glassUV.x,1.-glassUV.x)*aperture.x,min(glassUV.y,1.-glassUV.y)*aperture.y);
        float bevel=1.-smoothstep(.005,.032,border);
        vec3 colour=mix(transmitted,reflection*(crtEnabled ? .28 : 1.),fresnel);
        colour=mix(colour,reflection*.68+absorption*.045,bevel*.8);
        gl_FragColor=vec4(colour,1.);
        #include <colorspace_fragment>
      }`,
  });
}
