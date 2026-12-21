/** « Demande de devis reçue » v2027 : noindex,follow, aucun JSON-LD, aucune promesse de délai, interrupteur. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { lienResolu } from "../../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../../tests/unit/refonte/outils/garde-valeurs";

vi.mock("@/env", () => ({ env: {} }));

import * as contenu from "../contenu-2027";
import { metaDemandeDevisConfirmation2027 } from "../meta-2027";
import { CorpsDemandeDevisConfirmation2027 } from "../Corps";

const DOSSIER = resolve(__dirname, "..");
const PAGE = resolve(DOSSIER, "../page.tsx");
const rendu = () => renderToStaticMarkup(<CorpsDemandeDevisConfirmation2027 />);

describe("confirmation du devis v2027", () => {
  it("aucune valeur interdite, aucune durée ni prix, aucun « Williams »", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(10);
    for (const c of chaines) expect(trouverInterdits(c), c).toEqual([]);
    for (const f of ["Corps.tsx", "contenu-2027.ts", "meta-2027.ts"]) {
      const src = sansCommentaires(readFileSync(resolve(DOSSIER, f), "utf8"));
      expect(src, f).not.toMatch(/["']use client["']/);
      expect(src, f).not.toMatch(/Williams|\d\s?(?:€|jours?|heures?|min)\b/i);
    }
  });
  it("un seul H1 « Demande reçue. », aucun JSON-LD, aucun <main>", () => {
    const html = rendu();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toContain('data-refonte="2027"');
    expect(html).not.toContain("application/ld+json");
    expect(html).not.toContain("<main");
    expect(html).toContain("/refonte/pages/confirmation.css");
  });
  it("liens internes sur disque", () => {
    const hrefs = [...rendu().matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
    for (const h of hrefs.filter((x) => x.startsWith("/")))
      expect(lienResolu(h.replace(/^\/fr(?=\/|$)/, "") || "/"), h).toBe(true);
  });
  it("métadonnées : noindex, follow", async () => {
    const m = await metaDemandeDevisConfirmation2027();
    expect(m.robots).toEqual({ index: false, follow: true });
  });
  it("page.tsx : interrupteur sur clé hors pages.ts, import dynamique, ancien rendu conservé", () => {
    const src = sansCommentaires(readFileSync(PAGE, "utf8"));
    expect(src.match(/pageNouvelle\(CLE/g)).toHaveLength(2);
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
    expect(src).toContain("CheckCircle2");
  });
});
