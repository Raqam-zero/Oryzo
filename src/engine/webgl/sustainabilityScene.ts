import {
  AddEquation,
  BufferGeometry,
  Color,
  CustomBlending,
  GLSL3,
  Matrix4,
  Mesh,
  Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PerspectiveCamera,
  Quaternion,
  ShaderMaterial,
  SrcAlphaFactor,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
} from "three";
import { input } from "../core/input";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { settings } from "../core/settings";
import { blueNoise } from "./blueNoise";
import { cameraControls } from "./cameraControls";
import { coaster } from "./coaster";
import { fboHelper } from "./fboHelper";
import { gobo } from "./gobo";
import { postprocessing } from "./postprocessing";
import { screenPaint } from "./screenPaint";
import { DomGLRect } from "./splats";
import { PostProfile, TAAMesh } from "./taaCamera";

const bgFrag = `
uniform vec3 u_color;
uniform vec2 u_resolution;
uniform float u_transitionRatio;
uniform float u_pealRatio;
uniform sampler2D u_goboTexture;
uniform mat4 u_goboMatrix;
uniform float u_goboOpacity;
uniform vec4 u_goboParams;
uniform float u_screenOffsetY;
varying vec2 v_uv;
#include <linearstep>
#include <getBlueNoise>
#include <sampleBlur>
#include <getGoboBlurRatio>
void main(){
  vec3 blueNoise=getBlueNoise(gl_FragCoord.xy);
  vec3 worldPos=vec3((v_uv-.5)*vec2(u_resolution.x/u_resolution.y,1.),0.);
  worldPos.y+=u_screenOffsetY;
  float gobo=1.0;
  vec4 goboNdc=u_goboMatrix*vec4(worldPos,1.);
  goboNdc/=goboNdc.w;
  vec2 goboUv=goboNdc.xy*0.5+0.5;
  if(u_goboOpacity>0.&&goboUv.x>=0.0&&goboUv.x<=1.0&&goboUv.y>=0.0&&goboUv.y<=1.0){
    float blurRatio=linearstep(-0.3,0.5,dot(worldPos.xy,normalize(vec2(-1.,-1.))));
    gobo=sampleBlur(u_goboTexture,goboUv,vec2(1./512.),blurRatio*blurRatio*3.,blueNoise.z).r;
    gobo=mix(1.0,gobo,u_goboOpacity);
    gobo=mix(1.-mix(0.3,0.005,blurRatio),1.,gobo);
  }
  gl_FragColor=vec4(pow(u_color*gobo,vec3(1./2.2))*clamp(u_pealRatio*1.5-0.5+v_uv.x*0.5,0.,1.),0.);
}`;

class SustainabilityBg {
  container = new Object3D();
  color = new Color();
  transitionRatio = 0;
  screenOffsetY = 0;
  mesh!: Mesh;

  sharedUniforms = {
    u_color: { value: this.color },
    u_transitionRatio: { value: 0 },
    u_screenOffsetY: { value: 0 },
  };

  preInit(pealRatioUniform: { value: number }) {
    this.mesh = new Mesh(
      fboHelper.triGeom,
      fboHelper.createRawShaderMaterial({
        fragmentShader: bgFrag,
        uniforms: {
          u_resolution: properties.sharedUniforms.u_resolution,
          u_pealRatio: pealRatioUniform,
          ...this.sharedUniforms,
          ...gobo.sharedUniforms,
          ...blueNoise.sharedUniforms,
        },
        defines: { BLUR_SAMPLE: 6 },
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -15;
    this.container.add(this.mesh);
  }

  update() {
    this.sharedUniforms.u_transitionRatio.value = this.transitionRatio;
    this.sharedUniforms.u_screenOffsetY.value = this.screenOffsetY;
  }
}

export const sustainabilityBg = new SustainabilityBg();

const barkVert = `
attribute float side;
attribute float Cd;
uniform float u_pealRatio;
varying vec3 v_viewNormal;
varying vec3 v_viewPosition;
varying vec2 v_diffUv;
varying vec2 v_shadowUv;
varying float v_ratio;
varying float v_ao;
varying float v_side;
varying vec3 v_localPos;
#define PI 3.141592653589
vec4 quaternion(float angle,vec3 axis){
  angle*=.5;
  return vec4(axis*sin(angle),cos(angle));
}
vec3 qrotate(vec4 q,vec3 v){
  return v+2.0*cross(q.xyz,cross(q.xyz,v)+q.w*v);
}
void bendRollShape(inout vec3 pos,inout vec3 nor,float bend,float originZ,float caplen){
  float s=pos.z>0.?1.:-1.;
  pos.z=abs(pos.z);
  vec3 origin=vec3(0,0,originZ);
  vec3 dir=normalize(vec3(0.,0.1,1.));
  vec3 axis1=vec3(-1.,0.,0.);
  vec3 axis2=cross(axis1,dir);
  mat3 rot_matrix=transpose(mat3(axis1.x,axis1.y,axis1.z,axis2.x,axis2.y,axis2.z,dir.x,dir.y,dir.z));
  mat3 inv=transpose(rot_matrix);
  vec3 original=(pos-origin)*inv;
  if(abs(bend)>0.0001&&original.z>=0.){
    vec3 center=vec3(0,caplen/bend,0);
    vec4 q=quaternion(bend*original.z/caplen,vec3(-1.,0.,0.));
    original.z=0.;
    original=qrotate(q,original)+center-qrotate(q,center);
    nor.z*=s;
    nor=qrotate(q,nor*inv)*rot_matrix;
    nor.z*=s;
  }
  pos=original*rot_matrix+origin;
  pos.z*=s;
}
#include <taaJitteringVert>
void main(){
  vec3 pos=position;
  vec3 nor=normal;
  vec3 posA=vec3(-0.16,0.,-0.11*side);
  vec3 posB=vec3(0.12,0.,0.);
  float abLength=length(posA-posB);
  pos-=posA;
  float angle=atan(posB.x-posA.x,posB.z-posA.z)+PI*.5;
  vec4 q=quaternion(angle,vec3(0.,1.,0.));
  pos=qrotate(q,pos);
  nor=qrotate(q,nor);
  bendRollShape(pos,nor,u_pealRatio*PI*2.,abLength*(1.-u_pealRatio)*0.8,0.15);
  q.xyz*=-1.;
  pos=qrotate(q,pos)+posA;
  nor=qrotate(q,nor);
  v_viewNormal=normalMatrix*nor;
  vec4 mvPosition=modelViewMatrix*vec4(pos,1.0);
  v_viewPosition=-mvPosition.xyz;
  getTAAPositions(pos,gl_Position,v_currentFramePosition,v_previousFramePosition);
  v_diffUv=vec2(uv.x,uv.y*2./3.);
  v_shadowUv=vec2(uv.x,(uv.y+2.)/3.);
  v_ratio=clamp(dot(position-posA,(posB-posA)/abLength),0.,1.);
  v_ao=Cd;
  v_side=side;
  v_localPos=position;
}`;

const barkFrag = `
uniform sampler2D u_texture;
uniform float u_showRatio;
uniform float u_pealRatio;
uniform vec2 u_easedMouse;
varying vec3 v_viewNormal;
varying vec3 v_viewPosition;
varying vec2 v_diffUv;
varying vec2 v_shadowUv;
varying float v_ratio;
varying float v_ao;
varying float v_side;
varying vec3 v_localPos;
#include <linearstep>
#include <taaJitteringFragPars>
#include <perturbNormalArb>
void main(){
  vec3 viewNormal=normalize(v_viewNormal);
  vec3 diff=texture2D(u_texture,v_diffUv).rgb;
  vec3 shadowmask=texture2D(u_texture,v_shadowUv).rgb;
  vec2 dSTdx=dFdx(v_diffUv),dSTdy=dFdy(v_diffUv);
  vec2 dHdxy=(vec2(texture2D(u_texture,v_diffUv+dSTdx).g,texture2D(u_texture,v_diffUv+dSTdy).g)-diff.g)*3.0;
  viewNormal=perturbNormalArb(-v_viewPosition,viewNormal,dHdxy,1.0);
  float t=min(1.,u_pealRatio*u_pealRatio*(1.+v_ratio))*2.;
  float shadow=mix(mix(shadowmask.r,shadowmask.g,linearstep(0.2,1.,t+u_easedMouse.x*0.025)),shadowmask.b,linearstep(1.,1.6,t));
  shadow=pow(shadow,2.+(1.-v_ao*v_ao)*5.*t/2.+u_easedMouse.y*0.1);
  vec3 color=diff*shadow*1.5;
  color=mix(vec3(dot(color,vec3(0.299,0.587,0.114))),color,1.2)*1.35;
  vec3 reflection=reflect(-normalize(v_viewPosition),viewNormal);
  float spec=smoothstep(0.9,1.,dot(reflection,normalize(vec3(0.,v_side*-0.6,0.85)+vec3(u_easedMouse.xy,0.)*0.2)))*diff.g*diff.g*v_ao*v_ao*shadow*10.;
  color=clamp((color+spec)*u_showRatio*u_showRatio,0.,1.)*smoothstep(0.135,0.12,abs(v_localPos.x));
  gl_FragColor=vec4(pow(color,vec3(1./2.2)),min(spec*0.35,1.));
  #include <taaJitteringFrag>
}`;

const textFillVert = `
attribute vec3 position;
uniform vec4 u_rect;
uniform vec2 u_viewportResolution;
uniform vec2 u_size;
varying float v_x;
varying float v_dist;
void main(){
  vec2 pos=position.xy/u_size+.5;
  pos=mix(u_rect.xy,u_rect.xy+u_rect.zw,pos)/u_viewportResolution;
  v_x=pos.x;
  v_dist=position.z;
  gl_Position=vec4(pos*2.-1.,0.,1.0);
}`;

const textFillFrag = `
uniform vec3 u_bgColor;
uniform vec3 u_color;
uniform float u_pealRatio;
uniform float u_pulseRatio;
uniform float u_transitionRatio;
varying float v_x;
varying float v_dist;
#include <linearstep>
void main(){
  vec3 color=u_color*clamp(u_pealRatio*2.-1.+v_x,0.,1.);
  float aaAlpha=linearstep(0.01+fwidth(v_dist),0.,v_dist);
  color=mix(u_bgColor,color,aaAlpha);
  float l=0.5+u_pulseRatio*2.;
  float d=(1.-u_pulseRatio)*(1.+l)-v_x-l;
  float alpha=smoothstep(-l,-0.0001,d)*smoothstep(0.,-0.0001,d)*0.2;
  alpha+=smoothstep(0.,0.4,u_pulseRatio)*smoothstep(1.,.4,u_pulseRatio)*0.2;
  alpha*=smoothstep(0.3,0.1,u_transitionRatio);
  gl_FragColor=vec4(color,alpha*aaAlpha);
}`;

const outlineVert = `
attribute vec3 position;
attribute vec3 OP;
attribute float radius;
attribute float id;
uniform vec4 u_rect;
uniform float u_thickness;
uniform float u_showRatio;
uniform vec2 u_viewportResolution;
uniform vec2 u_size;
varying float v_x;
varying float v_curveu;
varying float v_perimeter;
varying float v_radius;
varying float v_showRatio;
vec4 hash42(vec2 p){
  vec4 p4=fract(vec4(p.xyxy)*vec4(.1031,.1030,.0973,.1099));
  p4+=dot(p4,p4.wzxy+33.33);
  return fract((p4.xxyz+p4.yzzw)*p4.zywx);
}
#include <linearstep>
void main(){
  vec2 pos=mix(OP.xy,position.xy,u_thickness)/u_size+.5;
  pos=mix(u_rect.xy,u_rect.xy+u_rect.zw,pos)/u_viewportResolution;
  v_x=pos.x;
  gl_Position=vec4(pos*2.-1.,0.,1.0);
  v_curveu=position.z;
  v_perimeter=OP.z;
  v_radius=radius;
  vec4 rands=hash42(vec2(id*5.,9.));
  v_showRatio=linearstep(0.,0.7,u_showRatio-rands.x*0.3);
}`;

const outlineFrag = `
uniform float u_time;
uniform float u_showRatio;
uniform float u_hideRatio;
uniform float u_endRatio2;
uniform sampler2D u_screenPaintTexture;
uniform vec2 u_resolution;
uniform vec3 u_color;
uniform float u_pealRatio;
uniform float u_pulseRatio;
varying float v_x;
varying float v_curveu;
varying float v_perimeter;
varying float v_radius;
varying float v_showRatio;
void main(){
  vec2 screenUv=gl_FragCoord.xy/u_resolution;
  vec4 sp=texture2D(u_screenPaintTexture,screenUv);
  float t=mod(u_time/max(0.001,v_perimeter)*0.2-v_curveu,1.);
  float curveAlpha=smoothstep(0.,0.05,t)*smoothstep(0.8,0.5,t);
  float l=0.5+u_pulseRatio*2.;
  float d=(1.-u_pulseRatio)*(1.+l)-v_x-l;
  float pulseAlpha=smoothstep(-l,-0.0001,d)*smoothstep(0.,-0.0001,d)*smoothstep(0.,0.2,u_pulseRatio);
  float alpha=max(pulseAlpha,smoothstep(0.2,0.5,(sp.z+sp.w)*0.5))*curveAlpha*u_hideRatio*(1.-u_endRatio2)*(1.-v_radius)*u_showRatio;
  gl_FragColor=vec4(u_color*clamp(u_pealRatio*2.-1.+v_x,0.,1.),alpha);
}`;

class SustainabilityText {
  rect = new DomGLRect();
  container = new Object3D();
  size = new Vector2(1, 0.150907);
  color = new Color();
  pealRatio = 0;
  pulseRatio = 0;
  transitionRatio = 0;
  private mesh?: Mesh;
  private outlineMesh?: Mesh;

  sharedUniforms = {
    u_rect: { value: this.rect },
    u_size: { value: this.size },
    u_color: { value: new Color() },
    u_thickness: { value: 1 },
    u_showRatio: { value: 1 },
    u_hideRatio: { value: 1 },
    u_endRatio2: { value: 0 },
    u_pealRatio: { value: 0 },
    u_pulseRatio: { value: 0 },
    u_transitionRatio: { value: 0 },
  };

  preInit() {
    properties.loader.add(`${settings.MODEL_PATH}sustainability_text.buf`, {
      onLoad: (g) => {
        this.mesh = new Mesh(
          g as BufferGeometry,
          fboHelper.createRawShaderMaterial({
            uniforms: {
              u_viewportResolution: properties.sharedUniforms.u_viewportResolution,
              u_bgColor: sustainabilityBg.sharedUniforms.u_color,
              ...this.sharedUniforms,
            },
            vertexShader: textFillVert,
            fragmentShader: textFillFrag,
            glslVersion: GLSL3,
            derivatives: true,
            depthTest: false,
            depthWrite: false,
          })
        );
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = -2;
      },
    });
    properties.loader.add(`${settings.MODEL_PATH}sustainability_text_outline.buf`, {
      onLoad: (g) => {
        this.outlineMesh = new Mesh(
          g as BufferGeometry,
          fboHelper.createRawShaderMaterial({
            uniforms: {
              u_viewportResolution: properties.sharedUniforms.u_viewportResolution,
              u_time: properties.sharedUniforms.u_time,
              u_screenPaintTexture: screenPaint.sharedUniforms.u_currPaintTexture,
              u_resolution: properties.sharedUniforms.u_resolution,
              ...this.sharedUniforms,
            },
            vertexShader: outlineVert,
            fragmentShader: outlineFrag,
            blending: CustomBlending,
            blendEquation: AddEquation,
            blendSrc: SrcAlphaFactor,
            blendDst: OneMinusSrcAlphaFactor,
            blendEquationAlpha: AddEquation,
            blendSrcAlpha: OneFactor,
            blendDstAlpha: OneFactor,
            depthTest: false,
            depthWrite: false,
          })
        );
        this.outlineMesh.frustumCulled = false;
        this.outlineMesh.renderOrder = -1;
      },
    });
  }

  init() {
    if (this.mesh) this.container.add(this.mesh);
    if (this.outlineMesh) this.container.add(this.outlineMesh);
  }

  update() {
    if (!this.mesh) return;
    this.sharedUniforms.u_color.value.copy(this.color).convertLinearToSRGB();
    this.sharedUniforms.u_pealRatio.value = this.pealRatio;
    this.sharedUniforms.u_pulseRatio.value = this.pulseRatio;
    this.sharedUniforms.u_transitionRatio.value = this.transitionRatio;
  }
}

export const sustainabilityText = new SustainabilityText();

class SustainabilityBark {
  container = new Object3D();
  animation = 0;
  private texture!: Texture;
  private mesh?: TAAMesh;

  init(showUniform: { value: number }, pealUniform: { value: number }) {
    this.texture = properties.loader.load<Texture>(`${settings.TEXTURE_PATH}sustainability/bark.webp`, {
      type: "texture",
      colorSpace: SRGBColorSpace,
      autoMobile: true,
    }).content;
    properties.loader.load(`${settings.MODEL_PATH}BARK.buf`, {
      autoMobile: true,
      onLoad: (g) => {
        this.mesh = new TAAMesh(
          g as BufferGeometry,
          new ShaderMaterial({
            uniforms: {
              u_texture: { value: this.texture },
              u_showRatio: showUniform,
              u_pealRatio: pealUniform,
              u_easedMouse: { value: input.easedMouseDynamics.default?.value },
            },
            vertexShader: barkVert,
            fragmentShader: barkFrag,
          })
        );
        this.mesh.frustumCulled = false;
        this.container.add(this.mesh);
      },
    });
  }

  update() {
    this.container.visible = this.animation < 2;
  }
}

const bark = new SustainabilityBark();
const camPos = new Vector3(0, 0.333, 0);
const camQuat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
const SUSTAINABILITY_FOV = 2 * Math.atan(((1024 * 41.4214) / 2048) / 2 / 50) * (180 / Math.PI);
const _goboMat = new Matrix4();
const SUSTAINABILITY_PROFILE = new PostProfile({ bloomAmount: 2.5, bloomSelectiveStrength: 1.5 });

class SustainabilityScene {
  container = new Object3D();
  isActive = false;
  animation = 0;
  sharedUniforms = { u_showRatio: { value: 0 }, u_pealRatio: { value: 0 } };

  preInit() {
    sustainabilityBg.preInit(this.sharedUniforms.u_pealRatio);
    this.container.add(sustainabilityBg.container);
    sustainabilityText.preInit();
    this.container.add(sustainabilityText.container);
    this.container.add(bark.container);

    const gCam = new PerspectiveCamera(60, 1, 0.01, 20);
    gCam.position.set(1.27056, 1.04822, 2.05131);
    gCam.quaternion.set(-0.284672, 0.0515004, -0.0734331, 0.95442);
    gCam.updateMatrix();
    gCam.updateMatrixWorld();
    _goboMat.multiplyMatrices(gCam.projectionMatrix, gCam.matrixWorldInverse);
  }

  init() {
    sustainabilityText.init();
    bark.init(this.sharedUniforms.u_showRatio, this.sharedUniforms.u_pealRatio);
  }

  preUpdate(dt: number) {
    const t = this.animation;
    postprocessing.blendProfile(SUSTAINABILITY_PROFILE, math.fit(t, 0, 1, 0, 1));
    if (this.isActive) {
      coaster.isActive = false;
      cameraControls.position.copy(camPos);
      cameraControls.quaternion.copy(camQuat);
      cameraControls.fov = SUSTAINABILITY_FOV;
      gobo.setTexture("gobo_c");
      gobo.setMatrix(_goboMat, 2.2025, 2.82903);
      gobo.opacity = 1;
      gobo.mouseStrength = 0.001;
      this.sharedUniforms.u_showRatio.value = math.fit(t, 0, 1, 0, 1);
      this.sharedUniforms.u_pealRatio.value = math.fit(t, 1, 2, 0, 1);
      sustainabilityText.pealRatio = math.fit(this.sharedUniforms.u_pealRatio.value, 0.3, 1, 0, 1);
      const inPulseWindow = t > 1.7 && t < 2.1;
      if (sustainabilityText.pulseRatio > 0 || inPulseWindow) {
        sustainabilityText.pulseRatio = math.saturate(sustainabilityText.pulseRatio + dt * 0.5);
      }
      if (!inPulseWindow || sustainabilityText.pulseRatio >= 1) sustainabilityText.pulseRatio = 0;
      if (t < 2) {
        cameraControls.viewOffsetY = 0;
        cameraControls.zoom = 1;
      }
      bark.animation = t;
    } else {
      sustainabilityText.pulseRatio = 0;
    }
  }

  update() {
    this.container.visible = this.isActive;
    if (!this.isActive) return;
    sustainabilityBg.update();
    sustainabilityText.update();
    bark.update();
  }
}

export const sustainabilityScene = new SustainabilityScene();
