import * as T from "./vendor/three/three.module.min.js";
import { toRoom } from "./writer-space.mjs";

export function mountChairPaper(parent, paper) {
  const geometry = new T.BufferGeometry();
  const position = [],
    colors = [];
  for (const { points, color } of paper.triangles) {
    const tint = new T.Color().setRGB(
      ...color.map((v) => v / 255),
      T.SRGBColorSpace,
    );
    for (const point of points) {
      position.push(...toRoom(point));
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const material = new T.MeshBasicMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    toneMapped: false,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = "paper-by-the-chair";
  const shadow = new T.Mesh(
    new T.PlaneGeometry(0.13, 0.084),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        "varying vec2 sheetUV;void main(){sheetUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 sheetUV;void main(){float q=length(sheetUV*2.-1.);gl_FragColor=vec4(.35,.30,.23,.21*(1.-smoothstep(0.,1.,q)));}",
    }),
  );
  shadow.position.set(...toRoom(paper.origin));
  shadow.position.y = 0.0005;
  shadow.rotation.x = -Math.PI / 2;
  parent.add(shadow, mesh);
  return toRoom(paper.origin);
}

// Thin curled proof sheets retain UVs through batching; paper is never a solid ball.
export function workshopDressing(parent, plan) {
  const group = new T.Group();
  group.name = "workshop-proofs";
  parent.add(group);
  const positions = [],
    normals = [],
    uvs = [],
    contacts = [];
  for (const item of plan.waste) {
    const { position: p, size: s, rotation: r } = item;
    const source = new T.PlaneGeometry(s[0], s[2], 12, 8),
      a = source.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i),
        z = a.getY(i),
        edge = Math.pow((2 * x) / s[0], 4);
      a.setXYZ(i, x, s[1] * edge + 0.004 * Math.pow((2 * z) / s[2], 2), z);
    }
    source.computeBoundingBox();
    source.translate(0, -source.boundingBox.min.y, 0);
    source.computeVertexNormals();
    if (item.lean) {
      source.rotateX(-1.3);
      source.rotateY(Math.PI / 2);
      source.computeBoundingBox();
      source.translate(-source.boundingBox.max.x, -source.boundingBox.min.y, 0);
    } else source.rotateY(r);
    source.translate(...p);
    const g = source.toNonIndexed();
    positions.push(...g.attributes.position.array);
    normals.push(...g.attributes.normal.array);
    uvs.push(...g.attributes.uv.array);
    contacts.push({ kind: item.kind, position: p, groundY: 0 });
    g.dispose();
    source.dispose();
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  const material = new T.MeshStandardMaterial({
    color: "#ecebe5",
    roughness: 0.98,
    side: T.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = "varying vec2 proofUV;\n" + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <uv_vertex>",
      "#include <uv_vertex>\nproofUV=uv;",
    );
    shader.fragmentShader = "varying vec2 proofUV;\n" + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      vec2 q=abs(proofUV-.5);float crop=step(.34,q.x)*step(q.x,.43)*step(abs(q.y-.37),.004)+step(.32,q.y)*step(q.y,.42)*step(abs(q.x-.38),.004);
      float strips=step(proofUV.y,.12)*step(.06,proofUV.y)*step(.13,proofUV.x)*step(proofUV.x,.87);
      float lines=step(q.x,.30)*step(q.y,.27)*step(fract(proofUV.y*24.),.045);
      float blocks=step(.32,proofUV.x)*step(proofUV.x,.66)*step(.42,proofUV.y)*step(proofUV.y,.68);
      diffuseColor.rgb*=1.-clamp(crop*.85+strips*(.15+.75*fract(proofUV.x*7.))+lines*.20+blocks*.83,0.,.92);`,
    );
  };
  const mesh = new T.Mesh(geometry, material);
  mesh.name = "discarded-print-proofs";
  group.add(mesh);
  // Contact shadows are local to the sheets; the shared pale floor remains unchanged.
  const contactGeometry = new T.PlaneGeometry(1, 1),
    contactMaterial = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        "varying vec2 contactUV;void main(){contactUV=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 contactUV;void main(){vec2 q=abs(contactUV-.5)*2.;float a=(1.-smoothstep(.25,1.,q.x))*(1.-smoothstep(.25,1.,q.y))*.12;gl_FragColor=vec4(.18,.20,.18,a);}",
    }),
    contactsMesh = new T.InstancedMesh(
      contactGeometry,
      contactMaterial,
      plan.waste.length,
    ),
    transform = new T.Object3D();
  plan.waste.forEach((item, i) => {
    transform.position.set(
      item.position[0] - (item.lean ? 0.08 : 0),
      0.0003,
      item.position[2],
    );
    transform.rotation.set(-Math.PI / 2, 0, item.lean ? 0 : item.rotation);
    transform.scale.set(
      item.lean ? 0.18 : item.size[0] * 1.18,
      item.lean ? item.size[0] : item.size[2] * 1.1,
      1,
    );
    transform.updateMatrix();
    contactsMesh.setMatrixAt(i, transform.matrix);
  });
  contactsMesh.name = "proof-contact-shadows";
  group.add(contactsMesh);
  return { group, contacts };
}
