import * as T from "./vendor/three/three.module.min.js";
import { ROOM_SURFACE_GLSL } from "./room-surface.mjs";
import { wallTone } from "./room-finish.mjs";

// Match the reader's matte colour output while retaining actual geometric shadows.
export function sharedSurface(
  material,
  finish,
  kind,
  axes = { front: [0, 1] },
) {
  material.toneMapped = false;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uNightFinish: finish.night ?? { value: false },
      roomKind: { value: kind },
      roomShadows: { value: finish.shadowStrength },
      roomSkirting: { value: finish.skirtingHeight },
      roomSkirtingDepth: { value: finish.skirtingDepth },
      roomReflectance: { value: finish.floorReflectance },
      roomFloorGrain: { value: finish.floorGrain },
      roomWallTone: { value: new T.Vector3(...wallTone(finish)) },
      roomFront: { value: new T.Vector2(...axes.front) },
    });
    shader.vertexShader = "varying vec3 vRoomWorld;\n" + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <worldpos_vertex>",
      `#include <worldpos_vertex>
      vec4 roomWorld=vec4(transformed,1.0);
      #ifdef USE_INSTANCING
        roomWorld=instanceMatrix*roomWorld;
      #endif
      vRoomWorld=(modelMatrix*roomWorld).xyz;
    `,
    );
    shader.fragmentShader =
      `varying vec3 vRoomWorld;
      uniform float roomKind,roomShadows,roomSkirting,roomSkirtingDepth,roomReflectance,roomFloorGrain;
      uniform vec2 roomFront;
      uniform vec3 roomWallTone;
      ${ROOM_SURFACE_GLSL}\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <shadowmap_pars_fragment>",
      "#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>",
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
      vec3 roomP=vec3(vRoomWorld.x,-vRoomWorld.z,vRoomWorld.y);
      float roomVisibility=getShadowMask();
      #ifdef USE_AOMAP
        roomVisibility*=texture2D(aoMap,vAoMapUv).r;
      #endif
      vec2 surfacePoint=vec2(dot(roomP.xy,vec2(-roomFront.y,roomFront.x)),dot(roomP.xy,roomFront));
      outgoingLight=roomToLinear(roomSurface(roomToSRGB(diffuseColor.rgb),roomVisibility,roomKind,roomP.z,surfacePoint,roomSkirting,roomSkirtingDepth,roomShadows,roomReflectance,roomFloorGrain,roomWallTone));
      #include <opaque_fragment>
    `,
    );
  };
  material.customProgramCacheKey = () => "shared-room-matte-v1";
  return material;
}
