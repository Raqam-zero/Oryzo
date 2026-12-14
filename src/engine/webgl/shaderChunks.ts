import { ShaderChunk } from "three";

class ShaderHelper {
  glslifyStrip(src: string): string {
    return src.replace(/#define\sGLSLIFY\s./g, "");
  }

  addChunk(name: string, src: string) {
    (ShaderChunk as Record<string, string>)[name] = this.glslifyStrip(src);
  }
}

export const shaderHelper = new ShaderHelper();

export const textureBicubicShader = `
vec4 cubic(float v){
  vec4 n=vec4(1.0,2.0,3.0,4.0)-v;
  vec4 s=n*n*n;
  float x=s.x;
  float y=s.y-4.0*s.x;
  float z=s.z-4.0*s.y+6.0*s.x;
  float w=6.0-x-y-z;
  return vec4(x,y,z,w);
}
vec4 textureBicubic(sampler2D t,vec2 texCoords,vec2 textureSize){
  vec2 invTexSize=1.0/textureSize;
  texCoords=texCoords*textureSize-0.5;
  vec2 fxy=fract(texCoords);
  texCoords-=fxy;
  vec4 xcubic=cubic(fxy.x);
  vec4 ycubic=cubic(fxy.y);
  vec4 c=texCoords.xxyy+vec2(-0.5,1.5).xyxy;
  vec4 s=vec4(xcubic.xz+xcubic.yw,ycubic.xz+ycubic.yw);
  vec4 offset=c+vec4(xcubic.yw,ycubic.yw)/s;
  offset*=invTexSize.xxyy;
  vec4 sample0=texture2D(t,offset.xz);
  vec4 sample1=texture2D(t,offset.yz);
  vec4 sample2=texture2D(t,offset.xw);
  vec4 sample3=texture2D(t,offset.yw);
  float sx=s.x/(s.x+s.y);
  float sy=s.z/(s.z+s.w);
  return mix(mix(sample3,sample2,sx),mix(sample1,sample0,sx),sy);
}
vec4 textureBicubic(sampler2D t,vec2 texCoords,vec2 textureSize,vec4 clampRect){
  vec2 invTexSize=1.0/textureSize;
  texCoords=texCoords*textureSize-0.5;
  vec2 fxy=fract(texCoords);
  texCoords-=fxy;
  vec4 xcubic=cubic(fxy.x);
  vec4 ycubic=cubic(fxy.y);
  vec4 c=texCoords.xxyy+vec2(-0.5,1.5).xyxy;
  vec4 s=vec4(xcubic.xz+xcubic.yw,ycubic.xz+ycubic.yw);
  vec4 offset=c+vec4(xcubic.yw,ycubic.yw)/s;
  offset*=invTexSize.xxyy;
  vec4 sample0=texture2D(t,clamp(offset.xz,clampRect.xy,clampRect.zw));
  vec4 sample1=texture2D(t,clamp(offset.yz,clampRect.xy,clampRect.zw));
  vec4 sample2=texture2D(t,clamp(offset.xw,clampRect.xy,clampRect.zw));
  vec4 sample3=texture2D(t,clamp(offset.yw,clampRect.xy,clampRect.zw));
  float sx=s.x/(s.x+s.y);
  float sy=s.z/(s.z+s.w);
  return mix(mix(sample3,sample2,sx),mix(sample1,sample0,sx),sy);
}`;

export const sampleBlurShader = `
vec4 sampleBlur(sampler2D tex,vec2 uv,vec2 texelSize,float blurAmount,float n){
  const float G=2.39996323;
  float gc=cos(G);
  float gs=sin(G);
  mat2 rot=mat2(gc,gs,-gs,gc);
  float initialAngle=n*6.28318530718;
  vec2 d=vec2(cos(initialAngle),sin(initialAngle));
  float sn=1.0/sqrt(float(BLUR_SAMPLE));
  vec2 s=texelSize*blurAmount*sn;
  vec4 c=vec4(0.);
  for(int i=0;i<BLUR_SAMPLE;i++){
    float r=sqrt(float(i+1));
    c+=texture2D(tex,uv+d*r*s);
    d=rot*d;
  }
  return c/float(BLUR_SAMPLE);
}`;

export const sampleBlurSRGBShader = `
vec4 sampleBlurSRGB(sampler2D tex,vec2 uv,vec2 texelSize,float blurAmount,float n){
  const float G=2.39996323;
  float gc=cos(G);
  float gs=sin(G);
  mat2 rot=mat2(gc,gs,-gs,gc);
  float initialAngle=n*6.28318530718;
  vec2 d=vec2(cos(initialAngle),sin(initialAngle));
  float sn=1.0/sqrt(float(BLUR_SAMPLE));
  vec2 s=texelSize*blurAmount*sn;
  vec4 c=vec4(0.);
  for(int i=0;i<BLUR_SAMPLE;i++){
    float r=sqrt(float(i+1));
    vec4 c0=texture2D(tex,uv+d*r*s);
    c0.rgb=pow(c0.rgb,vec3(2.2));
    c+=c0;
    d=rot*d;
  }
  return c/float(BLUR_SAMPLE);
}`;

export const hsb2rgbShader = `
vec3 hsb2rgb(vec3 c){
  vec4 K=vec4(1.,2./3.,1./3.,3.);
  vec3 p=abs(fract(K.xyz+c.x)*6.-K.w);
  return c.z*mix(K.xxx,clamp(p-K.x,0.,1.),c.y);
}`;

export const rgb2hsbShader = `
vec3 rgb2hsb(vec3 c){
  vec4 K=vec4(0.0,-1.0/3.0,2.0/3.0,-1.0);
  vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));
  vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));
  float d=q.x-min(q.w,q.y);
  float e=1.0e-10;
  return vec3(abs(q.z+(q.w-q.y)/(6.0*d+e)),d/(q.x+e),q.x);
}`;

export const linearstepShader = `
float linearstep(float edge0,float edge1,float x){
  return clamp((x-edge0)/(edge1-edge0),0.,1.);
}`;

export const sampleHarmonicsShader = `
#ifndef TAU
#define TAU 6.2831852
#endif
float calcHarmonic(float amp,float pha,float freq,float t){
  return cos(t*freq+(pha-.5)*TAU)*amp;
}
float calcHarmonic(vec2 amp,vec2 pha,vec2 freq,float t){
  vec2 h=cos(t*freq+(pha-.5)*TAU)*amp;
  return h.x+h.y;
}
float sampleHarmonics(sampler2D tex,vec2 uv,vec2 freq,float t,float s){
  vec4 h=texture2D(tex,uv);
  return calcHarmonic(h.rb,h.ga,freq,t)*s;
}
float sampleHarmonics(sampler2D t0,sampler2D t1,vec2 uv,vec3 f,float t,float s){
  vec4 r=texture2D(t0,uv);
  return r.r+calcHarmonic(r.g,r.b,f.x,t)*s+sampleHarmonics(t1,uv,f.yz,t,s);
}`;

export const sdCappedConeShader = `
float sdCappedCone(vec3 p,vec3 a,vec3 b,float ra,float rb){
  float rba=rb-ra;
  float baba=dot(b-a,b-a);
  float papa=dot(p-a,p-a);
  float paba=dot(p-a,b-a)/baba;
  float x=sqrt(papa-paba*paba*baba);
  float cax=max(0.0,x-((paba<0.5)?ra:rb));
  float cay=abs(paba-0.5)-0.5;
  float k=rba*rba+baba;
  float f=clamp((rba*(x-ra)+paba*baba)/k,0.0,1.0);
  float cbx=x-ra-f*rba;
  float cby=paba-f;
  float s=(cbx<0.0&&cay<0.0)?-1.0:1.0;
  return s*sqrt(min(cax*cax+cay*cay*baba,cbx*cbx+cby*cby*baba));
}`;

export const perturbNormalArbShader = `
vec3 perturbNormalArb(vec3 surf_pos,vec3 surf_norm,vec2 dHdxy,float faceDirection){
  vec3 vSigmaX=normalize(dFdx(surf_pos.xyz));
  vec3 vSigmaY=normalize(dFdy(surf_pos.xyz));
  vec3 vN=surf_norm;
  vec3 R1=cross(vSigmaY,vN);
  vec3 R2=cross(vN,vSigmaX);
  float fDet=dot(vSigmaX,R1)*faceDirection;
  vec3 vGrad=sign(fDet)*(dHdxy.x*R1+dHdxy.y*R2);
  return normalize(abs(fDet)*surf_norm-vGrad);
}`;

export const cart2PolarShader = `
vec2 cart2Polar(vec3 n){
  vec2 uv;
  uv.x=atan(n.z,n.x)*0.15915494+0.5;
  uv.y=asin(n.y)*0.31830988618+0.5;
  return uv;
}`;

export const acesShader = `
vec3 aces(vec3 color){
  const mat3 ACESInputMat=mat3(vec3(0.59719,0.07600,0.02840),vec3(0.35458,0.90834,0.13383),vec3(0.04823,0.01566,0.83777));
  const mat3 ACESOutputMat=mat3(vec3(1.60475,-0.10208,-0.00327),vec3(-0.53108,1.10813,-0.07276),vec3(-0.07367,-0.00605,1.07602));
  color=ACESInputMat*color;
  color=RRTAndODTFit(color);
  color=ACESOutputMat*color;
  return clamp(color,0.,1.);
}`;

export const taaJitteringVert = `
varying vec4 v_currentFramePosition;
varying vec4 v_previousFramePosition;
#ifdef USE_TAA
uniform mat4 viewProjectionMatrix;
uniform mat4 viewProjectionMatrixJittered;
uniform mat4 prevViewProjectionMatrix;
uniform mat4 prevModelMatrix;
void getTAAPositions(vec3 pos,out vec4 outJitteredPosition,out vec4 currentFramePosition,out vec4 previousFramePosition){
  vec4 worldPosition=modelMatrix*vec4(pos,1.0);
  currentFramePosition=viewProjectionMatrix*worldPosition;
  vec4 prevWorldPosition=prevModelMatrix*vec4(pos,1.0);
  previousFramePosition=prevViewProjectionMatrix*prevWorldPosition;
  outJitteredPosition=viewProjectionMatrixJittered*modelMatrix*vec4(pos,1.0);
}
#else
void getTAAPositions(vec3 pos,out vec4 outJitteredPosition,out vec4 currentFramePosition,out vec4 previousFramePosition){
  outJitteredPosition=projectionMatrix*modelViewMatrix*vec4(pos,1.0);
  currentFramePosition=outJitteredPosition;
  previousFramePosition=outJitteredPosition;
}
#endif`;

export const taaJitteringFragPars = `
layout(location=1) out vec4 pc_fragVelocity;
#define gl_FragVelocity pc_fragVelocity
vec4 pack2HalfToRGBA(const in vec2 v){
  vec4 r=vec4(v.x,fract(v.x*255.0),v.y,fract(v.y*255.0));
  return vec4(r.x-r.y/255.0,r.y,r.z-r.w/255.0,r.w);
}
#ifdef USE_TAA
varying vec4 v_currentFramePosition;
varying vec4 v_previousFramePosition;
vec4 calcTAAVelocity(){
  vec4 newPos=v_currentFramePosition;
  vec4 oldPos=v_previousFramePosition;
  newPos/=newPos.w;
  oldPos/=oldPos.w;
  vec2 velocity=(newPos.xy-oldPos.xy)*0.5;
  return pack2HalfToRGBA(velocity+0.5);
}
#else
vec4 calcTAAVelocity(){
  return pack2HalfToRGBA(vec2(0.5));
}
#endif`;

export const taaJitteringFrag = `gl_FragVelocity=calcTAAVelocity();`;

export function registerBaseShaderChunks() {
  shaderHelper.addChunk("textureBicubic", textureBicubicShader);
  shaderHelper.addChunk("sampleBlur", sampleBlurShader);
  shaderHelper.addChunk("sampleBlurSRGB", sampleBlurSRGBShader);
  shaderHelper.addChunk("hsb2rgb", hsb2rgbShader);
  shaderHelper.addChunk("rgb2hsb", rgb2hsbShader);
  shaderHelper.addChunk("linearstep", linearstepShader);
  shaderHelper.addChunk("sampleHarmonics", sampleHarmonicsShader);
  shaderHelper.addChunk("sdCappedCone", sdCappedConeShader);
  shaderHelper.addChunk("perturbNormalArb", perturbNormalArbShader);
  shaderHelper.addChunk("cart2Polar", cart2PolarShader);
  shaderHelper.addChunk("aces", acesShader);
  shaderHelper.addChunk("taaJitteringVert", taaJitteringVert);
  shaderHelper.addChunk("taaJitteringFragPars", taaJitteringFragPars);
  shaderHelper.addChunk("taaJitteringFrag", taaJitteringFrag);
}
