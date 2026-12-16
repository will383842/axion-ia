import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  db: {} as Record<string, unknown>,
  appelerModele: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: h.db }));
vi.mock("../appel-modele", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../appel-modele")>()),
  appelerModele: h.appelerModele,
}));
vi.mock("@/server/equipe/textes/plafonds", () => ({
  verifierPlafonds: vi.fn().mockResolvedValue({ ok: true }),
  enregistrerCout: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/server/equipe/textes/lecture", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/equipe/textes/lecture")>()),
  lireTextesEnVigueur: vi.fn().mockResolvedValue({}),
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  interrupteurEquipeActif: vi.fn(
    async (cle: string) => cle === "equipe.redaction_v3" || cle === "equipe.redaction_auto",
  ),
  CLES_EQUIPE: { redactionV3: "equipe.redaction_v3" },
}));

import { tirerExemples } from "@/lib/equipe/exemples-concrets";
import { executerAmelioration } from "../ameliorer";

const ORIGINE = "Je présente la Journée IA aux artisans de Nantes avec un chatbot et la veille.";

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(h.db, {
    teamPageAmelioration: {
      findUnique: vi.fn().mockResolvedValue({ id: "a1", memberId: "m1", etat: "en_attente" }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      update: vi.fn().mockResolvedValue({}),
    },
    teamMember: {
      findUnique: vi.fn().mockResolvedValue({
        id: "m1",
        slug: "thomas",
        firstName: "Thomas",
        category: "apporteur",
        citySlug: "nantes",
        departmentCode: "44",
        locationLabel: "Nantes",
        afficherVille: true,
        status: "brouillon",
        jobTitle: "",
        bioMd: null,
        categoryAnswers: {
          commun: { presenteeComme: "collaborateur" },
          categorie: { chemin_ia: ORIGINE },
        },
      }),
      findMany: vi.fn().mockResolvedValue([]),
      update: vi.fn().mockResolvedValue({}),
    },
    teamMemberTexte: { create: vi.fn().mockResolvedValue({ id: "t" }) },
    teamMemberEvent: { create: vi.fn().mockResolvedValue({}) },
    $transaction: vi.fn(async (f: (tx: unknown) => unknown) => f(h.db)),
  });
  h.appelerModele
    .mockResolvedValueOnce({
      texte: JSON.stringify({ sections: { chemin_ia: `${ORIGINE.slice(0, -1)}, vraiment.` } }),
      jetonsEntree: 1,
      jetonsSortie: 1,
    })
    .mockResolvedValue({
      texte: JSON.stringify({ sections: { chemin_ia: { fidele: true, constats: [] } } }),
      jetonsEntree: 1,
      jetonsSortie: 1,
    });
});

describe("exemples concrets branchés par défaut (#3682)", () => {
  it("sans deps injectées, la consigne v3 porte les exemples tirés du slug", async () => {
    await executerAmelioration("a1");
    const systeme: string = h.appelerModele.mock.calls[0]![0].systeme;
    expect(systeme).toContain("<exemples>");
    const attendus = tirerExemples("thomas").map((x) => x.libelle);
    expect(attendus.length).toBeGreaterThan(0);
    for (const l of attendus) expect(systeme).toContain(l);
  });

  it("la comparaison de diversité interroge les voisins du département (alerteDiversite active)", async () => {
    await executerAmelioration("a1");
    const t = h.db["teamMember"] as { findMany: ReturnType<typeof vi.fn> };
    expect(t.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ departmentCode: "44" }) }),
    );
  });
});
