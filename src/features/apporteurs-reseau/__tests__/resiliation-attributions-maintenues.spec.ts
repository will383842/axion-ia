import { beforeEach, describe, expect, it, vi } from "vitest";

// Fin de contrat : quelles réservations et attributions se poursuivent jusqu'à leur terme ? Table complète
// (version du contrat en vigueur × qui résilie × fondement), puis la prise d'effet sur une base en mémoire.

type Ligne = Record<string, unknown>;
const db = vi.hoisted(() => ({
  apporteur: {} as Record<string, unknown>,
  ligne: null as Record<string, unknown> | null,
  avenants: [] as Record<string, unknown>[],
  pres: [] as Record<string, unknown>[],
  res: [] as Record<string, unknown>[],
  journal: [] as Record<string, unknown>[],
  rebonds: [] as string[],
  tableResiliationAbsente: false,
  alertes: [] as string[],
  clesAlertes: [] as string[],
  messagesAlertes: [] as string[],
}));

vi.mock("../envois", () => ({ envoyer: vi.fn(async () => "envoye") }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../retrait", () => ({ argentEnJeu: vi.fn(async () => false) }));
vi.mock("../page-equipe-retrait", () => ({ retirerPageEquipeDeLApporteur: vi.fn(async () => 0) }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("../alerte-interne", () => ({
  alerteInterne: vi.fn(async (a: { code: string; jobId: string; message: string }) => {
    db.alertes.push(a.code);
    db.clesAlertes.push(a.jobId);
    db.messagesAlertes.push(a.message);
    return true;
  }),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    apporteurReseau: {
      findUnique: vi.fn(async () => ({ ...db.apporteur })),
      updateMany: vi.fn(async (a: { where: Ligne; data: Ligne }) => {
        if (db.apporteur.statut !== a.where.statut) return { count: 0 };
        db.apporteur.statut = a.data.statut;
        db.apporteur.resilieAt = a.data.resilieAt;
        return { count: 1 };
      }),
    },
    apporteurResiliation: {
      findUnique: vi.fn(async () => {
        if (db.tableResiliationAbsente)
          throw Object.assign(new Error("absente"), { code: "P2021" });
        return db.ligne;
      }),
      findMany: vi.fn(async () => (db.ligne && !db.ligne.executeeAt ? [db.ligne] : [])),
      updateMany: vi.fn(async (a: { data: Ligne }) => {
        if (db.ligne) Object.assign(db.ligne, a.data);
        return { count: 1 };
      }),
    },
    apporteurAvenant: { findMany: vi.fn(async () => db.avenants) },
    presentationEntreprise: {
      findMany: vi.fn(async (a: { where: { statut: string | { in: string[] } } }) => {
        const s = a.where.statut;
        return db.pres
          .filter((p) => (typeof s === "string" ? p.statut === s : s.in.includes(String(p.statut))))
          .map((p) => ({ ...p }));
      }),
      findUnique: vi.fn(async (a: { where: { id: string } }) =>
        db.pres.find((p) => p.id === a.where.id),
      ),
      updateMany: vi.fn(async (a: { where: { id: string; statut: string }; data: Ligne }) => {
        const p = db.pres.find((x) => x.id === a.where.id && x.statut === a.where.statut);
        if (p) Object.assign(p, a.data);
        return { count: p ? 1 : 0 };
      }),
      update: vi.fn(async (a: { where: { id: string }; data: Ligne }) =>
        Object.assign(
          db.pres.find((p) => p.id === a.where.id)!,
          a.data,
        ),
      ),
    },
    presentationReservation: {
      findMany: vi.fn(async () => db.res.map((r) => ({ ...r }))),
      updateMany: vi.fn(async (a: { where: { presentationId: string }; data: Ligne }) => {
        Object.assign(
          db.res.find((r) => r.presentationId === a.where.presentationId)!,
          a.data,
        );
        return { count: 1 };
      }),
    },
    emailLog: { findMany: vi.fn(async () => db.rebonds.map((entityId) => ({ entityId }))) },
    teamMember: { findUnique: vi.fn(async () => null) },
    activityLog: {
      create: vi.fn(async (a: { data: Ligne }) => {
        db.journal.push(a.data);
      }),
    },
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});

import {
  executerResiliation,
  executerResiliationsEchues,
  lireAttributionsMaintenues,
  sortDesAttributions,
} from "../resiliation";
import { envoyer } from "../envois";

const RECUE = new Date("2027-02-20T10:00:00Z");
const EFFET = new Date("2027-03-14T23:00:00Z"); // 15 mars, 00 h à Paris
const TERME = new Date("2027-08-05T10:00:00Z");
const TERME_RESA = new Date("2027-04-20T21:59:59.999Z");
const avenant = (versionCible: string, enregistreAt: string) => ({
  apporteurId: "APP1",
  statut: "enregistre",
  versionCible,
  enregistreAt: new Date(enregistreAt),
});
const SOCIETE = { initiative: "societe", fondement: "11.1" };

beforeEach(() => {
  db.apporteur = {
    id: "APP1",
    statut: "signe",
    prenom: "Test",
    email: "test@example.test",
    versionLien: 1,
    signatureApporteur: { version: "2.11" },
  };
  db.ligne = { apporteurId: "APP1", effetLe: EFFET, executeeAt: null, ...SOCIETE };
  db.avenants = [];
  db.pres = [
    { id: "R", statut: "reservee", protegeeJusquAt: null, recueAt: RECUE },
    { id: "C", statut: "confirmee", protegeeJusquAt: TERME, recueAt: RECUE },
  ];
  db.res = [{ presentationId: "R", regle: "reservation", reserveeJusquAt: TERME_RESA }];
  db.journal = [];
  db.alertes = [];
  db.clesAlertes = [];
  db.messagesAlertes = [];
  db.tableResiliationAbsente = false;
  db.rebonds = [];
});

const N1 = avenant("2.8", "2026-12-20T10:00:00Z");
const N2 = avenant("2.11", "2027-01-10T10:00:00Z");
const N3 = avenant("2.12", "2027-01-10T10:00:00Z");
const SITUATIONS: Array<[string, unknown, unknown[], boolean]> = [
  ["2.5", { version: "2.5" }, [], false],
  ["2.6", { version: "2.6" }, [], false],
  ["2.6 + n° 1", { version: "2.6" }, [N1], false],
  ["2.6 + n° 1 + n° 2", { version: "2.6" }, [N1, N2], true],
  ["2.8", { version: "2.8" }, [], false],
  ["2.8 + n° 2", { version: "2.8" }, [N2], true],
  ["2.9", { version: "2.9" }, [], false],
  ["2.9 + n° 2", { version: "2.9" }, [N2], true],
  ["2.10", { version: "2.10" }, [], false],
  ["2.11", { version: "2.11" }, [], true],
  ["2.11 + n° 3", { version: "2.11" }, [N3], true],
  ["2.12", { version: "2.12" }, [], true],
  // Un avenant enregistré le jour de l'effet, ou après, n'était pas en vigueur à la fin du contrat.
  [
    "2.9 + n° 2 le jour de l'effet",
    { version: "2.9" },
    [avenant("2.11", "2027-03-15T09:00:00Z")],
    false,
  ],
  ["2.9 + n° 2 la veille", { version: "2.9" }, [avenant("2.11", "2027-03-14T09:00:00Z")], true],
  ["2.9 + n° 2 seulement accepté", { version: "2.9" }, [{ ...N2, statut: "accepte" }], false],
];

describe("table : version × qui résilie × fondement", () => {
  for (const [nom, signature, avenants, porte] of SITUATIONS) {
    it.each([
      ["societe", "11.1", porte ? "maintenues" : "terminees"],
      ["apporteur", "11.1", "terminees"],
      ["societe", "11.2", "terminees"],
      ["societe", "12.5", "terminees"],
    ])(`${nom} · %s · %s → %s`, (initiative, fondement, attendu) => {
      expect(
        sortDesAttributions({
          resiliation: { initiative, fondement },
          signature,
          avenants,
          effetLe: EFFET,
        }),
      ).toBe(attendu);
    });
  }

  it("qui résilie est inconnu : sans effet avant la 2.11, indéterminé à partir de la 2.11", () => {
    const sort = (version: string, resiliation: { initiative: string; fondement: string } | null) =>
      sortDesAttributions({ resiliation, signature: { version }, avenants: [], effetLe: EFFET });
    expect(sort("2.9", null)).toBe("terminees");
    expect(sort("2.11", null)).toBe("indetermine");
    expect(sort("2.11", { initiative: "?", fondement: "11.1" })).toBe("indetermine");
    expect(sort("2.11", { initiative: "societe", fondement: "?" })).toBe("indetermine");
  });

  it.each([[null], [{}], [{ version: "" }], [{ version: "abc" }]])(
    "version illisible (%j) : indéterminé si la Société résilie avec préavis, terminé sinon",
    (signature) => {
      const sort = (initiative: string, fondement: string) =>
        sortDesAttributions({
          resiliation: { initiative, fondement },
          signature,
          avenants: [],
          effetLe: EFFET,
        });
      expect(sort("societe", "11.1")).toBe("indetermine");
      expect(sort("apporteur", "11.1")).toBe("terminees");
      expect(sort("societe", "11.2")).toBe("terminees");
    },
  );
});

describe("prise d'effet", () => {
  const coupe = () => {
    expect(db.pres).toEqual([
      { id: "R", statut: "terminee", protegeeJusquAt: null, recueAt: RECUE },
      { id: "C", statut: "terminee", protegeeJusquAt: EFFET, recueAt: RECUE },
    ]);
    expect(db.res[0]!.reserveeJusquAt).toEqual(EFFET);
    expect(db.journal[0]!.changes).toEqual({
      effetLe: EFFET.toISOString(),
      attributionsTerminees: 2,
    });
  };

  it("maintenues : ni statut ni terme ne changent, le contrat est bien résilié", async () => {
    const r = await executerResiliation("APP1", EFFET, EFFET);
    expect(r).toMatchObject({ ok: true, message: expect.stringContaining("2 réservation(s) ou") });
    expect(db.apporteur).toMatchObject({ statut: "resilie", resilieAt: EFFET });
    expect(db.pres).toEqual([
      { id: "R", statut: "reservee", protegeeJusquAt: null, recueAt: RECUE },
      { id: "C", statut: "confirmee", protegeeJusquAt: TERME, recueAt: RECUE },
    ]);
    expect(db.res[0]!.reserveeJusquAt).toEqual(TERME_RESA);
    expect(db.journal[0]!.changes).toEqual({
      effetLe: EFFET.toISOString(),
      attributionsTerminees: 0,
      attributionsMaintenues: 2,
    });
    expect(await lireAttributionsMaintenues("APP1")).toBe(true);
  });

  it.each([
    ["l'apporteur résilie", { initiative: "apporteur", fondement: "11.1" }, "2.11"],
    ["manquement", { initiative: "societe", fondement: "11.2" }, "2.11"],
    ["troisième fondement", { initiative: "societe", fondement: "12.5" }, "2.11"],
    ["2.9 sans avenant", SOCIETE, "2.9"],
    ["2.6", SOCIETE, "2.6"],
  ])("%s : terminées, exactement comme avant", async (_nom, ligne, version) => {
    Object.assign(db.ligne!, ligne);
    db.apporteur.signatureApporteur = { version };
    expect(await executerResiliation("APP1", EFFET, EFFET)).toEqual({
      ok: true,
      message:
        "Contrat résilié : 2 attribution(s) terminée(s), lien de l'espace révoqué, rappels coupés. Les commissions acquises restent à verser : elles sont facturées comme les autres.",
    });
    coupe();
    expect(await lireAttributionsMaintenues("APP1")).toBe(false);
  });

  it("donnée manquante : rien n'est écrit, la ligne reste à reprendre, l'équipe est alertée", async () => {
    db.apporteur.signatureApporteur = null;
    const avant = structuredClone([db.pres, db.res]);
    await executerResiliationsEchues(EFFET);
    expect(db.apporteur.statut).toBe("signe");
    expect([db.pres, db.res]).toEqual(avant);
    expect(db.ligne!.executeeAt).toBeNull();
    expect(db.journal).toHaveLength(0);
    expect(db.alertes).toEqual(["apporteur_resiliation_a_verifier"]);
    // Donnée complétée : le passage suivant exécute.
    db.apporteur.signatureApporteur = { version: "2.11" };
    await executerResiliationsEchues(EFFET);
    expect(db.apporteur.statut).toBe("resilie");
    expect(db.ligne!.executeeAt).toEqual(EFFET);
    expect(db.pres.map((p) => p.statut)).toEqual(["reservee", "confirmee"]);
  });

  it("donnée manquante : même clé d'alerte dans le mois, un rappel le mois suivant (mois de Paris)", async () => {
    db.apporteur.signatureApporteur = null;
    await executerResiliationsEchues(new Date("2027-03-15T07:00:00Z"));
    await executerResiliationsEchues(new Date("2027-03-31T21:30:00Z"));
    await executerResiliationsEchues(new Date("2027-03-31T22:30:00Z")); // 1er avril à Paris
    expect(db.clesAlertes).toEqual([
      "apporteur-resiliation-a-verifier-APP1-2027-03",
      "apporteur-resiliation-a-verifier-APP1-2027-03",
      "apporteur-resiliation-a-verifier-APP1-2027-04",
    ]);
    expect(db.messagesAlertes[0]).toContain("le contrat reste ouvert, déclarations comprises");
    expect(db.messagesAlertes[0]).toContain("Signalez-le à l'équipe technique");
    expect(db.messagesAlertes[0]).not.toContain("complétez le dossier");
  });

  it("table des résiliations absente : refusée en 2.11, inchangée en 2.9", async () => {
    db.tableResiliationAbsente = true;
    expect(await executerResiliation("APP1", EFFET, EFFET)).toMatchObject({ ok: false });
    expect(db.apporteur.statut).toBe("signe");
    db.apporteur.signatureApporteur = { version: "2.9" };
    expect(await executerResiliation("APP1", EFFET, EFFET)).toMatchObject({ ok: true });
    coupe();
  });

  it("maintenues : une déclaration reçue après la fin du contrat se termine quand même", async () => {
    db.pres.push({
      id: "T",
      statut: "reservee",
      protegeeJusquAt: null,
      recueAt: new Date(EFFET.getTime() + 3 * 3_600_000),
    });
    await executerResiliation("APP1", EFFET, new Date(EFFET.getTime() + 9 * 3_600_000));
    expect(db.pres.map((p) => p.statut)).toEqual(["reservee", "confirmee", "terminee"]);
    expect(db.journal[0]!.changes).toMatchObject({
      attributionsTerminees: 1,
      attributionsMaintenues: 2,
    });
  });

  it.each(["propose", "accepte", "decline", "retire"])(
    "2.9, avenant n° 2 « %s » et notifié avant la résiliation : maintenues ; notifié après : terminées",
    async (statut) => {
      db.apporteur.signatureApporteur = { version: "2.9" };
      db.ligne!.notifieeLe = new Date("2027-02-12T09:00:00Z");
      const n2 = { statut, versionCible: "2.11", enregistreAt: null };
      db.avenants = [{ ...n2, proposeAt: new Date("2027-01-05T10:00:00Z") }];
      await executerResiliation("APP1", EFFET, EFFET);
      expect(db.pres.map((p) => p.statut)).toEqual(["reservee", "confirmee"]);
      expect(await lireAttributionsMaintenues("APP1")).toBe(true);
      db.avenants = [{ ...n2, proposeAt: new Date("2027-02-13T10:00:00Z") }];
      expect(await lireAttributionsMaintenues("APP1")).toBe(false);
    },
  );
});

describe("e-mail de prise d'effet : la phrase suit le CONTRAT", () => {
  const charge = async () => {
    vi.mocked(envoyer).mockClear();
    await executerResiliation("APP1", EFFET, EFFET);
    return vi.mocked(envoyer).mock.calls[0]![0].payload as Record<string, unknown>;
  };

  it("2.11 : la charge le dit", async () => {
    const c = await charge();
    expect(c.reservationsMaintenues).toBe(true);
    expect(c).not.toHaveProperty("maintienParEngagement");
  });

  it("2.9 : champ absent", async () => {
    db.apporteur.signatureApporteur = { version: "2.9" };
    expect(await charge()).not.toHaveProperty("reservationsMaintenues");
  });

  it("2.9, avenant n° 2 refusé : maintenues, et la charge dit que c'est par engagement", async () => {
    db.apporteur.signatureApporteur = { version: "2.9" };
    db.ligne!.notifieeLe = new Date("2027-02-12T09:00:00Z");
    db.avenants = [
      { statut: "decline", versionCible: "2.11", proposeAt: new Date("2027-01-05T10:00:00Z") },
    ];
    expect(await charge()).toMatchObject({
      reservationsMaintenues: true,
      maintienParEngagement: true,
    });
    expect(db.pres.map((p) => p.statut)).toEqual(["reservee", "confirmee"]);
  });
});

describe("silence tombé avant la fin, pas encore écrit (contrats d'avant la 2.8, art. 3.2 et 12.3)", () => {
  const JOUR = 86_400_000;
  /** Une seule entreprise, jamais contactée, dont le silence tombe à `silence`. */
  const attente = (silence: Date) => {
    db.pres = [
      {
        id: "S",
        statut: "reservee",
        protegeeJusquAt: null,
        contactEnvoyeAt: null,
        recueAt: new Date(silence.getTime() - 60 * JOUR),
      },
    ];
    db.res = [];
  };
  const finir = async (version: string) => {
    Object.assign(db.ligne!, { initiative: "apporteur", fondement: "11.1" });
    db.apporteur.signatureApporteur = { version };
    expect(await executerResiliation("APP1", EFFET, EFFET)).toMatchObject({ ok: true });
    expect(db.alertes).toEqual([]);
    return db.pres[0]!;
  };
  const SANS_DROIT = { statut: "terminee", protegeeJusquAt: null };

  it.each(["2.3", "2.4", "2.5", "2.6"])("%s : le droit reste, coupé à la fin", async (version) => {
    attente(EFFET);
    expect(await finir(version)).toMatchObject({
      statut: "terminee",
      confirmeeAt: EFFET,
      confirmationTacite: true,
      protegeeJusquAt: EFFET,
    });
  });

  it("une milliseconde après la fin, ou contact revenu en erreur : aucun droit", async () => {
    attente(new Date(EFFET.getTime() + 1));
    const tardive = await finir("2.6");
    expect(tardive).toMatchObject(SANS_DROIT);
    expect(tardive).not.toHaveProperty("confirmeeAt");

    db.apporteur.statut = "signe";
    attente(new Date(EFFET.getTime() - JOUR));
    db.rebonds = ["S"];
    const rebondie = await finir("2.6");
    expect(rebondie).toMatchObject(SANS_DROIT);
    expect(rebondie).not.toHaveProperty("confirmeeAt");
  });

  it.each(["2.8", "2.9", "2.11", "2.13"])("%s : rien ne change", async (version) => {
    attente(new Date(EFFET.getTime() - JOUR));
    const p = await finir(version);
    expect(p).toMatchObject(SANS_DROIT);
    expect(p).not.toHaveProperty("confirmeeAt");
  });

  it("une ligne de réservation l'emporte sur le silence, même sous un ancien contrat", async () => {
    attente(new Date(EFFET.getTime() - JOUR));
    db.res = [{ presentationId: "S", regle: "rendez_vous", reserveeJusquAt: TERME_RESA }];
    const p = await finir("2.6");
    expect(p).toMatchObject(SANS_DROIT);
    expect(p).not.toHaveProperty("confirmeeAt");
  });
});
