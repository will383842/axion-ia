import { describe, expect, it } from "vitest";
import { extraireScripts } from "../../../docs/mesures/mesure-first-load-par-route.mjs";

const HTML = `<html><head>
<script src="/_next/static/chunks/normal-1.js"></script>
<script src="/_next/static/chunks/legacy.js" nomodule=""></script>
<script src="/_next/static/chunks/async-2.js" async=""></script>
<script defer src="/_next/static/chunks/defer-3.js"></script>
<script src='/_next/static/chunks/apostrophes-4.js?a=1&amp;b=2'></script>
<script src="/autre/hors-chunks.js"></script>
<script>console.log("inline")</script>
<script src="/_next/static/chunks/normal-1.js"></script>
</head></html>`;

describe("extraireScripts", () => {
  const r = extraireScripts(HTML);
  it("compte les scripts normaux, async, defer et à apostrophes (dédupliqués)", () => {
    expect(r.chemins).toEqual([
      "/_next/static/chunks/normal-1.js",
      "/_next/static/chunks/async-2.js",
      "/_next/static/chunks/defer-3.js",
      "/_next/static/chunks/apostrophes-4.js?a=1&b=2",
    ]);
  });
  it("exclut nomodule du total et le rapporte à part", () => {
    expect(r.nomodule).toEqual(["/_next/static/chunks/legacy.js"]);
    expect(r.chemins).not.toContain("/_next/static/chunks/legacy.js");
  });
  it("relève à part les scripts async/defer", () => {
    expect(r.asyncDefer).toEqual([
      "/_next/static/chunks/async-2.js",
      "/_next/static/chunks/defer-3.js",
    ]);
  });
});
