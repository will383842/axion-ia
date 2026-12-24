import { beforeEach, describe, expect, it, vi } from "vitest";

const { verifierPlafonds, enregistrerCout, lireTextesEnVigueur } = vi.hoisted(() => ({
  verifierPlafonds: vi.fn(),
  enregistrerCout: vi.fn(),
  lireTextesEnVigueur: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/equipe/textes/plafonds", () => ({ verifierPlafonds, enregistrerCout }));
vi.mock("@/server/equipe/textes/lecture", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/equipe/textes/lecture")>()),
  lireTextesEnVigueur,
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  interrupteurEquipeActif: vi.fn(),
  CLES_EQUIPE: { redactionV3: "equipe.redaction_v3" },
}));

import { executerAmelioration, type DepsAmelioration } from "../ameliorer";

// Réponse dictée, courte, sans ponctuation.
const DICTEE = "je suis ancien chauffeur j aide les artisans de nantes";
const DEVELOPPE =
  "Ancien chauffeur, j'aide les artisans de Nantes à y voir plus clair dans leurs outils du quotidien.";

function fabrique(interrupteurChoix: () => Promise<boolean>) {
  const db = {
    teamPageAmelioration: {
      findUnique: vi.fn().mockResolvedValue({ id: "a1", memberId: "m1", etat: "en_attente" }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      update: vi.fn().mockResolvedValue({}),
    },
    teamMember: {
      findUnique: vi.fn().mockResolvedValue({
        id: "m1",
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
          categorie: {
            chemin_ia: DICTEE,
            qualites: "la patience ; le génie",
            types_entreprises: "artisans",
          },
        },
      }),
      update: vi.fn().mockResolvedValue({}),
    },
    teamMemberTexte: { create: vi.fn().mockResolvedValue({ id: "t" }) },
    teamMemberEvent: { create: vi.fn().mockResolvedValue({}) },
    $transaction: vi.fn(),
  };
  db.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(db));
  const modele = vi
    .fn()
    .mockResolvedValueOnce({
      texte: JSON.stringify({ sections: { chemin_ia: DEVELOPPE } }),
      jetonsEntree: 100,
      jetonsSortie: 50,
    })
    .mockResolvedValueOnce({
      texte: JSON.stringify({ sections: { chemin_ia: { fidele: true, constats: [] } } }),
      jetonsEntree: 100,
      jetonsSortie: 50,
    });
  const deps = {
    db,
    appelerModele: modele,
    interrupteurActif: vi.fn().mockResolvedValue(true),
    interrupteurRedactionChoix: interrupteurChoix,
  } as unknown as DepsAmelioration;
  return { db, modele, deps };
}

beforeEach(() => {
  vi.clearAllMocks();
  verifierPlafonds.mockResolvedValue({ ok: true });
  enregistrerCout.mockResolvedValue(undefined);
  lireTextesEnVigueur.mockResolvedValue({});
});

describe("amélioration : interrupteur equipe.redaction_choix", () => {
  it("éteint : consigne v1, aucun choix envoyé, la réponse dictée n'est pas développée", async () => {
    const { db, modele, deps } = fabrique(async () => false);
    await executerAmelioration("a1", deps);
    const premier = modele.mock.calls[0]![0];
    expect(premier.systeme).not.toContain("dictée à voix haute");
    expect(premier.message).not.toContain("<choix>");
    // Au-delà de 130 % de la réponse courte : refusé par le contrôle déterministe, texte d'origine gardé.
    expect(db.teamMemberTexte.create).not.toHaveBeenCalled();
    expect(db.teamPageAmelioration.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ versionConsigne: "pc-redaction-v1.1" }),
      }),
    );
  });

  it("allumé : consigne v2, choix de la liste seulement, texte développé, version tracée", async () => {
    const { db, modele, deps } = fabrique(async () => true);
    expect(await executerAmelioration("a1", deps)).toBe("terminee");
    const [redaction, controle] = [modele.mock.calls[0]![0], modele.mock.calls[1]![0]];
    expect(redaction.systeme).toContain("dictée à voix haute");
    expect(redaction.message).toContain("la personne met en avant : la patience");
    expect(redaction.message).toContain("la personne accompagne le plus souvent : artisans");
    expect(redaction.message).not.toContain("génie");
    expect(controle.systeme).toContain("PAS un fait ajouté");
    expect(controle.message).toContain("<choix>");
    expect(db.teamMemberTexte.create.mock.calls[0]![0].data.texte).toBe(DEVELOPPE);
    expect(db.teamPageAmelioration.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ versionConsigne: "pc-redaction-v2.1" }),
      }),
    );
  });

  it("lecture de l'interrupteur en échec = éteint (v1)", async () => {
    const { modele, deps } = fabrique(async () => {
      throw new Error("base indisponible");
    });
    await executerAmelioration("a1", deps);
    expect(modele.mock.calls[0]![0].systeme).not.toContain("dictée à voix haute");
  });

  it("aucun prénom ni texte de personne dans les événements ni les erreurs", async () => {
    const { db, deps } = fabrique(async () => true);
    await executerAmelioration("a1", deps);
    const traces = JSON.stringify([
      db.teamMemberEvent.create.mock.calls,
      db.teamPageAmelioration.update.mock.calls.map((c) => [c[0].data.erreur, c[0].data.motif]),
    ]);
    expect(traces).not.toMatch(/Thomas|chauffeur|artisans|patience/);
  });
});
