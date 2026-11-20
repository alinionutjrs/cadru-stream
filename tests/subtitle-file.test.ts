import { test } from "node:test";
import assert from "node:assert/strict";
import { srtToVtt, parseCues, applyOffsetToVtt, formatVttTimestamp } from "../src/lib/subtitle-file.ts";

const SRT = `1
00:00:31,133 --> 00:00:35,132
<i>Într-o epocă
în care magia părea reală...</i>

2
00:01:02,000 --> 00:01:05,500
Un chip...
`;

test("conversia SRT → WebVTT păstrează diacriticele românești", () => {
  const vtt = srtToVtt(SRT);
  assert.ok(vtt.startsWith("WEBVTT"));
  assert.ok(vtt.includes("Într-o epocă"));
  assert.ok(vtt.includes("00:00:31.133 --> 00:00:35.132"));
  assert.ok(!vtt.includes(","), "timpii VTT folosesc punct, nu virgulă");
});

test("parseCues extrage cue-uri corecte", () => {
  const cues = parseCues(SRT);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].start, 31.133);
  assert.ok(Math.abs(cues[0].end - 35.132) < 1e-6);
  assert.ok(cues[1].text.includes("Un chip"));
  // tagurile HTML sunt eliminate
  assert.ok(!cues[0].text.includes("<i>"));
});

test("VTT valid rămâne neatins", () => {
  const vtt = "WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nSalut\n";
  assert.equal(srtToVtt(vtt), vtt);
});

test("SRT invalid eșuează explicit", () => {
  assert.throws(() => srtToVtt("asta nu e o subtitrare"));
});

test("aplicarea offsetului modifică timpii exact", () => {
  const vtt = applyOffsetToVtt(SRT, -2.5);
  const cues = parseCues(vtt);
  assert.ok(Math.abs(cues[0].start - 28.633) < 0.001);
  assert.ok(cues[0].start >= 0);
});

test("formatVttTimestamp produce format standard", () => {
  assert.equal(formatVttTimestamp(3661.5), "01:01:01.500");
  assert.equal(formatVttTimestamp(0), "00:00:00.000");
});
