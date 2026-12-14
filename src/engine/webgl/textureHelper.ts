import {
  AddEquation,
  ClampToEdgeWrapping,
  CustomBlending,
  DataTexture,
  LinearFilter,
  LinearMipMapLinearFilter,
  LinearMipMapNearestFilter,
  MagnificationTextureFilter,
  MinificationTextureFilter,
  NearestFilter,
  NearestMipMapLinearFilter,
  NearestMipMapNearestFilter,
  OneFactor,
  RawShaderMaterial,
  RepeatWrapping,
  Texture,
  Vector2,
  Vector4,
  Wrapping,
} from "three";
import { properties } from "../core/properties";
import { fboHelper } from "./fboHelper";

const channelMixerFrag = `
uniform sampler2D u_texture;
uniform vec4 u_channelMixerR;
uniform vec4 u_channelMixerG;
uniform vec4 u_channelMixerB;
uniform vec4 u_channelMixerA;
uniform vec2 u_uvScale;
varying vec2 v_uv;
void main(){
  vec4 color=texture2D(u_texture,fract(v_uv*u_uvScale));
  gl_FragColor=vec4(
    dot(color,u_channelMixerR),
    dot(color,u_channelMixerG),
    dot(color,u_channelMixerB),
    dot(color,u_channelMixerA)
  );
}`;

const rgbmFrag = `
uniform sampler2D u_texture;
uniform float u_maxRange;
varying vec2 v_uv;
void main(){
  vec4 value=texture2D(u_texture,v_uv);
  gl_FragColor=vec4(value.xyz*value.w*u_maxRange,1.0);
}`;

class TextureHelper {
  blackTexture!: DataTexture;
  whiteTexture!: DataTexture;
  transparentTexture!: DataTexture;
  channelMixerMaterial: RawShaderMaterial | null = null;
  rgbmMaterial: RawShaderMaterial | null = null;

  init() {
    this.blackTexture = this._createPixelTexture([0, 0, 0, 255]);
    this.whiteTexture = this._createPixelTexture([255, 255, 255, 255]);
    this.transparentTexture = this._createPixelTexture([0, 0, 0, 0]);
  }

  private _createPixelTexture(rgba: number[]) {
    return fboHelper.createDataTexture(new Uint8Array(rgba), 1, 1, false, true);
  }

  mixChannels(
    srcTex: Texture,
    target: ReturnType<typeof fboHelper.createRenderTarget>,
    rCh = -1,
    gCh = -1,
    bCh = -1,
    aCh = -1,
    uvScaleX = 1,
    uvScaleY = 1
  ) {
    if (!this.channelMixerMaterial) {
      this.channelMixerMaterial = new RawShaderMaterial({
        uniforms: {
          u_texture: { value: null },
          u_channelMixerR: { value: new Vector4() },
          u_channelMixerG: { value: new Vector4() },
          u_channelMixerB: { value: new Vector4() },
          u_channelMixerA: { value: new Vector4() },
          u_uvScale: { value: new Vector2() },
        },
        vertexShader: fboHelper.vertexShader,
        fragmentShader: fboHelper.precisionPrefix + channelMixerFrag,
        depthTest: false,
        depthWrite: false,
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendDst: OneFactor,
        blendSrc: OneFactor,
        blendEquationAlpha: AddEquation,
        blendDstAlpha: OneFactor,
        blendSrcAlpha: OneFactor,
      });
    }

    const u = this.channelMixerMaterial.uniforms;
    u.u_texture.value = srcTex;
    const setMask = (v: Vector4, ch: number) => {
      v.set(
        ch % 4 === 0 ? 1 : 0,
        ch % 4 === 1 ? 1 : 0,
        ch % 4 === 2 ? 1 : 0,
        ch % 4 === 3 ? 1 : 0
      ).multiplyScalar(ch < 0 ? 0 : 1);
    };
    setMask(u.u_channelMixerR.value as Vector4, rCh);
    setMask(u.u_channelMixerG.value as Vector4, gCh);
    setMask(u.u_channelMixerB.value as Vector4, bCh);
    setMask(u.u_channelMixerA.value as Vector4, aCh);
    (u.u_uvScale.value as Vector2).set(uvScaleX, uvScaleY);

    const state = fboHelper.getColorState();
    fboHelper.renderer.autoClear = false;
    fboHelper.render(this.channelMixerMaterial, target);
    fboHelper.setColorState(state);
  }

  loadRGBMTexture(
    url: string,
    opts: {
      isAdd?: boolean;
      minFilter?: MinificationTextureFilter;
      wrapS?: Wrapping;
      wrapT?: Wrapping;
      maxRange?: number;
      dispose?: boolean;
      callback?: (tex: Texture) => void;
    } = {}
  ): Texture {
    const cfg = {
      isAdd: true,
      minFilter: LinearFilter as MinificationTextureFilter,
      wrapS: RepeatWrapping as Wrapping,
      wrapT: ClampToEdgeWrapping as Wrapping,
      maxRange: 6,
      dispose: true,
      ...opts,
    };

    const rt = fboHelper.createRenderTarget(1, 1, false, true);
    rt.texture.minFilter = cfg.minFilter;
    rt.texture.magFilter = LinearFilter as MagnificationTextureFilter;
    rt.texture.wrapS = cfg.wrapS;
    rt.texture.wrapT = cfg.wrapT;

    if (!this.rgbmMaterial) {
      this.rgbmMaterial = fboHelper.createRawShaderMaterial({
        uniforms: { u_texture: { value: null }, u_maxRange: { value: 6 } },
        fragmentShader: rgbmFrag,
      });
    }

    const method = cfg.isAdd ? "add" : "load";
    properties.loader[method]<Texture>(url, {
      type: "texture",
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      onLoad: (tex) => {
        const img = tex.image as HTMLImageElement;
        if (!img?.width) return;
        rt.setSize(img.width, img.height);
        this.rgbmMaterial!.uniforms.u_texture.value = tex;
        this.rgbmMaterial!.uniforms.u_maxRange.value = cfg.maxRange;
        fboHelper.render(this.rgbmMaterial!, rt);
        if (cfg.dispose) tex.dispose();
        cfg.callback?.(rt.texture);
      },
    });

    return rt.texture;
  }

  loadRGBATexture(
    rgbUrl: string,
    alphaUrl: string,
    opts: {
      isAdd?: boolean;
      minFilter?: MinificationTextureFilter;
      anisotropy?: number;
      dispose?: boolean;
      uvScaleX?: number;
      uvScaleY?: number;
      uvScaleXAlpha?: number;
      uvScaleYAlpha?: number;
      wrapS?: Wrapping;
      wrapT?: Wrapping;
      autoMobile?: boolean;
      callback?: () => void;
    } = {}
  ): Texture {
    const cfg = {
      isAdd: true,
      minFilter: LinearFilter as MinificationTextureFilter,
      anisotropy: 0,
      dispose: true,
      uvScaleX: 1,
      uvScaleY: 1,
      uvScaleXAlpha: 1,
      uvScaleYAlpha: 1,
      wrapS: ClampToEdgeWrapping as Wrapping,
      wrapT: ClampToEdgeWrapping as Wrapping,
      autoMobile: false,
      ...opts,
    };

    let count = 0;
    const loaded: { rgb?: Texture; alpha?: Texture } = {};
    const rt = fboHelper.createRenderTarget(1, 1);
    rt.texture.minFilter = cfg.minFilter;
    rt.texture.generateMipmaps = false;
    rt.texture.wrapS = cfg.wrapS;
    rt.texture.wrapT = cfg.wrapT;

    const tryCombine = () => {
      count++;
      if (count !== 2 || !loaded.rgb || !loaded.alpha) return;
      const img = loaded.rgb.image as HTMLImageElement;
      if (!img?.width) return;
      rt.setSize(img.width, img.height);
      fboHelper.copy(this.transparentTexture, rt);
      this.mixChannels(loaded.rgb, rt, 0, 1, 2, -1, cfg.uvScaleX, cfg.uvScaleY);

      switch (rt.texture.minFilter) {
        case NearestMipMapNearestFilter:
        case NearestMipMapLinearFilter:
        case LinearMipMapNearestFilter:
        case LinearMipMapLinearFilter:
          rt.texture.generateMipmaps = true;
          rt.texture.anisotropy =
            cfg.anisotropy || properties.renderer?.capabilities.getMaxAnisotropy() || 1;
          break;
        default:
          rt.texture.generateMipmaps = false;
      }

      this.mixChannels(loaded.alpha, rt, -1, -1, -1, 0, cfg.uvScaleXAlpha, cfg.uvScaleYAlpha);
      if (cfg.dispose) {
        loaded.rgb.dispose();
        loaded.alpha.dispose();
      }
      if (cfg.isAdd) setTimeout(() => cfg.callback?.(), 4);
      else cfg.callback?.();
    };

    const method = cfg.isAdd ? "add" : "get";
    properties.loader[method]<Texture>(rgbUrl, {
      type: "texture",
      minFilter: LinearFilter,
      autoMobile: cfg.autoMobile,
      channel: 3,
      onLoad: (tex) => {
        loaded.rgb = tex;
        tryCombine();
      },
    });
    properties.loader[method]<Texture>(alphaUrl, {
      type: "texture",
      minFilter: LinearFilter,
      autoMobile: cfg.autoMobile,
      channel: 1,
      onLoad: (tex) => {
        loaded.alpha = tex;
        tryCombine();
      },
    });

    return rt.texture;
  }
}

export const textureHelper = new TextureHelper();
