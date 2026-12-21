/* eslint-disable @typescript-eslint/no-explicit-any -- doubles de base en mémoire */
import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot 6 — « il a eu lieu » : le dirigeant valide, rien n'est automatique. Base simulée en mémoire ;
// la transaction est SÉRIALISÉE par un verrou (ce que fait l'isolation Serializable : une seule
// validation à la fois sur la même donnée, la seconde voit le résultat de la première).

type Ligne = Record<string, any>;
const { bd, tx } = vi.hoisted(() => {
  const bd = {
    presentations: [] as Ligne[],
    reservations: [] as Ligne[],
    etablissements: [] as Ligne[],
    retraits: [] as Ligne[],
    propositions: [] as Ligne[],
    events: [] as Ligne[],
    rencontres: [] as Ligne[],
    journal: [] as Ligne[],
    annonces: [] as string[],
    ecartements: [] as Ligne[],
    alertes: [] as Ligne[],
    prises: [] as Ligne[],
    avenants: [] as Ligne[],
    conflit: false,
    /** Appelée au début de la première écriture conditionnelle : simule une écriture concurrente. */
    avantEcriture: null as null | (() => void),
    /** Appelée au début de la première écriture sur une proposition. */
    avantEcritureProposition: null as null | (() => void),
    /** Options passées à chaque `$transaction` (isolation). */
    optionsTx: [] as unknown[],
    verrou: Promise.resolve() as Promise<unknown>,
  };
  function correspond(l: Ligne, where: Ligne): boolean {
    return Object.entries(where).every(([k, v]) => {
      if (k === "OR") return (v as Ligne[]).some((w) => correspond(l, w));
      if (v === null) return l[k] == null;
      if (v && typeof v === "object" && !(v instanceof Date)) {
        if ("in" in v) return v.in.includes(l[k]);
        if ("not" in v) return v.not === null ? l[k] != null : l[k] !== v.not;
        if ("gt" in v) return l[k] instanceof Date && l[k].getTime() > v.gt.getTime();
        return true;
      }
      return l[k] === v;
    });
  }

  const tx = {
    presentationEntreprise: {
      findUnique: async ({ where }: any) => {
        const p = bd.presentations.find((x) => x.id === where.id);
        return p ? { ...p } : null;
      },
      findMany: async ({ where }: any) => bd.presentations.filter((p) => correspond(p, where)),
      updateMany: async ({ where, data }: any) => {
        const l = bd.presentations.filter((p) => correspond(p, where));
        l.forEach((p) => Object.assign(p, data));
        return { count: l.length };
      },
    },
    presentationReservation: {
      findUnique: async ({ where }: any) =>
        bd.reservations.find((r) => r.presentationId === where.presentationId) ?? null,
      findMany: async ({ where }: any) => bd.reservations.filter((r) => correspond(r, where)),
      updateMany: async ({ where, data }: any) => {
        bd.avantEcriture?.();
        bd.avantEcriture = null;
        const l = bd.reservations.filter((r) => correspond(r, where));
        l.forEach((r) => Object.assign(r, data));
        return { count: l.length };
      },
    },
    apporteurReseauRetrait: {
      findFirst: async ({ where }: any) =>
        bd.retraits.find(
          (r) => r.apporteurId === where.apporteurId && (where.remisLe !== null || !r.remisLe),
        ) ?? null,
    },
    apporteurAvenant: {
      findMany: async ({ where }: any) => bd.avenants.filter((a) => correspond(a, where)),
    },
    presentationEtablissement: { findMany: async () => bd.etablissements },
    priseEnChargeSociete: { findMany: async () => bd.prises },
    activityLog: {
      // Comme Postgres : `admin_user_id` est un UUID, une autre chaîne est refusée.
      create: async ({ data }: any) => {
        const id = data.adminUserId;
        if (
          id !== null &&
          id !== undefined &&
          data.action === "presentation.validee_par_rendez_vous" &&
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
        )
          throw new Error(`invalid input syntax for type uuid: "${id}"`);
        bd.journal.push(data);
      },
    },
    calendlyEvent: {
      findUnique: async ({ where }: any) => bd.events.find((x) => x.id === where.id) ?? null,
    },
    rencontre: {
      findUnique: async ({ where }: any) => bd.rencontres.find((x) => x.id === where.id) ?? null,
    },
    propositionRendezVousPresentation: {
      findUnique: async ({ where }: any) => bd.propositions.find((p) => p.id === where.id) ?? null,
      findMany: async ({ where }: any) => bd.propositions.filter((p) => correspond(p, where)),
      updateMany: async ({ where, data }: any) => {
        bd.avantEcritureProposition?.();
        bd.avantEcritureProposition = null;
        const l = bd.propositions.filter((p) => correspond(p, where));
        l.forEach((p) => Object.assign(p, data));
        return { count: l.length };
      },
    },
  };

  return { bd, tx };
});

vi.mock("../attribution-annonce", () => ({
  annoncerAttribution: async (id: string) => {
    if (bd.annonces.includes(id)) return false; // « une fois par jobId »
    bd.annonces.push(id);
    return true;
  },
}));

vi.mock("../ecart-annonce", () => ({
  annoncerPropositionEcarte: async (presentationId: string, motif: string) => {
    bd.ecartements.push({ presentationId, motif });
    return true;
  },
}));

vi.mock("../alerte-interne", () => ({
  alerteInterne: async (a: Ligne) => {
    bd.alertes.push(a);
    return true;
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    ...tx,
    $transaction: async (fn: (t: typeof tx) => Promise<unknown>, options?: unknown) => {
      bd.optionsTx.push(options);
      const precedent = bd.verrou;
      let fin!: () => void;
      bd.verrou = new Promise<void>((r) => (fin = r));
      await precedent;
      // Écritures annulées si la transaction échoue : on travaille sur une copie.
      const copie = JSON.stringify([
        bd.presentations,
        bd.reservations,
        bd.journal,
        bd.propositions,
      ]);
      try {
        if (bd.conflit) throw Object.assign(new Error("conflit"), { code: "P2034" });
        return await fn(tx);
      } catch (err) {
        const [p, r, j, pr] = JSON.parse(copie, (_k, v) =>
          typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v) ? new Date(v) : v,
        );
        bd.presentations.splice(0, bd.presentations.length, ...p);
        bd.reservations.splice(0, bd.reservations.length, ...r);
        bd.journal.splice(0, bd.journal.length, ...j);
        bd.propositions.splice(0, bd.propositions.length, ...pr);
        throw err;
      } finally {
        fin();
      }
    },
  },
}));

vi.mock("../contrat-v2", async (orig) => ({
  ...(await orig<typeof import("../contrat-v2")>()),
  CONTRAT_VERSION: "2.11",
}));

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { lireIdsEnGrace } from "../reservation-presentation";
import { MESSAGE_AUTRE_APPORTEUR, validerParRendezVous } from "../validation-rendez-vous";

const SAISIE = new Date("2026-11-01T10:00:00Z");
const MAINTENANT = new Date("2026-11-20T10:00:00Z");
const PRIS = new Date("2026-11-05T10:00:00Z");
const DEBUT_RDV = new Date("2026-12-15T10:00:00Z"); // dans le futur : pas « tenu »
const A1 = "00000000-0000-4000-8000-0000000000a1";

function entreprise(o: Ligne = {}, regle = "reservation", signature: Ligne = { version: "2.11" }) {
  bd.presentations.push({
    id: "p1",
    apporteurId: A1,
    siren: "732829320",
    statut: "reservee",
    recueAt: SAISIE,
    protegeeJusquAt: null,
    apporteur: { statut: "signe", signatureApporteur: signature },
    ...o,
  });
  bd.reservations.push({
    presentationId: "p1",
    regle,
    reserveeJusquAt: new Date(SAISIE.getTime() + 60 * 86_400_000),
    echueAt: null,
    valideeAt: null,
    rendezVousPrisAt: null,
  });
}

function rendezVous(statut = "scheduled", prisAt = PRIS, id = "ev1") {
  bd.events.push({ id, status: statut, startTime: DEBUT_RDV, capturedAt: prisAt, rencontre: null });
  bd.propositions.push({
    id: `pr-${id}`,
    presentationId: "p1",
    rendezVousCle: `calendly:${id}`,
    prisAt,
    rendezVousAt: DEBUT_RDV,
    ecarteeAt: null,
    retenueAt: null,
  });
}

const saisie = (id = "ev1", prisAt = PRIS, o: Ligne = {}) => ({
  presentationId: "p1",
  rendezVousCle: `calendly:${id}`,
  propositionId: `pr-${id}`,
  prisAt,
  tenuAt: DEBUT_RDV,
  source: "calendly" as const,
  acteurId: "systeme:reservation",
  ...o,
});

beforeEach(() => {
  vi.stubEnv("APPORTEURS_VALIDATION_RDV", "true");
  vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
  for (const k of [
    "presentations",
    "reservations",
    "etablissements",
    "retraits",
    "propositions",
    "events",
    "rencontres",
    "journal",
    "annonces",
    "ecartements",
    "alertes",
    "avenants",
    "prises",
  ] as const)
    bd[k].length = 0;
  bd.conflit = false;
  bd.avantEcriture = null;
  bd.avantEcritureProposition = null;
  bd.optionsTx.length = 0;
  bd.verrou = Promise.resolve();
});

describe("2.11 AVEC réservation : elle suffit", () => {
  it("rendez-vous réservé, pas encore tenu : validée, 6 mois à partir de la RÉSERVATION", async () => {
    entreprise();
    rendezVous();
    const r = await validerParRendezVous(saisie(), MAINTENANT);
    expect(r.ok).toBe(true);
    const p = bd.presentations[0]!;
    expect(p["statut"]).toBe("confirmee");
    expect(p["confirmeeAt"]).toEqual(PRIS);
    expect(p["protegeeJusquAt"]).toEqual(new Date("2027-05-05T10:00:00Z"));
    expect(bd.reservations[0]!["rendezVousPrisAt"]).toEqual(PRIS);
    expect(bd.reservations[0]!["valideeParId"]).toBe("systeme:reservation");
    expect(bd.annonces).toEqual(["p1"]);
  });

  it("rendez-vous ANNULÉ ensuite : reste validé (décision 1, Q2)", async () => {
    entreprise();
    rendezVous("canceled");
    expect((await validerParRendezVous(saisie(), MAINTENANT)).ok).toBe(true);
    expect(bd.presentations[0]!["statut"]).toBe("confirmee");
  });

  it("absence du client : validée", async () => {
    entreprise();
    rendezVous("no_show");
    expect((await validerParRendezVous(saisie(), MAINTENANT)).ok).toBe(true);
  });

  it("réservé le 59e jour pour le 80e : validée à la date de réservation, 6 mois depuis elle", async () => {
    entreprise();
    const j59 = new Date(SAISIE.getTime() + 58 * 86_400_000);
    rendezVous("scheduled", j59);
    expect((await validerParRendezVous(saisie("ev1", j59), MAINTENANT)).ok).toBe(true);
    expect(bd.presentations[0]!["protegeeJusquAt"]).toEqual(new Date("2027-06-29T10:00:00Z"));
  });

  it("réservation APRÈS le 60e jour : refusée", async () => {
    entreprise();
    const tard = new Date(SAISIE.getTime() + 62 * 86_400_000);
    rendezVous("scheduled", tard);
    const r = await validerParRendezVous(saisie("ev1", tard), MAINTENANT);
    expect(r.ok).toBe(false);
    expect(bd.presentations[0]!["statut"]).toBe("reservee");
  });

  it("réservation AVANT la déclaration : refusée (pris_avant_saisie)", async () => {
    entreprise();
    const avant = new Date("2026-10-30T10:00:00Z");
    rendezVous("scheduled", avant);
    expect((await validerParRendezVous(saisie("ev1", avant), MAINTENANT)).ok).toBe(false);
  });

  it("deux réservations : la plus ancienne PRISE passe en premier", async () => {
    entreprise();
    rendezVous("scheduled", new Date("2026-11-03T10:00:00Z"), "ev1");
    rendezVous("scheduled", new Date("2026-11-08T10:00:00Z"), "ev2");
    const r = await validerParRendezVous(
      saisie("ev2", new Date("2026-11-08T10:00:00Z")),
      MAINTENANT,
    );
    expect(r.ok).toBe(false);
    expect(
      (await validerParRendezVous(saisie("ev1", new Date("2026-11-03T10:00:00Z")), MAINTENANT)).ok,
    ).toBe(true);
    expect(bd.presentations[0]!["confirmeeAt"]).toEqual(new Date("2026-11-03T10:00:00Z"));
  });

  it("avenant n° 2 : réservation faite avant son effet = règle actuelle (non validée) ; après = validée", async () => {
    const avenants = [
      {
        apporteurId: A1,
        statut: "enregistre",
        enregistreAt: new Date("2026-09-01T10:00:00Z"),
        versionCible: "2.8",
      },
      {
        apporteurId: A1,
        statut: "enregistre",
        enregistreAt: new Date("2026-11-10T10:00:00Z"),
        versionCible: "2.11",
      },
    ];
    bd.avenants.push(...avenants);
    entreprise({}, "rendez_vous", { version: "2.9" });
    const avant = new Date("2026-11-05T10:00:00Z");
    rendezVous("canceled", avant, "ev1");
    const r1 = await validerParRendezVous(saisie("ev1", avant), MAINTENANT);
    expect(r1.ok).toBe(false); // annulé, réservé avant l'avenant : « pris, puis tenu »
    bd.propositions[0]!["ecarteeAt"] = MAINTENANT; // écartée : la plus ancienne ne passe plus en premier
    const apres = new Date("2026-11-12T10:00:00Z");
    rendezVous("canceled", apres, "ev2");
    const r2 = await validerParRendezVous(saisie("ev2", apres), MAINTENANT);
    expect(r2.ok).toBe(true);
  });
});

describe("2.11 SANS réservation : rien à valider", () => {
  it("aucune proposition : la validation automatique n'a rien à prendre", async () => {
    entreprise();
    const r = await validerParRendezVous(
      {
        presentationId: "p1",
        rendezVousCle: null,
        prisAt: PRIS,
        tenuAt: DEBUT_RDV,
        source: "saisie",
        acteurId: "admin-1",
        motif: "essai",
      },
      MAINTENANT,
    );
    // Saisie manuelle d'un rendez-vous (téléphone, sur place) : la réservation SUFFIT aussi (S14).
    expect(r.ok).toBe(true);
    expect(bd.presentations[0]!["confirmeeAt"]).toEqual(PRIS);
  });
});

describe("interrupteur 5b ÉTEINT = comportement actuel", () => {
  beforeEach(() => vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "false"));

  it("rendez-vous pas encore tenu : refusé, comme avant", async () => {
    entreprise({}, "rendez_vous", { version: "2.9" });
    rendezVous();
    const r = await validerParRendezVous(saisie(), MAINTENANT);
    expect(r.ok).toBe(false);
    expect(bd.presentations[0]!["statut"]).toBe("reservee");
  });

  it("rendez-vous annulé : refusé, comme avant (2.8 / 2.9 / 2.6 avec avenant)", async () => {
    entreprise({}, "rendez_vous", { version: "2.8" });
    rendezVous("canceled");
    expect((await validerParRendezVous(saisie(), MAINTENANT)).ok).toBe(false);
  });

  it("rendez-vous tenu : validé à la date de TENUE, protection depuis la tenue, comme avant", async () => {
    entreprise({}, "rendez_vous", { version: "2.9" });
    const tenu = new Date("2026-11-10T10:00:00Z");
    rendezVous();
    bd.events[0]!["startTime"] = tenu;
    const r = await validerParRendezVous(saisie("ev1", PRIS, { tenuAt: tenu }), MAINTENANT);
    expect(r.ok).toBe(true);
    expect(bd.presentations[0]!["confirmeeAt"]).toEqual(tenu);
    expect(bd.presentations[0]!["protegeeJusquAt"]).toEqual(new Date("2027-05-10T10:00:00Z"));
  });

  it("une ligne « reservation » ne valide RIEN interrupteur éteint", async () => {
    entreprise();
    rendezVous();
    expect((await validerParRendezVous(saisie(), MAINTENANT)).ok).toBe(false);
  });
});

// Lot J (argent) : la règle « reservation » (2.11) occupe l'entreprise 30 jours après son échéance,
// exactement comme « rendez_vous » (2.8). Interrupteur allumé ici, éteint en production.
describe("lot J · grâce de 30 jours après une réservation 2.11 échue", () => {
  const A2 = "00000000-0000-4000-8000-0000000000a2";
  const depuis = (jours: number) => new Date(MAINTENANT.getTime() - jours * 86_400_000);

  function occupante(id: string, regle: string, o: Ligne = {}) {
    bd.presentations.push({
      id,
      apporteurId: A2,
      siren: "732829320",
      statut: "terminee",
      recueAt: new Date("2026-08-01T10:00:00Z"),
      protegeeJusquAt: null,
      confirmeeAt: null,
      apporteur: { statut: "signe", signatureApporteur: { version: "2.11" } },
    });
    bd.reservations.push({
      presentationId: id,
      regle,
      reserveeJusquAt: new Date("2026-10-01T10:00:00Z"),
      echueAt: depuis(10),
      valideeAt: null,
      rendezVousPrisAt: null,
      ...o,
    });
  }

  it("lireIdsEnGrace : échue depuis 10 jours → rendue ; depuis 32 jours → non ; validée → non", async () => {
    occupante("g10", "reservation");
    occupante("g32", "reservation", { echueAt: depuis(32) });
    occupante("gval", "reservation", { valideeAt: depuis(12) });
    const ids = await lireIdsEnGrace(MAINTENANT, tx as any);
    expect(ids).toEqual(["g10"]);
  });

  it("lireIdsEnGrace : contrat 2.8 inchangé (« rendez_vous » échue depuis 10 jours → rendue ; 32 jours → non)", async () => {
    occupante("r10", "rendez_vous");
    occupante("r32", "rendez_vous", { echueAt: depuis(32) });
    expect(await lireIdsEnGrace(MAINTENANT, tx as any)).toEqual(["r10"]);
  });

  for (const regle of ["reservation", "rendez_vous"]) {
    it(`lireIdsEnGrace « ${regle} » : échue depuis 30 jours → rendue (jour 30) ; depuis 31 jours → non (jour 31)`, async () => {
      occupante("j30", regle, { echueAt: depuis(30) });
      occupante("j31", regle, { echueAt: depuis(31) });
      expect(await lireIdsEnGrace(MAINTENANT, tx as any)).toEqual(["j30"]);
    });
  }

  it("conflit-rattrapage et signalements-presentation lisent la grâce par lireIdsEnGrace (donc « reservation » aussi)", () => {
    for (const f of ["conflit-rattrapage.ts", "signalements-presentation.ts"]) {
      const src = readFileSync(join(__dirname, "..", f), "utf8");
      expect(src, f).toMatch(/lireIdsEnGrace\(/);
      expect(src, f).not.toMatch(/regle:\s*"rendez_vous"/);
    }
  });

  it("lireIdsEnGrace : une autre règle (contrat 2.6) n'est jamais en grâce", async () => {
    occupante("s10", "silence");
    expect(await lireIdsEnGrace(MAINTENANT, tx as any)).toEqual([]);
  });

  for (const regle of ["reservation", "rendez_vous"]) {
    it(`second apporteur refusé pendant les 30 jours d'une réservation « ${regle} » échue`, async () => {
      occupante("p2", regle);
      entreprise({}, "reservation");
      rendezVous();
      const r = await validerParRendezVous(saisie(), MAINTENANT);
      expect(r).toEqual({ ok: false, message: MESSAGE_AUTRE_APPORTEUR });
      expect(bd.presentations.find((p) => p["id"] === "p1")!["statut"]).toBe("reservee");
    });
  }

  it("après les 30 jours : le second apporteur est validé", async () => {
    occupante("p2", "reservation", { echueAt: depuis(32) });
    entreprise({}, "reservation");
    rendezVous();
    const r = await validerParRendezVous(saisie(), MAINTENANT);
    expect(r.ok).toBe(true);
  });
});
