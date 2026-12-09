import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/equipe/interrupteurs", () => ({ interrupteurEquipeActif: vi.fn() }));
vi.mock("../../shared/revalidate-content", () => ({ revalidateContent: vi.fn() }));

import { cheminsPublicsFiche } from "@/lib/equipe/chemins-publics";
import {
  SEUIL_SIMILARITE,
  calculerSimilarite,
  executerSimilarite,
  texteProprePourComparaison,
  type DepsSimilarite,
} from "../similarite";

const TEXTE_A =
  "Je travaille depuis dix ans avec des artisans du bâtiment pour les aider à gagner du temps sur les devis et les relances de chantier chaque semaine";
const TEXTE_B =
  "Ancien responsable logistique, je connais les tournées de livraison et les entrepôts de la région, et je montre comment un assistant simplifie le quotidien";

function fiche(id: string, chemin: string) {
  return {
    id,
    jobTitle: "",
    bioMd: null,
    categoryAnswers: { categorie: { chemin_ia: chemin } },
  };
}

function fabriqueDb(moi: ReturnType<typeof fiche>, autres: ReturnType<typeof fiche>[]) {
  return {
    teamMember: {
      findUnique: vi.fn().mockResolvedValue(moi),
      findMany: vi.fn().mockResolvedValue(autres),
    },
    teamMemberTexte: { findMany: vi.fn().mockResolvedValue([]) },
  } as unknown as DepsSimilarite["db"];
}

describe("texteProprePourComparaison", () => {
  it("garde les textes dans l'ordre de la page, terrain compris, sans périodes ni noms de secteur", () => {
    const t = texteProprePourComparaison({
      chemin_ia: "CHEMIN",
      etape_1_periode: "2019-2021",
      etape_1_texte: "ETAPE",
      secteur_1_nom: "Bâtiment",
      secteur_1_phrase: "SECTEUR",
      terrain_phrase: "TERRAIN",
      langues: "anglais",
    });
    // « Venue à l'IA » est un paragraphe de « Qui est X » : il vient avant le parcours (maquette v4).
    expect(t).toBe("CHEMIN\nETAPE\nSECTEUR\nTERRAIN");
  });
});

describe("calculerSimilarite", () => {
  it("deux textes identiques ⇒ 1, voisin = identifiant", async () => {
    const db = fabriqueDb(fiche("m1", TEXTE_A), [fiche("m2", TEXTE_A)]);
    expect(await calculerSimilarite("m1", { db })).toEqual({ max: 1, voisinId: "m2" });
  });
  it("textes différents ⇒ sous le seuil de 0,3", async () => {
    const db = fabriqueDb(fiche("m1", TEXTE_A), [fiche("m2", TEXTE_B)]);
    const r = await calculerSimilarite("m1", { db });
    expect(r.max).toBeLessThan(SEUIL_SIMILARITE);
  });
  it("fiche seule ⇒ 0 et voisin nul", async () => {
    const db = fabriqueDb(fiche("m1", TEXTE_A), []);
    expect(await calculerSimilarite("m1", { db })).toEqual({ max: 0, voisinId: null });
  });
  it("seules les autres fiches publiées forment le corpus", async () => {
    const db = fabriqueDb(fiche("m1", TEXTE_A), [fiche("m2", TEXTE_A)]);
    await calculerSimilarite("m1", { db });
    expect(db.teamMember.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: "publie", id: { not: "m1" } } }),
    );
  });
  it("blocs communs exclus : un bloc commun identique n'est pas une ressemblance", async () => {
    // Le bloc commun n'est pas une question de SECTIONS_PAGE : il n'entre jamais dans le texte comparé.
    const a = fiche("m1", TEXTE_A);
    const b = fiche("m2", TEXTE_B);
    (a.categoryAnswers.categorie as Record<string, string>)["journee_ia"] =
      "BLOC COMMUN IDENTIQUE JOURNEE IA";
    (b.categoryAnswers.categorie as Record<string, string>)["journee_ia"] =
      "BLOC COMMUN IDENTIQUE JOURNEE IA";
    const r = await calculerSimilarite("m1", { db: fabriqueDb(a, [b]) });
    expect(r.max).toBeLessThan(SEUIL_SIMILARITE);
  });
});

function fabriqueExec(sur: {
  nature?: string;
  etat?: string;
  status?: string;
  avant?: number | null;
}) {
  const db = {
    teamPageAmelioration: {
      findUnique: vi.fn().mockResolvedValue({
        id: "s1",
        memberId: "m1",
        nature: sur.nature ?? "similarite",
        etat: sur.etat ?? "en_attente",
      }),
      findFirst: vi
        .fn()
        .mockResolvedValue(
          sur.avant === null || sur.avant === undefined ? null : { similariteMax: sur.avant },
        ),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      update: vi.fn().mockResolvedValue({}),
    },
    teamMember: {
      findUnique: vi.fn().mockResolvedValue({ slug: "marie-lyon", status: sur.status ?? "publie" }),
    },
  };
  return db;
}

describe("executerSimilarite", () => {
  it("interrupteur éteint ⇒ rien d'écrit sauf l'état eteinte, aucun calcul", async () => {
    const db = fabriqueExec({});
    const calculer = vi.fn();
    const revalider = vi.fn();
    const r = await executerSimilarite("s1", {
      db: db as never,
      interrupteurActif: async () => false,
      calculer,
      revalider,
    });
    expect(r).toBe("eteinte");
    expect(calculer).not.toHaveBeenCalled();
    expect(revalider).not.toHaveBeenCalled();
    expect(db.teamPageAmelioration.update).not.toHaveBeenCalled();
    expect(db.teamPageAmelioration.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ etat: "eteinte" }) }),
    );
  });

  it("une ligne d'une autre nature ou déjà traitée est ignorée", async () => {
    for (const sur of [{ nature: "amelioration" }, { etat: "terminee" }]) {
      const db = fabriqueExec(sur);
      const calculer = vi.fn();
      expect(
        await executerSimilarite("s1", {
          db: db as never,
          interrupteurActif: async () => true,
          calculer,
          revalider: vi.fn(),
        }),
      ).toBe("ignoree");
      expect(calculer).not.toHaveBeenCalled();
    }
  });

  it("franchissement du seuil sur fiche publiée ⇒ revalidation avec les chemins publics de la fiche", async () => {
    const db = fabriqueExec({ avant: 0.1 });
    const revalider = vi.fn().mockResolvedValue({ ok: true });
    const r = await executerSimilarite("s1", {
      db: db as never,
      interrupteurActif: async () => true,
      calculer: async () => ({ max: 0.5, voisinId: "m2" }),
      revalider,
    });
    expect(r).toBe("terminee");
    expect(db.teamPageAmelioration.update).toHaveBeenCalledWith({
      where: { id: "s1" },
      data: expect.objectContaining({
        etat: "terminee",
        similariteMax: 0.5,
        similariteVoisinId: "m2",
      }),
    });
    expect(revalider).toHaveBeenCalledTimes(1);
    expect(revalider).toHaveBeenCalledWith(cheminsPublicsFiche("marie-lyon"));
  });

  it("retour sous le seuil ⇒ revalidation aussi", async () => {
    const db = fabriqueExec({ avant: 0.6 });
    const revalider = vi.fn();
    await executerSimilarite("s1", {
      db: db as never,
      interrupteurActif: async () => true,
      calculer: async () => ({ max: 0.1, voisinId: "m2" }),
      revalider,
    });
    expect(revalider).toHaveBeenCalledTimes(1);
  });

  it("indexabilité inchangée ⇒ aucune revalidation", async () => {
    for (const [avant, max] of [
      [0.1, 0.2],
      [0.5, 0.9],
      [null, 0],
    ] as const) {
      const db = fabriqueExec({ avant });
      const revalider = vi.fn();
      await executerSimilarite("s1", {
        db: db as never,
        interrupteurActif: async () => true,
        calculer: async () => ({ max, voisinId: null }),
        revalider,
      });
      expect(revalider).not.toHaveBeenCalled();
    }
  });

  it("fiche non publiée qui franchit le seuil ⇒ aucune revalidation", async () => {
    const db = fabriqueExec({ avant: 0.1, status: "brouillon" });
    const revalider = vi.fn();
    await executerSimilarite("s1", {
      db: db as never,
      interrupteurActif: async () => true,
      calculer: async () => ({ max: 0.8, voisinId: "m2" }),
      revalider,
    });
    expect(revalider).not.toHaveBeenCalled();
  });
});
