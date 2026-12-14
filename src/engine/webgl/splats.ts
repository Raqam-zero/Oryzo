import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DataTexture,
  GLSL3,
  Matrix4,
  Mesh,
  NearestFilter,
  Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Quaternion,
  RedIntegerFormat,
  SrcAlphaFactor,
  UnsignedIntType,
  Vector2,
  Vector3,
  Vector4,
  ZeroFactor,
} from "three";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { fboHelper } from "./fboHelper";
import { SogContent } from "./loaders";

const splatVert = `precision highp float;
vec4 unpack8888(uint v){
  return vec4((uvec4(v)>>uvec4(24u,16u,8u,0u))&0xffu)/255.0;
}
vec3 unpack101010(uint v){
  return vec3((uvec3(v)>>uvec3(20u,10u,0u))&0x3ffu)/1023.0;
}
vec3 unpack111110(uint v){
  return vec3((uvec3(v)>>uvec3(21u,10u,0u))&uvec3(0x7ffu,0x7ffu,0x3ffu))/vec3(2047.0,2047.0,1023.0);
}
uint pack8888(vec4 v){
  uvec4 t=uvec4(v*255.0+.5)<<uvec4(24u,16u,8u,0u);
  return t.x|t.y|t.z|t.w;
}
uniform highp usampler2D splatIndexTexture;
uniform highp usampler2D splatTexture;
uniform ivec2 splatTextureSize;
uniform sampler2D sh0Texture;
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
uniform vec2 cameraParams;
uniform vec2 viewport;
uniform vec2 focal;
uniform vec3 means_mins;
uniform vec3 means_maxs;
uniform float scales_mins;
uniform float scales_maxs;
uniform float sh0_mins;
uniform float sh0_maxs;
uniform float opacity;
uniform float colorMultiplier;
varying vec4 vColor;
varying vec2 vConic;
varying float vConicW;
varying vec2 vCenter;
mat3 quatToMat3(vec4 q){
  float x=q.x,y=q.y,z=q.z,w=q.w;
  float x2=x+x,y2=y+y,z2=z+z;
  float xx=x*x2,xy=x*y2,xz=x*z2;
  float yy=y*y2,yz=y*z2,zz=z*z2;
  float wx=w*x2,wy=w*y2,wz=w*z2;
  return mat3(1.0-(yy+zz),xy+wz,xz-wy,xy-wz,1.0-(xx+zz),yz+wx,xz+wy,yz-wx,1.0-(xx+yy));
}
mediump vec4 discardVec=vec4(0.0,0.0,2.0,1.0);
vec3 unpackCenter(uvec4 packedData){
  vec3 l=unpack8888(packedData.x).xyz;
  vec3 u=unpack8888(packedData.y).xyz;
  vec3 n=(l+u*256.0)/257.0;
  vec3 v=mix(means_mins,means_maxs,n);
  return sign(v)*(exp(abs(v))-1.0);
}
vec4 unpackQuat(uvec4 packedData){
  vec3 qdata=unpack8888(packedData.z).xyz;
  uint qmode=packedData.w&0x3u;
  vec3 abc=(qdata-0.5)*sqrt(2.0);
  float d=sqrt(max(0.0,1.0-dot(abc,abc)));
  return((qmode==0u)?vec4(d,abc):((qmode==1u)?vec4(abc.x,d,abc.yz):((qmode==2u)?vec4(abc.xy,d,abc.z):vec4(abc,d)))).yzwx;
}
vec3 unpackScale(uvec4 packedData){
  vec3 sdata=unpack101010(packedData.w>>2u);
  return exp(mix(vec3(scales_mins),vec3(scales_maxs),sdata));
}
#ifdef SH_COEFFS
uniform sampler2D shNTexture;
uniform float shN_mins;
uniform float shN_maxs;
vec3[SH_COEFFS] unpackShN(uvec4 packedData){
  ivec2 tmp=ivec2(packedData.xy&255u);
  int idx=tmp.x+tmp.y*256;
  int x=(idx % 64)*SH_COEFFS;
  int y=idx/64;
  vec3 sh[SH_COEFFS];
  for(int i=0;i<SH_COEFFS;i++){
    sh[i]=mix(vec3(shN_mins),vec3(shN_maxs),unpack111110(pack8888(texelFetch(shNTexture,ivec2(x+i,y),0))));
  }
  return sh;
}
const float SH_C1=0.4886025119029199f;
#if SH_COEFFS > 3
const float SH_C2_0=1.0925484305920792f;
const float SH_C2_1=-1.0925484305920792f;
const float SH_C2_2=0.31539156525252005f;
const float SH_C2_3=-1.0925484305920792f;
const float SH_C2_4=0.5462742152960396f;
#endif
#if SH_COEFFS > 8
const float SH_C3_0=-0.5900435899266435f;
const float SH_C3_1=2.890611442640554f;
const float SH_C3_2=-0.4570457994644658f;
const float SH_C3_3=0.3731763325901154f;
const float SH_C3_4=-0.4570457994644658f;
const float SH_C3_5=1.445305721320277f;
const float SH_C3_6=-0.5900435899266435f;
#endif
vec3 evalSH(in vec3 sh[SH_COEFFS],in vec3 dir){
  float x=dir.x,y=dir.y,z=dir.z;
  vec3 result=SH_C1*(-sh[0]*y+sh[1]*z-sh[2]*x);
  #if SH_COEFFS > 3
  float xx=x*x,yy=y*y,zz=z*z,xy=x*y,yz=y*z,xz=x*z;
  result+=sh[3]*(SH_C2_0*xy)+sh[4]*(SH_C2_1*yz)+sh[5]*(SH_C2_2*(2.0*zz-xx-yy))+sh[6]*(SH_C2_3*xz)+sh[7]*(SH_C2_4*(xx-yy));
  #endif
  #if SH_COEFFS > 8
  result+=sh[8]*(SH_C3_0*y*(3.0*xx-yy))+sh[9]*(SH_C3_1*xy*z)+sh[10]*(SH_C3_2*y*(4.0*zz-xx-yy))+sh[11]*(SH_C3_3*z*(2.0*zz-3.0*xx-3.0*yy))+sh[12]*(SH_C3_4*x*(4.0*zz-xx-yy))+sh[13]*(SH_C3_5*z*(xx-yy))+sh[14]*(SH_C3_6*x*(xx-3.0*yy));
  #endif
  return result;
}
#endif
const float SH_C0=0.28209479177387814;
void main(){
  int splatID=gl_VertexID/4;
  int splatIndex=int(texelFetch(splatIndexTexture,ivec2(splatID % splatTextureSize.x,splatID/splatTextureSize.x),0).r);
  ivec2 splatXY=ivec2(splatIndex % splatTextureSize.x,splatIndex/splatTextureSize.x);
  int cornerID=gl_VertexID % 4;
  vec2 position=vec2(cornerID % 2,cornerID/2)*2.-1.;
  uvec4 packedData=texelFetch(splatTexture,splatXY,0);
  vec4 sh0Data=texelFetch(sh0Texture,splatXY,0);
  vec3 center=unpackCenter(packedData);
  vec4 quat=unpackQuat(packedData);
  vec3 scale=unpackScale(packedData);
  vec3 sh0=vec3(0.5)+mix(vec3(sh0_mins),vec3(sh0_maxs),unpack111110(pack8888(sh0Data)))*SH_C0;
  float alpha=float(packedData.z&0xffu)/255.0;
  vec4 viewCenter=modelViewMatrix*vec4(center,1.);
  vec4 clipCenter=projectionMatrix*viewCenter;
  if(viewCenter.z>0.){
    gl_Position=discardVec;
    return;
  }
  float s=1.0/(viewCenter.z*viewCenter.z);
  mat3 J=mat3(focal.x/viewCenter.z,0.,-(focal.x*viewCenter.x)*s,0.,focal.y/viewCenter.z,-(focal.y*viewCenter.y)*s,0.0,0.0,0.0);
  mat3 rot=quatToMat3(quat);
  mat3 M=transpose(mat3(scale.x*rot[0],scale.y*rot[1],scale.z*rot[2]));
  vec3 covA=vec3(dot(M[0],M[0]),dot(M[0],M[1]),dot(M[0],M[2]));
  vec3 covB=vec3(dot(M[1],M[1]),dot(M[1],M[2]),dot(M[2],M[2]));
  mat3 Vrk=mat3(covA.x,covA.y,covA.z,covA.y,covB.x,covB.y,covA.z,covB.y,covB.z);
  mat3 W=transpose(mat3(modelViewMatrix));
  mat3 T=W*J;
  mat3 cov=transpose(T)*Vrk*T;
  vec3 cov2D=vec3(cov[0][0],cov[0][1],cov[1][1]);
  cov2D.x+=0.3;
  cov2D.z+=0.3;
  float det=cov2D.x*cov2D.z-cov2D.y*cov2D.y;
  float detInv=1.0/det;
  vec3 conic=vec3(cov2D.z,-cov2D.y,cov2D.x)*detInv;
  float traceOver2=0.5*(cov2D.x+cov2D.z);
  float radius=length(vec2((cov2D.x-cov2D.z)/2.0,cov2D.y));
  float eigenValue1=traceOver2+radius;
  float eigenValue2=max(traceOver2-radius,0.1);
  float vmin=min(1024.0,min(viewport.x,viewport.y));
  vec2 radius_vec=(2.0*min(sqrt(vec2(eigenValue1,eigenValue2)*2.),vmin));
  vec2 c=clipCenter.ww/viewport;
  if(any(greaterThan(abs(clipCenter.xy)-vec2(max(radius_vec.x,radius_vec.y))*c,clipCenter.ww))){
    gl_Position=discardVec;
    return;
  }
  vec2 eigenVector1=normalize(vec2(cov2D.y,eigenValue1-cov2D.x));
  vec2 eigenVector2=vec2(eigenVector1.y,-eigenVector1.x);
  vec2 offsetPixels=position.x*(eigenVector1*radius_vec.x)+position.y*(eigenVector2*radius_vec.y);
  clipCenter.xy+=(offsetPixels/viewport)*clipCenter.w*2.;
  gl_Position=clipCenter;
  vec3 color=sh0;
  #ifdef SH_COEFFS
  vec3 dir=normalize((viewCenter.xyz/viewCenter.w)*mat3(modelViewMatrix));
  vec3 sh[SH_COEFFS]=unpackShN(packedData);
  color+=evalSH(sh,dir);
  #endif
  vColor=vec4(color*colorMultiplier*mix(alpha,1.,.5+colorMultiplier*.5),alpha*opacity);
  vConic=conic.xy;
  vConicW=conic.z;
  vCenter=offsetPixels;
}`;

const splatFrag = `precision highp float;
varying vec4 vColor;
varying vec2 vConic;
varying float vConicW;
varying vec2 vCenter;
#ifndef NO_TAA
#include <taaJitteringFragPars>
#endif
void main(){
  float power=-0.5*(vCenter.x*(vCenter.x*vConic.x+vCenter.y*vConic.y)+vCenter.y*(vCenter.x*vConic.y+vCenter.y*vConicW));
  if(power>0.0)discard;
  float alpha=min(0.99,vColor.a*exp(power));
  if(alpha<1.0/255.0)discard;
  gl_FragColor=vec4(vColor.rgb,alpha);
  #ifndef NO_TAA
  #include <taaJitteringFrag>
  #endif
}`;

const _v0 = new Vector3();

export class Splats extends Object3D {
  mesh: Mesh | null = null;
  focal = new Vector2();
  viewport = new Vector2();
  centers!: Float32Array;
  indexData!: Uint32Array;
  indexTexture!: DataTexture;
  splatTextureSize = new Vector2();
  splatCount = 0;
  prevSortCamLocalZ = 1e4;
  prevSortCamDir = new Vector3(0, 0, 1);
  opacity = 1;
  colorMultiplier = 1;
  isSorting = false;
  isReady = false;
  sortBuffer: Uint32Array | null = null;
  worker: Worker | null = null;

  uniforms = {
    splatIndexTexture: { value: null as DataTexture | null },
    splatTexture: { value: null as unknown },
    splatTextureSize: { value: this.splatTextureSize },
    sh0Texture: { value: null as unknown },
    cameraParams: { value: new Vector2() },
    projectionMatrix: { value: new Matrix4() },
    modelViewMatrix: { value: new Matrix4() },
    focal: { value: this.focal },
    viewport: { value: this.viewport },
    means_mins: { value: new Vector3() },
    means_maxs: { value: new Vector3() },
    scales_mins: { value: 0 },
    scales_maxs: { value: 0 },
    sh0_mins: { value: 0 },
    sh0_maxs: { value: 0 },
    shNTexture: { value: null as unknown },
    shN_mins: { value: 0 },
    shN_maxs: { value: 0 },
    opacity: { value: 1 },
    colorMultiplier: { value: 1 },
  };

  private options: {
    preload?: boolean;
    extraUniforms?: Record<string, { value: unknown }>;
    onLoad?: (s: Splats) => void;
  };

  constructor(url: string, opts: Splats["options"] = {}) {
    super();
    this.options = opts;
    const method = opts.preload === false ? "load" : "add";
    properties.loader[method](url, {
      autoMobile: true,
      onLoad: (content) => this._onModelLoad(content as SogContent),
    });
  }

  private _onWorkerMessage(e: MessageEvent<{ type: string; indices: ArrayBuffer; validCount: number }>) {
    const { type, indices, validCount } = e.data;
    if (type === "SORT_DONE" && this.mesh) {
      const sorted = new Uint32Array(indices);
      this.sortBuffer = sorted;
      (this.indexTexture.image.data as Uint32Array).set(sorted);
      this.indexTexture.needsUpdate = true;
      this.mesh.geometry.setDrawRange(0, validCount * 6);
      this.mesh.visible = validCount > 0;
      this.isSorting = false;
    }
  }

  private _onModelLoad(data: SogContent) {
    if (!data?.meta) return;
    this.centers = data.centers;
    const count = (this.splatCount = data.meta.count || data.meta.vertex_count || 0);
    const w = (data.splatTexture.image as { width: number })?.width || 1;
    const h = (data.splatTexture.image as { height: number })?.height || 1;
    const texPixels = w * h;

    const geom = new BufferGeometry();
    const indices = new Uint32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const v = i * 4;
      const b = i * 6;
      indices[b + 0] = v + 0;
      indices[b + 1] = v + 3;
      indices[b + 2] = v + 1;
      indices[b + 3] = v + 0;
      indices[b + 4] = v + 2;
      indices[b + 5] = v + 3;
    }
    geom.setIndex(new BufferAttribute(indices, 1));

    this.uniforms.splatTexture.value = data.splatTexture;
    this.uniforms.splatTextureSize.value.set(w, h);
    this.uniforms.sh0Texture.value = data.sh0Texture;
    this.uniforms.means_mins.value.fromArray(data.meta.means.mins);
    this.uniforms.means_maxs.value.fromArray(data.meta.means.maxs);
    this.uniforms.scales_mins.value = data.meta.scales.codebook[0];
    this.uniforms.scales_maxs.value = data.meta.scales.codebook[255];
    this.uniforms.sh0_mins.value = data.meta.sh0.codebook[0];
    this.uniforms.sh0_maxs.value = data.meta.sh0.codebook[255];

    this.indexData = new Uint32Array(texPixels);
    for (let i = 0; i < count; i++) this.indexData[i] = i;

    const idxTex = (this.indexTexture = new DataTexture(this.indexData, w, h));
    idxTex.format = RedIntegerFormat;
    idxTex.type = UnsignedIntType;
    idxTex.internalFormat = "R32UI";
    idxTex.minFilter = NearestFilter;
    idxTex.magFilter = NearestFilter;
    idxTex.needsUpdate = true;
    this.uniforms.splatIndexTexture.value = idxTex;

    const mat = fboHelper.createRawShaderMaterial({
      uniforms: { ...this.uniforms, ...(this.options.extraUniforms || {}) },
      vertexShaderPrefix: fboHelper.vertexPrefix,
      fragmentShaderPrefix: fboHelper.fragmentPrefix,
      vertexShader: splatVert,
      fragmentShader: splatFrag,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: SrcAlphaFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendEquationAlpha: AddEquation,
      blendDstAlpha: OneFactor,
      blendSrcAlpha: ZeroFactor,
      depthTest: false,
      depthWrite: false,
      glslVersion: GLSL3,
      defines: {},
    });

    if (data.meta.shN && data.shNTexture) {
      const shNMeta = data.meta.shN as { codebook: number[]; bands: number };
      this.uniforms.shNTexture.value = data.shNTexture;
      this.uniforms.shN_mins.value = shNMeta.codebook[0];
      this.uniforms.shN_maxs.value = shNMeta.codebook[255];
      mat.defines.SH_COEFFS = [3, 8, 15][shNMeta.bands - 1];
    }

    this.mesh = new Mesh(geom, mat);
    this.mesh.frustumCulled = false;
    this.add(this.mesh);
    this.mesh.onBeforeRender = (renderer, _scene, camera) => {
      const dw = renderer.domElement.width;
      const dh = renderer.domElement.height;
      const proj = camera.projectionMatrix.elements;
      this.uniforms.cameraParams.value.set(
        (camera as unknown as { near: number }).near,
        (camera as unknown as { far: number }).far
      );
      this.uniforms.projectionMatrix.value.copy(camera.projectionMatrix);
      this.focal.set((proj[0] * dw) / 2, (proj[5] * dh) / 2);
      this.viewport.set(dw, dh);
    };

    this.sortBuffer = new Uint32Array(count);
    this.options.onLoad?.(this);

    this.worker = new Worker("/workers/splats-worker.js");
    this.worker.onmessage = (e: MessageEvent<{ type: string }>) => {
      if (e.data.type === "READY") {
        this.isSorting = false;
        this.isReady = true;
        this.worker!.onmessage = this._onWorkerMessage.bind(this);
      }
    };
    this.worker.postMessage({
      type: "INIT",
      payload: { splatCount: count, positions: this.centers },
    });
  }

  update() {
    if (!this.mesh) return;
    this.mesh.visible = this.isReady && this.opacity > 0;
    if (this.visible && this.mesh.visible && this.opacity && !this.isSorting && this.sortBuffer && this.isReady && this.worker) {
      this.uniforms.opacity.value = this.opacity;
      this.uniforms.colorMultiplier.value = this.colorMultiplier;
      this.mesh.modelViewMatrix.multiplyMatrices(
        properties.camera!.matrixWorldInverse,
        this.mesh.matrixWorld
      );
      const m = this.mesh.modelViewMatrix.elements;
      const dir = [m[2], m[6], m[10]];
      const z = m[14];
      _v0.fromArray(dir).normalize();
      if (
        _v0.dot(this.prevSortCamDir) < 0.99999 ||
        Math.abs(z - this.prevSortCamLocalZ) > 1e-5
      ) {
        this.prevSortCamDir.copy(_v0);
        this.prevSortCamLocalZ = z;
        this.isSorting = true;
        this.worker.postMessage(
          {
            type: "SORT",
            payload: {
              viewDir: dir,
              translationZ: z,
              nearPlane: properties.camera!.near,
              maxDepth: properties.camera!.far,
              sortBuffer: this.sortBuffer.buffer,
            },
          },
          [this.sortBuffer.buffer]
        );
      }
    }
  }

  dispose() {
    this.worker?.terminate();
  }
}

const _animV = new Vector3();
const _animQ = new Quaternion();

export interface AnimationTarget {
  position: Vector3;
  quaternion: Quaternion;
  scale?: Vector3;
  fov?: number;
}

export class FrameAnimation {
  target: AnimationTarget = new Object3D();
  positions?: Float32Array;
  orients?: Float32Array;
  scales?: Float32Array;
  focals?: Float32Array;
  frameCount = 0;
  isUniformScale = false;
  aperture = 41.4214;
  viewPixelWidth = 2048;
  viewPixelHeight = 1024;

  preInit(target: AnimationTarget | undefined, url: string) {
    this.target = target || new Object3D();
    properties.loader.add(url, {
      onLoad: (geom) => this._onAnimationLoad(geom as BufferGeometry),
    });
  }

  private _onAnimationLoad(geom: BufferGeometry) {
    if (!geom?.attributes) return;
    const { focal, position, orient, scale } = geom.attributes;
    this.positions = position?.array as Float32Array | undefined;
    this.orients = orient?.array as Float32Array | undefined;
    this.scales = scale?.array as Float32Array | undefined;
    this.focals = focal?.array as Float32Array | undefined;
    this.frameCount = position?.count || 0;
    if (scale?.count) this.isUniformScale = scale.itemSize === 1;
  }

  getFovFromFocal(f: number) {
    const h = (this.viewPixelHeight * this.aperture) / this.viewPixelWidth;
    return 2 * Math.atan(h / 2 / f) * (180 / Math.PI);
  }

  applyTransformByRatio(ratio: number) {
    if (!this.frameCount) return;
    this.applyTransform(ratio * (this.frameCount - 1));
  }

  applyTransform(frame: number) {
    if (!this.frameCount) return;
    const maxIdx = this.frameCount - 1;
    const f = math.clamp(frame, 0, maxIdx);
    const i0 = Math.floor(f);
    const i1 = Math.min(i0 + 1, maxIdx);
    const alpha = f - i0;
    const t = this.target;
    if (this.positions) {
      t.position.fromArray(this.positions, i0 * 3).lerp(_animV.fromArray(this.positions, i1 * 3), alpha);
    }
    if (this.orients) {
      t.quaternion.fromArray(this.orients, i0 * 4).slerp(_animQ.fromArray(this.orients, i1 * 4), alpha);
    }
    if (this.scales && t.scale) {
      if (this.isUniformScale) {
        t.scale.setScalar(math.mix(this.scales[i0], this.scales[i1], alpha));
      } else {
        t.scale.fromArray(this.scales, i0 * 3).lerp(_animV.fromArray(this.scales, i1 * 3), alpha);
      }
    }
    if (this.focals) {
      t.fov = this.getFovFromFocal(math.mix(this.focals[i0], this.focals[i1], alpha));
    }
  }
}

export class DomGLRect extends Vector4 {
  override set(x: number, y: number, w: number, h: number) {
    return super.set(x, properties.viewportHeight - (y + h), w, h);
  }

  copyFromDOMRect(rect: { x: number; y: number; width: number; height: number }) {
    this.set(rect.x, rect.y, rect.width, rect.height);
  }
}
