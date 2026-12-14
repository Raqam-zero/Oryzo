import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  Euler,
  GLSL3,
  LinearFilter,
  Matrix4,
  Mesh,
  NearestFilter,
  Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Quaternion,
  RepeatWrapping,
  ShaderMaterial,
  Sphere,
  SrcAlphaFactor,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  ZeroFactor,
} from "three";
import { browser } from "../core/browser";
import { ease } from "../core/ease";
import { input } from "../core/input";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { scrollManager } from "../core/scrollManager";
import { settings } from "../core/settings";
import { bg } from "./bg";
import { blueNoise } from "./blueNoise";
import { cameraControls, ClippingMesh } from "./cameraControls";
import { coaster } from "./coaster";
import { fboHelper } from "./fboHelper";
import { handScene } from "./handScene";
import { postprocessing } from "./postprocessing";
import { screenPaint } from "./screenPaint";
import { DomGLRect, FrameAnimation } from "./splats";
import { PostProfile, TAAMesh } from "./taaCamera";

export const WEARABLE_INNER_ROTATION = (-10 * Math.PI) / 180;
export const WEARABLE_INNER_SCALE = 1.2;

const _pxRangeText = 4;
const _rawSizeText = new Vector2(1500, 205.17);
const _texSizeText = new Vector2(458, 69);
const _containText = Math.min(
  (_texSizeText.x - _pxRangeText) / _rawSizeText.x,
  (_texSizeText.y - _pxRangeText) / _rawSizeText.y
);
const _scaleFixText = new Vector2(
  (_rawSizeText.x * _containText) / _texSizeText.x,
  (_rawSizeText.y * _containText) / _texSizeText.y
);

const wearableTextVert = `
attribute vec3 position;
varying vec2 v_uv;
uniform vec2 u_scaleFix;
uniform float u_shrinkRatio;
uniform vec4 u_rectFrom;
uniform vec4 u_rectTo;
uniform vec2 u_viewportResolution;
varying vec2 v_rectSize;
void main(){
  vec2 pos=position.xy*.5+.5;
  v_uv=(pos-.5)*u_scaleFix+.5;
  vec4 rect=mix(u_rectFrom,u_rectTo,u_shrinkRatio);
  pos=mix(rect.xy,rect.xy+rect.zw,pos)/u_viewportResolution;
  gl_Position=vec4(pos*2.-1.,0.,1.);
  v_rectSize=rect.zw;
}`;

const wearableTextFrag = `
uniform sampler2D u_texture;
uniform vec3 u_color;
uniform vec2 u_textureSize;
uniform vec2 u_scaleFix;
uniform float u_pixelRange;
uniform vec2 u_resolution;
uniform float u_pulseRatio;
uniform float u_glowRatio;
uniform float u_opacity;
varying vec2 v_uv;
varying vec2 v_rectSize;
#include <linearstep>
#include <getBlueNoise>
#include <getBgColor>
float median(float r,float g,float b){return max(min(r,g),min(max(r,g),b));}
void main(){
  vec3 blueNoise=getBlueNoise(gl_FragCoord.xy);
  vec3 msdf=texture2D(u_texture,v_uv).rgb;
  float sd=median(msdf.r,msdf.g,msdf.b);
  float screenPxDistance=(sd-.5)*u_pixelRange/length(vec2(dFdx(v_uv.x),dFdy(v_uv.y))*u_textureSize/u_scaleFix);
  float opacity=clamp(screenPxDistance*2.+.5,0.,1.)*u_opacity;
  vec3 bgColor=pow(getBgColor(blueNoise.z),vec3(1./2.2));
  vec3 color=mix(bgColor,u_color,opacity);
  float d=-length((v_uv-.5)*vec2(1.,v_rectSize.y/v_rectSize.x))+u_pulseRatio*2.;
  gl_FragColor=vec4(color,clamp(d,0.,1.)*opacity*u_glowRatio);
}`;

class WearableText {
  activeRatio = 0;
  shrinkRatio = 0;
  rectFrom = new DomGLRect();
  rectTo = new DomGLRect();
  size = _rawSizeText;
  container = new Object3D();
  mesh!: Mesh;
  pulseRatio = 0;
  glowRatio = 0;
  opacity = 0;

  sharedUniforms = {
    u_activeRatio: { value: 0 },
    u_shrinkRatio: { value: 0 },
    u_rectFrom: { value: this.rectFrom },
    u_rectTo: { value: this.rectTo },
    u_pulseRatio: { value: 0 },
    u_glowRatio: { value: 0 },
    u_opacity: { value: 0 },
  };

  preInit() {
    this.mesh = new Mesh(
      fboHelper.quadGeom,
      fboHelper.createRawShaderMaterial({
        uniforms: {
          u_texture: {
            value: properties.loader.add<Texture>(`${settings.TEXTURE_PATH}wearable/wearable_text.webp`, {
              type: "texture",
              minFilter: LinearFilter,
            }).content,
          },
          u_scaleFix: { value: _scaleFixText },
          u_textureSize: { value: _texSizeText },
          u_color: { value: new Color().setStyle("#ffedd7").convertLinearToSRGB() },
          u_viewportResolution: properties.sharedUniforms.u_viewportResolution,
          u_pixelRange: { value: _pxRangeText },
          u_resolution: properties.sharedUniforms.u_resolution,
          u_time: properties.sharedUniforms.u_time,
          ...this.sharedUniforms,
          ...blueNoise.sharedUniforms,
          ...bg.sharedUniforms,
        },
        vertexShader: wearableTextVert,
        fragmentShader: wearableTextFrag,
        derivatives: true,
        glslVersion: GLSL3,
        depthWrite: false,
        depthTest: false,
      })
    );
    this.mesh.geometry.boundingSphere = new Sphere();
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -2;
    this.container.add(this.mesh);
  }

  update() {
    this.sharedUniforms.u_activeRatio.value = this.activeRatio;
    this.sharedUniforms.u_shrinkRatio.value = this.shrinkRatio;
    this.sharedUniforms.u_pulseRatio.value = this.pulseRatio;
    this.sharedUniforms.u_glowRatio.value = this.glowRatio;
    this.sharedUniforms.u_opacity.value = this.opacity;
  }
}

export const wearableText = new WearableText();

const condomVert = `
attribute float side;
attribute vec4 boneIndices;
attribute vec4 boneWeights;
uniform sampler2D u_animTexture;
uniform vec2 u_animTexelSize;
uniform vec3 u_animBlendParams;
uniform float u_isBack;
uniform float u_offset;
uniform vec3 u_pMin;
uniform vec3 u_pMax;
uniform vec4 u_orientMin;
uniform vec4 u_orientMax;
uniform vec4 u_uvMap;
varying vec3 v_viewPosition;
varying vec3 v_viewNormal;
varying vec3 v_worldPosition;
varying vec2 v_uv;
#include <taaJitteringVert>
vec2 unpackFactors=vec2(1./256.,255./256.);
vec3 qrotate(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void computeSkin(inout vec3 p,inout vec3 n,vec2 xy,float w){
  vec3 p0=texture2D(u_animTexture,xy*u_animTexelSize).xyz;
  vec3 p1=texture2D(u_animTexture,(xy+vec2(1.,0.))*u_animTexelSize).xyz;
  vec4 o0=texture2D(u_animTexture,(xy+vec2(0.,1.))*u_animTexelSize);
  vec4 o1=texture2D(u_animTexture,(xy+1.)*u_animTexelSize);
  vec3 bp=mix(u_pMin,u_pMax,p0*unpackFactors.x+p1*unpackFactors.y);
  vec4 bo=mix(u_orientMin,u_orientMax,o0*unpackFactors.x+o1*unpackFactors.y);
  p+=(qrotate(bo,position)+bp)*w;
  n+=qrotate(bo,normal)*w;
}
void main(){
  vec3 posFrom=vec3(0.),posTo=vec3(0.),norFrom=vec3(0.),norTo=vec3(0.);
  vec2 xyFrom=vec2(.5,u_animBlendParams.x+.5),xyTo=vec2(.5,u_animBlendParams.y+.5);
  computeSkin(posFrom,norFrom,xyFrom+vec2(boneIndices.x*2.,0.),boneWeights.x);
  computeSkin(posFrom,norFrom,xyFrom+vec2(boneIndices.y*2.,0.),boneWeights.y);
  computeSkin(posFrom,norFrom,xyFrom+vec2(boneIndices.z*2.,0.),boneWeights.z);
  computeSkin(posFrom,norFrom,xyFrom+vec2(boneIndices.w*2.,0.),boneWeights.w);
  norFrom=normalize(norFrom);
  computeSkin(posTo,norTo,xyTo+vec2(boneIndices.x*2.,0.),boneWeights.x);
  computeSkin(posTo,norTo,xyTo+vec2(boneIndices.y*2.,0.),boneWeights.y);
  computeSkin(posTo,norTo,xyTo+vec2(boneIndices.z*2.,0.),boneWeights.z);
  computeSkin(posTo,norTo,xyTo+vec2(boneIndices.w*2.,0.),boneWeights.w);
  norTo=normalize(norTo);
  vec3 pos=mix(posFrom,posTo,u_animBlendParams.z);
  pos.x+=side*u_offset*0.5;
  pos.z+=u_offset*2.;
  vec3 nor=normalize(mix(norFrom,norTo,u_animBlendParams.z));
  vec4 viewPosition=modelViewMatrix*vec4(pos,1.0);
  v_viewPosition=-viewPosition.xyz;
  v_viewNormal=normalMatrix*nor;
  getTAAPositions(pos,gl_Position,v_currentFramePosition,v_previousFramePosition);
  gl_Position.z+=(u_isBack-.5)*0.2*gl_Position.w;
  v_uv=(position.xy-u_uvMap.xy)/u_uvMap.zw;
  v_worldPosition=(modelMatrix*vec4(pos,1.0)).xyz;
}`;

const condomFrag = `
uniform float u_opacity;
uniform float u_harmonicsTime;
uniform sampler2D u_baseTexture;
uniform sampler2D u_harmonics0Texture;
uniform sampler2D u_harmonics1Texture;
uniform float u_harmonicsStrength;
uniform float u_harmonicsFreq[5];
uniform sampler2D u_normalTexture;
uniform sampler2D u_envTexture;
uniform sampler2D u_patternTexture;
uniform sampler2D u_specEnvTexture;
uniform vec3 u_color;
#ifndef IS_BACK
uniform sampler2D u_sceneCacheTexture;
uniform vec2 u_resolution;
#endif
varying vec2 v_uv;
varying vec3 v_worldPosition;
varying vec3 v_viewPosition;
varying vec3 v_viewNormal;
#include <hsb2rgb>
#include <sampleHarmonics>
#include <taaJitteringFragPars>
#include <cart2Polar>
#include <perturbNormalArb>
#include <sampleBlur>
#include <getBlueNoise>
mat3 getTangentFrame(vec3 eye_pos,vec3 surf_norm,vec2 uv){
  vec3 q0=dFdx(eye_pos),q1=dFdy(eye_pos);
  vec2 st0=dFdx(uv),st1=dFdy(uv);
  vec3 q1perp=cross(q1,surf_norm),q0perp=cross(surf_norm,q0);
  vec3 T=q1perp*st0.x+q0perp*st1.x,B=q1perp*st0.y+q0perp*st1.y;
  float det=max(dot(T,T),dot(B,B));
  float scale=(det==0.0)?0.0:inversesqrt(det);
  return mat3(T*scale,B*scale,surf_norm);
}
vec3 RRTAndODTFit(vec3 v){
  vec3 a=v*(v+0.0245786)-0.000090537,b=v*(0.983729*v+0.4329510)+0.238081;
  return a/b;
}
#include <aces>
float getAO(vec2 uv){
  return sampleHarmonics(u_baseTexture,u_harmonics0Texture,uv,vec3(u_harmonicsFreq[0],u_harmonicsFreq[1],u_harmonicsFreq[2]),u_harmonicsTime,u_harmonicsStrength)+
         sampleHarmonics(u_harmonics1Texture,uv,vec2(u_harmonicsFreq[3],u_harmonicsFreq[4]),u_harmonicsTime,u_harmonicsStrength);
}
void main(){
  vec3 blueNoise=getBlueNoise(gl_FragCoord.xy);
  float faceDir=gl_FrontFacing?1.0:-1.0;
  float normalMask=max(smoothstep(.792,0.793,2.0*abs(v_uv.x-0.5)),smoothstep(.792,0.793,2.0*abs(v_uv.y-0.5)));
  vec3 viewNormal=normalize(v_viewNormal)*faceDir;
  vec2 normalUv=90.0*v_uv;
  mat3 tbn=getTangentFrame(-v_viewPosition,viewNormal,normalUv);
  vec3 nTex=texture2D(u_normalTexture,normalUv).xyz*2.0-1.0;
  nTex.xy*=-0.25*normalMask;
  vec3 perturbedNormal=normalize(tbn*normalize(nTex));
  float ao=getAO(v_uv);
  vec2 dSTdx=dFdx(v_uv)*2.,dSTdy=dFdy(v_uv)*2.;
  vec2 dHdxy=vec2(getAO(v_uv+dSTdx),getAO(v_uv+dSTdy))-ao;
  perturbedNormal=perturbNormalArb(-v_viewPosition,perturbedNormal,dHdxy,1.0);
  vec3 N=normalize((vec4(perturbedNormal,0.)*viewMatrix).xyz);
  vec3 V=normalize(cameraPosition-v_worldPosition);
  vec3 reflection=normalize(reflect(-V,N));
  #ifdef IS_BACK
  vec3 albedo=u_color;
  float metallic=1.0;
  #else
  vec2 screenUv=gl_FragCoord.xy/u_resolution;
  float reverseAo=pow(1.-ao,3.);
  float blurAmount=1.-abs(perturbedNormal.z);
  vec3 sceneColor=pow(sampleBlur(u_sceneCacheTexture,screenUv,1./u_resolution,blurAmount*u_resolution.y/300.,blueNoise.z).rgb,vec3(2.2));
  vec3 albedo=u_color*sceneColor;
  float metallic=0.0;
  #endif
  vec3 f0=vec3(0.04);
  vec3 diffuseColor=albedo*(vec3(1.0)-f0)*(1.0-metallic);
  vec3 specularColor=mix(f0,albedo,metallic);
  vec3 diffuseLight=texture2D(u_envTexture,cart2Polar(N)).rgb;
  #ifdef IS_BACK
  vec2 patternUv=mat2(1.,-2.,1.,2.)*sqrt(2.)*v_uv*0.86;
  float pattern=texture2D(u_patternTexture,patternUv).r;
  albedo=mix(albedo,vec3(1.),pattern);
  vec3 color=(0.5*albedo+diffuseColor*diffuseLight*(1.+pattern*0.5))*ao;
  float alpha=u_opacity;
  color=aces(color);
  #else
  vec3 specularLight=texture2D(u_specEnvTexture,cart2Polar(reflection)).rgb*20.;
  vec3 indirect=diffuseColor*diffuseLight+specularLight*specularColor;
  float d=clamp(dot(viewNormal,vec3(0.5773)),0.0,1.0);
  vec3 color=mix(sceneColor,(sceneColor+reverseAo*d*(0.1+u_color)+indirect)*mix(1.0,0.6,blurAmount)+0.5*indirect*u_opacity*smoothstep(.75,0.8,d),u_opacity);
  float alpha=specularLight.r;
  #endif
  color=clamp(color,0.,1.);
  gl_FragColor=vec4(pow(color,vec3(1./2.2)),alpha);
  #include <taaJitteringFrag>
}`;

class WearableCondom {
  container = new Object3D();
  readonly boneCount = 1024;
  readonly frameCount = 32;
  tearRatio = 0;
  opacity = 0;
  frontMesh?: TAAMesh;
  backMesh?: TAAMesh;
  private normalTexture!: Texture;
  private patternTexture!: Texture;

  sharedUniforms = {
    u_animTexture: { value: null as Texture | null },
    u_animTexelSize: { value: new Vector2(1 / (1024 * 2), 1 / (32 * 2)) },
    u_animBlendParams: { value: new Vector3(0, 0, 0) },
    u_boneCount: { value: 1024 },
    u_frameCount: { value: 32 },
    u_harmonicsTime: { value: 0 },
    u_opacity: { value: 0 },
    u_offset: { value: 0 },
  };

  preInit() {
    this.sharedUniforms.u_animTexture.value = properties.loader.add<Texture>(
      `${settings.TEXTURE_PATH}wearable/condom/condom_anim.webp`,
      { type: "texture", minFilter: NearestFilter, magFilter: NearestFilter }
    ).content;
    this.normalTexture = properties.loader.add<Texture>(
      `${settings.TEXTURE_PATH}wearable/condom/normal.png`,
      { type: "texture", wrapS: RepeatWrapping, wrapT: RepeatWrapping }
    ).content;
    this.patternTexture = properties.loader.add<Texture>(
      `${settings.TEXTURE_PATH}wearable/condom/pattern.png`,
      { type: "texture", wrapS: RepeatWrapping, wrapT: RepeatWrapping, channel: 1 }
    ).content;
    this._loadSide("front");
    this._loadSide("back");
  }

  private _loadSide(side: "front" | "back") {
    const ext = browser.isMobile || !browser.isSupportAvif ? "png" : "avif";
    const baseTex = properties.loader.add<Texture>(
      `${settings.TEXTURE_PATH}wearable/condom/${side}/base.${ext}`,
      { type: "texture", autoMobile: true }
    ).content;
    const h0 = properties.loader.add<Texture>(
      `${settings.TEXTURE_PATH}wearable/condom/${side}/harmonics_0.${ext}`,
      { type: "texture", minFilter: NearestFilter, magFilter: NearestFilter, autoMobile: true }
    ).content;
    const h1 = properties.loader.add<Texture>(
      `${settings.TEXTURE_PATH}wearable/condom/${side}/harmonics_1.${ext}`,
      { type: "texture", minFilter: NearestFilter, magFilter: NearestFilter, autoMobile: true }
    ).content;
    properties.loader.add(`${settings.MODEL_PATH}wearable/condom_${side}.buf`, {
      onLoad: (g) => this._onGeometryLoad(side, baseTex, h0, h1, g as BufferGeometry),
    });
  }

  private _onGeometryLoad(
    side: "front" | "back",
    baseTex: Texture,
    h0: Texture,
    h1: Texture,
    geom: BufferGeometry
  ) {
    if (!geom?.boundingBox) geom.computeBoundingBox();
    const bb = geom.boundingBox!;
    const u: Record<string, { value: unknown }> = {
      u_baseTexture: { value: baseTex },
      u_harmonics0Texture: { value: h0 },
      u_harmonics1Texture: { value: h1 },
      u_harmonicsStrength: { value: 0 },
      u_harmonicsFreq: { value: [1, 2, 3, 4, 5] },
      u_uvMap: {
        value: new Vector4(bb.min.x, bb.min.y, bb.max.x - bb.min.x, bb.max.y - bb.min.y),
      },
      u_pMin: { value: new Vector3(-0.3394055962562561, -0.14426785707473755, -0.11583681404590607) },
      u_pMax: { value: new Vector3(0.24513307213783264, 0.13702133297920227, 0.13621310889720917) },
      u_orientMin: { value: new Vector4(-0.9976852536201477, -0.9990588426589966, -0.9972358345985413, -0.7041476368904114) },
      u_orientMax: { value: new Vector4(0.7065264582633972, 0.7041239738464355, 0.7047980427742004, 1) },
      u_isBack: { value: side === "back" ? 1 : 0 },
      u_envTexture: coaster.sharedUniforms.u_envTexture,
      u_specEnvTexture:
        side === "back"
          ? coaster.sharedUniforms.u_envTexture
          : handScene.sharedUniforms.u_specEnvTexture,
      u_lightPosition: { value: coaster.lightPosition },
      u_color: { value: new Color("#e7691d") },
      u_normalTexture: { value: this.normalTexture },
      u_patternTexture: { value: this.patternTexture },
      ...this.sharedUniforms,
      ...blueNoise.sharedUniforms,
    };

    const mat = new ShaderMaterial({
      uniforms: u,
      vertexShader: condomVert,
      fragmentShader: condomFrag,
      side: DoubleSide,
      defines: { BLUR_SAMPLE: 8 },
    });
    const mesh = new TAAMesh(geom, mat);
    this.container.add(mesh);

    if (side === "front") {
      this.frontMesh = mesh;
      mesh.renderOrder = 1;
      u.u_sceneCacheTexture = postprocessing.sharedUniforms.u_sceneCacheTexture;
      u.u_resolution = postprocessing.sharedUniforms.u_resolution;
      u.u_harmonicsStrength.value = 0.567662;
      mesh.onBeforeRenderCustom = () => postprocessing.cacheScene(true, 0);
    } else {
      this.backMesh = mesh;
      u.u_harmonicsStrength.value = 0.561381;
      mat.blending = CustomBlending;
      mat.blendEquation = AddEquation;
      mat.blendSrc = SrcAlphaFactor;
      mat.blendDst = OneMinusSrcAlphaFactor;
      mat.blendEquationAlpha = AddEquation;
      mat.blendDstAlpha = OneFactor;
      mat.blendSrcAlpha = ZeroFactor;
      mat.defines.IS_BACK = 1;
      mesh.renderOrder = -1;
    }
  }

  update() {
    if (!properties.hasInitialized) return;
    this.container.visible = this.opacity > 0;
    const f = this.tearRatio * (this.frameCount - 1);
    const f0 = Math.floor(f);
    const f1 = Math.ceil(f);
    this.sharedUniforms.u_animBlendParams.value.set(f0 * 2, f1 * 2, f - f0);
    this.sharedUniforms.u_harmonicsTime.value = math.fit(f, 0, 31, 0, Math.PI);
    this.container.position.y = math.fit(f, 18, 32, 0, 1, ease.quadIn) * -0.1;
    this.sharedUniforms.u_offset.value = math.fit(f, 18, 32, 0, 1) * 0.3;
    this.sharedUniforms.u_opacity.value = this.opacity;
  }
}

export const wearableCondom = new WearableCondom();

const frameVert = `
attribute vec3 position;
uniform vec4 u_rect;
uniform vec2 u_viewportResolution;
uniform float u_zoom;
uniform vec2 u_zoomCenter;
uniform float u_rotation;
uniform float u_scale;
varying vec2 v_uv;
varying vec2 v_toZoomCenter;
void main(){
  vec2 pos=position.xy*.5+.5;
  v_uv=(pos-.5)*u_rect.zw;
  float c=cos(u_rotation),s=sin(u_rotation);
  v_uv=(v_uv*mat2(c,-s,s,c))/u_scale/u_rect.zw+.5;
  pos=mix(u_rect.xy,u_rect.xy+u_rect.zw,pos)/u_viewportResolution*2.-1.-u_zoomCenter;
  v_toZoomCenter=pos*u_viewportResolution;
  gl_Position=vec4(pos*u_zoom+u_zoomCenter*u_zoom,0.,1.0);
}`;

const frameFrag = `
uniform sampler2D u_texture;
uniform sampler2D u_clipTexture;
uniform sampler2D u_sceneCacheTexture;
uniform vec2 u_resolution;
uniform vec2 u_textureSize;
uniform float u_showRatio;
uniform float u_opacity;
uniform vec2 u_viewportResolution;
uniform sampler2D u_pinTexture;
uniform vec2 u_pinTextureSize;
uniform vec2 u_pinScaleFix;
uniform float u_pinPixelRange;
uniform vec3 u_pinColor;
uniform float u_pinShowRatio;
uniform float u_time;
uniform vec2 u_easedMouse;
varying vec2 v_uv;
varying vec2 v_toZoomCenter;
#include <getBlueNoise>
#include <sampleBlur>
#include <sampleBlurSRGB>
#include <linearstep>
float median(float r,float g,float b){return max(min(r,g),min(max(r,g),b));}
void main(){
  vec3 blueNoise=getBlueNoise(gl_FragCoord.xy);
  vec2 screenUv=gl_FragCoord.xy/u_resolution;
  vec2 texelSize=1.0/u_textureSize;
  float blurRatio=linearstep(0.15,0.2+u_showRatio*0.6,length(v_toZoomCenter)/u_viewportResolution.y);
  blurRatio=blurRatio*blurRatio*(1.-u_showRatio);
  vec4 color=sampleBlur(u_texture,v_uv,texelSize,blurRatio*200.*256./u_viewportResolution.y,blueNoise.z);
  vec2 clipUv=(v_uv*vec2(850.,1100.)-vec2(282.,612.))/vec2(256.,256.);
  vec4 clipColor=sampleBlur(u_clipTexture,clipUv,vec2(1./256.),blurRatio*200.,blueNoise.z);
  clipColor.rgb*=mix(1.,smoothstep(0.2,0.325,length(clipUv-vec2(.45,.45))),linearstep(.2,.5,u_showRatio));
  color=mix(color,clipColor,linearstep(0.5,0.4,length(clipUv-.5))*(1.-linearstep(.5,.7,u_showRatio)));
  vec4 sceneColor=sampleBlurSRGB(u_sceneCacheTexture,screenUv,1./u_resolution,blurRatio*200.*256./u_viewportResolution.y*u_opacity,blueNoise.z);
  float blendRatio=smoothstep(blurRatio*0.25,1.+blurRatio*0.25,u_opacity*1.25);
  gl_FragColor=mix(sceneColor,color,blendRatio);
  vec2 pinUv=(v_uv-.5)*mix(1.8,1.5,u_pinShowRatio)+.5;
  pinUv=(pinUv*u_textureSize-vec2(240.,330.+(1.-u_pinShowRatio)*40.)+gl_FragColor.rg*20.)/u_pinTextureSize;
  pinUv+=(1.+pow(1.-pinUv.y,2.))*u_easedMouse*-0.025;
  vec3 pinMsdf=texture2D(u_pinTexture,pinUv).rgb;
  float pinSd=(median(pinMsdf.r,pinMsdf.g,pinMsdf.b)-.5)*u_pinPixelRange/length(vec2(dFdx(pinUv.x),dFdy(pinUv.y))*u_pinTextureSize/u_pinScaleFix);
  float pinOpacity=clamp(pinSd*2.+.5,0.,1.)*smoothstep(-0.05,0.05,gl_FragColor.r)*smoothstep(0.95,0.8,pinUv.y)*smoothstep(0.4,1.,pinUv.y+u_pinShowRatio)*u_pinShowRatio;
  float d=length(pinUv-vec2(0.68,0.08));
  pinOpacity*=pinOpacity*max(linearstep(0.25,0.125,d)*1.5,0.5+(sin(u_time*-6.+d*8.)*.5+.5));
  gl_FragColor.rgb=pow(min(gl_FragColor.rgb+u_pinColor*pinOpacity,vec3(1.)),vec3(1./2.2));
  gl_FragColor.a=max(sceneColor.g*(1.-blendRatio),pinOpacity);
}`;

const _pinTexSize = new Vector2(384, 384);
const _pinContain = Math.min((384 - 4) / 214, (384 - 4) / 220);
const _pinScaleFix = new Vector2((214 * _pinContain) / 384, (220 * _pinContain) / 384);

class WearableFrame {
  isActive = false;
  container = new Object3D();
  rect = new DomGLRect();
  showRatio = 0;
  hideRatio = 1;
  pinShowRatio = 0;
  private mesh!: Mesh & ClippingMesh;

  preInit() {
    this.mesh = new Mesh(
      fboHelper.quadGeom,
      fboHelper.createRawShaderMaterial({
        uniforms: {
          u_texture: {
            value: properties.loader.add<Texture>(`${settings.TEXTURE_PATH}wearable/1.webp`, {
              type: "texture",
              colorSpace: SRGBColorSpace,
              autoMobile: true,
            }).content,
          },
          u_clipTexture: {
            value: properties.loader.add<Texture>(`${settings.TEXTURE_PATH}wearable/1_clip.webp`, {
              type: "texture",
              colorSpace: SRGBColorSpace,
              autoMobile: true,
            }).content,
          },
          u_sceneCacheTexture: postprocessing.sharedUniforms.u_sceneCacheTexture,
          u_rect: { value: this.rect },
          u_textureSize: { value: new Vector2(850, 1100) },
          u_pinTexture: {
            value: properties.loader.add<Texture>(`${settings.TEXTURE_PATH}wearable/pin.webp`, {
              type: "texture",
              minFilter: LinearFilter,
            }).content,
          },
          u_pinTextureSize: { value: _pinTexSize },
          u_pinScaleFix: { value: _pinScaleFix },
          u_pinColor: { value: new Color(7730926).convertSRGBToLinear() },
          u_pinPixelRange: { value: 4 },
          u_viewportResolution: properties.sharedUniforms.u_viewportResolution,
          u_resolution: properties.sharedUniforms.u_resolution,
          u_showRatio: { value: 0 },
          u_pinShowRatio: { value: 0 },
          u_opacity: { value: 0 },
          u_zoom: coaster.sharedUniforms.u_zoom,
          u_zoomCenter: { value: new Vector2(-0.075596, 0.286256857) },
          u_time: properties.sharedUniforms.u_time,
          u_easedMouse: { value: input.easedMouseDynamics.default?.value },
          u_rotation: { value: 0 },
          u_scale: { value: 1 },
          ...blueNoise.sharedUniforms,
        },
        defines: { BLUR_SAMPLE: 6 },
        depthTest: false,
        depthWrite: false,
        vertexShader: frameVert,
        fragmentShader: frameFrag,
        derivatives: true,
        glslVersion: GLSL3,
      })
    ) as unknown as Mesh & ClippingMesh;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1.5;
    this.container.add(this.mesh);
    this.mesh.onBeforeRender = () => postprocessing.cacheScene(true, 0);
    cameraControls.initClippingMesh(this.mesh);
  }

  update(dt: number) {
    this.container.visible = this.isActive;
    if (!this.mesh) return;
    const u = (this.mesh.material as ShaderMaterial).uniforms;
    u.u_showRatio.value = this.showRatio;
    u.u_opacity.value = math.fit(this.showRatio, 0, 0.3, 0, 1);
    this.mesh.needsClipping = true;
    this.pinShowRatio = math.saturate(this.pinShowRatio + (this.showRatio > 0.95 ? dt * 2 : -dt * 4));
    u.u_pinShowRatio.value = this.pinShowRatio;
    u.u_rotation.value = math.fit(this.hideRatio, 0, 1, 0, WEARABLE_INNER_ROTATION);
    u.u_scale.value = math.fit(this.hideRatio, 0, 1, 1, WEARABLE_INNER_SCALE);
  }
}

export const wearableFrame = new WearableFrame();

const riseVert = `
attribute vec3 position;
attribute float id;
uniform vec4 u_rect;
uniform vec2 u_viewportResolution;
uniform vec2 u_scaleFix;
uniform float u_rotation;
uniform float u_scale;
uniform float u_depth;
uniform float u_hideRatio;
varying vec2 v_uv;
varying float v_idRatio;
void main(){
  vec2 pos=position.xy*.5+.5;
  v_uv=(pos-.5)*u_scaleFix+.5;
  pos=mix(u_rect.xy,u_rect.xy+u_rect.zw,pos);
  v_idRatio=id/3.;
  float hr=smoothstep(v_idRatio*0.2,v_idRatio*0.2+0.8,u_hideRatio);
  pos.y+=hr*hr*hr*u_rect.w*1.3;
  pos-=vec2(u_rect.x+u_rect.z*.5,u_viewportResolution.y*.5);
  pos=mat2(cos(u_rotation),-sin(u_rotation),sin(u_rotation),cos(u_rotation))*pos*u_scale;
  pos+=vec2(u_rect.x+u_rect.z*.5,u_viewportResolution.y*.5);
  gl_Position=vec4(pos/u_viewportResolution*2.-1.,u_depth,1.);
}`;

const riseFrag = `
uniform sampler2D u_texture;
uniform vec3 u_color;
uniform vec2 u_textureSize;
uniform vec2 u_scaleFix;
uniform float u_pixelRange;
uniform vec2 u_resolution;
uniform float u_pulseRatio;
uniform sampler2D u_cupCoverTexture;
uniform sampler2D u_baseTexture;
uniform sampler2D u_screenPaintTexture;
varying vec2 v_uv;
float median(float r,float g,float b){return max(min(r,g),min(max(r,g),b));}
void main(){
  vec2 screenUv=gl_FragCoord.xy/u_resolution;
  vec4 sp=texture2D(u_screenPaintTexture,screenUv);
  vec3 msdf=texture2D(u_texture,v_uv).rgb;
  float sd=median(msdf.r,msdf.g,msdf.b);
  float opacity=clamp((sd-.4)*u_pixelRange/length(vec2(dFdx(v_uv.x),dFdy(v_uv.y))*u_textureSize/u_scaleFix)*2.,0.,1.)*(1.-texture2D(u_cupCoverTexture,screenUv).r);
  vec4 baseColor=texture2D(u_baseTexture,screenUv);
  float l=0.5+u_pulseRatio*2.;
  float d=(1.-u_pulseRatio)*(1.+l)-(1.-v_uv.y*0.8+v_uv.x*0.2)-l;
  float pulseAlpha=smoothstep(-l,-0.0001,d)*smoothstep(0.,-0.0001,d)*smoothstep(0.,0.2,u_pulseRatio);
  gl_FragColor=mix(baseColor,vec4(u_color,baseColor.a+opacity*max(pulseAlpha,0.2+0.8*sp.z)),opacity);
}`;

const colorPassVert = `
attribute vec3 position;
uniform vec4 u_rect;
uniform vec2 u_viewportResolution;
varying vec2 v_uv;
void main(){
  vec2 pos=position.xy*.5+.5;
  v_uv=pos;
  gl_Position=vec4(mix(u_rect.xy,u_rect.xy+u_rect.zw,pos)/u_viewportResolution*2.-1.,0.,1.);
}`;

const colorPassFrag = `
uniform sampler2D u_texture;
uniform vec4 u_rect;
uniform vec2 u_resolution;
uniform vec2 u_viewportResolution;
uniform float u_activeRatio;
varying vec2 v_uv;
#include <getBlueNoise>
vec4 sampleClampBlur(sampler2D tex,vec2 uv,vec2 texelSize,float blurAmount,float n,vec4 clampRect){
  const float G=2.39996323;
  mat2 rot=mat2(cos(G),sin(G),-sin(G),cos(G));
  float a=n*6.28318530718;
  vec2 d=vec2(cos(a),sin(a)),s=texelSize*blurAmount/sqrt(float(BLUR_SAMPLE));
  vec4 c=vec4(0.);
  for(int i=0;i<BLUR_SAMPLE;i++){
    vec4 tex=texture2D(tex,clamp(uv+d*sqrt(float(i+1))*s,clampRect.xy,clampRect.zw));
    c+=vec4(pow(tex.rgb,vec3(2.2)),tex.a);
    d=rot*d;
  }
  return c/float(BLUR_SAMPLE);
}
void main(){
  vec3 blueNoise=getBlueNoise(gl_FragCoord.xy);
  vec2 screenUv=gl_FragCoord.xy/u_resolution;
  vec2 uv=(v_uv*2.-1.)*vec2(u_rect.z/u_rect.w,1.);
  float vig=smoothstep(0.6,1.,length(uv));
  vec4 clampRect=vec4(u_rect.xy+1.,u_rect.xy+u_rect.zw-1.)/u_viewportResolution.xyxy;
  vec4 map=sampleClampBlur(u_texture,screenUv,1./u_resolution,vig*u_rect.w*0.005*u_activeRatio,blueNoise.z,clampRect);
  vec3 color=map.rgb*mix(vec3(1.),mix(vec3(0.85,0.78,0.7),vec3(0.45,0.4,0.35),length(uv)),u_activeRatio);
  gl_FragColor=vec4(pow(color,vec3(1./2.2)),map.a);
}`;

const _riseTexSize = new Vector2(256, 92);
const _riseContain = Math.min((256 - 4) / 755, (92 - 4) / 269);
const _riseScaleFix = new Vector2((755 * _riseContain) / 256, (269 * _riseContain) / 92);
const _riseV = new Vector3();
const _riseV4 = new Vector4();

class WearablesRise {
  container = new Object3D();
  rect = new DomGLRect();
  colorPassRect = new DomGLRect();
  showRatio = 0;
  hideRatio = 0;
  pulseRatio = 0;
  isActive = false;

  private cupCoverRT!: WebGLRenderTarget;
  private mesh!: Mesh & ClippingMesh;
  private colorPassMesh!: Mesh & ClippingMesh;
  private dummyProvider?: () => { mesh?: Mesh & ClippingMesh; smokePos: Vector3; matrixWorld: Matrix4 };

  bindDummy(fn: WearablesRise["dummyProvider"]) {
    this.dummyProvider = fn;
  }

  preInit() {
    this.cupCoverRT = fboHelper.createRenderTarget(1, 1);
    const stops = [0, 0.305, 0.468, 0.74, 1];
    const geom = new BufferGeometry();
    const pos = new Float32Array((stops.length - 1) * 12);
    const ids = new Uint8Array((stops.length - 1) * 4);
    const idx = new Uint8Array((stops.length - 1) * 6);
    for (let s = 0, c = 0, _ = 0, x = 0; s < stops.length - 1; s++, c += 4, _ += 6, x += 12) {
      const a = stops[s] * 2 - 1;
      const b = stops[s + 1] * 2 - 1;
      pos[x] = a; pos[x + 1] = -1; pos[x + 3] = a; pos[x + 4] = 1;
      pos[x + 6] = b; pos[x + 7] = -1; pos[x + 9] = b; pos[x + 10] = 1;
      ids[c] = ids[c + 1] = ids[c + 2] = ids[c + 3] = s;
      idx[_] = c; idx[_ + 1] = c + 3; idx[_ + 2] = c + 1;
      idx[_ + 3] = c; idx[_ + 4] = c + 2; idx[_ + 5] = c + 3;
    }
    geom.setAttribute("position", new BufferAttribute(pos, 3));
    geom.setAttribute("id", new BufferAttribute(ids, 1));
    geom.setIndex(new BufferAttribute(idx, 1));

    this.mesh = new Mesh(
      geom,
      fboHelper.createRawShaderMaterial({
        uniforms: {
          u_texture: {
            value: properties.loader.add<Texture>(`${settings.TEXTURE_PATH}wearable/rise.webp`, {
              type: "texture",
              minFilter: LinearFilter,
            }).content,
          },
          u_rect: { value: this.rect },
          u_scaleFix: { value: _riseScaleFix },
          u_textureSize: { value: _riseTexSize },
          u_color: { value: new Color("#ffedd7").convertLinearToSRGB() },
          u_viewportResolution: properties.sharedUniforms.u_viewportResolution,
          u_resolution: properties.sharedUniforms.u_resolution,
          u_pixelRange: { value: 4 },
          u_rotation: { value: 0 },
          u_scale: { value: 1 },
          u_depth: { value: 0 },
          u_cupCoverTexture: { value: this.cupCoverRT.texture },
          u_baseTexture: postprocessing.sharedUniforms.u_toTexture,
          u_hideRatio: { value: 0 },
          u_pulseRatio: { value: 0 },
          u_screenPaintTexture: screenPaint.sharedUniforms.u_currPaintTexture,
        },
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: OneFactor,
        blendDst: ZeroFactor,
        blendEquationAlpha: AddEquation,
        blendSrcAlpha: OneFactor,
        blendDstAlpha: ZeroFactor,
        derivatives: true,
        vertexShader: riseVert,
        fragmentShader: riseFrag,
        glslVersion: GLSL3,
        depthTest: true,
        depthWrite: true,
      })
    ) as unknown as Mesh & ClippingMesh;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    cameraControls.initClippingMesh(this.mesh);

    this.colorPassMesh = new Mesh(
      fboHelper.quadGeom,
      fboHelper.createRawShaderMaterial({
        uniforms: {
          u_texture: postprocessing.sharedUniforms.u_fromTexture,
          u_rect: { value: this.colorPassRect },
          u_resolution: properties.sharedUniforms.u_resolution,
          u_viewportResolution: properties.sharedUniforms.u_viewportResolution,
          u_activeRatio: { value: 1 },
          ...blueNoise.sharedUniforms,
        },
        vertexShader: colorPassVert,
        fragmentShader: colorPassFrag,
        defines: { BLUR_SAMPLE: 6 },
      })
    ) as unknown as Mesh & ClippingMesh;
    this.colorPassMesh.frustumCulled = false;
    cameraControls.initClippingMesh(this.colorPassMesh);

    const fxaaMesh = new Mesh(fboHelper.quadGeom, postprocessing.fxaa?.material || undefined) as unknown as Mesh & ClippingMesh;
    cameraControls.initClippingMesh(fxaaMesh);
    fxaaMesh.frustumCulled = false;

    const origBefore = this.mesh.onBeforeRender;
    this.mesh.onBeforeRender = (r, s, c, g, m, grp) => {
      let dirty = scrollManager.isScrolling;
      if (properties.width !== this.cupCoverRT.width || properties.height !== this.cupCoverRT.height) {
        this.cupCoverRT.setSize(properties.width, properties.height);
        dirty = true;
      }
      const state = fboHelper.getColorState();
      const prevTarget = r.getRenderTarget();
      r.autoClear = true;
      r.setClearColor(0, 1);
      const dummyInfo = this.dummyProvider?.();
      if (dummyInfo?.mesh && dirty && postprocessing.fxaa) {
        dummyInfo.mesh.needsClipping = true;
        fxaaMesh.needsClipping = true;
        fboHelper.renderMesh(dummyInfo.mesh, postprocessing.toRenderTarget, properties.camera!);
        postprocessing.fxaa.material!.uniforms.u_texture.value = postprocessing.toTexture;
        fboHelper.renderMesh(fxaaMesh, this.cupCoverRT, properties.camera!);
      }
      r.autoClear = true;
      fboHelper.copy(postprocessing.fromTexture, postprocessing.toRenderTarget);
      r.autoClear = false;
      this.colorPassMesh.needsClipping = true;
      fboHelper.renderMesh(this.colorPassMesh, postprocessing.toRenderTarget, properties.camera!);
      fboHelper.copy(postprocessing.toTexture, postprocessing.fromRenderTarget);
      r.setRenderTarget(prevTarget);
      fboHelper.setColorState(state);
      origBefore.call(this.mesh, r, s, c, g, m, grp);
    };

    this.container.add(this.mesh);
  }

  preUpdate() {
    this.container.visible = this.isActive;
    this.mesh.needsClipping = true;
  }

  update() {
    if (!this.isActive) return;
    const u = (this.mesh.material as ShaderMaterial).uniforms;
    u.u_rotation.value = -math.fit(this.showRatio, 0, 1, WEARABLE_INNER_ROTATION, 0);
    u.u_scale.value = math.fit(this.showRatio, 0, 1, WEARABLE_INNER_SCALE, 1);
    u.u_hideRatio.value = math.fit(this.hideRatio, 0.25, 1, 0, 1);
    u.u_pulseRatio.value = this.pulseRatio;

    const dummyInfo = this.dummyProvider?.();
    if (dummyInfo && properties.camera) {
      _riseV.copy(dummyInfo.smokePos).applyMatrix4(dummyInfo.matrixWorld);
      _riseV4.set(_riseV.x, _riseV.y, _riseV.z, 1)
        .applyMatrix4(properties.camera.matrixWorldInverse)
        .applyMatrix4(properties.camera.projectionMatrix);
      u.u_depth.value = _riseV4.z / _riseV4.w;
    }
    (this.colorPassMesh.material as ShaderMaterial).uniforms.u_activeRatio.value = math.fit(
      this.hideRatio,
      0.5,
      1,
      1,
      0
    );
  }
}

export const wearableRise = new WearablesRise();

const _e = new Euler();
const _q = new Quaternion();
const _rotX = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2).normalize();
const _rotZ = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI).normalize();
const _m = new Matrix4();
const _v0 = new Vector3();
const _v1 = new Vector3();
const coasterFirstAnim = new FrameAnimation();
const coasterDummy = new Object3D();
const WEARABLE_PROFILE = new PostProfile({
  bloomSelectiveStrength: 1,
  bloomSaturation: 1.5,
  haloMaskInner: 0.1,
  haloMaskOuter: 0.2,
});

class WearableScene {
  container = new Object3D();
  container3d = new Object3D();
  clipScissor = new Vector4();
  animation = 0;
  hasMoved = false;
  frameZoom = 1;
  coasterLightPosition = new Vector3(0.0237565, 0.77265, 0.435661);
  wearableLightPosition = new Vector3(-10, -2, 6);
  private _forceHasMoved = false;

  preInit() {
    this.container.add(this.container3d);
    wearableText.preInit();
    this.container.add(wearableText.container);
    wearableCondom.preInit();
    this.container3d.add(wearableCondom.container);
    coasterFirstAnim.preInit(coasterDummy, `${settings.MODEL_PATH}wearable/coaster_first.buf`);
    wearableFrame.preInit();
    this.container3d.add(wearableFrame.container);
    wearableRise.preInit();
    postprocessing.magazineLayer.scene.add(wearableRise.container);
  }

  init() {}

  resize() {
    this._forceHasMoved = true;
  }

  preUpdate() {
    const t = this.animation;
    const active = t > 0 && t < 6;
    coaster.isActive = t <= 3;
    this.hasMoved = this._forceHasMoved || scrollManager.isScrolling;
    this._forceHasMoved = false;

    WEARABLE_PROFILE.bloomAmount = math.mix(
      1,
      2,
      math.fit(t, 1.5, 1.7, 0, 1) * math.fit(t, 1.8, 2.5, 1, 0)
    );
    WEARABLE_PROFILE.haloStrength = math.mix(0.05, 0, math.fit(t, 1.8, 2.5, 0, 1));
    postprocessing.blendProfile(WEARABLE_PROFILE, math.fit(t, 0, 1, 0, 1));

    const r = math.fit(t, 0, 1, 0, 1);
    const tear = math.fit(t, 1, 2, 0, 1);
    const c3d = this.container3d;
    c3d.position.copy(coaster.container.position);
    c3d.quaternion.copy(coaster.container.quaternion);
    c3d.scale.copy(coaster.container.scale);
    c3d.quaternion.premultiply(_rotZ);
    c3d.quaternion.premultiply(_rotX);

    const look = math.fit(t, 0, 0.5, properties.cameraLookStrength, 0.2);
    properties.cameraLookStrength = math.fit(t, 1.4, 1.75, look, 0);

    let zoom = 1;
    if (active) {
      _q.setFromEuler(_e.set(0, Math.PI * 2 * r, 0));
      c3d.quaternion.multiply(_q);
      _q.setFromEuler(_e.set(0, 0, Math.PI * 2 * r));
      coaster.container.quaternion.multiply(_q);
      coaster.innerContainer.position.y -= math.fit(r, 0, 0.15, 0, 0.0086);

      wearableCondom.opacity = math.fit(r, 0.75, 0.85, 0, tear < 1 ? 1 : 0);
      wearableCondom.tearRatio = tear;

      if (t >= 1.55) {
        coasterFirstAnim.applyTransformByRatio(math.fit(t, 1.55, 2.6, 0, 1));
        coasterDummy.updateMatrix();
        _m.compose(_v0.set(0, 0, 0), cameraControls.quaternion, _v1.set(1, 1, 1));
        coasterDummy.matrix.premultiply(_m);
        _m.invert();
        coasterDummy.matrix.multiply(_m);
        coasterDummy.matrix.decompose(
          coaster.innerContainer.position,
          coaster.innerContainer.quaternion,
          coaster.innerContainer.scale
        );
      }

      wearableFrame.isActive = t > 2 && t < 4;
      wearableFrame.showRatio = math.fit(t, 2, 2.8, 0, 1);
      wearableFrame.hideRatio = math.fit(t, 3, 4, 0, 1);
      wearableText.pulseRatio = math.fit(t, 1.55, 2, 0, 1);
      wearableText.glowRatio = math.fit(t, 3, 4, 1, 0);
      zoom = math.fit(t, 1.55, 2, 1, 1.5);
      zoom = math.fit(t, 2, 2.8, zoom, 1, ease.cubicOut);

      if (wearableFrame.isActive) {
        cameraControls.needsClipping = true;
        cameraControls.clipScissor
          .copy(this.clipScissor)
          .multiplyScalar(properties.width / Math.max(1, properties.viewportWidth));
      }
      wearableRise.preUpdate();
    }
    coaster.sharedUniforms.u_zoom.value = zoom;

    const condomMix = math.fit(t, 0.3, 1, 0, 1) * math.fit(t, 1, 2, 1, 0);
    coaster.lightPosition.lerp(this.coasterLightPosition, condomMix);
    coaster.condomSceneRatio = condomMix;
    coaster.lightPosition.lerp(this.wearableLightPosition, math.fit(t, 2, 2.6, 0, 1));
    coaster.wearableBlendingRatio = math.fit(t, 2, 2.6, 0, 1);
    if (properties.useMobileLayout) {
      cameraControls.zoom = math.fit(t, 0, 1, cameraControls.zoom, this.frameZoom);
    }
    postprocessing.magazineLayer.enabled = wearableRise.isActive;
  }

  update(dt: number) {
    const t = this.animation;
    const active = t > 0 && t < 6;
    this.container.visible = active;
    wearableText.activeRatio = math.fit(t, 5, 6, 1, 0);
    if (!active) return;
    wearableText.update();
    wearableCondom.update();
    wearableFrame.update(dt);
    wearableRise.update();
  }
}

export const wearableScene = new WearableScene();
