import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DataTexture,
  FloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  MaxEquation,
  Mesh,
  Object3D,
  OneFactor,
  Points,
  Quaternion,
  RedFormat,
  RGBAFormat,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from "three";
import { browser } from "../core/browser";
import { input } from "../core/input";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { settings } from "../core/settings";
import { bg } from "./bg";
import { blueNoise } from "./blueNoise";
import { cameraControls } from "./cameraControls";
import { coaster } from "./coaster";
import { fboHelper } from "./fboHelper";
import { postprocessing } from "./postprocessing";
import { shaderHelper } from "./shaderChunks";
import { PostProfile } from "./taaCamera";
import { textureHelper } from "./textureHelper";

const lightFieldSliceChunk = `
uniform vec2 u_lightFieldSlicedTextureSize;
uniform vec2 u_lightFieldSliceColRowCount;
uniform vec3 u_lightFieldGridCount;
uniform vec3 u_lightFieldVolumeOffset;
uniform vec3 u_lightFieldVolumeSize;
vec2 lightFieldGridToUv(vec3 grid){
  vec2 uv=grid.xy;
  vec2 colRow=floor(vec2(mod(grid.z,u_lightFieldSliceColRowCount.x),grid.z/u_lightFieldSliceColRowCount.x));
  uv+=colRow*u_lightFieldGridCount.xy+.5;
  return uv/u_lightFieldSlicedTextureSize;
}
vec3 clampLightFieldGrid(vec3 grid){
  return clamp(grid,vec3(.5),u_lightFieldGridCount-vec3(.5));
}
vec3 lightFieldPosToGrid(vec3 pos){
  return(pos-u_lightFieldVolumeOffset)/u_lightFieldVolumeSize*u_lightFieldGridCount;
}
vec3 clampedLightFieldPosToGrid(vec3 pos){
  return clampLightFieldGrid(lightFieldPosToGrid(pos));
}
vec4 sampleLightField(sampler2D tex,vec3 gridPos){
  gridPos.z-=.5;
  vec2 uv1=lightFieldGridToUv(clampLightFieldGrid(vec3(gridPos.xy,floor(gridPos.z)+.5)));
  vec2 uv2=lightFieldGridToUv(clampLightFieldGrid(vec3(gridPos.xy,ceil(gridPos.z)+.5)));
  return mix(texture2D(tex,uv1),texture2D(tex,uv2),fract(gridPos.z));
}`;

const sliceBlendFrag = `
uniform sampler2D u_prevSliceTexture;
uniform sampler2D u_drawnSliceTexture;
varying vec2 v_uv;
#include <lightFieldSlice>
float sampleSlice4(vec3 gridPos){
  vec3 so=vec3(-.5,.5,0.);
  return(
    texture2D(u_drawnSliceTexture,lightFieldGridToUv(clampLightFieldGrid(gridPos+so.xxz))).r+
    texture2D(u_drawnSliceTexture,lightFieldGridToUv(clampLightFieldGrid(gridPos+so.xyz))).r+
    texture2D(u_drawnSliceTexture,lightFieldGridToUv(clampLightFieldGrid(gridPos+so.yxz))).r+
    texture2D(u_drawnSliceTexture,lightFieldGridToUv(clampLightFieldGrid(gridPos+so.yyz))).r
  )/4.;
}
void main(){
  vec3 gridPos=vec3(mod(gl_FragCoord.xy,u_lightFieldGridCount.xy),dot(floor(gl_FragCoord.xy/u_lightFieldGridCount.xy),vec2(1.,u_lightFieldSliceColRowCount.x))+.5);
  float prev=texture2D(u_prevSliceTexture,v_uv).r;
  float curr=(sampleSlice4(gridPos+vec3(0.,0.,-1.))+sampleSlice4(gridPos)*2.+sampleSlice4(gridPos+vec3(0.,0.,1.)))*.25;
  prev+=(curr-prev)*mix(0.15,0.05,step(prev,curr));
  gl_FragColor=vec4(prev);
}`;

const beanVert = `
attribute vec2 instanceUv;
attribute float Cd;
uniform sampler2D u_positionTexture;
uniform sampler2D u_rotationTexture;
uniform float u_scale;
varying vec2 v_uv;
varying vec3 v_worldPosition;
varying vec3 v_viewNormal;
varying vec3 v_viewPosition;
varying float v_ao;
varying float v_brightness;
vec3 qrotate(vec4 q,vec3 v){return v+2.0*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void main(){
  vec4 posData=texture2D(u_positionTexture,instanceUv);
  vec4 rotData=texture2D(u_rotationTexture,instanceUv);
  vec3 worldPos=qrotate(rotData,position*u_scale)+posData.xyz;
  vec4 mv=modelViewMatrix*vec4(worldPos,1.0);
  v_viewNormal=normalMatrix*qrotate(rotData,normal);
  v_viewPosition=-mv.xyz;
  v_worldPosition=(modelMatrix*vec4(worldPos,1.0)).xyz;
  v_uv=uv;
  v_ao=Cd;
  v_brightness=posData.w;
  gl_Position=projectionMatrix*mv;
}`;

const beanFrag = `
uniform vec3 u_lightPosition;
uniform sampler2D u_coffeeBeansTexture;
uniform sampler2D u_lightFieldSlicedTexture;
#include <lightFieldSlice>
varying vec2 v_uv;
varying vec3 v_worldPosition;
varying vec3 v_viewPosition;
varying vec3 v_viewNormal;
varying float v_ao;
varying float v_brightness;
#include <perturbNormalArb>
void main(){
  vec4 map=texture2D(u_coffeeBeansTexture,v_uv);
  vec3 albedo=pow(map.rgb,vec3(2.2+0.8*(v_brightness-0.5)));
  vec2 dSTdx=dFdx(v_uv),dSTdy=dFdy(v_uv);
  vec2 dHdxy=(vec2(texture2D(u_coffeeBeansTexture,v_uv+dSTdx).w,texture2D(u_coffeeBeansTexture,v_uv+dSTdy).w)-map.w)*1.25;
  vec3 N=normalize((vec4(perturbNormalArb(-v_viewPosition,normalize(v_viewNormal),dHdxy,1.0),0.)*viewMatrix).xyz);
  vec3 V=normalize(cameraPosition-v_worldPosition);
  vec3 L=u_lightPosition-v_worldPosition;
  float ld=length(L);
  L/=max(0.0001,ld);
  float NdL=dot(N,L);
  float specular=pow(clamp(dot(N,normalize(L+V)),0.0,1.0),80.0-40.0*v_brightness);
  float att=1.0/(30.0*ld*ld+0.01);
  vec3 gp=lightFieldPosToGrid(v_worldPosition);
  float ao=pow(1.0-sampleLightField(u_lightFieldSlicedTexture,gp+N).r,3.0)*v_ao;
  float shadow=1.-max(sampleLightField(u_lightFieldSlicedTexture,gp+L).r,sampleLightField(u_lightFieldSlicedTexture,gp+L*2.).r);
  shadow*=shadow;
  vec3 color=albedo*max(0.,NdL)*att*shadow*ao+albedo*max(0.,-NdL)*att*(1.-shadow)*0.015+(albedo*0.8+0.2)*specular*att*shadow*ao;
  gl_FragColor=vec4(pow(color,vec3(1.0/2.2)),min(1.,shadow*ao*att));
}`;

const lfVert = `
attribute vec3 position;
attribute vec2 instanceUv;
uniform sampler2D u_positionTexture;
#include <lightFieldSlice>
varying vec4 v_color;
void main(){
  vec3 instPos=texture2D(u_positionTexture,instanceUv).xyz;
  vec2 uv=lightFieldGridToUv(clampedLightFieldPosToGrid(instPos));
  gl_Position=vec4(uv*2.0-1.0,0.0,1.0);
  gl_PointSize=1.;
  v_color=vec4(1.);
}`;

const lfFrag = `
varying vec4 v_color;
void main(){gl_FragColor=v_color;}`;

class AboutHeroLightField {
  GRID_COUNT = new Vector3(32, 16, 16);
  ORIGIN = new Vector3(0, 0, 0);
  VOLUME_SIZE = new Vector3(1.5, 0, 0);
  gridSize = 0;
  isReady = false;
  prevRT!: WebGLRenderTarget;
  currRT!: WebGLRenderTarget;
  drawnRT!: WebGLRenderTarget;
  blendMat!: ReturnType<typeof fboHelper.createRawShaderMaterial>;

  sharedUniforms = {
    u_lightFieldTexture3D: { value: null },
    u_lightFieldMaxLod: { value: 0 },
    u_lightFieldSlicedTexture: { value: null as Texture | null },
    u_lightFieldSlicedTextureSize: { value: new Vector2() },
    u_lightFieldSliceColRowCount: { value: new Vector2() },
    u_lightFieldGridSize: { value: 0 },
    u_lightFieldGridCount: { value: this.GRID_COUNT },
    u_lightFieldVolumeOffset: { value: new Vector3() },
    u_lightFieldVolumeSize: { value: new Vector3() },
  };

  init() {
    shaderHelper.addChunk("lightFieldSlice", lightFieldSliceChunk);
    this.gridSize = this.VOLUME_SIZE.x / (this.GRID_COUNT.x - 1);
    this.sharedUniforms.u_lightFieldGridSize.value = this.gridSize;
    this.VOLUME_SIZE.y = this.gridSize * (this.GRID_COUNT.y - 1);
    this.VOLUME_SIZE.z = this.gridSize * (this.GRID_COUNT.z - 1);
    this.sharedUniforms.u_lightFieldVolumeSize.value.setScalar(this.gridSize).add(this.VOLUME_SIZE);
    this.sharedUniforms.u_lightFieldMaxLod.value = Math.log2(Math.min(this.GRID_COUNT.x, this.GRID_COUNT.y, this.GRID_COUNT.z));

    const total = this.GRID_COUNT.x * this.GRID_COUNT.y * this.GRID_COUNT.z;
    const cols = Math.ceil(Math.sqrt(total) / this.GRID_COUNT.x);
    const rows = Math.ceil(this.GRID_COUNT.z / cols);
    this.sharedUniforms.u_lightFieldSliceColRowCount.value.set(cols, rows);
    const w = this.GRID_COUNT.x * cols;
    const h = this.GRID_COUNT.y * rows;
    this.sharedUniforms.u_lightFieldSlicedTextureSize.value.set(w, h);

    this.currRT = fboHelper.createRenderTarget(w, h);
    this.currRT.texture.format = RedFormat;
    this.currRT.texture.internalFormat = "R8";
    this.prevRT = this.currRT.clone();
    this.drawnRT = this.currRT.clone();
    fboHelper.clearColor(0, 0, 0, 0, this.currRT);

    this.blendMat = fboHelper.createRawShaderMaterial({
      uniforms: {
        u_lightFieldSlicedTextureSize: this.sharedUniforms.u_lightFieldSlicedTextureSize,
        u_lightFieldSliceColRowCount: this.sharedUniforms.u_lightFieldSliceColRowCount,
        u_lightFieldGridCount: this.sharedUniforms.u_lightFieldGridCount,
        u_lightFieldVolumeOffset: this.sharedUniforms.u_lightFieldVolumeOffset,
        u_lightFieldVolumeSize: this.sharedUniforms.u_lightFieldVolumeSize,
        u_prevSliceTexture: { value: null },
        u_drawnSliceTexture: { value: this.drawnRT.texture },
      },
      fragmentShader: sliceBlendFrag,
    });
    this.isReady = true;
  }

  update() {
    if (!this.isReady || !properties.renderer) return;
    const off = this.VOLUME_SIZE.clone().multiplyScalar(0.5).sub(this.ORIGIN).multiplyScalar(-1);
    this.sharedUniforms.u_lightFieldVolumeOffset.value.setScalar(-this.gridSize / 2).add(off);
    const r = properties.renderer;
    const s = fboHelper.getColorState();
    const t = r.getRenderTarget();
    r.setRenderTarget(this.drawnRT);
    r.setClearColor(0, 0);
    r.clear();
    r.setRenderTarget(t);
    fboHelper.setColorState(s);
  }

  renderMesh(m: Object3D) {
    if (!this.isReady || !properties.renderer) return;
    const r = properties.renderer;
    const s = fboHelper.getColorState();
    const t = r.getRenderTarget();
    r.autoClearColor = false;
    fboHelper.renderMesh(m, this.drawnRT);
    r.setRenderTarget(t);
    fboHelper.setColorState(s);
  }

  postUpdate() {
    if (!this.isReady || !properties.renderer) return;
    const r = properties.renderer;
    const s = fboHelper.getColorState();
    const t = r.getRenderTarget();
    r.autoClear = false;
    const tmp = this.prevRT;
    this.prevRT = this.currRT;
    this.currRT = tmp;
    this.sharedUniforms.u_lightFieldSlicedTexture.value = this.currRT.texture;
    this.blendMat.uniforms.u_prevSliceTexture.value = this.prevRT.texture;
    fboHelper.render(this.blendMat, this.currRT);
    r.setRenderTarget(t);
    fboHelper.setColorState(s);
  }
}

const lightField = new AboutHeroLightField();
const PARTICLE_RADIUS = 0.01;
const CONTACT_SQ = Math.pow(PARTICLE_RADIUS * 1.4, 2);
const _pv0 = new Vector3();
const _pv1 = new Vector3();
const _pPos = new Vector3();
const _pVel = new Vector3();
const _push = new Vector3();
const _pq = new Quaternion();
const _ptq = new Quaternion();
const _prq = new Quaternion();
const _pm = new Matrix4();
const _seg = new Vector3();
const _tan = new Vector3();
const _u = new Vector3();
const _v = new Vector3();
const _up = new Vector3(0, 0, 1);
const _upAlt = new Vector3(0, 1, 0);

class Particles {
  container = new Object3D();
  isActive = false;
  mesh?: Mesh;
  lightFieldMesh?: Points;
  positionTexture!: DataTexture;
  rotationTexture!: DataTexture;
  private texW = 32;
  private count = 1024;
  private pos!: Float32Array;
  private vel!: Float32Array;
  private pathRadius!: Float32Array;
  private pathPhase!: Float32Array;
  private spiralFreq!: Float32Array;
  private rotOffset!: Float32Array;
  private quat!: Float32Array;
  private pathStart = new Vector3(-0.5, 0.25, -0.3);
  private pathEnd = new Vector3(0.5, -0.25, -0.3);
  private pathTime = 0;
  private mouse = new Vector3();
  private mousePrev = new Vector3();
  private lightPosition = new Vector3();
  private beansTex!: Texture;
  private beansGeom?: BufferGeometry;

  private _basis() {
    _seg.subVectors(this.pathEnd, this.pathStart);
    const len = _seg.length() || 1e-6;
    _tan.copy(_seg).divideScalar(len);
    _u.crossVectors(_tan, _up);
    if (_u.lengthSq() < 1e-6) _u.crossVectors(_tan, _upAlt);
    _u.normalize();
    _v.crossVectors(_tan, _u).normalize();
    return len;
  }

  private _evalPath(t: number, len: number, r: number, phase: number, sf: number) {
    const a = 8 * t * len + this.pathTime * 0.25;
    _pv0.copy(this.pathStart)
      .addScaledVector(_seg, t)
      .addScaledVector(_u, 0.05 * Math.sin(a))
      .addScaledVector(_v, 0.05 * Math.cos(a));
    const sa = 8 * sf * t * len + phase;
    _pv0.addScaledVector(_u, r * Math.cos(sa)).addScaledVector(_v, r * Math.sin(sa));
  }

  preInit() {
    this.texW = browser.isMobile ? 24 : 32;
    this.count = this.texW * this.texW;
    this.pos = new Float32Array(this.count * 3);
    this.vel = new Float32Array(this.count * 3);
    this.pathRadius = new Float32Array(this.count);
    this.pathPhase = new Float32Array(this.count);
    this.spiralFreq = new Float32Array(this.count);
    this.rotOffset = new Float32Array(this.count * 4);
    this.quat = new Float32Array(this.count * 4);

    this.beansTex = textureHelper.loadRGBATexture(
      `${settings.TEXTURE_PATH}coffeeBean/DIFF.webp`,
      `${settings.TEXTURE_PATH}coffeeBean/HEIGHT.webp`
    );
    properties.loader.add(`${settings.MODEL_PATH}COFFEE_BEAN.buf`, {
      autoMobile: true,
      onLoad: (g) => {
        this.beansGeom = g as BufferGeometry;
      },
    });
  }

  init() {
    if (!this.beansGeom) return;
    const posBuf = new Float32Array(this.count * 4);
    const rotBuf = new Float32Array(this.count * 4);
    const len = this._basis();

    for (let i = 0; i < this.count; i++) {
      this.pathRadius[i] = 2 * Math.random() * 0.05;
      this.pathPhase[i] = 2 * Math.PI * Math.random();
      this.spiralFreq[i] = 2 * Math.random();
      this._evalPath(Math.random(), len, this.pathRadius[i], this.pathPhase[i], this.spiralFreq[i]);
      this.pos[i * 3] = posBuf[i * 4] = _pv0.x;
      this.pos[i * 3 + 1] = posBuf[i * 4 + 1] = _pv0.y;
      this.pos[i * 3 + 2] = posBuf[i * 4 + 2] = _pv0.z;
      posBuf[i * 4 + 3] = Math.random();
      this.vel[i * 3] = _tan.x * 0.1;
      this.vel[i * 3 + 1] = _tan.y * 0.1;
      this.vel[i * 3 + 2] = _tan.z * 0.1;
      _pq.identity().toArray(this.quat, i * 4);
      _pv0.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
      _pq.setFromAxisAngle(_pv0, (Math.random() - 0.5) * 2 * Math.PI).toArray(this.rotOffset, i * 4);
      rotBuf[i * 4 + 3] = 1;
    }

    this.positionTexture = new DataTexture(posBuf, this.texW, this.texW, RGBAFormat, FloatType);
    this.rotationTexture = new DataTexture(rotBuf, this.texW, this.texW, RGBAFormat, FloatType);

    const uvAttr = new Float32Array(this.count * 2);
    for (let i = 0; i < this.count; i++) {
      uvAttr[i * 2] = ((i % this.texW) + 0.5) / this.texW;
      uvAttr[i * 2 + 1] = (Math.floor(i / this.texW) + 0.5) / this.texW;
    }

    const geom = new InstancedBufferGeometry();
    for (const k in this.beansGeom.attributes) geom.setAttribute(k, this.beansGeom.attributes[k]);
    geom.setIndex(this.beansGeom.getIndex());
    geom.setAttribute("instanceUv", new InstancedBufferAttribute(uvAttr, 2));

    this.mesh = new Mesh(
      geom,
      new ShaderMaterial({
        vertexShader: beanVert,
        fragmentShader: beanFrag,
        uniforms: {
          u_positionTexture: { value: this.positionTexture },
          u_rotationTexture: { value: this.rotationTexture },
          u_lightPosition: { value: this.lightPosition },
          u_coffeeBeansTexture: { value: this.beansTex },
          u_resolution: properties.sharedUniforms.u_resolution,
          u_lightColor: { value: new Color("#700") },
          u_scale: { value: PARTICLE_RADIUS },
          ...lightField.sharedUniforms,
          ...bg.sharedUniforms,
          ...blueNoise.sharedUniforms,
        },
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.container.add(this.mesh);

    const lfPos = new Float32Array(this.count * 3);
    for (let i = 0; i < this.count; i++) {
      lfPos[i * 3] = uvAttr[i * 2];
      lfPos[i * 3 + 1] = uvAttr[i * 2 + 1];
    }
    const lfGeom = new BufferGeometry();
    lfGeom.setAttribute("position", new BufferAttribute(lfPos, 3));
    lfGeom.setAttribute("instanceUv", new BufferAttribute(uvAttr, 2));
    this.lightFieldMesh = new Points(
      lfGeom,
      fboHelper.createRawShaderMaterial({
        uniforms: {
          u_positionTexture: { value: this.positionTexture },
          u_lightPosition: { value: this.lightPosition },
          u_color: { value: new Color("#fff") },
          ...lightField.sharedUniforms,
        },
        vertexShader: lfVert,
        fragmentShader: lfFrag,
        blending: CustomBlending,
        blendEquation: MaxEquation,
        blendSrc: OneFactor,
        blendDst: OneFactor,
        blendEquationAlpha: MaxEquation,
        blendSrcAlpha: OneFactor,
        blendDstAlpha: OneFactor,
      })
    );
    this.lightFieldMesh.frustumCulled = false;
  }

  update(dt: number) {
    if (!this.mesh || !properties.camera) return;
    this.mesh.visible = this.isActive;
    if (!this.isActive) return;

    if (this.lightFieldMesh && lightField.isReady) {
      lightField.renderMesh(this.lightFieldMesh);
    }

    const m = input.easedMouseDynamics.default?.value || new Vector2();
    _pv0.set(m.x, m.y, 0.5).unproject(properties.camera).sub(properties.camera.position).normalize();
    _pv0.multiplyScalar((-0.3 - properties.camera.position.z) / (_pv0.z || -1));
    this.mouse.copy(properties.camera.position).add(_pv0);
    _push.copy(this.mouse).sub(this.mousePrev).multiplyScalar(Math.exp(-dt * 10));
    this.mousePrev.copy(this.mouse);
    this.lightPosition.copy(this.mouse);
    this.lightPosition.z += 0.1;
    this.pathTime += dt;

    const len = this._basis();
    const segSq = _seg.lengthSq() || 1e-12;
    const attract = 1 - Math.exp(-dt * 0.5);
    const driftMix = 1 - Math.exp(-dt * 2);
    const damp = Math.exp(-dt);

    for (let i = 0; i < this.count; i++) {
      const o = i * 3;
      _pPos.fromArray(this.pos, o);
      _pVel.fromArray(this.vel, o);
      const t = _seg.dot(_pv1.copy(_pPos).sub(this.pathStart)) / segSq;
      this._evalPath(t, len, this.pathRadius[i], this.pathPhase[i], this.spiralFreq[i]);
      _pv1.subVectors(_pPos, _pv0);
      _pVel.addScaledVector(_pv1, -attract);
      const axial = _pVel.dot(_tan);
      _pVel.addScaledVector(_tan, (0.1 - axial) * driftMix).multiplyScalar(damp);
      _pPos.addScaledVector(_pVel, dt);
      const nt = _seg.dot(_pv1.copy(_pPos).sub(this.pathStart)) / segSq;
      if (nt > 1) { this._evalPath(0, len, this.pathRadius[i], this.pathPhase[i], this.spiralFreq[i]); _pPos.copy(_pv0); }
      else if (nt < 0) { this._evalPath(1, len, this.pathRadius[i], this.pathPhase[i], this.spiralFreq[i]); _pPos.copy(_pv0); }
      _pv0.subVectors(_pPos, this.mouse);
      const md = _pv0.length();
      if (md < 0.11 && md > 0.001) {
        _pv0.divideScalar(md);
        _pVel.addScaledVector(_pv0, 0.25 * (0.11 - md)).add(_push);
      }
      _pPos.toArray(this.pos, o);
      _pVel.toArray(this.vel, o);
    }

    for (let i = 0; i < this.count; i++) {
      _pPos.fromArray(this.pos, i * 3);
      for (let j = i + 1; j < this.count; j++) {
        _pv1.fromArray(this.pos, j * 3);
        _pv0.subVectors(_pv1, _pPos);
        const sq = _pv0.lengthSq();
        if (sq >= CONTACT_SQ || sq < 1e-12) continue;
        const d = Math.sqrt(sq);
        const pushD = (PARTICLE_RADIUS * 1.4 - d) * 0.5;
        _pv0.divideScalar(d);
        _pPos.addScaledVector(_pv0, -pushD);
        _pv1.addScaledVector(_pv0, pushD);
        _pPos.toArray(this.pos, i * 3);
        _pv1.toArray(this.pos, j * 3);
      }
    }

    const posOut = this.positionTexture.image.data as Float32Array;
    const rotOut = this.rotationTexture.image.data as Float32Array;
    for (let i = 0; i < this.count; i++) {
      const o = i * 3;
      const q = i * 4;
      _pPos.fromArray(this.pos, o);
      _pVel.fromArray(this.vel, o);
      const vl = _pVel.length();
      if (vl > 0.001) {
        _pv0.copy(_pVel).divideScalar(vl);
        _pv1.set(0, 0, 1);
        if (Math.abs(_pv0.z) > 0.99) _pv1.set(1, 0, 0);
        _pv1.crossVectors(_pv0, _pv1).normalize();
        _pm.makeBasis(_pv1, _pv0, _pv1.clone().cross(_pv0).normalize());
        _ptq.setFromRotationMatrix(_pm);
      } else {
        _ptq.fromArray(this.quat, q);
      }
      _pq.fromArray(this.quat, q).slerp(_ptq, 0.8).toArray(this.quat, q);
      _pq.multiply(_prq.fromArray(this.rotOffset, q));
      posOut[q] = _pPos.x; posOut[q + 1] = _pPos.y; posOut[q + 2] = _pPos.z;
      rotOut[q] = _pq.x; rotOut[q + 1] = _pq.y; rotOut[q + 2] = _pq.z; rotOut[q + 3] = _pq.w;
    }

    this.positionTexture.needsUpdate = true;
    this.rotationTexture.needsUpdate = true;
  }
}

export const coffeeParticles = new Particles();
const FOOTER_PROFILE = new PostProfile({
  bloomAmount: 0,
  bokehAmount: 1,
  bokehFocusDistance: 0.75,
  bokehFocalLength: 0.25,
});

class FooterScene {
  container = new Object3D();
  activeRatio = 0;

  preInit() {
    coffeeParticles.preInit();
    this.container.add(coffeeParticles.container);
  }

  init() {
    lightField.init();
    coffeeParticles.init();
  }

  preUpdate() {
    if (this.activeRatio > 0) {
      cameraControls.viewOffsetY = (1 - this.activeRatio) * 0.8;
      cameraControls.position.set(0, 0.4, 0.45);
      coaster.isActive = false;
    }
    postprocessing.blendProfile(FOOTER_PROFILE, math.fit(this.activeRatio, 0, 0.15, 0, 1));
  }

  update(dt: number) {
    this.container.visible = this.activeRatio > 0;
    if (this.activeRatio > 0) {
      coffeeParticles.isActive = true;
      lightField.update();
      coffeeParticles.update(dt);
    }
  }

  postUpdate() {
    if (this.activeRatio > 0) lightField.postUpdate();
  }
}

export const footerScene = new FooterScene();
