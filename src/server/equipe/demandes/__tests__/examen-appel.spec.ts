/**
 * @vitest-environment node
 * Examen d'un appel déclaré : ouverture, clôture, chaque refus fermé = zéro écriture, rôle relu en base, motif chiffré
 * (la clôture s'ajoute à la suite), trace sans motif, aucune autre table touchée, délai de 15 jours (heure de Paris).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { dechiffrerParole } from "@/lib/chiffrer-parole";
import { encryptPii } from "@/lib/pii-crypto";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/email/opposition", () => ({ enregistrerOppositionPourAdresse: vi.fn() }));
const controler = vi.hoisted(() => vi.fn());
vi.mock("../controles-contact", () => ({ controlerEtReserverContact: controler }));

import { CONTROLE_EN_EXAMEN as DEPUIS_APPEL } from "../appel-equipe";
import { CONTROLE_EXAMEN_OUVERT } from "../declaration-tranchee";
import {
  CONTROLE_EN_EXAMEN,
  MOTIF_EXAMEN_MAX,
  cloreExamen,
  ouvrirExamen,
  type DepsExamen,
} from "../examen-appel";
import { MAX_CONTROLE_MOTIF, preparerParoleAppel } from "../parole-appel";
import { delaiDepasse, jourLimiteExamen, texteDelaiExamen } from "../examen-appel-delai";

const D = "11111111-1111-4111-8111-111111111111";
const L1 = "33333333-3333-4333-8333-333333333333";
const L2 = "44444444-4444-4444-8444-444444444444";
const MAINTENANT = new Date("2026-12-19T10:00:00Z");
const chemin = (s: string) => `/fr/console/${s}`;
const MOTIF = "Le client ne reconnaît pas l'appel";
const CLE_ENV = process.env["PII_ENCRYPTION_KEY"];
beforeEach(() => {
  process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
});
afterEach(() => {
  if (CLE_ENV === undefined) delete process.env["PII_ENCRYPTION_KEY"];
  else process.env["PII_ENCRYPTION_KEY"] = CLE_ENV;
});

interface Opts {
  role?: string | null;
  roleBase?: string | null;
  statutBase?: string;
  interrupteur?: boolean;
  demande?: boolean;
  derniere?: string | null;
  controle?: string;
  controleAt?: Date | null;
  /** Une ouverture est déjà écrite (texte chiffré à la volée, quand la clé existe). */
  ouverturePosee?: boolean;
  ligne?: boolean;
  autreDemande?: boolean;
  remplacee?: boolean;
  comptes?: number;
  /** La demande a une présentation née de cet appel. */
  nee?: boolean;
  /** La demande porte un SIRET, un contact d'apporteur (la ligne examinée), ni présentation ni reprise. */
  siret?: boolean;
}

function monter(o: Opts = {}) {
  const ecritures: { data: Record<string, unknown>; where: Record<string, unknown> }[] = [];
  const requetes: string[] = [];
  const traces: Record<string, unknown>[] = [];
  const traceesTx: Record<string, unknown>[] = [];
  const revalider = vi.fn();
  const tx = {
    $executeRaw: vi.fn(async () => {
      requetes.push("verrou");
      return 0;
    }),
    $queryRaw: vi.fn(async () => {
      requetes.push("verrou");
      return [];
    }),
    teamMemberDemande: {
      findUnique: vi.fn(async () => {
        requetes.push("demande");
        return o.demande === false
          ? null
          : o.nee
            ? { memberId: "m1", regime: "appel_v4", presentationId: "p1", appelContactId: L1 }
            : o.siret
              ? {
                  memberId: "m1",
                  regime: "appel_v4",
                  presentationId: null,
                  appelContactId: L1,
                  siren: "123456789",
                  siret: "12345678900011",
                  apporteurId: "a1",
                  submissionId: "s1",
                  repriseAt: null,
                }
              : { memberId: "m1" };
      }),
      updateMany: vi.fn(
        async (a: { data: Record<string, unknown>; where: Record<string, unknown> }) => {
          ecritures.push(a);
          return { count: 1 };
        },
      ),
    },
    presentationEntreprise: {
      findUnique: vi.fn(async () => ({ recueAt: OUVERT_LE })),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    teamMemberEvent: {
      create: vi.fn(async (a: { data: Record<string, unknown> }) => {
        traceesTx.push(a.data);
        return {};
      }),
    },
    apporteurAffectationForcee: { findFirst: vi.fn(async () => null) },
    teamMemberDemandeAppel: {
      findUnique: vi.fn(async () =>
        o.ligne === false
          ? null
          : {
              id: L1,
              auteur: "apporteur",
              nature: "contact",
              declareAt: OUVERT_LE,
              demandeId: o.autreDemande ? "99999999-9999-4999-8999-999999999999" : D,
              controle: o.controle ?? "coherent",
              controleAt: o.controleAt ?? null,
              controleMotif: o.ouverturePosee ? encryptPii("Ouverture : " + MOTIF) : null,
            },
      ),
      findFirst: vi.fn(async (a: { where: Record<string, unknown>; orderBy?: unknown }) => {
        if (a.orderBy) return o.derniere === null ? null : { id: o.derniere ?? L1 };
        return o.remplacee ? { id: L2 } : null;
      }),
      updateMany: vi.fn(
        async (a: { data: Record<string, unknown>; where: Record<string, unknown> }) => {
          ecritures.push(a);
          return { count: o.comptes ?? 1 };
        },
      ),
    },
  };
  const deps: DepsExamen = {
    session: async () =>
      o.role === null ? null : { userId: "admin-1", role: o.role ?? "super_admin" },
    interrupteur: async () => o.interrupteur ?? true,
    db: {
      teamMemberDemande: {
        findUnique: vi.fn(async () => (o.siret ? { siren: "123456789", siret: null } : null)),
      },
      $transaction: vi.fn(async (fn) => fn(tx as never)),
      adminUser: {
        findUnique: vi.fn(async () =>
          o.roleBase === null
            ? null
            : { role: o.roleBase ?? "super_admin", status: o.statutBase ?? "active" },
        ),
      },
      teamMemberEvent: {
        create: vi.fn(async (a: { data: Record<string, unknown> }) => {
          traces.push(a.data);
        }),
      },
    },
    revalider,
    maintenant: () => MAINTENANT,
  };
  return { deps, tx, ecritures, traces, traceesTx, revalider, requetes };
}

const ouverture = (extra: Record<string, unknown> = {}) => ({
  demandeId: D,
  ligneId: L1,
  derniereLigneId: L1,
  motif: MOTIF,
  ...extra,
});
const FAITS = "L'appel déclaré ne correspond à aucun échange avec le client.";
const cloture = (extra: Record<string, unknown> = {}) =>
  ouverture({
    decision: "maintenir",
    motif: "Vérifié auprès de l'équipe, appel réel",
    faits: FAITS,
    ...extra,
  });
const OUVERT_LE = new Date("2026-12-10T08:00:00Z");
const enExamen = (o: Opts = {}): Opts => ({
  controle: "doute",
  controleAt: OUVERT_LE,
  ouverturePosee: true,
  ...o,
});

describe("constante partagée", () => {
  it("la ligne en examen vaut « doute », et c'est la même constante des deux côtés", () => {
    expect(CONTROLE_EN_EXAMEN).toBe("doute");
    expect(DEPUIS_APPEL).toBe(CONTROLE_EN_EXAMEN);
    expect(CONTROLE_EXAMEN_OUVERT).toBe(CONTROLE_EN_EXAMEN);
  });
});

describe("ouvrirExamen", () => {
  it("ouvre : controle → doute, date, auteur, motif chiffré ; trace sans motif ; deux chemins rafraîchis", async () => {
    const m = monter();
    const r = await ouvrirExamen(ouverture(), m.deps, chemin);
    expect(r).toMatchObject({ ok: true, ligneId: L1 });
    expect(m.ecritures).toHaveLength(1);
    const e = m.ecritures[0]!;
    expect(e.where).toMatchObject({
      id: L1,
      controle: { in: ["coherent", "a_controler"] },
      controleAt: null,
    });
    expect(e.data).toMatchObject({
      controle: "doute",
      controleAt: MAINTENANT,
      controlePar: "admin-1",
    });
    expect(String(e.data["controleMotif"]).startsWith("enc:v1:")).toBe(true);
    expect(dechiffrerParole(e.data["controleMotif"] as string)).toBe("Ouverture : " + MOTIF);
    expect(m.traces).toHaveLength(1);
    expect(m.traces[0]).toMatchObject({
      memberId: "m1",
      action: "demande.appel_examen_ouvert",
      actor: "admin-1",
      details: { demandeId: D, ligneId: L1, ouvertLe: MAINTENANT.toISOString() },
    });
    expect(JSON.stringify(m.traces)).not.toContain("reconnaît");
    expect(m.revalider).toHaveBeenCalledWith([
      "/fr/console/collaborateurs/demandes",
      `/fr/console/collaborateurs/demandes/${D}`,
    ]);
  });

  it.each(["coherent", "a_controler"])(
    "ouvre une ligne %s dont la date de contrôle est vide",
    async (controle) => {
      const m = monter({ controle, controleAt: null });
      expect(await ouvrirExamen(ouverture(), m.deps, chemin)).toMatchObject({ ok: true });
      expect(m.ecritures[0]!.data).toMatchObject({ controle: "doute", controleAt: MAINTENANT });
    },
  );

  it("une ligne « a_controler » déjà datée ne s'ouvre pas", async () => {
    const m = monter({ controle: "a_controler", controleAt: OUVERT_LE });
    expect(await ouvrirExamen(ouverture(), m.deps, chemin)).toMatchObject({
      ok: false,
      code: "deja_clos",
    });
    expect(m.ecritures).toEqual([]);
  });

  it("verrous : consultatifs (SIREN puis demande) d'abord, puis la ligne en FOR UPDATE, avant toute lecture", async () => {
    const m = monter({ siret: true });
    await ouvrirExamen(ouverture(), m.deps, chemin);
    const cles = m.tx.$executeRaw.mock.calls.map((c) => String((c as unknown[])[1]));
    expect(cles).toEqual(["apporteurs-siren:123456789", `apporteurs-demande:${D}`]);
    const [gabarit] = m.tx.$queryRaw.mock.calls[0] as unknown as [TemplateStringsArray];
    const sql = gabarit.join("?");
    expect(sql).toContain("FOR UPDATE");
    expect(sql).toContain("team_member_demandes");
    const dernierConsultatif = Math.max(...m.tx.$executeRaw.mock.invocationCallOrder);
    expect(dernierConsultatif).toBeLessThan(m.tx.$queryRaw.mock.invocationCallOrder[0]!);
    expect(m.tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      Math.min(
        ...m.tx.teamMemberDemande.findUnique.mock.invocationCallOrder,
        ...m.tx.teamMemberDemandeAppel.findUnique.mock.invocationCallOrder,
      ),
    );
  });

  it("clôture : les mêmes verrous partent en premier", async () => {
    const m = monter(enExamen());
    await cloreExamen(cloture(), m.deps, chemin);
    expect(m.tx.$executeRaw).toHaveBeenCalled();
    const [gabarit] = m.tx.$queryRaw.mock.calls[0] as unknown as [TemplateStringsArray];
    expect(gabarit.join("?")).toContain("FOR UPDATE");
    expect(m.tx.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
      m.tx.$queryRaw.mock.invocationCallOrder[0]!,
    );
  });

  describe("clôture « maintenir » : réservation rejouée", () => {
    beforeEach(() => controler.mockReset());
    const reservee = {
      presentationId: "p9",
      affectation: "gardee",
      motif: null,
      creee: true,
    };

    it("SIRET + contact d'apporteur, sans présentation : contrôles rejoués, présentation liée, e-mail « réservée » une fois", async () => {
      controler.mockResolvedValue(reservee);
      const m = monter({ ...enExamen(), siret: true });
      const apres = vi.fn(async () => undefined);
      const r = await cloreExamen(cloture(), { ...m.deps, apresReservation: apres }, chemin);
      expect(r.ok).toBe(true);
      expect(controler).toHaveBeenCalledTimes(1);
      expect(controler.mock.calls[0]![1]).toMatchObject({
        apporteurId: "a1",
        siren: "123456789",
        siret: "12345678900011",
        declareAt: OUVERT_LE,
        controle: "coherent",
      });
      expect(m.tx.teamMemberDemande.updateMany).toHaveBeenCalledTimes(1);
      expect(m.ecritures.at(-1)!.data).toMatchObject({
        presentationId: "p9",
        affectation: "gardee",
      });
      expect(apres).toHaveBeenCalledTimes(1);
      expect(apres).toHaveBeenCalledWith({
        demandeId: D,
        presentationId: "p9",
        contactAt: OUVERT_LE,
      });
    });

    it("réservation impossible : demande « à trancher », alerte équipe APRÈS la transaction, aucun e-mail", async () => {
      controler.mockResolvedValue({
        presentationId: null,
        affectation: "a_trancher",
        motif: "occupee",
        creee: false,
      });
      const m = monter({ ...enExamen(), siret: true });
      const apres = vi.fn();
      const alerte = vi.fn(async () => true);
      const r = await cloreExamen(
        cloture(),
        { ...m.deps, apresReservation: apres, alerterReservationImpossible: alerte },
        chemin,
      );
      expect(r.ok).toBe(true);
      expect(m.ecritures.at(-1)!.data).toMatchObject({ affectation: "a_trancher" });
      expect(alerte).toHaveBeenCalledWith(D, "occupee");
      expect(apres).not.toHaveBeenCalled();
      expect(alerte.mock.invocationCallOrder[0]).toBeGreaterThan(
        m.tx.teamMemberDemande.updateMany.mock.invocationCallOrder[0]!,
      );
    });

    it("sans SIRET (cas ordinaire) ou « ne pas retenir » : rien n'est rejoué", async () => {
      const m = monter(enExamen());
      await cloreExamen(cloture(), m.deps, chemin);
      expect(controler).not.toHaveBeenCalled();
      const n = monter({ ...enExamen(), siret: true });
      await cloreExamen(cloture({ decision: "ne_pas_retenir" }), n.deps, chemin);
      expect(controler).not.toHaveBeenCalled();
    });

    it("une panne de l'e-mail ne défait pas la clôture", async () => {
      controler.mockResolvedValue(reservee);
      const m = monter({ ...enExamen(), siret: true });
      const r = await cloreExamen(
        cloture(),
        {
          ...m.deps,
          apresReservation: async () => {
            throw new Error("file en panne");
          },
        },
        chemin,
      );
      expect(r.ok).toBe(true);
    });
  });

  it("un motif de deux lettres séparées par treize espaces est refusé", async () => {
    const m = monter();
    expect(
      await ouvrirExamen(ouverture({ motif: "a" + " ".repeat(13) + "b" }), m.deps, chemin),
    ).toMatchObject({ ok: false, code: "motif_court" });
  });

  it("le verrou de la demande est la PREMIÈRE requête, en Serializable", async () => {
    const m = monter();
    await ouvrirExamen(ouverture(), m.deps, chemin);
    expect(m.requetes[0]).toBe("verrou");
    expect(m.deps.db.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: "Serializable",
    });
  });

  it("relancée sur un conflit de sérialisation : l'heure est relue à chaque essai, une seule écriture", async () => {
    const m = monter();
    const heures = [new Date("2026-12-19T10:00:00Z"), new Date("2026-12-19T10:00:05Z")];
    let i = 0;
    (m.deps as { maintenant: () => Date }).maintenant = () => heures[Math.min(i++, 1)]!;
    let essais = 0;
    m.deps.db.$transaction = (async (fn: (t: never) => Promise<unknown>) => {
      essais += 1;
      const r = await fn(m.tx as never);
      if (essais === 1) throw Object.assign(new Error("x"), { code: "P2034" });
      return r;
    }) as never;
    // Premier essai : écriture annulée par Postgres (simulée) ; le second réussit avec l'heure relue.
    const r = await ouvrirExamen(ouverture(), m.deps, chemin);
    expect(r.ok).toBe(true);
    expect(essais).toBe(2);
    expect(m.ecritures[1]!.data["controleAt"]).toEqual(heures[1]);
  });

  it.each([
    ["rôle de la session autre", { role: "admin" }, "acces_refuse"],
    ["pas de session", { role: null }, "acces_refuse"],
    ["rôle changé en base", { roleBase: "admin" }, "acces_refuse"],
    ["compte suspendu en base", { statutBase: "suspended" }, "acces_refuse"],
    ["compte absent en base", { roleBase: null }, "acces_refuse"],
    ["interrupteur éteint", { interrupteur: false }, "interrupteur_eteint"],
    ["demande absente", { demande: false }, "introuvable"],
    ["ligne absente", { ligne: false }, "introuvable"],
    ["ligne d'une autre demande", { autreDemande: true }, "introuvable"],
    ["double ouverture", { controle: "doute", controleAt: OUVERT_LE }, "deja_ouvert"],
    ["déjà non retenue", { controle: "non_retenue", controleAt: OUVERT_LE }, "deja_clos"],
    ["déjà maintenue après examen", { controle: "coherent", controleAt: OUVERT_LE }, "deja_clos"],
    ["ligne remplacée par une correction", { remplacee: true }, "conflit"],
    ["dernière ligne vue changée", { derniere: L2 }, "conflit"],
    ["écriture perdue (garde de l'update)", { comptes: 0 }, "deja_ouvert"],
  ] as [string, Opts, string][])("refus : %s → %s", async (_n, o, code) => {
    const m = monter(o);
    const r = await ouvrirExamen(ouverture(), m.deps, chemin);
    expect(r).toMatchObject({ ok: false, code });
    if (code !== "deja_ouvert" || o.comptes === undefined)
      expect(m.ecritures).toHaveLength(o.comptes === 0 ? 1 : 0);
    expect(m.traces).toEqual([]);
    expect(m.revalider).not.toHaveBeenCalled();
  });

  it("refus d'accès : rien n'est lu au-delà (ni transaction, ni interrupteur)", async () => {
    const m = monter({ role: "admin" });
    const interr = vi.fn(async () => true);
    (m.deps as { interrupteur: () => Promise<boolean> }).interrupteur = interr;
    await ouvrirExamen(ouverture(), m.deps, chemin);
    expect(interr).not.toHaveBeenCalled();
    expect(m.deps.db.$transaction).not.toHaveBeenCalled();
  });

  it("conflit : le refus rend la vraie dernière ligne", async () => {
    const r = await ouvrirExamen(ouverture(), monter({ derniere: L2 }).deps, chemin);
    expect(r).toMatchObject({ code: "conflit", derniereLigneId: L2 });
  });

  it.each([
    ["motif de 14 caractères", { motif: "a".repeat(14) }, "motif_court"],
    ["motif de blancs", { motif: " ".repeat(30) }, "motif_court"],
    ["motif absent", { motif: null }, "motif_court"],
    ["motif trop long", { motif: "a".repeat(221) }, "saisie_invalide"],
    ["identifiant invalide", { ligneId: "x" }, "saisie_invalide"],
    ["champ en trop", { decision: "maintenir" }, "saisie_invalide"],
  ] as [string, Record<string, unknown>, string][])(
    "validation : %s → %s, aucune transaction",
    async (_n, extra, code) => {
      const m = monter();
      expect(await ouvrirExamen(ouverture(extra), m.deps, chemin)).toMatchObject({
        ok: false,
        code,
      });
      expect(m.deps.db.$transaction).not.toHaveBeenCalled();
    },
  );

  it("15 caractères exactement : accepté", async () => {
    expect(
      (await ouvrirExamen(ouverture({ motif: "a".repeat(15) }), monter().deps, chemin)).ok,
    ).toBe(true);
  });

  it("une erreur inattendue : refus « erreur », sans le message ni la donnée", async () => {
    const m = monter();
    m.deps.db.$transaction = (async () => {
      throw new Error("secret client@example.test");
    }) as never;
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await ouvrirExamen(ouverture(), m.deps, chemin);
    expect(r).toMatchObject({ ok: false, code: "erreur" });
    expect(JSON.stringify(spy.mock.calls)).not.toContain("client@example.test");
    spy.mockRestore();
  });
});

describe("suites sur la commission : ce qui s'est réellement passé", () => {
  const avecSuites = (m: ReturnType<typeof monter>, suites: DepsExamen["suites"]) => {
    m.deps = { ...m.deps, suites } as DepsExamen;
    return m;
  };

  it("la suite réussit : le message nomme la commission annulée", async () => {
    const m = avecSuites(monter(enExamen({ nee: true })), {
      apresNonRetenu: async () => ({ applique: true, annulees: 1 }),
    });
    const r = await cloreExamen(cloture({ decision: "ne_pas_retenir" }), m.deps, chemin);
    expect(r.ok && r.message).toBe(
      "Appel non retenu. La présentation liée à cet appel est terminée. La commission non facturée est annulée.",
    );
    expect(r).not.toHaveProperty("suiteEchouee");
  });

  it("commission déjà versée : laissée telle quelle, dit à l'écran", async () => {
    const m = avecSuites(monter(enExamen({ nee: true })), {
      apresNonRetenu: async () => ({ applique: true, dejaVersees: 1, alerte: true }),
    });
    const r = await cloreExamen(cloture({ decision: "ne_pas_retenir" }), m.deps, chemin);
    expect(r.ok && r.message).toContain("laissée telle quelle, l'équipe est prévenue");
  });

  it("commission déjà versée, alerte non partie : l'écran n'affirme jamais que l'équipe est prévenue", async () => {
    const m = avecSuites(monter(enExamen({ nee: true })), {
      apresNonRetenu: async () => ({ applique: true, dejaVersees: 1, alerte: false }),
    });
    const r = await cloreExamen(cloture({ decision: "ne_pas_retenir" }), m.deps, chemin);
    expect(r.ok && r.message).toContain("à examiner dans Apporteurs › Commissions");
    expect(r.ok && r.message).not.toContain("prévenue");
  });

  it("la suite échoue : alerte interne (code et identifiant seulement), dite à l'écran, examen écrit", async () => {
    const alerter = vi.fn(async () => true);
    const m = avecSuites(monter(enExamen({ nee: true })), {
      apresNonRetenu: async () => {
        throw Object.assign(new Error("secret client@example.test"), { code: "P2034" });
      },
      alerterEchec: alerter,
    });
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await cloreExamen(cloture({ decision: "ne_pas_retenir" }), m.deps, chemin);
    expect(r).toMatchObject({ ok: true, suiteEchouee: true });
    expect(r.ok && r.message).toContain("l'équipe est prévenue");
    expect(alerter).toHaveBeenCalledWith("p1", "P2034", "cloture");
    expect(JSON.stringify([...alerter.mock.calls, ...spy.mock.calls])).not.toContain("client@");
    expect(m.ecritures).toHaveLength(1);
    spy.mockRestore();
  });

  it("la suite ET l'alerte échouent : l'examen reste écrit, l'écran le dit", async () => {
    const m = avecSuites(monter(enExamen({ nee: true })), {
      apresNonRetenu: async () => {
        throw new Error("panne");
      },
      alerterEchec: async () => {
        throw new Error("panne aussi");
      },
    });
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await cloreExamen(cloture({ decision: "ne_pas_retenir" }), m.deps, chemin);
    expect(r).toMatchObject({ ok: true, suiteEchouee: true });
    expect(r.ok && r.message).not.toContain("l'équipe est prévenue");
    expect(r.ok && r.message).toContain("n'a pas pu être prévenue");
    expect(m.ecritures).toHaveLength(1);
    spy.mockRestore();
  });

  it("la suite échoue et l'alerte d'échec n'est pas partie (faux) : l'écran ne dit pas « prévenue »", async () => {
    const m = avecSuites(monter(enExamen({ nee: true })), {
      apresNonRetenu: async () => {
        throw new Error("panne");
      },
      alerterEchec: async () => false,
    });
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await cloreExamen(cloture({ decision: "ne_pas_retenir" }), m.deps, chemin);
    expect(r.ok && r.message).not.toContain("l'équipe est prévenue");
    spy.mockRestore();
  });

  it("ouverture : la suite échoue, l'équipe est prévenue et l'écran le dit", async () => {
    const alerter = vi.fn(async () => true);
    const m = avecSuites(monter({ nee: true }), {
      apresOuverture: async () => {
        throw new Error("panne");
      },
      alerterEchec: alerter,
    });
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await ouvrirExamen(ouverture(), m.deps, chemin);
    expect(r).toMatchObject({ ok: true, suiteEchouee: true });
    expect(r.ok && r.message).toContain("Examen ouvert.");
    expect(alerter).toHaveBeenCalledTimes(1);
    expect(alerter).toHaveBeenCalledWith("p1", expect.any(String), "ouverture");
    spy.mockRestore();
  });

  it("ouverture : « erreur » rendu par l'alerte « déjà versée » = échec de la suite, examen écrit", async () => {
    const alerter = vi.fn(async () => true);
    const m = avecSuites(monter({ nee: true }), {
      apresOuverture: async () => "erreur",
      alerterEchec: alerter,
    });
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await ouvrirExamen(ouverture(), m.deps, chemin);
    expect(r).toMatchObject({ ok: true, suiteEchouee: true });
    expect(m.ecritures.length).toBeGreaterThan(0);
    expect(alerter).toHaveBeenCalledTimes(1);
    spy.mockRestore();
    for (const etat of ["envoyee", "rien"]) {
      const n = avecSuites(monter({ nee: true }), { apresOuverture: async () => etat });
      expect(await ouvrirExamen(ouverture(), n.deps, chemin)).toEqual({
        ok: true,
        message: "Examen ouvert.",
        ligneId: expect.any(String),
      });
    }
  });

  it("le texte d'alerte d'échec diffère : ouverture = à la main, clôture = rejouée", async () => {
    const envoyes: string[] = [];
    vi.doMock("@/features/apporteurs-reseau/alerte-interne", () => ({
      alerteInterne: async (a: { message: string }) => {
        envoyes.push(a.message);
        return true;
      },
    }));
    const { depsExamenParDefaut } = await import("../examen-appel");
    const d = depsExamenParDefaut({ session: async () => null, revalider: () => undefined });
    await d.suites?.alerterEchec?.("p1", "X", "ouverture");
    await d.suites?.alerterEchec?.("p1", "X", "cloture");
    vi.doUnmock("@/features/apporteurs-reseau/alerte-interne");
    expect(envoyes[0]).toContain("à la main");
    expect(envoyes[0]).not.toContain("rejouée");
    expect(envoyes[1]).toContain("rejouée au passage quotidien");
  });
});

describe("cloreExamen", () => {
  it("maintenir : doute → coherent ; le motif de clôture s'ajoute au texte chiffré d'ouverture", async () => {
    const m = monter(enExamen());
    const r = await cloreExamen(cloture(), m.deps, chemin);
    expect(r).toMatchObject({ ok: true, message: "Appel maintenu." });
    const e = m.ecritures[0]!;
    expect(e.where).toMatchObject({ id: L1, controle: "doute" });
    expect(e.data).toMatchObject({
      controle: "coherent",
      controleAt: MAINTENANT,
      controlePar: "admin-1",
    });
    expect(dechiffrerParole(e.data["controleMotif"] as string)).toBe(
      "Ouverture : " + MOTIF + "\nClôture (maintenu) : Vérifié auprès de l'équipe, appel réel",
    );
  });

  it("ne pas retenir : doute → non_retenue", async () => {
    const m = monter(enExamen());
    const r = await cloreExamen(cloture({ decision: "ne_pas_retenir" }), m.deps, chemin);
    expect(r).toMatchObject({ ok: true });
    expect(r.ok && r.message).toContain("Aucune présentation n'était liée à cet appel");
    expect(m.ecritures[0]!.data["controle"]).toBe("non_retenue");
    expect(dechiffrerParole(m.ecritures[0]!.data["controleMotif"] as string)).toContain(
      "Clôture (non retenu) : ",
    );
  });

  it("la date d'ouverture, écrasée par la clôture, reste dans la trace (dates, codes, identifiants)", async () => {
    const m = monter(enExamen());
    await cloreExamen(cloture(), m.deps, chemin);
    expect(m.traces[0]).toMatchObject({
      action: "demande.appel_examen_clos",
      details: {
        demandeId: D,
        ligneId: L1,
        decision: "maintenir",
        controle: "coherent",
        ouvertLe: OUVERT_LE.toISOString(),
        closLe: MAINTENANT.toISOString(),
      },
    });
    expect(JSON.stringify(m.traces)).not.toMatch(/Vérifié|reconnaît/);
  });

  it("le pire texte (deux motifs au maximum, étiquettes comprises) tient dans les 500 caractères chiffrés", () => {
    const pire =
      "Ouverture : " +
      "o".repeat(MOTIF_EXAMEN_MAX) +
      "\nClôture (non retenu) : " +
      "c".repeat(MOTIF_EXAMEN_MAX);
    expect(pire.length).toBeLessThanOrEqual(MAX_CONTROLE_MOTIF);
    expect(() => preparerParoleAppel("controleMotif", pire)).not.toThrow();
  });

  it.each([
    ["rôle de la session autre", { role: "admin" }, "acces_refuse"],
    ["rôle changé en base", { roleBase: "editor" }, "acces_refuse"],
    ["compte suspendu", { statutBase: "suspended" }, "acces_refuse"],
    ["interrupteur éteint", { interrupteur: false }, "interrupteur_eteint"],
    ["ligne absente", { ligne: false }, "introuvable"],
    ["jamais ouvert", { controle: "coherent", controleAt: null }, "introuvable"],
    ["déjà non retenue", { controle: "non_retenue", controleAt: OUVERT_LE }, "deja_clos"],
    ["déjà maintenue", { controle: "coherent", controleAt: OUVERT_LE }, "deja_clos"],
    ["remplacée par une correction", enExamen({ remplacee: true }), "conflit"],
    ["dernière ligne changée", enExamen({ derniere: L2 }), "conflit"],
    ["écriture perdue", enExamen({ comptes: 0 }), "deja_clos"],
  ] as [string, Opts, string][])("refus : %s → %s", async (_n, o, code) => {
    const m = monter(o);
    const r = await cloreExamen(cloture(), m.deps, chemin);
    expect(r).toMatchObject({ ok: false, code });
    expect(m.traces).toEqual([]);
    expect(m.revalider).not.toHaveBeenCalled();
  });

  it.each([
    ["motif court", { motif: "trop court" }, "motif_court"],
    ["décision inconnue", { decision: "auto" }, "saisie_invalide"],
    ["décision absente", { decision: undefined }, "saisie_invalide"],
  ] as [string, Record<string, unknown>, string][])(
    "validation : %s → %s",
    async (_n, extra, code) => {
      const m = monter(enExamen());
      expect(await cloreExamen(cloture(extra), m.deps, chemin)).toMatchObject({ ok: false, code });
      expect(m.ecritures).toEqual([]);
    },
  );
});

describe("délai de 15 jours, heure de Paris", () => {
  it("ouvert le 5 janvier, décision avant le 20 janvier", () => {
    const d = new Date("2027-01-05T09:00:00Z");
    expect(texteDelaiExamen(d)).toBe("Examen ouvert le 5 janvier, décision avant le 20 janvier.");
    expect(jourLimiteExamen(d)).toBe("2027-01-20");
  });
  it("le jour de Paris compte : 23 h 30 UTC le 4 janvier est déjà le 5 à Paris", () => {
    expect(texteDelaiExamen(new Date("2027-01-04T23:30:00Z"))).toBe(
      "Examen ouvert le 5 janvier, décision avant le 20 janvier.",
    );
  });
  it("date dépassée dès le jour limite, pas avant", () => {
    const d = new Date("2027-01-05T09:00:00Z");
    expect(delaiDepasse(d, new Date("2027-01-19T22:00:00Z"))).toBe(false); // 19 janvier, 23 h à Paris
    expect(delaiDepasse(d, new Date("2027-01-19T23:30:00Z"))).toBe(true); // 20 janvier à Paris
    expect(delaiDepasse(d, new Date("2027-02-01T09:00:00Z"))).toBe(true);
  });
});

describe("courrier à l'apporteur après une clôture « non retenu »", () => {
  const courrier = () => vi.fn(async () => "envoye" as const);

  it("défavorable → un courrier, APRÈS la transaction, avec les faits seuls (jamais le motif interne)", async () => {
    const m = monter(enExamen());
    const envoi = courrier();
    let apresTransaction = false;
    const base = m.deps.db.$transaction;
    m.deps.db.$transaction = (async (fn: never, o: never) => {
      const r = await (base as never as (f: never, o: never) => Promise<unknown>)(fn, o);
      apresTransaction = true;
      return r;
    }) as never;
    envoi.mockImplementation((async () => {
      expect(apresTransaction).toBe(true);
      return "envoye";
    }) as never);
    const r = await cloreExamen(
      cloture({ decision: "ne_pas_retenir", motif: "Motif interne confidentiel ici" }),
      { ...m.deps, courrierNonRetenu: envoi },
      chemin,
    );
    expect(r).toMatchObject({ ok: true });
    expect(envoi).toHaveBeenCalledTimes(1);
    expect(envoi).toHaveBeenCalledWith({ demandeId: D, ligneId: L1, faits: FAITS });
    expect(JSON.stringify(envoi.mock.calls)).not.toContain("Motif interne");
    // Les faits sont gardés chiffrés dans la transaction (rejeu possible), jamais en clair.
    expect(m.traceesTx).toHaveLength(1);
    expect(m.traceesTx[0]).toMatchObject({ action: "demande.appel_examen_courrier" });
    expect(JSON.stringify(m.traceesTx)).not.toContain("ne correspond à aucun");
  });

  it("favorable → aucun courrier, aucune trace de faits, faits non exigés", async () => {
    const m = monter(enExamen());
    const envoi = courrier();
    const r = await cloreExamen(
      cloture({ faits: null }),
      { ...m.deps, courrierNonRetenu: envoi },
      chemin,
    );
    expect(r).toMatchObject({ ok: true });
    expect(envoi).not.toHaveBeenCalled();
    expect(m.traceesTx).toHaveLength(0);
  });

  it.each([null, "", "   ", "trop court"])(
    "faits %j → clôture refusée, rien n'est écrit",
    async (faits) => {
      const m = monter(enExamen());
      const envoi = courrier();
      const r = await cloreExamen(
        cloture({ decision: "ne_pas_retenir", faits }),
        { ...m.deps, courrierNonRetenu: envoi },
        chemin,
      );
      expect(r).toMatchObject({ ok: false, code: "faits_manquants" });
      expect(m.deps.db.$transaction).not.toHaveBeenCalled();
      expect(envoi).not.toHaveBeenCalled();
    },
  );

  it("échec du courrier → clôture gardée, équipe prévenue, message honnête ; le rejeu est dans le module d'envoi", async () => {
    const m = monter(enExamen());
    const alerte = vi.fn(async () => true);
    const r = await cloreExamen(
      cloture({ decision: "ne_pas_retenir" }),
      {
        ...m.deps,
        courrierNonRetenu: vi.fn(async () => "echec" as const),
        alerterCourrierNonParti: alerte,
      },
      chemin,
    );
    expect(r).toMatchObject({ ok: true, courrierNonParti: true });
    expect((r as { message: string }).message).toContain("n'est pas parti");
    expect(alerte).toHaveBeenCalledWith(D, L1);
    expect(m.traceesTx).toHaveLength(1);
  });
});

describe("décision « maintenir » communiquée à l'apporteur", () => {
  it("maintenir → un seul appel, avec la ligne examinée, APRÈS la transaction", async () => {
    const m = monter(enExamen());
    let apresTransaction = false;
    const base = m.deps.db.$transaction;
    m.deps.db.$transaction = (async (fn: never, o: never) => {
      const r = await (base as never as (f: never, o: never) => Promise<unknown>)(fn, o);
      apresTransaction = true;
      return r;
    }) as never;
    const decision = vi.fn(async () => {
      expect(apresTransaction).toBe(true);
      return "mis-en-file";
    });
    const r = await cloreExamen(cloture(), { ...m.deps, decisionMaintenue: decision }, chemin);
    expect(r).toMatchObject({ ok: true });
    expect(decision).toHaveBeenCalledTimes(1);
    expect(decision).toHaveBeenCalledWith({ demandeId: D, ligneId: L1 });
  });

  it("ne pas retenir, ou clôture refusée → jamais appelée", async () => {
    const decision = vi.fn(async () => "mis-en-file");
    const m = monter(enExamen());
    const r = await cloreExamen(
      cloture({ decision: "ne_pas_retenir" }),
      { ...m.deps, decisionMaintenue: decision },
      chemin,
    );
    expect(r).toMatchObject({ ok: true });
    const clos = monter();
    const refuse = await cloreExamen(
      cloture(),
      { ...clos.deps, decisionMaintenue: decision },
      chemin,
    );
    expect(refuse).toMatchObject({ ok: false });
    expect(decision).not.toHaveBeenCalled();
  });

  it("une erreur de l'envoi laisse la clôture réussie", async () => {
    const m = monter(enExamen());
    const decision = vi.fn(async () => {
      throw new Error("file muette");
    });
    const r = await cloreExamen(cloture(), { ...m.deps, decisionMaintenue: decision }, chemin);
    expect(decision).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ ok: true, message: "Appel maintenu." });
    expect(m.revalider).toHaveBeenCalledTimes(1);
  });
});
