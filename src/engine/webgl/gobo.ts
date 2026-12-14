import {
  Euler,
  Matrix4,
  NearestFilter,
  Quaternion,
  Texture,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from "three";
import { browser } from "../core/browser";
import { input } from "../core/input";
import { properties } from "../core/properties";
import { settings } from "../core/settings";
import { fboHelper } from "./fboHelper";
import { shaderHelper } from "./shaderChunks";

const getGoboBlurRatioShader = `
float getGoboBlurRatio(float ndcZ,vec4 p){
  return linearstep(p.x,p.y,(2.*p.x*p.w)/(p.w+p.x-ndcZ*(p.w-p.x)));
}`;

const goboHarmonicFrag = `
uniform sampler2D u_texture;
uniform float u_time;
uniform float u_strength;
varying vec2 v_uv;
void main(){
  vec4 params=texture2D(u_texture,v_uv);
  float s=params.r;
  float amp1=params.g*u_strength;
  float phase1=(params.b-.5)*6.283185;
  float amp23=params.a*u_strength;
  vec3 waves=sin(u_time*vec3(1.,2.,3.)+phase1*vec3(1.,2.,.5));
  float motion=(amp1*waves.x)+(amp23*.5*waves.y)+(amp23*.3*waves.z);
  gl_FragColor=vec4(vec3(clamp(s+motion,0.,1.)),1.);
}`;

const _e = new Euler();
const _q = new Quaternion();
const _goboMatIn = new Matrix4();
const _goboMatOut = new Matrix4();
const _v0 = new Vector3();
const _v1 = new Vector3();

interface GoboEntry {
  texture?: Texture;
  strength?: number;
}

class GoboController {
  time = 0;
  speed = 4;
  opacity = 0;
  mouseStrength = 0.003;
  mouseExtraSpeed = 0.5;
  private _rt!: WebGLRenderTarget;
  private _material!: ReturnType<typeof fboHelper.createRawShaderMaterial>;
  private _rawTexture: Texture | null = null;
  private _data: Record<string, GoboEntry> = { gobo_b: {}, gobo_c: {} };

  sharedUniforms = {
    u_goboTexture: { value: null as Texture | null },
    u_goboMatrix: { value: _goboMatOut },
    u_goboOpacity: { value: 0 },
    u_goboParams: { value: new Vector4() },
  };

  preInit() {
    shaderHelper.addChunk("getGoboBlurRatio", getGoboBlurRatioShader);
    this._rt = fboHelper.createRenderTarget(512, 512);
    this.sharedUniforms.u_goboTexture.value = this._rt.texture;
    this._material = fboHelper.createRawShaderMaterial({
      uniforms: {
        u_texture: { value: null },
        u_time: { value: 0 },
        u_strength: { value: 0 },
      },
      fragmentShader: goboHarmonicFrag,
    });
    this._loadTexture("gobo_b_0.4630597");
    this._loadTexture("gobo_c_0.38847005");
  }

  private _loadTexture(name: string) {
    const key = name.substring(0, name.lastIndexOf("_"));
    const strength = parseFloat(name.substring(name.lastIndexOf("_") + 1));
    const ext = browser.isSupportAvif ? "avif" : "png";
    const url = `${settings.TEXTURE_PATH}gobo/${name}.${ext}`;
    this._data[key].texture = properties.loader.add<Texture>(url, {
      type: "texture",
      minFilter: NearestFilter,
    }).content;
    this._data[key].strength = strength;
  }

  init() {}
  resize() {}

  reset() {
    this.setTexture();
    this.opacity = 0;
    this.speed = 4;
    this.mouseStrength = 0.003;
    this.mouseExtraSpeed = 0.5;
  }

  setTexture(name?: string) {
    const entry = name ? this._data[name] : undefined;
    this._rawTexture = entry?.texture || null;
    if (this._material) {
      this._material.uniforms.u_strength.value = entry?.strength ?? 0;
    }
  }

  setMatrix(mat: Matrix4, blurNear: number, blurFar: number, near = 0.01, far = 20) {
    _goboMatIn.copy(mat);
    this.sharedUniforms.u_goboParams.value.set(blurNear, blurFar, near, far);
  }

  update(dt: number) {
    if (this._rawTexture && this.opacity > 0) {
      const dyn = input.goboClickDynamic;
      const ms = this.mouseStrength;
      const extra = ((dyn?.valueVel.x || 0) + (dyn?.valueVel.y || 0)) * this.mouseExtraSpeed;
      _e.set(
        (dyn?.value.x || 0) * ms,
        (dyn?.value.y || 0) * ms,
        ((dyn?.valueVel.x || 0) + (dyn?.valueVel.y || 0)) * 0.35 * ms
      );
      _q.setFromEuler(_e);
      _goboMatOut.compose(_v0.set(0, 0, 0), _q, _v1.set(1, 1, 1));
      _goboMatOut.multiply(_goboMatIn);
      this._material.uniforms.u_texture.value = this._rawTexture;
      this.time += dt * (this.speed + (1 + extra));
      this._material.uniforms.u_time.value = this.time;
      fboHelper.render(this._material, this._rt);
    }
    this.sharedUniforms.u_goboOpacity.value = this.opacity;
  }
}

export const gobo = new GoboController();
