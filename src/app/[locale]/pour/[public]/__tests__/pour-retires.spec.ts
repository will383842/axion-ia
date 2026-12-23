import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { mapEnToFr } from "@/lib/i18n/en-to-fr-redirect";
import { SLUGS_POUR_RETIRES, redirectionPourRetire } from "@/lib/refonte/pour-retires";

import { SLUGS_POUR } from "../cles";

describe("redirectionPourRetire : jamais de 404 pour une page « pour » retirée", () => {
  it("les deux pages retirées vont à l'accueil de la même langue", () => {
    for (const slug of ["eti", "grands-groupes"]) {
      expect(redirectionPourRetire(`/fr/pour/${slug}`)).toBe("/fr");
      expect(redirectionPourRetire(`/fr/pour/${slug}/`)).toBe("/fr");
      expect(redirectionPourRetire(`/en/pour/${slug}`)).toBe("/en");
    }
  });

  it("ne touche ni une page vivante, ni une adresse inconnue, ni une autre route", () => {
    for (const slug of SLUGS_POUR) expect(redirectionPourRetire(`/fr/pour/${slug}`)).toBeNull();
    expect(redirectionPourRetire("/fr/pour/jamais-existe")).toBeNull();
    expect(redirectionPourRetire("/fr/pour/eti/x")).toBeNull();
    expect(redirectionPourRetire("/fr/pour")).toBeNull();
    expect(redirectionPourRetire("/fr/blog/eti")).toBeNull();
  });

  it("langue anglaise désactivée : l'accueil anglais mène à l'accueil français, en un saut", () => {
    expect(mapEnToFr("/en")).toBe("/fr");
    expect(mapEnToFr("/fr")).toBe("/fr");
  });

  it("une page retirée n'est plus une page vivante", () => {
    for (const slug of SLUGS_POUR_RETIRES) expect(SLUGS_POUR).not.toContain(slug);
  });

  it("proxy.ts rend un 301, avant la règle de la langue anglaise", () => {
    const proxy = readFileSync(join(process.cwd(), "src/proxy.ts"), "utf8");
    const i = proxy.indexOf("redirectionPourRetire(req.nextUrl.pathname)");
    expect(i).toBeGreaterThan(0);
    expect(i).toBeLessThan(proxy.indexOf("// 0. EN locale disabled"));
    expect(proxy.slice(i, i + 400)).toMatch(/NextResponse\.redirect\([^;]+, 301\)/);
  });
});
