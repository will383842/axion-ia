import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../../shared/revalidate-content", () => ({ revalidateContent: vi.fn() }));

import {
  SEUIL_SIMILARITE,
  mesurerRessemblance,
  ressemblanceParSection,
  sectionsARefaire,
} from "../similarite";
import { blocRessemblance } from "../examen/consignes";

const A =
  "j accompagne les dirigeants de pme dans leurs premiers pas avec l intelligence artificielle au quotidien";

describe("ressemblanceParSection (lot 9)", () => {
  it("mesure section par section et rend les expressions de NOTRE texte retrouvées chez le voisin", () => {
    const r = ressemblanceParSection(
      {
        presentation: A,
        chemin_ia: "Un texte tout autre, écrit avec d'autres mots et d'autres images.",
      },
      {
        presentation: A,
        chemin_ia: "Rien à voir avec ce que la personne raconte ici dans sa page.",
      },
    );
    expect(r.sections["presentation"]).toBe(1);
    expect(r.sections["chemin_ia"]).toBeUndefined();
    expect(r.expressions["presentation"]!.length).toBeGreaterThan(0);
    // Les expressions viennent du texte de la personne : jamais du voisin seul.
    for (const e of r.expressions["presentation"]!) expect(A.toLowerCase()).toContain(e);
  });

  it("sectionsARefaire : celles au seuil, les plus proches d'abord, bornées", () => {
    expect(sectionsARefaire({ a: 0.9, b: 0.1, c: 0.5 }, 4)).toEqual(["a", "c"]);
    expect(sectionsARefaire({ a: 0.9, b: 0.8, c: 0.5 }, 2)).toEqual(["a", "b"]);
    // Aucune au seuil : les deux plus proches, sinon la page ne serait jamais réécrite.
    expect(sectionsARefaire({ a: 0.2, b: 0.1, c: 0.05 }, 4)).toEqual(["a", "b"]);
    expect(sectionsARefaire({}, 4)).toEqual([]);
    expect(SEUIL_SIMILARITE).toBe(0.3);
  });
});

describe("mesurerRessemblance (lot 9)", () => {
  it("compare aux seules pages PUBLIÉES, par identifiant, sans jamais écrire", async () => {
    const moi = { id: "m1", jobTitle: null, bioMd: A, categoryAnswers: {} };
    const voisin = { id: "m2", jobTitle: null, bioMd: A, categoryAnswers: {} };
    const db = {
      teamMember: {
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
          where.id === "m1" ? moi : where.id === "m2" ? voisin : null,
        ),
        findMany: vi.fn(async (_a?: unknown) => [voisin]),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      teamMemberTexte: { findMany: vi.fn(async () => []), create: vi.fn(), updateMany: vi.fn() },
    };
    const r = await mesurerRessemblance("m1", { db: db as never });
    expect(r.voisinId).toBe("m2");
    expect(r.max).toBeGreaterThanOrEqual(SEUIL_SIMILARITE);
    expect(r.sections["presentation"]).toBe(1);
    const filtre = (
      db.teamMember.findMany.mock.calls[0]![0] as unknown as { where: Record<string, unknown> }
    ).where;
    expect(filtre).toEqual({ status: "publie", id: { not: "m1" } });
    expect(db.teamMember.update).not.toHaveBeenCalled();
    expect(db.teamMember.updateMany).not.toHaveBeenCalled();
    expect(db.teamMemberTexte.create).not.toHaveBeenCalled();
  });
});

describe("pc-ressemblance-v1", () => {
  it("bloc figé, uniquement des expressions de notre texte", () => {
    expect(blocRessemblance({ presentation: ["j accompagne les dirigeants"] })).toBe(
      `ANGLES À ÉVITER (version pc-ressemblance-v1)
Chaque page du site doit se distinguer des autres. Pour les sections listées plus haut, change l'angle : l'ordre des idées, les images, les exemples. Tu gardes strictement les mêmes faits et tu n'en ajoutes aucun.
<section id="presentation"> : ces expressions de ton texte ressemblent trop à une autre page du site, remplace-les par des mots et des exemples propres à la personne : « j accompagne les dirigeants ».`,
    );
    expect(blocRessemblance({ chemin_ia: [] })).toContain(
      "ce texte ressemble trop à une autre page",
    );
  });
});
