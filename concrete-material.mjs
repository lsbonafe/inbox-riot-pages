import * as T from "./vendor/three/three.module.min.js";

// World-scale formwork, recessed tie holes and aggregate; no repeated image decal.
export function concreteMaterial(settings) {
  const material = new T.MeshStandardMaterial({
    color: settings.finish,
    roughness: 0.96,
  });
  material.userData.surface = "concrete";
  material.onBeforeCompile = (shader) => {
    shader.uniforms.castWear = { value: settings.wear };
    shader.vertexShader = "varying vec3 castPoint;\n" + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <worldpos_vertex>",
      `#include <worldpos_vertex>
      vec4 cp=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      cp=instanceMatrix*cp;
      #endif
      castPoint=cp.xyz;`,
    );
    shader.fragmentShader =
      `varying vec3 castPoint;uniform float castWear;
      float hashCast(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float castNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hashCast(i),hashCast(i+vec2(1.,0.)),f.x),mix(hashCast(i+vec2(0.,1.)),hashCast(i+1.),f.x),f.y);}
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      vec2 p=vec2(castPoint.x+castPoint.z,castPoint.y);
      float joint=abs(fract(p.y/.46+.07)-.5)*.46;
      float seam=1.-smoothstep(.002,.009,joint);
      vec2 tie=mod(p+vec2(.31,.12),vec2(1.22,.92))-vec2(.61,.46);
      float hole=1.-smoothstep(.018,.032,length(tie));
      float lip=smoothstep(.025,.031,length(tie))*(1.-smoothstep(.031,.037,length(tie)));
      float mottling=castNoise(p*2.3)*.7+castNoise(p*13.)*.3;
      float board=hashCast(floor(vec2(p.x/2.44,p.y/.46)));
      float grain=castNoise(p*190.);
      float pores=step(.85,grain);
      float fixingWear=hashCast(floor((p+vec2(.31,.12))/vec2(1.22,.92)));
      float runoff=exp(-abs(tie.x+sin(tie.y*28.)*.004)/.024)*smoothstep(0.,.035,-tie.y)*(1.-smoothstep(.05,.27,-tie.y))*step(.54,fixingWear);
      diffuseColor.rgb*=.80+.22*mottling+board*.10+grain*.045;
      diffuseColor.rgb*=1.-.28*seam-.55*hole-.15*pores*castWear;
      diffuseColor.rgb*=1.-castWear*runoff*.48;
      diffuseColor.rgb+=vec3(lip*.022);
    `,
    );
  };
  return material;
}
