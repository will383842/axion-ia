/** G5 : le plan des implantations liste TOUS les départements, même sans collaborateur. */
import { describe, expect, it } from "vitest";

import { tousLesCodesDepartement } from "@/lib/equipe/departements-limitrophes";

import sitemap from "../sitemap";

describe("sitemap implantations : départements", () => {
  it("contient une entrée par département, et elles passent le filtre d'indexabilité", async () => {
    const entrees = await sitemap({ id: Promise.resolve("implantations") });
    const urls = new Set(entrees.map((e) => new URL(e.url).pathname));
    const codes = tousLesCodesDepartement();
    expect(codes).toHaveLength(101);
    const fr = [...urls].filter(
      (u) => u.startsWith("/fr/implantations/") && u.includes("/departement/"),
    );
    expect(fr).toHaveLength(101);
    expect(urls.has("/fr/implantations/bretagne/departement/35")).toBe(true);
    expect(urls.has("/fr/implantations/corse/departement/2a")).toBe(true);
    expect(urls.has("/fr/implantations/la-reunion/departement/974")).toBe(true);
    // EN désactivé (EN_LOCALE_ENABLED ≠ "true") : aucune URL /en/ ni hreflang EN pour ces pages.
    expect([...urls].some((u) => u.startsWith("/en/") && u.includes("/department/"))).toBe(false);
  });
});
