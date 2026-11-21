import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseVidoraPayload } from "../src/lib/vidora";

describe("vidora payload parsing", () => {
  it("parses movie payload with HLS master + VTT tracks", () => {
    const parsed = parseVidoraPayload({
      result: true,
      title: "Test Movie",
      imdb_id: "tt0111161",
      year: 1994,
      sources: [
        {
          url: "https://patient-cherry.workerscloud32.workers.dev/hls2/master.m3u8",
          quality: "1080p",
          tracks: [
            { file: "https://cdn.example.com/subs/en.vtt", label: "English" },
            { file: "https://cdn.example.com/subs/ro.vtt", label: "Romanian" },
            { file: "https://cdn.example.com/subs/ro2.vtt", label: "Romanian", language: "ro" },
          ],
        },
      ],
    });
    assert.ok(parsed);
    assert.match(parsed.playlist, /master\.m3u8$/);
    assert.equal(parsed.captions.length, 3);
    assert.equal(parsed.captions[0].language, "en");
    assert.equal(parsed.captions[1].language, "ro");
    assert.ok(parsed.captions.every((c) => c.label.endsWith("· VidSpark")));
  });

  it("rejects result:false (title missing from VidSpark)", () => {
    const parsed = parseVidoraPayload({ result: false, message: "No Vidora link found for this episode" });
    assert.equal(parsed, null);
  });

  it("rejects payloads without a usable source URL", () => {
    assert.equal(parseVidoraPayload({ result: true, sources: [] }), null);
    assert.equal(parseVidoraPayload({ result: true, sources: [{ quality: "1080p" }] }), null);
    assert.equal(parseVidoraPayload(null), null);
  });

  it("falls back to the first http source when none is .m3u8 and dedupes tracks", () => {
    const parsed = parseVidoraPayload({
      result: true,
      sources: [
        { url: "https://paretocdn.site/video/mp4/file.mp4" },
        { url: "not-a-url", tracks: [{ file: "https://s/ro.vtt" }] },
      ],
    });
    assert.ok(parsed);
    assert.equal(parsed.playlist, "https://paretocdn.site/video/mp4/file.mp4");
    assert.equal(parsed.captions.length, 0);
  });
});
