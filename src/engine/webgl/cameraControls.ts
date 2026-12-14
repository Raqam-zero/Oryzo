import {
  Camera,
  Euler,
  Mesh,
  Quaternion,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from "three";
import { browser } from "../core/browser";
import { input } from "../core/input";
import { math } from "../core/math";
import { properties } from "../core/properties";
import { scrollManager } from "../core/scrollManager";
import type { TAAPerspectiveCamera } from "./taaCamera";

const _q = new Quaternion();
const _e = new Euler();
const _scissor = new Vector4();
let _scissorTest = false;

class DeviceOrientationControls {
  private _camera: Camera;
  private _alpha = 0;
  private _beta = 0;
  private _gamma = 0;
  private _orient = 0;
  granted = false;
  hasValue = false;

  private _zee = new Vector3(0, 0, 1);
  private _euler = new Euler();
  private _q0 = new Quaternion();
  private _q1 = new Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));

  constructor(camera: Camera) {
    this._camera = camera;
  }

  connect = () => {
    const devOrient = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<string>;
    };
    if (devOrient && typeof devOrient.requestPermission === "function") {
      devOrient
        .requestPermission()
        .then((res) => {
          if (res === "granted") {
            this.granted = true;
            window.addEventListener("orientationchange", this._onOrient);
            window.addEventListener("deviceorientation", this._onDeviceOrient);
          }
        })
        .catch(() => {});
    } else {
      this.granted = true;
      window.addEventListener("orientationchange", this._onOrient);
      window.addEventListener("deviceorientation", this._onDeviceOrient);
    }
  };

  private _onOrient = () => {
    this._orient = (window.screen?.orientation?.angle || 0) * math.DEG2RAD;
  };

  private _onDeviceOrient = (e: DeviceOrientationEvent) => {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    this.hasValue = true;
    this._alpha = e.alpha * math.DEG2RAD;
    this._beta = e.beta * math.DEG2RAD;
    this._gamma = e.gamma * math.DEG2RAD;
  };

  update() {
    if (!this.hasValue) return;
    this._euler.set(this._beta, this._alpha, -this._gamma, "YXZ");
    this._camera.quaternion.setFromEuler(this._euler);
    this._camera.quaternion.multiply(this._q1);
    this._camera.quaternion.multiply(this._q0.setFromAxisAngle(this._zee, -this._orient));
  }

  dispose() {
    window.removeEventListener("orientationchange", this._onOrient);
    window.removeEventListener("deviceorientation", this._onDeviceOrient);
  }
}

export interface ClippingMesh extends Mesh {
  needsClipping?: boolean;
  _onBeforeRender?: Mesh["onBeforeRender"];
  _onAfterRender?: Mesh["onAfterRender"];
}

class CameraControls {
  useOrbitControls = false;
  viewOffsetX = 0;
  viewOffsetY = 0;
  needsClipping = false;
  clipScissor = new Vector4();
  position = new Vector3(0, 0, 5);
  quaternion = new Quaternion(0, 0, 0, 1);
  fov = 60;
  zoom = 1;
  cameraDistance = 1;
  deviceQuaterion = new Quaternion(0, 0, 0, 1);
  deviceEuler = new Euler(0, 0, 0);
  deviceVirtualMouseXY = new Vector2(0, 0);
  deviceVirtualMouseXYPrev = new Vector2(0, 0);
  isDeviceReady = false;

  private _camera!: TAAPerspectiveCamera;
  private _devControls: DeviceOrientationControls | null = null;
  private _devCam: Camera | null = null;
  private _baseDevQ = new Quaternion();
  private _targetDevQ = new Quaternion();

  preInit() {
    this._camera = properties.camera!;
    this._camera.position.copy(this.position);
    if (browser.isMobile) {
      this._devCam = new Camera();
      const connect = () => {
        if (!this._devControls) {
          this._devControls = new DeviceOrientationControls(this._devCam!);
        }
        if (!this._devControls.granted) {
          this._devControls.connect();
        }
      };
      if (browser.isIOS) {
        connect();
        properties.onFirstClicked.addOnce(connect);
      } else {
        connect();
      }
    }
  }

  init() {}
  resize() {}

  dispose() {
    this._devControls?.dispose();
  }

  initClippingMesh(mesh: ClippingMesh) {
    mesh._onBeforeRender = mesh.onBeforeRender;
    mesh._onAfterRender = mesh.onAfterRender;
    mesh.onBeforeRender = (r, s, c, g, m, grp) => {
      mesh._onBeforeRender?.(r, s, c, g, m, grp);
      if (mesh.needsClipping && this.needsClipping) {
        _scissorTest = r.getScissorTest();
        r.getScissor(_scissor);
        r.setScissorTest(true);
        r.setScissor(this.clipScissor);
      }
    };
    mesh.onAfterRender = (r: WebGLRenderer, s, c, g, m, grp) => {
      if (mesh.needsClipping && this.needsClipping) {
        r.setScissor(_scissor.x, _scissor.y, _scissor.width, _scissor.height);
        r.setScissorTest(_scissorTest);
      }
      mesh.needsClipping = false;
      mesh._onAfterRender?.(r, s, c, g, m, grp);
    };
  }

  preUpdate(dt: number) {
    this.position.set(0, 0, 5);
    this.quaternion.set(0, 0, 0, 1);
    this.fov = 60;
    this.cameraDistance = 1;
    this.zoom = 1;
    this.needsClipping = false;
    this.viewOffsetX = 0;
    this.viewOffsetY = 0;

    if (browser.isMobile && this._devControls && this._devCam) {
      this._devControls.update();
      if (this._devControls.hasValue) {
        if (!this.isDeviceReady) {
          this.isDeviceReady = true;
          this._targetDevQ.copy(this._devCam.quaternion);
          this._baseDevQ.copy(this._devCam.quaternion);
        }
        this._targetDevQ.slerp(this._devCam.quaternion, 1 - Math.exp(-dt * 10));
        this._baseDevQ.slerp(this._targetDevQ, 1 - Math.exp(-dt * 6));
        this.deviceQuaterion.copy(this._baseDevQ).invert().multiply(this._targetDevQ);
        this.deviceEuler.setFromQuaternion(this.deviceQuaterion);
        const mx = math.clamp(this.deviceEuler.y * 5, -1, 1);
        const my = math.clamp(this.deviceEuler.x * 5, -1, 1);
        this.deviceVirtualMouseXYPrev.copy(this.deviceVirtualMouseXY);
        this.deviceVirtualMouseXY.set(mx, my);
      }
    }
  }

  update(dt: number) {
    const cam = this._camera;
    if (!cam) return;

    cam.matrix.identity();
    cam.matrix.decompose(cam.position, cam.quaternion, cam.scale);
    cam.position.copy(this.position);
    cam.quaternion.copy(this.quaternion);
    cam.fov = this.fov;
    cam.zoom = this.zoom;
    this.cameraDistance = properties.cameraDistance;
    cam.translateZ(-this.cameraDistance);

    if (this.isDeviceReady) {
      properties.cameraLookX = math.clamp(
        this.deviceEuler.x,
        -properties.cameraLookStrength,
        properties.cameraLookStrength
      );
      properties.cameraLookY = math.clamp(
        this.deviceEuler.y,
        -properties.cameraLookStrength,
        properties.cameraLookStrength
      );
    } else {
      const tx = math.clamp(input.mouseXY.y, -1, 1) * properties.cameraLookStrength;
      const ty = math.clamp(-input.mouseXY.x, -1, 1) * properties.cameraLookStrength;
      const factor = math.saturate(
        Math.max(Math.abs(scrollManager.scrollViewDelta) * 10, 1 - Math.exp(-dt * properties.cameraLookEaseFactor))
      );
      properties.cameraLookX += (tx - properties.cameraLookX) * factor;
      properties.cameraLookY += (ty - properties.cameraLookY) * factor;
    }

    _e.set(properties.cameraLookX, properties.cameraLookY, 0);
    _q.setFromEuler(_e);
    cam.quaternion.multiply(_q);
    cam.translateZ(this.cameraDistance);

    const vw = properties.viewportWidth || 1;
    const vh = properties.viewportHeight || 1;
    cam.setViewOffset(vw, vh, -this.viewOffsetX * vw, -this.viewOffsetY * vh, vw, vh);
    cam.updateProjectionMatrix();
    cam.updateMatrix();
    cam.updateMatrixWorld(true);
    cam.mvp.copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  }
}

export const cameraControls = new CameraControls();
