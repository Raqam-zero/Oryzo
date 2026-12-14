import {
  AddEquation,
  Color,
  CustomBlending,
  LinearSRGBColorSpace,
  Mesh,
  Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  SrcAlphaFactor,
  Vector2,
  ZeroFactor,
} from "three";
import { properties } from "../core/properties";
import { cameraControls, ClippingMesh } from "./cameraControls";
import { fboHelper } from "./fboHelper";
import { shaderHelper } from "./shaderChunks";
import { blueNoise } from "./blueNoise";

const getBgColorChunk = `
uniform vec3 u_bgColor0;
uniform vec3 u_bgColor1;
uniform vec2 u_bgOffset;
uniform vec2 u_bgSize;
uniform float u_clearColorRatio;
uniform vec3 u_clearColor;
vec3 getBgColor(float noise){
  vec2 aspect=vec2(1.0,u_resolution.y/u_resolution.x);
  vec2 screenUv=gl_FragCoord.xy/u_resolution-u_bgOffset;
  screenUv*=aspect;
  float d=length(screenUv/u_bgSize);
  d=clamp(d,0.0,1.0);
  vec3 color=mix(u_bgColor0,u_bgColor1,pow(1.0-d,4.0))+noise/255.0;
  color=mix(color,u_clearColor,u_clearColorRatio);
  return color;
}`;

const bgVert = `
varying vec2 v_uv;
void main(){
  gl_Position=vec4(position.xy,0.0,1.0);
  v_uv=position.xy*0.5+0.5;
}`;

const bgFrag = `
uniform vec2 u_resolution;
uniform float u_opacity;
#include <getBlueNoise>
#include <getBgColor>
void main(){
  vec3 blueNoise=getBlueNoise(gl_FragCoord.xy);
  gl_FragColor=vec4(pow(getBgColor(blueNoise.z),vec3(1.0/2.2))+blueNoise/255.0,u_opacity);
}`;

class BgController {
  container = new Object3D();
  mesh!: Mesh<ReturnType<typeof fboHelper.quadGeom.clone>, ShaderMaterial>;
  color0Hex = "#0f0804";
  color1Hex = "#6d3916";
  color0 = new Color(this.color0Hex);
  color1 = new Color(this.color1Hex);
  offset = new Vector2(0, 0);
  size = new Vector2(1, 1);
  clearColorRatio = 0;
  clearColor = new Color("#4c3e37");
  renderOrder = -10;
  opacity = 1;

  sharedUniforms = {
    u_bgColor0: { value: this.color0 },
    u_bgColor1: { value: this.color1 },
    u_bgOffset: { value: this.offset },
    u_bgSize: { value: this.size },
    u_clearColorRatio: { value: 0 },
    u_clearColor: { value: this.clearColor },
  };

  preInit() {
    shaderHelper.addChunk("getBgColor", getBgColorChunk);
    this.mesh = new Mesh(
      fboHelper.quadGeom,
      new ShaderMaterial({
        vertexShader: bgVert,
        fragmentShader: bgFrag,
        uniforms: {
          ...this.sharedUniforms,
          ...blueNoise.sharedUniforms,
          u_resolution: properties.sharedUniforms.u_resolution,
          u_opacity: { value: 0 },
        },
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: SrcAlphaFactor,
        blendDst: OneMinusSrcAlphaFactor,
        blendEquationAlpha: AddEquation,
        blendDstAlpha: OneFactor,
        blendSrcAlpha: ZeroFactor,
        depthTest: false,
        depthWrite: false,
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
    this.container.add(this.mesh);
    cameraControls.initClippingMesh(this.mesh as unknown as ClippingMesh);
  }

  init() {}
  resize() {}

  preUpdate() {
    this.renderOrder = -10;
    this.clearColorRatio = 0;
    this.offset.set(0, 0);
    this.size.set(1, 1);
    this.color0Hex = "#0f0804";
    this.color1Hex = "#6d3916";
    this.opacity = 1;
    this.clearColor.set(properties.bgColorHex).convertSRGBToLinear();
  }

  update() {
    this.color0.setStyle(this.color0Hex, LinearSRGBColorSpace);
    this.color1.setStyle(this.color1Hex, LinearSRGBColorSpace);
    this.sharedUniforms.u_clearColorRatio.value = this.clearColorRatio;
    this.mesh.renderOrder = this.renderOrder;
    this.mesh.material.uniforms.u_opacity.value = this.opacity;
    this.mesh.visible = this.opacity > 0;
  }
}

export const bg = new BgController();
