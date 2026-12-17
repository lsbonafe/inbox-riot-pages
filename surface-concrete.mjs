// Instanced construction is axis-aligned in room coordinates: metres, not box UVs.
export function mapConcrete(material, textures, settings) {
  material.map = textures[0];
  material.normalMap = textures[1];
  material.roughnessMap = textures[2];
  material.color.set(settings.concreteTint);
  material.roughness = 1;
  material.normalScale.setScalar(settings.normalStrength);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.surfaceRepeat = { value: settings.repeatMetres };
    shader.vertexShader =
      "uniform float surfaceRepeat;\n" + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <uv_vertex>",
      `
      #include <uv_vertex>
      vec4 surfacePoint = vec4(position,1.);
      #ifdef USE_INSTANCING
        surfacePoint = instanceMatrix * surfacePoint;
      #endif
      vec3 an = abs(normal);
      vec2 surfaceUV = an.x > .5 ? surfacePoint.zy : (an.y > .5 ? surfacePoint.xz : surfacePoint.xy);
      surfaceUV /= surfaceRepeat;
      #ifdef USE_MAP
        vMapUv = surfaceUV;
      #endif
      #ifdef USE_NORMALMAP
        vNormalMapUv = surfaceUV;
      #endif
      #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv = surfaceUV;
      #endif
    `,
    );
  };
  material.customProgramCacheKey = () => "scanned-concrete-v1";
  material.needsUpdate = true;
}
