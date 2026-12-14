import { LinearFilter, NearestFilter, RepeatWrapping, Texture, Vector2 } from "three";
import { properties } from "../core/properties";
import { settings } from "../core/settings";
import { shaderHelper } from "./shaderChunks";

export const getBlueNoiseShader = `
uniform sampler2D u_blueNoiseTexture;
uniform vec2 u_blueNoiseTexelSize;
uniform vec2 u_blueNoiseCoordOffset;
vec3 getBlueNoise(vec2 coord){
  return texture2D(u_blueNoiseTexture,coord*u_blueNoiseTexelSize+u_blueNoiseCoordOffset).rgb;
}
vec3 getStaticBlueNoise(vec2 coord){
  return texture2D(u_blueNoiseTexture,coord*u_blueNoiseTexelSize).rgb;
}`;

class BlueNoise {
  readonly TEXTURE_SIZE = 128;
  sharedUniforms = {
    u_blueNoiseTexture: { value: null as Texture | null },
    u_blueNoiseLinearTexture: { value: null as Texture | null },
    u_blueNoiseTexelSize: { value: new Vector2(1 / 128, 1 / 128) },
    u_blueNoiseCoordOffset: { value: new Vector2() },
  };

  preInit() {
    const linearTex = new Texture();
    linearTex.generateMipmaps = false;
    linearTex.minFilter = LinearFilter;
    linearTex.magFilter = LinearFilter;
    linearTex.wrapS = RepeatWrapping;
    linearTex.wrapT = RepeatWrapping;

    const nearestTex = new Texture();
    nearestTex.generateMipmaps = false;
    nearestTex.minFilter = NearestFilter;
    nearestTex.magFilter = NearestFilter;
    nearestTex.wrapS = RepeatWrapping;
    nearestTex.wrapT = RepeatWrapping;

    const item = properties.loader.add<HTMLImageElement>(
      `${settings.TEXTURE_PATH}LDR_RGB1_0.png`,
      {
        type: "image",
        weight: 55,
        onLoad: (img) => {
          nearestTex.image = img;
          linearTex.image = img;
          nearestTex.needsUpdate = true;
          linearTex.needsUpdate = true;
        },
      }
    );
    nearestTex.image = item.content;
    linearTex.image = item.content;

    this.sharedUniforms.u_blueNoiseTexture.value = nearestTex;
    this.sharedUniforms.u_blueNoiseLinearTexture.value = linearTex;
    this.sharedUniforms.u_blueNoiseTexelSize.value = new Vector2(
      1 / this.TEXTURE_SIZE,
      1 / this.TEXTURE_SIZE
    );
    shaderHelper.addChunk("getBlueNoise", getBlueNoiseShader);
  }

  update() {
    this.sharedUniforms.u_blueNoiseCoordOffset.value.set(Math.random(), Math.random());
  }
}

export const blueNoise = new BlueNoise();
