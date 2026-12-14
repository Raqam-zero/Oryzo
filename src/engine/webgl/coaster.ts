import {
  BufferGeometry,
  Color,
  LinearMipMapLinearFilter,
  Matrix2,
  Matrix4,
  Object3D,
  RepeatWrapping,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from "three";
import { ease } from "../core/ease";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { settings } from "../core/settings";
import { bg } from "./bg";
import { blueNoise } from "./blueNoise";
import { cameraControls, ClippingMesh } from "./cameraControls";
import { coasterText } from "./coasterText";
import { fboHelper } from "./fboHelper";
import { gobo } from "./gobo";
import { heroScene } from "./heroScene";
import { postprocessing } from "./postprocessing";
import { TAAMesh } from "./taaCamera";
import { textureHelper } from "./textureHelper";
import { thermodynamicOverlay } from "./thermodynamicOverlay";

const coasterVert = `
attribute float Cd;
varying vec3 v_viewNormal;
varying vec2 v_uv;
varying vec3 v_modelPosition;
varying vec3 v_modelNormal;
varying vec3 v_worldPosition;
varying vec3 v_viewPosition;
varying float v_ao;
#include <taaJitteringVert>
#ifdef USE_ZOOM
uniform float u_zoom;
uniform vec2 u_zoomCenter;
#endif
void main(){
  vec3 pos=position;
  vec3 nor=normal;
  vec4 viewPosition=modelViewMatrix*vec4(pos,1.0);
  getTAAPositions(pos,gl_Position,v_currentFramePosition,v_previousFramePosition);
  #ifdef USE_ZOOM
  gl_Position.xyz/=gl_Position.w;
  gl_Position.xy=(gl_Position.xy-u_zoomCenter)*u_zoom+u_zoomCenter;
  gl_Position.xyz*=gl_Position.w;
  #endif
  v_viewNormal=normalMatrix*nor;
  v_uv=uv*3.;
  v_modelPosition=position;
  v_worldPosition=(modelMatrix*vec4(pos,1.0)).xyz;
  v_viewPosition=-viewPosition.xyz;
  v_modelNormal=normal;
  v_ao=Cd;
}`;

const coasterFrag = `
#include <linearstep>
#include <textureBicubic>
varying vec3 v_viewNormal;
varying vec2 v_uv;
varying vec3 v_modelPosition;
varying vec3 v_worldPosition;
varying vec3 v_viewPosition;
varying float v_ao;
uniform sampler2D u_texture;
uniform sampler2D u_envTexture;
uniform sampler2D u_brdfLut;
uniform vec3 u_localLightPosition;
uniform vec2 u_textureSize;
uniform sampler2D u_goboTexture;
uniform mat4 u_goboMatrix;
uniform float u_goboOpacity;
uniform vec4 u_goboParams;
#include <getGoboBlurRatio>
uniform sampler2D u_imgBasedTexture;
uniform float u_imgBasedOpacity;
uniform mat4 u_imgBasedMVP;
uniform float u_highlightRatio;
uniform float u_condomSceneRatio;
uniform float u_wearableBlendingRatio;
uniform float u_extraBumpScale;
uniform sampler2D u_lmsTexture;
uniform float u_time;
uniform float u_heroRatio;
float dot2(vec2 v){return dot(v,v);}
float sdCappedCone(vec2 q,float h,float r1,float r2){
  vec2 k1=vec2(r2,h),k2=vec2(r2-r1,2.0*h);
  vec2 ca=vec2(q.x-min(q.x,(q.y<0.0)?r1:r2),abs(q.y)-h);
  vec2 cb=q-k1+k2*clamp(dot(k1-q,k2)/dot2(k2),0.0,1.0);
  float s=(cb.x<0.0&&ca.y<0.0)?-1.0:1.0;
  return s*sqrt(min(dot2(ca),dot2(cb)));
}
float opUnion(float d1,float d2){return min(d1,d2);}
float opSubtraction(float d1,float d2){return max(-d1,d2);}
float map(in vec3 pos){
  vec2 q=vec2(length(pos.xz),pos.y);
  float c1=sdCappedCone(q+vec2(0.,-.0102),.007,.0412,.0446);
  float c2=sdCappedCone(q+vec2(0.,-.0016),.0015,.0385,.039);
  float c3=sdCappedCone(q+vec2(0.,-.0155),.008,.038,.0395);
  return opSubtraction(c3,opUnion(c1,c2));
}
float calcSoftshadow(in vec3 ro,in vec3 rd,float mint,float maxt,float w){
  float res=1.0,t=mint;
  for(int i=0;i<16&&t<maxt;i++){
    float h=map(ro+t*rd);
    res=min(res,h/(w*t));
    t+=clamp(h,0.0001,0.1);
    if(res<-1.||t>maxt)break;
  }
  res=max(res,-1.);
  res=0.25*(1.+res)*(1.+res)*(2.0-res);
  return res*res*(3.0-2.0*res);
}
#include <getBlueNoise>
#include <sampleBlur>
#include <taaJitteringFragPars>
#include <perturbNormalArb>
#include <cart2Polar>
vec3 RRTAndODTFit(vec3 v){
  vec3 a=v*(v+0.0245786)-0.000090537;
  vec3 b=v*(0.983729*v+0.4329510)+0.238081;
  return a/b;
}
#include <aces>
void main(){
  vec3 blueNoise=getBlueNoise(gl_FragCoord.xy);
  vec4 map=textureBicubic(u_texture,v_uv,u_textureSize);
  vec3 albedo=pow(map.rgb,vec3(mix(2.0,1.85,u_heroRatio)));
  vec3 viewNormal=normalize(v_viewNormal);
  float bumpScale=1.0+0.5*max(u_highlightRatio,u_condomSceneRatio)+u_extraBumpScale;
  vec2 dSTdx=dFdx(v_uv),dSTdy=dFdy(v_uv);
  vec2 dHdxy=(vec2(textureBicubic(u_texture,v_uv+dSTdx,u_textureSize).w,textureBicubic(u_texture,v_uv+dSTdy,u_textureSize).w)-map.w)*bumpScale;
  viewNormal=perturbNormalArb(-v_viewPosition,viewNormal,dHdxy,1.0);
  vec3 N=normalize((vec4(viewNormal,0.)*viewMatrix).xyz);
  vec3 V=normalize(cameraPosition-v_worldPosition);
  vec3 reflection=normalize(reflect(-V,N));
  float NdV=clamp(abs(dot(N,V)),0.001,1.0);
  vec3 f0=vec3(0.04);
  vec3 diffuseColor=albedo*(vec3(1.0)-f0);
  vec3 brdf=texture2D(u_brdfLut,vec2(NdV,1.0)).rgb;
  vec3 diffuseLight=texture2D(u_envTexture,cart2Polar(N)).rgb;
  vec3 specularLight=texture2D(u_envTexture,cart2Polar(reflection)).rgb;
  float shadow=calcSoftshadow(v_modelPosition,normalize(u_localLightPosition),0.00001,0.08,mix(1.0,0.5,max(u_highlightRatio,u_condomSceneRatio)));
  vec3 appleColor=mix(vec3(1.0),0.5+texture2D(u_lmsTexture,4.0*v_modelPosition.xy+blueNoise.xy*0.5-u_time).rgb*0.5,u_highlightRatio);
  vec3 appleColor0=texture2D(u_lmsTexture,2.0*v_modelPosition.zy+blueNoise.xy*0.5-u_time).rgb;
  vec3 appleColor1=texture2D(u_lmsTexture,2.0*v_modelPosition.zy+blueNoise.xy*0.5+u_time).rgb;
  vec3 color=appleColor*(diffuseColor*diffuseLight+specularLight*(f0*brdf.x+brdf.y));
  vec3 hPos=100.0*vec3(0.8,-0.9,-0.05);
  color+=appleColor0*4.0*u_highlightRatio*albedo*max(0.0,dot(N,normalize(hPos-v_worldPosition)));
  hPos=100.0*vec3(-0.7,-0.5,-0.2);
  color+=appleColor1*4.0*u_highlightRatio*albedo*max(0.0,dot(N,normalize(hPos-v_worldPosition)));
  float gobo=1.0;
  vec4 goboNdc=u_goboMatrix*vec4(v_worldPosition,1.);
  goboNdc/=goboNdc.w;
  vec2 goboUv=goboNdc.xy*0.5+0.5;
  if(u_goboOpacity>0.&&goboUv.x>=0.0&&goboUv.x<=1.0&&goboUv.y>=0.0&&goboUv.y<=1.0){
    gobo=mix(1.0,sampleBlur(u_goboTexture,goboUv,vec2(1./512.),getGoboBlurRatio(goboNdc.z,u_goboParams)*2.,blueNoise.z).r,u_goboOpacity);
  }
  shadow=mix(shadow,0.6+0.4*shadow,u_heroRatio);
  color*=shadow*shadow*(0.5+0.3*gobo+0.2*v_ao);
  color*=mix(1.0,0.75,u_heroRatio);
  color+=mix(0.05,0.1,u_heroRatio)*albedo+albedo*0.4*u_condomSceneRatio;
  vec3 wearableColor=4.0*pow(map.rgb,vec3(3.0-0.5*v_ao))*(0.05+0.95*smoothstep(0.0,0.3,shadow*shadow));
  color=mix(color,wearableColor,u_wearableBlendingRatio);
  gl_FragColor.rgb=pow(aces(color),vec3(1./2.2));
  gl_FragColor.a=0.;
  #include <taaJitteringFrag>
}`;

const coasterEncryptionFrag = `
varying vec3 v_viewNormal;
varying vec2 v_uv;
varying vec3 v_modelPosition;
varying vec3 v_worldPosition;
varying vec3 v_viewPosition;
varying float v_ao;
uniform sampler2D u_texture;
uniform sampler2D u_envTexture;
uniform sampler2D u_brdfLut;
uniform vec3 u_giColor;
uniform float u_zoomRatio;
uniform vec3 u_lightPosition;
uniform float u_coffeeShadowStrength;
uniform mat2 u_randomFlipRot;
uniform mat4 modelMatrix;
uniform mat4 u_coffeeInvMatrix;
uniform sampler2D u_textMap;
uniform vec2 u_textSize;
uniform float u_textOpacity;
uniform vec2 u_resolution;
uniform vec2 u_textureSize;
float opUnion(float d1,float d2){return min(d1,d2);}
float opSubtraction(float d1,float d2){return max(-d1,d2);}
#include <sdCappedCone>
float map(in vec3 worldPos){
  mat4 invModelMatrix=inverse(modelMatrix);
  vec3 objSpacePos=(invModelMatrix*vec4(worldPos,1.0)).xyz;
  float cTop=sdCappedCone(objSpacePos,vec3(0.,0.003,0.),vec3(0.,0.0175,0.),0.0415,0.045);
  float cBottom=sdCappedCone(objSpacePos,vec3(0.,0.0,0.),vec3(0.,0.003,0.),0.03912,0.0397);
  float cInnerTop=sdCappedCone(objSpacePos,vec3(0.,0.008,0.),vec3(0.,0.01,0.),0.0325,0.0355);
  float cInnerBottom=sdCappedCone(objSpacePos,vec3(0.,0.01,0.),vec3(0.,0.0175,0.),0.0355,0.039);
  float coasterSDF=opSubtraction(opUnion(cInnerTop,cInnerBottom),opUnion(cTop,cBottom));
  vec3 coffeeObjSpacePos=(u_coffeeInvMatrix*vec4(worldPos,1.0)).xyz;
  float coffeeSDF=sdCappedCone(coffeeObjSpacePos,vec3(0.,0.,0.),vec3(0.,0.10891598463058472,0.),0.029881315305829048,0.04465631768107414);
  return opUnion(coffeeSDF,coasterSDF);
}
float calcSoftshadow(in vec3 ro,in vec3 rd,float mint,float maxt,float w){
  float res=1.0,t=mint;
  for(int i=0;i<32&&t<maxt;i++){
    float h=map(ro+t*rd);
    res=min(res,h/(w*t));
    t+=clamp(h,0.0005,0.1);
    if(res<-1.||t>maxt)break;
  }
  res=max(res,-1.);
  res=0.25*(1.+res)*(1.+res)*(2.0-res);
  return res*res*(3.0-2.0*res);
}
#include <getBlueNoise>
#include <taaJitteringFragPars>
#include <textureBicubic>
#include <tonemapping_pars_fragment>
#include <thermodynamicPars>
#include <perturbNormalArb>
#include <cart2Polar>
vec3 getTextBumpAlpha(){
  vec3 pos=v_modelPosition;
  pos.xz=u_randomFlipRot*pos.xz;
  vec2 bottomUv=(pos.xz+0.03912)/(2.0*0.03912);
  vec2 textAspectRatio=vec2(u_textSize.x/u_textSize.y,1.0);
  bottomUv=(bottomUv-0.5)*1.2*textAspectRatio+0.5;
  bottomUv=bottomUv.yx;
  bottomUv.x=1.0-bottomUv.x;
  float bottomMask=1.0-step(0.0,pos.y);
  return bottomMask*texture2D(u_textMap,bottomUv).rgb;
}
float blendColorBurn(float b,float s){return(s==0.0)?s:max((1.0-((1.0-b)/s)),0.0);}
vec3 blendColorBurn(vec3 b,vec3 s,float o){
  vec3 r=vec3(blendColorBurn(b.r,s.r),blendColorBurn(b.g,s.g),blendColorBurn(b.b,s.b));
  return r*o+b*(1.0-o);
}
void main(){
  vec2 uv=v_uv;
  vec3 textBumpAlpha=u_textOpacity*getTextBumpAlpha();
  vec2 textBump=textBumpAlpha.xy;
  float textAlpha=textBumpAlpha.z;
  vec4 map=textureBicubic(u_texture,uv,u_textureSize);
  vec3 albedo=pow(map.rgb,vec3(mix(1.8,1.7,u_zoomRatio)));
  albedo=mix(albedo,0.25*blendColorBurn(albedo,vec3(0.25),textAlpha),0.85*textAlpha);
  vec3 giColor=pow(u_giColor,vec3(2.2));
  vec3 viewNormal=normalize(v_viewNormal);
  float bumpScale=mix(3.0,5.0,smoothstep(0.0,0.5,u_zoomRatio));
  vec2 dSTdx=dFdx(uv),dSTdy=dFdy(uv);
  vec2 dHdxy=(vec2(textureBicubic(u_texture,uv+dSTdx,u_textureSize).w,textureBicubic(u_texture,uv+dSTdy,u_textureSize).w)-map.w)*bumpScale-4.0*textBump*textAlpha;
  viewNormal=perturbNormalArb(-v_viewPosition,viewNormal,dHdxy,1.0);
  vec3 N=normalize((vec4(viewNormal,0.)*viewMatrix).xyz);
  vec3 V=normalize(cameraPosition-v_worldPosition);
  vec3 reflection=normalize(reflect(-V,N));
  vec3 L=normalize(u_lightPosition-v_worldPosition);
  float NdV=clamp(abs(dot(N,V)),0.001,1.0),NdL=max(0.,dot(N,L));
  vec3 f0=vec3(0.04);
  vec3 brdf=texture2D(u_brdfLut,vec2(NdV,1.0*(1.0-0.25*textAlpha))).rgb;
  vec3 indirectLight=albedo*(vec3(1.0)-f0)*texture2D(u_envTexture,cart2Polar(N)).rgb+texture2D(u_envTexture,cart2Polar(reflection)).rgb*(f0*brdf.x+brdf.y);
  float shadow=mix(calcSoftshadow(v_worldPosition,L,0.0015,0.08,0.5),1.0,u_thermalRatio);
  vec3 encryptionColor=albedo*3.5*(0.1+0.9*NdL)*(0.8+0.2*v_ao);
  encryptionColor+=giColor*albedo*4.0*step(0.04,length(v_modelPosition.xz))*(0.1+smoothstep(0.014,-0.004,v_worldPosition.y));
  encryptionColor*=0.3+0.7*shadow*shadow;
  vec3 featureColor=(albedo*NdL+0.5*indirectLight)*(0.5+0.5*shadow*shadow)*(0.75+0.25*v_ao)*0.75+0.1*albedo;
  vec3 color=mix(featureColor,encryptionColor,u_zoomRatio);
  float luma=dot(albedo,vec3(0.2126,0.7152,0.0722));
  vec3 thermalGradient=pow(0.1+texture2D(u_thermalTexture,vec2(0.5*luma+0.9*(1.0-v_ao)*(0.1+0.9*smoothstep(0.005,0.008,v_modelPosition.y)),0.5)).rgb,vec3(2.2));
  color=mix(color,thermalGradient,getThermalFadeStep(u_resolution));
  gl_FragColor=vec4(pow(ACESFilmicToneMapping(color),vec3(1./2.2)),0.);
  #include <taaJitteringFrag>
}`;

const coasterStackFrag = `
#include <linearstep>
#include <textureBicubic>
varying vec3 v_viewNormal;
varying vec2 v_uv;
varying vec3 v_modelPosition;
varying vec3 v_worldPosition;
varying vec3 v_viewPosition;
varying float v_ao;
uniform vec2 u_resolution;
uniform float u_opacity;
uniform vec2 u_textureSize;
uniform vec3 u_lightPosition;
uniform vec3 u_localLightPosition;
uniform vec3 u_extraLightPosition1;
uniform vec3 u_extraLightPosition2;
uniform sampler2D u_texture;
uniform sampler2D u_imgBasedTexture;
uniform float u_imgBasedOpacity;
uniform mat4 u_imgBasedMVP;
uniform float u_neighboorTopAo;
uniform float u_neighboorBottomAo;
uniform float u_blendEnvToLights;
uniform float u_blendEnvRatio;
uniform float u_haloIntensity;
float dot2(vec2 v){return dot(v,v);}
float sdCappedCone(vec2 q,float h,float r1,float r2){
  vec2 k1=vec2(r2,h),k2=vec2(r2-r1,2.0*h);
  vec2 ca=vec2(q.x-min(q.x,(q.y<0.0)?r1:r2),abs(q.y)-h);
  vec2 cb=q-k1+k2*clamp(dot(k1-q,k2)/dot2(k2),0.0,1.0);
  float s=(cb.x<0.0&&ca.y<0.0)?-1.0:1.0;
  return s*sqrt(min(dot2(ca),dot2(cb)));
}
float map(in vec3 pos){
  vec2 q=vec2(length(pos.xz),pos.y);
  float c1=sdCappedCone(q+vec2(0.,-.0102),.007,.0412,.0446);
  float c2=sdCappedCone(q+vec2(0.,-.0016),.0015,.0385,.039);
  float c3=sdCappedCone(q+vec2(0.,-.0155),.008,.038,.0395);
  return max(-c3,min(c1,c2));
}
float calcSoftshadow(in vec3 ro,in vec3 rd,float mint,float maxt,float w){
  float res=1.0,t=mint;
  for(int i=0;i<16&&t<maxt;i++){
    float h=map(ro+t*rd);
    res=min(res,h/(w*t));
    t+=clamp(h,0.0001,0.1);
    if(res<-1.||t>maxt)break;
  }
  res=max(res,-1.);
  res=0.25*(1.+res)*(1.+res)*(2.0-res);
  return res*res*(3.0-2.0*res);
}
#include <getBlueNoise>
#include <taaJitteringFragPars>
#include <getBgColor>
#include <perturbNormalArb>
vec3 RRTAndODTFit(vec3 v){
  vec3 a=v*(v+0.0245786)-0.000090537;
  vec3 b=v*(0.983729*v+0.4329510)+0.238081;
  return a/b;
}
#include <aces>
void main(){
  vec3 blueNoise=getBlueNoise(gl_FragCoord.xy);
  vec4 map=textureBicubic(u_texture,v_uv,u_textureSize);
  vec3 albedo=pow(map.rgb,vec3(mix(2.2,1.8,u_blendEnvToLights)));
  vec3 viewNormal=normalize(v_viewNormal);
  vec2 dSTdx=dFdx(v_uv),dSTdy=dFdy(v_uv);
  vec2 dHdxy=(vec2(textureBicubic(u_texture,v_uv+dSTdx,u_textureSize).w,textureBicubic(u_texture,v_uv+dSTdy,u_textureSize).w)-map.w)*1.5;
  viewNormal=perturbNormalArb(-v_viewPosition,viewNormal,dHdxy,1.0);
  vec3 N=normalize((vec4(viewNormal,0.)*viewMatrix).xyz);
  vec3 L0=normalize(u_lightPosition-v_worldPosition);
  vec3 L1=normalize(u_extraLightPosition1-v_worldPosition);
  vec3 L2=normalize(u_extraLightPosition2-v_worldPosition);
  float NdL0=max(0.,dot(N,L0)),NdL1=max(0.,dot(N,L1)),NdL2=max(0.,dot(N,L2));
  float shadow=calcSoftshadow(v_modelPosition,normalize(u_localLightPosition),0.00001,0.08,0.5+u_blendEnvToLights*0.5);
  vec3 lightColor=0.8*albedo+8.0*(0.06+albedo)*NdL0*NdL0+step(0.039,length(v_modelPosition.xz))*mix(50.0,100.0,u_blendEnvRatio)*(mix(0.05,0.1,u_blendEnvRatio)+albedo)*NdL1*NdL1;
  lightColor+=1.25*(0.05+albedo)*NdL2+0.3*albedo*albedo*NdL2+(1.0-step(0.039,length(v_modelPosition.xz)))*1.5*albedo*albedo*(1.0-shadow*shadow);
  lightColor*=(0.2+0.8*shadow*shadow)*mix(0.45+0.55*shadow*shadow,1.0,smoothstep(0.032,0.034,length(v_modelPosition.xz)))*(0.7+0.3*v_ao);
  vec3 color=aces(0.8*lightColor*(1.0-0.75*u_haloIntensity));
  vec4 imgBasedPos4=u_imgBasedMVP*vec4(v_modelPosition,1.0);
  color=mix(color,texture2D(u_imgBasedTexture,imgBasedPos4.xy/imgBasedPos4.w).rgb,u_imgBasedOpacity);
  color*=mix(1.0,pow(smoothstep(0.02,0.016,v_modelPosition.y),2.0),u_neighboorTopAo);
  color*=mix(1.0,pow(smoothstep(0.0,0.006,v_modelPosition.y),2.0),u_neighboorBottomAo);
  color=mix(getBgColor(blueNoise.z),color,u_opacity);
  gl_FragColor=vec4(pow(color,vec3(1./2.2)),0.);
  #include <taaJitteringFrag>
}`;

const coasterBlendFrag = `
uniform sampler2D u_texture1;
uniform sampler2D u_texture2;
uniform float u_blendRatio;
varying vec2 v_uv;
void main(){
  gl_FragColor=mix(texture2D(u_texture1,v_uv),texture2D(u_texture2,v_uv),u_blendRatio);
}`;

const _m = new Matrix4();
const _v0 = new Vector3();

class CoasterController {
  container = new Object3D();
  innerContainer = new Object3D();
  position = new Vector3();
  lightPosition = new Vector3(0, 0, 0);
  localLightPosition = new Vector3(0, 0, 0);
  envCombineRT!: WebGLRenderTarget;
  blendMaterial!: ReturnType<typeof fboHelper.createRawShaderMaterial>;
  envBlendRatio = 0;
  envTexture1Uniform: { value: Texture | null } = { value: null };
  envTexture2Uniform: { value: Texture | null } = { value: null };
  imgBasedOpacity = 0;
  imgBasedTexture: Texture | null = null;
  imgBasedMVP = new Matrix4();
  wearableBlendingRatio = 0;

  coasterGeometry!: BufferGeometry;
  materialDefault!: ShaderMaterial;
  materialEncryption!: ShaderMaterial;
  materialStack!: ShaderMaterial;
  mesh!: TAAMesh & ClippingMesh;
  meshPro!: TAAMesh;
  meshProMax!: TAAMesh;

  isActive = false;
  areStackMeshesActive = false;
  isFeatureEncryptionSectionActive = false;
  featureSectionRatio = 0;
  coffeeShadowStrength = 0;
  encryptionSectionTopToFrontRatio = 0;
  encryptionSectionZoomRatio = 0;
  coffeeInvMatrix = new Matrix4();
  stackBlendToImageRatio = 0;
  oryzoProRatio = 0;
  oryzoProMaxRatio = 0;
  extraBumpScale = 0;
  handSectionHighlightRatio = 0;
  condomSceneRatio = 0;
  haloRatio = 0;

  private _coffeeMatrixWorldProvider?: () => Matrix4 | undefined;
  private _prevBlend = -1;
  private _prevU1: unknown;
  private _prevU2: unknown;

  sharedUniforms = {
    u_texture: { value: null as Texture | null },
    u_envTexture: { value: null as Texture | null },
    u_localLightPosition: { value: this.localLightPosition },
    u_resolution: properties.sharedUniforms.u_resolution,
    u_position: { value: this.position },
    u_imgBasedOpacity: { value: 0 },
    u_imgBasedTexture: { value: null as Texture | null },
    u_imgBasedMVP: { value: this.imgBasedMVP },
    u_coffeeShadowStrength: { value: 0 },
    u_condomSceneRatio: { value: 0 },
    u_extraBumpScale: { value: 0 },
    u_textureSize: { value: new Vector2(1024, 1024) },
    u_zoom: { value: 1 },
    u_zoomCenter: { value: new Vector2() },
    u_randomFlipRot: { value: new Matrix2() },
  };

  stackedSharedUniforms = {
    u_lightPosition: { value: this.lightPosition },
    u_extraLightPosition1: { value: new Vector3(1, -0.1, -0.75) },
    u_extraLightPosition2: { value: new Vector3(0, 1, 0) },
    u_blendEnvRatio: { value: 0 },
    u_haloIntensity: { value: 0 },
    u_blendEnvToLights: { value: 0 },
  };

  bindCoffeeMatrix(fn: () => Matrix4 | undefined) {
    this._coffeeMatrixWorldProvider = fn;
  }

  preInit() {
    this.container.add(this.innerContainer);
    this.sharedUniforms.u_texture.value = textureHelper.loadRGBATexture(
      `${settings.TEXTURE_PATH}coaster/DIFF.webp`,
      `${settings.TEXTURE_PATH}coaster/HEIGHT.webp`,
      { minFilter: LinearMipMapLinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, autoMobile: true }
    );
    this.envCombineRT = fboHelper.createRenderTarget(128, 64, false, true);
    this.blendMaterial = fboHelper.createRawShaderMaterial({
      uniforms: { u_texture1: { value: null }, u_texture2: { value: null }, u_blendRatio: { value: 0 } },
      fragmentShader: coasterBlendFrag,
    });
    properties.loader.add(`${settings.MODEL_PATH}coaster.buf`, {
      onLoad: (g) => {
        this.coasterGeometry = g as BufferGeometry;
        this.coasterGeometry.computeBoundingBox();
      },
    });
    coasterText.preInit();
  }

  init() {
    this.materialDefault = new ShaderMaterial({
      vertexShader: coasterVert,
      fragmentShader: coasterFrag,
      uniforms: {
        u_heroRatio: heroScene.sharedUniforms.u_activeRatio,
        u_highlightRatio: { value: 0 },
        u_brdfLut: properties.sharedUniforms.u_brdfLut,
        u_wearableBlendingRatio: { value: 0 },
        u_lmsTexture: { value: postprocessing.appleEfx.lmsTexture },
        u_time: properties.sharedUniforms.u_time,
        ...this.sharedUniforms,
        ...blueNoise.sharedUniforms,
        ...gobo.sharedUniforms,
      },
      defines: { BLUR_SAMPLE: 6, USE_ZOOM: 1 },
    });

    this.materialEncryption = new ShaderMaterial({
      vertexShader: coasterVert,
      fragmentShader: coasterEncryptionFrag,
      uniforms: {
        u_giColor: { value: new Color("#69987c") },
        u_lightPosition: { value: new Vector3(-100, 50, 40) },
        u_zoomRatio: { value: 0 },
        u_coffeeInvMatrix: { value: this.coffeeInvMatrix },
        u_brdfLut: properties.sharedUniforms.u_brdfLut,
        u_textMap: coasterText.sharedUniforms.u_map,
        u_textSize: coasterText.sharedUniforms.u_resolution,
        u_textOpacity: { value: 0 },
        ...this.sharedUniforms,
        ...blueNoise.sharedUniforms,
        ...thermodynamicOverlay.sharedUniforms,
      },
    });

    this.materialStack = this._getMaterialStack();
    this.mesh = new TAAMesh(this.coasterGeometry, [
      this.materialDefault,
      this.materialEncryption,
      this.materialStack,
    ]) as unknown as TAAMesh & ClippingMesh;
    this.meshPro = new TAAMesh(this.coasterGeometry, this._getMaterialStack());
    this.meshProMax = new TAAMesh(this.coasterGeometry, this._getMaterialStack());

    cameraControls.initClippingMesh(this.mesh);
    this.innerContainer.add(this.mesh, this.meshPro, this.meshProMax);
    coasterText.init();
  }

  private _getMaterialStack() {
    return new ShaderMaterial({
      vertexShader: coasterVert,
      fragmentShader: coasterStackFrag,
      uniforms: {
        u_opacity: { value: 1 },
        u_neighboorTopAo: { value: 0 },
        u_neighboorBottomAo: { value: 0 },
        ...this.sharedUniforms,
        ...this.stackedSharedUniforms,
        ...bg.sharedUniforms,
        ...blueNoise.sharedUniforms,
      },
    });
  }

  resetTransform() {
    this.isActive = false;
    this.container.position.set(0, 0, 0);
    this.container.quaternion.set(0, 0, 0, 1);
    this.container.scale.set(1, 1, 1);
    this.innerContainer.position.set(0, 0, 0);
    this.innerContainer.quaternion.set(0, 0, 0, 1);
    this.innerContainer.scale.set(1, 1, 1);
    if (this.mesh) {
      this.mesh.position.set(0, 0, 0);
      this.mesh.quaternion.set(0, 0, 0, 1);
      this.meshPro.position.set(0, 0, 0);
      this.meshPro.quaternion.set(0, 0, 0, 1);
      this.meshProMax.position.set(0, 0, 0);
      this.meshProMax.quaternion.set(0, 0, 0, 1);
    }
    this.imgBasedOpacity = 0;
    this.imgBasedTexture = textureHelper.transparentTexture;
    this.imgBasedMVP.identity();
  }

  updateEncryptionText(text: string) {
    coasterText.updateText(text);
  }

  update() {
    if (!properties.hasInitialized || !this.mesh) return;
    this.mesh.material = this.isFeatureEncryptionSectionActive
      ? this.materialEncryption
      : this.materialDefault;
    if (this.areStackMeshesActive) this.mesh.material = this.materialStack;

    this.sharedUniforms.u_extraBumpScale.value = this.extraBumpScale;
    this.materialDefault.uniforms.u_highlightRatio.value = this.handSectionHighlightRatio;
    this.materialDefault.uniforms.u_wearableBlendingRatio.value = this.wearableBlendingRatio;
    (this.materialEncryption.uniforms.u_lightPosition.value as Vector3).copy(this.lightPosition);
    this.materialEncryption.uniforms.u_zoomRatio.value = math.fit(
      this.encryptionSectionZoomRatio,
      0,
      0.4,
      0,
      1
    );
    this.sharedUniforms.u_coffeeShadowStrength.value = this.coffeeShadowStrength;
    this.sharedUniforms.u_imgBasedOpacity.value = this.imgBasedOpacity;
    this.sharedUniforms.u_imgBasedTexture.value = this.imgBasedTexture;
    this.sharedUniforms.u_condomSceneRatio.value = this.condomSceneRatio;
    this.container.visible = this.isActive;

    const blend = this.envBlendRatio;
    if (
      this._prevBlend !== blend ||
      this.envTexture1Uniform !== this._prevU1 ||
      this.envTexture2Uniform !== this._prevU2
    ) {
      this.blendMaterial.uniforms.u_texture1 = this.envTexture1Uniform;
      this.blendMaterial.uniforms.u_texture2 = this.envTexture2Uniform;
      this.blendMaterial.uniforms.u_blendRatio.value = blend;
      fboHelper.render(this.blendMaterial, this.envCombineRT);
      this._prevU1 = this.envTexture1Uniform;
      this._prevU2 = this.envTexture2Uniform;
      this._prevBlend = blend;
    }

    this.sharedUniforms.u_envTexture.value = this.envCombineRT.texture;
    this.container.updateMatrixWorld(true);
    this.position.setFromMatrixPosition(this.innerContainer.matrixWorld);
    _m.copy(this.innerContainer.matrixWorld).invert();
    this.localLightPosition.copy(this.lightPosition).applyMatrix4(_m);

    const coffeeWorld = this._coffeeMatrixWorldProvider?.();
    if (coffeeWorld) this.coffeeInvMatrix.copy(coffeeWorld).invert();

    if (properties.camera) {
      _v0.set(0, 0, 0).applyMatrix4(this.innerContainer.matrixWorld).project(properties.camera);
      this.sharedUniforms.u_zoomCenter.value.set(_v0.x, _v0.y);
    }

    const pro = ease.quartInOut(this.oryzoProRatio);
    const proInv = ease.quartInOut(1 - this.oryzoProRatio);
    const max = ease.quartInOut(this.oryzoProMaxRatio);
    const maxInv = ease.quartInOut(1 - this.oryzoProMaxRatio);
    const stepY = 0.016;
    const gap = 0.005;
    this.mesh.position.y += 0.35 * stepY * (pro + max);

    this.meshPro.visible = false;
    this.meshProMax.visible = false;
    if (this.areStackMeshesActive) {
      this.meshPro.position.copy(this.mesh.position);
      this.meshPro.position.y -= stepY;
      this.meshProMax.position.copy(this.mesh.position);
      this.meshProMax.position.y -= 2 * stepY;

      this.meshPro.visible = this.oryzoProRatio > 0;
      this.meshPro.position.y -= proInv * gap;
      (this.meshPro.material as ShaderMaterial).uniforms.u_opacity.value = pro;
      (this.mesh.material as ShaderMaterial).uniforms.u_neighboorBottomAo.value = pro;
      (this.meshPro.material as ShaderMaterial).uniforms.u_neighboorTopAo.value = pro;

      this.meshProMax.visible = this.oryzoProMaxRatio > 0;
      this.meshProMax.position.y -= maxInv * gap;
      (this.meshProMax.material as ShaderMaterial).uniforms.u_opacity.value = max;
      (this.meshPro.material as ShaderMaterial).uniforms.u_neighboorBottomAo.value = max;
      (this.meshProMax.material as ShaderMaterial).uniforms.u_neighboorTopAo.value = max;
    }

    this.materialEncryption.uniforms.u_textOpacity.value = this.isFeatureEncryptionSectionActive
      ? 1
      : 0;
  }
}

export const coaster = new CoasterController();
