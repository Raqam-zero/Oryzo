import { AdditiveBlending, Color, GLSL3, Matrix4, Mesh, Object3D, OrthographicCamera, RawShaderMaterial, Texture, Vector3 } from "three";
import { properties } from "../core/properties";
import { settings } from "../core/settings";
import { blueNoise } from "./blueNoise";
import { fboHelper } from "./fboHelper";
import { screenPaint } from "./screenPaint";
import { textureHelper } from "./textureHelper";

const sketchVert = `
attribute vec3 position;
uniform mat4 u_mvp;
varying vec2 v_uv;
void main(){
  v_uv=position.xy*.5+.5;
  gl_Position=u_mvp*vec4(position,1.0);
}`;

const sketchFrag = `
uniform sampler2D u_texture;
uniform sampler2D u_screenPaintTexture;
uniform vec2 u_resolution;
uniform vec3 u_mixer;
uniform float u_opacity;
uniform float u_activeRatio;
uniform vec3 u_color;
uniform float u_blur;
varying vec2 v_uv;
vec3 sampleSketchBlur(sampler2D tex,vec2 uv,vec2 texelSize,float blurAmount,float n){
  const float G=2.39996323;
  float gc=cos(G),gs=sin(G);
  mat2 rot=mat2(gc,gs,-gs,gc);
  float initialAngle=n*6.28318530718;
  vec2 uvOffset=vec2(5./512.,0.);
  vec2 d=vec2(cos(initialAngle),sin(initialAngle));
  float sn=1.0/sqrt(float(BLUR_SAMPLE));
  vec2 s=texelSize*blurAmount*sn;
  vec3 c=vec3(0.);
  for(int i=0;i<BLUR_SAMPLE;i++){
    float r=sqrt(float(i+1));
    vec2 o=d*r*s;
    c+=vec3(
      dot(u_mixer,texture2D(tex,uv+o-uvOffset).rgb),
      dot(u_mixer,texture2D(tex,uv+o).rgb),
      dot(u_mixer,texture2D(tex,uv+o+uvOffset).rgb)
    );
    d=rot*d;
  }
  return c/float(BLUR_SAMPLE);
}
#include <getBlueNoise>
void main(){
  vec3 blueNoise=getBlueNoise(gl_FragCoord.xy);
  vec2 screenUv=gl_FragCoord.xy/u_resolution;
  vec4 sp=texture2D(u_screenPaintTexture,screenUv);
  float paint=smoothstep(0.1,0.3,0.5*(sp.z+sp.w));
  vec3 masks=sampleSketchBlur(u_texture,v_uv,vec2(1./512.),15.*min(1.-paint,u_blur),blueNoise.z)*2.;
  float alpha=max(u_opacity,paint*(0.5+u_opacity*0.5)*2.)*masks.g*u_activeRatio;
  vec3 color=mix(u_color,(u_color*masks*0.75+masks*0.25),paint);
  gl_FragColor=vec4(min(vec3(1.),color*(1.+paint)),alpha);
}`;

const SKETCH_DATA = [
  { scale: 0.75, aspect: 1685 / 1035 },
  { scale: 1, aspect: 1239 / 1281 },
  { scale: 1, aspect: 1780 / 1473 },
  { scale: 0.75, aspect: 1602 / 864 },
  { scale: 0.75, aspect: 1557 / 848 },
  { scale: 1, aspect: 1133 / 1500 },
];

export interface SketchMesh extends Mesh {
  localMatrix: Matrix4;
  opacity: number;
  blur: number;
}

const _vp = new Matrix4();

class SketchesController {
  container = new Object3D();
  activeRatio = 1;
  camera = new OrthographicCamera(-1, 1, 1, -1, 1, 3);
  offsetX = 0;
  offsetY = 0;
  isActive = false;
  list: SketchMesh[] = [];
  sharedUniforms = { u_activeRatio: { value: 0 } };

  preInit() {
    this.list.length = 0;
    this.camera.position.z = 2;
    for (let i = 0; i < SKETCH_DATA.length; i++) {
      const d = SKETCH_DATA[i];
      const mesh = new Mesh(
        fboHelper.quadGeom,
        fboHelper.createRawShaderMaterial({
          uniforms: {
            u_texture: { value: textureHelper.blackTexture },
            u_mixer: { value: new Vector3(i % 3 === 0 ? 1 : 0, i % 3 === 1 ? 1 : 0, i % 3 === 2 ? 1 : 0) },
            u_screenPaintTexture: screenPaint.sharedUniforms.u_currPaintTexture,
            u_resolution: properties.sharedUniforms.u_resolution,
            u_mvp: { value: new Matrix4() },
            u_color: { value: new Color(16740645) },
            u_opacity: { value: 1 },
            u_blur: { value: 1 },
            ...this.sharedUniforms,
            ...blueNoise.sharedUniforms,
          },
          defines: { BLUR_SAMPLE: 3 },
          vertexShader: sketchVert,
          fragmentShader: sketchFrag,
          blending: AdditiveBlending,
          depthTest: false,
          depthWrite: false,
          derivatives: true,
          glslVersion: GLSL3,
        })
      ) as unknown as SketchMesh;
      mesh.userData = d;
      mesh.localMatrix = new Matrix4().makeScale(d.aspect * d.scale, d.scale, 1);
      mesh.renderOrder = 10;
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.opacity = 1;
      mesh.blur = 0;
      this.list.push(mesh);
      this.container.add(mesh);
    }
  }

  init() {
    const texA = properties.loader.load<Texture>(`${settings.TEXTURE_PATH}sketches/sketches_a.png`, {
      type: "texture",
    }).content;
    const texB = properties.loader.load<Texture>(`${settings.TEXTURE_PATH}sketches/sketches_b.png`, {
      type: "texture",
    }).content;
    for (let i = 0; i < this.list.length; i++) {
      (this.list[i].material as RawShaderMaterial).uniforms.u_texture.value = i < 3 ? texA : texB;
    }
  }

  update() {
    this.container.visible = this.isActive;
    if (!this.isActive) return;

    const vw = properties.viewportWidth || 1;
    const vh = properties.viewportHeight || 1;
    const ox = this.offsetX;
    const oy = this.offsetY;
    this.sharedUniforms.u_activeRatio.value = this.activeRatio;
    this.camera.left = ((-1 + ox) * vw) / vh;
    this.camera.right = ((1 + ox) * vw) / vh;
    this.camera.bottom = -1 + oy;
    this.camera.top = 1 + oy;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrix();
    this.camera.updateMatrixWorld();
    _vp.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);

    for (const m of this.list) {
      const u = (m.material as RawShaderMaterial).uniforms;
      u.u_opacity.value = m.opacity;
      u.u_blur.value = m.blur;
      m.visible = m.opacity > 0;
      m.updateMatrix();
      m.updateMatrixWorld();
      (u.u_mvp.value as Matrix4).multiplyMatrices(_vp, m.matrixWorld).multiply(m.localMatrix);
    }
  }
}

export const sketches = new SketchesController();
