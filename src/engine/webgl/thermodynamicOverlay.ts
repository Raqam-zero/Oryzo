import { Mesh, Object3D, PlaneGeometry, ShaderMaterial, Texture } from "three";
import { properties } from "../core/properties";
import { settings } from "../core/settings";
import { postprocessing } from "./postprocessing";
import { shaderHelper } from "./shaderChunks";

const thermodynamicParsChunk = `
uniform sampler2D u_thermalTexture;
uniform float u_thermalRatio;
uniform float u_thermalAnimation;
float getThermalFadeStep(vec2 res){
  vec2 uv=gl_FragCoord.xy/res;
  float a=res.x/res.y*0.2;
  float l=1.+a;
  float s=0.2;
  float x=uv.y+uv.x*a;
  return smoothstep(0.,s,u_thermalAnimation*(l+s)-x)*smoothstep(s,0.,(u_thermalAnimation-1.)*(l+s)-x);
}`;

const thermodynamicVert = `
varying vec2 v_uv;
void main(){
  gl_Position=vec4(position.xy,0.0,1.0);
  v_uv=position.xy*0.5+0.5;
}`;

const thermodynamicFrag = `
varying vec2 v_uv;
uniform sampler2D u_sceneCacheTexture;
uniform vec2 u_resolution;
#include <thermodynamicPars>
void main(){
  vec2 screenUv=gl_FragCoord.xy/u_resolution;
  float thermalFadeStep=getThermalFadeStep(u_resolution);
  vec3 sceneCacheColor=texture2D(u_sceneCacheTexture,screenUv).rgb;
  float luma=dot(sceneCacheColor,vec3(0.299,0.587,0.114));
  luma=0.8*smoothstep(0.0,1.5,luma);
  vec3 thermalColor=0.1+pow(texture2D(u_thermalTexture,vec2(luma,0.5)).rgb,vec3(2.2));
  gl_FragColor.rgb=mix(sceneCacheColor,thermalColor,thermalFadeStep);
  gl_FragColor.a=0.;
}`;

class ThermodynamicOverlay {
  showRatio = 0;
  hideRatio = 0;
  container = new Object3D();
  mesh!: Mesh<PlaneGeometry, ShaderMaterial>;
  sharedUniforms = {
    u_thermalTexture: { value: null as Texture | null },
    u_thermalRatio: { value: 0 },
    u_thermalAnimation: { value: 0 },
  };

  preInit() {
    shaderHelper.addChunk("thermodynamicPars", thermodynamicParsChunk);
    this.sharedUniforms.u_thermalTexture.value = properties.loader.add<Texture>(
      `${settings.TEXTURE_PATH}thermal_gradient.webp`,
      { type: "texture" }
    ).content;
  }

  init() {
    this.mesh = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        vertexShader: thermodynamicVert,
        fragmentShader: thermodynamicFrag,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          u_sceneCacheTexture: postprocessing.sharedUniforms.u_sceneCacheTexture,
          u_resolution: postprocessing.sharedUniforms.u_resolution,
          ...this.sharedUniforms,
        },
      })
    );
    this.mesh.renderOrder = -1;
    this.mesh.frustumCulled = false;
    this.mesh.onBeforeRender = () => {
      postprocessing.cacheScene(true, 0);
    };
    this.container.add(this.mesh);
  }

  update() {
    const t = this.showRatio * (1 - this.hideRatio);
    this.mesh.visible = t > 0;
    this.mesh.material.uniforms.u_thermalRatio.value = t;
    this.mesh.material.uniforms.u_thermalAnimation.value = this.showRatio + this.hideRatio;
  }
}

export const thermodynamicOverlay = new ThermodynamicOverlay();
