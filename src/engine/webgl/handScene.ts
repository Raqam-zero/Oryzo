import {
  BufferGeometry,
  DataTexture,
  Matrix4,
  Object3D,
  Quaternion,
  RepeatWrapping,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
} from "three";
import { ease } from "../core/ease";
import { input } from "../core/input";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { SecondOrderDynamics } from "../core/secondOrderDynamics";
import { settings } from "../core/settings";
import { bg } from "./bg";
import { blueNoise } from "./blueNoise";
import { cameraControls } from "./cameraControls";
import { coaster } from "./coaster";
import { fboHelper } from "./fboHelper";
import { postprocessing } from "./postprocessing";
import { FrameAnimation } from "./splats";
import { PostProfile, TAAMesh } from "./taaCamera";
import { textureHelper } from "./textureHelper";

const handVert = `
varying vec3 v_viewNormal;
varying vec3 v_worldPosition;
varying vec2 v_uv1;
varying vec2 v_uv2;
varying vec3 v_viewPosition;
varying vec3 v_modelPosition;
attribute vec4 boneIndices;
attribute vec4 boneWeights;
attribute vec4 fingerWeights;
uniform sampler2D u_skinPositionTexture;
uniform sampler2D u_skinOrientTexture;
uniform vec2 u_skinTextureSize;
uniform vec2 u_uvOffset1;
uniform vec2 u_uvOffset2;
varying float v_f;
varying vec4 v_fingerWeights;
vec3 qrotate(vec4 q,vec3 v){
  return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);
}
void applySkin(inout vec3 pos,inout vec3 nor,float boneIndex,float boneWeight){
  vec2 skinUv=vec2(boneIndex+.5,.5)/u_skinTextureSize;
  vec4 quat=texture2D(u_skinOrientTexture,skinUv);
  pos+=(qrotate(quat,position)+texture2D(u_skinPositionTexture,skinUv).xyz)*boneWeight;
  nor+=qrotate(quat,normal)*boneWeight;
}
#include <taaJitteringVert>
void main(){
  vec3 pos=vec3(0.);
  vec3 nor=vec3(0.);
  applySkin(pos,nor,boneIndices.x,boneWeights.x);
  applySkin(pos,nor,boneIndices.y,boneWeights.y);
  applySkin(pos,nor,boneIndices.z,boneWeights.z);
  applySkin(pos,nor,boneIndices.w,boneWeights.w);
  vec4 viewPos=modelViewMatrix*vec4(pos,1.0);
  getTAAPositions(pos,gl_Position,v_currentFramePosition,v_previousFramePosition);
  v_uv1=uv*0.5+u_uvOffset1;
  v_uv2=uv*0.5+u_uvOffset2;
  v_viewPosition=-viewPos.xyz;
  v_viewNormal=normalMatrix*nor;
  v_worldPosition=(modelMatrix*vec4(pos,1.0)).xyz;
  v_f=dot(normal,normalize(vec3(.6,.5,0.)+position*8.));
  v_modelPosition=position;
  v_fingerWeights=fingerWeights;
}`;

const handFrag = `
varying vec3 v_viewNormal;
varying vec2 v_uv1;
varying vec2 v_uv2;
varying vec3 v_modelPosition;
varying vec3 v_worldPosition;
varying vec3 v_viewPosition;
varying float v_f;
uniform sampler2D u_handTexture;
uniform vec3 u_rimColor;
uniform float u_uvBlend;
uniform vec2 u_resolution;
uniform float u_opacity;
uniform float u_highlightRatio;
uniform sampler2D u_lmsTexture;
uniform float u_time;
varying vec4 v_fingerWeights;
uniform vec4 u_fingerWeights;
#include <linearstep>
#include <getBlueNoise>
#include <getBgColor>
#include <taaJitteringFragPars>
void main(){
  vec3 blueNoise=getBlueNoise(gl_FragCoord.xy);
  vec3 viewNormal=normalize(v_viewNormal);
  vec3 N=normalize((vec4(viewNormal,0.)*viewMatrix).xyz);
  vec3 V=normalize(cameraPosition-v_worldPosition);
  vec3 rimColor=pow(u_rimColor,vec3(2.2));
  vec3 albedo=mix(texture2D(u_handTexture,v_uv1).rgb,texture2D(u_handTexture,v_uv2).rgb,max(min(1.,dot(u_fingerWeights,v_fingerWeights)),u_uvBlend));
  float luma=dot(albedo,vec3(0.2126,0.7152,0.0722));
  float lightIntensity=300.0*u_highlightRatio;
  float scatterIntensity=100.0*u_highlightRatio;
  vec3 appleColor0=texture2D(u_lmsTexture,4.0*v_modelPosition.yz+blueNoise.xy*0.5-u_time).rgb;
  vec3 appleColor1=texture2D(u_lmsTexture,4.0*v_modelPosition.yz+blueNoise.xy*0.5+u_time).rgb;
  vec3 color=albedo+u_highlightRatio*albedo*mix(appleColor0,appleColor1,0.5);

  vec3 lightPos=100.0*vec3(0.8,-0.9,-0.05);
  vec3 L=normalize(lightPos-v_worldPosition);
  float spec=pow(max(0.0,dot(N,normalize(V+L))),50.0);
  float totalSpec=spec;
  color+=appleColor0*0.4*lightIntensity*luma*max(0.0,dot(N,L))*spec;
  color+=2.0*scatterIntensity*luma*rimColor*pow(max(0.0,dot(V,-normalize(L+N*0.5))),4.0)*max(0.0,dot(-N,L));

  lightPos=100.0*vec3(-0.7,-0.5,-0.2);
  L=normalize(lightPos-v_worldPosition);
  spec=pow(max(0.0,dot(N,normalize(V+L))),50.0);
  totalSpec+=spec;
  color+=appleColor1*lightIntensity*luma*max(0.0,dot(N,L))*spec;
  color+=3.0*scatterIntensity*luma*rimColor*pow(max(0.0,dot(V,-normalize(L+N*0.5))),4.0)*max(0.0,dot(-N,L));

  gl_FragColor=vec4(color,min(1.,totalSpec*2.));
  float screenY=gl_FragCoord.y/u_resolution.y;
  float opacity=smoothstep(0.,1.,u_opacity*2.-(.5-min(.5,screenY)*2.));
  gl_FragColor.rgb=pow(mix(getBgColor(blueNoise.z),gl_FragColor.rgb,opacity),vec3(1.0/2.2));
  #include <taaJitteringFrag>
}`;

interface RigNode extends Object3D {
  index: number;
  targetId: number;
  defaultWorldMatrix: Matrix4;
  defaultWorldMatrixInverse: Matrix4;
}

const ROOT = new Matrix4()
  .fromArray([1.08842, 0, -0.159194, 0, 0, 1.1, 0, 0, 0.159194, 0, 1.08842, 0, -0.00995603, 0.524108, -0.0576238, 1])
  .transpose();
const ROOT_INV = new Matrix4().copy(ROOT).invert();
const FINGER_ANGLES = [0.1, 0.25, 0.25, 0.3];
const _v0 = new Vector3();
const _v1 = new Vector3();
const _q0 = new Quaternion();
const _q1 = new Quaternion();
const _m0 = new Matrix4();
const _m1 = new Matrix4();

class HandRig {
  container = new Object3D();
  animationRatio = 0;
  fingersActiveRatio = 0;
  opacity = 1;
  highlightRatio = 0;

  private readonly boneCount = 36;
  private frameCount = 0;
  private positions?: Float32Array;
  private orients?: Float32Array;
  private posData?: Float32Array;
  private oriData?: Float32Array;
  private skinPosTex?: DataTexture;
  private skinOriTex?: DataTexture;
  private sceneObj?: RigNode;
  private handGeometry!: BufferGeometry;
  private handMesh?: TAAMesh;
  private fingerDynamics: SecondOrderDynamics<number>[] = [];
  private fingerWeights = [0, 0, 0, 0];

  uniforms = {
    u_animationRatio: { value: 0 },
    u_skinPositionTexture: { value: null as DataTexture | null },
    u_skinOrientTexture: { value: null as DataTexture | null },
    u_skinTextureSize: { value: new Vector2() },
    u_uvOffset1: { value: new Vector2() },
    u_uvOffset2: { value: new Vector2() },
    u_uvBlend: { value: 0 },
    u_handTexture: { value: null as Texture | null },
    u_rimColor: bg.sharedUniforms.u_bgColor1,
    u_resolution: properties.sharedUniforms.u_resolution,
    u_fingerWeights: { value: this.fingerWeights },
    u_opacity: { value: 1 },
    u_highlightRatio: { value: 0 },
  };

  preInit() {
    properties.loader.add(`${settings.MODEL_PATH}hand.buf`, {
      onLoad: (g) => {
        this.handGeometry = g as BufferGeometry;
      },
    });
    properties.loader.add(`${settings.MODEL_PATH}hand_animation.buf`, {
      onLoad: (g) => this._onAnimLoad(g as BufferGeometry),
    });
    this.uniforms.u_handTexture.value = properties.loader.add<Texture>(
      `${settings.TEXTURE_PATH}hero/AI_HAND.webp`,
      { type: "texture", colorSpace: SRGBColorSpace, autoMobile: true }
    ).content;
    for (let i = 0; i < 4; i++) {
      this.fingerDynamics[i] = new SecondOrderDynamics(0, 1.5, 0.5, 3);
    }
  }

  private _onAnimLoad(geom: BufferGeometry) {
    if (!geom?.attributes) return;
    this.positions = geom.attributes.position.array as Float32Array;
    this.orients = geom.attributes.orient.array as Float32Array;
    this.frameCount = this.positions.length / this.boneCount / 3;
    this.posData = new Float32Array(this.boneCount * 4);
    this.oriData = new Float32Array(this.boneCount * 4);
    this.skinPosTex = this.uniforms.u_skinPositionTexture.value = fboHelper.createDataTexture(
      this.posData,
      this.boneCount,
      1,
      true,
      true
    );
    this.skinOriTex = this.uniforms.u_skinOrientTexture.value = fboHelper.createDataTexture(
      this.oriData,
      this.boneCount,
      1,
      true,
      true
    );
    this.uniforms.u_skinTextureSize.value.set(this.boneCount, 1);

    const root = (this.sceneObj = geom.userData.sceneObject as RigNode);
    if (root) {
      root.children[0]?.removeFromParent();
      root.updateMatrixWorld(true);
      for (let i = 0; i < root.children.length; i++) {
        (root.children[i] as RigNode).index = i;
      }
      root.traverse((n) => {
        const node = n as RigNode;
        node.defaultWorldMatrix = node.matrixWorld.clone();
        node.defaultWorldMatrixInverse = node.matrixWorld.clone().invert();
        node.targetId = parseInt(node.name, 10);
        if (node.parent && node.parent !== root) {
          node.index = (node.parent as RigNode).index;
        }
      });
    }
  }

  init() {
    if (!this.handGeometry) return;
    this.handMesh = new TAAMesh(
      this.handGeometry,
      new ShaderMaterial({
        vertexShader: handVert,
        fragmentShader: handFrag,
        uniforms: {
          u_lmsTexture: { value: postprocessing.appleEfx.lmsTexture },
          u_time: properties.sharedUniforms.u_time,
          ...this.uniforms,
          ...blueNoise.sharedUniforms,
          ...bg.sharedUniforms,
        },
      })
    );
    this.handMesh.frustumCulled = false;
    this.container.add(this.handMesh);
  }

  update(dt: number) {
    if (!this.handMesh || !this.positions || !this.orients || !this.posData || !this.oriData || !this.sceneObj) return;
    const active = this.animationRatio > 0;
    this.container.visible = active;
    if (!active) return;

    const frame = this.animationRatio * (this.frameCount - 1);
    const f0 = Math.floor(frame);
    const f1 = Math.min(f0 + 1, this.frameCount - 1);
    const blend = frame - f0;

    const uvProgress = math.fit(frame, 20, 40, 0, 2, ease.cubicOut);
    let u = Math.floor(uvProgress);
    let c = Math.ceil(uvProgress);
    let uvb = uvProgress - u;
    if (this.fingersActiveRatio > 0) {
      u = 2;
      c = 3;
      uvb = 0;
    }
    this.uniforms.u_uvOffset1.value.set((u % 2) / 2, (u >> 1) / 2);
    this.uniforms.u_uvOffset2.value.set((c % 2) / 2, (c >> 1) / 2);
    this.uniforms.u_uvBlend.value = uvb;
    this.handMesh.visible = active;
    this.uniforms.u_animationRatio.value = this.animationRatio;
    this.uniforms.u_opacity.value = this.opacity;
    this.uniforms.u_highlightRatio.value = this.highlightRatio;

    for (let i = 0; i < 4; i++) {
      const target = cameraControls.isDeviceReady
        ? 1 - Math.abs(math.fit(math.clamp(cameraControls.deviceVirtualMouseXY.length(), 0, 1) - i * 0.2, 0, 0.6, 0, 1) - 0.5) * 2
        : (1 - Math.abs(math.fit(input.mouseXY.y, -0.2 - i * 0.1, -0.7 - i * 0.1, 0, 1) - 0.5) * 2) *
          math.fit(Math.abs(input.mouseXY.x), 0.2, 0.3, 1, 0);
      this.fingerDynamics[i].update(dt, target);
      this.fingerWeights[i] = this.fingerDynamics[i].value * this.fingersActiveRatio;
    }

    for (let i = 0, q = 0; i < this.boneCount; i++, q += 4) {
      let idx0 = f0 * this.boneCount * 3 + i * 3;
      let idx1 = f1 * this.boneCount * 3 + i * 3;
      _v0.set(this.positions[idx0], this.positions[idx0 + 1], this.positions[idx0 + 2]);
      _v1.set(this.positions[idx1], this.positions[idx1 + 1], this.positions[idx1 + 2]);
      _v0.lerp(_v1, blend);
      this.posData[q] = _v0.x;
      this.posData[q + 1] = _v0.y;
      this.posData[q + 2] = _v0.z;
      this.posData[q + 3] = 1;

      idx0 = f0 * this.boneCount * 4 + i * 4;
      idx1 = f1 * this.boneCount * 4 + i * 4;
      _q0.set(this.orients[idx0], this.orients[idx0 + 1], this.orients[idx0 + 2], this.orients[idx0 + 3]);
      _q1.set(this.orients[idx1], this.orients[idx1 + 1], this.orients[idx1 + 2], this.orients[idx1 + 3]);
      _q0.slerp(_q1, blend);
      this.oriData[q] = _q0.x;
      this.oriData[q + 1] = _q0.y;
      this.oriData[q + 2] = _q0.z;
      this.oriData[q + 3] = _q0.w;
    }

    const root = this.sceneObj;
    root.traverse((n) => {
      const p = n as RigNode;
      if (!p.parent) return;
      _v0.fromArray(this.posData!, p.targetId * 4);
      _q0.fromArray(this.oriData!, p.targetId * 4);
      p.matrixWorld.compose(_v0, _q0, _v1.set(1, 1, 1)).premultiply(ROOT_INV).multiply(p.defaultWorldMatrix);
      if (p.parent === root && p.userData.parentIdx) {
        const pid = (p.userData.parentIdx as { value: number }).value;
        _v0.fromArray(this.posData!, pid * 4);
        _q0.fromArray(this.oriData!, pid * 4);
        _m1
          .compose(_v0, _q0, _v1)
          .premultiply(ROOT_INV)
          .multiply(_m0.fromArray((p.userData.parentMatrix as { value: number[] }).value))
          .invert();
      } else {
        _m1.copy(p.parent.matrixWorld).invert();
      }
      p.matrix.multiplyMatrices(_m1, p.matrixWorld).decompose(p.position, p.quaternion, _v1);
    });

    root.traverse((n) => {
      const p = n as RigNode;
      if (!p.parent) return;
      ROOT_INV.decompose(_v0, _q1, _v1);
      if (p.children.length > 0 && this.animationRatio === 1) {
        const fw = this.fingerWeights[p.index];
        if (fw) {
          _q0.setFromAxisAngle(_v0.set(1, 0, 0), fw * FINGER_ANGLES[p.index]);
          p.quaternion.premultiply(_q0);
        }
      }
      p.matrix.compose(p.position, p.quaternion, _v0.set(1, 1, 1));
      if (p.parent === root && p.userData.parentIdx) {
        const pid = (p.userData.parentIdx as { value: number }).value;
        _v0.fromArray(this.posData!, pid * 4);
        _q0.fromArray(this.oriData!, pid * 4);
        _m1
          .compose(_v0, _q0, _v1)
          .premultiply(ROOT_INV)
          .multiply(_m0.fromArray((p.userData.parentMatrix as { value: number[] }).value));
        p.matrixWorld.multiplyMatrices(_m1, p.matrix);
      } else {
        p.matrixWorld.multiplyMatrices(p.parent.matrixWorld, p.matrix);
      }
      _m0.copy(p.matrixWorld).multiply(p.defaultWorldMatrixInverse).premultiply(ROOT).decompose(_v0, _q0, _v1);
      _v0.toArray(this.posData!, p.targetId * 4);
      _q0.toArray(this.oriData!, p.targetId * 4);
    });

    if (this.skinPosTex) this.skinPosTex.needsUpdate = true;
    if (this.skinOriTex) this.skinOriTex.needsUpdate = true;
  }
}

export const handRig = new HandRig();

const HAND_FRAME_START = 71;
const HAND_FRAME_END = 116;
const _hsV0 = new Vector3();
const _hsV1 = new Vector3();
const HAND_PROFILE = new PostProfile({ bloomAmount: 1.4, bloomLumaStrength: 0.2 });
const APPLE_PROFILE = new PostProfile({ bloomAmount: 3, bloomSelectiveStrength: 1 });
const HERO_FOV = 2 * Math.atan(((1260 * 41.4) / 2240) / 2 / 50) * (180 / Math.PI);

class HandScene {
  container = new Object3D();
  animationRatio = 0;
  fingersActiveRatio = 0;
  handOpacity = 1;
  isActive = false;
  highlightRatio = 0;
  viewOffsetY = 0;
  cameraAnimation = new FrameAnimation();
  coasterAnimation = new FrameAnimation();
  coasterLightPosition = new Vector3(0.0237565, 0.77265, 0.435661);
  sharedUniforms = {
    u_envTexture: { value: null as Texture | null },
    u_specEnvTexture: { value: null as Texture | null },
  };

  preInit() {
    this.cameraAnimation.preInit(cameraControls, `${settings.MODEL_PATH}hero_camera.buf`);
    this.coasterAnimation.preInit(coaster.container, `${settings.MODEL_PATH}coaster_hero_animation.buf`);
    this.sharedUniforms.u_envTexture.value = textureHelper.loadRGBMTexture(
      `${settings.TEXTURE_PATH}hero/env_hand.webp`,
      { maxRange: 20 }
    );
    this.sharedUniforms.u_specEnvTexture.value = properties.loader.add<Texture>(
      `${settings.TEXTURE_PATH}hero/env_hand_spec_20.webp`,
      { type: "texture", wrapS: RepeatWrapping }
    ).content;
    handRig.preInit();
    this.container.add(handRig.container);
  }

  init() {
    handRig.init();
  }

  resize() {}

  preUpdate() {
    const t = this.animationRatio;
    this.container.visible = this.isActive;
    handRig.opacity = this.handOpacity;
    postprocessing.blendProfile(HAND_PROFILE, math.fit(t, 0, 0.1, 0, 1));
    postprocessing.blendProfile(APPLE_PROFILE, this.highlightRatio);

    const frame = t * Math.max(0, this.cameraAnimation.frameCount - 1);
    this.coasterAnimation.applyTransformByRatio(t);
    this.cameraAnimation.applyTransformByRatio(t);
    cameraControls.fov = HERO_FOV;

    bg.opacity = t > 0 ? 1 : 0;
    bg.clearColorRatio = math.fit(frame, HAND_FRAME_START * 0.5, HAND_FRAME_START, 1, 0);
    if (t < 1) bg.color0.setStyle("#4c3e37").convertSRGBToLinear();

    const r = math.fit(frame, 0, HAND_FRAME_START, 0, 1);
    if (properties.useMobileLayout) {
      const m = math.fit(frame, HAND_FRAME_START * 0.5, HAND_FRAME_START, 0, 1);
      cameraControls.viewOffsetY = math.fit(m, 0, 1, cameraControls.viewOffsetY, this.viewOffsetY);
      cameraControls.zoom = math.fit(m, 0, 1, cameraControls.zoom, 1 / Math.max(0.1, 1 - this.viewOffsetY));
    }

    properties.cameraLookStrength = math.fit(
      r * this.handOpacity,
      0,
      1,
      properties.cameraLookStrength,
      0.1
    );
    const camDist = _hsV0
      .set(0, 0, -1)
      .applyQuaternion(cameraControls.quaternion)
      .dot(_hsV1.copy(coaster.container.position).sub(cameraControls.position));
    properties.cameraDistance = math.fit(r, 0, 1, properties.cameraDistance, camDist);

    if (this.isActive) {
      handRig.animationRatio =
        math.fit(frame, HAND_FRAME_START, HAND_FRAME_END - 1, 0, 1) * this.handOpacity;
      handRig.fingersActiveRatio = this.fingersActiveRatio;
      handRig.highlightRatio = this.highlightRatio;
    }

    coaster.extraBumpScale = math.fit(t, 0.45, 0.5, 1.75, 0);
    coaster.envTexture2Uniform = this.sharedUniforms.u_envTexture;
    coaster.envBlendRatio = math.fit(frame, 47, 73, 0, 1);
    coaster.lightPosition.lerp(this.coasterLightPosition, math.fit(frame, 47, 73, 0, 1));
    coaster.handSectionHighlightRatio = this.highlightRatio;
  }

  update(dt: number) {
    if (this.isActive) handRig.update(dt);
  }
}

export const handScene = new HandScene();
