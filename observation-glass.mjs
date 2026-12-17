import * as T from "./vendor/three/three.module.min.js";

// Analytic reflection of the existing two ceiling diffusers. No mirror camera/pass.
export function observationGlass(plan, settings, worldToRoom) {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.FrontSide,
    uniforms: {
      roomInverse: { value: worldToRoom },
      roomSize: { value: new T.Vector3(plan.depth, plan.height, plan.width) },
      front: { value: plan.glass.front },
      reflection: { value: settings.reflection },
    },
    vertexShader: `varying vec2 uvGlass; varying vec3 pointRoom; uniform mat4 roomInverse; void main(){uvGlass=uv;pointRoom=(roomInverse*modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      varying vec2 uvGlass; varying vec3 pointRoom; uniform mat4 roomInverse; uniform vec3 roomSize; uniform float front,reflection;
      void main(){
        vec3 p=pointRoom;
        vec3 eye=(roomInverse*vec4(cameraPosition,1.)).xyz;
        vec3 incident=normalize(p-eye),ray=reflect(incident,vec3(0.,0.,-1.));
        float fresnel=pow(1.-abs(incident.z),5.);
        float t=(roomSize.y-.375-p.y)/max(ray.y,.0001);
        vec3 hit=p+ray*t;
        float dx=abs(abs(hit.x)-(roomSize.x*.5-.36));
        float aa=max(fwidth(dx),.004);
        float lights=(1.-smoothstep(.045,.0525+aa,dx))*(1.-smoothstep(roomSize.z*.5-.55,roomSize.z*.5-.53,abs(hit.z)))*step(0.,ray.y);
        float perimeter=pow(1.-min(min(uvGlass.x,1.-uvGlass.x),min(uvGlass.y,1.-uvGlass.y))*2.,28.);
        vec3 glass=mix(vec3(.23,.28,.26),vec3(.92,.95,.91),lights);
        float alpha=.022+reflection*fresnel+lights*reflection*.6+perimeter*.028;
        gl_FragColor=vec4(glass,alpha);
        #include <colorspace_fragment>
      }`,
  });
}
