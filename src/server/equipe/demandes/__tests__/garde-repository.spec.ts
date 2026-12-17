/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  annulerIndisponibilite,
  apporteurIndisponibleLe,
  changerEtatGarde,
  creerBlocage,
  creerIndisponibilite,
  etatGardeDepuisLigne,
  ETATS_GARDE,
  leverBlocage,
  lireBlocagesActifs,
  lireGarde,
  TRANSITIONS_GARDE,
  transitionGardeAutorisee,
  type LigneGarde,
} from "../garde-repository";

const T0 = new Date("2026-12-16T10:00:00.000Z");
const LIMITE = new Date("2026-12-16T17:00:00.000Z");
const PROMESSE = new Date("2026-12-16T18:00:00.000Z");

function vide(): LigneGarde {
  return {
    id: "d1",
    majAt: new Date("2026-12-16T09:00:00.000Z"),
    regime: null,
    gardeJusquAt: null,
    promesseClientAt: null,
    rappelPersonneAt: null,
    rappelPersonneIssue: null,
    secondEssaiAvantAt: null,
    secondEssaiAt: null,
    secondEssaiIssue: null,
    repriseAt: null,
    repriseMotif: null,
    verification: null,
    derogationAt: null,
  };
}

const h = {
  ligne: null as LigneGarde | null,
  ecrit: [] as Array<Record<string, unknown>>,
  erreur: null as unknown,
};

function db() {
  return {
    teamMemberDemande: {
      findUnique: async () => {
        if (h.erreur) throw h.erreur;
        return h.ligne ? { ...h.ligne } : null;
      },
      updateMany: async (a: { where: { majAt: Date }; data: Record<string, unknown> }) => {
        if (!h.ligne || a.where.majAt.getTime() !== h.ligne.majAt.getTime()) return { count: 0 };
        h.ecrit.push(a.data);
        h.ligne = {
          ...h.ligne,
          ...(a.data as object),
          majAt: new Date(h.ligne.majAt.getTime() + 1),
        } as LigneGarde;
        return { count: 1 };
      },
    },
    apporteurBlocageDeclaration: {
      create: async (a: { data: { demandeId: string } }) => {
        if (h.erreur) throw h.erreur;
        if (blocages.some((b) => b.demandeId === a.data.demandeId))
          throw Object.assign(new Error("dup"), { code: "P2002" });
        blocages.push({ ...a.data, leveAt: null });
        return a.data;
      },
      // Le faux APPLIQUE le `where` (apporteur, levée, SIREN ou empreinte, fin) : retirer un filtre du code fait rougir.
      findMany: async (a: { where: Record<string, unknown> }) => {
        if (h.erreur) throw h.erreur;
        const w = a.where as {
          apporteurId: string;
          leveAt: null;
          OR: Array<{ siren?: string; empreinteEmail?: string }>;
          finAt: { gt: Date };
        };
        return blocages.filter(
          (b) =>
            b.apporteurId === w.apporteurId &&
            (w.leveAt === null ? b.leveAt === null : true) &&
            w.OR.some(
              (c) =>
                (c.siren !== undefined && b.siren === c.siren) ||
                (c.empreinteEmail !== undefined && b.empreinteEmail === c.empreinteEmail),
            ) &&
            (b.finAt as Date).getTime() > w.finAt.gt.getTime(),
        );
      },
      updateMany: async (a: { where: { demandeId: string }; data: Record<string, unknown> }) => {
        const b = blocages.find((x) => x.demandeId === a.where.demandeId && x.leveAt === null);
        if (!b) return { count: 0 };
        Object.assign(b, a.data);
        return { count: 1 };
      },
    },
    apporteurIndisponibilite: {
      create: async () => {
        if (h.erreur) throw h.erreur;
        return { id: "i1" };
      },
      count: async () => {
        if (h.erreur) throw h.erreur;
        return 1;
      },
      updateMany: async () => ({ count: 1 }),
    },
  } as never;
}
let blocages: Array<{ demandeId: string; leveAt: Date | null } & Record<string, unknown>> = [];

beforeEach(() => {
  h.ligne = vide();
  h.ecrit = [];
  h.erreur = null;
  blocages = [];
});

describe("état calculé", () => {
  it("hors régime garde : RECUE, même avec des dates", () => {
    expect(etatGardeDepuisLigne({ ...vide(), gardeJusquAt: LIMITE })).toBe("RECUE");
  });
  it("chaque état se lit sur les dates", () => {
    const g = { ...vide(), regime: "garde_v3" };
    expect(etatGardeDepuisLigne({ ...g, gardeJusquAt: LIMITE })).toBe("GARDEE");
    expect(etatGardeDepuisLigne({ ...g, rappelPersonneAt: T0, rappelPersonneIssue: "joint" })).toBe(
      "RESERVEE",
    );
    expect(
      etatGardeDepuisLigne({ ...g, rappelPersonneAt: T0, rappelPersonneIssue: "message_laisse" }),
    ).toBe("RESERVEE_MESSAGE");
    expect(
      etatGardeDepuisLigne({
        ...g,
        rappelPersonneAt: T0,
        rappelPersonneIssue: "message_laisse",
        secondEssaiIssue: "pas_joint",
      }),
    ).toBe("NOUS_ESSAYONS_AUSSI");
    expect(etatGardeDepuisLigne({ ...g, repriseAt: LIMITE, repriseMotif: "garde_echue" })).toBe(
      "REPRISE",
    );
    expect(
      etatGardeDepuisLigne({
        ...g,
        repriseAt: LIMITE,
        repriseMotif: "garde_echue",
        derogationAt: T0,
      }),
    ).toBe("RESERVEE");
    expect(
      etatGardeDepuisLigne({
        ...g,
        rappelPersonneAt: T0,
        rappelPersonneIssue: "joint",
        verification: "a_verifier",
      }),
    ).toBe("A_VERIFIER");
    expect(etatGardeDepuisLigne({ ...g, verification: "fausse_declaration" })).toBe("ANNULEE");
  });
});

describe("table des transitions", () => {
  it("ANNULEE est terminale et aucune transition ne revient en RECUE", () => {
    expect(TRANSITIONS_GARDE.ANNULEE).toEqual([]);
    for (const e of ETATS_GARDE) expect(transitionGardeAutorisee(e, "RECUE")).toBe(false);
  });
  it("ni saut GARDEE → ANNULEE, ni RESERVEE → REPRISE", () => {
    expect(transitionGardeAutorisee("GARDEE", "ANNULEE")).toBe(false);
    expect(transitionGardeAutorisee("RESERVEE", "REPRISE")).toBe(false);
  });
});

describe("changerEtatGarde", () => {
  it("RECUE → GARDEE pose le régime et les deux heures, une fois", async () => {
    const r = await changerEtatGarde(
      "d1",
      "GARDEE",
      { gardeJusquAt: LIMITE, promesseClientAt: PROMESSE },
      db(),
    );
    expect(r).toEqual({ ok: true, etat: "GARDEE" });
    expect(h.ecrit).toEqual([
      { regime: "garde_v3", gardeJusquAt: LIMITE, promesseClientAt: PROMESSE },
    ]);
    const encore = await changerEtatGarde(
      "d1",
      "GARDEE",
      { gardeJusquAt: LIMITE, promesseClientAt: PROMESSE },
      db(),
    );
    expect(encore).toEqual({ ok: false, motif: "transition_interdite" });
    expect(h.ecrit).toHaveLength(1);
  });

  it("deux appels en parallèle : un seul écrit", async () => {
    const e = { gardeJusquAt: LIMITE, promesseClientAt: PROMESSE };
    const [a, b] = await Promise.all([
      changerEtatGarde("d1", "GARDEE", e, db()),
      changerEtatGarde("d1", "GARDEE", e, db()),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect(h.ecrit).toHaveLength(1);
  });

  it("GARDEE → RESERVEE exige « joint » ; refus sinon, rien d'écrit", async () => {
    h.ligne = { ...vide(), regime: "garde_v3", gardeJusquAt: LIMITE, promesseClientAt: PROMESSE };
    expect(
      await changerEtatGarde(
        "d1",
        "RESERVEE",
        { rappelPersonneAt: T0, rappelPersonneIssue: "message_laisse" },
        db(),
      ),
    ).toEqual({ ok: false, motif: "champs_invalides" });
    expect(h.ecrit).toHaveLength(0);
    expect(
      await changerEtatGarde(
        "d1",
        "RESERVEE",
        { rappelPersonneAt: T0, rappelPersonneIssue: "joint" },
        db(),
      ),
    ).toEqual({ ok: true, etat: "RESERVEE" });
  });

  it("chemin message laissé → toujours pas joint → nous essayons aussi", async () => {
    h.ligne = { ...vide(), regime: "garde_v3", gardeJusquAt: LIMITE, promesseClientAt: PROMESSE };
    const avant = new Date("2026-12-17T09:00:00.000Z");
    expect(
      (
        await changerEtatGarde(
          "d1",
          "RESERVEE_MESSAGE",
          {
            rappelPersonneAt: T0,
            rappelPersonneIssue: "message_laisse",
            secondEssaiAvantAt: avant,
          },
          db(),
        )
      ).ok,
    ).toBe(true);
    expect(
      await changerEtatGarde(
        "d1",
        "NOUS_ESSAYONS_AUSSI",
        { secondEssaiAt: T0, secondEssaiIssue: "pas_joint" },
        db(),
      ),
    ).toEqual({ ok: true, etat: "NOUS_ESSAYONS_AUSSI" });
    expect(h.ligne.rappelPersonneAt).toEqual(T0);
  });

  it("limite passée : REPRISE (motif de la liste), puis dérogation de 15 caractères au moins", async () => {
    h.ligne = { ...vide(), regime: "garde_v3", gardeJusquAt: LIMITE, promesseClientAt: PROMESSE };
    expect(
      (
        await changerEtatGarde(
          "d1",
          "REPRISE",
          { repriseAt: LIMITE, repriseMotif: "inconnu", reprisePar: "systeme" },
          db(),
        )
      ).ok,
    ).toBe(false);
    expect(
      (
        await changerEtatGarde(
          "d1",
          "REPRISE",
          { repriseAt: LIMITE, repriseMotif: "garde_echue", reprisePar: "systeme" },
          db(),
        )
      ).ok,
    ).toBe(true);
    const court = await changerEtatGarde(
      "d1",
      "RESERVEE",
      { derogationAt: T0, derogationPar: "adm-1", derogationMotif: "trop court" },
      db(),
    );
    expect(court).toEqual({ ok: false, motif: "champs_invalides" });
    const bon = await changerEtatGarde(
      "d1",
      "RESERVEE",
      {
        derogationAt: T0,
        derogationPar: "adm-1",
        derogationMotif: "client confirme avoir été rappelé",
      },
      db(),
    );
    expect(bon).toEqual({ ok: true, etat: "RESERVEE" });
  });

  it("A_VERIFIER : « rien à signaler » ramène à l'état d'avant seulement ; fausse déclaration → ANNULEE, définitive", async () => {
    h.ligne = {
      ...vide(),
      regime: "garde_v3",
      gardeJusquAt: LIMITE,
      rappelPersonneAt: T0,
      rappelPersonneIssue: "message_laisse",
    };
    expect((await changerEtatGarde("d1", "A_VERIFIER", { verificationAt: T0 }, db())).ok).toBe(
      true,
    );
    const rien = { verification: "rien_a_signaler", verificationAt: T0, verificationPar: "adm-1" };
    expect(await changerEtatGarde("d1", "RESERVEE", rien, db())).toEqual({
      ok: false,
      motif: "transition_interdite",
    });
    expect((await changerEtatGarde("d1", "RESERVEE_MESSAGE", rien, db())).ok).toBe(true);
    expect((await changerEtatGarde("d1", "A_VERIFIER", { verificationAt: T0 }, db())).ok).toBe(
      true,
    );
    const fausse = {
      verification: "fausse_declaration",
      verificationAt: T0,
      verificationPar: "adm-1",
    };
    expect((await changerEtatGarde("d1", "ANNULEE", fausse, db())).ok).toBe(true);
    expect(await changerEtatGarde("d1", "RESERVEE", rien, db())).toEqual({
      ok: false,
      motif: "transition_interdite",
    });
  });

  it("demande introuvable ; colonnes absentes (P2022) tolérées ; autre erreur relancée", async () => {
    h.ligne = null;
    expect(await changerEtatGarde("x", "GARDEE", {}, db())).toEqual({
      ok: false,
      motif: "introuvable",
    });
    h.erreur = Object.assign(new Error("col"), { code: "P2022" });
    expect(await changerEtatGarde("d1", "GARDEE", {}, db())).toEqual({
      ok: false,
      motif: "indisponible",
    });
    expect(await lireGarde("d1", db())).toBeNull();
    h.erreur = new Error("base HS");
    await expect(lireGarde("d1", db())).rejects.toThrow("base HS");
  });

  it("lireGarde rend l'état calculé", async () => {
    h.ligne = { ...vide(), regime: "garde_v3", gardeJusquAt: LIMITE };
    expect((await lireGarde("d1", db()))?.etat).toBe("GARDEE");
  });
});

describe("blocages", () => {
  const base = {
    apporteurId: "a1",
    siren: "123456789",
    demandeId: "d1",
    motif: "sans_clic",
    debutAt: LIMITE,
    finAt: new Date("2027-02-14T17:00:00.000Z"),
  };
  it("crée une fois ; rejouer ne double pas", async () => {
    expect(await creerBlocage(base, db())).toEqual({ ok: true, cree: true });
    expect(await creerBlocage(base, db())).toEqual({ ok: true, cree: false });
    expect(blocages).toHaveLength(1);
  });
  it("refuse motif inconnu, SIREN mal formé, ni SIREN ni empreinte, fin avant début", async () => {
    for (const m of [
      { motif: "x" },
      { siren: "12" },
      { siren: null, empreinteEmail: null },
      { finAt: LIMITE },
    ]) {
      expect(await creerBlocage({ ...base, ...m }, db())).toEqual({
        ok: false,
        motif: "champs_invalides",
      });
    }
    expect(blocages).toHaveLength(0);
  });
  it("lecture sans identifiant d'entreprise : vide sans requête ; table absente : vide", async () => {
    expect(await lireBlocagesActifs("a1", {}, T0, db())).toEqual([]);
    h.erreur = Object.assign(new Error("t"), { code: "P2021" });
    expect(await lireBlocagesActifs("a1", { siren: "123456789" }, T0, db())).toEqual([]);
  });
  it("lecture : un blocage en vigueur est rendu (SIREN, puis empreinte quand il n'a pas de SIREN)", async () => {
    await creerBlocage(base, db());
    await creerBlocage(
      { ...base, demandeId: "d2", siren: null, empreinteEmail: "EMPREINTE" },
      db(),
    );
    expect(await lireBlocagesActifs("a1", { siren: "123456789" }, T0, db())).toHaveLength(1);
    expect(await lireBlocagesActifs("a1", { empreinteEmail: "EMPREINTE" }, T0, db())).toHaveLength(
      1,
    );
  });
  it("lecture : blocage LEVÉ = vide", async () => {
    await creerBlocage(base, db());
    await leverBlocage("d1", "adm-1", "dérogation accordée par Will", T0, db());
    expect(await lireBlocagesActifs("a1", { siren: "123456789" }, T0, db())).toEqual([]);
  });
  it("lecture : fin_at passée = vide (au jour même de fin_at, plus rien)", async () => {
    await creerBlocage(base, db());
    expect(await lireBlocagesActifs("a1", { siren: "123456789" }, base.finAt, db())).toEqual([]);
    expect(
      await lireBlocagesActifs(
        "a1",
        { siren: "123456789" },
        new Date("2027-03-01T00:00:00Z"),
        db(),
      ),
    ).toEqual([]);
  });
  it("lecture : autre SIREN ou autre apporteur = vide", async () => {
    await creerBlocage(base, db());
    expect(await lireBlocagesActifs("a1", { siren: "987654321" }, T0, db())).toEqual([]);
    expect(await lireBlocagesActifs("a2", { siren: "123456789" }, T0, db())).toEqual([]);
  });
  it("lecture : « fin effective » = fin_at seule ; six_mois_at ne prolonge rien (même définition que la commission)", async () => {
    await creerBlocage({ ...base, sixMoisAt: new Date("2027-06-14T17:00:00.000Z") }, db());
    const apresFin = new Date("2027-03-01T00:00:00Z");
    expect(await lireBlocagesActifs("a1", { siren: "123456789" }, apresFin, db())).toEqual([]);
  });
  it("lever exige un motif de 15 caractères, une seule fois", async () => {
    await creerBlocage(base, db());
    expect(await leverBlocage("d1", "adm-1", "court", T0, db())).toBe(false);
    expect(await leverBlocage("d1", "adm-1", "dérogation accordée par Will", T0, db())).toBe(true);
    expect(await leverBlocage("d1", "adm-1", "dérogation accordée par Will", T0, db())).toBe(false);
  });
});

describe("indisponibilités", () => {
  it("valide les jours (format, calendrier, ordre)", async () => {
    expect((await creerIndisponibilite("a1", "2026-12-24", "2026-12-26", db())).ok).toBe(true);
    for (const [d, f] of [
      ["2026-12-26", "2026-12-24"],
      ["2026-02-30", "2026-03-01"],
      ["24/12/2026", "2026-12-26"],
    ] as const) {
      expect(await creerIndisponibilite("a1", d, f, db())).toEqual({
        ok: false,
        motif: "champs_invalides",
      });
    }
  });
  it("table absente : personne n'est absent, création refusée sans exception", async () => {
    h.erreur = Object.assign(new Error("t"), { code: "P2021" });
    expect(await apporteurIndisponibleLe("a1", "2026-12-24", db())).toBe(false);
    expect(await creerIndisponibilite("a1", "2026-12-24", "2026-12-24", db())).toEqual({
      ok: false,
      motif: "indisponible",
    });
  });
  it("lit et annule", async () => {
    expect(await apporteurIndisponibleLe("a1", "2026-12-24", db())).toBe(true);
    expect(await apporteurIndisponibleLe("a1", "pas-un-jour", db())).toBe(false);
    expect(await annulerIndisponibilite("a1", "i1", T0, db())).toBe(true);
  });
});
