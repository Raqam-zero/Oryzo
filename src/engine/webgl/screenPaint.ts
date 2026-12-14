import { RawShaderMaterial, Texture, Vector2, Vector3, Vector4, WebGLRenderTarget } from "three";
import { browser } from "../core/browser";
import { input } from "../core/input";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { blueNoise } from "./blueNoise";
import { blur } from "./blur";
import { fboHelper } from "./fboHelper";
import { PostContext, PostEffect } from "./taaCamera";

const screenPaintFrag = `
uniform sampler2D u_lowPaintTexture;
uniform sampler2D u_prevPaintTexture;
uniform vec2 u_paintTexelSize;
uniform vec4 u_drawFrom;
uniform vec4 u_drawTo;
uniform float u_pushStrength;
uniform vec3 u_dissipations;
uniform vec2 u_vel;
varying vec2 v_uv;
vec2 sdSegment(in vec2 p,in vec2 a,in vec2 b){
  vec2 pa=p-a,ba=b-a;
  float h=clamp(dot(pa,ba)/dot(ba,ba),0.0,1.0);
  return vec2(length(pa-ba*h),h);
}
#ifdef USE_NOISE
uniform float u_curlScale;
uniform float u_curlStrength;
vec2 hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.xx+p3.yz)*p3.zy)*2.0-1.0;
}
vec3 noised(in vec2 p){
  vec2 i=floor(p);
  vec2 f=fract(p);
  vec2 u=f*f*f*(f*(f*6.0-15.0)+10.0);
  vec2 du=30.0*f*f*(f*(f-2.0)+1.0);
  vec2 ga=hash(i+vec2(0.0,0.0));
  vec2 gb=hash(i+vec2(1.0,0.0));
  vec2 gc=hash(i+vec2(0.0,1.0));
  vec2 gd=hash(i+vec2(1.0,1.0));
  float va=dot(ga,f-vec2(0.0,0.0));
  float vb=dot(gb,f-vec2(1.0,0.0));
  float vc=dot(gc,f-vec2(0.0,1.0));
  float vd=dot(gd,f-vec2(1.0,1.0));
  return vec3(
    va+u.x*(vb-va)+u.y*(vc-va)+u.x*u.y*(va-vb-vc+vd),
    ga+u.x*(gb-ga)+u.y*(gc-ga)+u.x*u.y*(ga-gb-gc+gd)+du*(u.yx*(va-vb-vc+vd)+vec2(vb,vc)-va)
  );
}
#endif
void main(){
  vec2 res=sdSegment(gl_FragCoord.xy,u_drawFrom.xy,u_drawTo.xy);
  vec2 radiusWeight=mix(u_drawFrom.zw,u_drawTo.zw,res.y);
  float d=1.0-smoothstep(-0.01,radiusWeight.x,res.x);
  vec4 lowData=texture2D(u_lowPaintTexture,v_uv);
  vec2 velInv=(0.5-lowData.xy)*u_pushStrength;
  #ifdef USE_NOISE
  vec3 noise3=noised(gl_FragCoord.xy*u_curlScale*(1.0-lowData.xy));
  vec2 noise=noised(gl_FragCoord.xy*u_curlScale*(2.0-lowData.xy*(0.5+noise3.x)+noise3.yz*0.1)).yz;
  velInv+=noise*(lowData.z+lowData.w)*u_curlStrength;
  #endif
  vec4 data=texture2D(u_prevPaintTexture,v_uv+velInv*u_paintTexelSize);
  data.xy-=0.5;
  vec4 delta=(u_dissipations.xxyz-1.0)*data;
  vec2 newVel=u_vel*d;
  delta+=vec4(newVel,radiusWeight.yy*d);
  delta.zw=sign(delta.zw)*max(vec2(0.004),abs(delta.zw));
  data+=delta;
  data.xy+=0.5;
  gl_FragColor=clamp(data,vec4(0.0),vec4(1.0));
}`;

const _v = new Vector2();

class ScreenPaint {
  private _lowRT!: WebGLRenderTarget;
  private _lowBlurRT!: WebGLRenderTarget;
  private _prevRT!: WebGLRenderTarget;
  private _currRT!: WebGLRenderTarget;
  private _material!: RawShaderMaterial;
  private _fromDraw = new Vector4();
  private _toDraw = new Vector4();

  drawEnabled = true;
  needsMouseDown = false;
  enabled = true;
  minRadius = 0;
  maxRadius = 100;
  radiusDistanceRange = 100;
  pushStrength = 25;
  accelerationDissipation = 0.8;
  velocityDissipation = 0.985;
  weight1Dissipation = 0.985;
  weight2Dissipation = 0.75;
  useNoise = true;
  curlScale = 0.06;
  curlStrength = 1.75;
  private _prevUseNoise: boolean | null = null;

  sharedUniforms = {
    u_paintTexelSize: { value: new Vector2() },
    u_prevPaintTexture: { value: null as Texture | null },
    u_currPaintTexture: { value: null as Texture | null },
    u_lowPaintTexture: { value: null as Texture | null },
  };

  init() {
    this._lowRT?.dispose();
    this._lowBlurRT?.dispose();
    this._prevRT?.dispose();
    this._currRT?.dispose();
    this._lowRT = fboHelper.createRenderTarget(1, 1);
    this._lowBlurRT = fboHelper.createRenderTarget(1, 1);
    this._prevRT = fboHelper.createRenderTarget(1, 1);
    this._currRT = fboHelper.createRenderTarget(1, 1);
    this.sharedUniforms.u_lowPaintTexture.value = this._lowRT.texture;
    this._material = new RawShaderMaterial({
      uniforms: {
        u_lowPaintTexture: { value: this._lowRT.texture },
        u_prevPaintTexture: this.sharedUniforms.u_prevPaintTexture,
        u_paintTexelSize: this.sharedUniforms.u_paintTexelSize,
        u_drawFrom: { value: this._fromDraw },
        u_drawTo: { value: this._toDraw },
        u_pushStrength: { value: 0 },
        u_curlScale: { value: 0 },
        u_curlStrength: { value: 0 },
        u_vel: { value: new Vector2() },
        u_dissipations: { value: new Vector3() },
      },
      vertexShader: fboHelper.vertexShader,
      fragmentShader: fboHelper.precisionPrefix + screenPaintFrag,
    });
  }

  resize(width: number, height: number) {
    const w = Math.max(1, width >> 2);
    const h = Math.max(1, height >> 2);
    const lw = Math.max(1, width >> 4);
    const lh = Math.max(1, height >> 4);
    if (w !== this._currRT.width || h !== this._currRT.height) {
      this._currRT.setSize(w, h);
      this._prevRT.setSize(w, h);
      this._lowRT.setSize(lw, lh);
      this._lowBlurRT.setSize(lw, lh);
      this.sharedUniforms.u_paintTexelSize.value.set(1 / w, 1 / h);
      this.clear();
    }
  }

  clear = () => {
    fboHelper.clearColor(0.5, 0.5, 0, 0, this._lowRT);
    fboHelper.clearColor(0.5, 0.5, 0, 0, this._lowBlurRT);
    fboHelper.clearColor(0.5, 0.5, 0, 0, this._currRT);
    (this._material.uniforms.u_vel.value as Vector2).set(0, 0);
  };

  update(dt: number) {
    if (!this.enabled) return;
    if (this.useNoise !== this._prevUseNoise) {
      this._material.defines.USE_NOISE = this.useNoise;
      this._material.needsUpdate = true;
      this._prevUseNoise = this.useNoise;
    }

    const w = this._currRT.width;
    const h = this._currRT.height;
    const prev = this._prevRT;
    this._prevRT = this._currRT;
    this._currRT = prev;
    this.sharedUniforms.u_prevPaintTexture.value = this._prevRT.texture;
    this.sharedUniforms.u_currPaintTexture.value = this._currRT.texture;
    (this._material.uniforms.u_drawFrom.value as Vector4).z = (
      this._material.uniforms.u_drawTo.value as Vector4
    ).z;

    const dist = input.mousePixelXY.distanceTo(input.prevMousePixelXY);
    let radius = math.fit(dist, 0, this.radiusDistanceRange, this.minRadius, this.maxRadius);
    if (
      !input.hadMoved ||
      !this.drawEnabled ||
      ((this.needsMouseDown || browser.isMobile) && (!input.isDown || !input.wasDown))
    ) {
      radius = 0;
    }
    radius = (radius / Math.max(1, properties.viewportHeight)) * h;

    this._material.uniforms.u_pushStrength.value = this.pushStrength;
    this._material.uniforms.u_curlScale.value = this.curlScale;
    this._material.uniforms.u_curlStrength.value = this.curlStrength;
    (this._material.uniforms.u_dissipations.value as Vector3).set(
      this.velocityDissipation,
      this.weight1Dissipation,
      this.weight2Dissipation
    );
    this._fromDraw.copy(this._toDraw);
    this._toDraw.set(((input.mouseXY.x + 1) * w) / 2, ((input.mouseXY.y + 1) * h) / 2, radius, 1);
    _v.set(this._toDraw.x - this._fromDraw.x, this._toDraw.y - this._fromDraw.y).multiplyScalar(
      dt * 0.8
    );
    (this._material.uniforms.u_vel.value as Vector2)
      .multiplyScalar(this.accelerationDissipation)
      .add(_v);

    fboHelper.render(this._material, this._currRT);
    fboHelper.copy(this._currRT.texture, this._lowRT);
    blur.blur(4, 1, this._lowRT, this._lowBlurRT);
  }
}

export const screenPaint = new ScreenPaint();

const screenPaintDistortionFrag = `
uniform sampler2D u_texture;
uniform sampler2D u_screenPaintTexture;
uniform vec2 u_screenPaintTexelSize;
uniform float u_amount;
uniform float u_rgbShift;
uniform float u_multiplier;
uniform float u_colorMultiplier;
uniform float u_shade;
varying vec2 v_uv;
#include <getBlueNoise>
void main(){
  vec3 bnoise=getBlueNoise(gl_FragCoord.xy+vec2(17.,29.));
  vec4 data=texture2D(u_screenPaintTexture,v_uv);
  float weight=(data.z+data.w)*0.5;
  vec2 vel=(0.5-data.xy-0.001)*2.*weight;
  vec4 color=vec4(0.0);
  vec2 velocity=vel*u_amount/4.0*u_screenPaintTexelSize*u_multiplier;
  vec2 uv=v_uv+bnoise.xy*velocity;
  for(int i=0;i<9;i++){
    color+=texture2D(u_texture,uv);
    uv+=velocity;
  }
  color/=9.;
  color.rgb+=sin(vec3(vel.x+vel.y)*40.0+vec3(0.0,2.0,4.0)*u_rgbShift)*smoothstep(0.4,-0.9,weight)*u_shade*max(abs(vel.x),abs(vel.y))*u_colorMultiplier;
  gl_FragColor=color;
}`;

export class ScreenPaintDistortion extends PostEffect {
  amount = 20;
  rgbShift = 1;
  multiplier = 1.25;
  colorMultiplier = 1;
  shade = 1.25;
  override renderOrder = 10;

  override init(opts?: Record<string, unknown>) {
    super.init(opts);
    this.material = fboHelper.createRawShaderMaterial({
      uniforms: {
        u_texture: { value: null },
        u_screenPaintTexture: screenPaint.sharedUniforms.u_currPaintTexture,
        u_screenPaintTexelSize: screenPaint.sharedUniforms.u_paintTexelSize,
        u_amount: { value: 0 },
        u_rgbShift: { value: 0 },
        u_multiplier: { value: 0 },
        u_colorMultiplier: { value: 0 },
        u_shade: { value: 0 },
        ...blueNoise.sharedUniforms,
      },
      fragmentShader: screenPaintDistortionFrag,
    });
  }

  override needsRender(): boolean {
    return this.amount > 0;
  }

  override render(ctx: PostContext, renderToScreen = false) {
    const u = this.material!.uniforms;
    u.u_amount.value = this.amount;
    u.u_rgbShift.value = this.rgbShift;
    u.u_multiplier.value = this.multiplier;
    u.u_colorMultiplier.value = this.colorMultiplier;
    u.u_shade.value = this.shade;
    super.render(ctx, renderToScreen);
  }
}
