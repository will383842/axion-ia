import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { CYCLES_CHEF_MAX } from "@/server/equipe/examen/bornes";

import { executerChef, garderCoutReel, peutPasserEnValidation, type DepsChef } from "../executer";

const V3 = "team-publication-apporteur-v3";

function monter(
  opts: {
    ligne?: Record<string, unknown> | null;
    fiche?: Record<string, unknown> | null;
    examen?: Record<string, unknown> | null;
    /** Examens rendus l'un après l'autre (le dernier se répète). */
    examens?: Array<Record<string, unknown> | null>;
    interrupteur?: boolean;
    examenActif?: boolean;
    autresActives?: number;
    /** La ligne a été close par la reprise après la prise : battement et clôture ne trouvent plus rien. */
    ligneClose?: boolean;
    /** Lot P0-1 : interrupteur `equipe.analyse_locale` (absent = éteint). */
    analyse?: boolean;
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
        if (opts.ligneClose && prise > 0) return { count: 0 };
        return { count: 1 };
      }),
      update: vi.fn().mockResolvedValue({}),
      count: vi.fn().mockResolvedValue(opts.autresActives ?? 0),
      create: vi.fn().mockResolvedValue({ id: "x1" }),
    },
    teamPageExamen: {
      create: vi.fn().mockResolvedValue({ id: "e1" }),
      findUnique: vi.fn().mockImplementation(async () => {
        if (!opts.examens) return examen;
        const suivant = opts.examens.length > 1 ? opts.examens.shift()! : opts.examens[0]!;
        return suivant;
      }),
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
    analyseActive: async () => opts.analyse ?? false,
    demanderAnalyse: vi.fn().mockResolvedValue("an1"),
    analyser: vi.fn().mockResolvedValue("terminee"),
    alerterPrete: vi.fn().mockResolvedValue("envoye"),
    alerterBloquee: vi.fn().mockResolvedValue("envoye"),
    garderCout: vi.fn().mockResolvedValue(null),
    refaire: vi.fn().mockResolvedValue({ retenues: 1, plafond: null }),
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

  it("sans consentement v3 : la préparation n'est plus refusée pour ce motif", async () => {
    const { deps, d } = monter({
      fiche: {
        status: "en_preparation",
        apporteurReseauId: "d1",
        publicationConsentVersion: "team-publication-apporteur-v2",
        publicationConsentAt: new Date(),
        erasureRequestedAt: null,
      },
    });
    await executerChef("c1", deps);
    expect(d.alerterBloquee).not.toHaveBeenCalledWith("m1", "accord_v3_absent");
    expect(d.ameliorer).toHaveBeenCalled();
  });

  it("contrôle de fidélité (constat majeur) : même « prête », la page n'arrive pas en validation_axion", async () => {
    const { db, deps, d } = monter({
      examen: {
        etat: "termine",
        verdict: "prete",
        raisons: [{ section: "parcours", code: "fait_invente", gravite: "majeur" }],
      },
    });
    // Lot 6 : un constat majeur ouvre des cycles de reprise ; au bout du plafond, la page est bloquée et Will alerté.
    expect(await executerChef("c1", deps)).toBe("non_prete");
    expect(statutsEcrits(db)).toEqual(["a_valider"]);
    expect(d.alerterPrete).not.toHaveBeenCalled();
    expect(d.refaire).toHaveBeenCalledTimes(CYCLES_CHEF_MAX);
    expect(d.alerterBloquee).toHaveBeenCalledWith("m1", "bloquee_cycles");
  });

  it.each(["a_refaire", "bloquee", "non_rendu"])(
    "verdict « %s » : jamais « prête » ; la fiche rejoint la console (a_valider), jamais « publie »",
    async (verdict) => {
      const { db, deps } = monter({ examen: { etat: "termine", verdict, raisons: [] } });
      expect(await executerChef("c1", deps)).toBe("non_prete");
      expect(statutsEcrits(db)).toEqual(["a_valider"]);
    },
  );

  it("aperçu non vu · examen éteint : aucune page ne peut être déclarée prête", async () => {
    const { db, deps, d } = monter({ examenActif: false });
    expect(await executerChef("c1", deps)).toBe("non_rendu");
    expect(d.examiner).not.toHaveBeenCalled();
    expect(statutsEcrits(db)).toEqual(["en_apercu"]);
    expect(d.alerterBloquee).toHaveBeenCalledWith("m1", "examen_eteint");
  });

  it("parti d'un brouillon · examen éteint : aucune page ne peut être déclarée prête", async () => {
    const { db, deps, d } = monter({
      ligne: {
        id: "c1",
        memberId: "m1",
        nature: "chef",
        etat: "en_attente",
        constats: { depuis: "brouillon" },
      },
      examenActif: false,
    });
    expect(await executerChef("c1", deps)).toBe("non_rendu");
    expect(d.examiner).not.toHaveBeenCalled();
    expect(statutsEcrits(db)).toEqual(["a_valider"]);
    expect(d.alerterBloquee).toHaveBeenCalledWith("m1", "examen_eteint");
  });

  it("une erreur du modèle ne laisse pas la fiche muette : alerte, aucun passage en validation", async () => {
    const { db, deps, d } = monter();
    d.ameliorer.mockRejectedValue(new Error("Prénom Nom a.b@c.fr"));
    expect(await executerChef("c1", deps)).toBe("non_rendu");
    // La fiche n'est pas laissée muette : elle rejoint la console.
    expect(statutsEcrits(db)).toEqual(["a_valider"]);
    // Le motif est un code : le message d'erreur d'origine (qui pourrait citer un nom) n'est jamais recopié.
    expect(d.alerterBloquee).toHaveBeenCalledWith("m1", "redaction_erreur");
    expect(JSON.stringify(db.teamPageAmelioration.updateMany.mock.calls)).not.toMatch(/Prénom|@/);
  });

  it("tâche lente : battement de cœur avant chaque étape (commenceLe rafraîchi)", async () => {
    const { db, deps } = monter();
    await executerChef("c1", deps);
    const battements = db.teamPageAmelioration.updateMany.mock.calls.filter(
      (c) => (c[0] as { data: Record<string, unknown> }).data.commenceLe !== undefined,
    );
    // prise + un battement avant la rédaction + un avant l'examen
    expect(battements.length).toBeGreaterThanOrEqual(3);
  });

  it("ligne close par la reprise en cours de route : la tâche s'arrête, ne réécrit rien, n'alerte pas", async () => {
    const { db, deps, d } = monter({ ligneClose: true });
    expect(await executerChef("c1", deps)).toBe("ignoree");
    expect(d.ameliorer).not.toHaveBeenCalled();
    expect(d.examiner).not.toHaveBeenCalled();
    expect(d.alerterBloquee).not.toHaveBeenCalled();
    expect(statutsEcrits(db)).toEqual([]);
  });

  it("une autre tâche chef active sur la même fiche : celle-ci s'efface sans rien faire", async () => {
    const { db, deps, d } = monter({ autresActives: 1 });
    expect(await executerChef("c1", deps)).toBe("ignoree");
    expect(d.ameliorer).not.toHaveBeenCalled();
    expect(d.examiner).not.toHaveBeenCalled();
    expect(statutsEcrits(db)).toEqual([]);
    expect(db.teamPageAmelioration.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ motif: "deja_en_cours" }) }),
    );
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

  describe("lot 6 : refaire, plafonds, alerte", () => {
    const refaire = { etat: "termine", verdict: "a_refaire", cause: "texte", raisons: [] };
    const prete = { etat: "termine", verdict: "prete", raisons: [] };

    it("« a_refaire » relance un cycle, puis une page prête passe en validation", async () => {
      const { db, deps, d } = monter({ examens: [refaire, prete] });
      expect(await executerChef("c1", deps)).toBe("prete");
      expect(d.refaire).toHaveBeenCalledTimes(1);
      expect(d.examiner).toHaveBeenCalledTimes(2);
      expect(statutsEcrits(db)).toEqual(["a_valider"]);
      expect(d.alerterBloquee).not.toHaveBeenCalled();
    });

    it("« a_refaire » deux fois puis prête : deux cycles, pas d'alerte", async () => {
      const { deps, d } = monter({ examens: [refaire, refaire, prete] });
      expect(await executerChef("c1", deps)).toBe("prete");
      expect(d.refaire).toHaveBeenCalledTimes(2);
      expect(d.alerterBloquee).not.toHaveBeenCalled();
    });

    it("« a_refaire » encore après le plafond : pas de troisième cycle, alerte", async () => {
      const { db, deps, d } = monter({ examens: [refaire] });
      expect(await executerChef("c1", deps)).toBe("non_prete");
      expect(d.refaire).toHaveBeenCalledTimes(CYCLES_CHEF_MAX);
      expect(d.examiner).toHaveBeenCalledTimes(CYCLES_CHEF_MAX + 1);
      expect(d.alerterBloquee).toHaveBeenCalledWith("m1", "bloquee_cycles");
      expect(statutsEcrits(db)).toEqual(["a_valider"]);
    });

    it.each(["personne", "photo", "gabarit"])(
      "« bloquee » (%s) : aucun nouveau cycle, alerte",
      async (cause) => {
        const { deps, d } = monter({
          examen: { etat: "termine", verdict: "bloquee", cause, raisons: [] },
        });
        expect(await executerChef("c1", deps)).toBe("non_prete");
        expect(d.refaire).not.toHaveBeenCalled();
        expect(d.examiner).toHaveBeenCalledTimes(1);
        expect(d.alerterBloquee).toHaveBeenCalledWith("m1", `bloquee_${cause}`);
      },
    );

    it("« non_rendu » : un nouvel examen (sans reprise) jusqu'au plafond, puis alerte", async () => {
      const { deps, d } = monter({
        examen: { etat: "termine", verdict: "non_rendu", raisons: [] },
      });
      expect(await executerChef("c1", deps)).toBe("non_prete");
      expect(d.refaire).not.toHaveBeenCalled();
      expect(d.examiner).toHaveBeenCalledTimes(CYCLES_CHEF_MAX + 1);
      expect(d.alerterBloquee).toHaveBeenCalledWith("m1", "bloquee_examen");
    });

    it("le coût est vérifié AVANT chaque appel ; au plafond, plus aucun appel et alerte", async () => {
      const { deps, d } = monter({ examens: [refaire] });
      d.garderCout
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null)
        .mockResolvedValue("cout");
      expect(await executerChef("c1", deps)).toBe("non_prete");
      // rédaction (1), examen (2), puis la reprise est refusée (3) : le modèle n'est plus appelé.
      expect(d.garderCout).toHaveBeenCalledTimes(3);
      expect(d.ameliorer).toHaveBeenCalledTimes(1);
      expect(d.examiner).toHaveBeenCalledTimes(1);
      expect(d.refaire).not.toHaveBeenCalled();
      expect(d.alerterBloquee).toHaveBeenCalledWith("m1", "bloquee_cout");
    });

    it("coût déjà au plafond dès le départ : ni rédaction ni examen", async () => {
      const { deps, d } = monter();
      d.garderCout.mockResolvedValue("cout");
      expect(await executerChef("c1", deps)).toBe("non_prete");
      expect(d.ameliorer).not.toHaveBeenCalled();
      expect(d.examiner).not.toHaveBeenCalled();
    });

    it("une reprise qui touche le plafond de coût s'arrête et alerte", async () => {
      const { deps, d } = monter({ examens: [refaire] });
      d.refaire.mockResolvedValue({ retenues: 0, plafond: "plafond_page" });
      expect(await executerChef("c1", deps)).toBe("non_prete");
      expect(d.alerterBloquee).toHaveBeenCalledWith("m1", "bloquee_cout");
    });

    it("rejouer la tâche ne double pas les cycles", async () => {
      const { deps, d } = monter({ examens: [refaire, prete] });
      expect(await executerChef("c1", deps)).toBe("prete");
      expect(await executerChef("c1", deps)).toBe("ignoree");
      expect(d.refaire).toHaveBeenCalledTimes(1);
      expect(d.examiner).toHaveBeenCalledTimes(2);
    });

    it("une tâche reprise repart des cycles et du coût déjà consommés, sans réécrire la page", async () => {
      const { deps, d } = monter({
        ligne: {
          id: "c1",
          memberId: "m1",
          nature: "chef",
          etat: "en_attente",
          constats: { depuis: "en_apercu", cyclesDejaFaits: 1, coutDejaUsd: 0.4, repris: true },
        },
        examens: [refaire],
      });
      expect(await executerChef("c1", deps)).toBe("non_prete");
      expect(d.ameliorer).not.toHaveBeenCalled();
      expect(d.refaire).toHaveBeenCalledTimes(CYCLES_CHEF_MAX - 1);
      expect(d.garderCout).toHaveBeenCalledWith(expect.objectContaining({ dejaUsd: 0.4 }));
    });

    it("traces : « chef_cycle » en codes seulement, aucun nom, e-mail ni texte", async () => {
      const { db, deps } = monter({ examens: [refaire, prete] });
      await executerChef("c1", deps);
      const evenements = db.teamMemberEvent.create.mock.calls.map(
        (c) => (c[0] as { data: { action: string; details: unknown } }).data,
      );
      const cycles = evenements.filter((e) => e.action === "chef_cycle");
      expect(cycles).toHaveLength(2);
      expect(JSON.stringify(cycles)).toMatch(/"verdict":"a_refaire"/);
      expect(JSON.stringify(evenements)).not.toMatch(/@|Prénom|Nom\b/);
    });
  });
});

describe("lot P0-1 : analyse locale (étape 4 bis)", () => {
  it("allumée : demandée puis exécutée AVANT la rédaction, une seule fois", async () => {
    const { deps, d } = monter({ analyse: true });
    const ordre: string[] = [];
    d.demanderAnalyse.mockImplementation(async () => {
      ordre.push("demande");
      return "an1";
    });
    d.analyser.mockImplementation(async () => ordre.push("analyse"));
    d.ameliorer.mockImplementation(async () => ordre.push("redaction"));
    expect(await executerChef("c1", deps)).toBe("prete");
    expect(ordre).toEqual(["demande", "analyse", "redaction"]);
    expect(d.demanderAnalyse).toHaveBeenCalledWith("m1");
    expect(d.analyser).toHaveBeenCalledWith("an1");
  });

  it("éteinte : aucune ligne d'analyse, aucun appel, la page se prépare", async () => {
    const { deps, d } = monter({ analyse: false });
    expect(await executerChef("c1", deps)).toBe("prete");
    expect(d.demanderAnalyse).not.toHaveBeenCalled();
    expect(d.analyser).not.toHaveBeenCalled();
  });

  it("panne de l'analyste : on continue SANS plan, constat non bloquant, aucune alerte", async () => {
    const { db, deps, d } = monter({ analyse: true });
    d.analyser.mockRejectedValue(new Error("equipe-textes : échec expire"));
    expect(await executerChef("c1", deps)).toBe("prete");
    expect(d.ameliorer).toHaveBeenCalledTimes(1);
    expect(d.alerterBloquee).not.toHaveBeenCalled();
    const actions = db.teamMemberEvent.create.mock.calls.map(
      (c) => (c[0] as { data: { action: string } }).data.action,
    );
    expect(actions).toContain("analyse_locale_ignoree");
  });

  it("analyste qui expire : la page continue sans plan (constat « analyse_expiree »)", async () => {
    vi.useFakeTimers();
    try {
      const { db, deps, d } = monter({ analyse: true });
      d.analyser.mockImplementation(() => new Promise(() => undefined));
      const p = executerChef("c1", deps);
      await vi.advanceTimersByTimeAsync(121_000);
      expect(await p).toBe("prete");
      expect(d.ameliorer).toHaveBeenCalledTimes(1);
      const motifs = db.teamMemberEvent.create.mock.calls.map(
        (c) => (c[0] as { data: { details: { motif?: string } } }).data.details.motif,
      );
      expect(motifs).toContain("analyse_expiree");
    } finally {
      vi.useRealTimers();
    }
  });

  it("plan du cycle : l'examen reçoit l'identifiant de l'analyse terminée de CE cycle", async () => {
    const { deps, d } = monter({ analyse: true });
    await executerChef("c1", deps);
    expect(d.examiner.mock.calls[0]![1]).toEqual({ analyseId: "an1" });
  });

  it("panne, analyse non terminée ou éteinte ⇒ l'examen ne reçoit AUCUN plan (analyseId null)", async () => {
    const panne = monter({ analyse: true });
    panne.d.analyser.mockRejectedValue(new Error("equipe-textes : échec delai"));
    await executerChef("c1", panne.deps);
    expect(panne.d.examiner.mock.calls[0]![1]).toEqual({ analyseId: null });
    const repli = monter({ analyse: true });
    repli.d.analyser.mockResolvedValue("repli");
    await executerChef("c1", repli.deps);
    expect(repli.d.examiner.mock.calls[0]![1]).toEqual({ analyseId: null });
    const eteinte = monter({ analyse: false });
    await executerChef("c1", eteinte.deps);
    expect(eteinte.d.examiner.mock.calls[0]![1]).toEqual({ analyseId: null });
  });

  it("expiration : la ligne d'analyse est reprise (repli) pour qu'elle n'écrive plus rien", async () => {
    vi.useFakeTimers();
    try {
      const { db, deps, d } = monter({ analyse: true });
      d.analyser.mockImplementation(() => new Promise(() => undefined));
      const p = executerChef("c1", deps);
      await vi.advanceTimersByTimeAsync(121_000);
      await p;
      expect(db.teamPageAmelioration.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "an1", etat: { in: ["en_attente", "en_cours"] } },
          data: expect.objectContaining({ etat: "repli", motif: "analyse_expiree" }),
        }),
      );
      expect(d.examiner.mock.calls[0]![1]).toEqual({ analyseId: null });
    } finally {
      vi.useRealTimers();
    }
  });

  it("le plan n'est pas transmis au rédacteur : `ameliorer` ne reçoit que l'identifiant", async () => {
    const { deps, d } = monter({ analyse: true });
    d.analyser.mockResolvedValue({ motsCles: ["x"], angle: "y" });
    await executerChef("c1", deps);
    expect(d.ameliorer.mock.calls[0]).toEqual(["x1"]);
  });

  it("coût : contrôlé avant l'étape ; plafond atteint ⇒ aucune analyse, page bloquée « cout »", async () => {
    const { deps, d } = monter({ analyse: true });
    d.garderCout.mockResolvedValue("cout");
    expect(await executerChef("c1", deps)).toBe("non_prete");
    expect(d.analyser).not.toHaveBeenCalled();
    expect(d.ameliorer).not.toHaveBeenCalled();
    expect(d.alerterBloquee).toHaveBeenCalledWith("m1", "bloquee_cout");
  });

  it("coût : le coût de l'analyste (ligne teamPageAmelioration) entre dans la somme du garde réel", async () => {
    const aggregate = vi.fn().mockResolvedValue({ _sum: { coutUsd: 4.5 } });
    const r = await garderCoutReel(
      { memberId: "m1", depuis: new Date(), dejaUsd: 0 },
      {
        db: { teamPageAmelioration: { aggregate } } as never,
        plafondMois: async () => true,
      },
    );
    expect(r).toBe("cout");
    expect(aggregate.mock.calls[0]![0].where).not.toHaveProperty("nature");
  });

  it("reprise d'une tâche perdue : l'analyse n'est pas relancée", async () => {
    const { deps, d } = monter({
      analyse: true,
      ligne: {
        id: "c1",
        memberId: "m1",
        nature: "chef",
        etat: "en_attente",
        constats: { depuis: "en_apercu", repris: true },
      },
    });
    await executerChef("c1", deps);
    expect(d.demanderAnalyse).not.toHaveBeenCalled();
  });
});

describe("garderCoutReel (fonction réelle)", () => {
  const depuis = new Date(0);
  const montrer = (redaction: number) => ({
    teamPageAmelioration: {
      aggregate: vi.fn().mockResolvedValue({ _sum: { coutUsd: redaction } }),
    },
    teamPageExamen: { aggregate: vi.fn() },
  });
  const moisOk = async () => true;

  it("4,5 $ déjà dépensés + 1 $ d'étape estimée dépasse 5 $", async () => {
    const db = montrer(4.5);
    expect(
      await garderCoutReel(
        { memberId: "m1", depuis, dejaUsd: 0 },
        { db: db as never, plafondMois: moisOk },
      ),
    ).toBe("cout");
  });

  it("le coût d'un examen n'est compté qu'une fois (lignes teamPageAmelioration seulement)", async () => {
    // 2 $ d'examens inscrits dans teamPageAmelioration ET recopiés dans teamPageExamen : 2 $ au total, pas 4.
    const db = {
      ...montrer(2),
      teamPageExamen: { aggregate: vi.fn().mockResolvedValue({ _sum: { coutUsd: 2 } }) },
    };
    expect(
      await garderCoutReel(
        { memberId: "m1", depuis, dejaUsd: 0.5 },
        { db: db as never, plafondMois: moisOk },
      ),
    ).toBeNull();
    expect(db.teamPageExamen.aggregate).not.toHaveBeenCalled();
  });

  it("rédaction + coût déjà dépensé s'additionnent", async () => {
    const db = montrer(3.5);
    expect(
      await garderCoutReel(
        { memberId: "m1", depuis, dejaUsd: 0.6 },
        { db: db as never, plafondMois: moisOk },
      ),
    ).toBe("cout");
  });

  it("une page à 1,2 $ n'est PAS arrêtée", async () => {
    const db = montrer(1.2);
    expect(
      await garderCoutReel(
        { memberId: "m1", depuis, dejaUsd: 0 },
        { db: db as never, plafondMois: moisOk },
      ),
    ).toBeNull();
  });

  it("le plafond global du mois arrête, lui", async () => {
    const db = montrer(0.1);
    expect(
      await garderCoutReel(
        { memberId: "m1", depuis, dejaUsd: 0 },
        { db: db as never, plafondMois: async () => false },
      ),
    ).toBe("cout");
  });
});
