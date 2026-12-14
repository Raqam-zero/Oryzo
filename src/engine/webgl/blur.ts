import { Color, RawShaderMaterial, Texture, Vector2, Vector4, WebGLRenderTarget } from "three";
import { properties } from "../core/properties";
import { blueNoise } from "./blueNoise";
import { fboHelper } from "./fboHelper";
import { PostContext, PostEffect } from "./taaCamera";

const blur9VaryingVertexShader = `
attribute vec3 position;
uniform vec2 u_delta;
varying vec2 v_uv[9];
void main(){
  vec2 uv=position.xy*0.5+0.5;
  v_uv[0]=uv;
  vec2 delta=u_delta;
  v_uv[1]=uv-delta;
  v_uv[2]=uv+delta;
  delta+=u_delta;
  v_uv[3]=uv-delta;
  v_uv[4]=uv+delta;
  delta+=u_delta;
  v_uv[5]=uv-delta;
  v_uv[6]=uv+delta;
  delta+=u_delta;
  v_uv[7]=uv-delta;
  v_uv[8]=uv+delta;
  gl_Position=vec4(position,1.0);
}`;

const blur9VaryingFragmentShader = `
uniform sampler2D u_texture;
varying vec2 v_uv[9];
void main(){
  vec4 color=texture2D(u_texture,v_uv[0])*0.1633;
  color+=texture2D(u_texture,v_uv[1])*0.1531;
  color+=texture2D(u_texture,v_uv[2])*0.1531;
  color+=texture2D(u_texture,v_uv[3])*0.12245;
  color+=texture2D(u_texture,v_uv[4])*0.12245;
  color+=texture2D(u_texture,v_uv[5])*0.0918;
  color+=texture2D(u_texture,v_uv[6])*0.0918;
  color+=texture2D(u_texture,v_uv[7])*0.051;
  color+=texture2D(u_texture,v_uv[8])*0.051;
  gl_FragColor=color;
}`;

const blur9FragmentShader = `
uniform sampler2D u_texture;
uniform vec2 u_delta;
varying vec2 v_uv;
void main(){
  vec4 color=texture2D(u_texture,v_uv)*0.1633;
  vec2 delta=u_delta;
  color+=texture2D(u_texture,v_uv-delta)*0.1531;
  color+=texture2D(u_texture,v_uv+delta)*0.1531;
  delta+=u_delta;
  color+=texture2D(u_texture,v_uv-delta)*0.12245;
  color+=texture2D(u_texture,v_uv+delta)*0.12245;
  delta+=u_delta;
  color+=texture2D(u_texture,v_uv-delta)*0.0918;
  color+=texture2D(u_texture,v_uv+delta)*0.0918;
  delta+=u_delta;
  color+=texture2D(u_texture,v_uv-delta)*0.051;
  color+=texture2D(u_texture,v_uv+delta)*0.051;
  gl_FragColor=color;
}`;

class BlurPass {
  private material: RawShaderMaterial | null = null;
  private blur9Material: RawShaderMaterial | null = null;

  getBlur9Material() {
    if (!this.blur9Material) {
      const highVaryings = fboHelper.MAX_VARYING_VECTORS > 8;
      this.blur9Material = new RawShaderMaterial({
        uniforms: {
          u_texture: { value: null },
          u_delta: { value: new Vector2() },
        },
        vertexShader: highVaryings
          ? fboHelper.precisionPrefix + blur9VaryingVertexShader
          : fboHelper.vertexShader,
        fragmentShader:
          fboHelper.precisionPrefix +
          (highVaryings ? blur9VaryingFragmentShader : blur9FragmentShader),
        depthWrite: false,
        depthTest: false,
      });
    }
    return this.blur9Material;
  }

  blur(
    radius: number,
    downScale: number,
    src: WebGLRenderTarget,
    tmp: WebGLRenderTarget,
    out?: WebGLRenderTarget,
    keepOutSize = false
  ) {
    const scale = 0.25;
    const w = Math.ceil(src.width * downScale) || 1;
    const h = Math.ceil(src.height * downScale) || 1;
    if (!this.material) this.material = this.getBlur9Material();
    if (w !== tmp.width || h !== tmp.height) tmp.setSize(w, h);
    let dest = out;
    if (dest) {
      if (!keepOutSize) dest.setSize(src.width, src.height);
    } else {
      dest = src;
    }

    this.material.uniforms.u_texture.value = src.texture || src;
    (this.material.uniforms.u_delta.value as Vector2).set((radius / w) * scale, 0);
    fboHelper.render(this.material, tmp);

    this.material.uniforms.u_texture.value = tmp.texture;
    (this.material.uniforms.u_delta.value as Vector2).set(0, (radius / h) * scale);
    fboHelper.render(this.material, dest);
  }
}

export const blur = new BlurPass();

const blurBoxVert = `
attribute vec3 position;
attribute vec2 uv;
uniform vec4 u_rect;
uniform vec2 u_boxSize;
varying vec2 v_xy;
void main(){
  vec2 pos=position.xy*.5+.5;
  pos=mix(u_rect.xy,u_rect.xy+u_rect.zw,pos);
  gl_Position=vec4(pos,0.,1.);
  v_xy=vec2(uv.x,1.-uv.y)*u_boxSize;
}`;

const blurBoxFrag = `
uniform sampler2D u_texture;
uniform vec2 u_posA;
uniform vec2 u_dir;
uniform float u_length;
uniform vec2 u_texelSize;
uniform vec2 u_blurRadii;
uniform vec3 u_color;
uniform float u_colorAlphaA;
uniform float u_colorAlphaB;
uniform vec2 u_boxSize;
uniform float u_radius;
uniform float u_outline;
varying vec2 v_xy;
#include <linearstep>
#include <getBlueNoise>
#include <sampleBlur>
float sdRoundedBox(in vec2 p,in vec2 b,in float r){
  vec2 q=abs(p)-b+r;
  return min(max(q.x,q.y),0.0)+length(max(q,0.0))-r;
}
void main(){
  vec3 bnoise=getBlueNoise(gl_FragCoord.xy);
  vec2 uv=gl_FragCoord.xy*u_texelSize;
  float ratio=clamp(dot(v_xy-u_posA.xy,u_dir)/u_length,0.,1.);
  float sdf=sdRoundedBox(v_xy-u_boxSize.xy*0.5,u_boxSize*.5,u_radius);
  float roundedBox=smoothstep(1.5,0.,sdf);
  float blurRadius=mix(u_blurRadii.x,u_blurRadii.y,ratio)*roundedBox;
  vec4 color=sampleBlur(u_texture,uv,u_texelSize,blurRadius,bnoise.z);
  float colorAlpha=mix(u_colorAlphaA,u_colorAlphaB,ratio)*roundedBox;
  color.rgb=mix(color.rgb,u_color,colorAlpha);
  float outline=smoothstep(-1.5,0.,sdf)*roundedBox;
  vec2 boxUv=v_xy/u_boxSize;
  color.rgb+=outline*linearstep(0.,2.,2.-boxUv.x-boxUv.y)*max(u_colorAlphaA,u_colorAlphaB)*u_outline;
  gl_FragColor=color;
}`;

interface BoxConfig {
  blurRadiusA: number;
  blurRadiusB: number;
  posA: Vector2;
  posB: Vector2;
  x: number;
  y: number;
  width: number;
  height: number;
  color: Color;
  colorAlphaA: number;
  colorAlphaB: number;
  outline: number;
}

class BlurBox extends PostEffect {
  override renderOrder = 50;
  blurRadiusA = 0;
  blurRadiusB = 0;
  posA = new Vector2();
  posB = new Vector2();
  x = 0;
  y = 0;
  width = 0;
  height = 0;
  color = new Color();
  colorAlphaA = 0;
  colorAlphaB = 0;
  outline = 0;
  useExtra = false;
  extra: BoxConfig = {
    blurRadiusA: 0,
    blurRadiusB: 0,
    posA: new Vector2(),
    posB: new Vector2(),
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    color: new Color(),
    colorAlphaA: 0,
    colorAlphaB: 0,
    outline: 0,
  };

  override init(opts?: Record<string, unknown>) {
    super.init(opts);
    this.material = fboHelper.createRawShaderMaterial({
      uniforms: {
        u_texture: { value: null },
        u_rect: { value: new Vector4() },
        u_posA: { value: this.posA },
        u_dir: { value: new Vector2() },
        u_length: { value: 0 },
        u_texelSize: { value: null },
        u_blurRadii: { value: new Vector2() },
        u_color: { value: new Color() },
        u_colorAlphaA: { value: 1 },
        u_colorAlphaB: { value: 1 },
        u_boxSize: { value: new Vector2() },
        u_radius: { value: 0 },
        u_outline: { value: 0 },
        ...blueNoise.sharedUniforms,
      },
      vertexShader: blurBoxVert,
      fragmentShader: blurBoxFrag,
    });
    this.material.defines.BLUR_SAMPLE = 16;
  }

  override needsRender(): boolean {
    return (
      this.blurRadiusA > 0 ||
      this.blurRadiusB > 0 ||
      this.colorAlphaA > 0 ||
      this.colorAlphaB > 0 ||
      this.useExtra
    );
  }

  reset() {
    this.blurRadiusA = 0;
    this.blurRadiusB = 0;
    this.colorAlphaA = 0;
    this.colorAlphaB = 0;
    this.outline = 0;
    this.useExtra = false;
  }

  anchor(range: { screenX: number; screenY: number; width: number; height: number }, offsetY = 0) {
    this.x = range.screenX;
    this.y = range.screenY + offsetY;
    this.width = range.width;
    this.height = range.height;
    this.posA.set(0, 0);
    this.posB.set(0, properties.viewportHeight);
  }

  private _updateUniforms(ctx: PostContext, box: BoxConfig) {
    const h = ctx.height;
    const vw = properties.viewportWidth || 1;
    const vh = properties.viewportHeight || 1;
    const u = this.material!.uniforms;
    u.u_texture.value = ctx.fromTexture as Texture;
    (u.u_rect.value as Vector4).set(
      (box.x / vw) * 2 - 1,
      1 - ((box.y + box.height) / vh) * 2,
      (box.width / vw) * 2,
      (box.height / vh) * 2
    );
    (u.u_boxSize.value as Vector2).set(box.width, box.height);
    const diff = box.posB.clone().sub(box.posA);
    (u.u_dir.value as Vector2).copy(diff).normalize();
    u.u_length.value = Math.max(0.1, diff.length());
    u.u_texelSize.value = ctx.texelSize;
    (u.u_blurRadii.value as Vector2).set(box.blurRadiusA, box.blurRadiusB).multiplyScalar(h);
    (u.u_color.value as Color).copy(box.color).convertLinearToSRGB();
    u.u_colorAlphaA.value = box.colorAlphaA;
    u.u_colorAlphaB.value = box.colorAlphaB;
    u.u_outline.value = box.outline;
  }

  override render(ctx: PostContext, renderToScreen = false) {
    const u = this.material!.uniforms;
    const target = renderToScreen ? null : ctx.toRenderTarget;
    this._updateUniforms(ctx, this);
    u.u_radius.value = 0;
    fboHelper.copy(ctx.fromTexture, target);
    fboHelper.renderGeometry(fboHelper.quadGeom, this.material!, target);
    if (this.useExtra) {
      this._updateUniforms(ctx, this.extra);
      u.u_radius.value = Math.min(this.extra.width, this.extra.height) / 2;
      fboHelper.renderGeometry(fboHelper.quadGeom, this.material!, target);
    }
    ctx.swap();
  }
}

export const blurBox = new BlurBox();
