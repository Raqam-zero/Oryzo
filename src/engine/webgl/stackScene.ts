import { Euler, Matrix4, Object3D, Quaternion, SRGBColorSpace, Texture, Vector3 } from "three";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { settings } from "../core/settings";
import { bg } from "./bg";
import { cameraControls } from "./cameraControls";
import { coaster } from "./coaster";
import { heroScene } from "./heroScene";
import { postprocessing } from "./postprocessing";
import { FrameAnimation } from "./splats";
import { PostProfile } from "./taaCamera";

const _e = new Euler();
const _q = new Quaternion();
const _v0 = new Vector3();
const _v1 = new Vector3();
const STACK_PROFILE = new PostProfile({
  bloomAmount: 6,
  bloomSelectiveStrength: 4,
  bloomSaturation: 2,
});

class StackScene {
  container = new Object3D();
  isActive = false;
  animation = 0;
  viewOffsetX = 0;
  viewOffsetY = 0;
  cameraAnimation = new FrameAnimation();
  isOryzoProActive = false;
  oryzoProRatio = 0;
  isOryzoProMaxActive = false;
  oryzoProMaxRatio = 0;
  lightPosition = new Vector3(-1, 0.125, -0.5);
  coasterImgBaseMVP = new Matrix4();
  coasterImgBaseTexture: Texture | null = null;

  preInit() {
    this.cameraAnimation.viewPixelWidth = 2240;
    this.cameraAnimation.viewPixelHeight = 1260;
    this.cameraAnimation.preInit(cameraControls, `${settings.MODEL_PATH}stack_camera.buf`);
    this.coasterImgBaseMVP.set(
      5.24828, -0.203069, -0.456906, 0.247969,
      0, 8.61441, -4.37579, 0.172101,
      0, 0.020409, 0.0459202, -0.0299466,
      0, -0.406138, -0.913812, 0.495937
    );
  }

  init() {
    this.coasterImgBaseTexture = properties.loader.load<Texture>(
      `${settings.TEXTURE_PATH}coaster/STACK.webp`,
      { type: "texture", colorSpace: SRGBColorSpace, autoMobile: true }
    ).content;
  }

  setOption(index: number) {
    this.isOryzoProActive = index >= 1;
    this.isOryzoProMaxActive = index === 2;
  }

  preUpdate(dt: number) {
    const t = this.animation;
    coaster.areStackMeshesActive = this.isActive;
    let bloomMix = math.fit(t, 2, 3, 0, 1);
    bloomMix = math.fit(t, 3.5, 4, bloomMix, 0);
    postprocessing.blendProfile(STACK_PROFILE, bloomMix);

    if (!this.isActive) return;

    bg.opacity = 1;
    (bg as unknown as { renderOrder: number }).renderOrder = -10;
    coaster.isActive = true;

    const r = math.fit(t, 2, 3, 0, 1);
    this.cameraAnimation.applyTransformByRatio(r);

    if (t < 1) {
      cameraControls.needsClipping = true;
      cameraControls.clipScissor.set(0, 0, properties.width, properties.height * t);
      (bg.mesh as unknown as { needsClipping?: boolean }).needsClipping = true;
      if (coaster.mesh) coaster.mesh.needsClipping = true;
    }

    cameraControls.viewOffsetX = this.viewOffsetX;
    cameraControls.viewOffsetY = this.viewOffsetY;
    const minSide = Math.min(1, properties.height / Math.max(1, properties.width));
    bg.size.set(minSide, minSide);
    bg.clearColorRatio = r;
    bg.offset.set(0.5, 1 + r);

    coaster.container.position.set(0, 0, 0);
    coaster.container.quaternion.set(0, 0, 0, 1);
    coaster.innerContainer.position.set(0, -0.00860424, 0);

    _e.set(math.fit(t, 2, 3, Math.PI / 2, 0), 0, 0);
    _q.setFromEuler(_e);
    coaster.innerContainer.position.applyQuaternion(_q);
    coaster.innerContainer.quaternion.premultiply(_q);

    const spin = math.fit(t, 1, 2, 0, Math.PI * 2 * -3);
    _q.setFromAxisAngle(_v0.set(1, 1, 1).normalize(), spin);
    coaster.innerContainer.position.applyQuaternion(_q);
    coaster.innerContainer.quaternion.premultiply(_q);

    properties.cameraLookStrength = 0.05;
    properties.cameraDistance = _v0
      .set(0, 0, -1)
      .applyQuaternion(cameraControls.quaternion)
      .dot(_v1.copy(coaster.innerContainer.position).sub(cameraControls.position));

    this.oryzoProRatio = math.saturate(this.oryzoProRatio + 2 * dt * (this.isOryzoProActive ? 1 : -1));
    this.oryzoProMaxRatio = math.saturate(
      this.oryzoProMaxRatio + 2 * dt * (this.isOryzoProMaxActive ? 0.8 : -1.2)
    );

    const stackShow = math.fit(t, 2.7, 3, 0, 1);
    coaster.oryzoProRatio = stackShow * this.oryzoProRatio;
    coaster.oryzoProMaxRatio = stackShow * this.oryzoProMaxRatio;
    cameraControls.viewOffsetY -= 0.015 * this.oryzoProRatio + 0.015 * this.oryzoProMaxRatio;

    coaster.lightPosition.copy(heroScene.coasterLightPosition);
    coaster.lightPosition.z *= -1;
    coaster.lightPosition.lerp(this.lightPosition, r);
    coaster.stackedSharedUniforms.u_haloIntensity.value = math.fit(t, 0.5, 1.2, 1, 0);
    coaster.stackedSharedUniforms.u_blendEnvRatio.value = math.fit(t, 2.3, 2.925, 0, 1);
    coaster.imgBasedTexture = this.coasterImgBaseTexture;
    coaster.imgBasedMVP.copy(this.coasterImgBaseMVP);
    coaster.imgBasedOpacity = math.fit(t, 2.925, 3, 0, 1);
  }

  update() {}
}

export const stackScene = new StackScene();
