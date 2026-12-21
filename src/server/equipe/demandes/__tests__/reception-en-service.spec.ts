/**
 * @vitest-environment node
 */
// « Réception réellement en service » : `equipe.appel_reception` ET `equipe.garde_demandes`. La même règle gouverne la
// naissance d'une offre (`regimeDemande`) et le contrôle au départ des e-mails (`relecture-au-depart.ts`).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { viderCacheInterrupteursEquipe } from "@/server/equipe/interrupteurs";

import { regimeDemande } from "../garde";
import { offreDejaPosee, receptionAppelEnService } from "../reception-en-service";

// Le cache de 30 s des interrupteurs ne doit pas relier un test au suivant.
beforeEach(() => viderCacheInterrupteursEquipe());

const NOW = new Date("2026-12-21T09:30:00.000Z");
const ALLUME = { value: { actif: true, depuis: "2026-12-18T10:00:00.000Z" } };
const ETEINT = { value: { actif: false, depuis: null } };

/** Une base où chaque clé d'interrupteur a sa valeur ; tout le reste de l'apporteur est « actif ». */
function base(reglages: Record<string, { value: unknown } | null>) {
  return {
    siteSetting: {
      findUnique: async (a: { where: { key: string } }) => reglages[a.where.key] ?? null,
      findMany: async (a: { where: { key: { in: string[] } } }) =>
        a.where.key.in
          .filter((k) => reglages[k])
          .map((k) => ({ key: k, ...reglages[k]!, updatedAt: null, updatedByAdminId: null })),
    },
    apporteurReseau: { findUnique: async () => ({ statut: "signe" }) },
    apporteurReseauRetrait: { findFirst: async () => null },
  };
}

describe("receptionAppelEnService", () => {
  it("les deux interrupteurs allumés : en service", async () => {
    const db = base({ "equipe.garde_demandes": ALLUME, "equipe.appel_reception": ALLUME });
    expect(await receptionAppelEnService(db as never)).toBe(true);
  });

  it.each([
    [
      "equipe.garde_demandes éteint",
      { "equipe.appel_reception": ALLUME, "equipe.garde_demandes": ETEINT },
    ],
    [
      "equipe.appel_reception éteint",
      { "equipe.garde_demandes": ALLUME, "equipe.appel_reception": ETEINT },
    ],
    ["equipe.garde_demandes absent", { "equipe.appel_reception": ALLUME }],
    ["equipe.appel_reception absent", { "equipe.garde_demandes": ALLUME }],
  ])("%s : hors service", async (_nom, reglages) => {
    expect(await receptionAppelEnService(base(reglages) as never)).toBe(false);
  });

  it("une base muette LÈVE (ni « en service » ni « hors service » par défaut)", async () => {
    const db = {
      siteSetting: {
        findUnique: async () => {
          throw new Error("base muette");
        },
      },
    };
    await expect(receptionAppelEnService(db as never)).rejects.toThrow(/base muette/);
  });
});

describe("naissance de l'offre : regimeDemande suit la même règle", () => {
  const avenantEnVigueur = async () => true;

  it("appel_reception allumé SANS garde_demandes : aucune offre ne naît", async () => {
    const db = base({ "equipe.appel_reception": ALLUME });
    expect(await regimeDemande("a1", NOW, db as never, avenantEnVigueur)).toBeNull();
  });

  it("garde_demandes allumé SANS appel_reception : aucune offre ne naît", async () => {
    const db = base({ "equipe.garde_demandes": ALLUME });
    expect(await regimeDemande("a1", NOW, db as never, avenantEnVigueur)).toBeNull();
  });

  it("les deux allumés : l'offre naît", async () => {
    const db = base({ "equipe.garde_demandes": ALLUME, "equipe.appel_reception": ALLUME });
    expect(await regimeDemande("a1", NOW, db as never, avenantEnVigueur)).toBe("appel_v4");
  });
});

describe("offreDejaPosee", () => {
  it("une demande sans état, sans heure limite, sans reprise : aucune offre", () => {
    expect(offreDejaPosee({ appelEtat: null, gardeJusquAt: null, repriseAt: null })).toBe(false);
  });
  it("une demande seulement reprise (réception hors service, entreprise occupée) n'est PAS une offre posée", () => {
    expect(offreDejaPosee({ appelEtat: null, gardeJusquAt: null, repriseAt: NOW })).toBe(false);
  });
  it.each(["attribuee", "forcee", "autre"])(
    "l'état « %s » seul (attribution de l'équipe) n'est PAS une offre posée",
    (appelEtat) => {
      expect(offreDejaPosee({ appelEtat, gardeJusquAt: null, repriseAt: NOW })).toBe(false);
    },
  );
  it.each(["option", "essai", "contact", "echue", "close_autre"])(
    "l'état « %s » né d'une offre : offre posée",
    (appelEtat) => {
      expect(offreDejaPosee({ appelEtat, gardeJusquAt: null, repriseAt: null })).toBe(true);
    },
  );
  it.each([
    { appelEtat: "option", gardeJusquAt: null, repriseAt: null },
    { appelEtat: null, gardeJusquAt: NOW, repriseAt: null },
  ])("%j : offre posée", (d) => {
    expect(offreDejaPosee(d)).toBe(true);
  });
});
