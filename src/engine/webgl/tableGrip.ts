import {
  AddEquation,
  BufferGeometry,
  CustomBlending,
  DataTexture,
  Euler,
  FloatType,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  RGBAFormat,
  ShaderMaterial,
  SrcAlphaFactor,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
  ZeroFactor,
} from "three";
import { browser } from "../core/browser";
import { ease } from "../core/ease";
import { input } from "../core/input";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { settings } from "../core/settings";
import { blueNoise } from "./blueNoise";
import { cameraControls } from "./cameraControls";
import { fboHelper } from "./fboHelper";
import { postprocessing } from "./postprocessing";
import { DomGLRect } from "./splats";

class BrownianMotion {
  _rotation = new Quaternion();
  _euler = new Euler();
  _rotationFrequency = 1;
  _rotationAmplitude = 1;
  private _r: number[] = [];
  private _times = new Float32Array(6);

  constructor() {
    for (let i = 0; i < 256; i++) this._r.push(Math.random() - 0.5);
    for (let i = 0; i < 6; i++) this._times[i] = Math.random() * -1e4;
  }

  private _noise(x: number) {
    const t = Math.floor(x);
    const f = x - t;
    const u = f * f * (3 - 2 * f);
    const a = t & 255;
    const b = (a + 1) & 255;
    return math.mix(this._r[a], this._r[b], u);
  }

  private _fbm(x: number) {
    return 0.5 * this._noise(x) + 0.25 * this._noise(x * 2) + 0.125 * this._noise(x * 4);
  }

  update(dt: number) {
    for (let i = 3; i < 6; i++) this._times[i] += this._rotationFrequency * dt;
    const k = this._rotationAmplitude / 0.75;
    this._euler.set(this._fbm(this._times[3]) * k, this._fbm(this._times[4]) * k, 0);
    this._rotation.setFromEuler(this._euler);
  }
}

class WiggleJoint {
  index: number;
  parent: WiggleJoint | null = null;
  children: WiggleJoint[] = [];
  worldPosition = new Vector3();
  previousWorldPosition = new Vector3();
  worldQuaternion = new Quaternion();
  force = new Vector3();
  localRestMatrix = new Matrix4();
  strictWorldMatrix = new Matrix4();
  strictWorldQuaternion = new Quaternion();
  inverseBindMatrix = new Matrix4();
  localAnimatedQuaternion = new Quaternion();
  boneLength = 0;
  restDirection = new Vector3();
  mass = 1;

  constructor(index: number) {
    this.index = index;
  }
}

const _wv1 = new Vector3();
const _wv2 = new Vector3();
const _wv3 = new Vector3();
const _wq1 = new Quaternion();
const _wm1 = new Matrix4();
const _wm2 = new Matrix4();

class WiggleSystem {
  jointCount: number;
  joints: WiggleJoint[] = [];
  stiffness = 2;
  damping = 10;
  boneMatrices: Float32Array;
  dataTexture: DataTexture;

  constructor(jointPositions: number[], chains: number[][]) {
    this.jointCount = jointPositions.length / 3;
    this.boneMatrices = new Float32Array(this.jointCount * 16);
    this.dataTexture = new DataTexture(this.boneMatrices, 4, this.jointCount, RGBAFormat, FloatType);

    for (let i = 0; i < this.jointCount; i++) {
      const j = new WiggleJoint(i);
      j.worldPosition.set(jointPositions[i * 3], jointPositions[i * 3 + 1], jointPositions[i * 3 + 2]);
      j.previousWorldPosition.copy(j.worldPosition);
      this.joints.push(j);
    }

    for (const chain of chains) {
      for (let i = 0; i < chain.length - 1; i++) {
        const a = this.joints[chain[i]];
        const b = this.joints[chain[i + 1]];
        if (!a.children.includes(b)) {
          a.children.push(b);
          b.parent = a;
        }
      }
    }

    for (const j of this.joints) {
      j.strictWorldMatrix.compose(j.worldPosition, j.worldQuaternion, _wv1.set(1, 1, 1));
      j.inverseBindMatrix.copy(j.strictWorldMatrix).invert();
      if (j.parent) {
        _wm1.copy(j.parent.strictWorldMatrix).invert();
        j.localRestMatrix.multiplyMatrices(_wm1, j.strictWorldMatrix);
        _wv1.copy(j.worldPosition).sub(j.parent.worldPosition);
        j.boneLength = _wv1.length();
        if (j.boneLength > 1e-4) j.restDirection.copy(_wv1).normalize();
      }
    }
  }

  setRootTransform(pos: Vector3, quat: Quaternion) {
    const r = this.joints[0];
    r.worldPosition.copy(pos);
    r.worldQuaternion.copy(quat);
    r.strictWorldQuaternion.copy(quat);
    r.strictWorldMatrix.compose(pos, quat, _wv1.set(1, 1, 1));
  }

  update(dt: number, steps = 3) {
    if (dt <= 0) return;
    const h = dt / steps;
    for (let s = 0; s < steps; s++) this._step(h);
    for (let i = 0; i < this.jointCount; i++) {
      const j = this.joints[i];
      _wm1.compose(j.worldPosition, j.worldQuaternion, _wv1.set(1, 1, 1));
      _wm2.multiplyMatrices(_wm1, j.inverseBindMatrix).toArray(this.boneMatrices, i * 16);
    }
    this.dataTexture.needsUpdate = true;
  }

  private _step(dt: number) {
    for (let i = 1; i < this.jointCount; i++) {
      const j = this.joints[i];
      if (j.parent) {
        _wm1.makeRotationFromQuaternion(j.localAnimatedQuaternion);
        _wm2.multiplyMatrices(j.localRestMatrix, _wm1);
        j.strictWorldMatrix.multiplyMatrices(j.parent.strictWorldMatrix, _wm2);
        j.strictWorldQuaternion.setFromRotationMatrix(j.strictWorldMatrix);
      }
    }
    for (let i = 1; i < this.jointCount; i++) {
      const j = this.joints[i];
      if (!j.parent) continue;
      _wv2.setFromMatrixPosition(j.strictWorldMatrix);
      _wv1.copy(_wv2).sub(j.worldPosition).multiplyScalar(this.stiffness * dt);
      _wv3.copy(j.worldPosition).sub(j.previousWorldPosition).multiplyScalar(Math.max(1 - this.damping * dt, 0));
      _wv3.add(_wv1).add(_wv2.copy(j.force).multiplyScalar((dt * dt) / j.mass));
      j.previousWorldPosition.copy(j.worldPosition);
      j.worldPosition.add(_wv3);
      j.force.set(0, 0, 0);
      _wv1.copy(j.worldPosition).sub(j.parent.worldPosition);
      const len = _wv1.length();
      if (len > 1e-4) _wv1.multiplyScalar(j.boneLength / len);
      else _wv1.set(0, -j.boneLength, 0);
      j.worldPosition.copy(j.parent.worldPosition).add(_wv1);
    }
    for (let i = 1; i < this.jointCount; i++) {
      const j = this.joints[i];
      if (j.parent) {
        _wv1.copy(j.restDirection).applyQuaternion(j.parent.strictWorldQuaternion);
        _wv2.copy(j.worldPosition).sub(j.parent.worldPosition).normalize();
        _wq1.setFromUnitVectors(_wv1, _wv2);
        j.worldQuaternion.copy(j.strictWorldQuaternion).premultiply(_wq1);
      }
    }
  }
}

const overlayVert = `
attribute vec2 position;
uniform float u_aspect;
uniform float u_zoom;
uniform vec2 u_texelSize;
varying vec2 v_uv;
void main(){
  v_uv=position*vec2(u_aspect*.5,.5)*vec2(u_texelSize.x/u_texelSize.y,1.)+.5;
  gl_Position=vec4(position*u_zoom,0.,1.);
}`;

const overlayFrag = `
uniform sampler2D u_texture;
uniform float u_opacity;
uniform vec2 u_texelSize;
uniform float u_blurRadius;
uniform float u_brightness;
varying vec2 v_uv;
#include <getBlueNoise>
#include <sampleBlurSRGB>
void main(){
  vec3 bnoise=getBlueNoise(gl_FragCoord.xy);
  float br=(smoothstep(0.3,0.05,v_uv.y)+smoothstep(0.35,0.8,v_uv.y)+smoothstep(0.5,0.6,abs(v_uv.x-.5))*2.)*u_blurRadius;
  vec3 color=sampleBlurSRGB(u_texture,v_uv,u_texelSize,br,bnoise.z).rrr*u_brightness;
  gl_FragColor=vec4(pow(color,vec3(1./2.2)),u_opacity);
}`;

class TableGripOverlay {
  container = new Object3D();
  zoom = 0;
  opacity = 0;
  blurRatio = 0;
  brightness = 0;
  private mesh!: Mesh;

  sharedUniforms = {
    u_texture: { value: null as Texture | null },
    u_zoom: { value: 0 },
    u_opacity: { value: 0 },
    u_aspect: { value: 1 },
    u_texelSize: { value: new Vector2(1 / (browser.isMobile ? 800 : 2560), 1 / (browser.isMobile ? 1024 : 1280)) },
    u_blurRadius: { value: 10 },
    u_brightness: { value: 0 },
  };

  preInit() {
    this.mesh = new Mesh(
      fboHelper.triGeom,
      fboHelper.createRawShaderMaterial({
        uniforms: { ...blueNoise.sharedUniforms, ...this.sharedUniforms },
        vertexShader: overlayVert,
        fragmentShader: overlayFrag,
        depthTest: false,
        depthWrite: false,
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: SrcAlphaFactor,
        blendDst: OneMinusSrcAlphaFactor,
        blendEquationAlpha: AddEquation,
        blendDstAlpha: OneFactor,
        blendSrcAlpha: ZeroFactor,
        defines: { BLUR_SAMPLE: 6 },
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 100;
    this.container.add(this.mesh);
  }

  init() {
    this.sharedUniforms.u_texture.value = properties.loader.load<Texture>(
      `${settings.TEXTURE_PATH}table/cork_closeup.webp`,
      { type: "texture", channel: 1, autoMobile: true }
    ).content;
  }

  update() {
    this.mesh.visible = this.opacity > 0;
    this.sharedUniforms.u_zoom.value = this.zoom;
    this.sharedUniforms.u_opacity.value = this.opacity;
    this.sharedUniforms.u_aspect.value = properties.viewportWidth / Math.max(1, properties.viewportHeight);
    this.sharedUniforms.u_blurRadius.value = this.blurRatio * 15;
    this.sharedUniforms.u_brightness.value = this.brightness;
  }
}

export const tableGripOverlay = new TableGripOverlay();

const wb3DVert = `
attribute vec4 boneIndices;
attribute vec4 boneWeights;
attribute float Cd;
attribute float thickness;
uniform mat4 u_projectionMatrix;
varying vec3 v_worldPosition;
varying vec3 v_viewPosition;
varying vec3 v_viewNormal;
varying vec2 v_uv;
varying float v_ao;
varying float v_thickness;
uniform sampler2D u_boneDataTexture;
mat4 getBoneMatrix(float index){
  float uvT=(index+.5)/float(MAX_BONES);
  return mat4(
    texture2D(u_boneDataTexture,vec2(.125,uvT)),
    texture2D(u_boneDataTexture,vec2(.375,uvT)),
    texture2D(u_boneDataTexture,vec2(.625,uvT)),
    texture2D(u_boneDataTexture,vec2(.875,uvT))
  );
}
void main(){
  vec4 p4=vec4(position,1.0),sp=vec4(0.0);
  sp+=(getBoneMatrix(boneIndices.x)*p4)*boneWeights.x;
  sp+=(getBoneMatrix(boneIndices.y)*p4)*boneWeights.y;
  sp+=(getBoneMatrix(boneIndices.z)*p4)*boneWeights.z;
  sp+=(getBoneMatrix(boneIndices.w)*p4)*boneWeights.w;
  vec3 pos=sp.xyz;
  sp=vec4(0.0);
  p4=vec4(position+normal*0.01,1.0);
  sp+=(getBoneMatrix(boneIndices.x)*p4)*boneWeights.x;
  sp+=(getBoneMatrix(boneIndices.y)*p4)*boneWeights.y;
  sp+=(getBoneMatrix(boneIndices.z)*p4)*boneWeights.z;
  sp+=(getBoneMatrix(boneIndices.w)*p4)*boneWeights.w;
  vec3 nor=normalize(sp.xyz-pos);
  vec4 mv=modelViewMatrix*vec4(pos,1.0);
  v_viewPosition=-mv.xyz;
  v_viewNormal=normalMatrix*nor;
  v_worldPosition=(modelMatrix*vec4(pos,1.0)).xyz;
  v_ao=Cd;
  v_thickness=thickness;
  v_uv=uv;
  gl_Position=u_projectionMatrix*mv;
}`;

const wb3DFrag = `
uniform sampler2D u_texture;
varying vec3 v_worldPosition;
varying vec3 v_viewPosition;
varying vec3 v_viewNormal;
varying vec2 v_uv;
varying float v_ao;
varying float v_thickness;
#include <perturbNormalArb>
void main(){
  if(v_worldPosition.z<-0.1&&v_worldPosition.y<-0.22)discard;
  vec4 map=texture2D(u_texture,v_uv);
  vec2 dSTdx=dFdx(v_uv),dSTdy=dFdy(v_uv);
  vec2 dHdxy=(vec2(texture2D(u_texture,v_uv+dSTdx).r,texture2D(u_texture,v_uv+dSTdy).r)-map.r)*3.;
  vec3 N=perturbNormalArb(-v_viewPosition,normalize(v_viewNormal),dHdxy,1.0);
  vec3 V=normalize(-v_viewPosition);
  vec3 R=reflect(V,N);
  float fresnel=pow(1.0-clamp(abs(dot(N,V)),0.001,1.0),3.0);
  float smallPart=pow(1.-v_thickness,8.)*pow(1.-v_ao,5.);
  vec3 color=vec3(v_ao*0.025+smallPart*smoothstep(-0.5,1.,R.z)*0.975);
  color+=(1.-color)*fresnel*(.25+v_ao*.75);
  gl_FragColor=vec4(1.-pow(color,vec3(1./2.2)).ggg,smoothstep(-0.1,0.2,v_worldPosition.z));
}`;

const JOINTS_SPEC: Record<string, { index: number; speed: number; motion?: BrownianMotion; quaternion?: Quaternion }> = {
  head: { index: 39, speed: 2 },
  neck: { index: 34, speed: 2 },
  left1stLeg: { index: 35, speed: 3 },
  right1stLeg: { index: 33, speed: 3 },
  back: { index: 18, speed: 1 },
  left2ndLeg: { index: 22, speed: 2 },
  right2ndLeg: { index: 20, speed: 2 },
  left3rdLeg: { index: 11, speed: 2 },
  right3rdLeg: { index: 10, speed: 2 },
};

class TableGripMicroWaterBear {
  container = new Object3D();
  isActive = false;
  time = 0;
  activeRatio = 0;
  private mesh?: Mesh;
  private cam!: PerspectiveCamera;
  private wiggle?: WiggleSystem;
  private tex?: Texture;
  private localOffset = 0;
  private rootPos = new Vector3();
  private rootQuat = new Quaternion();
  private e = new Euler();

  preInit() {
    this.cam = new PerspectiveCamera(60, 1, 0.01, 20);
    this.cam.position.set(0, 0, 2);
    this.cam.updateMatrixWorld(true);
  }

  init() {
    this.tex = properties.loader.load<Texture>(`${settings.TEXTURE_PATH}table/WATERBEAR.webp`, {
      type: "texture",
      channel: 1,
      autoMobile: true,
    }).content;
    properties.loader.add(`${settings.MODEL_PATH}table/water_bear.buf`, {
      onLoad: (g) => {
        const geom = g as BufferGeometry;
        const meshList = geom.userData?.meshList as Array<{ userData: { joints: number[]; bones: number[][] } }> | undefined;
        const rig = meshList?.[0]?.userData;
        if (!rig) return;
        this.wiggle = new WiggleSystem(rig.joints, rig.bones);
        for (const k in JOINTS_SPEC) {
          const s = JOINTS_SPEC[k];
          s.quaternion = this.wiggle.joints[s.index].localAnimatedQuaternion;
          s.motion = new BrownianMotion();
        }
        this.mesh = new Mesh(
          geom,
          new ShaderMaterial({
            uniforms: {
              u_texture: { value: this.tex },
              u_boneDataTexture: { value: this.wiggle.dataTexture },
              u_projectionMatrix: { value: this.cam.projectionMatrix },
              u_scale: { value: 1 },
            },
            vertexShader: wb3DVert,
            fragmentShader: wb3DFrag,
            defines: { MAX_BONES: rig.joints.length / 3 },
            blending: CustomBlending,
            blendSrc: SrcAlphaFactor,
            blendDst: OneMinusSrcAlphaFactor,
            blendEquation: AddEquation,
            blendEquationAlpha: AddEquation,
            blendSrcAlpha: SrcAlphaFactor,
            blendDstAlpha: OneMinusSrcAlphaFactor,
          })
        );
        this.container.add(this.mesh);
        this.mesh.renderOrder = 110;
        this.mesh.frustumCulled = false;
        (this.mesh.material as ShaderMaterial).onBeforeRender = () => {
          this.mesh!.modelViewMatrix.multiplyMatrices(this.cam.matrixWorldInverse, this.mesh!.matrixWorld);
          this.mesh!.normalMatrix.getNormalMatrix(this.mesh!.modelViewMatrix);
        };
      },
    });
  }

  resize(w: number, h: number) {
    this.cam.aspect = w / Math.max(1, h);
  }

  update(dt: number, show: boolean) {
    const active = show && this.isActive;
    this.container.visible = active;
    this.activeRatio = this.isActive ? Math.min(1, this.activeRatio + dt) : 0;
    if (!active || !this.mesh || !this.wiggle) return;

    for (const k in JOINTS_SPEC) {
      const s = JOINTS_SPEC[k];
      s.motion?.update(dt * s.speed);
      if (s.motion && s.quaternion) s.quaternion.copy(s.motion._rotation);
    }

    const r = ease.backOut(Math.min(tableGripMicro.showRatio * (1 - tableGripMicro.hideRatio), this.activeRatio));
    const scale = (tableGripMicro.rect.w / Math.max(1, properties.viewportHeight)) * 4;
    const o = (Math.tan((this.cam.fov * Math.PI) / 360) * this.cam.position.z * 2) / Math.max(1, properties.viewportHeight);
    const dx = tableGripMicro.rect.x + tableGripMicro.rect.z * 0.5 - properties.viewportWidth * 0.5;
    const dy = tableGripMicro.rect.y + tableGripMicro.rect.w * 0.5 - properties.viewportHeight * 0.5;

    this.cam.updateMatrixWorld(true);
    this.cam.setViewOffset(properties.viewportWidth, properties.viewportHeight, 0, dy, properties.viewportWidth, properties.viewportHeight);
    this.cam.updateProjectionMatrix();

    const ux = dx * o + this.localOffset * tableGripMicro.rect.z * 0.25 * o;
    const yBase = -0.5;
    this.container.scale.setScalar(scale);
    this.container.rotation.x = math.mix((-110 * Math.PI) / 180, 0.1, r);
    this.container.position.set(ux * 0.8, yBase - 0.1, 0);
    this.mesh.position.set(0, -yBase / scale, 0);

    const clampedDt = math.clamp(dt, 1 / 120, 1 / 45);
    this.time += clampedDt;
    const targetOffset = tableGripMicro.offsetX;
    this.localOffset = math.mix(this.localOffset, targetOffset, 1 - Math.exp(-clampedDt * 10));
    this.rootPos.x = (ux * 0.2) / scale;

    if (cameraControls.isDeviceReady) {
      this.rootQuat.copy(cameraControls.deviceQuaterion);
    } else {
      const mx = (input.mousePixelXY.x - tableGripMicro.rect.x - tableGripMicro.rect.z * 0.5) / Math.max(1, properties.viewportWidth);
      const my = (properties.viewportHeight - input.mousePixelXY.y - tableGripMicro.rect.y - tableGripMicro.rect.w * 0.5) / Math.max(1, properties.viewportHeight);
      this.rootQuat.setFromEuler(this.e.set(-my / 2, mx, -(targetOffset - this.localOffset)));
    }
    this.wiggle.setRootTransform(this.rootPos, this.rootQuat);
    this.wiggle.update(clampedDt, 3);
    (this.mesh.material as ShaderMaterial).uniforms.u_scale.value = scale;
  }
}

export const tableGripMicroWaterBear = new TableGripMicroWaterBear();

const wb2DVert = `
attribute vec2 a_instancePosition;
attribute float a_instanceRotation;
attribute vec2 a_uvOffsetX;
attribute float a_spriteAspect;
attribute float a_spriteScale;
attribute vec3 a_collision;
uniform float u_scale;
uniform vec2 u_resolution;
varying vec2 v_uv;
varying vec2 v_uvOffsetX;
#define PI 3.14159265358979323846
void main(){
  vec2 impulse=a_collision.xy;
  float impulseRatio=a_collision.z;
  vec2 impulseDir=length(impulse)>0.0001?normalize(impulse):vec2(1.,0.);
  float prod=dot(2.0*(uv-0.5),impulseDir);
  vec2 pos=position.xy+0.025*sin(PI*impulseRatio)*(0.5+0.5*sin(4.0*PI*prod+32.0*impulseRatio))*impulseDir;
  pos*=a_spriteScale*u_scale*vec2(a_spriteAspect,1.0);
  float wobble=pow(cos(0.5*PI*impulseRatio)*sin(8.0*PI*impulseRatio),2.0);
  pos*=1.0+0.12*vec2(wobble,-wobble);
  float c=cos(a_instanceRotation),s=sin(a_instanceRotation);
  pos=vec2(pos.x*c-pos.y*s,pos.x*s+pos.y*c)/vec2(u_resolution.x/u_resolution.y,1.0)+a_instancePosition;
  gl_Position=vec4(pos,0.,1.);
  v_uv=uv;
  v_uvOffsetX=a_uvOffsetX;
}`;

const wb2DFrag = `
uniform sampler2D u_texture;
uniform float u_opacity;
varying vec2 v_uv;
varying vec2 v_uvOffsetX;
void main(){
  vec2 tc=vec2(v_uvOffsetX.x+v_uv.x*(v_uvOffsetX.y-v_uvOffsetX.x),v_uv.y);
  vec4 sprite=texture2D(u_texture,tc);
  gl_FragColor=vec4(vec3(sprite.r)*sprite.g,u_opacity*sprite.g);
}`;

const SPRITE_W = [338, 220, 364, 440, 426, 416];
const SPRITE_S = [1.3, 1.5, 1.3, 1, 1, 1];
const SPRITE_TOT = SPRITE_W.reduce((a, b) => a + b, 0);
const WB_COUNT = SPRITE_W.length * 2;
const _wbV0 = new Vector2();
const _wbV1 = new Vector2();
const _wbV2 = new Vector2();
const _wbImp = new Vector2();

class TableGripMicroWaterBear2D {
  container = new Object3D();
  isActive = true;
  defaultScale = 0.12;
  private positions = new Float32Array(WB_COUNT * 2);
  private rotations = new Float32Array(WB_COUNT);
  private dirs = new Float32Array(WB_COUNT * 2);
  private uvOffs = new Float32Array(WB_COUNT * 2);
  private aspects = new Float32Array(WB_COUNT);
  private speeds = new Float32Array(WB_COUNT);
  private targetSpeeds = new Float32Array(WB_COUNT);
  private angVels = new Float32Array(WB_COUNT);
  private scales = new Float32Array(WB_COUNT);
  private collisions = new Float32Array(WB_COUNT * 3);
  private startAnim = 0;
  private wasActive = false;
  private mesh?: Mesh;

  init() {
    const geom = new InstancedBufferGeometry();
    const plane = new PlaneGeometry(1, 1, 8, 8);
    for (const k in plane.attributes) geom.setAttribute(k, plane.attributes[k]);
    geom.setIndex(plane.getIndex());

    const uvs: number[] = [0];
    for (let i = 0; i < SPRITE_W.length; i++) uvs.push(uvs[i] + SPRITE_W[i]);

    for (let i = 0; i < WB_COUNT; i++) {
      const r = i % SPRITE_W.length;
      this.uvOffs[i * 2] = uvs[r] / SPRITE_TOT;
      this.uvOffs[i * 2 + 1] = uvs[r + 1] / SPRITE_TOT;
      this.aspects[i] = SPRITE_W[r] / 256;
      const a = Math.random() * Math.PI * 2;
      this.positions[i * 2] = 0;
      this.positions[i * 2 + 1] = -0.25;
      this.dirs[i * 2] = Math.cos(a);
      this.dirs[i * 2 + 1] = Math.sin(a);
      this.rotations[i] = a;
      this.speeds[i] = this.targetSpeeds[i] = 0.1 + Math.random() * 0.2;
      this.angVels[i] = -1.5 + Math.random() * 3;
      this.scales[i] = SPRITE_S[r];
      this.collisions[i * 3] = this.collisions[i * 3 + 1] = this.collisions[i * 3 + 2] = 1;
    }

    geom.setAttribute("a_instancePosition", new InstancedBufferAttribute(this.positions, 2));
    geom.setAttribute("a_instanceRotation", new InstancedBufferAttribute(this.rotations, 1));
    geom.setAttribute("a_uvOffsetX", new InstancedBufferAttribute(this.uvOffs, 2));
    geom.setAttribute("a_spriteAspect", new InstancedBufferAttribute(this.aspects, 1));
    geom.setAttribute("a_spriteScale", new InstancedBufferAttribute(this.scales, 1));
    geom.setAttribute("a_collision", new InstancedBufferAttribute(this.collisions, 3));

    this.mesh = new Mesh(
      geom,
      new ShaderMaterial({
        uniforms: {
          u_texture: {
            value: properties.loader.load<Texture>(`${settings.TEXTURE_PATH}table/WATERBEAR_2.webp`, {
              type: "texture",
              autoMobile: true,
            }).content,
          },
          u_scale: { value: 0 },
          u_resolution: properties.sharedUniforms.u_resolution,
          u_opacity: { value: 0 },
        },
        vertexShader: wb2DVert,
        fragmentShader: wb2DFrag,
        depthTest: false,
        depthWrite: false,
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: SrcAlphaFactor,
        blendDst: OneMinusSrcAlphaFactor,
        blendEquationAlpha: AddEquation,
        blendDstAlpha: OneFactor,
        blendSrcAlpha: ZeroFactor,
      })
    );
    this.mesh.renderOrder = 100;
    this.mesh.frustumCulled = false;
    this.container.add(this.mesh);
  }

  resize() {
    this.defaultScale = properties.useMobileLayout ? 0.08 : 0.12;
  }

  update(dt: number, show: boolean) {
    if (!this.mesh) return;
    const opacity = tableGripMicroWaterBear.activeRatio * tableGripMicro.showRatio * (1 - tableGripMicro.hideRatio);
    const active = show && opacity > 0;
    if (!this.wasActive && active) {
      this.startAnim = 0;
      for (let i = 0; i < WB_COUNT; i++) {
        this.positions[i * 2] = 0;
        this.positions[i * 2 + 1] = -0.25;
        this.collisions[i * 3] = this.collisions[i * 3 + 1] = this.collisions[i * 3 + 2] = 1;
      }
    }
    this.wasActive = active;
    this.container.visible = active;
    if (!active) return;

    this.startAnim = math.clamp(this.startAnim + 0.25 * dt, 0, 1);
    const scale = math.fit(this.startAnim, 0, 0.5, 0, this.defaultScale, ease.elasticOut);
    const mat = this.mesh.material as ShaderMaterial;
    mat.uniforms.u_scale.value = scale;
    mat.uniforms.u_opacity.value = opacity;

    const aspect = properties.resolution.x / Math.max(1, properties.resolution.y);
    const damp = 1 - Math.exp(-dt * 2);

    for (let i = 0; i < WB_COUNT; i++) {
      this.speeds[i] = Math.max(0.1, this.speeds[i] + (this.targetSpeeds[i] - this.speeds[i]) * damp);
      _wbV0.fromArray(this.positions, i * 2);
      _wbV1.fromArray(this.dirs, i * 2);
      _wbV0.addScaledVector(_wbV1, (this.speeds[i] + (1 - this.startAnim)) * dt);

      const s = this.scales[i] * scale;
      const hw = 0.5 * s * this.aspects[i] / aspect;
      const hh = 0.5 * s;
      let hit = false;
      if (_wbV0.x < -1 + hw) { _wbV0.x = -1 + hw; _wbV1.x *= -1; hit = true; _wbImp.set(-1, 0); }
      else if (_wbV0.x > 1 - hw) { _wbV0.x = 1 - hw; _wbV1.x *= -1; hit = true; _wbImp.set(1, 0); }
      if (_wbV0.y < -1 + hh) { _wbV0.y = -1 + hh; _wbV1.y *= -1; hit = true; _wbImp.set(0, -1); }
      else if (_wbV0.y > 1 - hh) { _wbV0.y = 1 - hh; _wbV1.y *= -1; hit = true; _wbImp.set(0, 1); }

      if (hit) {
        _wbImp.rotateAround(_wbV2.set(0, 0), -this.rotations[i]);
        this.collisions[i * 3] = _wbImp.x;
        this.collisions[i * 3 + 1] = _wbImp.y;
        this.collisions[i * 3 + 2] = 0;
      }

      _wbV2.subVectors(_wbV0, input.mouseXY);
      const d = _wbV2.length();
      const maxR = 0.05 + Math.max(hw, hh);
      if (d < maxR && d > 1e-5) {
        _wbV2.divideScalar(d);
        const invDt = 1 / Math.max(dt, 1 / 120);
        _wbImp.copy(_wbV1).multiplyScalar(this.speeds[i]).addScaledVector(input.deltaXY, 0.1 * invDt);
        const nl = _wbImp.length();
        if (nl > 1e-6) {
          _wbV1.copy(_wbImp).divideScalar(nl);
          this.speeds[i] = Math.max(0.1, nl);
        }
        _wbImp.set(_wbV2.x, _wbV2.y).rotateAround(new Vector2(0, 0), -this.rotations[i]);
        this.collisions[i * 3] = _wbImp.x;
        this.collisions[i * 3 + 1] = _wbImp.y;
        this.collisions[i * 3 + 2] = 0;
      }

      _wbV0.toArray(this.positions, i * 2);
      _wbV1.toArray(this.dirs, i * 2);
      this.rotations[i] += math.clamp(this.angVels[i], -1.5, 1.5) * dt;
      this.collisions[i * 3 + 2] = math.clamp(this.collisions[i * 3 + 2] + dt, 0, 1);
    }

    const a = this.mesh.geometry.attributes;
    (a.a_instancePosition as InstancedBufferAttribute).needsUpdate = true;
    (a.a_instanceRotation as InstancedBufferAttribute).needsUpdate = true;
    (a.a_collision as InstancedBufferAttribute).needsUpdate = true;
  }
}

export const tableGripMicroWaterBear2D = new TableGripMicroWaterBear2D();

const microVert = `
attribute vec3 position;
uniform vec4 u_rect;
uniform vec2 u_viewportResolution;
uniform float u_offsetX;
uniform float u_delayedOffsetX;
uniform vec2 u_textureSize;
uniform vec2 u_mouseOffset;
uniform float u_uvBoxAspect;
uniform float u_zoom;
varying vec2 v_uv;
varying vec2 v_screenUv;
varying vec2 v_uvFrom;
varying vec2 v_uvTo;
void main(){
  vec2 pos=position.xy*.5+.5;
  v_uv=pos;
  pos=mix(u_rect.xy,u_rect.xy+u_rect.zw,pos)/u_viewportResolution;
  v_screenUv=pos.xy;
  gl_Position=vec4(pos*2.-1.,0.,1.0);
  vec2 baseUv=position.xy*.5*u_textureSize;
  baseUv.x*=u_textureSize.y/u_textureSize.x*u_uvBoxAspect;
  float span=(u_textureSize.x-u_textureSize.y*u_uvBoxAspect)/2.;
  v_uvFrom=(((baseUv+vec2(u_delayedOffsetX*5.*span,0.))/u_textureSize+u_mouseOffset*.5+vec2(0.,.08))/u_zoom)-vec2(0.,.08)+.5;
  v_uvTo=(((baseUv+vec2(u_offsetX*5.*span,0.))/u_textureSize+u_mouseOffset*.5+vec2(0.,.08))/u_zoom)-vec2(0.,.08)+.5;
}`;

const microFrag = `
layout(location=1) out vec4 pc_fragVelocity;
#define gl_FragVelocity pc_fragVelocity
vec4 pack2HalfToRGBA(const in vec2 v){
  vec4 r=vec4(v.x,fract(v.x*255.0),v.y,fract(v.y*255.0));
  return vec4(r.x-r.y/255.0,r.y,r.z-r.w/255.0,r.w);
}
uniform sampler2D u_texture;
uniform sampler2D u_sceneCacheTexture;
uniform vec2 u_textureSize;
uniform float u_opacity;
uniform float u_brightness;
uniform vec2 u_mouseOffset;
varying vec2 v_uvFrom;
varying vec2 v_uvTo;
varying vec2 v_screenUv;
#include <linearstep>
#include <getBlueNoise>
#include <sampleBlur>
void main(){
  vec3 blueNoise=getBlueNoise(gl_FragCoord.xy);
  float sbit=1./float(BLUR_SAMPLE),t=sbit*blueNoise.z;
  vec3 color=vec3(0.);
  for(int i=0;i<BLUR_SAMPLE;i++){
    t+=sbit;
    color+=texture2D(u_texture,mix(v_uvFrom,v_uvTo,t)).rgb;
  }
  color/=float(BLUR_SAMPLE);
  vec2 midUv=(v_uvFrom+v_uvTo)*.5;
  float edgeStrength=max(0.,abs(midUv.y-.5)-.5);
  color=mix(color,sampleBlur(u_texture,midUv,1./u_textureSize,edgeStrength*u_textureSize.y*5.,blueNoise.x).rgb,min(1.,edgeStrength*10.));
  color=vec3(mix(mix(color.r,color.g,linearstep(-0.5,0.,u_mouseOffset.x)),color.b,linearstep(0.,0.5,u_mouseOffset.x)))*u_brightness;
  vec3 sceneColor=pow(texture2D(u_sceneCacheTexture,v_screenUv).rgb,vec3(2.2));
  color=mix(sceneColor,color,min(u_opacity,1.-min(1.,edgeStrength)));
  gl_FragColor=vec4(pow(color,vec3(1./2.2)),u_opacity);
  gl_FragVelocity=pack2HalfToRGBA(vec2(0.5));
}`;

class TableGripMicro {
  rect = new DomGLRect();
  container = new Object3D();
  showRatio = 0;
  hideRatio = 0;
  offsetX = 0;
  delayedOffsetX = 0;
  mouseOffset = new Vector2();
  mouseZoom = 1;
  private mesh!: Mesh;
  private uniforms!: Record<string, { value: unknown }>;

  preInit() {
    tableGripMicroWaterBear.preInit();
    this.container.add(tableGripMicroWaterBear.container);
    this.container.add(tableGripMicroWaterBear2D.container);
  }

  init() {
    this.uniforms = {
      u_texture: {
        value: properties.loader.load<Texture>(`${settings.TEXTURE_PATH}table/microscopic.webp`, {
          type: "texture",
          colorSpace: SRGBColorSpace,
          wrapS: RepeatWrapping,
          autoMobile: true,
        }).content,
      },
      u_rect: { value: this.rect },
      u_sceneCacheTexture: postprocessing.sharedUniforms.u_sceneCacheTexture,
      u_textureSize: { value: new Vector2(2048, 512) },
      u_viewportResolution: properties.sharedUniforms.u_viewportResolution,
      u_resolution: properties.sharedUniforms.u_resolution,
      u_uvBoxAspect: { value: 2 },
      u_offsetX: { value: 0 },
      u_mouseOffset: { value: this.mouseOffset },
      u_zoom: { value: 1 },
      u_delayedOffsetX: { value: 0 },
      u_brightness: { value: 1 },
      u_opacity: { value: 0 },
      ...blueNoise.sharedUniforms,
    };

    this.mesh = new Mesh(
      fboHelper.quadGeom,
      fboHelper.createRawShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: microVert,
        fragmentShader: microFrag,
        depthTest: false,
        depthWrite: false,
        derivatives: true,
        glslVersion: GLSL3,
        defines: { BLUR_SAMPLE: 16 },
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 101;
    const orig = this.mesh.onBeforeRender;
    this.mesh.onBeforeRender = (r, s, c, g, m, grp) => {
      postprocessing.cacheScene(true, 0);
      orig.call(this.mesh, r, s, c, g, m, grp);
    };
    this.container.add(this.mesh);
    tableGripMicroWaterBear.init();
    tableGripMicroWaterBear2D.init();
  }

  resize(w: number, h: number) {
    tableGripMicroWaterBear.resize(w, h);
    tableGripMicroWaterBear2D.resize();
  }

  update(dt: number) {
    const opacity = this.showRatio * (1 - this.hideRatio);
    const active = opacity > 0;
    this.container.visible = active;
    if (!this.mesh) return;

    this.delayedOffsetX = math.mix(this.delayedOffsetX, this.offsetX, 1 - Math.exp(dt * -40));
    this.uniforms.u_offsetX.value = this.offsetX;
    this.uniforms.u_delayedOffsetX.value = this.delayedOffsetX;
    this.uniforms.u_opacity.value = opacity;
    this.uniforms.u_brightness.value = math.fit(this.showRatio, 0.5, 1, 0.3, 1, ease.cubicOut);
    this.uniforms.u_zoom.value = math.fit(this.showRatio, 0, 1, 0.5, 1, ease.cubicOut) * this.mouseZoom;

    if (active) {
      tableGripMicroWaterBear.update(dt, active);
      tableGripMicroWaterBear2D.update(dt, active);
      this.uniforms.u_brightness.value =
        (this.uniforms.u_brightness.value as number) *
        math.fit(tableGripMicroWaterBear.activeRatio, 0, 1, 1, 0.15);
    }
  }
}

export const tableGripMicro = new TableGripMicro();

class TableGrip {
  container = new Object3D();
  showRatio = 0;
  hideRatio = 0;

  preInit() {
    tableGripOverlay.preInit();
    this.container.add(tableGripOverlay.container);
    tableGripMicro.preInit();
    this.container.add(tableGripMicro.container);
  }

  init() {
    tableGripOverlay.init();
    tableGripMicro.init();
  }

  resize(w: number, h: number) {
    tableGripMicro.resize(w, h);
  }

  update(dt: number) {
    this.container.visible = this.showRatio > 0 && this.hideRatio < 1;
    tableGripOverlay.opacity = math.fit(this.showRatio, 0, 0.5, 0, 1);
    tableGripOverlay.zoom = math.fit(this.showRatio, 0, 1, 1, 1.25);
    tableGripOverlay.blurRatio = math.fit(this.showRatio, 0.5, 0.9, 0, 1);
    tableGripOverlay.brightness = math.fit(this.showRatio, 0.65, 1, 1, 0.1);
    tableGripOverlay.brightness = math.fit(this.hideRatio, 0.75, 1, tableGripOverlay.brightness, 0);
    tableGripOverlay.update();
    tableGripMicro.update(dt);
  }
}

export const tableGrip = new TableGrip();
