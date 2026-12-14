import {
  AddEquation,
  BufferGeometry,
  CustomBlending,
  Euler,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  NearestFilter,
  Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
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
import { math } from "../core/math";
import { properties } from "../core/properties";
import { settings } from "../core/settings";
import { MinSignal } from "../core/signal";
import { bg } from "./bg";
import { blueNoise } from "./blueNoise";
import { cameraControls, ClippingMesh } from "./cameraControls";
import { coaster } from "./coaster";
import { fboHelper } from "./fboHelper";
import { gobo } from "./gobo";
import { postprocessing } from "./postprocessing";
import { FrameAnimation, Splats } from "./splats";
import { PostProfile, TAAMesh } from "./taaCamera";
import { tableGrip } from "./tableGrip";
import { textureHelper } from "./textureHelper";
import { thermodynamicOverlay } from "./thermodynamicOverlay";
import { WEARABLE_INNER_ROTATION, WEARABLE_INNER_SCALE, wearableRise, wearableScene } from "./wearableScene";

const coffeeVert = `
#ifdef IS_COVER
attribute float Cd;
varying float v_ao;
#else
varying vec2 v_uv;
#ifdef IS_LABEL
varying vec2 v_labelUv;
#endif
#endif
varying vec3 v_viewNormal;
varying vec3 v_modelPosition;
varying vec3 v_worldPosition;
varying vec3 v_viewPosition;
#include <taaJitteringVert>
void main(){
  vec3 pos=position;
  vec4 viewPosition=modelViewMatrix*vec4(pos,1.0);
  getTAAPositions(pos,gl_Position,v_currentFramePosition,v_previousFramePosition);
  v_viewNormal=normalMatrix*normal;
  v_modelPosition=position;
  v_worldPosition=(modelMatrix*vec4(pos,1.0)).xyz;
  v_viewPosition=-viewPosition.xyz;
  #ifdef IS_COVER
  v_ao=Cd;
  #else
  v_uv=uv*vec2(.5,1.);
  #ifdef IS_LABEL
  v_uv.x+=.5;
  v_labelUv=uv*vec2(2.,1.);
  #endif
  #endif
}`;

const coverFrag = `
varying vec3 v_viewNormal;
varying vec3 v_modelPosition;
varying vec3 v_worldPosition;
uniform sampler2D u_specTexture;
uniform sampler2D u_brdfLut;
uniform vec3 u_smokePosition;
uniform vec2 u_bboxY;
uniform float u_alphaMultiplier;
uniform vec2 u_resolution;
varying float v_ao;
#include <taaJitteringFragPars>
#include <linearstep>
#include <thermodynamicPars>
#include <cart2Polar>
void main(){
  float smoke=1.0/(1000.0*pow(distance(v_modelPosition,u_smokePosition),2.0)+1.0);
  float unitHeight=(v_modelPosition.y-u_bboxY.x)/max(0.0001,u_bboxY.y-u_bboxY.x);
  vec3 N=normalize((vec4(normalize(v_viewNormal),0.)*viewMatrix).xyz);
  vec3 V=normalize(cameraPosition-v_worldPosition);
  vec3 reflection=normalize(reflect(-V,N));
  float NdL=max(0.,dot(N,normalize(vec3(0.5,0.48,1.))));
  float NdV=clamp(abs(dot(N,V)),0.001,1.0);
  vec3 specCol=mix(vec3(0.04),vec3(0.2),0.28);
  vec3 brdf=texture2D(u_brdfLut,vec2(NdV,0.)).rgb;
  reflection.xz=mat2(0.,-1.,1.,0.)*reflection.xz;
  vec4 specMap=texture2D(u_specTexture,cart2Polar(reflection)+vec2(0.25,0.0));
  vec3 color=specMap.rgb*specMap.a*4.*specCol*(specCol*brdf.x+brdf.y)+pow(linearstep(0.9,1.0,NdL),8.)*vec3(1.,0.9,0.7)*0.5;
  vec3 thermalGradient=0.1+pow(texture2D(u_thermalTexture,vec2(0.3+0.1*smoke+0.5*unitHeight*unitHeight,0.5)).rgb,vec3(2.2));
  gl_FragColor=vec4(mix(pow(color,vec3(1./2.2)),thermalGradient,getThermalFadeStep(u_resolution)),(thermalGradient.g*0.5+smoothstep(0.5,1.,thermalGradient.r)*0.5)*u_alphaMultiplier);
  #include <taaJitteringFrag>
}`;

const cupFrag = `
varying vec2 v_uv;
varying vec3 v_worldPosition;
uniform sampler2D u_baseTexture;
uniform sampler2D u_harmonics0Texture;
uniform float u_strength;
uniform vec2 u_freq;
uniform float u_time;
uniform vec3 u_position;
uniform float u_alphaMultiplier;
uniform vec2 u_resolution;
#include <taaJitteringFragPars>
#include <hsb2rgb>
#include <rgb2hsb>
#include <sampleHarmonics>
#include <linearstep>
#include <thermodynamicPars>
#ifdef IS_LABEL
uniform sampler2D u_texture;
varying vec2 v_labelUv;
#endif
void main(){
  vec3 hsb=rgb2hsb(texture2D(u_baseTexture,v_uv).rgb);
  hsb.b+=sampleHarmonics(u_harmonics0Texture,v_uv,u_freq,u_time,u_strength);
  vec3 color=pow(clamp(hsb2rgb(hsb),vec3(0.0),vec3(1.0)),vec3(1.3));
  #ifdef IS_CUP
  float br=linearstep(.04,-.01,v_worldPosition.y-u_position.y);
  color*=mix(vec3(1.),mix(vec3(0.,0.3,0.2),vec3(1.,0.3,0.),linearstep(0.,0.0075,u_position.y)),br*br);
  #endif
  float luma=dot(color,vec3(0.2126,0.7152,0.0722));
  float tl=0.65+0.35*smoothstep(0.1,0.3,v_uv.x);
  vec3 tg=texture2D(u_thermalTexture,vec2(tl*(0.85+0.15*luma),0.5)).rgb;
  #ifdef IS_LABEL
  vec3 labelCol=pow(texture2D(u_texture,v_labelUv).rrr,vec3(2.2))*vec3(1.,0.9,0.85);
  tg=texture2D(u_thermalTexture,vec2(tl*0.72*(1.0-0.15*labelCol.r),0.5)).rgb;
  color*=mix(labelCol,vec3(1.),color.r*color.r*0.07);
  #endif
  tg=pow(0.1+tg,vec3(2.2));
  color=mix(color,tg,getThermalFadeStep(u_resolution));
  gl_FragColor=vec4(pow(color,vec3(1./2.2)),(tg.g*0.5+smoothstep(0.5,1.,tg.r)*0.5)*u_alphaMultiplier);
  #include <taaJitteringFrag>
}`;

const smokeCacheFrag = `
uniform sampler2D u_baseTexture;
uniform sampler2D u_harmonics0Texture;
uniform sampler2D u_harmonics1Texture;
uniform float u_strength;
uniform float u_time;
varying vec2 v_uv;
#include <sampleHarmonics>
void main(){
  vec3 color=texture2D(u_baseTexture,v_uv).rgb;
  float c=color.r+calcHarmonic(color.g,color.b,1.,u_time)*u_strength+
          sampleHarmonics(u_harmonics0Texture,v_uv,vec2(2.,3.),u_time,u_strength)+
          sampleHarmonics(u_harmonics1Texture,v_uv,vec2(4.,5.),u_time,u_strength);
  gl_FragColor=vec4(pow(vec3(c),vec3(1./2.2)),1.);
}`;

const smokeVert = `
varying vec2 v_uv;
void main(){
  gl_Position=projectionMatrix*modelViewMatrix*vec4(normalMatrix*position,1.0);
  v_uv=uv;
}`;

const smokeFrag = `
varying vec2 v_uv;
uniform sampler2D u_smokeTexture;
uniform vec2 u_resolution;
#include <thermodynamicPars>
void main(){
  float s=texture2D(u_smokeTexture,v_uv).r;
  gl_FragColor=vec4(vec3(s*0.3+0.7),s*0.15);
  vec3 tg=pow(texture2D(u_thermalTexture,vec2(s,0.5)).rgb*0.6+0.4,vec3(2.2));
  gl_FragColor=mix(gl_FragColor,vec4(tg,s),getThermalFadeStep(u_resolution));
}`;

class TableCoffee {
  container = new Object3D();
  isActive = false;
  cupTime = 0;
  shadowStrength = 0;
  alphaMultiplier = 1;
  dummyMesh?: Mesh & ClippingMesh;
  smokePosition = new Vector3(-0.0324208, 0.13, -0.0109422);

  private cupMesh?: TAAMesh & ClippingMesh;
  private coverMesh?: TAAMesh & ClippingMesh;
  private smokeRT!: WebGLRenderTarget;
  private smokeCacheMaterial!: ReturnType<typeof fboHelper.createRawShaderMaterial>;
  private smokeMesh!: Mesh;

  sharedUniforms = {
    u_strength: { value: 0.131688 },
    u_freq: { value: new Vector2(1, 2) },
    u_time: { value: 0 },
    u_baseTexture: { value: null as Texture | null },
    u_harmonics0Texture: { value: null as Texture | null },
    u_position: { value: new Vector3() },
    u_alphaMultiplier: { value: 1 },
  };

  private _loadPart(part: "COVER" | "CUP" | "LABEL", tex: Texture | null) {
    properties.loader.load(`${settings.MODEL_PATH}table/COFFEE/${part}.buf`, {
      onLoad: (g) => {
        const geom = g as BufferGeometry;
        let frag = cupFrag;
        if (part === "COVER") {
          frag = coverFrag;
          geom.computeBoundingBox();
        }
        const uniforms: Record<string, { value: unknown }> = {
          u_resolution: properties.sharedUniforms.u_resolution,
          ...this.sharedUniforms,
          ...thermodynamicOverlay.sharedUniforms,
          ...blueNoise.sharedUniforms,
        };
        if (part === "COVER") {
          uniforms.u_smokePosition = { value: this.smokePosition };
          uniforms.u_bboxY = { value: new Vector2(geom.boundingBox!.min.y, geom.boundingBox!.max.y) };
          uniforms.u_brdfLut = properties.sharedUniforms.u_brdfLut;
          uniforms.u_specTexture = { value: tex };
        } else if (part === "LABEL") {
          uniforms.u_texture = { value: tex };
        }
        const mat = new ShaderMaterial({ vertexShader: coffeeVert, fragmentShader: frag, uniforms });
        if (part === "CUP") mat.defines.IS_CUP = true;
        else if (part === "COVER") mat.defines.IS_COVER = true;
        else mat.defines.IS_LABEL = true;

        const mesh = new TAAMesh(geom, mat) as TAAMesh & ClippingMesh;
        if (part === "CUP") this.cupMesh = mesh;
        else if (part === "COVER") {
          this.coverMesh = mesh;
          this.dummyMesh = new Mesh(
            geom,
            new ShaderMaterial({
              vertexShader: "void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
              fragmentShader: "void main(){gl_FragColor=vec4(1.);}",
            })
          ) as unknown as Mesh & ClippingMesh;
          cameraControls.initClippingMesh(this.dummyMesh);
        }
        this.container.add(mesh);
        cameraControls.initClippingMesh(mesh);
      },
    });
  }

  init() {
    const spec = properties.loader.load<Texture>(`${settings.TEXTURE_PATH}coffee/cover-specular.webp`, {
      type: "texture",
      colorSpace: SRGBColorSpace,
      wrap: RepeatWrapping,
    }).content;
    const label = properties.loader.load<Texture>(`${settings.TEXTURE_PATH}coffee/LABEL.webp`, {
      type: "texture",
      channel: 1,
      autoMobile: true,
    }).content;
    this.sharedUniforms.u_baseTexture.value = properties.loader.load<Texture>(
      `${settings.TEXTURE_PATH}coffee/BASE_COLOR.webp`,
      { type: "texture", colorSpace: SRGBColorSpace, minFilter: NearestFilter, autoMobile: true }
    ).content;
    this.sharedUniforms.u_harmonics0Texture.value = properties.loader.load<Texture>(
      `${settings.TEXTURE_PATH}coffee/BASE_HARMONICS_0_MOBILE.png`,
      { type: "texture", minFilter: NearestFilter, magFilter: NearestFilter }
    ).content;

    this._loadPart("COVER", spec);
    this._loadPart("CUP", null);
    this._loadPart("LABEL", label);

    const sb = properties.loader.load<Texture>(`${settings.TEXTURE_PATH}coffee/smoke/base.webp`, {
      type: "texture",
      minFilter: NearestFilter,
      magFilter: NearestFilter,
    }).content;
    const sh0 = properties.loader.load<Texture>(`${settings.TEXTURE_PATH}coffee/smoke/harmonics_0.webp`, {
      type: "texture",
      minFilter: NearestFilter,
      magFilter: NearestFilter,
    }).content;
    const sh1 = properties.loader.load<Texture>(`${settings.TEXTURE_PATH}coffee/smoke/harmonics_1.webp`, {
      type: "texture",
      minFilter: NearestFilter,
      magFilter: NearestFilter,
    }).content;

    this.smokeRT = fboHelper.createRenderTarget(83, 184);
    this.smokeCacheMaterial = fboHelper.createRawShaderMaterial({
      fragmentShader: smokeCacheFrag,
      uniforms: {
        u_baseTexture: { value: sb },
        u_harmonics0Texture: { value: sh0 },
        u_harmonics1Texture: { value: sh1 },
        u_strength: { value: 0.322202 },
        u_time: { value: 0 },
        u_resolution: properties.sharedUniforms.u_resolution,
        ...thermodynamicOverlay.sharedUniforms,
      },
    });

    const plane = new PlaneGeometry((84 / 184) * 0.15, 0.15);
    plane.translate(0, 0.075, 0);
    this.smokeMesh = new Mesh(
      plane,
      new ShaderMaterial({
        uniforms: {
          u_smokeTexture: { value: this.smokeRT.texture },
          u_resolution: properties.sharedUniforms.u_resolution,
          ...thermodynamicOverlay.sharedUniforms,
        },
        vertexShader: smokeVert,
        fragmentShader: smokeFrag,
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: SrcAlphaFactor,
        blendDst: OneMinusSrcAlphaFactor,
        blendEquationAlpha: AddEquation,
        blendDstAlpha: OneFactor,
        blendSrcAlpha: OneFactor,
        depthWrite: false,
      })
    );
    this.smokeMesh.position.copy(this.smokePosition);
    (this.smokeMesh.material as ShaderMaterial).onBeforeRender = () =>
      this.smokeMesh.normalMatrix.invert();
    this.smokeMesh.renderOrder = 1;
    cameraControls.initClippingMesh(this.smokeMesh as unknown as ClippingMesh);
    this.container.add(this.smokeMesh);
  }

  update() {
    if (!this.cupMesh || !this.coverMesh) return;
    this.container.visible = this.isActive;
    this.sharedUniforms.u_time.value = this.cupTime * Math.PI * 2;
    if (!this.isActive) return;
    this.smokeCacheMaterial.uniforms.u_time.value = properties.time * 2;
    fboHelper.render(this.smokeCacheMaterial, this.smokeRT);
    if (this.dummyMesh) {
      this.dummyMesh.position.copy(this.container.position);
      this.dummyMesh.quaternion.copy(this.container.quaternion);
    }
    this.sharedUniforms.u_position.value.copy(this.container.position);
    this.sharedUniforms.u_alphaMultiplier.value = this.alphaMultiplier;
  }
}

export const tableCoffee = new TableCoffee();

const baseVert = `
varying vec2 v_uv;
varying vec3 v_modelPosition;
varying vec3 v_worldPosition;
varying vec3 v_worldNormal;
#ifdef IS_PINBOARD
attribute float instanceId;
#endif
#ifdef IS_DESK
attribute float type;
varying float v_shadow;
varying float v_type;
#endif
#include <taaJitteringVert>
void main(){
  vec3 pos=position;
  vec2 outUv=uv;
  #ifdef IS_PINBOARD
  pos.x+=instanceId*0.767429;
  outUv.y+=instanceId*.5;
  #endif
  getTAAPositions(pos,gl_Position,v_currentFramePosition,v_previousFramePosition);
  v_worldNormal=normalize((vec4(normalMatrix*normal,0.)*viewMatrix).xyz);
  v_uv=outUv;
  v_modelPosition=position;
  v_worldPosition=(modelMatrix*vec4(pos,1.0)).xyz;
  #ifdef IS_DESK
  v_shadow=min(1.,abs(mod(floor(type+.5),2.)-1.))*.95+.05;
  v_shadow*=mix(max(0.,dot(v_worldNormal.xz,normalize(vec2(1.,0.2))))*.9+.1,1.,min(1.,abs(type-3.)));
  v_type=type;
  #endif
}`;

const baseFrag = `
#include <linearstep>
varying vec2 v_uv;
varying vec3 v_modelPosition;
varying vec3 v_worldPosition;
uniform sampler2D u_texture;
uniform vec2 u_textureSize;
uniform sampler2D u_goboTexture;
uniform mat4 u_goboMatrix;
uniform float u_goboOpacity;
uniform vec4 u_goboParams;
uniform vec3 u_lightPosition;
uniform float u_thermalRatio;
#include <getGoboBlurRatio>
#ifdef IS_DESK
uniform mat4 u_coffeeInvMatrix;
uniform mat4 u_coasterInvMatrix;
uniform sampler2D u_hdTexture;
uniform float u_hdTextureShift;
uniform sampler2D u_reflectionTexture;
uniform vec2 u_resolution;
varying float v_shadow;
varying float v_type;
#include <sdCappedCone>
float map(in vec3 worldPos){
  vec3 cPos=(u_coasterInvMatrix*vec4(worldPos,1.0)).xyz;
  float yb=-0.000025;
  float coasterSDF=min(
    sdCappedCone(cPos,vec3(0.,0.003+yb,0.),vec3(0.,0.0175+yb,0.),0.0415,0.045),
    sdCappedCone(cPos,vec3(0.,yb,0.),vec3(0.,0.003+yb,0.),0.03912,0.0397)
  );
  vec3 kPos=(u_coffeeInvMatrix*vec4(worldPos,1.0)).xyz;
  float coffeeSDF=sdCappedCone(kPos,vec3(0.),vec3(0.,0.10891598463058472,0.),0.029881315305829048,0.04465631768107414);
  return min(coffeeSDF,coasterSDF);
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
  return 0.25*(1.+res)*(1.+res)*(2.0-res);
}
#endif
#include <taaJitteringFragPars>
#include <textureBicubic>
#include <getBlueNoise>
#include <sampleBlur>
void main(){
  vec3 blueNoise=getBlueNoise(gl_FragCoord.xy);
  vec2 uv=v_uv;
  #ifdef IS_DESK
  uv.x=pow(linearstep(0.,.25,uv.x),2.)*.1+linearstep(.25,.75,uv.x)*.8+pow(linearstep(.75,1.,uv.x),.5)*.1;
  #endif
  vec3 color=textureBicubic(u_texture,uv,u_textureSize).rgb;
  #ifdef IS_DESK
  vec2 hdUv=v_modelPosition.xz/vec2(.45,-.225)+vec2(.5,.5-.005*u_hdTextureShift);
  hdUv.y=pow(max(0.,hdUv.y),1./1.35);
  color=mix(color,textureBicubic(u_hdTexture,hdUv,u_textureSize).rgb,smoothstep(1.,0.95,length(hdUv-.5)*2.))*v_shadow;
  float shadow=clamp(calcSoftshadow(v_worldPosition+vec3(0.,-0.003,0.),normalize(u_lightPosition-v_worldPosition),0.005,1.0,0.03)+u_thermalRatio*0.5,0.0,1.0);
  color*=0.05+0.95*shadow*shadow;
  vec3 refl=pow(texture2D(u_reflectionTexture,gl_FragCoord.xy/u_resolution).rgb,vec3(2.2));
  color+=refl*(v_type>1.5?0.65:1.)*(shadow*.8+.2);
  #endif
  float gobo=1.0;
  vec4 goboNdc=u_goboMatrix*vec4(v_worldPosition,1.);
  goboNdc/=goboNdc.w;
  vec2 goboUv=goboNdc.xy*0.5+0.5;
  if(u_goboOpacity>0.&&goboUv.x>=0.0&&goboUv.x<=1.0&&goboUv.y>=0.0&&goboUv.y<=1.0){
    gobo=clamp(mix(1.0,sampleBlur(u_goboTexture,goboUv,vec2(1./512.),getGoboBlurRatio(goboNdc.z,u_goboParams)*2.,blueNoise.z).r,u_goboOpacity)+u_thermalRatio*0.5,0.0,1.0);
  }
  color*=0.35+0.65*mix(vec3(0.1,0.05,0.),vec3(1.),gobo);
  gl_FragColor=vec4(pow(color,vec3(1./2.2)),0.);
  #include <taaJitteringFrag>
}`;

const trayVert = `
varying vec3 v_worldPosition;
varying vec3 v_modelNormal;
#include <taaJitteringVert>
void main(){
  getTAAPositions(position,gl_Position,v_currentFramePosition,v_previousFramePosition);
  v_worldPosition=(modelMatrix*vec4(position,1.0)).xyz;
  v_modelNormal=normal;
}`;

const trayFrag = `
#include <linearstep>
varying vec3 v_worldPosition;
varying vec3 v_modelNormal;
uniform sampler2D u_goboTexture;
uniform mat4 u_goboMatrix;
uniform float u_goboOpacity;
uniform vec4 u_goboParams;
#include <getGoboBlurRatio>
#include <taaJitteringFragPars>
#include <getBlueNoise>
#include <sampleBlur>
void main(){
  vec3 blueNoise=getBlueNoise(gl_FragCoord.xy);
  float gobo=1.0;
  vec4 goboNdc=u_goboMatrix*vec4(v_worldPosition,1.);
  goboNdc/=goboNdc.w;
  vec2 goboUv=goboNdc.xy*0.5+0.5;
  if(u_goboOpacity>0.&&goboUv.x>=0.0&&goboUv.x<=1.0&&goboUv.y>=0.0&&goboUv.y<=1.0){
    gobo=clamp(mix(1.0,sampleBlur(u_goboTexture,goboUv,vec2(1./512.),getGoboBlurRatio(goboNdc.z,u_goboParams)*2.,blueNoise.z).r,u_goboOpacity),0.0,1.0);
  }
  vec3 color=vec3(0.9,0.85,0.7)*mix(vec3(0.3,0.25,0.2),vec3(1.),gobo);
  gl_FragColor=vec4(pow(color,vec3(1./2.2)),pow(normalize(v_modelNormal).z,3.0)*(1.-gobo)*0.5);
  #include <taaJitteringFrag>
}`;

class TableBase {
  container = new Object3D();
  lightPosition = new Vector3();
  coffeeInvMatrix = new Matrix4();
  coasterInvMatrix = new Matrix4();
  hdTextureShift = 0;
  private reflectionRT!: WebGLRenderTarget;
  private reflectionSplats?: Splats;

  sharedUniforms = { u_hdTextureShift: { value: 1 } };

  preInit() {
    this.reflectionRT = fboHelper.createRenderTarget(1, 1);
    properties.loader.add(`${settings.MODEL_PATH}table/TRAY_COVERS.buf`, {
      onLoad: (g) => {
        const mesh = new TAAMesh(
          g as BufferGeometry,
          new ShaderMaterial({
            uniforms: {
              u_thermalRatio: thermodynamicOverlay.sharedUniforms.u_thermalRatio,
              ...blueNoise.sharedUniforms,
              ...gobo.sharedUniforms,
            },
            vertexShader: trayVert,
            fragmentShader: trayFrag,
            blending: CustomBlending,
            blendEquation: AddEquation,
            blendSrc: SrcAlphaFactor,
            blendDst: OneMinusSrcAlphaFactor,
            blendEquationAlpha: AddEquation,
            blendSrcAlpha: ZeroFactor,
            blendDstAlpha: OneFactor,
            defines: { BLUR_SAMPLE: 6 },
          })
        ) as TAAMesh & ClippingMesh;
        this.container.add(mesh);
        cameraControls.initClippingMesh(mesh);
        mesh.renderOrder = -1.5;
        mesh.frustumCulled = false;
      },
    });
  }

  private _loadSurface(name: "DESK" | "PINBOARD" | "WALL", w: number, h: number) {
    if (browser.isMobile) {
      w /= 2;
      h /= 2;
    }
    const tex = properties.loader.load<Texture>(`${settings.TEXTURE_PATH}table/${name}.webp`, {
      type: "texture",
      colorSpace: SRGBColorSpace,
      autoMobile: true,
    }).content;
    const hdTex =
      name === "DESK"
        ? properties.loader.load<Texture>(`${settings.TEXTURE_PATH}table/DESK_HD.webp`, {
            type: "texture",
            colorSpace: SRGBColorSpace,
            autoMobile: true,
          }).content
        : undefined;

    properties.loader.load(`${settings.MODEL_PATH}table/${name}.buf`, {
      onLoad: (g) => {
        let geom = g as BufferGeometry;
        if (name === "PINBOARD") {
          const ig = new InstancedBufferGeometry();
          for (const k in geom.attributes) ig.setAttribute(k, geom.attributes[k]);
          ig.setIndex(geom.index);
          ig.setAttribute("instanceId", new InstancedBufferAttribute(new Uint8Array([0, 1]), 1));
          geom = ig;
        }
        const uniforms: Record<string, { value: unknown }> = {
          u_texture: { value: tex },
          u_textureSize: { value: new Vector2(w, h) },
          u_lightPosition: { value: this.lightPosition },
          u_coffeeInvMatrix: { value: this.coffeeInvMatrix },
          u_coasterInvMatrix: { value: this.coasterInvMatrix },
          u_thermalRatio: thermodynamicOverlay.sharedUniforms.u_thermalRatio,
          ...blueNoise.sharedUniforms,
          ...gobo.sharedUniforms,
        };
        if (name === "DESK" && hdTex) {
          uniforms.u_hdTexture = { value: hdTex };
          uniforms.u_hdTextureShift = this.sharedUniforms.u_hdTextureShift;
          uniforms.u_reflectionTexture = { value: this.reflectionRT.texture };
          uniforms.u_resolution = properties.sharedUniforms.u_resolution;
        }
        const mat = new ShaderMaterial({
          vertexShader: baseVert,
          fragmentShader: baseFrag,
          uniforms,
          defines: { BLUR_SAMPLE: 6, [`IS_${name}`]: 1 },
        });
        const mesh = new TAAMesh(geom, mat) as TAAMesh & ClippingMesh;
        mesh.renderOrder = -3;
        this.container.add(mesh);
        cameraControls.initClippingMesh(mesh);
      },
    });
  }

  init() {
    this.reflectionSplats = new Splats("/splats/table_reflection.sog", {
      preload: false,
      onLoad: (s) => {
        s.opacity = 0.5;
        s.colorMultiplier = 0.5;
      },
    });
    this._loadSurface("DESK", 2048, 2048);
    this._loadSurface("PINBOARD", 1024, 1024);
    this._loadSurface("WALL", 512, 256);
  }

  resize(w: number, h: number) {
    this.reflectionRT.setSize(w, h);
  }

  update() {
    this.container.updateMatrixWorld(true);
    if (this.reflectionSplats?.mesh && properties.camera) {
      this.reflectionSplats.updateMatrixWorld(true);
      this.reflectionSplats.update();
      const state = fboHelper.getColorState();
      fboHelper.renderer.autoClear = true;
      fboHelper.renderMesh(this.reflectionSplats.mesh, this.reflectionRT, properties.camera);
      fboHelper.setColorState(state);
    }
  }

  postUpdate() {
    this.lightPosition.copy(coaster.lightPosition);
    this.coffeeInvMatrix.copy(tableCoffee.container.matrixWorld).invert();
    this.coasterInvMatrix.copy(coaster.innerContainer.matrixWorld).invert();
    this.sharedUniforms.u_hdTextureShift.value = this.hdTextureShift;
  }
}

export const tableBase = new TableBase();

const _v0 = new Vector3();
const _v1 = new Vector3();
const _e = new Euler();
const _q = new Quaternion();
const _m = new Matrix4();
const _goboMat = new Matrix4();
const TABLE_PROFILE = new PostProfile({});

class TableScene {
  container = new Object3D();
  tableContainer = new Object3D();
  animation = 0;
  prevAnimation = 0;
  clipScissor = new Vector4();
  fromViewOffsetX = 0;
  fromViewOffsetY = 0;
  toViewOffsetX = 0;
  toViewOffsetY = 0;
  cameraAnimation = new FrameAnimation();
  coasterAnimation = new FrameAnimation();
  coffeeAnimation = new FrameAnimation();
  coasterFlipAnimation = new FrameAnimation();
  encryptionCameraZoom = 1;
  splats?: Splats;

  sharedUniforms = {
    u_envTableTexture: { value: null as Texture | null },
    u_envGripTexture: { value: null as Texture | null },
  };

  coasterLightPosition1 = new Vector3(0.346682, 1.00875, 0.168255);
  coasterLightPosition2 = new Vector3(0.346682, 0.13, 0.168255);
  isFlipped = true;
  flipAnimation = 0;
  isFlipReset = true;
  randomFlipAngle = Math.random() * Math.PI * 2;
  onFlipped = new MinSignal<[boolean]>();
  private _wasFlipped?: boolean;

  preInit() {
    this.container.add(this.tableContainer);
    this.container.visible = false;
    tableBase.preInit();
    this.tableContainer.add(tableBase.container);
    this.tableContainer.add(tableCoffee.container);
    tableGrip.preInit();
    this.container.add(tableGrip.container);
    thermodynamicOverlay.preInit();
    this.tableContainer.add(thermodynamicOverlay.container);

    this.cameraAnimation.preInit(cameraControls, `${settings.MODEL_PATH}featuresAnimations/CAMERA_ANIM.buf`);
    this.coasterAnimation.preInit(coaster.container, `${settings.MODEL_PATH}featuresAnimations/COASTER_ANIM.buf`);
    this.coffeeAnimation.preInit(tableCoffee.container, `${settings.MODEL_PATH}featuresAnimations/COFFEE_ANIM.buf`);
    this.coasterFlipAnimation.preInit(coaster.innerContainer, `${settings.MODEL_PATH}COASTER_FLIP_ANIM.buf`);

    this.sharedUniforms.u_envTableTexture.value = textureHelper.loadRGBMTexture(
      `${settings.TEXTURE_PATH}table/env_table.webp`,
      { maxRange: 20 }
    );
    this.sharedUniforms.u_envGripTexture.value = textureHelper.loadRGBMTexture(
      `${settings.TEXTURE_PATH}table/env_grip.webp`,
      { maxRange: 20 }
    );

    const gCam = new PerspectiveCamera(60, 1, 0.01, 20);
    gCam.position.set(-0.603634, 0.514833, 0.953714);
    gCam.quaternion.set(-0.191836, 0.0352637, 0.391623, 0.899215);
    gCam.updateMatrix();
    gCam.updateMatrixWorld();
    _goboMat.multiplyMatrices(gCam.projectionMatrix, gCam.matrixWorldInverse);

    coaster.bindCoffeeMatrix(() => tableCoffee.container.matrixWorld);
    wearableRise.bindDummy(() => ({
      mesh: tableCoffee.dummyMesh,
      smokePos: tableCoffee.smokePosition,
      matrixWorld: tableCoffee.container.matrixWorld,
    }));
  }

  init() {
    this.splats = new Splats("/splats/props.sog", {
      preload: false,
      onLoad: (s) => {
        if (s.mesh) {
          s.mesh.renderOrder = -2;
          cameraControls.initClippingMesh(s.mesh as unknown as ClippingMesh);
        }
      },
    });
    this.tableContainer.add(this.splats);
    tableBase.init();
    tableCoffee.init();
    tableGrip.init();
    thermodynamicOverlay.init();
  }

  resize(w: number, h: number) {
    tableBase.resize(w, h);
    tableGrip.resize(w, h);
  }

  preUpdate() {
    const t = this.animation;
    const active = t > 0 && t < 10 && !(t >= 6 && t < 6.75);
    bg.opacity = math.fit(t, 3.5, 4, bg.opacity, 0);
    if (t > 5.5) {
      bg.opacity = math.fit(t, 5.5, 6, bg.opacity, 1);
      bg.opacity = math.fit(t, 6.75, 7, bg.opacity, 0, ease.cubicOut);
      (bg as unknown as { renderOrder: number }).renderOrder = 1;
    }

    if (active) {
      tableGrip.showRatio = math.fit(t, 8.5, 9, 0, 1);
      tableGrip.hideRatio = math.fit(t, 9, 10, 0, 1);
    }

    const inTable = active && (tableGrip.showRatio < 1 || tableGrip.hideRatio === 1);
    const thShow = math.fit(t, 4.5, 4.6, 0, 1);
    const thHide = math.fit(t, 5.4, 5.5, 0, 1);
    thermodynamicOverlay.showRatio = thShow;
    thermodynamicOverlay.hideRatio = thHide;

    const thStrength = thShow * (1 - thHide);
    const flash = math.fit(t, 5.5, 6, 0, 1) * math.fit(t, 6, 6.5, 1, 0);
    TABLE_PROFILE.bloomAmount = math.fit(flash, 0, 1, math.fit(thStrength, 0, 1, math.fit(t, 2, 3, 1, 0), 2), 5);
    TABLE_PROFILE.bloomSelectiveStrength = math.fit(flash, 0, 1, math.fit(thStrength, 0, 1, math.fit(t, 2, 3, 2, 0), 1), 1);
    TABLE_PROFILE.bloomSaturation = math.fit(flash, 0, 1, math.fit(thStrength, 0, 1, math.fit(t, 2, 3, 2, 1), 1.45), 1.45);
    postprocessing.blendProfile(TABLE_PROFILE, math.fit(t, 0, 1, 0, 1));

    if (!inTable) return;

    gobo.setTexture("gobo_b");
    gobo.setMatrix(_goboMat, 0.817675, 1.42218);
    gobo.opacity = 1;
    coaster.envBlendRatio = 0;

    let frame = math.fit(t, 1.5, 3, 0, 44);
    frame = math.fit(t, 3, 4, frame, 89);
    frame = math.fit(t, 5, 5.5, frame, 209);

    tableCoffee.shadowStrength = math.fit(frame, 68, 80, 0, 1);
    tableCoffee.alphaMultiplier = math.fit(frame, 30, 60, 0.1, 1);
    coaster.coffeeShadowStrength = math.fit(frame, 45, 80, 0, 1) * math.fit(frame, 181, 187, 1, 0);

    if (t >= 6.5) {
      frame = math.fit(t, 7.5, 8, 239, 269);
      frame = math.fit(t, 8, 8.5, frame, 319);
      cameraControls.zoom = math.fit(t, 8, 8.5, this.encryptionCameraZoom, 0.8);
      cameraControls.zoom = math.fit(t, 8.5, 9, cameraControls.zoom, 1);
    } else {
      cameraControls.zoom = math.fit(t, 5, 5.5, cameraControls.zoom, 1);
    }

    if (t > 0) {
      coaster.isActive = true;
      this.cameraAnimation.applyTransform(frame);
      this.coasterAnimation.applyTransform(frame);
      this.coffeeAnimation.applyTransform(frame);
      if (t < 1) {
        const m = math.fit(t, 0.1, 0.9, 0, 1, ease.sineInOut);
        cameraControls.zoom = math.fit(m, 0, 1, WEARABLE_INNER_SCALE, 1) * wearableScene.frameZoom;
        _q.setFromEuler(_e.set(0, 0, -WEARABLE_INNER_ROTATION * (1 - m)));
        cameraControls.quaternion.multiply(_q);
      }
    }

    tableCoffee.cupTime = math.fit(frame, 45, 87, 0, 1);
    tableCoffee.isActive = frame < 195;
    tableBase.hdTextureShift = math.fit(t, 8.5, 8.55, 0, 1);

    let look = math.fit(t, 2, 3, properties.cameraLookStrength, 0.05);
    look = math.fit(t, 6.5, 6.75, look, 0);
    look = math.fit(t, 7, 7.5, look, 0.05);
    properties.cameraLookStrength = math.fit(t, 8, 8.5, look, 0);

    const camDist = _v0
      .set(0, 0, -1)
      .applyQuaternion(cameraControls.quaternion)
      .dot(_v1.copy(coaster.container.position).sub(cameraControls.position));
    properties.cameraDistance = math.fit(t, 0, 1, properties.cameraDistance, camDist);

    const vw = properties.viewportWidth || 1;
    const vh = properties.viewportHeight || 1;
    coaster.envTexture1Uniform = this.sharedUniforms.u_envTableTexture;
    coaster.envTexture2Uniform = this.sharedUniforms.u_envGripTexture;
    coaster.envBlendRatio = math.fit(t, 8, 8.5, 0, 1);

    const offsetMix = math.fit(t, 3, 3.5, 0, 1);
    const mobY = properties.useMobileLayout
      ? math.fit(t, 1, 3, 0, 1) * math.fit(t, 5, 5.5, 1, 0) * -0.05
      : 0;
    cameraControls.viewOffsetX = math.mix(this.fromViewOffsetX, this.toViewOffsetX, offsetMix);
    cameraControls.viewOffsetY = math.mix(this.fromViewOffsetY, this.toViewOffsetY, offsetMix) + mobY;
    if (t > 6) cameraControls.viewOffsetX = 0;

    if (t < 4) {
      cameraControls.needsClipping = true;
      if (this.splats?.mesh) (this.splats.mesh as unknown as ClippingMesh).needsClipping = true;
      for (const c of tableBase.container.children) (c as ClippingMesh).needsClipping = true;
      for (const c of tableCoffee.container.children) (c as ClippingMesh).needsClipping = true;
      if (coaster.mesh) coaster.mesh.needsClipping = true;

      let cx = this.clipScissor.x + math.mix(0, this.toViewOffsetX * vw, offsetMix);
      let cy = this.clipScissor.y + math.mix(0, this.toViewOffsetY * vh, offsetMix);
      let cw = Math.max(1, this.clipScissor.width);
      let ch = Math.max(1, this.clipScissor.height);
      const maxX = Math.max(Math.abs(vw - cx), vw - Math.abs(vw - cx));
      const maxY = Math.max(Math.abs(vh - cy), vh - Math.abs(vh - cy));
      const expand = math.fit(offsetMix, 0, 1, 1, Math.max(maxX / cw, maxY / ch) * 2);
      const sx = properties.width / vw;
      const sy = properties.height / vh;
      cx = (cx - (cw / 2) * expand) * sx;
      cy = (cy - (ch / 2) * expand) * sy;
      cw = cw * sx * expand;
      ch = ch * sy * expand;
      cameraControls.clipScissor.set(cx, properties.height - (cy + ch), cw, ch);
    }

    coaster.lightPosition.lerp(this.coasterLightPosition1, t > 0 ? 1 : 0);
    coaster.lightPosition.lerp(this.coasterLightPosition2, math.fit(t, 8.25, 8.5, 0, 1));
  }

  flipCoaster() {
    if (this.animation < 8.1) this.isFlipped = !this.isFlipped;
  }

  private get _isCurrFlipped() {
    return this.flipAnimation === 0 || this.flipAnimation > 1;
  }

  updateMsdfMessage(msg: string) {
    coaster.updateEncryptionText(msg);
  }

  update(dt: number) {
    const t = this.animation;
    const active = t > 0 && t < 10 && !(t >= 6 && t < 6.75);
    this.container.visible = active;
    coaster.isFeatureEncryptionSectionActive = active;
    coaster.featureSectionRatio = math.fit(t, 3, 6, 0, 1);
    coaster.encryptionSectionTopToFrontRatio = math.fit(t, 6.75, 8, 0, 1);
    coaster.encryptionSectionZoomRatio = math.fit(t, 8, 9, 0, 1);

    const prevF = this.flipAnimation;
    let nextF = this.flipAnimation;
    if (t < 6.75) {
      this.isFlipped = true;
      nextF = 0;
      this.isFlipReset = true;
    } else if (t < 7.5 && this.isFlipped && this.prevAnimation > t) {
      this.isFlipped = false;
    } else if (t >= 8.5) {
      this.isFlipped = false;
      nextF = 1;
    } else {
      if (this.isFlipReset && t >= 7.75) {
        this.isFlipped = false;
        this.isFlipReset = false;
      }
      if (t > 8.1) this.isFlipped = false;
      if (this.isFlipped !== this._isCurrFlipped || nextF % 1 !== 0) {
        if (prevF === 1) this.randomFlipAngle = Math.random() * Math.PI * 2;
        nextF += Math.min(0.999, dt * 1.25 * math.fit(t, 8.1, 8.5, 1, 4));
        if (Math.floor(nextF) !== Math.floor(prevF)) nextF = Math.floor(nextF) % 2;
      }
    }
    this.flipAnimation = nextF;

    const inTable = active && (tableGrip.showRatio < 1 || tableGrip.hideRatio === 1);
    this.tableContainer.visible = inTable;
    if (inTable) {
      if (this.splats) {
        this.splats.updateMatrixWorld(true);
        this.splats.update();
      }
      if (t >= 6.75) {
        const fIdx = nextF > 1 ? math.fit(nextF, 1, 2, 0, 31) : math.fit(nextF, 0, 1, 31, 63);
        this.coasterFlipAnimation.applyTransform(fIdx);
        _m.makeRotationY(this.randomFlipAngle);
        coaster.innerContainer.updateMatrix();
        coaster.innerContainer.matrix.premultiply(_m);
        _m.invert();
        coaster.innerContainer.matrix.multiply(_m);
        coaster.innerContainer.matrix.decompose(
          coaster.innerContainer.position,
          coaster.innerContainer.quaternion,
          coaster.innerContainer.scale
        );
        const angle = -this.randomFlipAngle * 2 + Math.PI / 2;
        const s = Math.sin(angle);
        const c = Math.cos(angle);
        coaster.sharedUniforms.u_randomFlipRot.value.set(c, s, -s, c);
      }
      tableBase.update();
      tableCoffee.update();
      thermodynamicOverlay.update();
    }

    tableGrip.update(dt);
    this.prevAnimation = t;
    if (this._wasFlipped !== this.isFlipped) {
      this.onFlipped.dispatch(this.isFlipped);
      this._wasFlipped = this.isFlipped;
    }
  }

  postUpdate() {
    tableBase.postUpdate();
  }
}

export const tableScene = new TableScene();
