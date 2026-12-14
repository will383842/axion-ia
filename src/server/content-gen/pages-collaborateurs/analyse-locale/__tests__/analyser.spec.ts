import { beforeEach, describe, expect, it, vi } from "vitest";

const { enregistrerCout, verifierPlafonds } = vi.hoisted(() => ({
  enregistrerCout: vi.fn(),
  verifierPlafonds: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/equipe/textes/plafonds", () => ({ enregistrerCout, verifierPlafonds }));
vi.mock("@/server/equipe/interrupteurs", () => ({ interrupteurEquipeActif: vi.fn() }));

import { CONSIGNE_ANALYSE_V2 } from "../consigne";
import { ErreurModele } from "../../appel-modele";
import {
  executerAnalyseLocale,
  lirePlanLocal,
  requetePropre,
  villesProches,
  type DepsAnalyse,
} from "../analyser";

const PLAN = {
  motsCles: ["journee ia commerces de proximité", "assistant ia pour boutiques"],
  angle: "Une page pour les commerces de proximité du Rhône qui veulent gagner du temps.",
  villes: [] as string[],
};

function maj_constats(f: {
  tx: { teamPageAmelioration: { updateMany: { mock: { calls: unknown[][] } } } };
}) {
  return (f.tx.teamPageAmelioration.updateMany.mock.calls[0]![0] as { data: { constats: object } })
    .data.constats;
}

function fabrique(
  opts: { etat?: string; nature?: string; reponses?: string[]; afficherVille?: boolean } = {},
) {
  const tx = {
    teamPageAmelioration: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    teamMemberEvent: { create: vi.fn().mockResolvedValue({}) },
  };
  const db = {
    teamPageAmelioration: {
      // 1er appel : la ligne telle que lue au départ ; ensuite : « en_cours » (prise faite).
      findUnique: vi
        .fn()
        .mockResolvedValueOnce({
          id: "a1",
          memberId: "m1",
          etat: opts.etat ?? "en_attente",
          nature: opts.nature ?? "analyse_locale",
        })
        .mockResolvedValue({ etat: "en_cours" }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      update: vi.fn().mockResolvedValue({}),
      findMany: vi.fn().mockResolvedValue([
        {
          constats: {
            motsCles: ["intelligence artificielle pour artisans"],
            angle: "Artisans du Rhône.",
            villes: [],
          },
        },
      ]),
    },
    teamMember: {
      findUnique: vi.fn().mockResolvedValue({
        id: "m1",
        citySlug: null,
        departmentCode: "69",
        afficherVille: opts.afficherVille ?? false,
        jobTitle: "Collaborateur",
        bioMd: "Je vous présente mon parcours.",
        categoryAnswers: { categorie: { secteur_1_nom: "Commerce" } },
      }),
      findMany: vi.fn().mockResolvedValue([
        { slug: "marie-x", firstName: "Marie", organizationName: null },
        { slug: "autre-page", firstName: "Camille", organizationName: null },
      ]),
    },
    gscPageRequeteSemaine: {
      groupBy: vi.fn().mockResolvedValue([
        { requeteId: 1, _sum: { impressions: 40 } },
        { requeteId: 2, _sum: { impressions: 30 } },
        { requeteId: 3, _sum: { impressions: 20 } },
        { requeteId: 4, _sum: { impressions: 10 } },
      ]),
    },
    gscRequete: {
      findMany: vi.fn().mockResolvedValue([
        { id: 1, texte: "ia pour commerçants" },
        { id: 2, texte: "marie axion ia lyon" },
        { id: 3, texte: "x consultant ia" },
        { id: 4, texte: "camille conseil ia" },
      ]),
    },
    teamMemberEvent: { create: vi.fn().mockResolvedValue({}) },
    $transaction: vi.fn(async (f: (t: typeof tx) => unknown) => f(tx)),
  };
  const reponses = [...(opts.reponses ?? [JSON.stringify(PLAN)])];
  const appeler = vi.fn(async () => {
    const texte = reponses.shift() ?? "";
    return { texte, jetonsEntree: 100, jetonsSortie: 50 };
  });
  const deps = {
    db,
    appelerModele: appeler,
    interrupteurActif: vi.fn().mockResolvedValue(true),
  } as unknown as DepsAnalyse;
  return { db, tx, appeler, deps };
}

beforeEach(() => {
  enregistrerCout.mockReset();
  verifierPlafonds.mockReset();
  verifierPlafonds.mockResolvedValue({ ok: true });
});

describe("executerAnalyseLocale", () => {
  it("interrupteur éteint : aucun appel au modèle, aucune lecture de fiche", async () => {
    const f = fabrique();
    (f.deps.interrupteurActif as ReturnType<typeof vi.fn>).mockResolvedValue(false);
    expect(await executerAnalyseLocale("a1", f.deps)).toBe("eteinte");
    expect(f.appeler).not.toHaveBeenCalled();
    expect(f.db.teamMember.findUnique).not.toHaveBeenCalled();
  });
  it("ligne inconnue, déjà prise ou d'une autre nature : ignorée", async () => {
    expect(await executerAnalyseLocale("a1", fabrique({ etat: "terminee" }).deps)).toBe("ignoree");
    const autre = fabrique({ nature: "amelioration" });
    expect(await executerAnalyseLocale("a1", autre.deps)).toBe("ignoree");
    expect(autre.appeler).not.toHaveBeenCalled();
  });
  it("écrit le plan sans nom, avec la mémoire du département dans la consigne", async () => {
    const f = fabrique();
    expect(await executerAnalyseLocale("a1", f.deps)).toBe("terminee");
    const msg = (f.appeler.mock.calls[0] as unknown as [{ message: string }])[0].message;
    expect(msg).toContain("intelligence artificielle pour artisans");
    expect(msg).toContain("ia pour commerçants (40)");
    // Données personnelles : requête avec le prénom d'une fiche absente du message et de constats.
    expect(msg).not.toMatch(/marie|camille/i);
    expect(JSON.stringify(maj_constats(f))).not.toMatch(/marie/i);
    expect(msg).not.toContain("Collaborateur");
    expect(msg).not.toContain("Je vous présente");
    const maj = f.tx.teamPageAmelioration.updateMany.mock.calls[0]![0] as {
      data: { etat: string; constats: object };
    };
    expect(maj.data.etat).toBe("terminee");
    expect(maj.data.constats).toMatchObject({
      motsCles: PLAN.motsCles,
      departement: "69",
      essais: 1,
    });
    expect(enregistrerCout).toHaveBeenCalledTimes(1);
    // v2 : consigne envoyée en `systeme`, version enregistrée
    expect((f.appeler.mock.calls[0] as unknown as [{ systeme: string }])[0].systeme).toBe(
      CONSIGNE_ANALYSE_V2,
    );
    expect(
      (
        f.tx.teamPageAmelioration.updateMany.mock.calls[0]![0] as {
          data: { versionConsigne: string };
        }
      ).data.versionConsigne,
    ).toBe("pc-analyse-locale-v2");
    expect(JSON.stringify(f.tx.teamMemberEvent.create.mock.calls)).not.toMatch(
      /commerces|artisans/,
    );
  });
  it("un plan qui contient un prénom de fiche est refusé (code nom), repli après deux essais", async () => {
    const avecNom = JSON.stringify({
      ...PLAN,
      motsCles: ["marie ia commerces", "assistant ia pour boutiques"],
    });
    const f = fabrique({ reponses: [avecNom, avecNom] });
    expect(await executerAnalyseLocale("a1", f.deps)).toBe("repli");
    expect(f.tx.teamPageAmelioration.updateMany).not.toHaveBeenCalled();
  });
  it("un mot-clé déjà pris : un second essai avec le code seul, puis repli si encore refusé", async () => {
    const pris = JSON.stringify({
      ...PLAN,
      motsCles: ["intelligence artificielle pour artisans", "ia pme"],
    });
    const f = fabrique({ reponses: [pris, pris] });
    expect(await executerAnalyseLocale("a1", f.deps)).toBe("repli");
    expect(f.appeler).toHaveBeenCalledTimes(2);
    expect(enregistrerCout).toHaveBeenCalledTimes(2);
    expect((f.appeler.mock.calls[1] as unknown as [{ message: string }])[0].message).toContain(
      "plan_mot_pris".replace("plan_", ""),
    );
    const maj = f.db.teamPageAmelioration.updateMany.mock.calls.at(-1)![0] as {
      data: { etat: string; motif: string };
    };
    expect(maj.data).toMatchObject({ etat: "repli", motif: "plan_mot_pris" });
  });
  it("réussit au second essai", async () => {
    const f = fabrique({ reponses: ["pas du json", JSON.stringify(PLAN)] });
    expect(await executerAnalyseLocale("a1", f.deps)).toBe("terminee");
    expect(f.appeler).toHaveBeenCalledTimes(2);
  });
  it("une erreur du modèle laisse un code court et relance l'erreur", async () => {
    const f = fabrique();
    f.appeler.mockRejectedValue(new ErreurModele("delai"));
    await expect(executerAnalyseLocale("a1", f.deps)).rejects.toThrow(
      "equipe-textes : échec delai",
    );
    const maj = f.db.teamPageAmelioration.updateMany.mock.calls.at(-1)![0] as {
      data: { etat: string; erreur: string };
    };
    expect(maj.data).toMatchObject({ etat: "repli", erreur: "delai" });
  });
  it("plafond page/mois : vérifié AVANT chaque appel ; dépassé ⇒ aucun appel, repli « plafond_page »", async () => {
    verifierPlafonds.mockResolvedValue({ ok: false, motif: "plafond_page" });
    const f = fabrique();
    expect(await executerAnalyseLocale("a1", f.deps)).toBe("repli");
    expect(f.appeler).not.toHaveBeenCalled();
    expect(enregistrerCout).not.toHaveBeenCalled();
    const maj = f.db.teamPageAmelioration.updateMany.mock.calls.at(-1)![0] as {
      data: { etat: string; motif: string };
    };
    expect(maj.data).toMatchObject({ etat: "repli", motif: "plafond_page" });
  });
  it("plafond du mois atteint au second essai : un seul appel, repli « plafond_mois »", async () => {
    verifierPlafonds
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValue({ ok: false, motif: "plafond_mois" });
    const f = fabrique({ reponses: ["pas du json", JSON.stringify(PLAN)] });
    expect(await executerAnalyseLocale("a1", f.deps)).toBe("repli");
    expect(verifierPlafonds).toHaveBeenCalledTimes(2);
    expect(f.appeler).toHaveBeenCalledTimes(1);
    expect(f.tx.teamPageAmelioration.updateMany).not.toHaveBeenCalled();
  });
  it("ligne reprise par le chef (expirée) : plus aucun appel payant", async () => {
    const f = fabrique();
    f.db.teamPageAmelioration.findUnique
      .mockReset()
      .mockResolvedValueOnce({
        id: "a1",
        memberId: "m1",
        etat: "en_attente",
        nature: "analyse_locale",
      })
      .mockResolvedValue({ etat: "repli" });
    expect(await executerAnalyseLocale("a1", f.deps)).toBe("ignoree");
    expect(f.appeler).not.toHaveBeenCalled();
  });
  it("plan non écrit si la ligne n'est plus « en_cours » à l'écriture", async () => {
    const f = fabrique();
    f.tx.teamPageAmelioration.updateMany.mockResolvedValue({ count: 0 });
    expect(await executerAnalyseLocale("a1", f.deps)).toBe("ignoree");
    expect(f.tx.teamMemberEvent.create).not.toHaveBeenCalled();
  });
  it("rejouer la tâche sur une ligne déjà prise ne rappelle pas le modèle", async () => {
    const f = fabrique();
    f.db.teamPageAmelioration.updateMany.mockResolvedValue({ count: 0 });
    expect(await executerAnalyseLocale("a1", f.deps)).toBe("ignoree");
    expect(f.appeler).not.toHaveBeenCalled();
  });
});

describe("textesPersonne (intitulé et présentation)", () => {
  it("un intitulé « Formatrice IA » autorise « formation » en premier mot-clé ; sans lui, refus", async () => {
    const plan = JSON.stringify({
      ...PLAN,
      motsCles: ["formation ia commerces", PLAN.motsCles[1]],
    });
    const sans = fabrique({ reponses: [plan, plan] });
    expect(await executerAnalyseLocale("a1", sans.deps)).toBe("repli");
    const avec = fabrique({ reponses: [plan] });
    (avec.db.teamMember.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "m1",
      citySlug: null,
      departmentCode: "69",
      afficherVille: false,
      jobTitle: "Formatrice IA",
      bioMd: "",
      categoryAnswers: { categorie: { secteur_1_nom: "Commerce" } },
    });
    expect(await executerAnalyseLocale("a1", avec.deps)).toBe("terminee");
  });
});

describe("outils purs", () => {
  it("villes proches : aucune quand la ville n'est pas affichée", () => {
    expect(villesProches("69", null, false)).toEqual([]);
  });
  it("une requête qui ressemble à une donnée personnelle n'est pas envoyée", () => {
    expect(requetePropre("ia pour commerçants")).toBe(true);
    expect(requetePropre("jean@exemple.fr")).toBe(false);
    expect(requetePropre("0612345678 jean")).toBe(false);
    expect(requetePropre("ia pme 2026")).toBe(true);
    expect(requetePropre("ab")).toBe(false);
  });
  it("lirePlanLocal borné à une analyse : filtre sur son identifiant", async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    expect(
      await lirePlanLocal("m1", { teamPageAmelioration: { findFirst } } as never, "an9"),
    ).toBeNull();
    expect((findFirst.mock.calls[0]![0] as { where: object }).where).toMatchObject({
      memberId: "m1",
      id: "an9",
      etat: "terminee",
    });
    await lirePlanLocal("m1", { teamPageAmelioration: { findFirst } } as never);
    expect((findFirst.mock.calls[1]![0] as { where: object }).where).not.toHaveProperty("id");
  });
  it("lirePlanLocal rend le plan sans autre champ", async () => {
    const db = {
      teamPageAmelioration: {
        findFirst: vi
          .fn()
          .mockResolvedValue({ constats: { ...PLAN, departement: "69", essais: 1 } }),
      },
    };
    expect(await lirePlanLocal("m1", db as never)).toEqual(PLAN);
    expect(
      await lirePlanLocal("m1", {
        teamPageAmelioration: { findFirst: vi.fn().mockResolvedValue(null) },
      } as never),
    ).toBeNull();
  });
});
