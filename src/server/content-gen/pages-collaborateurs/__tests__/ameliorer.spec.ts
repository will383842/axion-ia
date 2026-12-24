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

import { ErreurModele } from "../appel-modele";
import { executerAmelioration, type DepsAmelioration } from "../ameliorer";

const ORIGINE_CHEMIN =
  "En 2024, un transporteur que je connais m'a montré comment il préparait ses tournées avec un assistant. Le gain de temps m'a frappé.";
const ORIGINE_ZONE = "Nantes, Saint-Nazaire et le vignoble nantais pour les entreprises du coin";
const AMELIORE_CHEMIN =
  "En 2024, un transporteur de ma connaissance m'a montré comment il préparait ses tournées avec un assistant. Le gain de temps m'a frappé.";
const AMELIORE_ZONE =
  "Nantes, Saint-Nazaire et le vignoble nantais, pour toutes les entreprises du coin";

function fabrique(sur: { status?: string; etat?: string; reponses?: Record<string, string> } = {}) {
  const ligne = { id: "a1", memberId: "m1", etat: sur.etat ?? "en_attente" };
  const db = {
    teamPageAmelioration: {
      findUnique: vi.fn().mockResolvedValue(ligne),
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
        status: sur.status ?? "brouillon",
        jobTitle: "",
        bioMd: null,
        categoryAnswers: {
          commun: { presenteeComme: "collaborateur" },
          categorie: sur.reponses ?? { chemin_ia: ORIGINE_CHEMIN, zone: ORIGINE_ZONE },
        },
      }),
      update: vi.fn().mockResolvedValue({}),
    },
    teamMemberTexte: { create: vi.fn().mockResolvedValue({ id: "t" }) },
    teamMemberEvent: { create: vi.fn().mockResolvedValue({}) },
    $transaction: vi.fn(),
  };
  db.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(db));
  const modele = vi.fn();
  const deps = {
    db,
    appelerModele: modele,
    interrupteurActif: vi.fn().mockResolvedValue(true),
  } as unknown as DepsAmelioration;
  return { db, modele, deps };
}

const reponse = (obj: unknown) => ({
  texte: JSON.stringify(obj),
  jetonsEntree: 500,
  jetonsSortie: 200,
});
const heureux = (m: ReturnType<typeof vi.fn>, chemin = AMELIORE_CHEMIN, zone = AMELIORE_ZONE) =>
  m.mockResolvedValueOnce(reponse({ sections: { chemin_ia: chemin, zone } })).mockResolvedValueOnce(
    reponse({
      sections: { chemin_ia: { fidele: true, constats: [] }, zone: { fidele: true, constats: [] } },
    }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  verifierPlafonds.mockResolvedValue({ ok: true });
  enregistrerCout.mockResolvedValue(undefined);
  lireTextesEnVigueur.mockResolvedValue({});
});

const textesEcrits = (db: ReturnType<typeof fabrique>["db"]) =>
  db.teamMemberTexte.create.mock.calls.map((c) => c[0].data);

describe("executerAmelioration", () => {
  it("(1) interrupteur éteint : aucun appel, etat eteinte", async () => {
    const { db, modele, deps } = fabrique();
    (deps.interrupteurActif as ReturnType<typeof vi.fn>).mockResolvedValue(false);
    expect(await executerAmelioration("a1", deps)).toBe("ignoree");
    expect(modele).not.toHaveBeenCalled();
    expect(db.teamPageAmelioration.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ etat: "eteinte" }) }),
    );
  });

  it("(2) chemin heureux : lignes amelioree en_vigueur, coût écrit deux fois", async () => {
    const { db, modele, deps } = fabrique();
    heureux(modele);
    expect(await executerAmelioration("a1", deps)).toBe("terminee");
    const lignes = textesEcrits(db);
    expect(lignes).toHaveLength(2);
    expect(lignes.every((l) => l.version === "amelioree" && l.statut === "en_vigueur")).toBe(true);
    expect(enregistrerCout).toHaveBeenCalledTimes(2);
    expect(verifierPlafonds).toHaveBeenCalledTimes(2);
    expect(db.teamMemberEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "texte_ameliore" }),
    });
    const maj = db.teamPageAmelioration.update.mock.calls.at(-1)![0].data;
    expect(maj).toMatchObject({ etat: "terminee", versionConsigne: "pc-redaction-v1.1" });
  });

  it("(3) fiche publiée : lignes proposition", async () => {
    const { db, modele, deps } = fabrique({ status: "publie" });
    heureux(modele);
    await executerAmelioration("a1", deps);
    expect(textesEcrits(db).every((l) => l.statut === "proposition")).toBe(true);
  });

  it("(4) une section qui ajoute « 15 ans » reste d'origine : terminee_partielle", async () => {
    const { db, modele, deps } = fabrique();
    modele
      .mockResolvedValueOnce(
        reponse({
          sections: {
            chemin_ia: AMELIORE_CHEMIN + " J'ai 15 ans d'expérience.",
            zone: AMELIORE_ZONE,
          },
        }),
      )
      .mockResolvedValueOnce(reponse({ sections: { zone: { fidele: true, constats: [] } } }));
    expect(await executerAmelioration("a1", deps)).toBe("terminee_partielle");
    expect(textesEcrits(db).map((l) => l.section)).toEqual(["zone"]);
    const maj = db.teamPageAmelioration.update.mock.calls.at(-1)![0].data;
    expect(maj.constats.chemin_ia).toContain("chiffre_nouveau");
  });

  it("(5) contrôle fidele:false sur une section : origine", async () => {
    const { db, modele, deps } = fabrique();
    modele
      .mockResolvedValueOnce(
        reponse({ sections: { chemin_ia: AMELIORE_CHEMIN, zone: AMELIORE_ZONE } }),
      )
      .mockResolvedValueOnce(
        reponse({
          sections: {
            chemin_ia: { fidele: false, constats: ["faits_ajoutes"] },
            zone: { fidele: true, constats: [] },
          },
        }),
      );
    expect(await executerAmelioration("a1", deps)).toBe("terminee_partielle");
    expect(textesEcrits(db).map((l) => l.section)).toEqual(["zone"]);
  });

  it("(6) contrôle illisible : repli, rien d'écrit", async () => {
    const { db, modele, deps } = fabrique();
    modele
      .mockResolvedValueOnce(
        reponse({ sections: { chemin_ia: AMELIORE_CHEMIN, zone: AMELIORE_ZONE } }),
      )
      .mockResolvedValueOnce({ texte: "pas du json", jetonsEntree: 1, jetonsSortie: 1 });
    expect(await executerAmelioration("a1", deps)).toBe("repli");
    expect(db.teamMemberTexte.create).not.toHaveBeenCalled();
    expect(db.teamPageAmelioration.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ etat: "repli", motif: "controle_illisible" }),
      }),
    );
  });

  it("(7) 500 du modèle : repli, erreur http_500, origine intacte, erreur relancée", async () => {
    const { db, modele, deps } = fabrique();
    modele.mockRejectedValue(new ErreurModele("http_500"));
    await expect(executerAmelioration("a1", deps)).rejects.toThrow(
      "equipe-textes : échec http_500",
    );
    expect(db.teamMemberTexte.create).not.toHaveBeenCalled();
    expect(db.teamPageAmelioration.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ etat: "repli", erreur: "http_500" }),
      }),
    );
  });

  it("(8) plafond de page atteint : aucun appel, repli plafond_page", async () => {
    const { db, modele, deps } = fabrique();
    verifierPlafonds.mockResolvedValue({ ok: false, motif: "plafond_page" });
    expect(await executerAmelioration("a1", deps)).toBe("repli");
    expect(modele).not.toHaveBeenCalled();
    expect(db.teamPageAmelioration.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ motif: "plafond_page" }) }),
    );
  });

  it("(8b) plafond atteint avant le contrôle : un seul appel au modèle, repli plafond_mois", async () => {
    const { db, modele, deps } = fabrique();
    heureux(modele);
    verifierPlafonds
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: false, motif: "plafond_mois" });
    expect(await executerAmelioration("a1", deps)).toBe("repli");
    expect(modele).toHaveBeenCalledTimes(1);
    expect(db.teamPageAmelioration.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ motif: "plafond_mois" }) }),
    );
  });

  it("(9) deuxième exécution du même id : ignoree", async () => {
    const { modele, deps, db } = fabrique({ etat: "terminee" });
    expect(await executerAmelioration("a1", deps)).toBe("ignoree");
    expect(modele).not.toHaveBeenCalled();
    db.teamPageAmelioration.findUnique.mockResolvedValue(null);
    expect(await executerAmelioration("a1", deps)).toBe("ignoree");
  });

  it("prise perdue (autre exécution) : ignoree", async () => {
    const { modele, deps, db } = fabrique();
    db.teamPageAmelioration.updateMany.mockResolvedValue({ count: 0 });
    expect(await executerAmelioration("a1", deps)).toBe("ignoree");
    expect(modele).not.toHaveBeenCalled();
  });

  it("(10) table absente : ignoree sans exception", async () => {
    const { deps, db } = fabrique();
    db.teamPageAmelioration.findUnique.mockRejectedValue(
      Object.assign(new Error("x"), { code: "P2021" }),
    );
    expect(await executerAmelioration("a1", deps)).toBe("ignoree");
  });

  it("(11) le message envoyé ne contient ni e-mail ni téléphone glissés dans une réponse", async () => {
    const { modele, deps } = fabrique({
      reponses: {
        chemin_ia: ORIGINE_CHEMIN + " Écrivez-moi à secret.perso@exemple.fr ou au 06 12 34 56 78.",
        zone: ORIGINE_ZONE,
      },
    });
    heureux(modele);
    await executerAmelioration("a1", deps);
    const message = modele.mock.calls[0]![0].message as string;
    expect(message).not.toContain("secret.perso@exemple.fr");
    expect(message).not.toContain("06 12 34 56 78");
  });

  it("aucun texte : repli aucun_texte, sans appel", async () => {
    const { modele, deps, db } = fabrique({ reponses: {} });
    expect(await executerAmelioration("a1", deps)).toBe("repli");
    expect(modele).not.toHaveBeenCalled();
    expect(db.teamPageAmelioration.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ motif: "aucun_texte" }) }),
    );
  });

  it("une section dont le texte en vigueur est de Will n'est pas envoyée au modèle", async () => {
    const { modele, deps } = fabrique();
    lireTextesEnVigueur.mockResolvedValue({
      zone: {
        texte: "Texte de Will sur la zone",
        version: "will",
        changeLeFond: false,
        creeLe: new Date(),
      },
    });
    modele
      .mockResolvedValueOnce(reponse({ sections: { chemin_ia: AMELIORE_CHEMIN } }))
      .mockResolvedValueOnce(reponse({ sections: { chemin_ia: { fidele: true, constats: [] } } }));
    await executerAmelioration("a1", deps);
    const message = modele.mock.calls[0]![0].message as string;
    expect(message).not.toContain("Texte de Will");
    expect(message).not.toContain('id="zone"');
  });

  it("(DUP-1a) interrupteur anti-doublon allumé : similarité écrite sur la même ligne", async () => {
    const { db, modele, deps } = fabrique();
    heureux(modele);
    const calcul = vi.fn().mockResolvedValue({ max: 0.42, voisinId: "m9" });
    Object.assign(deps, {
      interrupteurAntiDoublon: vi.fn().mockResolvedValue(true),
      calculerSimilarite: calcul,
    });
    expect(await executerAmelioration("a1", deps)).toBe("terminee");
    expect(calcul).toHaveBeenCalledWith("m1");
    expect(db.teamPageAmelioration.update).toHaveBeenLastCalledWith({
      where: { id: "a1" },
      data: { similariteMax: 0.42, similariteVoisinId: "m9" },
    });
  });

  it("(DUP-1a) interrupteur anti-doublon éteint : aucun calcul", async () => {
    const { modele, deps } = fabrique();
    heureux(modele);
    const calcul = vi.fn();
    Object.assign(deps, {
      interrupteurAntiDoublon: vi.fn().mockResolvedValue(false),
      calculerSimilarite: calcul,
    });
    await executerAmelioration("a1", deps);
    expect(calcul).not.toHaveBeenCalled();
  });

  it("(DUP-1a) un calcul en échec ne change pas l'issue", async () => {
    const { modele, deps } = fabrique();
    heureux(modele);
    Object.assign(deps, {
      interrupteurAntiDoublon: vi.fn().mockResolvedValue(true),
      calculerSimilarite: vi.fn().mockRejectedValue(new Error("boom")),
    });
    expect(await executerAmelioration("a1", deps)).toBe("terminee");
  });
});
