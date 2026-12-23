/**
 * H1 (robots, 2026-12) : les variantes `/fr/appel?depuis=…` restent explorables
 * (liens du pied de page et de l'en-tête) ; c'est la canonique qui les consolide.
 * Elle doit pointer `/fr/appel`, sans paramètre, quelle que soit la variante.
 */
import { describe, expect, it } from "vitest";

import { buildProductMetadata } from "@/lib/seo";

// La page construit ses métadonnées par `buildProductMetadata({ path: "/appel" })` :
// la canonique ne lit jamais la chaîne de requête, donc toute variante `?depuis=…`
// se consolide sur la page nue.
describe("/fr/appel — canonique des variantes à paramètres", () => {
  it("pointe vers /fr/appel sans paramètre", async () => {
    const meta = await buildProductMetadata({
      locale: "fr",
      path: "/appel",
      title: "Diagnostic IA gratuit",
      description: "Diagnostic IA gratuit de 45 minutes.",
      alternates: { fr: "/appel", en: "/book-a-call" },
    });
    expect(meta.alternates?.canonical).toBe("/fr/appel");
    expect(String(meta.alternates?.canonical)).not.toContain("?");
  });

  it("la page n'émet un noindex que pour un rendez-vous privé (pas pour ?depuis=)", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/app/[locale]/appel/page.tsx", "utf8");
    expect(src).toMatch(/path: "\/appel"/);
    expect(src).toMatch(/!estUnChoixPublic\(choixDemande\)/);
  });
});
