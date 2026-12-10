import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { executerChef, peutPasserEnValidation, type DepsChef } from "../executer";

const V3 = "team-publication-apporteur-v3";

function monter(
  opts: {
    ligne?: Record<string, unknown> | null;
    fiche?: Record<string, unknown> | null;
    examen?: Record<string, unknown> | null;
    interrupteur?: boolean;
    examenActif?: boolean;
  } = {},
) {
  const ligne =
    opts.ligne === undefined
      ? {
          id: "c1",
          memberId: "m1",
          nature: "chef",
          etat: "en_attente",
          constats: { depuis: "en_apercu" },
        }
      : opts.ligne;
  const fiche =
    opts.fiche === undefined
      ? {
          status: "en_preparation",
          apporteurReseauId: "d1",
          publicationConsentVersion: V3,
          publicationConsentAt: new Date(),
          erasureRequestedAt: null,
        }
      : opts.fiche;
  const examen =
    opts.examen === undefined ? { etat: "termine", verdict: "prete", raisons: [] } : opts.examen;
  let prise = 0;
  const db = {
    teamPageAmelioration: {
      findUnique: vi.fn().mockResolvedValue(ligne),
      updateMany: vi.fn().mockImplementation(async (a: { data: { etat?: string } }) => {
        if (a.data.etat === "en_cours") {
          prise += 1;
          return { count: prise === 1 ? 1 : 0 };
        }
        return { count: 1 };
      }),
      update: vi.fn().mockResolvedValue({}),
      create: vi.fn().mockResolvedValue({ id: "x1" }),
    },
    teamPageExamen: {
      create: vi.fn().mockResolvedValue({ id: "e1" }),
      findUnique: vi.fn().mockResolvedValue(examen),
    },
    teamMember: {
      findUnique: vi.fn().mockResolvedValue(fiche),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    teamMemberEvent: { create: vi.fn().mockResolvedValue({}) },
  };
  const deps = {
    db,
    interrupteurActif: async () => opts.interrupteur ?? true,
    examenActif: async () => opts.examenActif ?? true,
    antiDoublonActif: async () => true,
    ameliorer: vi.fn().mockResolvedValue("terminee"),
    similarite: vi.fn().mockResolvedValue("terminee"),
    examiner: vi.fn().mockResolvedValue("terminee"),
    alerterPrete: vi.fn().mockResolvedValue("envoye"),
    alerterBloquee: vi.fn().mockResolvedValue("envoye"),
  };
  return { db, deps: deps as unknown as DepsChef, d: deps };
}

const statutsEcrits = (db: ReturnType<typeof monter>["db"]) =>
  db.teamMember.updateMany.mock.calls.map(
    (c) => (c[0] as { data: { status: string } }).data.status,
  );

describe("executerChef (lot 5)", () => {
  it("interrupteur éteint : aucun appel au modèle, aucune écriture de page, la fiche retrouve son statut", async () => {
    const { db, deps, d } = monter({ interrupteur: false });
    expect(await executerChef("c1", deps)).toBe("eteinte");
    expect(d.ameliorer).not.toHaveBeenCalled();
    expect(d.examiner).not.toHaveBeenCalled();
    expect(db.teamPageExamen.create).not.toHaveBeenCalled();
    expect(statutsEcrits(db)).toEqual(["en_apercu"]);
  });

  it("page prête : « a_valider » (validation_axion), alerte à Will, JAMAIS « publie »", async () => {
    const { db, deps, d } = monter();
    expect(await executerChef("c1", deps)).toBe("prete");
    expect(statutsEcrits(db)).toEqual(["a_valider"]);
    expect(statutsEcrits(db)).not.toContain("publie");
    expect(d.alerterPrete).toHaveBeenCalledWith("m1");
    expect(d.alerterBloquee).not.toHaveBeenCalled();
    expect(d.ameliorer).toHaveBeenCalledTimes(1);
    expect(d.examiner).toHaveBeenCalledTimes(1);
  });

  it("rejouer la tâche : ni seconde rédaction ni second examen", async () => {
    const { deps, d } = monter();
    expect(await executerChef("c1", deps)).toBe("prete");
    expect(await executerChef("c1", deps)).toBe("ignoree");
    expect(d.ameliorer).toHaveBeenCalledTimes(1);
    expect(d.examiner).toHaveBeenCalledTimes(1);
  });

  it("une ligne déjà prise ou qui n'est pas « chef » est ignorée", async () => {
    for (const ligne of [
      { id: "c1", memberId: "m1", nature: "chef", etat: "en_cours", constats: null },
      { id: "c1", memberId: "m1", nature: "amelioration", etat: "en_attente", constats: null },
      null,
    ]) {
      const { deps, d } = monter({ ligne });
      expect(await executerChef("c1", deps)).toBe("ignoree");
      expect(d.ameliorer).not.toHaveBeenCalled();
    }
  });

  it("consentement v3 obligatoire : sans lui, aucune préparation", async () => {
    const { db, deps, d } = monter({
      fiche: {
        status: "en_preparation",
        apporteurReseauId: "d1",
        publicationConsentVersion: "team-publication-apporteur-v2",
        publicationConsentAt: new Date(),
        erasureRequestedAt: null,
      },
    });
    expect(await executerChef("c1", deps)).toBe("non_rendu");
    expect(d.ameliorer).not.toHaveBeenCalled();
    expect(statutsEcrits(db)).toEqual(["en_apercu"]);
    expect(d.alerterBloquee).toHaveBeenCalledWith("m1", "accord_v3_absent");
  });

  it("contrôle de fidélité (constat majeur) : même « prête », la page n'arrive pas en validation_axion", async () => {
    const { db, deps, d } = monter({
      examen: {
        etat: "termine",
        verdict: "prete",
        raisons: [{ section: "parcours", code: "fait_invente", gravite: "majeur" }],
      },
    });
    expect(await executerChef("c1", deps)).toBe("non_prete");
    expect(statutsEcrits(db)).toEqual(["en_apercu"]);
    expect(d.alerterPrete).not.toHaveBeenCalled();
    expect(d.alerterBloquee).toHaveBeenCalledWith("m1", "constat_majeur");
  });

  it.each(["a_refaire", "bloquee", "non_rendu"])(
    "verdict « %s » : pas de validation_axion",
    async (verdict) => {
      const { db, deps } = monter({ examen: { etat: "termine", verdict, raisons: [] } });
      expect(await executerChef("c1", deps)).toBe("non_prete");
      expect(statutsEcrits(db)).toEqual(["en_apercu"]);
    },
  );

  it("échec d'examen depuis a_valider : la fiche revient en a_valider (garde conditionnelle)", async () => {
    const { db, deps } = monter({
      ligne: {
        id: "c1",
        memberId: "m1",
        nature: "chef",
        etat: "en_attente",
        constats: { depuis: "a_valider" },
      },
      examen: { etat: "termine", verdict: "a_refaire", raisons: [] },
    });
    expect(await executerChef("c1", deps)).toBe("non_prete");
    expect(statutsEcrits(db)).toEqual(["a_valider"]);
    expect(db.teamMember.updateMany).toHaveBeenCalledWith({
      where: { id: "m1", status: "en_preparation" },
      data: { status: "a_valider" },
    });
  });

  it("échec d'examen depuis en_apercu : la fiche revient en en_apercu", async () => {
    const { db, deps } = monter({ examen: { etat: "termine", verdict: "bloquee", raisons: [] } });
    expect(await executerChef("c1", deps)).toBe("non_prete");
    expect(statutsEcrits(db)).toEqual(["en_apercu"]);
  });

  it("examen éteint : aucune page ne peut être déclarée prête", async () => {
    const { db, deps, d } = monter({ examenActif: false });
    expect(await executerChef("c1", deps)).toBe("non_rendu");
    expect(d.examiner).not.toHaveBeenCalled();
    expect(statutsEcrits(db)).toEqual(["en_apercu"]);
  });

  it("une erreur du modèle ne laisse pas la fiche muette : alerte, aucun passage en validation", async () => {
    const { db, deps, d } = monter();
    d.ameliorer.mockRejectedValue(new Error("Prénom Nom a.b@c.fr"));
    expect(await executerChef("c1", deps)).toBe("non_rendu");
    expect(statutsEcrits(db)).toEqual(["en_apercu"]);
    // Le motif est un code : le message d'erreur d'origine (qui pourrait citer un nom) n'est jamais recopié.
    expect(d.alerterBloquee).toHaveBeenCalledWith("m1", "redaction_erreur");
    expect(JSON.stringify(db.teamPageAmelioration.update.mock.calls)).not.toMatch(/Prénom|@/);
  });

  it("peutPasserEnValidation : prête, sans raison majeure, seulement", () => {
    expect(peutPasserEnValidation({ etat: "termine", verdict: "prete", raisons: [] })).toBe(true);
    expect(peutPasserEnValidation({ etat: "termine", verdict: "prete", raisons: null })).toBe(true);
    expect(
      peutPasserEnValidation({
        etat: "termine",
        verdict: "prete",
        raisons: [{ gravite: "mineur" }],
      }),
    ).toBe(true);
    expect(peutPasserEnValidation({ etat: "en_cours", verdict: "prete", raisons: [] })).toBe(false);
  });

  it("le chef ne publie jamais : aucun module du dossier n'importe ni n'appelle publier.ts", () => {
    const dossier = join(__dirname, "..");
    for (const f of readdirSync(dossier).filter((n) => n.endsWith(".ts"))) {
      const src = readFileSync(join(dossier, f), "utf8");
      expect(src, f).not.toMatch(/publierFicheEquipe|equipe\/publier|status: "publie"/);
    }
  });
});
