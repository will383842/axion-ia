/**
 * Tableau SEO ancien / nouveau d'Audit IA v2027 : produit par script (consigne § 4). Écrit le fichier demandé si
 * `TABLEAU_SEO_SORTIE` est défini ; vérifie toujours que les six routes y figurent.
 */
import { writeFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/equipe/carte-source", () => ({
  lireCarteCollaborateurs: async () => ({ fiches: [] }),
}));
vi.mock("@/components/forms/UnifiedContactForm", () => ({
  UnifiedContactForm: () => <form />,
}));

import { tableauSeoAudit } from "./outils/tableau-seo-audit";

describe("tableau SEO d'Audit IA v2027", () => {
  it("couvre les six routes et ne perd aucun champ", async () => {
    const md = await tableauSeoAudit();
    for (const r of [
      "/fr/audit",
      "/fr/audit/cible",
      "/fr/audit/strategique-pme",
      "/fr/audit/strategique-eti",
      "/fr/audit/demande",
      "/fr/prix-audit-ia",
    ])
      expect(md).toContain(`### ${r}`);
    expect(md.match(/\| H2 \|/g)).toHaveLength(6);
    const sortie = process.env["TABLEAU_SEO_SORTIE"];
    if (sortie) writeFileSync(sortie, md);
  });
});
