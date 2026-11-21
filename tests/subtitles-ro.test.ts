import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { dedupeCaptions, pickMandatoryCaption, roSourceNames } from "../src/lib/subtitles";

const cap = (lang: string, release: string, provider = "OpenSubtitles v3", hi = false) => ({
  url: `https://p/${release}-${provider}.srt`,
  lang,
  label: `${lang} ${release} · ${provider}`,
  provider,
  release,
  hi,
});

describe("subtitrări RO obligatorii — agregare și alegere", () => {
  it("dedupeCaptions păstrează versiunile distincte din surse diferite", () => {
    const merged = [
      cap("ro", "Shawshank.1080p.BluRay", "OpenSubtitles v3"),
      cap("ro", "Shawshank.1080p.BluRay", "OpenSubtitles subs5"), // dublură aceeași versiune, altă sursă
      cap("ro", "Shawshank.720p.WEB", "OpenSubtitles subs5"),     // versiune diferită — se păstrează
      cap("en", "Shawshank.1080p.BluRay", "OpenSubtitles v3"),
    ];
    const out = dedupeCaptions(merged as never);
    assert.equal(out.filter((c) => c.lang === "ro").length, 2);
    assert.equal(out.length, 3);
  });

  it("dedupeCaptions preferă variantele HI la release identic", () => {
    const out = dedupeCaptions([cap("ro", "A.Release"), { ...cap("ro", "A.Release"), hi: true }] as never);
    assert.equal(out.length, 1);
    assert.equal(out[0].hi, true);
  });

  it("pickMandatoryCaption alege româna chiar dacă e ultima din listă", () => {
    const list = [cap("en", "A"), cap("fr", "B"), cap("ro", "C"), cap("ro", "D")] as never[];
    const pick = pickMandatoryCaption(list as never);
    assert.ok(pick);
    assert.equal((pick as { lang: string }).lang, "ro");
  });

  it("pickMandatoryCaption cade pe engleză când nu există RO, pe prima când nu există nimic cunoscut", () => {
    const en = pickMandatoryCaption([cap("fr", "A"), cap("en", "B")] as never);
    assert.equal((en as { lang: string }).lang, "en");
    const fallback = pickMandatoryCaption([cap("de", "A")] as never);
    assert.equal((fallback as { lang: string }).lang, "de");
    assert.equal(pickMandatoryCaption([]), null);
  });

  it("roSourceNames extrage sursele distincte din etichete", () => {
    const names = roSourceNames([
      { lang: "ro", label: "română Shawshank.BluRay · OpenSubtitles v3" },
      { lang: "ro", label: "română Shawshank.WEB · OpenSubtitles subs5" },
      { lang: "ro", label: "Romanian · VidSpark" },
      { lang: "en", label: "english · Wing" },
    ] as never);
    assert.deepEqual(names.sort(), ["OpenSubtitles subs5", "OpenSubtitles v3", "VidSpark"].sort());
  });

  it("roSourceNames returnează gol fără RO", () => {
    assert.deepEqual(roSourceNames([{ lang: "en", label: "english · Wing" }] as never), []);
  });
});
