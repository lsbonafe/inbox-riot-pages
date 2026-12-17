// A small normal bevel catches light on instanced box edges without new draw calls.
// It does not alter the silhouette or pretend to provide displaced geometry.
export function softenBoxEdges(material, radius) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.surfaceRadius = { value: radius };
    const varyings = "varying vec3 edgePoint,edgeHalf,edgeX,edgeY,edgeZ;\n";
    shader.vertexShader = varyings + shader.vertexShader;
    shader.fragmentShader =
      "uniform float surfaceRadius;\n" + varyings + shader.fragmentShader;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      `
      #include <begin_vertex>
      mat4 edgeInstance = mat4(1.);
      #ifdef USE_INSTANCING
        edgeInstance = instanceMatrix;
      #endif
      vec3 edgeScale = vec3(length(edgeInstance[0].xyz),length(edgeInstance[1].xyz),length(edgeInstance[2].xyz));
      edgePoint = position * edgeScale;
      edgeHalf = edgeScale * .5;
      mat4 edgeView = modelViewMatrix * edgeInstance;
      edgeX = normalize(edgeView[0].xyz);
      edgeY = normalize(edgeView[1].xyz);
      edgeZ = normalize(edgeView[2].xyz);
    `,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_maps>",
      `
      #include <normal_fragment_maps>
      float radius = min(surfaceRadius,min(min(edgeHalf.x,edgeHalf.y),edgeHalf.z)*.22);
      vec3 inset = max(edgeHalf-vec3(radius),vec3(0.));
      vec3 edgeNormal = normalize(edgePoint-clamp(edgePoint,-inset,inset));
      normal = normalize(edgeX*edgeNormal.x+edgeY*edgeNormal.y+edgeZ*edgeNormal.z);
    `,
    );
  };
  material.customProgramCacheKey = () => "physical-scale-box-normal-v1";
}
