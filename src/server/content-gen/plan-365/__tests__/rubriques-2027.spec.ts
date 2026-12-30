/**
 * Défaut 5 du parcours complet du 30/12 : aucun article 2027 n'allait dans une rubrique du blog.
 * Chaque titre porte une rubrique qui existe, et elle est posée sur le job sans toucher ni le
 * texte, ni les consignes, ni le choix du titre.
 */
import fs from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { createMock } = vi.hoisted(() => ({ createMock: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: { contentGenJob: { create: createMock } },
}));

import { BLOG_CATEGORY_LABELS, categorySlugForSector } from "../../lib/category-mapper";
import { besoinDepuisSujetPlan365 } from "../../chaine/branchement/adaptateurs";
import { chargeUtilePlan365 } from "../plan-365";
import { creerPortsPlan365 } from "../plan-365-io";
import { PLAN_365 } from "../donnees";
import { SECTEUR_PAR_ACTIVITE, secteurDuSujet } from "../rubrique";
import { TITRES_2027_PRIORITE } from "../titres-2027-donnees";

const MIGRATION = fs.readFileSync(
  "prisma/migrations/20260616180000_content_gen_categorization/migration.sql",
  "utf8",
);

beforeEach(() => {
  createMock.mockReset();
  createMock.mockResolvedValue({ id: "job1" });
});

describe("rubriques des titres 2027", () => {
  it("chaque titre a une activité connue, donc une rubrique créée en base et affichée", () => {
    expect(TITRES_2027_PRIORITE).toHaveLength(200);
    for (const s of TITRES_2027_PRIORITE) {
      expect(Object.keys(SECTEUR_PAR_ACTIVITE), s.id).toContain(s.activiteSlug);
      const slug = categorySlugForSector(secteurDuSujet(s).serviceSector);
      expect(slug, s.id).not.toBeNull();
      expect(BLOG_CATEGORY_LABELS[slug!], s.id).toBeDefined();
      expect(MIGRATION, s.id).toContain(`'${slug}'`);
    }
  });

  it("activité absente : rubrique par défaut ; plan 365 inchangé", () => {
    const s = { ...TITRES_2027_PRIORITE[0]!, activiteSlug: null };
    expect(secteurDuSujet(s)).toEqual({ serviceSector: "implementations" });
    expect(secteurDuSujet(PLAN_365[0]!)).toEqual({});
  });

  it("l'activité ne change ni la charge du job ni les données de rédaction", () => {
    for (const s of TITRES_2027_PRIORITE) {
      const sans = { ...s, activiteSlug: null };
      expect(chargeUtilePlan365(s)).toEqual(chargeUtilePlan365(sans));
      expect(besoinDepuisSujetPlan365(s, "c1")).toEqual(besoinDepuisSujetPlan365(sans, "c1"));
    }
  });

  it("le job créé (titre lancé ou écarté) porte le secteur, hors de la charge", async () => {
    const s = TITRES_2027_PRIORITE.find((t) => t.id === "C502")!;
    const add = vi.fn().mockResolvedValue(undefined);
    const ports = creerPortsPlan365({ add } as never);
    await ports.enfiler(s);
    await ports.ecarter(s, { code: "doublon_publie", detail: "d" });
    for (const [args] of createMock.mock.calls) {
      expect(args.data.serviceSector).toBe("audits");
      expect(args.data.inputPayload).not.toHaveProperty("vertical");
    }
    expect(createMock).toHaveBeenCalledTimes(2);
    expect(add.mock.calls[0]![1].inputPayload).toEqual(chargeUtilePlan365(s).inputPayload);
  });
});
