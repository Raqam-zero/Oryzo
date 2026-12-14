import {
  Color,
  HalfFloatType,
  LinearFilter,
  NearestFilter,
  NoBlending,
  RawShaderMaterial,
  RepeatWrapping,
  Texture,
  Vector2,
  WebGLRenderTarget,
} from "three";
import { ease } from "../core/ease";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { scrollManager } from "../core/scrollManager";
import { settings } from "../core/settings";
import { blueNoise } from "./blueNoise";
import { fboHelper } from "./fboHelper";
import { PostContext, PostEffect } from "./taaCamera";

const smaaBlendVert = `
attribute vec3 position;
uniform vec2 u_texelSize;
varying vec2 v_uv;
varying vec4 v_offsets[2];
void main(){
  v_uv=position.xy*0.5+0.5;
  v_offsets[0]=v_uv.xyxy+u_texelSize.xyxy*vec4(-1.0,0.0,0.0,1.0);
  v_offsets[1]=v_uv.xyxy+u_texelSize.xyxy*vec4(1.0,0.0,0.0,-1.0);
  gl_Position=vec4(position,1.0);
}`;

const smaaBlendFrag = `
uniform sampler2D u_weightsTexture;
uniform sampler2D u_texture;
uniform vec2 u_texelSize;
varying vec2 v_uv;
varying vec4 v_offsets[2];
void main(){
  vec4 a;
  a.xz=texture2D(u_weightsTexture,v_uv).xz;
  a.y=texture2D(u_weightsTexture,v_offsets[1].zw).g;
  a.w=texture2D(u_weightsTexture,v_offsets[1].xy).a;
  if(dot(a,vec4(1.0))<1e-5){
    gl_FragColor=texture2D(u_texture,v_uv,0.0);
  }else{
    vec2 offset;
    offset.x=a.a>a.b?a.a:-a.b;
    offset.y=a.g>a.r?-a.g:a.r;
    if(abs(offset.x)>abs(offset.y))offset.y=0.0;else offset.x=0.0;
    vec4 C=texture2D(u_texture,v_uv,0.0);
    vec2 tc=v_uv+sign(offset)*u_texelSize;
    vec4 Cop=texture2D(u_texture,tc,0.0);
    float s=max(abs(offset.x),abs(offset.y));
    C.xyz=pow(abs(C.xyz),vec3(2.2));
    Cop.xyz=pow(abs(Cop.xyz),vec3(2.2));
    vec4 mixed=mix(C,Cop,s);
    mixed.xyz=pow(abs(mixed.xyz),vec3(1.0/2.2));
    gl_FragColor=mixed;
  }
}`;

const smaaEdgesVert = `
attribute vec3 position;
uniform vec2 u_texelSize;
varying vec2 v_uv;
varying vec4 v_offsets[3];
void main(){
  v_uv=position.xy*0.5+0.5;
  v_offsets[0]=v_uv.xyxy+u_texelSize.xyxy*vec4(-1.0,0.0,0.0,1.0);
  v_offsets[1]=v_uv.xyxy+u_texelSize.xyxy*vec4(1.0,0.0,0.0,-1.0);
  v_offsets[2]=v_uv.xyxy+u_texelSize.xyxy*vec4(-2.0,0.0,0.0,2.0);
  gl_Position=vec4(position,1.0);
}`;

const smaaEdgesFrag = `
uniform sampler2D u_texture;
uniform vec2 u_thresholds;
varying vec2 v_uv;
varying vec4 v_offsets[3];
void main(){
  vec4 delta;
  vec3 C=texture2D(u_texture,v_uv).rgb;
  vec3 t=abs(C-texture2D(u_texture,v_offsets[0].xy).rgb);
  delta.x=max(max(t.r,t.g),t.b);
  t=abs(C-texture2D(u_texture,v_offsets[0].zw).rgb);
  delta.y=max(max(t.r,t.g),t.b);
  vec2 edges=step(u_thresholds,delta.xy);
  if(dot(edges,vec2(1.0))==0.0)discard;
  t=abs(C-texture2D(u_texture,v_offsets[1].xy).rgb);
  delta.z=max(max(t.r,t.g),t.b);
  t=abs(C-texture2D(u_texture,v_offsets[1].zw).rgb);
  delta.w=max(max(t.r,t.g),t.b);
  float maxDelta=max(max(max(delta.x,delta.y),delta.z),delta.w);
  t=abs(C-texture2D(u_texture,v_offsets[2].xy).rgb);
  delta.z=max(max(t.r,t.g),t.b);
  t=abs(C-texture2D(u_texture,v_offsets[2].zw).rgb);
  delta.w=max(max(t.r,t.g),t.b);
  maxDelta=max(max(maxDelta,delta.z),delta.w);
  edges.xy*=step(0.5*maxDelta,delta.xy);
  gl_FragColor=vec4(edges,0.0,0.0);
}`;

const smaaWeightsVert = `
attribute vec3 position;
uniform vec2 u_texelSize;
varying vec2 v_uv;
varying vec4 v_offsets[3];
varying vec2 v_pixcoord;
void main(){
  v_uv=position.xy*0.5+0.5;
  v_pixcoord=v_uv/u_texelSize;
  v_offsets[0]=v_uv.xyxy+u_texelSize.xyxy*vec4(-0.25,0.125,1.25,0.125);
  v_offsets[1]=v_uv.xyxy+u_texelSize.xyxy*vec4(-0.125,0.25,-0.125,-1.25);
  v_offsets[2]=vec4(v_offsets[0].xz,v_offsets[1].yw)+vec4(-2.0,2.0,-2.0,2.0)*u_texelSize.xxyy*float(SMAA_MAX_SEARCH_STEPS);
  gl_Position=vec4(position,1.0);
}`;

const smaaWeightsFrag = `
#define SMAASampleLevelZeroOffset(tex,coord,offset) texture2D(tex,coord+float(offset)*u_texelSize,0.0)
uniform sampler2D u_edgesTexture;
uniform sampler2D u_areaTexture;
uniform sampler2D u_searchTexture;
uniform vec2 u_texelSize;
varying vec2 v_uv;
varying vec4 v_offsets[3];
varying vec2 v_pixcoord;
vec2 roundv(vec2 x){return sign(x)*floor(abs(x)+0.5);}
float SMAASearchLength(sampler2D searchTex,vec2 e,float bias,float scale){
  e.r=bias+e.r*scale;
  return 255.0*texture2D(searchTex,e,0.0).r;
}
float SMAASearchXLeft(sampler2D edgesTex,sampler2D searchTex,vec2 texcoord,float end){
  vec2 e=vec2(0.0,1.0);
  for(int i=0;i<SMAA_MAX_SEARCH_STEPS;i++){
    e=texture2D(edgesTex,texcoord,0.0).rg;
    texcoord-=vec2(2.0,0.0)*u_texelSize;
    if(!(texcoord.x>end&&e.g>0.8281&&e.r==0.0))break;
  }
  texcoord.x+=0.25*u_texelSize.x+3.0*u_texelSize.x;
  texcoord.x-=u_texelSize.x*SMAASearchLength(searchTex,e,0.0,0.5);
  return texcoord.x;
}
float SMAASearchXRight(sampler2D edgesTex,sampler2D searchTex,vec2 texcoord,float end){
  vec2 e=vec2(0.0,1.0);
  for(int i=0;i<SMAA_MAX_SEARCH_STEPS;i++){
    e=texture2D(edgesTex,texcoord,0.0).rg;
    texcoord+=vec2(2.0,0.0)*u_texelSize;
    if(!(texcoord.x<end&&e.g>0.8281&&e.r==0.0))break;
  }
  texcoord.x-=3.25*u_texelSize.x;
  texcoord.x+=u_texelSize.x*SMAASearchLength(searchTex,e,0.5,0.5);
  return texcoord.x;
}
float SMAASearchYUp(sampler2D edgesTex,sampler2D searchTex,vec2 texcoord,float end){
  vec2 e=vec2(1.0,0.0);
  for(int i=0;i<SMAA_MAX_SEARCH_STEPS;i++){
    e=texture2D(edgesTex,texcoord,0.0).rg;
    texcoord+=vec2(0.0,2.0)*u_texelSize;
    if(!(texcoord.y>end&&e.r>0.8281&&e.g==0.0))break;
  }
  texcoord.y-=3.25*u_texelSize.y;
  texcoord.y+=u_texelSize.y*SMAASearchLength(searchTex,e.gr,0.0,0.5);
  return texcoord.y;
}
float SMAASearchYDown(sampler2D edgesTex,sampler2D searchTex,vec2 texcoord,float end){
  vec2 e=vec2(1.0,0.0);
  for(int i=0;i<SMAA_MAX_SEARCH_STEPS;i++){
    e=texture2D(edgesTex,texcoord,0.0).rg;
    texcoord-=vec2(0.0,2.0)*u_texelSize;
    if(!(texcoord.y<end&&e.r>0.8281&&e.g==0.0))break;
  }
  texcoord.y+=3.25*u_texelSize.y;
  texcoord.y-=u_texelSize.y*SMAASearchLength(searchTex,e.gr,0.5,0.5);
  return texcoord.y;
}
vec2 SMAAArea(sampler2D areaTex,vec2 dist,float e1,float e2,float offset){
  vec2 texcoord=float(SMAA_AREATEX_MAX_DISTANCE)*roundv(4.0*vec2(e1,e2))+dist;
  texcoord=SMAA_AREATEX_PIXEL_SIZE*texcoord+(0.5*SMAA_AREATEX_PIXEL_SIZE);
  texcoord.y+=SMAA_AREATEX_SUBTEX_SIZE*offset;
  return texture2D(areaTex,texcoord,0.0).rg;
}
void main(){
  vec4 weights=vec4(0.0);
  vec2 e=texture2D(u_edgesTexture,v_uv).rg;
  if(e.g>0.0){
    vec2 coords;
    coords.x=SMAASearchXLeft(u_edgesTexture,u_searchTexture,v_offsets[0].xy,v_offsets[2].x);
    coords.y=v_offsets[1].y;
    vec2 d;
    d.x=coords.x;
    float e1=texture2D(u_edgesTexture,coords,0.0).r;
    coords.x=SMAASearchXRight(u_edgesTexture,u_searchTexture,v_offsets[0].zw,v_offsets[2].y);
    d.y=coords.x;
    d=d/u_texelSize.x-v_pixcoord.x;
    vec2 sqrt_d=sqrt(abs(d));
    coords.y-=u_texelSize.y;
    float e2=SMAASampleLevelZeroOffset(u_edgesTexture,coords,ivec2(1,0)).r;
    weights.rg=SMAAArea(u_areaTexture,sqrt_d,e1,e2,0.0);
  }
  if(e.r>0.0){
    vec2 coords;
    coords.y=SMAASearchYUp(u_edgesTexture,u_searchTexture,v_offsets[1].xy,v_offsets[2].z);
    coords.x=v_offsets[0].x;
    vec2 d;
    d.x=coords.y;
    float e1=texture2D(u_edgesTexture,coords,0.0).g;
    coords.y=SMAASearchYDown(u_edgesTexture,u_searchTexture,v_offsets[1].zw,v_offsets[2].w);
    d.y=coords.y;
    d=d/u_texelSize.y-v_pixcoord.y;
    vec2 sqrt_d=sqrt(abs(d));
    coords.y-=u_texelSize.y;
    float e2=SMAASampleLevelZeroOffset(u_edgesTexture,coords,ivec2(0,1)).g;
    weights.ba=SMAAArea(u_areaTexture,sqrt_d,e1,e2,0.0);
  }
  gl_FragColor=weights;
}`;

export class Smaa extends PostEffect {
  isActive = true;
  threshold = 0.5;
  private edgesRT!: WebGLRenderTarget;
  private weightsRT!: WebGLRenderTarget;
  private edgesMaterial!: RawShaderMaterial;
  private weightsMaterial!: RawShaderMaterial;

  override init(opts?: Record<string, unknown>) {
    this.sharedUniforms = {
      u_areaTexture: { value: null },
      u_searchTexture: { value: null },
    };
    super.init(opts);
    this.weightsRT = fboHelper.createRenderTarget(1, 1);
    this.edgesRT = fboHelper.createRenderTarget(1, 1);
    this.edgesMaterial = new RawShaderMaterial({
      uniforms: {
        u_texture: { value: null },
        u_texelSize: { value: new Vector2() },
        u_thresholds: { value: new Vector2() },
      },
      vertexShader: fboHelper.precisionPrefix + smaaEdgesVert,
      fragmentShader: fboHelper.precisionPrefix + smaaEdgesFrag,
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
    });
    this.weightsMaterial = new RawShaderMaterial({
      uniforms: {
        u_edgesTexture: { value: this.edgesRT.texture },
        u_areaTexture: this.sharedUniforms.u_areaTexture,
        u_searchTexture: this.sharedUniforms.u_searchTexture,
        u_texelSize: { value: new Vector2() },
      },
      vertexShader: fboHelper.precisionPrefix + smaaWeightsVert,
      fragmentShader: fboHelper.precisionPrefix + smaaWeightsFrag,
      defines: {
        SMAA_MAX_SEARCH_STEPS: "8",
        SMAA_AREATEX_MAX_DISTANCE: "16",
        SMAA_AREATEX_PIXEL_SIZE: "( 1.0 / vec2( 160.0, 560.0 ) )",
        SMAA_AREATEX_SUBTEX_SIZE: "( 1.0 / 7.0 )",
      },
      transparent: true,
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
    });
    this.material = fboHelper.createRawShaderMaterial({
      uniforms: {
        u_texture: { value: null },
        u_weightsTexture: { value: this.weightsRT.texture },
        u_texelSize: { value: new Vector2() },
      },
      vertexShader: fboHelper.precisionPrefix + smaaBlendVert,
      fragmentShader: fboHelper.precisionPrefix + smaaBlendFrag,
    });
  }

  setTextures(areaImg: HTMLImageElement, searchImg: HTMLImageElement) {
    const areaTex = new Texture(areaImg);
    areaTex.generateMipmaps = false;
    areaTex.flipY = false;
    areaTex.minFilter = LinearFilter;
    this.sharedUniforms.u_areaTexture.value = areaTex;

    const searchTex = new Texture(searchImg);
    searchTex.generateMipmaps = false;
    searchTex.flipY = false;
    searchTex.magFilter = NearestFilter;
    searchTex.minFilter = NearestFilter;
    this.sharedUniforms.u_searchTexture.value = searchTex;
  }

  updateTextures() {
    if (this.sharedUniforms.u_areaTexture.value) {
      (this.sharedUniforms.u_areaTexture.value as Texture).needsUpdate = true;
    }
    if (this.sharedUniforms.u_searchTexture.value) {
      (this.sharedUniforms.u_searchTexture.value as Texture).needsUpdate = true;
    }
  }

  override needsRender(): boolean {
    const t = this.sharedUniforms.u_areaTexture.value as Texture | null;
    return this.isActive ? !(t && t.needsUpdate) : false;
  }

  override render(ctx: PostContext, renderToScreen = false) {
    const w = ctx.width;
    const h = ctx.height;
    this.edgesRT.setSize(w, h);
    this.weightsRT.setSize(w, h);
    const state = fboHelper.getColorState();
    if (fboHelper.renderer) {
      fboHelper.renderer.autoClear = true;
      fboHelper.renderer.setClearColor(0, 0);
    }
    (this.edgesMaterial.uniforms.u_thresholds.value as Vector2).setScalar(this.threshold);
    this.edgesMaterial.uniforms.u_texelSize = ctx.sharedUniforms.u_texelSize;
    this.weightsMaterial.uniforms.u_texelSize = ctx.sharedUniforms.u_texelSize;
    this.material!.uniforms.u_texelSize = ctx.sharedUniforms.u_texelSize;
    this.edgesMaterial.uniforms.u_texture.value = ctx.fromTexture;
    fboHelper.render(this.edgesMaterial, this.edgesRT);
    fboHelper.render(this.weightsMaterial, this.weightsRT);
    fboHelper.setColorState(state);
    super.render(ctx, renderToScreen);
  }
}

const fxaaFrag = `
varying vec2 v_uv;
uniform sampler2D u_texture;
uniform vec2 u_texelSize;
void main(){
  vec2 rcp=u_texelSize;
  vec3 cM=texture2D(u_texture,v_uv).rgb;
  vec3 cN=texture2D(u_texture,v_uv+vec2(0.,-rcp.y)).rgb;
  vec3 cS=texture2D(u_texture,v_uv+vec2(0.,rcp.y)).rgb;
  vec3 cW=texture2D(u_texture,v_uv+vec2(-rcp.x,0.)).rgb;
  vec3 cE=texture2D(u_texture,v_uv+vec2(rcp.x,0.)).rgb;
  vec3 luma=vec3(0.299,0.587,0.114);
  float lM=dot(cM,luma);
  float lMin=min(lM,min(min(dot(cN,luma),dot(cS,luma)),min(dot(cW,luma),dot(cE,luma))));
  float lMax=max(lM,max(max(dot(cN,luma),dot(cS,luma)),max(dot(cW,luma),dot(cE,luma))));
  float range=lMax-lMin;
  if(range<max(0.0833,lMax*0.125)){
    gl_FragColor=vec4(cM,texture2D(u_texture,v_uv).a);
    return;
  }
  vec2 dir;
  dir.x=-((dot(cN,luma)-dot(cS,luma)));
  dir.y=(dot(cW,luma)-dot(cE,luma));
  float dirReduce=max((dot(cN,luma)+dot(cS,luma)+dot(cW,luma)+dot(cE,luma))*0.25*0.125,1.0/128.0);
  float rcpDirMin=1.0/(min(abs(dir.x),abs(dir.y))+dirReduce);
  dir=clamp(dir*rcpDirMin,vec2(-4.0),vec2(4.0))*rcp;
  vec3 rgbA=0.5*(texture2D(u_texture,v_uv+dir*(1.0/3.0-0.5)).rgb+texture2D(u_texture,v_uv+dir*(2.0/3.0-0.5)).rgb);
  vec3 rgbB=rgbA*0.5+0.25*(texture2D(u_texture,v_uv+dir*-0.5).rgb+texture2D(u_texture,v_uv+dir*0.5).rgb);
  float lB=dot(rgbB,luma);
  vec3 outColor=(lB<lMin||lB>lMax)?rgbA:rgbB;
  gl_FragColor=vec4(outColor,texture2D(u_texture,v_uv).a);
}`;

export class Fxaa extends PostEffect {
  isActive = true;

  override init(opts?: Record<string, unknown>) {
    super.init(opts);
    this.material = fboHelper.createRawShaderMaterial({
      uniforms: {
        u_texture: { value: null },
        u_texelSize: { value: new Vector2() },
      },
      fragmentShader: fxaaFrag,
    });
  }

  override needsRender(): boolean {
    return this.isActive;
  }

  override render(ctx: PostContext, renderToScreen = false) {
    this.material!.uniforms.u_texelSize = ctx.sharedUniforms.u_texelSize;
    super.render(ctx, renderToScreen);
  }
}

const bokehCocFrag = `
uniform sampler2D u_texture;
uniform sampler2D u_depthTexture;
uniform vec2 u_texelSize;
uniform float u_focusDistance;
uniform float u_lensCoeff;
uniform float u_maxCoC;
uniform float u_rcpMaxCoC;
uniform float u_cameraNear;
uniform float u_cameraFar;
varying vec2 v_uv;
float max3(vec3 xyz){return max(xyz.x,max(xyz.y,xyz.z));}
#ifndef USE_FLOAT
uniform float u_hashNoise;
float hash13(vec3 p3){
  p3=fract(p3*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
#endif
float getViewZ(vec2 uv){
  float depth=texture2D(u_depthTexture,uv).r*2.0-1.0;
  return 2.0*u_cameraNear*u_cameraFar/(u_cameraFar+u_cameraNear-depth*(u_cameraFar-u_cameraNear));
}
void main(){
  vec3 duv=u_texelSize.xyx*vec3(0.5,0.5,-0.5);
  vec3 c0=texture2D(u_texture,v_uv-duv.xy).rgb;
  vec3 c1=texture2D(u_texture,v_uv-duv.zy).rgb;
  vec3 c2=texture2D(u_texture,v_uv+duv.zy).rgb;
  vec3 c3=texture2D(u_texture,v_uv+duv.xy).rgb;
  vec4 depths=vec4(
    getViewZ(v_uv-duv.xy),
    getViewZ(v_uv-duv.zy),
    getViewZ(v_uv+duv.zy),
    getViewZ(v_uv+duv.xy)
  );
  vec4 cocs=(depths-u_focusDistance)*u_lensCoeff/depths;
  cocs=clamp(cocs,-u_maxCoC,u_maxCoC);
  vec4 weights=clamp(abs(cocs)*u_rcpMaxCoC,vec4(0.0),vec4(1.0));
  weights.x*=1.0/(max3(c0)+1.0);
  weights.y*=1.0/(max3(c1)+1.0);
  weights.z*=1.0/(max3(c2)+1.0);
  weights.w*=1.0/(max3(c3)+1.0);
  vec3 avg=(c0*weights.x+c1*weights.y+c2*weights.z+c3*weights.w)/dot(weights,vec4(1.0));
  float coc=dot(cocs,vec4(0.25));
  avg*=smoothstep(0.0,u_texelSize.y*2.0,abs(coc));
  gl_FragColor=vec4(avg,coc);
  #ifndef USE_FLOAT
  gl_FragColor=sign(gl_FragColor)*sqrt(abs(gl_FragColor));
  gl_FragColor=gl_FragColor*0.5+0.5+hash13(vec3(gl_FragCoord.xy,u_hashNoise))/255.0;
  #endif
}`;

const bokehSimFrag = `
const int kSampleCount=22;
vec2 kDiskKernel[kSampleCount];
void initKernel(){
  kDiskKernel[0]=vec2(0.0,0.0);
  kDiskKernel[1]=vec2(0.53333336,0.0);
  kDiskKernel[2]=vec2(0.3325279,0.4169768);
  kDiskKernel[3]=vec2(-0.11867785,0.5199616);
  kDiskKernel[4]=vec2(-0.48051673,0.2314047);
  kDiskKernel[5]=vec2(-0.48051673,-0.23140468);
  kDiskKernel[6]=vec2(-0.11867763,-0.51996166);
  kDiskKernel[7]=vec2(0.33252785,-0.4169769);
  kDiskKernel[8]=vec2(1.0,0.0);
  kDiskKernel[9]=vec2(0.90096885,0.43388376);
  kDiskKernel[10]=vec2(0.6234898,0.7818315);
  kDiskKernel[11]=vec2(0.22252098,0.9749279);
  kDiskKernel[12]=vec2(-0.22252095,0.9749279);
  kDiskKernel[13]=vec2(-0.62349,0.7818314);
  kDiskKernel[14]=vec2(-0.90096885,0.43388382);
  kDiskKernel[15]=vec2(-1.0,0.0);
  kDiskKernel[16]=vec2(-0.90096885,-0.43388376);
  kDiskKernel[17]=vec2(-0.6234896,-0.7818316);
  kDiskKernel[18]=vec2(-0.22252055,-0.974928);
  kDiskKernel[19]=vec2(0.2225215,-0.9749278);
  kDiskKernel[20]=vec2(0.6234897,-0.7818316);
  kDiskKernel[21]=vec2(0.90096885,-0.43388376);
}
uniform sampler2D u_cocTexture;
uniform vec2 u_cocTexelSize;
uniform float u_rcpAspect;
uniform float u_maxCoC;
varying vec2 v_uv;
void main(){
  initKernel();
  vec4 samp0=texture2D(u_cocTexture,v_uv);
  #ifndef USE_FLOAT
  samp0=samp0*2.0-1.0;
  samp0=sign(samp0)*samp0*samp0;
  #endif
  vec4 bgAcc=vec4(0.0);
  vec4 fgAcc=vec4(0.0);
  for(int si=0;si<kSampleCount;si++){
    vec2 disp=kDiskKernel[si]*u_maxCoC;
    float dist=length(disp);
    vec2 duv=vec2(disp.x*u_rcpAspect,disp.y);
    vec4 samp=texture2D(u_cocTexture,v_uv+duv);
    #ifndef USE_FLOAT
    samp=samp*2.0-1.0;
    samp=sign(samp)*samp*samp;
    #endif
    float bgCoC=max(min(samp0.a,samp.a),0.0);
    float margin=u_cocTexelSize.y*2.0;
    float bgWeight=clamp((bgCoC-dist+margin)/margin,0.0,1.0);
    float fgWeight=clamp((-samp.a-dist+margin)/margin,0.0,1.0);
    fgWeight*=step(u_cocTexelSize.y,-samp.a);
    bgAcc+=vec4(samp.rgb,1.0)*bgWeight;
    fgAcc+=vec4(samp.rgb,1.0)*fgWeight;
  }
  bgAcc.rgb/=bgAcc.a+step(bgAcc.a,0.0);
  fgAcc.rgb/=fgAcc.a+step(fgAcc.a,0.0);
  bgAcc.a=smoothstep(u_cocTexelSize.y,u_cocTexelSize.y*2.0,samp0.a);
  fgAcc.a*=3.14159265359/float(kSampleCount);
  vec3 rgb=mix(vec3(0.0),bgAcc.rgb,clamp(bgAcc.a,0.0,1.0));
  rgb=mix(rgb,fgAcc.rgb,clamp(fgAcc.a,0.0,1.0));
  float alpha=(1.0-clamp(bgAcc.a,0.0,1.0))*(1.0-clamp(fgAcc.a,0.0,1.0));
  gl_FragColor=vec4(rgb,alpha);
}`;

const bokehBlurFrag = `
uniform sampler2D u_bokehTexture;
uniform vec2 u_bokehTexelSize;
varying vec2 v_uv;
void main(){
  vec4 duv=u_bokehTexelSize.xyxy*vec4(1.0,1.0,-1.0,0.0);
  vec4 acc=texture2D(u_bokehTexture,v_uv-duv.xy);
  acc+=texture2D(u_bokehTexture,v_uv-duv.wy)*2.0;
  acc+=texture2D(u_bokehTexture,v_uv-duv.zy);
  acc+=texture2D(u_bokehTexture,v_uv+duv.zw)*2.0;
  acc+=texture2D(u_bokehTexture,v_uv)*4.0;
  acc+=texture2D(u_bokehTexture,v_uv+duv.xw)*2.0;
  acc+=texture2D(u_bokehTexture,v_uv+duv.zy);
  acc+=texture2D(u_bokehTexture,v_uv+duv.wy)*2.0;
  acc+=texture2D(u_bokehTexture,v_uv+duv.xy);
  gl_FragColor=acc*0.0625;
}`;

const bokehCompositeFrag = `
varying vec2 v_uv;
uniform sampler2D u_texture;
uniform sampler2D u_blurTexture;
uniform float u_amount;
void main(){
  vec4 cs=texture2D(u_texture,v_uv);
  vec4 cb=texture2D(u_blurTexture,v_uv);
  vec3 rgb=cs.rgb*cb.a+cb.rgb;
  gl_FragColor=mix(cs,vec4(rgb,cs.a),u_amount);
}`;

export class Bokeh extends PostEffect {
  amount = 1;
  fNumber = 0.07;
  focusDistance = 5;
  focalLength = 0.463;
  kFilmHeight = 36;
  quality = 1;
  useFloatTexture = false;
  useAdditionalBlur = true;

  private rt1: WebGLRenderTarget | null = null;
  private rt2!: WebGLRenderTarget;
  private rt3!: WebGLRenderTarget;
  private cocMaterial!: RawShaderMaterial;
  private simMaterial!: RawShaderMaterial;
  private blurMaterial!: RawShaderMaterial;
  private _prevFloat: boolean | null = null;

  override init(opts?: Record<string, unknown>) {
    this.sharedUniforms = {
      u_depthTexture: { value: null },
      u_texelSize: { value: null },
      u_focusDistance: { value: 0 },
      u_fNumber: { value: 0 },
      u_lensCoeff: { value: 0 },
      u_maxCoC: { value: 0 },
      u_rcpMaxCoC: { value: 0 },
      u_rcpAspect: { value: 0 },
      u_cameraNear: { value: 0 },
      u_cameraFar: { value: 0 },
      u_amount: { value: 0 },
      u_halfTexelSize: { value: new Vector2() },
    };
    super.init(opts);
    this.rt2 = fboHelper.createRenderTarget(1, 1);
    this.rt3 = fboHelper.createRenderTarget(1, 1);
    this.cocMaterial = fboHelper.createRawShaderMaterial({
      uniforms: {
        u_texture: { value: null },
        u_hashNoise: { value: 0 },
        u_depthTexture: this.sharedUniforms.u_depthTexture,
        u_texelSize: this.sharedUniforms.u_texelSize,
        u_focusDistance: this.sharedUniforms.u_focusDistance,
        u_lensCoeff: this.sharedUniforms.u_lensCoeff,
        u_maxCoC: this.sharedUniforms.u_maxCoC,
        u_rcpMaxCoC: this.sharedUniforms.u_rcpMaxCoC,
        u_cameraNear: this.sharedUniforms.u_cameraNear,
        u_cameraFar: this.sharedUniforms.u_cameraFar,
      },
      fragmentShader: bokehCocFrag,
    });
    this.simMaterial = fboHelper.createRawShaderMaterial({
      uniforms: {
        u_cocTexture: { value: null },
        u_cocTexelSize: this.sharedUniforms.u_halfTexelSize,
        u_rcpAspect: this.sharedUniforms.u_rcpAspect,
        u_maxCoC: this.sharedUniforms.u_maxCoC,
      },
      fragmentShader: bokehSimFrag,
    });
    this.blurMaterial = fboHelper.createRawShaderMaterial({
      uniforms: {
        u_bokehTexture: { value: null },
        u_bokehTexelSize: this.sharedUniforms.u_halfTexelSize,
      },
      fragmentShader: bokehBlurFrag,
    });
    this.material = fboHelper.createRawShaderMaterial({
      uniforms: {
        u_texture: { value: null },
        u_blurTexture: { value: null },
        u_amount: this.sharedUniforms.u_amount,
      },
      fragmentShader: bokehCompositeFrag,
    });
  }

  override needsRender(): boolean {
    return this.amount > 0;
  }

  override render(ctx: PostContext, renderToScreen = false) {
    const hw = Math.ceil(ctx.width / 2);
    const hh = Math.ceil(ctx.height / 2);
    if (this.rt2.width !== hw || this.rt2.height !== hh) {
      this.rt1?.setSize(hw, hh);
      this.rt2.setSize(hw, hh);
      this.rt3.setSize(hw, hh);
      (this.sharedUniforms.u_halfTexelSize.value as Vector2).set(1 / hw, 1 / hh);
    }

    const fl = this.focalLength;
    const fd = this.focusDistance;
    const lensCoeff = (fl * fl) / (this.fNumber * (fd - fl) * this.kFilmHeight * 2);
    const maxCoC = Math.min(0.05, (this.quality * 4 + 6) / ctx.height);

    this.sharedUniforms.u_amount.value = this.amount;
    this.sharedUniforms.u_texelSize.value = ctx.sharedUniforms.u_texelSize.value;
    this.sharedUniforms.u_depthTexture.value = ctx.sharedUniforms.u_sceneDepthTexture.value;
    this.sharedUniforms.u_cameraNear.value = ctx.sharedUniforms.u_cameraNear.value;
    this.sharedUniforms.u_cameraFar.value = ctx.sharedUniforms.u_cameraFar.value;
    this.sharedUniforms.u_focusDistance.value = fd;
    this.sharedUniforms.u_lensCoeff.value = lensCoeff;
    this.sharedUniforms.u_maxCoC.value = maxCoC;
    this.sharedUniforms.u_rcpMaxCoC.value = 1 / maxCoC;
    this.sharedUniforms.u_rcpAspect.value = ctx.height / ctx.width;

    if (this._prevFloat !== this.useFloatTexture || !this.rt1) {
      this.rt1?.dispose();
      this.rt1 = fboHelper.createRenderTarget(hw, hh, false, this.useFloatTexture || ctx.useFloatTexture);
      this.cocMaterial.defines.USE_FLOAT = this.useFloatTexture;
      this.cocMaterial.needsUpdate = true;
      this.simMaterial.defines.USE_FLOAT = this.useFloatTexture;
      this.simMaterial.needsUpdate = true;
      this._prevFloat = this.useFloatTexture;
    }

    ctx.fromTexture.minFilter = NearestFilter;
    ctx.fromTexture.magFilter = NearestFilter;
    this.cocMaterial.uniforms.u_hashNoise.value =
      ((this.cocMaterial.uniforms.u_hashNoise.value as number) + 1.2415) % 100;
    this.cocMaterial.uniforms.u_texture.value = ctx.fromTexture;
    fboHelper.render(this.cocMaterial, this.rt1);
    ctx.fromTexture.minFilter = LinearFilter;
    ctx.fromTexture.magFilter = LinearFilter;

    this.simMaterial.uniforms.u_cocTexture.value = this.rt1.texture;
    fboHelper.render(this.simMaterial, this.rt2);

    if (this.useAdditionalBlur) {
      this.blurMaterial.uniforms.u_bokehTexture.value = this.rt2.texture;
      fboHelper.render(this.blurMaterial, this.rt3);
    }
    this.material!.uniforms.u_blurTexture.value = this.useAdditionalBlur
      ? this.rt3.texture
      : this.rt2.texture;
    super.render(ctx, renderToScreen);
  }
}

const bloomHighPassFrag = `
uniform sampler2D u_texture;
uniform float u_luminosityThreshold;
uniform float u_smoothWidth;
uniform float u_lumaStrength;
uniform float u_selectiveStrength;
#ifdef USE_HALO
uniform vec2 u_texelSize;
uniform vec2 u_aspect;
uniform float u_haloWidth;
uniform float u_haloRGBShift;
uniform vec3 u_haloLeftColor;
uniform vec3 u_haloMidColor;
uniform vec3 u_haloRightColor;
uniform float u_haloStrength;
uniform float u_haloMaskInner;
uniform float u_haloMaskOuter;
#endif
varying vec2 v_uv;
void main(){
  vec4 texel=texture2D(u_texture,v_uv);
  float luma=dot(texel.xyz,vec3(0.299,0.587,0.114));
  float alpha=smoothstep(u_luminosityThreshold,u_luminosityThreshold+u_smoothWidth,luma);
  vec3 color=texel.rgb*(alpha*u_lumaStrength+texel.a*u_selectiveStrength);
  gl_FragColor=vec4(color,1.0);
  #ifdef USE_HALO
  vec2 toCenter=(v_uv-0.5)*u_aspect;
  vec2 ghostUv=1.0-(toCenter+0.5);
  vec2 ghostVec=vec2(0.5)-ghostUv;
  vec2 direction=normalize(ghostVec);
  vec2 haloVec=direction*u_haloWidth;
  vec3 distortion=vec3(-u_texelSize.x,0.0,u_texelSize.x)*u_haloRGBShift;
  float zoomBlurRatio=fract(atan(toCenter.y,toCenter.x)*40.0)*0.05+0.95;
  ghostUv*=zoomBlurRatio;
  vec2 haloUv=ghostUv+haloVec;
  vec3 halo=(
    texture2D(u_texture,haloUv+direction*distortion.r).rgb*u_haloLeftColor+
    texture2D(u_texture,haloUv+direction*distortion.g).rgb*u_haloMidColor+
    texture2D(u_texture,haloUv+direction*distortion.b).rgb*u_haloRightColor
  )*u_haloStrength*smoothstep(u_haloMaskInner,u_haloMaskOuter,length(toCenter));
  gl_FragColor.rgb+=halo;
  #endif
}`;

const bloomBlurFrag = `
varying vec2 v_uv;
uniform sampler2D u_texture;
uniform vec2 u_resolution;
uniform vec2 u_direction;
float gaussianPdf(in float x,in float sigma){
  return 0.39894*exp(-0.5*x*x/(sigma*sigma))/sigma;
}
void main(){
  vec2 invSize=1.0/u_resolution;
  float fSigma=float(SIGMA);
  float weightSum=gaussianPdf(0.0,fSigma);
  vec3 diffuseSum=texture2D(u_texture,v_uv).rgb*weightSum;
  for(int i=1;i<KERNEL_RADIUS;i++){
    float x=float(i);
    float w=gaussianPdf(x,fSigma);
    vec2 uvOffset=u_direction*invSize*x;
    diffuseSum+=(texture2D(u_texture,v_uv+uvOffset).rgb+texture2D(u_texture,v_uv-uvOffset).rgb)*w;
    weightSum+=2.0*w;
  }
  gl_FragColor=vec4(diffuseSum/weightSum,1.0);
}`;

const bloomCombineFrag = `
varying vec2 v_uv;
uniform sampler2D u_texture;
uniform sampler2D u_blurTexture0;
uniform sampler2D u_blurTexture1;
uniform sampler2D u_blurTexture2;
uniform sampler2D u_blurTexture3;
uniform sampler2D u_blurTexture4;
uniform float u_bloomWeights[5];
uniform float u_saturation;
#include <common>
vec3 dithering(vec3 color){
  float grid_position=rand(gl_FragCoord.xy);
  vec3 dither_shift_RGB=vec3(0.25/255.0,-0.25/255.0,0.25/255.0);
  dither_shift_RGB=mix(2.0*dither_shift_RGB,-2.0*dither_shift_RGB,grid_position);
  return color+dither_shift_RGB;
}
void main(){
  vec4 color=texture2D(u_texture,v_uv);
  vec3 bloomColor=(
    u_bloomWeights[0]*texture2D(u_blurTexture0,v_uv)+
    u_bloomWeights[1]*texture2D(u_blurTexture1,v_uv)+
    u_bloomWeights[2]*texture2D(u_blurTexture2,v_uv)+
    u_bloomWeights[3]*texture2D(u_blurTexture3,v_uv)+
    u_bloomWeights[4]*texture2D(u_blurTexture4,v_uv)
  ).rgb;
  float luma=dot(bloomColor,vec3(0.299,0.587,0.114));
  color.rgb+=mix(vec3(luma),bloomColor,u_saturation);
  color.rgb=dithering(color.rgb);
  gl_FragColor=color;
}`;

export class Bloom extends PostEffect {
  readonly ITERATION = 5;
  USE_HD = true;
  amount = 1;
  radius = 0;
  threshold = 0.1;
  smoothWidth = 1;
  lumaStrength = 0.5;
  selectiveStrength = 1;
  saturation = 1;
  haloWidth = 0.8;
  haloRGBShift = 0.03;
  haloStrength = 0.21;
  haloLeftColorHex = "#ff0000";
  haloMidColorHex = "#00ff00";
  haloRightColorHex = "#0000ff";
  haloLeftColor = new Color();
  haloMidColor = new Color();
  haloRightColor = new Color();
  haloMaskInner = 0.3;
  haloMaskOuter = 0.5;

  private highPassMaterial!: RawShaderMaterial;
  private highPassRT!: WebGLRenderTarget;
  private renderTargetsH: WebGLRenderTarget[] = [];
  private renderTargetsV: WebGLRenderTarget[] = [];
  private blurMaterials: RawShaderMaterial[] = [];
  private directionX = new Vector2(1, 0);
  private directionY = new Vector2(0, 1);

  override init(opts?: Record<string, unknown>) {
    super.init(opts);
    const floatType = this.USE_HD ? HalfFloatType : false;
    this.highPassRT = fboHelper.createRenderTarget(1, 1, !this.USE_HD, floatType);
    this.highPassMaterial = fboHelper.createRawShaderMaterial({
      uniforms: {
        u_texture: { value: null },
        u_luminosityThreshold: { value: 1 },
        u_smoothWidth: { value: 1 },
        u_lumaStrength: { value: 1 },
        u_selectiveStrength: { value: 1 },
        u_haloWidth: { value: 1 },
        u_haloRGBShift: { value: 1 },
        u_haloLeftColor: { value: this.haloLeftColor },
        u_haloMidColor: { value: this.haloMidColor },
        u_haloRightColor: { value: this.haloRightColor },
        u_haloStrength: { value: 1 },
        u_haloMaskInner: { value: 1 },
        u_haloMaskOuter: { value: 1 },
        u_texelSize: { value: new Vector2() },
        u_aspect: { value: new Vector2() },
      },
      fragmentShader: bloomHighPassFrag,
    });

    for (const rt of this.renderTargetsH) rt.dispose();
    for (const rt of this.renderTargetsV) rt.dispose();
    this.renderTargetsH.length = 0;
    this.renderTargetsV.length = 0;
    this.blurMaterials.length = 0;
    for (let i = 0; i < this.ITERATION; i++) {
      this.renderTargetsH.push(fboHelper.createRenderTarget(1, 1, false, floatType));
      this.renderTargetsV.push(fboHelper.createRenderTarget(1, 1, false, floatType));
      const r = 3 + i * 2;
      this.blurMaterials[i] = fboHelper.createRawShaderMaterial({
        uniforms: {
          u_texture: { value: null },
          u_resolution: { value: new Vector2() },
          u_direction: { value: null },
        },
        fragmentShader: bloomBlurFrag,
        defines: { KERNEL_RADIUS: r, SIGMA: r },
      });
    }

    this.material = fboHelper.createRawShaderMaterial({
      uniforms: {
        u_texture: { value: null },
        u_bloomStrength: { value: 1 },
        u_bloomWeights: { value: [0, 0, 0, 0, 0] },
        u_saturation: { value: 0 },
        u_blurTexture0: { value: this.renderTargetsV[0].texture },
        u_blurTexture1: { value: this.renderTargetsV[1].texture },
        u_blurTexture2: { value: this.renderTargetsV[2].texture },
        u_blurTexture3: { value: this.renderTargetsV[3].texture },
        u_blurTexture4: { value: this.renderTargetsV[4].texture },
      },
      fragmentShader: bloomCombineFrag,
      blending: NoBlending,
    });
  }

  override needsRender(): boolean {
    return !!this.amount;
  }

  override render(ctx: PostContext, renderToScreen = false) {
    const w = ctx.width;
    const h = ctx.height;
    let rw = Math.ceil(w / 2);
    let rh = Math.ceil(h / 2);
    if (rw !== this.highPassRT.width || rh !== this.highPassRT.height) {
      this.highPassRT.setSize(rw, rh);
      for (let i = 0; i < this.ITERATION; i++) {
        this.renderTargetsH[i].setSize(rw, rh);
        this.renderTargetsV[i].setSize(rw, rh);
        (this.blurMaterials[i].uniforms.u_resolution.value as Vector2).set(rw, rh);
        rw = Math.max(1, Math.ceil(rw / 2));
        rh = Math.max(1, Math.ceil(rh / 2));
      }
    }

    const u = this.highPassMaterial.uniforms;
    u.u_texture.value = ctx.fromTexture;
    u.u_luminosityThreshold.value = this.threshold;
    u.u_smoothWidth.value = this.smoothWidth;
    u.u_lumaStrength.value = this.lumaStrength;
    u.u_selectiveStrength.value = this.selectiveStrength;
    u.u_haloWidth.value = this.haloWidth;
    u.u_haloRGBShift.value = this.haloRGBShift * w;

    const lc = this.haloLeftColor.setStyle(this.haloLeftColorHex);
    const mc = this.haloMidColor.setStyle(this.haloMidColorHex);
    const rc = this.haloRightColor.setStyle(this.haloRightColorHex);
    const sr = lc.r + mc.r + rc.r;
    const sg = lc.g + mc.g + rc.g;
    const sb = lc.b + mc.b + rc.b;
    lc.setRGB(sr ? lc.r / sr : 1, sg ? lc.g / sg : 0, sb ? lc.b / sb : 0);
    mc.setRGB(sr ? mc.r / sr : 0, sg ? mc.g / sg : 1, sb ? mc.b / sb : 0);
    rc.setRGB(sr ? rc.r / sr : 0, sg ? rc.g / sg : 0, sb ? rc.b / sb : 1);

    u.u_haloStrength.value = this.haloStrength;
    u.u_haloMaskInner.value = this.haloMaskInner;
    u.u_haloMaskOuter.value = this.haloMaskOuter;
    u.u_texelSize = ctx.sharedUniforms.u_texelSize;
    u.u_aspect = ctx.sharedUniforms.u_aspect;

    const useHalo = this.haloStrength > 0;
    const scale = (h / Math.sqrt(w * w + h * h)) * 2;
    (u.u_aspect.value as Vector2).set((w / h) * scale, scale);
    this.material!.uniforms.u_saturation.value = this.saturation;
    if (this.highPassMaterial.defines.USE_HALO !== useHalo) {
      this.highPassMaterial.defines.USE_HALO = useHalo;
      this.highPassMaterial.needsUpdate = true;
    }

    fboHelper.render(this.highPassMaterial, this.highPassRT);

    let inputRT = this.highPassRT;
    for (let i = 0; i < this.ITERATION; i++) {
      const bm = this.blurMaterials[i];
      bm.uniforms.u_texture.value = inputRT.texture;
      bm.uniforms.u_direction.value = this.directionX;
      fboHelper.render(bm, this.renderTargetsH[i]);
      bm.uniforms.u_texture.value = this.renderTargetsH[i].texture;
      bm.uniforms.u_direction.value = this.directionY;
      fboHelper.render(bm, this.renderTargetsV[i]);
      inputRT = this.renderTargetsV[i];
    }

    const weights = this.material!.uniforms.u_bloomWeights.value as number[];
    for (let i = 0; i < this.ITERATION; i++) {
      const f = (this.ITERATION - i) / this.ITERATION;
      weights[i] =
        (this.amount * (f + (1.2 - f * 2) * this.radius)) / Math.pow(2, this.ITERATION - i - 1);
    }

    super.render(ctx, renderToScreen);
  }
}

const appleEfxFrag = `
uniform sampler2D u_texture;
uniform float u_padding;
uniform vec2 u_resolution;
uniform vec2 u_coverAspect;
uniform float u_time;
uniform float u_amount;
uniform float u_pulse;
uniform vec2 u_pulseCenter;
uniform sampler2D u_lmsTexture;
varying vec2 v_uv;
#include <getBlueNoise>
float sdBox(in vec2 p,in vec2 b){
  vec2 d=abs(p)-b;
  return length(max(d,0.0))+min(max(d.x,d.y),0.0);
}
#include <linearstep>
void main(){
  vec3 bnoise=getBlueNoise(gl_FragCoord.xy);
  vec2 aspect=vec2(u_resolution.x/u_resolution.y,1.);
  vec2 glowUv=(v_uv-0.5)*u_coverAspect*2.;
  float angle=u_time*-5.;
  mat2 rot=mat2(cos(angle),-sin(angle),sin(angle),cos(angle));
  glowUv=clamp(rot*glowUv*.5+.5,vec2(0.),vec2(1.));
  vec3 c0=texture2D(u_lmsTexture,vec2(0.,.5)).rgb;
  vec3 c1=texture2D(u_lmsTexture,vec2(1./6.,.5)).rgb;
  vec3 c2=texture2D(u_lmsTexture,vec2(2./6.,.5)).rgb;
  vec3 c3=texture2D(u_lmsTexture,vec2(3./6.,.5)).rgb;
  vec3 glowColor=mix(mix(c3,c2,glowUv.x),mix(c0,c1,glowUv.x),glowUv.y);
  glowColor*=glowColor*glowColor*2.;
  vec2 wp=(v_uv-u_pulseCenter)*aspect;
  float wl=length(aspect);
  float wpl=wl-length(wp);
  float wsl=0.5*wl;
  float wel=0.5*wl;
  float wtl=wl+wsl+wel;
  float wt=u_pulse*wtl-wl+wpl;
  float w0=smoothstep(0.,wsl,wt);
  float w1=smoothstep(wsl+wel,wsl,wt);
  float wd=abs(wt-wsl);
  float wave=w0*w1*u_amount;
  vec2 waveDir=length(wp)>0.0001?normalize(wp):vec2(0.,1.);
  vec2 borderUv=(v_uv-0.5)*u_resolution+waveDir*wave*0.01*u_resolution.x;
  float d=pow(linearstep(0.0,u_padding*2.5,sdBox(borderUv,u_resolution*0.5-u_padding*2.)-u_padding),3.0);
  float d2=pow(linearstep(0.0,u_padding*5.5,sdBox(borderUv,u_resolution*0.5-u_padding*3.)-u_padding*1.5),5.);
  vec4 base=texture2D(u_texture,v_uv+waveDir*smoothstep(0.,0.4,abs(wd))*wave*-0.005);
  vec3 color=pow(base.rgb,vec3(2.2));
  float glow=(0.001+d+d2*0.5)*5.;
  color=min(color+u_amount*glowColor*glow+wave*(d*0.25+d2*0.25+glowColor*0.05),1.);
  float lumGlow=dot(glowColor,vec3(0.2126,0.7152,0.0722))*glow;
  gl_FragColor=vec4(pow(color,vec3(1.0/2.2))+bnoise*0.004,min(1.,base.a+lumGlow+wave*(d+d2*0.5+0.05)));
}`;

export class AppleEfx extends PostEffect {
  amount = 0;
  wasActive = false;
  pulse = 0;
  pulseCenter = new Vector2();
  colors = [
    new Color("#ff9cff").convertSRGBToLinear(),
    new Color("#ff9638").convertSRGBToLinear(),
    new Color("#ffff22").convertSRGBToLinear(),
    new Color("#54ffff").convertSRGBToLinear(),
  ];
  lmsTexture!: Texture;

  override init(opts?: Record<string, unknown>) {
    super.init(opts);
    const data = new Float32Array(24);
    const put = (idx: number, c: Color) => {
      data[idx * 4 + 0] = c.r;
      data[idx * 4 + 1] = c.g;
      data[idx * 4 + 2] = c.b;
      data[idx * 4 + 3] = 1;
    };
    put(0, this.colors[0]);
    put(1, this.colors[1]);
    put(2, this.colors[2]);
    put(3, this.colors[3]);
    put(4, this.colors[0]);
    const avg = this.colors[0]
      .clone()
      .lerp(this.colors[1], 0.5)
      .lerp(this.colors[2].clone().lerp(this.colors[3], 0.5), 0.5);
    put(5, avg);
    this.lmsTexture = fboHelper.createDataTexture(data, 6, 1, true, true);
    this.lmsTexture.wrapS = RepeatWrapping;
    this.lmsTexture.wrapT = RepeatWrapping;

    this.material = fboHelper.createRawShaderMaterial({
      uniforms: {
        u_texture: { value: null },
        u_resolution: { value: new Vector2(1, 1) },
        u_amount: { value: 1 },
        u_coverAspect: { value: new Vector2(1, 1) },
        u_padding: { value: 100 },
        u_time: properties.sharedUniforms.u_time,
        u_lmsTexture: { value: this.lmsTexture },
        u_pulse: { value: this.pulse },
        u_pulseCenter: { value: this.pulseCenter },
        ...blueNoise.sharedUniforms,
      },
      fragmentShader: appleEfxFrag,
    });
  }

  override needsRender(): boolean {
    const active = this.amount > 0 || this.pulse < 1;
    if (active && !this.wasActive) this.pulse = 0;
    this.wasActive = active;
    return active;
  }

  override render(ctx: PostContext, renderToScreen = false) {
    this.pulse = math.saturate(this.pulse + properties.deltaTime * 0.5);
    const u = this.material!.uniforms;
    u.u_pulse.value = this.pulse;
    (u.u_pulseCenter.value as Vector2).set(1.001, 1 - scrollManager.scrollBarCenter);
    u.u_amount.value = ease.sineIn(this.amount);
    (u.u_resolution.value as Vector2).copy(ctx.sharedUniforms.u_resolution.value);
    u.u_padding.value = Math.min(50, Math.min(properties.width, properties.height) * 0.1);
    const ratio =
      (Math.min(properties.height / Math.max(1, properties.width), 1) /
        Math.sqrt(properties.width * properties.width + properties.height * properties.height || 1)) *
      Math.max(properties.width, properties.height);
    (u.u_coverAspect.value as Vector2).set(
      (properties.width / Math.max(1, properties.height)) * ratio,
      ratio
    );
    super.render(ctx, renderToScreen);
  }
}

const taaFrag = `
uniform sampler2D u_texture;
uniform sampler2D u_historyTexture;
uniform highp sampler2D u_velocityTexture;
uniform vec2 u_resolution;
uniform float u_historyWeight;
varying vec2 v_uv;
vec2 unpackRGBATo2Half(const in vec4 v){
  return vec2(v.x+(v.y/255.0),v.z+(v.w/255.0));
}
vec4 SampleHistoryCatmullRom(sampler2D tex,vec2 uv,vec2 texelSize){
  vec2 position=uv*u_resolution;
  vec2 centerPosition=floor(position-0.5)+0.5;
  vec2 f=position-centerPosition;
  vec2 f2=f*f;
  vec2 f3=f2*f;
  vec2 w0=f2-0.5*(f3+f);
  vec2 w1=1.5*f3-2.5*f2+1.0;
  vec2 w3=0.5*(f3-f2);
  vec2 w2=1.0-w0-w1-w3;
  vec2 s0=w0+w1;
  vec2 s1=w2+w3;
  vec2 f0=w1/s0;
  vec2 f1=w3/s1;
  vec2 t0=(centerPosition-1.0+f0)*texelSize;
  vec2 t1=(centerPosition+1.0+f1)*texelSize;
  return(texture2D(tex,vec2(t0.x,t0.y))*s0.x+texture2D(tex,vec2(t1.x,t0.y))*s1.x)*s0.y+
        (texture2D(tex,vec2(t0.x,t1.y))*s0.x+texture2D(tex,vec2(t1.x,t1.y))*s1.x)*s1.y;
}
void main(){
  vec2 texelSize=1.0/u_resolution;
  vec2 velocity=unpackRGBATo2Half(texture2D(u_velocityTexture,v_uv))-0.5;
  vec2 previousPixelPos=v_uv-velocity;
  vec4 currentColor=texture2D(u_texture,v_uv);
  vec4 historyColor=SampleHistoryCatmullRom(u_historyTexture,previousPixelPos,texelSize);
  if(any(lessThan(previousPixelPos,vec2(0.0)))||any(greaterThan(previousPixelPos,vec2(1.0)))){
    historyColor=currentColor;
  }
  vec4 minColor=vec4(9999.0);
  vec4 maxColor=vec4(-9999.0);
  for(int x=-1;x<=1;++x){
    for(int y=-1;y<=1;++y){
      vec4 n=texture2D(u_texture,v_uv+vec2(x,y)*texelSize);
      minColor=min(minColor,n);
      maxColor=max(maxColor,n);
    }
  }
  historyColor=clamp(historyColor,minColor,maxColor);
  gl_FragColor=currentColor*(1.0-u_historyWeight)+historyColor*u_historyWeight;
}`;

export class TAA extends PostEffect {
  isActive = true;
  isDebugActive = true;
  needsReset = false;
  private historyRT: WebGLRenderTarget | null = null;

  override init(opts?: Record<string, unknown>) {
    super.init(opts);
    this.material = fboHelper.createRawShaderMaterial({
      uniforms: {
        u_texture: { value: null },
        u_historyTexture: { value: null },
        u_resolution: properties.sharedUniforms.u_resolution,
        u_velocityTexture: { value: null },
        u_historyWeight: { value: 0.8 },
        ...blueNoise.sharedUniforms,
      },
      fragmentShader: taaFrag,
    });
  }

  override needsRender(): boolean {
    if (!this.isActive || !this.isDebugActive) {
      this.needsReset = true;
    }
    return this.isActive && this.isDebugActive;
  }

  override render(ctx: PostContext) {
    const w = ctx.toRenderTarget.width;
    const h = ctx.toRenderTarget.height;
    if (!this.historyRT) {
      this.historyRT = ctx.toRenderTarget.clone();
      this.historyRT.setSize(w, h);
      this.needsReset = true;
    } else if (this.historyRT.width !== w || this.historyRT.height !== h) {
      this.historyRT.setSize(w, h);
      this.needsReset = true;
    }

    if (this.needsReset) {
      fboHelper.copy(ctx.fromTexture, this.historyRT);
      this.needsReset = false;
      return;
    }

    this.material!.uniforms.u_historyTexture.value = this.historyRT.texture;
    this.material!.uniforms.u_texture.value = ctx.fromTexture;
    this.material!.uniforms.u_velocityTexture.value = ctx.sceneRenderTarget._velocityTexture || null;
    fboHelper.render(this.material!, ctx.toRenderTarget);
    fboHelper.copy(ctx.toRenderTarget.texture, this.historyRT);
    ctx.swap();
  }
}

const finalColorFrag = `
varying vec2 v_uv;
uniform sampler2D u_texture;
uniform vec3 u_bgColor;
uniform float u_opacity;
uniform float u_vignetteFrom;
uniform float u_vignetteTo;
uniform vec2 u_vignetteAspect;
uniform vec3 u_vignetteColor;
uniform float u_saturation;
uniform float u_contrast;
uniform float u_brightness;
uniform vec3 u_tintColor;
uniform float u_tintOpacity;
uniform float u_ditherSeed;
uniform float u_debugAlpha;
float hash13(vec3 p3){
  p3=fract(p3*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
vec3 screenBlend(vec3 cb,vec3 cs){return cb+cs-(cb*cs);}
vec3 colorDodge(vec3 cb,vec3 cs){
  return mix(min(vec3(1.0),cb/(1.0-cs)),vec3(1.0),step(vec3(1.0),cs));
}
void main(){
  vec4 texel=pow(texture2D(u_texture,v_uv),vec4(2.2));
  vec3 color=texel.rgb;
  float luma=dot(color,vec3(0.299,0.587,0.114));
  color=mix(vec3(luma),color,1.0+u_saturation);
  color=clamp(0.5+(1.0+u_contrast)*(color-0.5),0.,1.);
  color+=u_brightness;
  color=mix(color,screenBlend(colorDodge(color,u_tintColor),u_tintColor),u_tintOpacity);
  float d=length((v_uv-0.5)*u_vignetteAspect)*2.0;
  color=mix(color,u_vignetteColor,smoothstep(u_vignetteFrom,u_vignetteTo,d));
  gl_FragColor=vec4(mix(u_bgColor,color,u_opacity),1.0);
  gl_FragColor.rgb=mix(gl_FragColor.rgb,texel.aaa,u_debugAlpha);
  gl_FragColor.rgb=min(vec3(1.),pow(gl_FragColor.rgb,vec3(1.0/2.2))+hash13(vec3(gl_FragCoord.xy,u_ditherSeed))/255.0);
}`;

const preloaderOverlayFrag = `
varying vec2 v_uv;
uniform sampler2D u_texture;
uniform float u_hideRatio;
uniform float u_maskRatio;
uniform vec2 u_resolution;
uniform vec2 u_viewportResolution;
#include <getBlueNoise>
#include <sampleBlurSRGB>
void main(){
  vec3 bnoise=getBlueNoise(gl_FragCoord.xy);
  float a=u_resolution.x/u_resolution.y*0.2;
  float l=1.+a;
  float s=0.6;
  float x=v_uv.y+v_uv.x*a;
  float mask=smoothstep(0.,s,u_maskRatio*(l+s)-x)*smoothstep(s,0.,(u_maskRatio-1.)*(l+s)-x);
  float blurRadius=pow((1.-x/l),2.)*50.*u_viewportResolution.y/1080.*(1.-u_hideRatio);
  vec3 sceneColor=sampleBlurSRGB(u_texture,v_uv,1./u_resolution,blurRadius,bnoise.z).rgb;
  vec3 color=mix(vec3(0.0676,0.1063,0.0429),sceneColor,mask);
  gl_FragColor=vec4(pow(color,vec3(1.0/2.2)),1.);
}`;

export class FinalEffect extends PostEffect {
  vignetteFrom = 0.6;
  vignetteTo = 1.6;
  vignetteAspect = new Vector2();
  vignetteColor = new Color();
  saturation = 1;
  contrast = 0;
  brightness = 1;
  tintColor = new Color();
  tintOpacity = 1;
  bgColor = new Color();
  opacity = 1;
  debugAlpha = false;
  private preloaderMaterial!: RawShaderMaterial;

  override init(opts?: Record<string, unknown>) {
    super.init(opts);
    this.material = fboHelper.createRawShaderMaterial({
      uniforms: {
        u_texture: { value: null },
        u_vignetteFrom: { value: 0 },
        u_vignetteTo: { value: 0 },
        u_vignetteAspect: { value: this.vignetteAspect },
        u_vignetteColor: { value: this.vignetteColor },
        u_saturation: { value: 0 },
        u_contrast: { value: 0 },
        u_brightness: { value: 0 },
        u_tintColor: { value: this.tintColor },
        u_tintOpacity: { value: 0 },
        u_bgColor: { value: this.bgColor },
        u_opacity: { value: 0 },
        u_ditherSeed: { value: 0 },
        u_debugAlpha: { value: 0 },
      },
      fragmentShader: finalColorFrag,
    });
    this.preloaderMaterial = fboHelper.createRawShaderMaterial({
      uniforms: {
        u_texture: { value: null },
        u_resolution: properties.sharedUniforms.u_resolution,
        u_viewportResolution: properties.sharedUniforms.u_viewportResolution,
        u_hideRatio: { value: 0 },
        u_maskRatio: { value: 0 },
        ...blueNoise.sharedUniforms,
      },
      fragmentShader: preloaderOverlayFrag,
      defines: { BLUR_SAMPLE: 6 },
    });
  }

  override render(ctx: PostContext, renderToScreen = false) {
    const w = ctx.width;
    const h = ctx.height;
    const u = this.material!.uniforms;
    u.u_vignetteFrom.value = this.vignetteFrom;
    u.u_vignetteTo.value = this.vignetteTo;
    const scale = h / Math.sqrt(w * w + h * h);
    this.vignetteAspect.set((w / h) * scale, scale);
    u.u_saturation.value = this.saturation - 1;
    u.u_contrast.value = this.contrast;
    u.u_brightness.value = this.brightness - 1;
    u.u_tintOpacity.value = this.tintOpacity;
    u.u_opacity.value = this.opacity;
    u.u_debugAlpha.value = this.debugAlpha ? 1 : 0;
    u.u_ditherSeed.value = Math.random() * 1000;
    u.u_texture.value = ctx.fromTexture;

    const reveal = settings.SKIP_ANIMATION ? 1 : math.fit(properties.startTime, 0, 1, 0, 1);
    if (reveal === 1) {
      fboHelper.render(this.material!, renderToScreen ? null : ctx.toRenderTarget);
      ctx.swap();
    } else {
      fboHelper.render(this.material!, ctx.toRenderTarget);
      ctx.swap();
      this.preloaderMaterial.uniforms.u_texture.value = ctx.fromTexture;
      this.preloaderMaterial.uniforms.u_hideRatio.value = reveal;
      this.preloaderMaterial.uniforms.u_maskRatio.value = math.fit(reveal, 0, 0.5, 0, 1);
      fboHelper.render(this.preloaderMaterial, renderToScreen ? null : ctx.toRenderTarget);
      ctx.swap();
    }
  }
}
