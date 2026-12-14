import {
  Camera,
  DepthStencilFormat,
  DepthTexture,
  LinearFilter,
  LinearSRGBColorSpace,
  NearestFilter,
  Scene,
  Texture,
  UnsignedInt248Type,
  UnsignedIntType,
  Vector2,
  WebGLRenderTarget,
} from "three";
import { browser } from "../core/browser";
import { properties } from "../core/properties";
import { settings } from "../core/settings";
import { MinSignal } from "../core/signal";
import { blur, blurBox } from "./blur";
import { fboHelper } from "./fboHelper";
import { AppleEfx, Bloom, Bokeh, FinalEffect, Fxaa, Smaa, TAA } from "./postEffects";
import { screenPaint, ScreenPaintDistortion } from "./screenPaint";
import { shaderHelper } from "./shaderChunks";
import { PostContext, PostEffect, PostLayer, PostProfile, setTAACallbacks } from "./taaCamera";

const glPosOffsetChunk = `
uniform vec2 u_glPositionOffset;
vec4 glPositionOffset(vec4 glPosition){
  return glPosition+vec4(u_glPositionOffset*glPosition.w,0.0,0.0);
}`;

class GlPositionOffset {
  offset = new Vector2();
  sharedUniforms = {
    u_glPositionOffset: { value: this.offset },
  };
  init() {
    shaderHelper.addChunk("glPositionOffset", glPosOffsetChunk);
  }
  setOffset(x: number, y: number) {
    return this.offset.set(x, y);
  }
}

export const glPositionOffset = new GlPositionOffset();

class Postprocessing implements PostContext {
  width = 1;
  height = 1;
  scene: Scene | null = null;
  camera!: Camera;
  resolution = new Vector2(0, 0);
  texelSize = new Vector2(0, 0);
  aspect = new Vector2(1, 1);

  onBeforeSceneRendered = new MinSignal();
  onAfterSceneRendered = new MinSignal<[WebGLRenderTarget]>();
  onAfterRendered = new MinSignal();

  sceneCacheRenderTarget!: WebGLRenderTarget;
  sceneCacheBlurCacheRenderTarget!: WebGLRenderTarget;
  sceneCacheBlurredRenderTarget!: WebGLRenderTarget;
  sceneCacheBlurredTextureSize = new Vector2(0, 0);
  sceneRenderTarget!: WebGLRenderTarget & { _renderTexture?: Texture; _velocityTexture?: Texture };
  fromRenderTarget!: WebGLRenderTarget;
  toRenderTarget!: WebGLRenderTarget;
  useDepthTexture = true;
  depthTexture: DepthTexture | null = null;
  fromTexture!: Texture;
  toTexture!: Texture;
  sceneTexture!: Texture;
  queue: PostEffect[] = [];
  hasSizeChanged = true;
  useMSAA = false;
  postProfile = new PostProfile();
  useFloatTexture = false;

  taa!: TAA;
  fxaa!: Fxaa;
  smaa!: Smaa;
  bokeh!: Bokeh;
  bloom!: Bloom;
  appleEfx!: AppleEfx;
  magazineLayer!: PostLayer;
  screenPaintDistortion!: ScreenPaintDistortion;
  final!: FinalEffect;
  private _usedTAA = false;

  sharedUniforms = {
    u_sceneTexture: { value: null as Texture | null },
    u_sceneCacheTexture: { value: null as Texture | null },
    u_sceneCacheBlurredTexture: { value: null as Texture | null },
    u_sceneCacheBlurredTextureSize: { value: this.sceneCacheBlurredTextureSize },
    u_fromTexture: { value: null as Texture | null },
    u_toTexture: { value: null as Texture | null },
    u_sceneDepthTexture: { value: null as Texture | null },
    u_cameraNear: { value: 0 },
    u_cameraFar: { value: 1 },
    u_cameraFovRad: { value: 1 },
    u_resolution: { value: this.resolution },
    u_texelSize: { value: this.texelSize },
    u_aspect: { value: this.aspect },
  };

  init(scene: Scene, camera: Camera) {
    this.dispose();
    this.scene = scene;
    this.camera = camera;
    this.width = 1;
    this.height = 1;
    this.hasSizeChanged = true;
    this.useMSAA = false;
    this.useDepthTexture = true;
    this._usedTAA = false;

    if (this.useMSAA) {
      this.sceneRenderTarget = fboHelper.createMultisampleRenderTarget(
        1,
        1,
        false,
        this.useFloatTexture
      ) as WebGLRenderTarget & { _renderTexture?: Texture; _velocityTexture?: Texture };
      this.sceneRenderTarget._renderTexture = this.sceneRenderTarget.textures[0];
    } else {
      this.sceneRenderTarget = fboHelper.createRenderTarget(
        1,
        1,
        false,
        this.useFloatTexture,
        0,
        2
      ) as WebGLRenderTarget & { _renderTexture?: Texture; _velocityTexture?: Texture };
      this.sceneRenderTarget.textures[0].name = "color";
      this.sceneRenderTarget.textures[0].minFilter = LinearFilter;
      this.sceneRenderTarget.textures[0].magFilter = LinearFilter;
      this.sceneRenderTarget.textures[1].name = "velocity";
      this.sceneRenderTarget.textures[1].minFilter = NearestFilter;
      this.sceneRenderTarget.textures[1].magFilter = NearestFilter;
      this.sceneRenderTarget._renderTexture = this.sceneRenderTarget.textures[0];
      this.sceneRenderTarget._velocityTexture = this.sceneRenderTarget.textures[1];
    }

    this.sceneRenderTarget.depthBuffer = true;
    this.useMSAA = (this.sceneRenderTarget.samples || 0) > 0;

    this.fromRenderTarget = fboHelper.createRenderTarget(1, 1, false, this.useFloatTexture);
    this.toRenderTarget = this.fromRenderTarget.clone();

    this.useDepthTexture =
      !!this.useDepthTexture &&
      !!fboHelper.renderer &&
      (fboHelper.renderer.capabilities.isWebGL2 ||
        !!fboHelper.renderer.extensions.get("WEBGL_depth_texture"));

    this.fromTexture = this.fromRenderTarget.texture;
    this.toTexture = this.toRenderTarget.texture;
    this.sceneTexture = this.sceneRenderTarget.texture;
    this.sceneCacheRenderTarget = this.fromRenderTarget.clone();
    this.sceneCacheBlurCacheRenderTarget = this.fromRenderTarget.clone();
    this.sceneCacheBlurredRenderTarget = this.fromRenderTarget.clone();
    this.sharedUniforms.u_sceneCacheTexture.value = this.sceneCacheRenderTarget.texture;
    this.sharedUniforms.u_sceneCacheBlurredTexture.value = this.sceneCacheBlurredRenderTarget.texture;

    if (this.useDepthTexture && fboHelper.renderer) {
      const dt = new DepthTexture(Math.max(1, this.resolution.width), Math.max(1, this.resolution.height));
      if (fboHelper.renderer.capabilities.isWebGL2) {
        dt.type = UnsignedIntType;
      } else {
        dt.format = DepthStencilFormat;
        dt.type = UnsignedInt248Type;
      }
      dt.minFilter = NearestFilter;
      dt.magFilter = NearestFilter;
      this.sceneRenderTarget.depthTexture = dt;
      this.depthTexture = dt;
      this.sharedUniforms.u_sceneDepthTexture.value = dt;
    }

    setTAACallbacks({
      onTAABeforeRender: (_mesh, taaCam) => {
        if (!this.taa.isActive && taaCam.applyJitter) {
          taaCam.applyJitter(properties.resolution, this.useMSAA);
        }
        this.taa.isActive = true;
      },
    });
  }

  addQueue() {
    this.queue = [];
    if (!this.useMSAA) {
      this.taa = new TAA();
      this.taa.init();
      this.queue.push(this.taa);

      this.fxaa = new Fxaa();
      this.fxaa.init();
      this.queue.push(this.fxaa);

      this.smaa = new Smaa();
      this.smaa.init();
      const areaItem = properties.loader.add<HTMLImageElement>(
        `${settings.TEXTURE_PATH}smaa-area.png`,
        { type: "image", weight: 32 }
      );
      const searchItem = properties.loader.add<HTMLImageElement>(
        `${settings.TEXTURE_PATH}smaa-search.png`,
        { type: "image", weight: 0.1 }
      );
      this.smaa.setTextures(areaItem.content, searchItem.content);
      this.queue.push(this.smaa);
    }

    if (this.useDepthTexture) {
      this.bokeh = new Bokeh();
      this.bokeh.init();
      this.bokeh.quality = browser.isMobile ? 0 : 1;
      this.queue.push(this.bokeh);
    }

    this.appleEfx = new AppleEfx();
    this.appleEfx.init();
    this.queue.push(this.appleEfx);

    this.magazineLayer = new PostLayer();
    this.magazineLayer.init();
    this.queue.push(this.magazineLayer);

    this.bloom = new Bloom();
    const renderer = properties.renderer;
    if (
      renderer &&
      !renderer.extensions.get("OES_texture_float_linear") &&
      !renderer.extensions.get("OES_texture_half_float_linear")
    ) {
      this.bloom.USE_HD = false;
    }
    this.bloom.init();
    this.queue.push(this.bloom);

    blurBox.init();
    this.queue.push(blurBox);

    this.screenPaintDistortion = new ScreenPaintDistortion();
    this.screenPaintDistortion.init({ screenPaint });
    this.queue.push(this.screenPaintDistortion);

    this.final = new FinalEffect();
    this.final.init();
    this.queue.push(this.final);
  }

  updateSmaaTextures() {
    if (!this.useMSAA) this.smaa.updateTextures();
  }

  private _checkTAARenderTarget() {
    if (this.useMSAA) return;
    this.fxaa.isActive = false;
    this.smaa.isActive = false;
    if (this.taa.isActive) this.fxaa.isActive = true;
    else this.smaa.isActive = true;
  }

  syncProfile() {
    const e = this.postProfile;
    const t = this.smaa;
    const i = this.bokeh;
    const r = this.bloom;
    const o = this.screenPaintDistortion;
    const a = this.final;

    r.amount = e.bloomAmount;
    r.radius = e.bloomRadius;
    r.threshold = e.bloomThreshold;
    r.smoothWidth = e.bloomSmoothWidth;
    r.lumaStrength = e.bloomLumaStrength;
    r.selectiveStrength = e.bloomSelectiveStrength;
    r.saturation = e.bloomSaturation;
    r.haloWidth = e.haloWidth;
    r.haloRGBShift = e.haloRGBShift;
    r.haloLeftColorHex = e.haloLeftColorHex;
    r.haloMidColorHex = e.haloMidColorHex;
    r.haloRightColorHex = e.haloRightColorHex;
    r.haloStrength = e.haloStrength;
    r.haloMaskInner = e.haloMaskInner;
    r.haloMaskOuter = e.haloMaskOuter;

    o.amount = e.screenPaintDistortionAmount;
    o.rgbShift = e.screenPaintDistortionRGBShift;
    o.colorMultiplier = e.screenPaintDistortionColorMultiplier;
    o.multiplier = e.screenPaintDistortionMultiplier;

    if (t) t.threshold = e.smaaThreshold;
    a.vignetteFrom = e.vignetteFrom;
    a.vignetteTo = e.vignetteTo;
    a.vignetteColor.setStyle(e.vignetteColorHex);
    a.saturation = e.saturation;
    a.contrast = e.contrast;
    a.brightness = e.brightness;
    a.tintColor.setStyle(e.tintColorHex);
    a.tintOpacity = e.tintOpacity;

    if (i) {
      i.amount = e.bokehAmount;
      i.fNumber = e.bokehFNumber;
      i.focusDistance = e.bokehFocusDistance;
      i.focalLength = e.bokehFocalLength;
      i.kFilmHeight = e.bokehKFilmHeight;
    }

    a.opacity = properties.opacity;
    a.bgColor.setStyle(properties.bgColorHex, LinearSRGBColorSpace);
    a.debugAlpha = properties.debugAlpha;
  }

  swap() {
    const tmp = this.fromRenderTarget;
    this.fromRenderTarget = this.toRenderTarget;
    this.toRenderTarget = tmp;
    this.fromTexture = this.fromRenderTarget.texture;
    this.toTexture = this.toRenderTarget.texture;
    this.sharedUniforms.u_fromTexture.value = this.fromTexture;
    this.sharedUniforms.u_toTexture.value = this.toTexture;
  }

  setSize(w: number, h: number) {
    if (this.width !== w || this.height !== h) {
      this.hasSizeChanged = true;
      this.width = w;
      this.height = h;
      this.resolution.set(w, h);
      this.texelSize.set(1 / w, 1 / h);
      const scale = (h / Math.sqrt(w * w + h * h)) * 2;
      this.aspect.set((w / h) * scale, scale);
      this.sceneRenderTarget.setSize(w, h);
      this.fromRenderTarget.setSize(w, h);
      this.toRenderTarget.setSize(w, h);
      const hw = Math.max(1, w >> 1);
      const hh = Math.max(1, h >> 1);
      this.sceneCacheRenderTarget.setSize(w, h);
      this.sceneCacheBlurCacheRenderTarget.setSize(hw, hh);
      this.sceneCacheBlurredRenderTarget.setSize(hw, hh);
    }
  }

  blendProfile(profile: Partial<PostProfile>, t = 0) {
    if (!properties.skipProfileUpdate) {
      this.postProfile.blend(profile, t);
    }
  }

  cacheScene(copyFull: boolean, blurRadius = 4) {
    const renderer = fboHelper.renderer;
    if (!renderer) return;
    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(this.sceneRenderTarget);
    fboHelper.clearMultisampleRenderTargetState();
    if (copyFull) {
      fboHelper.copy(this.sceneRenderTarget.texture, this.sceneCacheRenderTarget);
    }
    if (blurRadius) {
      blur.blur(
        blurRadius,
        0.5,
        this.sceneRenderTarget,
        this.sceneCacheBlurCacheRenderTarget,
        this.sceneCacheBlurredRenderTarget,
        true
      );
      this.sceneCacheBlurredTextureSize.set(
        this.sceneCacheBlurredRenderTarget.width,
        this.sceneCacheBlurredRenderTarget.height
      );
    }
    renderer.setRenderTarget(prevTarget);
  }

  render(scene: Scene, camera: Camera, renderToScreen = true) {
    const renderer = fboHelper.renderer;
    if (!renderer) return;
    this.scene = scene;
    this.camera = camera;

    const u = this.sharedUniforms;
    u.u_sceneTexture.value = this.sceneRenderTarget.texture;
    u.u_cameraNear.value = (camera as unknown as { near: number }).near;
    u.u_cameraFar.value = (camera as unknown as { far: number }).far;
    u.u_cameraFovRad.value = (((camera as unknown as { fov: number }).fov ?? 45) / 180) * Math.PI;

    this.onBeforeSceneRendered.dispatch();
    renderer.autoClear = false;
    renderer.setClearColor(properties.bgColor, 0);
    renderer.setRenderTarget(this.sceneRenderTarget);
    renderer.clear();

    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (fboHelper.isWebGL2 && !this.useMSAA) {
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      gl.clearBufferfv(gl.COLOR, 1, new Float32Array([127 / 255, 128 / 255, 127 / 255, 128 / 255]));
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]);
    }

    if (this.taa) this.taa.isActive = false;
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);

    if (this.taa) {
      const taaActive = this.taa.isActive;
      if (taaActive && !this._usedTAA) this.taa.needsReset = true;
      this._usedTAA = taaActive;
      this._checkTAARenderTarget();
    }

    const activeQueue = this.queue.filter((eff) => eff.enabled && eff.needsRender());
    activeQueue.sort((a, b) => a.renderOrder - b.renderOrder);
    fboHelper.copy(this.sceneRenderTarget.texture, this.fromRenderTarget);
    this.onAfterSceneRendered.dispatch(this.sceneRenderTarget);

    for (let i = 0; i < activeQueue.length; i++) {
      const isLast = i === activeQueue.length - 1 && renderToScreen;
      activeQueue[i].render(this, isLast);
    }

    this.onAfterRendered.dispatch();
    this.hasSizeChanged = false;
  }

  dispose() {
    this.sceneRenderTarget?.dispose();
    this.fromRenderTarget?.dispose();
    this.toRenderTarget?.dispose();
    this.sceneCacheRenderTarget?.dispose();
    this.sceneCacheBlurCacheRenderTarget?.dispose();
    this.sceneCacheBlurredRenderTarget?.dispose();
    this.depthTexture?.dispose();
    this.depthTexture = null;
    this.queue = [];
    this.scene = null;
  }
}

export const postprocessing = new Postprocessing();
