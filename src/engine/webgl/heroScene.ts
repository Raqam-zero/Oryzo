import {
  AddEquation,
  CanvasTexture,
  Color,
  CustomBlending,
  LinearFilter,
  Matrix4,
  Mesh,
  Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  RawShaderMaterial,
  ShaderMaterial,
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
import { settings } from "../core/settings";
import { bg } from "./bg";
import { blueNoise } from "./blueNoise";
import { blur } from "./blur";
import { cameraControls } from "./cameraControls";
import { fboHelper } from "./fboHelper";
import { gobo } from "./gobo";
import { postprocessing } from "./postprocessing";
import { PostProfile } from "./taaCamera";
import { textureHelper } from "./textureHelper";

const outVert = `
varying vec2 v_uv;
void main(){
  v_uv=position.xy*.5+.5;
  gl_Position=vec4(position.xy,0.,1.);
}`;

const outFrag = `
uniform sampler2D u_texture;
varying vec2 v_uv;
void main(){
  gl_FragColor=texture2D(u_texture,v_uv);
}`;

const propsBlurFrag = `
uniform sampler2D u_texture;
uniform vec2 u_texelSize;
uniform float u_blurRadius;
varying vec2 v_uv;
#include <getBlueNoise>
#include <sampleBlur>
void main(){
  vec3 blueNoise=getBlueNoise(gl_FragCoord.xy);
  gl_FragColor=sampleBlur(u_texture,v_uv,u_texelSize,u_blurRadius,blueNoise.z);
}`;

const propVert = `
uniform vec2 u_uvScale;
uniform float u_uvHeightBias;
uniform mat4 u_goboProjectionMatrix;
uniform vec2 u_planeResolution;
uniform float u_height;
uniform sampler2D u_texture;
uniform mat4 u_goboMatrix;
uniform mat4 u_screenToWorld;
uniform mat4 u_cameraMVP;
uniform float u_zoom;
varying vec4 v_goboNdc;
varying vec2 v_uv;
#ifdef NEEDS_ANGULAR_RGB
uniform vec3 u_angleInfo;
varying vec2 v_uv2;
#endif
void main(){
  v_uv=uv*u_uvScale;
  vec2 uvHeight=uv;
  uvHeight.x+=u_uvHeightBias;
  uvHeight*=u_uvScale;
  float height=texture2D(u_texture,uvHeight).r;
  #ifdef NEEDS_ANGULAR_RGB
  v_uv.x+=u_angleInfo.x*u_uvScale.x;
  v_uv2=uv*u_uvScale;
  v_uv2.x+=u_angleInfo.y*u_uvScale.x;
  #endif
  gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.0);
  vec4 tableNDC=u_cameraMVP*vec4(-0.0105761,0.7471+height*u_height,-0.0485146,1);
  tableNDC.xyz/=tableNDC.w;
  v_goboNdc=(u_goboMatrix*u_screenToWorld*vec4(gl_Position.xy/gl_Position.w/u_zoom,tableNDC.z,1.0));
}`;

const propFrag = `
uniform sampler2D u_texture;
varying vec2 v_uv;
#ifdef IS_SHADOW
uniform float u_shadowOpacity;
#else
#include <linearstep>
uniform float u_activeRatio;
uniform vec2 u_resolution;
uniform vec2 u_2DlightPos;
uniform sampler2D u_goboTexture;
uniform mat4 u_goboProjectionMatrix;
uniform float u_goboOpacity;
uniform vec4 u_goboParams;
#include <getGoboBlurRatio>
varying vec4 v_goboNdc;
#include <getBlueNoise>
#include <getBgColor>
#include <sampleBlur>
#ifdef NEEDS_ANGULAR_RGB
uniform vec3 u_angleInfo;
varying vec2 v_uv2;
#endif
#endif
void main(){
  vec4 color=pow(texture2D(u_texture,v_uv),vec4(2.2));
  #ifdef IS_SHADOW
  gl_FragColor=vec4(color.a*u_shadowOpacity);
  #else
  #ifdef NEEDS_ANGULAR_RGB
  vec4 color2=pow(texture2D(u_texture,v_uv2),vec4(2.2));
  color=mix(color,color2,u_angleInfo.z);
  #endif
  vec3 blueNoise=getBlueNoise(gl_FragCoord.xy);
  float gobo=1.0;
  vec2 goboUv=v_goboNdc.xy/v_goboNdc.w*0.5+0.5;
  if(u_goboOpacity>0.&&goboUv.x>=0.0&&goboUv.x<=1.0&&goboUv.y>=0.0&&goboUv.y<=1.0){
    gobo=sampleBlur(u_goboTexture,goboUv,vec2(1./512.),getGoboBlurRatio(v_goboNdc.z,u_goboParams)*2.,blueNoise.z).r;
    gobo=mix(1.0,gobo,u_goboOpacity);
  }
  gl_FragColor=color;
  gl_FragColor.rgb*=0.5+0.5*gobo;
  gl_FragColor.rgb=mix(getBgColor(blueNoise.z),gl_FragColor.rgb,u_activeRatio);
  gl_FragColor.rgb=pow(gl_FragColor.rgb,vec3(1.0/2.2));
  #endif
}`;

const baseVert = `
attribute vec3 position;
uniform vec2 u_resolution;
uniform vec2 u_heroViewResolution;
uniform vec2 u_planeResolution;
uniform float u_zoom;
uniform float u_rotation;
uniform mat4 u_screenToWorld;
uniform float u_screenTableNDCDepth;
varying vec2 v_uv;
varying vec4 v_worldPos4;
mat2 transform(float zoom,float angle){
  float s=sin(angle);
  float c=cos(angle);
  return mat2(c,-s,s,c)*zoom;
}
void main(){
  mat2 t=transform(1./u_zoom,-u_rotation);
  vec2 uv=position.xy*.5;
  uv.x*=u_resolution.x/u_resolution.y;
  uv=t*uv;
  uv*=u_heroViewResolution.y/u_planeResolution.xy;
  v_uv=uv+0.5;
  v_worldPos4=(u_screenToWorld*vec4(position.xy/u_zoom,u_screenTableNDCDepth,1.0));
  gl_Position=vec4(position.xy,0.0,1.0);
}`;

const baseFrag = `
#include <linearstep>
uniform sampler2D u_texture;
uniform sampler2D u_shadowMap;
uniform sampler2D u_shadowCacheMap;
uniform sampler2D u_deskPadTexture;
uniform sampler2D u_goboTexture;
uniform mat4 u_goboMatrix;
uniform float u_goboOpacity;
uniform vec4 u_goboParams;
#include <getGoboBlurRatio>
uniform vec2 u_resolution;
uniform vec2 u_viewResolution;
uniform vec2 u_planeResolution;
uniform vec2 u_2DlightPos;
uniform mat4 u_screenToWorld;
uniform float u_screenTableNDCDepth;
uniform float u_zoom;
uniform float u_activeRatio;
uniform vec3 u_coasterPos;
uniform vec2 u_textureCorrection;
uniform float u_blurRectRadius;
uniform vec4 u_blurRect;
uniform float u_blurRatio;
uniform vec3 u_blurColor;
uniform float u_useMobileLayout;
varying vec2 v_uv;
varying vec4 v_worldPos4;
#include <getBlueNoise>
#include <getBgColor>
#include <sampleBlur>
#include <rgb2hsb>
#include <hsb2rgb>
struct Ellipsoid{vec3 cen;vec3 rad;};
float eliSoftShadow(in vec3 ro,in vec3 rd,in Ellipsoid sph,in float k){
  vec3 oc=ro-sph.cen;
  vec3 ocn=oc/sph.rad;
  vec3 rdn=rd/sph.rad;
  float a=dot(rdn,rdn);
  float b=dot(ocn,rdn);
  float c=dot(ocn,ocn);
  float h=b*b-a*(c-1.0);
  float t=(-b-sqrt(max(h,0.0)))/a;
  return(h>0.0)?step(t,0.0):smoothstep(0.0,1.0,-k*h/max(t,0.0));
}
float sdBox(in vec2 p,in vec2 b){
  vec2 d=abs(p)-b;
  return length(max(d,0.0))+min(max(d.x,d.y),0.0);
}
void main(){
  vec3 blueNoise=getBlueNoise(gl_FragCoord.xy);
  vec2 screenUv=gl_FragCoord.xy/u_resolution;
  vec2 texelSize=1.0/u_resolution;
  vec2 planeAspect=vec2(u_planeResolution.x/u_planeResolution.y,1.0);
  float outDist=sdBox((v_uv-.5)*planeAspect,planeAspect*.5*u_textureCorrection);
  vec2 baseUv=v_uv+(blueNoise.xy-.5)*planeAspect*max(0.,outDist)*0.5;
  vec2 px=screenUv*u_viewResolution;
  float blurRatio=linearstep(-u_blurRectRadius,0.,-sdBox(px-u_blurRect.xy,u_blurRect.zw*.5-u_blurRectRadius))*u_blurRatio;
  vec3 color=sampleBlur(u_texture,(baseUv-.5)/u_textureCorrection+.5,texelSize,blurRatio*blurRatio*blurRatio*u_resolution.y/50.,blueNoise.z).rgb;
  color=mix(color,u_blurColor,blurRatio*0.8);
  vec2 lightPos=vec2(0.0,0.0);
  float lightDist=length(lightPos-screenUv);
  float falloff=1.0/(1.0+0.3*lightDist*lightDist);
  float shadow=(1.0-texture2D(u_shadowMap,screenUv).r*falloff);
  vec3 worldPos=v_worldPos4.xyz/v_worldPos4.w;
  Ellipsoid sph=Ellipsoid(u_coasterPos,vec3(0.045,0.01,0.045));
  vec3 lightDir=normalize(vec3(1.2,0.8,-1.2));
  float coasterShadow=mix(1.,eliSoftShadow(worldPos,lightDir,sph,0.00001),u_activeRatio*u_activeRatio)*0.8+0.2;
  float gobo=1.0;
  vec4 goboNdc=u_goboMatrix*vec4(worldPos,1.);
  goboNdc/=goboNdc.w;
  vec2 goboUv=goboNdc.xy*0.5+0.5;
  if(u_goboOpacity>0.&&goboUv.x>=0.0&&goboUv.x<=1.0&&goboUv.y>=0.0&&goboUv.y<=1.0){
    gobo=sampleBlur(u_goboTexture,goboUv,vec2(1./512.),getGoboBlurRatio(goboNdc.z,u_goboParams)*2.,blueNoise.z).r;
    gobo=mix(1.0,gobo,u_goboOpacity);
  }
  float shade=mix(1.,shadow*coasterShadow*(0.5+0.5*gobo),0.975);
  vec3 hsb=rgb2hsb(color);
  hsb.g=min(hsb.g+(1.-shade)*0.1,1.);
  hsb.b*=shade;
  color.rgb=hsb2rgb(hsb);
  color=mix(color,vec3(0.0254,0.04299,0.01794),smoothstep(0.6,0.8,screenUv.y)*u_useMobileLayout);
  color=mix(getBgColor(blueNoise.z),color,u_activeRatio);
  gl_FragColor=vec4(pow(color,vec3(1.0/2.2)),0.);
}`;

interface PropConfig {
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  needPlainShadow: boolean;
  needBlurredShadow: boolean;
  needsAngularRGB: boolean;
  startX: number;
  startY: number;
  startRot: number;
  physics: {
    damping: number;
    translationForce: number;
    rotationForce: number;
    oscillationStiffness: number;
    oscillationDamping?: number;
    oscillationSnap?: number;
    angularRGBRange?: number;
    collisionRadiusMultiplier?: number;
    minStrength?: number;
    maxDisplacementMultiplier?: number;
  };
}

const PROP_DATA: Record<string, PropConfig> = {
  pencil: {
    x: 500, y: 1106, width: 128, height: 1320, angle: 52,
    needPlainShadow: false, needBlurredShadow: true, needsAngularRGB: true,
    startX: -600, startY: -780, startRot: 0.3,
    physics: { damping: 11, translationForce: 20, rotationForce: 0.12, oscillationStiffness: 700, oscillationDamping: 2, oscillationSnap: 4, angularRGBRange: 8 },
  },
  eraser: {
    x: 924.24, y: 1186.49, width: 180, height: 280, angle: 30.68,
    needPlainShadow: false, needBlurredShadow: true, needsAngularRGB: true,
    startX: -300, startY: -400, startRot: 3,
    physics: { damping: 15, translationForce: 20, rotationForce: 0.01, oscillationStiffness: 0, angularRGBRange: 5 },
  },
  cutter: {
    x: 2574.44, y: 1200.85, width: 192, height: 1024, angle: -55.61,
    needPlainShadow: false, needBlurredShadow: true, needsAngularRGB: true,
    startX: 300, startY: -550, startRot: 1,
    physics: { damping: 15, translationForce: 20, rotationForce: 0.1, oscillationStiffness: 500, oscillationDamping: 2, oscillationSnap: 0, angularRGBRange: 15 },
  },
  pen: {
    x: 2040.69, y: 220.92, width: 136, height: 960, angle: -35,
    needPlainShadow: false, needBlurredShadow: true, needsAngularRGB: true,
    startX: 300, startY: 550, startRot: -2,
    physics: { damping: 8, translationForce: 20, rotationForce: 0.1, oscillationStiffness: 50, oscillationDamping: 2, oscillationSnap: 0, angularRGBRange: 10 },
  },
  paperclip1: {
    x: 677.11, y: 458.27, width: 100, height: 234, angle: -40.78,
    needPlainShadow: true, needBlurredShadow: false, needsAngularRGB: true,
    startX: 300, startY: 750, startRot: -5,
    physics: { damping: 15, translationForce: 30, rotationForce: 2, oscillationStiffness: 0 },
  },
  paperclip2: {
    x: 350, y: 646.79, width: 100, height: 234, angle: 47.75,
    needPlainShadow: true, needBlurredShadow: false, needsAngularRGB: true,
    startX: -300, startY: -200, startRot: 4,
    physics: { damping: 15, translationForce: 30, rotationForce: 2, oscillationStiffness: 0 },
  },
  paperclip3: {
    x: 450, y: 396, width: 100, height: 234, angle: 111.54,
    needPlainShadow: true, needBlurredShadow: false, needsAngularRGB: true,
    startX: -400, startY: 400, startRot: 4,
    physics: { damping: 15, translationForce: 30, rotationForce: 2, oscillationStiffness: 0 },
  },
};

const VIEW_W = 2240;
const VIEW_H = 1260;
const EXPANDED_W = 3296;
const EXPANDED_H = 1460;
const FOV = 2 * Math.atan(((VIEW_H * 41.4) / VIEW_W) / 2 / 50) * (180 / Math.PI);
const POST_PROFILE = new PostProfile({
  bloomAmount: 2,
  bloomLumaStrength: 0.2,
  bloomSaturation: 1.5,
  vignetteFrom: 0.5,
  vignetteTo: 1.3,
  tintColorHex: "#ef009d",
  tintOpacity: 0.015,
});

const _propAxis = new Vector2();
const _perpVel = new Vector2();
const _pa = new Vector2();

class HeroSceneProp {
  id: string;
  config: PropConfig;
  material!: ShaderMaterial;
  shadowMaterial!: ShaderMaterial;
  mesh!: Mesh;
  startPosition = new Vector2();
  startRotation = 0;
  topPosition = new Vector2();
  bottomPosition = new Vector2();
  centerPosition = new Vector2();
  defaultPosition = new Vector2();
  position = new Vector2();
  positionDisplacement = new Vector2();
  velocity = new Vector2();
  shadowPosition = new Vector2();
  shadowDisplacement = -20;
  plainShadowDisplacement = -3;
  defaultRotation = 0;
  rotation = 0;
  rotationDisplacement = 0;
  angularVelocity = 0;
  oscillationPosition = 0;
  oscillationVelocity = 0;
  oscillationDisplacement = new Vector2();
  maxRotation = 0.1 * Math.PI;
  maxDisplacement = 100;
  mouse = new Vector2();
  mousePrev = new Vector2();
  mouseVelocity = new Vector2();

  physics = {
    damping: 2,
    collisionRadiusMultiplier: 0.25,
    translationForce: 1,
    rotationForce: 0.01,
    minStrength: 0.001,
    maxDisplacementMultiplier: 0.5,
    oscillationStiffness: 0,
    oscillationDamping: 10,
    oscillationSnap: 0,
    angularRGBRange: 15,
  };

  constructor(id: string, config: PropConfig) {
    this.id = id;
    this.config = config;
    Object.assign(this.physics, config.physics);
  }

  preInit() {
    const tex = textureHelper.loadRGBATexture(
      `${settings.TEXTURE_PATH}hero/${this.id}_color.webp`,
      `${settings.TEXTURE_PATH}hero/${this.id}_alpha.webp`,
      { uvScaleXAlpha: this.config.needsAngularRGB ? 4 : 1 }
    );
    const baseUniforms = {
      u_texture: { value: tex },
      u_uvScale: { value: new Vector2(this.config.needsAngularRGB ? 0.25 : 1, 1) },
      u_uvHeightBias: { value: 3 },
      u_height: { value: 0.01 },
      u_resolution: properties.sharedUniforms.u_resolution,
      u_planeResolution: heroScene.sharedUniforms.u_planeResolution,
      u_screenToWorld: heroScene.sharedUniforms.u_screenToWorld,
      u_zoom: heroScene.sharedUniforms.u_zoom,
      u_cameraMVP: properties.sharedUniforms.u_cameraMVP,
      u_2DlightPos: heroScene.sharedUniforms.u_2DlightPos,
      u_activeRatio: heroScene.sharedUniforms.u_activeRatio,
    };

    this.material = new ShaderMaterial({
      uniforms: { ...baseUniforms, ...blueNoise.sharedUniforms, ...bg.sharedUniforms, ...gobo.sharedUniforms },
      vertexShader: propVert,
      fragmentShader: propFrag,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: SrcAlphaFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendEquationAlpha: AddEquation,
      blendDstAlpha: OneFactor,
      blendSrcAlpha: ZeroFactor,
      defines: { BLUR_SAMPLE: 6 },
    });

    this.shadowMaterial = new ShaderMaterial({
      uniforms: {
        u_texture: this.material.uniforms.u_texture,
        u_uvScale: this.material.uniforms.u_uvScale,
        u_shadowOpacity: { value: this.config.needPlainShadow ? 0.7 : 1 },
      },
      vertexShader: propVert,
      fragmentShader: propFrag,
      defines: { IS_SHADOW: "1" },
    });

    if (this.config.needsAngularRGB) {
      this.material.defines.NEEDS_ANGULAR_RGB = true;
      const angleU = { u_angleInfo: { value: new Vector3(0, 0, 0) } };
      Object.assign(this.material.uniforms, angleU);
      Object.assign(this.shadowMaterial.uniforms, angleU);
    }

    this.mesh = new Mesh(new PlaneGeometry(this.config.width, this.config.height), this.material);
    this.mesh.position.set(-EXPANDED_W / 2 + this.config.x, EXPANDED_H / 2 - this.config.y, 0);
    this.mesh.rotation.z = (-this.config.angle / 180) * Math.PI;

    this.defaultPosition.set(this.mesh.position.x, this.mesh.position.y);
    this.defaultRotation = this.mesh.rotation.z;
    this.maxDisplacement = this.config.width * this.physics.maxDisplacementMultiplier;
    this.centerPosition.copy(this.defaultPosition);
    this.topPosition
      .set(this.defaultPosition.x, this.defaultPosition.y + this.config.height * 0.5)
      .rotateAround(this.centerPosition, this.defaultRotation);
    this.bottomPosition
      .set(this.defaultPosition.x, this.defaultPosition.y - this.config.height * 0.5)
      .rotateAround(this.centerPosition, this.defaultRotation);
  }

  updateForBlurredShadow(dir: Vector2) {
    this.mesh.visible = !!this.config.needBlurredShadow;
    this.mesh.material = this.shadowMaterial;
    this.shadowPosition.copy(this.position).add(this.startPosition).addScaledVector(dir, this.shadowDisplacement);
    this.mesh.position.set(
      this.shadowPosition.x + this.oscillationDisplacement.x,
      this.shadowPosition.y + this.oscillationDisplacement.y,
      0
    );
    this.mesh.rotation.z = this.rotation + this.startRotation;
  }

  updateForPlainShadow(dir: Vector2) {
    this.mesh.visible = !!this.config.needPlainShadow;
    this.shadowPosition.copy(this.position).add(this.startPosition).addScaledVector(dir, this.plainShadowDisplacement);
    this.mesh.position.set(
      this.shadowPosition.x + this.oscillationDisplacement.x,
      this.shadowPosition.y + this.oscillationDisplacement.y,
      0
    );
    this.mesh.rotation.z = this.rotation + this.startRotation;
  }

  updateForColorRender() {
    this.mesh.visible = true;
    this.mesh.position.set(
      this.position.x + this.startPosition.x + this.oscillationDisplacement.x,
      this.position.y + this.startPosition.y + this.oscillationDisplacement.y,
      0
    );
    this.mesh.rotation.z = this.rotation + this.startRotation;
    this.mesh.material = this.material;
    if (this.config.needsAngularRGB) {
      const range = this.physics.angularRGBRange;
      const t = math.fit(this.oscillationPosition, -range, range, -1, 1);
      const u = math.clamp(t + 1, 0, 2);
      const o = Math.floor(u);
      const a = Math.min(o + 1, 2);
      (this.mesh.material as ShaderMaterial).uniforms.u_angleInfo.value.set(o, a, u % 1);
    }
  }

  update(dt: number) {
    if (dt <= 0) return;
    this.mousePrev.copy(this.mouse);
    const m = input.easedMouseDynamics.default?.value;
    if (m) {
      this.mouse.set(m.x * heroScene.camera2D.right, m.y * heroScene.camera2D.top);
    }
    this.mouseVelocity.copy(this.mouse).sub(this.mousePrev).divideScalar(dt);

    _propAxis.copy(this.bottomPosition).sub(this.topPosition);
    const axisLen = _propAxis.length();
    if (axisLen > 0) {
      _propAxis.divideScalar(axisLen);
      _pa.copy(this.mouse).sub(this.topPosition);
      const t = math.clamp(_pa.dot(_propAxis) / axisLen, 0, 1);
      const cx = this.topPosition.x + _propAxis.x * axisLen * t;
      const cy = this.topPosition.y + _propAxis.y * axisLen * t;
      const dist = Math.hypot(this.mouse.x - cx, this.mouse.y - cy);
      const maxR = this.config.width * this.physics.collisionRadiusMultiplier;
      if (dist <= maxR) {
        const axial = this.mouseVelocity.dot(_propAxis);
        _perpVel.copy(this.mouseVelocity).addScaledVector(_propAxis, -axial);
        const speed = _perpVel.length();
        const strength = math.fit(dist, 0, maxR, 1, 0) * speed;
        if (strength >= this.physics.minStrength) {
          const forceDir = speed > this.physics.minStrength ? _perpVel.clone().divideScalar(speed) : this.mouseVelocity.clone().normalize();
          const decay = Math.exp(-dt * this.physics.damping);
          const centerDist = Math.abs(t - 0.5) * 2;
          this.velocity.multiplyScalar(decay).addScaledVector(forceDir, strength * (1 - centerDist) * this.physics.translationForce * dt);
          const torque = (_propAxis.x * forceDir.y - _propAxis.y * forceDir.x) * (t - 0.5);
          this.angularVelocity = this.angularVelocity * decay + torque * strength * centerDist * this.physics.rotationForce * dt;
          if (this.physics.oscillationStiffness > 0) {
            const perpSign = forceDir.x * -_propAxis.y + forceDir.y * _propAxis.x;
            this.oscillationVelocity += perpSign * strength * dt;
          }
        }
      }
    }

    const damp = Math.exp(-dt * this.physics.damping);
    this.positionDisplacement.addScaledVector(this.velocity, dt).multiplyScalar(damp);
    const dispLen = this.positionDisplacement.length();
    if (dispLen > this.maxDisplacement) {
      this.positionDisplacement.multiplyScalar(this.maxDisplacement / dispLen);
    }
    this.position.copy(this.defaultPosition).add(this.positionDisplacement);
    this.rotationDisplacement = math.clamp((this.rotationDisplacement + this.angularVelocity * dt) * damp, -this.maxRotation, this.maxRotation);
    this.rotation = this.defaultRotation + this.rotationDisplacement;

    if (this.physics.oscillationStiffness > 0) {
      const accel = -this.physics.oscillationStiffness * this.oscillationPosition - this.physics.oscillationDamping * this.oscillationVelocity;
      this.oscillationVelocity += accel * dt;
      this.oscillationPosition += this.oscillationVelocity * dt;
      let osc = this.oscillationPosition;
      if (this.physics.oscillationSnap > 0) {
        osc = Math.round(osc * this.physics.oscillationSnap) / this.physics.oscillationSnap;
      }
      this.oscillationDisplacement.set(-_propAxis.y * osc, _propAxis.x * osc);
    }

    this.centerPosition.set(this.position.x + this.oscillationDisplacement.x, this.position.y + this.oscillationDisplacement.y);
    this.topPosition.set(this.centerPosition.x, this.centerPosition.y + this.config.height * 0.5).rotateAround(this.centerPosition, this.rotation);
    this.bottomPosition.set(this.centerPosition.x, this.centerPosition.y - this.config.height * 0.5).rotateAround(this.centerPosition, this.rotation);
  }
}

const _v4 = new Vector4();
const _goboMat = new Matrix4();

class HeroSceneBase {
  mesh!: Mesh;
  sharedUniforms = {
    u_blurRectRadius: { value: 0 },
    u_blurRect: { value: new Vector4() },
    u_blurRatio: { value: 0 },
    u_blurColor: { value: new Color() },
  };

  preInit(coasterPosUniform: { value: Vector3 }) {
    const tex = properties.loader.add<Texture>(`${settings.TEXTURE_PATH}hero/BASE.webp`, {
      type: "texture",
      minFilter: LinearFilter,
      colorSpace: SRGBColorSpace,
      autoMobile: true,
    }).content;

    this.mesh = new Mesh(
      fboHelper.triGeom,
      fboHelper.createRawShaderMaterial({
        uniforms: {
          u_texture: { value: tex },
          u_shadowMap: { value: heroScene.shadowRT.texture },
          u_resolution: properties.sharedUniforms.u_resolution,
          u_heroViewResolution: { value: new Vector2(VIEW_W, VIEW_H) },
          u_viewResolution: properties.sharedUniforms.u_viewportResolution,
          u_planeResolution: heroScene.sharedUniforms.u_planeResolution,
          u_deskPadTexture: { value: null },
          u_2DlightPos: heroScene.sharedUniforms.u_2DlightPos,
          u_screenToWorld: heroScene.sharedUniforms.u_screenToWorld,
          u_screenTableNDCDepth: heroScene.sharedUniforms.u_screenTableNDCDepth,
          u_activeRatio: heroScene.sharedUniforms.u_activeRatio,
          u_coasterPos: coasterPosUniform,
          u_textureCorrection: { value: new Vector2(browser.isMobile ? 1280 / EXPANDED_W : 1, 1) },
          u_zoom: heroScene.sharedUniforms.u_zoom,
          u_rotation: { value: 0 },
          u_useMobileLayout: properties.sharedUniforms.u_useMobileLayout,
          ...gobo.sharedUniforms,
          ...blueNoise.sharedUniforms,
          ...bg.sharedUniforms,
          ...this.sharedUniforms,
        },
        vertexShader: baseVert,
        fragmentShader: baseFrag,
        defines: { BLUR_SAMPLE: 6 },
      })
    );
  }

  update() {
    this.mesh.visible = heroScene.activeRatio > 0;
    const mat = this.mesh.material as RawShaderMaterial;
    mat.uniforms.u_rotation.value = heroScene.camera2D.rotation.z;
    mat.uniforms.u_deskPadTexture.value = heroScene.canvasTexture;
  }
}

export const heroSceneBase = new HeroSceneBase();

class HeroScene {
  container = new Object3D();
  isActive = true;
  scene2D = new Object3D();
  camera2D = new OrthographicCamera(-1, 1, 1, -1, 1, 3);
  screenToWorld = new Matrix4();
  rt!: WebGLRenderTarget;
  blurCacheRT!: WebGLRenderTarget;
  shadowRT!: WebGLRenderTarget;
  shadowCacheRT!: WebGLRenderTarget;
  props: HeroSceneProp[] = [];
  outMesh!: Mesh;
  canvasTexture: CanvasTexture | null = null;
  deskCanvas!: HTMLCanvasElement;
  deskCtx!: CanvasRenderingContext2D;
  lightPos = new Vector2(0, 0);
  lightDir = new Vector2();
  activeRatio = 1;
  coasterLightPosition = new Vector3(0.346682, 1.00875, -0.368255);
  useProps = true;
  private blurMaterial?: RawShaderMaterial;
  private _coasterPosUniform!: { value: Vector3 };
  private _setCoasterEnv?: (u: { value: Texture | null }, lightPos: Vector3) => void;

  sharedUniforms = {
    u_2DlightPos: { value: this.lightPos },
    u_planeResolution: { value: new Vector2(EXPANDED_W, EXPANDED_H) },
    u_screenToWorld: { value: this.screenToWorld },
    u_screenTableNDCDepth: { value: 0 },
    u_activeRatio: { value: 0 },
    u_zoom: { value: 1 },
    u_envTexture: { value: null as Texture | null },
  };

  bindCoaster(
    coasterPosUniform: { value: Vector3 },
    setEnvFn: (u: { value: Texture | null }, lightPos: Vector3) => void
  ) {
    this._coasterPosUniform = coasterPosUniform;
    this._setCoasterEnv = setEnvFn;
  }

  preInit() {
    this.useProps = !browser.isMobile;
    this.props.length = 0;
    this.scene2D.clear();
    this.rt?.dispose();
    this.blurCacheRT?.dispose();
    this.shadowRT?.dispose();
    this.shadowCacheRT?.dispose();
    this.deskCanvas = document.createElement("canvas");
    this.deskCtx = this.deskCanvas.getContext("2d", { alpha: false })!;
    this.rt = fboHelper.createRenderTarget(1, 1);
    this.blurCacheRT = this.rt.clone();
    this.shadowRT = this.rt.clone();
    this.shadowCacheRT = this.rt.clone();
    this.camera2D.position.z = 2;

    this.sharedUniforms.u_envTexture.value = textureHelper.loadRGBMTexture(
      `${settings.TEXTURE_PATH}hero/env_hero.webp`,
      { maxRange: 20 }
    );

    heroSceneBase.preInit(this._coasterPosUniform);
    this.scene2D.add(heroSceneBase.mesh);

    if (this.useProps) {
      for (const id in PROP_DATA) {
        const prop = new HeroSceneProp(id, PROP_DATA[id]);
        prop.preInit();
        this.props.push(prop);
        this.scene2D.add(prop.mesh);
      }
      this.blurMaterial = new RawShaderMaterial({
        uniforms: {
          u_texture: { value: null },
          u_texelSize: { value: new Vector2() },
          u_blurRadius: { value: 1 },
          ...blueNoise.sharedUniforms,
        },
        vertexShader: fboHelper.vertexShader,
        fragmentShader: fboHelper.precisionPrefix + propsBlurFrag,
        depthWrite: false,
        depthTest: false,
        defines: { BLUR_SAMPLE: 10 },
      });
    }

    const goboCam = new PerspectiveCamera(60, 1, 0.01, 20);
    goboCam.position.set(0.466854, 0.992917, -0.252766);
    goboCam.quaternion.set(0.16182, -0.776664, -0.221667, -0.566984);
    goboCam.updateMatrix();
    goboCam.updateMatrixWorld();
    _goboMat.multiplyMatrices(goboCam.projectionMatrix, goboCam.matrixWorldInverse);
  }

  init() {
    this.outMesh = new Mesh(
      fboHelper.triGeom,
      new ShaderMaterial({
        vertexShader: outVert,
        fragmentShader: outFrag,
        uniforms: { u_texture: { value: this.rt.texture } },
        depthTest: false,
        depthWrite: false,
      })
    );
    this.outMesh.frustumCulled = false;
    this.outMesh.renderOrder = -1;
    this.container.add(this.outMesh);
  }

  resize(w: number, h: number) {
    this.rt.setSize(w, h);
    this.blurCacheRT.setSize(w, h);
    this.shadowRT.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
    this.shadowCacheRT.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));

    const aspectW = (VIEW_H / h) * w;
    this.camera2D.left = -aspectW / 2;
    this.camera2D.right = aspectW / 2;
    this.camera2D.top = VIEW_H / 2;
    this.camera2D.bottom = -VIEW_H / 2;
    this.camera2D.updateProjectionMatrix();

    const cw = Math.ceil(properties.viewportWidth * settings.DPR);
    const ch = Math.ceil(properties.viewportHeight * settings.DPR);
    this.deskCanvas.width = Math.max(1, cw);
    this.deskCanvas.height = Math.max(1, ch);
    const ctx = this.deskCtx;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, properties.viewportWidth, properties.viewportHeight);

    this.canvasTexture?.dispose();
    this.canvasTexture = new CanvasTexture(this.deskCanvas);
    this.canvasTexture.minFilter = LinearFilter;
    this.canvasTexture.magFilter = LinearFilter;
    this.canvasTexture.generateMipmaps = false;
    this.canvasTexture.needsUpdate = true;
    this.lightPos.set(w, h);
  }

  preUpdate() {
    properties.cameraLookStrength = 0;
    properties.cameraShakePositionStrength = 0;
    properties.cameraShakeRotationStrength = 0;
    if (properties.camera) properties.camera.fov = FOV;
    cameraControls.position.set(-0.0105761, 1.22526, -0.0485146);
    cameraControls.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
    cameraControls.fov = FOV;
    if (properties.useMobileLayout) {
      cameraControls.zoom = 0.72;
      cameraControls.viewOffsetY = 0.03;
    }
    this._setCoasterEnv?.(this.sharedUniforms.u_envTexture, this.coasterLightPosition);
    if (this.activeRatio > 0) {
      gobo.setTexture("gobo_c");
      gobo.setMatrix(_goboMat, 0.372991, 0.79059);
    }
    gobo.opacity = math.fit(this.activeRatio, 0, 0.5, 0, 1);
    postprocessing.blendProfile(POST_PROFILE, 1);
  }

  update(dt: number) {
    this.sharedUniforms.u_activeRatio.value = this.activeRatio;
    this.container.visible = this.isActive;
    this.camera2D.zoom = math.fit(this.activeRatio, 1, 0, 1, 0.95, ease.cubicIn);
    this.camera2D.updateProjectionMatrix();
    if (properties.camera) {
      this.camera2D.rotation.z = properties.camera.rotation.z;
      this.sharedUniforms.u_zoom.value = this.camera2D.zoom * cameraControls.zoom;
      _v4.set(-0.0105761, 0.7471, -0.0485146, 1).applyMatrix4(properties.camera.mvp);
      this.sharedUniforms.u_screenTableNDCDepth.value = _v4.z / _v4.w;
      this.screenToWorld
        .multiplyMatrices(properties.camera.projectionMatrix, properties.camera.matrixWorldInverse)
        .invert();
    }
    if (!this.isActive) return;

    heroSceneBase.update();
    this.lightDir.copy(this.lightPos).normalize();
    if (!properties.hasInitialized) return;

    const st = properties.startTime;
    if (this.useProps) {
      this.props.forEach((p, idx) => {
        p.update(dt);
        const delay = math.hash2(idx, 5.213) * 0.3;
        p.startPosition.set(
          math.fit(st, 0.5 + delay, 1.5 + delay, p.config.startX, 0, ease.cubicOut),
          math.fit(st, 0.5 + delay, 1.5 + delay, p.config.startY, 0, ease.cubicOut)
        );
        p.startRotation = math.fit(st, 0.5 + delay, 1.5 + delay, p.config.startRot, 0, ease.cubicOut);
      });

      if (this.activeRatio <= 0) {
        this.outMesh.visible = false;
        return;
      }
      this.outMesh.visible = true;
      heroSceneBase.mesh.visible = false;

      this.props.forEach((p) => p.updateForBlurredShadow(this.lightDir));
      const state = fboHelper.getColorState();
      fboHelper.renderer.autoClear = true;
      fboHelper.renderMesh(this.scene2D, this.shadowCacheRT, this.camera2D);

      if (this.blurMaterial) {
        this.blurMaterial.uniforms.u_texture.value = this.shadowCacheRT.texture;
        (this.blurMaterial.uniforms.u_texelSize.value as Vector2).set(
          1 / this.shadowCacheRT.width,
          1 / this.shadowCacheRT.height
        );
        this.blurMaterial.uniforms.u_blurRadius.value = 0.01 * this.shadowCacheRT.height;
        fboHelper.render(this.blurMaterial, this.shadowRT);
      }

      this.props.forEach((p) => p.updateForPlainShadow(this.lightDir));
      fboHelper.renderer.autoClear = false;
      fboHelper.renderer.autoClearColor = false;
      fboHelper.renderer.autoClearDepth = false;
      fboHelper.renderMesh(this.scene2D, this.shadowRT, this.camera2D);
      fboHelper.setColorState(state);

      this.props.forEach((p) => p.updateForColorRender());
    }

    heroSceneBase.mesh.visible = true;
    fboHelper.renderMesh(this.scene2D, this.rt, this.camera2D);
    if (Math.abs(this.camera2D.zoom - 1) > 1e-5) {
      blur.blur(Math.abs(this.camera2D.zoom - 1) * 100, 1, this.rt, this.blurCacheRT, this.rt, true);
    }
  }
}

export const heroScene = new HeroScene();
