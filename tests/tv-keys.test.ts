import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { normalizeTvKey, tvPlatformLabel } from "../src/lib/tv-keys";

describe("tv-keys — tastele telecomenzii TV", () => {
  it("mapază keyCode-urile LG webOS", () => {
    assert.equal(normalizeTvKey({ key: "undefined", keyCode: 415 }), "play");
    assert.equal(normalizeTvKey({ key: "undefined", keyCode: 413 }), "stop");
    assert.equal(normalizeTvKey({ key: "undefined", keyCode: 412 }), "rew");
    assert.equal(normalizeTvKey({ key: "undefined", keyCode: 417 }), "ff");
    assert.equal(normalizeTvKey({ key: "undefined", keyCode: 461 }), "back");
  });

  it("mapază keyCode-urile Samsung Tizen", () => {
    assert.equal(normalizeTvKey({ key: "undefined", keyCode: 10009 }), "back");
    assert.equal(normalizeTvKey({ key: "undefined", keyCode: 10252 }), "play");
    assert.equal(normalizeTvKey({ key: "undefined", keyCode: 19 }), "pause");
  });

  it("mapază numele standard ale tastelor media", () => {
    assert.equal(normalizeTvKey({ key: "MediaPlayPause", keyCode: 0 }), "play");
    assert.equal(normalizeTvKey({ key: "MediaFastForward" }), "ff");
    assert.equal(normalizeTvKey({ key: "GoBack" }), "back");
    assert.equal(normalizeTvKey({ key: "BrowserBack" }), "back");
    assert.equal(normalizeTvKey({ key: "Backspace" }), "back");
  });

  it("tastele obișnuite rămân netratate (null)", () => {
    assert.equal(normalizeTvKey({ key: "ArrowRight", keyCode: 39 }), null);
    assert.equal(normalizeTvKey({ key: "Enter", keyCode: 13 }), null);
    assert.equal(normalizeTvKey({ key: "a" }), null);
    assert.equal(normalizeTvKey({ key: "" }), null);
  });

  it("prioritate: keyCode-ul bate numele (telecomenzi cu key nedefinit)", () => {
    assert.equal(normalizeTvKey({ key: "ArrowRight", keyCode: 461 }), "back");
  });
});

describe("tv-keys — platforma TV după user-agent", () => {
  it("recunoaște webOS, Tizen, Fire TV, Android TV, Apple TV", () => {
    assert.equal(tvPlatformLabel("Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 WebAppManager"), "LG webOS");
    assert.equal(tvPlatformLabel("Mozilla/5.0 (Linux; Tizen 6.5; SmartHub; SMART-TV) AppleWebKit/537.36"), "Samsung Tizen");
    assert.equal(tvPlatformLabel("Mozilla/5.0 (Linux; Android 9; AFTBUILDOPI)"), "Amazon Fire TV");
    assert.equal(tvPlatformLabel("Mozilla/5.0 (CrKey arm)"), "Android TV / Google TV");
    assert.equal(tvPlatformLabel("AppleTV6,2"), "Apple TV");
    assert.equal(tvPlatformLabel("SMART-TV; Mozilla/5.0"), "Smart TV");
  });

  it("returnează „” pe browserele normale", () => {
    assert.equal(tvPlatformLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5)"), "");
    assert.equal(tvPlatformLabel("Mozilla/5.0 (Windows NT 10.0) Chrome/125"), "");
  });
});
