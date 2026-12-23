// @vitest-environment node
import { describe, expect, it } from "vitest";

import { RENDUS_MAX, rendreImage, tailleMemoireRendus } from "..";

// Charge serveur : une carte déjà rendue n'est pas rendue une seconde fois (mêmes octets, même
// promesse), et la mémoire reste bornée quel que soit le nombre de cartes distinctes demandées.
describe("mémoire des rendus", () => {
  it("rend une seule fois la même carte, octets identiques, en-têtes recalculés", async () => {
    const [a, b] = await Promise.all([
      rendreImage("marque", {}, "partage", { versionnee: true }),
      rendreImage("marque", {}, "partage", { versionnee: true, repli: true }),
    ]);
    const [oa, ob] = await Promise.all([a.arrayBuffer(), b.arrayBuffer()]);
    expect(Buffer.from(oa).equals(Buffer.from(ob))).toBe(true);
    expect(a.headers.get("cache-control")).toContain("immutable");
    expect(b.headers.get("cache-control")).not.toContain("immutable");
    expect(tailleMemoireRendus()).toBeGreaterThan(0);
  }, 60_000);

  it("reste bornée", () => {
    expect(RENDUS_MAX).toBeLessThanOrEqual(64);
    expect(tailleMemoireRendus()).toBeLessThanOrEqual(RENDUS_MAX);
  });
});
