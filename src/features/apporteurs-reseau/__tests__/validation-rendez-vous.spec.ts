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
    /** Prises de contact revenues en erreur (identifiants de présentation). */
    rebonds: [] as string[],
    /** Résiliation enregistrée (une par apporteur). */
    resiliations: [] as Ligne[],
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
      create: async ({ data }: any) => {
        if (bd.reservations.some((r) => r.presentationId === data.presentationId))
          throw Object.assign(new Error("unique"), { code: "P2002" });
        bd.reservations.push({ echueAt: null, ...data });
      },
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
    emailLog: { findMany: async () => bd.rebonds.map((entityId) => ({ entityId })) },
    apporteurReseau: {
      findUnique: async ({ where }: any) => {
        const a = bd.presentations.find((p) => p.apporteurId === where.id)?.apporteur;
        return a
          ? { ...a, resilieAt: a.statut === "resilie" ? new Date("2026-11-08T23:00:00Z") : null }
          : null;
      },
    },
    apporteurResiliation: {
      findUnique: async ({ where }: any) =>
        bd.resiliations.find((r) => r.apporteurId === where.apporteurId) ?? null,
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

import {
  ecarterProposition,
  lireRendezVousADecider,
  MESSAGE_AUTRE_APPORTEUR,
  messageMotifRefuse,
  termeSansLigne,
  validerParRendezVous,
} from "../validation-rendez-vous";

const SAISIE = new Date("2026-11-01T10:00:00Z");
const MAINTENANT = new Date("2026-11-20T10:00:00Z");
const PRIS = new Date("2026-11-05T10:00:00Z");
const TENU = new Date("2026-11-10T10:00:00Z");
const A1 = "00000000-0000-4000-8000-0000000000a1";
const A2 = "00000000-0000-4000-8000-0000000000a2";

function entreprise(id: string, apporteurId: string, o: Ligne = {}, statutApporteur = "signe") {
  bd.presentations.push({
    id,
    apporteurId,
    siren: "732829320",
    statut: "reservee",
    recueAt: SAISIE,
    protegeeJusquAt: null,
    apporteur: { statut: statutApporteur, signatureApporteur: { version: "2.8" } },
    ...o,
  });
  bd.reservations.push({
    presentationId: id,
    regle: "rendez_vous",
    reserveeJusquAt: new Date(((o["recueAt"] as Date) ?? SAISIE).getTime() + 60 * 86_400_000),
    echueAt: null,
    valideeAt: null,
    rendezVousPrisAt: null,
  });
}

/** Un rendez-vous Calendly tel que la source le porte (dates identiques à PRIS / TENU). */
function evenement(id: string, o: Ligne = {}) {
  bd.events.push({
    id,
    status: "scheduled",
    startTime: TENU,
    capturedAt: PRIS,
    rencontre: null,
    ...o,
  });
}

/**
 * La date de PRISE vient de la proposition (lot 5), jamais de la source : la proposition de la
 * présentation est créée ici (sauf si le test en désigne une), avec `prisAt`.
 */
const saisie = (id: string, o: Ligne = {}) => {
  const cle = o["rendezVousCle"] === undefined ? "calendly:ev1" : o["rendezVousCle"];
  let propositionId = o["propositionId"] as string | undefined;
  if (cle && !propositionId) {
    propositionId = `pr-${id}`;
    if (!bd.propositions.some((p) => p["id"] === propositionId))
      bd.propositions.push({
        id: propositionId,
        presentationId: id,
        rendezVousCle: cle,
        prisAt: o["prisAt"] ?? PRIS,
        rendezVousAt: TENU,
        ecarteeAt: null,
        retenueAt: null,
      });
  }
  return {
    presentationId: id,
    rendezVousCle: cle,
    prisAt: PRIS,
    tenuAt: TENU,
    source: "calendly" as const,
    acteurId: "admin-1",
    ...o,
    ...(propositionId ? { propositionId } : {}),
  };
};

beforeEach(() => {
  vi.stubEnv("APPORTEURS_VALIDATION_RDV", "true");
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
    "resiliations",
    "rebonds",
    "prises",
  ] as const)
    bd[k].length = 0;
  bd.conflit = false;
  bd.avantEcriture = null;
  bd.avantEcritureProposition = null;
  bd.optionsTx.length = 0;
  bd.verrou = Promise.resolve();
  evenement("ev1");
});

describe("validerParRendezVous", () => {
  it("valide : confirmée à la date du rendez-vous, protection de 6 mois, journal, une annonce", async () => {
    entreprise("p1", A1);
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(true);
    // Audit d'argent n° 1 (2.8 et 2.9) : les 6 mois partent du rendez-vous.
    expect(r.ok && r.message).toContain("à compter du rendez-vous ; l'apporteur");
    const p = bd.presentations[0]!;
    expect(p["statut"]).toBe("confirmee");
    expect(p["confirmeeAt"]).toEqual(TENU);
    expect(p["protegeeJusquAt"]).toEqual(new Date("2027-05-10T10:00:00Z"));
    expect(bd.reservations[0]!["valideeParId"]).toBe("admin-1");
    expect(bd.journal).toHaveLength(1);
    expect(bd.propositions[0]!["retenueAt"]).toEqual(MAINTENANT);
    expect(bd.annonces).toEqual(["p1"]);
  });

  it("double clic : une validation, une annonce", async () => {
    entreprise("p1", A1);
    const [a, b] = await Promise.all([
      validerParRendezVous(saisie("p1"), MAINTENANT),
      validerParRendezVous(saisie("p1"), MAINTENANT),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect(bd.journal).toHaveLength(1);
    expect(bd.annonces).toEqual(["p1"]);
  });

  it("deux apporteurs validés en même temps : un seul (le plus ancien passe en premier)", async () => {
    entreprise("p1", A1);
    entreprise("p2", A2, { recueAt: new Date("2026-11-02T10:00:00Z") });
    const [a, b] = await Promise.all([
      validerParRendezVous(saisie("p2", { prisAt: new Date("2026-11-06T10:00:00Z") }), MAINTENANT),
      validerParRendezVous(saisie("p1"), MAINTENANT),
    ]);
    expect(bd.presentations.filter((p) => p["statut"] === "confirmee")).toHaveLength(1);
    expect(a.ok).toBe(false);
    expect(b.ok).toBe(true);
    expect(bd.presentations.find((p) => p["id"] === "p1")!["statut"]).toBe("confirmee");
  });

  it("jamais deux apporteurs : une entreprise déjà validée par un autre est refusée, même plus ancienne", async () => {
    entreprise("p1", A1);
    entreprise("p2", A2, {
      statut: "confirmee",
      protegeeJusquAt: new Date("2027-03-01T00:00:00Z"),
    });
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(false);
    expect(bd.presentations[0]!["statut"]).toBe("reservee");
    expect(bd.annonces).toHaveLength(0);
  });

  it("art. 3.5 : une déclaration reçue pendant une prise en charge de la Société n'est jamais validée", async () => {
    entreprise("p1", A1, { recueAt: new Date("2026-11-15T10:00:00Z") });
    bd.prises.push({
      siret: null,
      enregistreeAt: new Date("2026-11-01T10:00:00Z"),
      reserveeJusquAt: new Date("2026-12-31T10:00:00Z"),
      protegeeJusquAt: null,
      echueAt: null,
      rendezVousPrisAt: null,
    });
    const r = await validerParRendezVous(
      saisie("p1", { prisAt: new Date("2026-11-16T10:00:00Z") }),
      MAINTENANT,
    );
    expect(r.ok).toBe(false);
    expect(bd.presentations[0]!["statut"]).toBe("reservee");
    expect(bd.annonces).toHaveLength(0);
  });

  it("art. 3.5 : une prise en charge enregistrée APRÈS la réception de la déclaration ne la bloque pas (la Société n'est pas comptée)", async () => {
    entreprise("p1", A1); // reçue à SAISIE, avant la prise en charge
    bd.prises.push({
      siret: null,
      enregistreeAt: new Date("2026-11-12T10:00:00Z"),
      reserveeJusquAt: new Date("2027-01-19T10:00:00Z"),
      protegeeJusquAt: null,
      echueAt: null,
      rendezVousPrisAt: null,
    });
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(true);
    expect(bd.presentations[0]!["statut"]).toBe("confirmee");
  });

  it("une déclaration plus ancienne d'un autre apporteur, encore en cours, passe en premier", async () => {
    entreprise("p1", A1, { recueAt: new Date("2026-11-03T10:00:00Z") });
    entreprise("p2", A2); // saisie le 1er : plus ancienne
    const r = await validerParRendezVous(
      saisie("p1", { prisAt: new Date("2026-11-05T10:00:00Z") }),
      MAINTENANT,
    );
    expect(r.ok).toBe(false);
    expect(bd.presentations.every((p) => p["statut"] === "reservee")).toBe(true);
  });

  it("apporteur résilié entre la saisie et le rendez-vous : refus", async () => {
    entreprise("p1", A1, {}, "resilie");
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r).toMatchObject({ ok: false });
    expect(bd.presentations[0]!["statut"]).toBe("reservee");
  });

  // Contrat terminé entre la prise et la tenue du rendez-vous : le droit suit la version et qui a résilié.
  it.each([
    ["2.11, la Société avec préavis", "2.11", "societe", "11.1", true],
    ["2.11, l'apporteur", "2.11", "apporteur", "11.1", false],
    ["2.11, manquement", "2.11", "societe", "11.2", false],
    ["2.9, la Société avec préavis", "2.9", "societe", "11.1", false],
    ["2.11, aucune résiliation enregistrée", "2.11", null, "", false],
  ])(
    "apporteur résilié (%s) : validée = %s",
    async (_n, version, initiative, fondement, attendu) => {
      entreprise("p1", A1, {
        apporteur: { statut: "resilie", signatureApporteur: { version } },
      });
      if (initiative) bd.resiliations.push({ apporteurId: A1, initiative, fondement });
      const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
      expect(r.ok).toBe(attendu);
      expect(bd.presentations[0]!["statut"]).toBe(attendu ? "confirmee" : "reservee");
      if (attendu)
        expect(bd.presentations[0]!["protegeeJusquAt"]).toEqual(new Date("2027-05-10T10:00:00Z"));
      else if (!r.ok) expect(r.message).toMatch(/contrat de cet apporteur est terminé/);
    },
  );

  it("contrat résilié avec maintien : une présentation coupée (terminée, sans échéance) reste refusée", async () => {
    entreprise("p1", A1, {
      statut: "terminee",
      confirmeeAt: null,
      apporteur: { statut: "resilie", signatureApporteur: { version: "2.11" } },
    });
    bd.resiliations.push({ apporteurId: A1, initiative: "societe", fondement: "11.1" });
    expect((await validerParRendezVous(saisie("p1"), MAINTENANT)).ok).toBe(false);
  });

  it("apporteur retiré du réseau : permis, avec un avertissement", async () => {
    entreprise("p1", A1);
    bd.retraits.push({ apporteurId: A1 });
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.avertissements.join(" ")).toMatch(/retiré/);
      expect(r.message).toMatch(/retiré/);
    }
    // L'annonce d'attribution n'est pas un e-mail « argent » : elle n'est pas tentée pour un retiré.
    expect(bd.annonces).toHaveLength(0);
    expect(bd.presentations[0]!["statut"]).toBe("confirmee");
  });

  it("apporteur REMIS dans le réseau (remisLe daté) : pas d'avertissement « retiré », annonce envoyée", async () => {
    entreprise("p1", A1);
    bd.retraits.push({ apporteurId: A1, remisLe: new Date("2026-12-02") });
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.avertissements.join(" ")).not.toMatch(/retiré/);
      expect(r.message).not.toMatch(/retiré/);
    }
    expect(bd.presentations[0]!["statut"]).toBe("confirmee");
  });

  it("déclaration plus récente d'un autre apporteur en attente : avertissement, rien d'automatique", async () => {
    entreprise("p1", A1);
    entreprise("p2", A2, { recueAt: new Date("2026-11-03T10:00:00Z") });
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.avertissements.join(" ")).toMatch(/plus récente.*saisie le 3 nov/);
    expect(bd.presentations.find((p) => p["id"] === "p2")!["statut"]).toBe("reservee");
    expect(bd.annonces).toEqual(["p1"]);
  });

  it("apporteur en préavis (contrat encore signé) : permis", async () => {
    entreprise("p1", A1);
    expect((await validerParRendezVous(saisie("p1"), MAINTENANT)).ok).toBe(true);
  });

  it("contrat signé avant la 2.8 : refus", async () => {
    entreprise("p1", A1, {
      apporteur: { statut: "signe", signatureApporteur: { version: "2.6" } },
    });
    expect((await validerParRendezVous(saisie("p1"), MAINTENANT)).ok).toBe(false);
  });

  it("version du contrat non enregistrée : refus, et la phrase le dit", async () => {
    entreprise("p1", A1, { apporteur: { statut: "signe", signatureApporteur: {} } });
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).toContain("n'est pas enregistrée");
    expect(JSON.stringify(r)).not.toContain("antérieur");
  });

  it("signataire 2.6 + avenant enregistré + ligne « rendez_vous » : validé", async () => {
    entreprise("p1", A1, {
      apporteur: { statut: "signe", signatureApporteur: { version: "2.6" } },
    });
    bd.avenants.push({
      apporteurId: A1,
      statut: "enregistre",
      enregistreAt: new Date("2026-11-05T10:00:00Z"),
      versionCible: "2.8",
    });
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(true);
    expect(bd.presentations[0]!["statut"]).toBe("confirmee");
  });

  it("présentation basculée (recueAt antérieur à la date d'effet de l'avenant) : validée", async () => {
    entreprise("p1", A1, {
      apporteur: { statut: "signe", signatureApporteur: { version: "2.6" } },
    });
    bd.avenants.push({
      apporteurId: A1,
      statut: "enregistre",
      enregistreAt: new Date("2026-11-15T10:00:00Z"), // après la saisie (01/11)
      versionCible: "2.8",
    });
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(true);
    expect(bd.presentations[0]!["statut"]).toBe("confirmee");
  });

  // La date de TENUE vient de la source ; la date de PRISE, de la proposition.
  const tenue = (tenu: Date) => {
    bd.events[0]!["startTime"] = tenu;
  };

  it("date de prise hors des 60 jours : refus (avant la saisie, ou après la réservation)", async () => {
    entreprise("p1", A1);
    const avant = await validerParRendezVous(
      saisie("p1", { prisAt: new Date("2026-10-30T10:00:00Z") }),
      MAINTENANT,
    );
    tenue(new Date("2027-01-20T10:00:00Z"));
    const apres = await validerParRendezVous(
      saisie("p1", { prisAt: new Date("2027-01-15T10:00:00Z") }),
      new Date("2027-02-01T10:00:00Z"),
    );
    expect(avant.ok).toBe(false);
    expect(apres.ok).toBe(false);
    expect(bd.presentations[0]!["statut"]).toBe("reservee");
  });

  it("tenu avant la prise : refus", async () => {
    entreprise("p1", A1);
    tenue(PRIS);
    const r = await validerParRendezVous(saisie("p1", { prisAt: TENU }), MAINTENANT);
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.message).toMatch(/précède sa prise/);
  });

  it("« annulé par Axion IA » dont la date fixée est dans le futur : refus, rien d'écrit", async () => {
    entreprise("p1", A1);
    const r = await validerParRendezVous(
      saisie("p1", {
        rendezVousCle: null,
        source: "saisie",
        canal: "annule_par_axion",
        motif: "Annulé par Axion IA",
        prisAt: PRIS,
        tenuAt: new Date("2026-12-01T10:00:00Z"),
      }),
      MAINTENANT,
    );
    expect(r.ok).toBe(false);
    expect(bd.presentations.find((p) => p["id"] === "p1")!["statut"]).toBe("reservee");
    expect(bd.journal).toHaveLength(0);
    expect(bd.annonces).toHaveLength(0);
  });

  it("rendez-vous pas encore tenu (dans le futur) : refus", async () => {
    entreprise("p1", A1);
    tenue(new Date("2026-12-01T10:00:00Z"));
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(false);
  });

  it("saisie manuelle (téléphone ou sur place) : sans clé de rendez-vous, source « saisie »", async () => {
    entreprise("p1", A1);
    const r = await validerParRendezVous(
      saisie("p1", {
        rendezVousCle: null,
        source: "saisie",
        motif: "Appel saisi à la main",
        prisAt: TENU,
      }),
      MAINTENANT,
    );
    expect(r.ok).toBe(true);
    expect(bd.reservations[0]).toMatchObject({ validationSource: "saisie", rendezVousCle: null });
  });

  describe("date de prise saisie (L9) : seulement pour une rencontre", () => {
    const PRIS_SAISI = new Date("2026-11-03T10:00:00Z");
    function rencontre() {
      bd.rencontres.push({
        id: "r1",
        statut: "tenue",
        debutReel: TENU,
        debutPrevu: TENU,
        createdAt: PRIS,
      });
      bd.propositions.push({
        id: "pr-r1",
        presentationId: "p1",
        rendezVousCle: "rencontre:r1",
        prisAt: PRIS,
        rendezVousAt: TENU,
        ecarteeAt: null,
        retenueAt: null,
      });
    }

    it("rencontre : le prisAt fourni est écrit dans rendezVousPrisAt et journalisé (prisAtSaisi)", async () => {
      entreprise("p1", A1);
      rencontre();
      const r = await validerParRendezVous(
        saisie("p1", {
          rendezVousCle: "rencontre:r1",
          source: "rencontre",
          propositionId: "pr-r1",
          prisAt: PRIS_SAISI,
        }),
        MAINTENANT,
      );
      expect(r.ok).toBe(true);
      expect(bd.reservations[0]!["rendezVousPrisAt"]).toEqual(PRIS_SAISI);
      expect(bd.journal[0]!["changes"]).toMatchObject({
        prisAtSaisi: true,
        prisAt: PRIS_SAISI.toISOString(),
      });
    });

    it("rencontre sans prisAt fourni : la date de la proposition, prisAtSaisi faux", async () => {
      entreprise("p1", A1);
      rencontre();
      const base = saisie("p1", {
        rendezVousCle: "rencontre:r1",
        source: "rencontre",
        propositionId: "pr-r1",
      });
      const { prisAt: _ignore, ...sansPris } = base;
      const r = await validerParRendezVous(sansPris as typeof base, MAINTENANT);
      expect(r.ok).toBe(true);
      expect(bd.reservations[0]!["rendezVousPrisAt"]).toEqual(PRIS);
      expect(bd.journal[0]!["changes"]).toMatchObject({ prisAtSaisi: false });
    });

    it("rencontre : prisAt fourni avant la saisie de l'entreprise : refus (pris_avant_saisie)", async () => {
      entreprise("p1", A1);
      rencontre();
      const r = await validerParRendezVous(
        saisie("p1", {
          rendezVousCle: "rencontre:r1",
          source: "rencontre",
          propositionId: "pr-r1",
          prisAt: new Date("2026-10-30T10:00:00Z"),
        }),
        MAINTENANT,
      );
      expect(r).toMatchObject({ ok: false });
      if (!r.ok) expect(r.message).toMatch(/AVANT la saisie/);
      expect(bd.presentations[0]!["statut"]).toBe("reservee");
    });

    it("rencontre : prisAt fourni après la réservation : refus (pris_apres_reservation)", async () => {
      entreprise("p1", A1);
      rencontre();
      const r = await validerParRendezVous(
        saisie("p1", {
          rendezVousCle: "rencontre:r1",
          source: "rencontre",
          propositionId: "pr-r1",
          prisAt: new Date("2027-02-01T10:00:00Z"),
        }),
        MAINTENANT,
      );
      expect(r).toMatchObject({ ok: false });
      if (!r.ok) expect(r.message).toMatch(/plus de 60 jours/);
    });

    it("calendly avec un prisAt fourni différent : rendezVousPrisAt reste celui de la proposition", async () => {
      entreprise("p1", A1);
      const e = saisie("p1");
      const r = await validerParRendezVous({ ...e, prisAt: PRIS_SAISI }, MAINTENANT);
      expect(r.ok).toBe(true);
      expect(bd.reservations[0]!["rendezVousPrisAt"]).toEqual(PRIS);
    });
  });

  it("saisie manuelle : le motif est écrit dans validationMotif", async () => {
    entreprise("p1", A1);
    const r = await validerParRendezVous(
      {
        ...saisie("p1", { rendezVousCle: null, source: "saisie", prisAt: TENU }),
        motif: "Appel du 10 novembre, noté dans le carnet",
      },
      MAINTENANT,
    );
    expect(r.ok).toBe(true);
    expect(bd.reservations[0]!["validationMotif"]).toBe(
      "Appel du 10 novembre, noté dans le carnet",
    );
  });

  it("saisie manuelle sans motif : refus, rien d'écrit", async () => {
    entreprise("p1", A1);
    const r = await validerParRendezVous(
      saisie("p1", { rendezVousCle: null, source: "saisie", canal: "telephone", prisAt: TENU }),
      MAINTENANT,
    );
    expect(r).toEqual({
      ok: false,
      message: "Indiquez le motif de cette saisie (en quelques mots).",
    });
    expect(bd.presentations.find((p) => p["id"] === "p1")!["statut"]).toBe("reservee");
    expect(bd.journal).toHaveLength(0);
    expect(bd.annonces).toHaveLength(0);
  });

  it("interrupteur éteint : rien n'est écrit", async () => {
    vi.stubEnv("APPORTEURS_VALIDATION_RDV", "TRUE");
    entreprise("p1", A1);
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(false);
    expect(bd.presentations[0]!["statut"]).toBe("reservee");
    expect(bd.journal).toHaveLength(0);
  });

  it("conflit de sérialisation (P2034) : message clair, rien d'écrit", async () => {
    entreprise("p1", A1);
    bd.conflit = true;
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r).toMatchObject({ ok: false });
    expect(bd.annonces).toHaveLength(0);
  });
});

describe("date de prise : celle de la proposition, jamais capturedAt", () => {
  it("capturedAt postérieur au terme : la date de prise de la proposition fait foi", async () => {
    entreprise("p1", A1);
    bd.events[0]!["capturedAt"] = new Date("2027-01-05T10:00:00Z"); // après le terme (31/12)
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(true);
    expect(bd.reservations[0]!["rendezVousPrisAt"]).toEqual(PRIS);
  });

  it("l'ancien garde sa rétention même si son rendez-vous a été capturé après son terme", async () => {
    entreprise("pOld", A2, { recueAt: new Date("2026-09-01T10:00:00Z") });
    bd.reservations[0]!["reserveeJusquAt"] = new Date("2026-10-31T22:59:59.999Z");
    evenement("evOld", {
      startTime: new Date("2026-11-25T10:00:00Z"),
      capturedAt: new Date("2026-11-05T10:00:00Z"), // après le terme de l'ancien
    });
    bd.propositions.push({
      id: "prOld",
      presentationId: "pOld",
      rendezVousCle: "calendly:evOld",
      prisAt: new Date("2026-10-20T10:00:00Z"),
      ecarteeAt: null,
      retenueAt: null,
    });
    entreprise("p1", A1);
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r).toEqual({ ok: false, message: MESSAGE_AUTRE_APPORTEUR });
    expect(bd.presentations.find((p) => p["id"] === "p1")!["statut"]).toBe("reservee");
    expect(bd.annonces).toHaveLength(0);
  });

  it("clé de rendez-vous sans proposition : refus", async () => {
    entreprise("p1", A1);
    const r = await validerParRendezVous(
      { ...saisie("p1"), propositionId: undefined } as never,
      MAINTENANT,
    );
    expect(r.ok).toBe(false);
  });

  it("proposition d'une AUTRE présentation : refus", async () => {
    entreprise("p1", A1);
    bd.propositions.push({
      id: "prX",
      presentationId: "pAutre",
      rendezVousCle: "calendly:ev1",
      prisAt: PRIS,
      ecarteeAt: null,
      retenueAt: null,
    });
    const r = await validerParRendezVous(saisie("p1", { propositionId: "prX" }), MAINTENANT);
    expect(r.ok).toBe(false);
    expect(bd.presentations[0]!["statut"]).toBe("reservee");
  });
});

describe("écarter et valider en même temps (retenueAt dans la transaction)", () => {
  it("écartée entre la lecture et l'écriture : refus, rien d'écrit", async () => {
    entreprise("p1", A1);
    const s = saisie("p1");
    bd.avantEcriture = () => {
      bd.propositions.find((p) => p["id"] === "pr-p1")!["ecarteeAt"] = new Date(
        "2026-11-20T09:59:00Z",
      );
    };
    // L'écriture sur la proposition est faite AVANT celle de la réservation : on simule
    // l'écartement juste avant le marquage « retenue ».
    bd.avantEcritureProposition = bd.avantEcriture;
    bd.avantEcriture = null;
    const r = await validerParRendezVous(s, MAINTENANT);
    expect(r.ok).toBe(false);
    expect(bd.presentations[0]!["statut"]).toBe("reservee");
    expect(bd.reservations[0]!["valideeAt"]).toBeNull();
    expect(bd.journal).toHaveLength(0);
    expect(bd.annonces).toHaveLength(0);
    // (L'écartement concurrent est une autre transaction en base ; ce double, lui, annule tout.)
    expect(bd.propositions.find((p) => p["id"] === "pr-p1")!["retenueAt"] ?? null).toBeNull();
  });

  it("valider puis écarter en même temps : une seule réussit", async () => {
    entreprise("p1", A1);
    const s = saisie("p1");
    const [v, e] = await Promise.all([
      validerParRendezVous(s, MAINTENANT),
      ecarterProposition("pr-p1", "admin-1", "Ce n'est pas lui", MAINTENANT),
    ]);
    expect([v.ok, e.ok].filter(Boolean)).toHaveLength(1);
    const pr = bd.propositions.find((p) => p["id"] === "pr-p1")!;
    expect(Boolean(pr["ecarteeAt"]) && Boolean(pr["retenueAt"])).toBe(false);
  });

  it("l'isolation Serializable est demandée (validation et écartement)", async () => {
    entreprise("p1", A1);
    await validerParRendezVous(saisie("p1"), MAINTENANT);
    await ecarterProposition("pr-p1", "admin-1", "Ce n'est pas lui", MAINTENANT);
    expect(bd.optionsTx).toHaveLength(2);
    for (const o of bd.optionsTx) expect(o).toMatchObject({ isolationLevel: "Serializable" });
  });
});

describe("rendez-vous annulé, absent ou reporté : jamais de validation", () => {
  const refus = async (id = "p1") => {
    const r = await validerParRendezVous(saisie(id), MAINTENANT);
    expect(r.ok).toBe(false);
    expect(bd.presentations[0]!["statut"]).toBe("reservee");
    expect(bd.journal).toHaveLength(0);
    expect(bd.annonces).toHaveLength(0);
    return r;
  };

  for (const status of ["canceled", "no_show"]) {
    it(`Calendly « ${status} » après la proposition : refus`, async () => {
      entreprise("p1", A1);
      bd.events[0]!["status"] = status;
      const r = await refus();
      if (!r.ok) expect(r.message).toMatch(/n'a pas eu lieu/);
    });
  }

  for (const statut of ["annule", "absent", "reporte"]) {
    it(`rencontre « ${statut} » : refus (clé rencontre)`, async () => {
      entreprise("p1", A1);
      bd.rencontres.push({ id: "r1", statut, debutReel: null, debutPrevu: TENU, createdAt: PRIS });
      const r = await validerParRendezVous(
        saisie("p1", { rendezVousCle: "rencontre:r1", source: "rencontre" }),
        MAINTENANT,
      );
      expect(r.ok).toBe(false);
      expect(bd.presentations[0]!["statut"]).toBe("reservee");
    });

    it(`événement Calendly dont la rencontre liée est « ${statut} » : refus`, async () => {
      entreprise("p1", A1);
      bd.events[0]!["rencontre"] = { statut, debutReel: null, debutPrevu: TENU };
      await refus();
    });
  }

  it("rendez-vous introuvable à la source : refus", async () => {
    entreprise("p1", A1);
    bd.events.length = 0;
    await refus();
  });

  it("la date de la SOURCE l'emporte sur celle de la proposition (rendez-vous déplacé)", async () => {
    entreprise("p1", A1);
    const deplace = new Date("2026-11-12T10:00:00Z");
    bd.events[0]!["startTime"] = deplace;
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(true);
    expect(bd.presentations[0]!["confirmeeAt"]).toEqual(deplace);
  });

  it("source déplacée dans le futur : refus (pas encore tenu)", async () => {
    entreprise("p1", A1);
    bd.events[0]!["startTime"] = new Date("2026-12-24T10:00:00Z");
    await refus();
  });
});

describe("premier rendez-vous tenu", () => {
  it("un rendez-vous plus ancien déjà tenu, proposé et non écarté : refus", async () => {
    entreprise("p1", A1);
    evenement("ev0", { startTime: new Date("2026-11-08T10:00:00Z") });
    bd.propositions.push({ presentationId: "p1", rendezVousCle: "calendly:ev0", ecarteeAt: null });
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/PREMIER/);
    expect(bd.presentations[0]!["statut"]).toBe("reservee");
  });

  it("la saisie manuelle est soumise à la même règle", async () => {
    entreprise("p1", A1);
    evenement("ev0", { startTime: new Date("2026-11-08T10:00:00Z") });
    bd.propositions.push({ presentationId: "p1", rendezVousCle: "calendly:ev0", ecarteeAt: null });
    const r = await validerParRendezVous(
      saisie("p1", {
        rendezVousCle: null,
        source: "saisie",
        canal: "telephone",
        motif: "Appel saisi à la main",
        prisAt: TENU,
      }),
      MAINTENANT,
    );
    expect(r.ok).toBe(false);
  });

  it("le plus ancien écarté, annulé ou futur ne bloque pas ; le plus ancien lui-même passe", async () => {
    entreprise("p1", A1);
    evenement("ev0", { status: "canceled", startTime: new Date("2026-11-08T10:00:00Z") });
    evenement("ev9", { startTime: new Date("2026-11-30T10:00:00Z") });
    evenement("ev8", { startTime: new Date("2026-11-07T10:00:00Z") });
    bd.propositions.push(
      { presentationId: "p1", rendezVousCle: "calendly:ev0", ecarteeAt: null },
      { presentationId: "p1", rendezVousCle: "calendly:ev9", ecarteeAt: null },
      { presentationId: "p1", rendezVousCle: "calendly:ev8", ecarteeAt: new Date() },
    );
    expect((await validerParRendezVous(saisie("p1"), MAINTENANT)).ok).toBe(true);
  });
});

describe("canal de la saisie manuelle", () => {
  it("est inscrit au journal", async () => {
    entreprise("p1", A1);
    const r = await validerParRendezVous(
      saisie("p1", {
        rendezVousCle: null,
        source: "saisie",
        canal: "sur_place",
        motif: "Rendez-vous sur place",
        prisAt: TENU,
      }),
      MAINTENANT,
    );
    expect(r.ok).toBe(true);
    expect(bd.journal[0]!["changes"]).toMatchObject({ source: "saisie", canal: "sur_place" });
  });
});

describe("acteur système : le journal n'a que des UUID d'administrateurs", () => {
  it("« systeme:annulation-axion » valide sans erreur, adminUserId vide, acteur gardé en trace", async () => {
    entreprise("p1", A1);
    const r = await validerParRendezVous(
      saisie("p1", {
        rendezVousCle: null,
        source: "saisie",
        canal: "annule_par_axion",
        motif: "Annulé par Axion IA",
        acteurId: "systeme:annulation-axion",
        prisAt: TENU,
      }),
      MAINTENANT,
    );
    expect(r.ok).toBe(true);
    expect(bd.journal[0]!["adminUserId"]).toBeNull();
    expect(bd.journal[0]!["changes"]).toMatchObject({
      canal: "annule_par_axion",
      acteurId: "systeme:annulation-axion",
    });
    expect(bd.reservations[0]!["valideeParId"]).toBe("systeme:annulation-axion");
    expect(bd.presentations[0]!["statut"]).toBe("confirmee");
  });

  it("un administrateur (UUID) reste inscrit au journal", async () => {
    entreprise("p1", A1);
    const u = "0b9f6d1e-4c1a-4f3e-9a52-6f1a2b3c4d5e";
    const r = await validerParRendezVous(saisie("p1", { acteurId: u }), MAINTENANT);
    expect(r.ok).toBe(true);
    expect(bd.journal[0]!["adminUserId"]).toBe(u);
  });
});

describe("ecarterProposition", () => {
  it("écarte sans jamais supprimer, une seule fois", async () => {
    bd.propositions.push({ id: "x", ecarteeAt: null, retenueAt: null });
    expect((await ecarterProposition("x", "admin-1", "Ce n'est pas lui", MAINTENANT)).ok).toBe(
      true,
    );
    expect((await ecarterProposition("x", "admin-1", "Ce n'est pas lui", MAINTENANT)).ok).toBe(
      false,
    );
    expect(bd.propositions).toHaveLength(1);
    expect(bd.propositions[0]).toMatchObject({ ecarteeAt: MAINTENANT, ecarteeParId: "admin-1" });
  });

  it("une proposition retenue ne peut plus être écartée", async () => {
    bd.propositions.push({ id: "y", ecarteeAt: null, retenueAt: MAINTENANT });
    expect((await ecarterProposition("y", "admin-1", "Ce n'est pas lui", MAINTENANT)).ok).toBe(
      false,
    );
    expect(bd.propositions[0]!["ecarteeAt"] ?? null).toBeNull();
  });

  it("refuse un écartement sans motif (rien d'écrit)", async () => {
    bd.propositions.push({ id: "z", presentationId: "p1", ecarteeAt: null, retenueAt: null });
    const r = await ecarterProposition("z", "admin-1", "   ");
    expect(r).toEqual({
      ok: false,
      message: "Indiquez le motif de l'écartement (en quelques mots).",
    });
    expect(bd.propositions[0]!["ecarteeAt"] ?? null).toBeNull();
    expect(bd.journal).toHaveLength(0);
    expect(bd.ecartements).toHaveLength(0);
  });

  it("avec motif : motif écrit, journal, e-mail enfilé, notification horodatée", async () => {
    bd.propositions.push({ id: "w", presentationId: "p1", ecarteeAt: null, retenueAt: null });
    const r = await ecarterProposition("w", "admin-1", "Ce n'est pas lui", MAINTENANT);
    expect(r).toEqual({ ok: true });
    expect(bd.propositions[0]).toMatchObject({
      ecarteeAt: MAINTENANT,
      ecarteeParId: "admin-1",
      ecarteeMotif: "Ce n'est pas lui",
      ecarteeNotifieeAt: MAINTENANT,
    });
    expect(bd.journal).toHaveLength(1);
    expect(bd.journal[0]!["changes"]).toMatchObject({ motif: "Ce n'est pas lui" });
    expect(bd.ecartements).toEqual([{ presentationId: "p1", motif: "Ce n'est pas lui" }]);
  });
});

describe("revue de sécurité du lot 6", () => {
  it("un rendez-vous PRIS pendant la réservation de l'ancien, pas encore tenu, le retient au-delà du terme", async () => {
    // A2 : saisie le 1er sept., terme le 31 oct. ; rendez-vous pris le 20 oct., prévu le 25 nov.
    entreprise("pOld", A2, { recueAt: new Date("2026-09-01T10:00:00Z") });
    bd.reservations[0]!["reserveeJusquAt"] = new Date("2026-10-31T22:59:59.999Z");
    evenement("evOld", {
      startTime: new Date("2026-11-25T10:00:00Z"),
      capturedAt: new Date("2026-10-20T10:00:00Z"),
    });
    bd.propositions.push({
      id: "prOld",
      presentationId: "pOld",
      rendezVousCle: "calendly:evOld",
      prisAt: new Date("2026-10-20T10:00:00Z"),
      ecarteeAt: null,
      retenueAt: null,
    });
    entreprise("p1", A1, { recueAt: new Date("2026-11-01T10:00:00Z") });
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(false);
    expect(bd.presentations.find((p) => p["id"] === "p1")!["statut"]).toBe("reservee");
    expect(bd.annonces).toHaveLength(0);
  });

  function ancienneAvecRdv(statut: string) {
    entreprise("pOld", A2, { recueAt: new Date("2026-09-01T10:00:00Z") });
    bd.reservations[0]!["reserveeJusquAt"] = new Date("2026-10-31T22:59:59.999Z");
    evenement("evOld", {
      status: statut,
      startTime: new Date("2026-11-25T10:00:00Z"),
      capturedAt: new Date("2026-10-20T10:00:00Z"),
    });
    bd.propositions.push({
      id: "prOld",
      presentationId: "pOld",
      rendezVousCle: "calendly:evOld",
      prisAt: new Date("2026-10-20T10:00:00Z"),
      ecarteeAt: null,
      retenueAt: null,
    });
  }

  it("le rendez-vous de l'ancien, pris à temps puis annulé, attend le dirigeant : le plus récent n'est pas validé", async () => {
    ancienneAvecRdv("canceled");
    entreprise("p1", A1);
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      // La déclaration qui bloque est NOMMÉE ; on ne dit jamais d'écarter la proposition cliquée.
      expect(r.message).toMatch(/saisie le 1 sept\.?, 12:00/);
      expect(r.message).not.toMatch(/écartez cette proposition/i);
    }
    expect(bd.presentations.find((p) => p["id"] === "p1")!["statut"]).toBe("reservee");
    expect(bd.annonces).toHaveLength(0);
  });

  it.each([
    ["hors fenêtre d'abord", ["evHors", "evDans"]],
    ["dans la fenêtre d'abord", ["evDans", "evHors"]],
  ])(
    "deux propositions annulées dont une hors fenêtre (%s) : l'ancien retient toujours",
    async (_n, ordre) => {
      entreprise("pOld", A2, { recueAt: new Date("2026-09-01T10:00:00Z") });
      bd.reservations[0]!["reserveeJusquAt"] = new Date("2026-10-31T22:59:59.999Z");
      const prises: Record<string, Date> = {
        evHors: new Date("2026-08-15T10:00:00Z"),
        evDans: new Date("2026-10-20T10:00:00Z"),
      };
      for (const id of ordre!) {
        evenement(id, { status: "canceled", startTime: new Date("2026-11-25T10:00:00Z") });
        bd.propositions.push({
          id: `pr-${id}`,
          presentationId: "pOld",
          rendezVousCle: `calendly:${id}`,
          prisAt: prises[id],
          ecarteeAt: null,
          retenueAt: null,
        });
      }
      entreprise("p1", A1);
      const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message).toMatch(/saisie le 1 sept/);
      expect(bd.presentations.find((p) => p["id"] === "p1")!["statut"]).toBe("reservee");
    },
  );

  it("proposition annulée de l'ancien écartée : il reste retenu pendant les 30 jours qui suivent son terme", async () => {
    ancienneAvecRdv("canceled");
    bd.propositions[0]!["ecarteeAt"] = new Date("2026-11-19T10:00:00Z");
    entreprise("p1", A1); // saisie dans les 30 jours après le 31 oct. : l'ancien passe en premier
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/30 jours/);
    expect(bd.presentations.find((p) => p["id"] === "p1")!["statut"]).toBe("reservee");
  });

  it("source introuvable : la proposition de l'ancien continue de la retenir", async () => {
    ancienneAvecRdv("scheduled");
    bd.events.splice(
      bd.events.findIndex((x) => x["id"] === "evOld"),
      1,
    );
    entreprise("p1", A1);
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(false);
    expect(bd.presentations.find((p) => p["id"] === "p1")!["statut"]).toBe("reservee");
  });

  it("proposition écartée entre l'affichage et le clic : refus, rien d'écrit", async () => {
    entreprise("p1", A1);
    bd.propositions.push({
      id: "pr1",
      presentationId: "p1",
      rendezVousCle: "calendly:ev1",
      prisAt: PRIS,
      ecarteeAt: new Date("2026-11-19T10:00:00Z"),
      retenueAt: null,
    });
    const r = await validerParRendezVous(saisie("p1", { propositionId: "pr1" }), MAINTENANT);
    expect(r.ok).toBe(false);
    expect(bd.presentations[0]!["statut"]).toBe("reservee");
    expect(bd.journal).toHaveLength(0);
  });

  it("écriture concurrente entre la lecture et l'écriture : la condition « valideeAt vide » refuse, ni journal ni annonce", async () => {
    entreprise("p1", A1);
    bd.avantEcriture = () => {
      bd.reservations[0]!["valideeAt"] = new Date("2026-11-20T09:59:00Z");
    };
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(false);
    expect(bd.journal).toHaveLength(0);
    expect(bd.annonces).toHaveLength(0);
    expect(bd.presentations[0]!["statut"]).toBe("reservee");
  });

  it("la présentation change de statut entre la lecture et l'écriture : refus, rien d'écrit, aucune annonce", async () => {
    entreprise("p1", A1);
    // L'écriture sur la réservation passe, puis la présentation n'est plus « réservée ».
    const origine = tx.presentationEntreprise.updateMany;
    tx.presentationEntreprise.updateMany = async (a: any) => {
      bd.presentations[0]!["statut"] = "dementie";
      return origine(a);
    };
    try {
      const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
      expect(r.ok).toBe(false);
    } finally {
      tx.presentationEntreprise.updateMany = origine;
    }
    expect(bd.journal).toHaveLength(0);
    expect(bd.annonces).toHaveLength(0);
    expect(bd.reservations[0]!["valideeAt"]).toBeNull();
  });

  it("« Annulé par Axion IA » : réputé tenu, le canal est inscrit au journal", async () => {
    entreprise("p1", A1);
    const r = await validerParRendezVous(
      saisie("p1", {
        rendezVousCle: null,
        source: "saisie",
        canal: "annule_par_axion",
        motif: "Annulé par Axion IA",
      }),
      MAINTENANT,
    );
    expect(r.ok).toBe(true);
    expect(bd.journal[0]!["changes"]).toMatchObject({ canal: "annule_par_axion" });
  });
});

describe("30 jours après la réservation : personne d'autre ne peut déclarer (art. 3.2 / 3.5)", () => {
  function ancienneSansRendezVous() {
    // Saisie le 1er sept., terme le 31 oct. (22:59 UTC) ; aucune proposition.
    entreprise("pOld", A2, { recueAt: new Date("2026-09-01T10:00:00Z") });
    bd.reservations[0]!["reserveeJusquAt"] = new Date("2026-10-31T22:59:59.999Z");
  }

  it("une déclaration saisie dans les 30 jours qui suivent le terme de l'ancienne ne la prive pas", async () => {
    ancienneSansRendezVous();
    entreprise("p1", A1); // saisie le 1er nov. : dans les 30 jours après le 31 oct.
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.message).toMatch(/saisie le 1 sept\.?, 12:00/);
      expect(r.message).toMatch(/30 jours/);
    }
    expect(bd.presentations.find((p) => p["id"] === "p1")!["statut"]).toBe("reservee");
    expect(bd.annonces).toHaveLength(0);
  });

  it("saisie après les 30 jours : l'ancienne ne retient plus", async () => {
    ancienneSansRendezVous();
    const saisieP1 = new Date("2026-12-05T10:00:00Z"); // > 30 nov.
    entreprise("p1", A1, { recueAt: saisieP1 });
    bd.events[0]!["startTime"] = new Date("2026-12-10T10:00:00Z");
    const r = await validerParRendezVous(
      saisie("p1", {
        prisAt: new Date("2026-12-06T10:00:00Z"),
        tenuAt: new Date("2026-12-10T10:00:00Z"),
      }),
      new Date("2026-12-20T10:00:00Z"),
    );
    expect(r.ok).toBe(true);
  });

  it("une proposition écartée ne libère PAS l'ancienne pendant les 30 jours", async () => {
    ancienneSansRendezVous();
    bd.propositions.push({
      id: "prOld",
      presentationId: "pOld",
      rendezVousCle: "calendly:evOld",
      prisAt: new Date("2026-10-20T10:00:00Z"),
      ecarteeAt: new Date("2026-11-19T10:00:00Z"),
      retenueAt: null,
    });
    entreprise("p1", A1);
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/30 jours/);
    expect(bd.presentations.find((p) => p["id"] === "p1")!["statut"]).toBe("reservee");
  });

  // Borne : fin du 30e jour (heure de Paris) après le terme, jamais « terme + 30 × 24 h ».
  async function validerSaisieLe(terme: string, saisieP1: string) {
    entreprise("pOld", A2, { recueAt: new Date("2026-01-01T10:00:00Z") });
    bd.reservations[0]!["reserveeJusquAt"] = new Date(terme);
    const t0 = new Date(saisieP1).getTime();
    entreprise("p1", A1, { recueAt: new Date(t0) });
    bd.events[0]!["startTime"] = new Date(t0 + 5 * 86_400_000);
    return validerParRendezVous(
      saisie("p1", {
        prisAt: new Date(t0 + 86_400_000),
        tenuAt: new Date(t0 + 5 * 86_400_000),
      }),
      new Date(t0 + 10 * 86_400_000),
    );
  }

  it.each([
    ["dernière milliseconde du 30e jour : refusée", "2026-11-30T22:59:59.999Z", false],
    ["première milliseconde du 31e jour : acceptée", "2026-11-30T23:00:00.000Z", true],
  ])("borne exacte (hiver) : %s", async (_t, saisieP1, ok) => {
    const r = await validerSaisieLe("2026-10-31T22:59:59.999Z", saisieP1);
    expect(r.ok).toBe(ok);
  });

  it("à travers le passage à l'heure d'été : le 31e jour commence à minuit de Paris", async () => {
    // terme 10/03/2027 (heure d'hiver) ; 30e jour = 9/04/2027 (heure d'été) : fin 21:59:59.999Z.
    expect((await validerSaisieLe("2027-03-10T22:59:59.999Z", "2027-04-09T21:59:59.999Z")).ok).toBe(
      false,
    );
    bd.presentations.length = 0;
    bd.reservations.length = 0;
    expect((await validerSaisieLe("2027-03-10T22:59:59.999Z", "2027-04-09T22:00:00.000Z")).ok).toBe(
      true,
    );
  });

  it("à travers le passage à l'heure d'hiver : le 30e jour dure jusqu'à 23 h 59 de Paris", async () => {
    // terme 10/10/2026 (heure d'été) ; 30e jour = 9/11/2026 (heure d'hiver) : fin 22:59:59.999Z.
    const r = await validerSaisieLe("2026-10-10T21:59:59.999Z", "2026-11-09T22:30:00.000Z");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/30 jours/);
  });
});

describe("journal et messages (tour d'audit)", () => {
  it("apporteurRetire du journal vaut false quand le seul avertissement concerne une déclaration plus récente", async () => {
    entreprise("p1", A1);
    entreprise("p2", A2, { recueAt: new Date("2026-11-03T10:00:00Z") });
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.avertissements.length).toBeGreaterThan(0);
    expect(bd.journal[0]!["changes"]).toMatchObject({ apporteurRetire: false });
  });

  it("« Ce n'est pas lui » est inscrit au journal (identifiants seuls)", async () => {
    bd.propositions.push({ id: "pr9", presentationId: "p1", ecarteeAt: null, retenueAt: null });
    expect((await ecarterProposition("pr9", "admin-1", "Ce n'est pas lui", MAINTENANT)).ok).toBe(
      true,
    );
    expect(bd.journal).toHaveLength(1);
    expect(bd.journal[0]).toMatchObject({
      adminUserId: "admin-1",
      action: "presentation.proposition_ecartee",
      targetId: "pr9",
    });
  });

  it("le message du premier rendez-vous dit d'écarter la proposition plus ancienne non recevable", async () => {
    entreprise("p1", A1);
    evenement("ev0", { startTime: new Date("2026-11-08T10:00:00Z") });
    bd.propositions.push({ presentationId: "p1", rendezVousCle: "calendly:ev0", ecarteeAt: null });
    const r = await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/écartez-le d.abord/);
  });
});

describe("L3c · rattrapage : une réservation échue se valide encore si le rendez-vous a été PRIS avant le terme", () => {
  const MAINT = new Date("2027-01-05T10:00:00Z"); // terme : 2026-12-31
  const ECHUE = new Date("2027-01-01T04:00:00Z");

  /** Une entreprise dont la réservation a pris fin sans validation (présentation `terminee`). */
  function echue(id: string, apporteurId: string, o: Ligne = {}, statutApporteur = "signe") {
    entreprise(id, apporteurId, { statut: "terminee", confirmeeAt: null, ...o }, statutApporteur);
    const l = bd.reservations.find((r) => r["presentationId"] === id)!;
    l["echueAt"] = ECHUE;
  }

  it("rendez-vous pris avant le terme : validée, annonce, six mois à compter de la tenue, journal « rattrapage »", async () => {
    echue("p1", A1);
    const r = await validerParRendezVous(saisie("p1"), MAINT);
    expect(r.ok).toBe(true);
    const p = bd.presentations[0]!;
    expect(p["statut"]).toBe("confirmee");
    expect(p["confirmeeAt"]).toEqual(TENU);
    expect(p["protegeeJusquAt"]).toEqual(new Date("2027-05-10T10:00:00Z"));
    expect(bd.reservations[0]!["valideeAt"]).toEqual(MAINT);
    expect(bd.reservations[0]!["echueAt"]).toEqual(ECHUE); // la trace de l'échéance est gardée
    expect(bd.journal[0]!["changes"]).toMatchObject({ rattrapage: true });
    expect(bd.annonces).toEqual(["p1"]);
  });

  it("une validation ordinaire n'est pas marquée « rattrapage »", async () => {
    entreprise("p1", A1);
    await validerParRendezVous(saisie("p1"), MAINTENANT);
    expect(bd.journal[0]!["changes"]).toMatchObject({ rattrapage: false });
  });

  it("rendez-vous pris APRÈS le terme : refusé (pris_apres_reservation), rien d'écrit", async () => {
    echue("p1", A1);
    const prisApres = new Date("2027-01-02T10:00:00Z");
    const r = await validerParRendezVous(
      saisie("p1", { prisAt: prisApres, tenuAt: new Date("2027-01-03T10:00:00Z") }),
      MAINT,
    );
    expect(r).toEqual({ ok: false, message: messageMotifRefuse("pris_apres_reservation") });
    expect(bd.presentations[0]!["statut"]).toBe("terminee");
    expect(bd.reservations[0]!["valideeAt"]).toBeNull();
    expect(bd.annonces).toHaveLength(0);
  });

  it("déjà confirmée (par une autre voie) : refusée, rien d'écrit", async () => {
    echue("p1", A1, {
      statut: "confirmee",
      confirmeeAt: TENU,
      protegeeJusquAt: new Date("2027-05-10T10:00:00Z"),
    });
    bd.reservations[0]!["valideeAt"] = TENU;
    const r = await validerParRendezVous(saisie("p1"), MAINT);
    expect(r.ok).toBe(false);
    expect(bd.annonces).toHaveLength(0);
    expect(bd.journal).toHaveLength(0);
  });

  it("présentation `terminee` AVEC confirmeeAt (protection finie) : jamais revalidée", async () => {
    echue("p1", A1, { confirmeeAt: TENU });
    const r = await validerParRendezVous(saisie("p1"), MAINT);
    expect(r.ok).toBe(false);
    expect(bd.presentations[0]!["statut"]).toBe("terminee");
  });

  it("`terminee` sans échéance (ramenée par une résiliation) : toujours refusée", async () => {
    entreprise("p1", A1, { statut: "terminee", confirmeeAt: null });
    const r = await validerParRendezVous(saisie("p1"), MAINT);
    expect(r.ok).toBe(false);
  });

  it("double appel : une seule écriture, une seule annonce", async () => {
    echue("p1", A1);
    const [a, b] = await Promise.all([
      validerParRendezVous(saisie("p1"), MAINT),
      validerParRendezVous(saisie("p1"), MAINT),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect(bd.journal).toHaveLength(1);
    expect(bd.annonces).toEqual(["p1"]);
  });

  it("apporteur résilié : refusé", async () => {
    echue("p1", A1, {}, "resilie");
    const r = await validerParRendezVous(saisie("p1"), MAINT);
    expect(r.ok).toBe(false);
    expect(bd.presentations[0]!["statut"]).toBe("terminee");
    expect(bd.annonces).toHaveLength(0);
  });

  it("conflit : une autre déclaration RÉSERVÉE (non échue) d'un autre apporteur → refus + alerte critique pour Will", async () => {
    echue("p1", A1);
    entreprise("p2", A2, { recueAt: new Date("2027-01-02T10:00:00Z") });
    const r = await validerParRendezVous(saisie("p1"), MAINT);
    expect(r.ok).toBe(false);
    expect(bd.presentations.find((p) => p["id"] === "p1")!["statut"]).toBe("terminee");
    expect(bd.annonces).toHaveLength(0);
    expect(bd.alertes).toHaveLength(1);
    expect(bd.alertes[0]).toMatchObject({
      niveau: "critique",
      cibleId: "p1",
      jobId: "apporteur-rattrapage-conflit-p1",
    });
  });

  it("conflit : une autre entreprise CONFIRMÉE avec protection en cours → refus + alerte", async () => {
    echue("p1", A1);
    entreprise("p2", A2, {
      statut: "confirmee",
      recueAt: new Date("2026-11-20T10:00:00Z"),
      protegeeJusquAt: new Date("2027-06-01T00:00:00Z"),
    });
    const r = await validerParRendezVous(saisie("p1"), MAINT);
    expect(r.ok).toBe(false);
    expect(bd.alertes).toHaveLength(1);
  });

  it("conflit : une autre déclaration dans ses 30 jours (E1) → refus + alerte", async () => {
    echue("p1", A1);
    echue("p2", A2, { recueAt: new Date("2026-11-20T10:00:00Z") });
    const r = await validerParRendezVous(saisie("p1"), MAINT);
    expect(r.ok).toBe(false);
    expect(bd.alertes).toHaveLength(1);
  });

  it("pas de conflit : l'autre déclaration est échue depuis plus de 30 jours → validée", async () => {
    echue("p1", A1);
    echue("p2", A2, { recueAt: new Date("2026-09-01T10:00:00Z") });
    bd.reservations.find((r) => r["presentationId"] === "p2")!["echueAt"] = new Date(
      "2026-11-01T00:00:00Z",
    );
    const r = await validerParRendezVous(saisie("p1"), MAINT);
    expect(r.ok).toBe(true);
    expect(bd.alertes).toHaveLength(0);
  });

  it("E1 · une validation ordinaire est refusée tant qu'une autre déclaration échue est dans ses 30 jours", async () => {
    entreprise("p1", A1, { recueAt: new Date("2026-12-30T10:00:00Z") });
    bd.reservations[0]!["reserveeJusquAt"] = new Date("2027-02-28T10:00:00Z");
    echue("p2", A2);
    bd.events[0]!["startTime"] = new Date("2027-01-03T10:00:00Z");
    const r = await validerParRendezVous(
      saisie("p1", {
        prisAt: new Date("2027-01-02T10:00:00Z"),
        tenuAt: new Date("2027-01-03T10:00:00Z"),
      }),
      MAINT,
    );
    expect(r).toEqual({ ok: false, message: MESSAGE_AUTRE_APPORTEUR });
  });
});

// Contrat signé avant la 2.8, entreprise en attente sans ligne de réservation, avenant 2.13 en vigueur le 1er février.
describe("présentation sans ligne : rendez-vous réservé après la prise d'effet d'un avenant", () => {
  const DECLAREE = new Date("2027-01-10T10:00:00Z");
  const RESERVEE = new Date("2027-02-05T10:00:00Z");
  const JOUR_J = new Date("2027-02-05T10:05:00Z");
  const semer = (o: Ligne = {}, version = "2.6") => {
    entreprise("p1", A1, {
      recueAt: DECLAREE,
      contactEnvoyeAt: new Date("2027-01-15T10:00:00Z"),
      confirmeeAt: null,
      apporteur: { statut: "signe", signatureApporteur: { version } },
      ...o,
    });
    bd.reservations.length = 0;
  };
  const avenant = (versionCible = "2.13", le = "2027-02-01T09:00:00Z") =>
    bd.avenants.push({
      apporteurId: A1,
      statut: "enregistre",
      versionCible,
      enregistreAt: new Date(le),
    });
  /** Le rendez-vous se tiendra plus tard : la réservation suffit. */
  const valider = (o: Ligne = {}) =>
    validerParRendezVous(
      saisie("p1", { prisAt: RESERVEE, tenuAt: new Date("2027-03-20T10:00:00Z"), ...o }),
      JOUR_J,
    );
  beforeEach(() => vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true"));

  it("six mois à compter de la RÉSERVATION (5 août), pas de la déclaration (10 juillet)", async () => {
    semer();
    avenant();
    // Audit d'argent n° 1 (2.11) : la console dit « de la réservation ».
    expect(await valider()).toMatchObject({
      ok: true,
      message: expect.stringContaining("à compter de la réservation du rendez-vous"),
    });
    expect(bd.presentations[0]).toMatchObject({
      statut: "confirmee",
      confirmeeAt: RESERVEE,
      confirmationTacite: false,
      protegeeJusquAt: new Date("2027-08-05T10:00:00Z"),
    });
    // La ligne naît validée, une seule, avec le terme du 60e jour (heure de Paris).
    expect(bd.reservations).toEqual([
      expect.objectContaining({
        presentationId: "p1",
        regle: "reservation",
        reserveeJusquAt: new Date("2027-03-10T22:59:59.999Z"),
        rendezVousPrisAt: RESERVEE,
        valideeAt: JOUR_J,
        validationSource: "calendly",
      }),
    ]);
    expect(bd.journal[0]!["changes"]).toMatchObject({ mode: "reservation", ligneCreee: true });
    expect(bd.annonces).toEqual(["p1"]);
    expect((await valider()).ok).toBe(false);
    expect(bd.reservations).toHaveLength(1);
  });

  it.each<[string, unknown, string | null, boolean]>([
    ["2.6 + 2.13", { version: "2.6" }, "2.13", true],
    ["2.6 + 2.11", { version: "2.6" }, "2.11", true],
    ["2.6 + 2.8", { version: "2.6" }, "2.8", false],
    ["2.6 seul", { version: "2.6" }, null, false],
    ["2.8 + 2.13", { version: "2.8" }, "2.13", false],
    ["2.9 + 2.13", { version: "2.9" }, "2.13", false],
    ["2.11", { version: "2.11" }, null, false],
    ["version illisible + 2.13", {}, "2.13", false],
  ])("termeSansLigne : %s", (_nom, signature, cible, admis) => {
    if (cible) avenant(cible);
    const terme = termeSansLigne({
      signature,
      avenant: [...bd.avenants],
      recueAt: DECLAREE,
      prisAt: RESERVEE,
      reservationSuffit: true,
    });
    expect(terme).toEqual(admis ? new Date("2027-03-10T22:59:59.999Z") : null);
  });

  it("double clic : une ligne, une annonce", async () => {
    semer();
    avenant();
    const r = await Promise.all([valider(), valider()]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(bd.reservations).toHaveLength(1);
    expect(bd.annonces).toEqual(["p1"]);
  });

  it.each<[string, () => void, Ligne?]>([
    ["sans avenant", () => semer()],
    ["avenant 2.8 seulement", () => (semer(), avenant("2.8"))],
    ["réservé avant la prise d'effet", () => (semer(), avenant("2.13", "2027-02-06T09:00:00Z"))],
    ["contrat signé en 2.9", () => (semer({}, "2.9"), avenant())],
    ["réglage éteint", () => (semer(), avenant(), vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", ""))],
    [
      "déjà acquise par le silence avant la réservation",
      () => (
        semer({
          contactEnvoyeAt: new Date("2027-01-10T12:00:00Z"),
          recueAt: new Date("2027-01-04T10:00:00Z"),
        }),
        avenant()
      ),
      { prisAt: new Date("2027-02-09T13:00:00Z") },
    ],
  ])("%s : refusée, confirmation habituelle, aucune ligne", async (_nom, preparer, o) => {
    preparer();
    const r = await valider(o);
    expect(r).toMatchObject({
      ok: false,
      message: expect.stringMatching(/confirmation habituelle/),
    });
    expect(bd.presentations[0]!["statut"]).toBe("reservee");
    expect(bd.reservations).toHaveLength(0);
    expect(bd.annonces).toHaveLength(0);
  });

  it("contact revenu en erreur : le silence est suspendu, la réservation compte", async () => {
    semer({
      contactEnvoyeAt: new Date("2027-01-10T12:00:00Z"),
      recueAt: new Date("2027-01-04T10:00:00Z"),
    });
    avenant();
    bd.rebonds.push("p1");
    expect((await valider({ prisAt: new Date("2027-02-09T13:00:00Z") })).ok).toBe(true);
  });

  it("réservé après le 60e jour : refusée", async () => {
    semer();
    avenant();
    bd.rebonds.push("p1");
    const r = await valider({ prisAt: new Date("2027-03-11T00:00:00Z") });
    expect(r).toEqual({ ok: false, message: messageMotifRefuse("pris_apres_reservation") });
    expect(bd.reservations).toHaveLength(0);
  });

  it("une déclaration plus ancienne d'un autre apporteur passe en premier : rien n'est écrit", async () => {
    semer();
    avenant();
    entreprise("p2", A2, { recueAt: new Date("2027-01-05T10:00:00Z") });
    expect(await valider()).toEqual({ ok: false, message: MESSAGE_AUTRE_APPORTEUR });
    expect(bd.reservations.map((r) => r["presentationId"])).toEqual(["p2"]);
  });

  // Deux refus d'unicité, deux messages : un double clic se réessaie, un rendez-vous déjà utilisé s'écarte.
  it.each<[string, unknown, RegExp]>([
    ["ligne née entre-temps", ["presentation_id"], /réessayez/],
    ["cause inconnue", undefined, /réessayez/],
    ["rendez-vous déjà utilisé (colonnes)", ["rendez_vous_cle"], /déjà validé une autre/],
    [
      "rendez-vous déjà utilisé (nom de l'index)",
      "presentation_reservation_rendez_vous_cle_key",
      /déjà validé une autre/,
    ],
  ])("refus d'unicité, %s", async (_nom, target, message) => {
    semer();
    avenant();
    const creer = vi
      .spyOn(tx.presentationReservation, "create")
      .mockRejectedValueOnce(
        Object.assign(new Error("unique"), { code: "P2002", meta: { target } }),
      );
    expect(await valider()).toMatchObject({ ok: false, message: expect.stringMatching(message) });
    expect(bd.presentations[0]!["statut"]).toBe("reservee");
    creer.mockRestore();
  });

  describe("lireRendezVousADecider", () => {
    const proposer = (o: Ligne = {}) =>
      bd.propositions.push({
        id: "x1",
        presentationId: "p1",
        rendezVousCle: "calendly:x1",
        prisAt: RESERVEE,
        rendezVousAt: null,
        ecarteeAt: null,
        retenueAt: null,
        ...o,
      });
    const aDecider = async () => [...(await lireRendezVousADecider(["p1"]))];
    beforeEach(() => {
      semer();
      bd.propositions.length = 0;
      avenant();
    });

    it("réservé avant la date du silence : à décider ; écarté : non", async () => {
      proposer();
      expect(await aDecider()).toEqual(["p1"]);
      bd.propositions[0]!["ecarteeAt"] = JOUR_J;
      expect(await aDecider()).toEqual([]);
    });

    it.each<[string, () => void]>([
      ["réservé avant l'effet", () => proposer({ prisAt: new Date("2027-01-31T10:00:00Z") })],
      ["réservé après le silence", () => proposer({ prisAt: new Date("2027-02-20T10:00:00Z") })],
      ["sans avenant", () => (proposer(), (bd.avenants.length = 0))],
      ["réglage éteint", () => (proposer(), vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", ""))],
    ])("%s : la confirmation habituelle continue", async (_nom, preparer) => {
      preparer();
      expect(await aDecider()).toEqual([]);
    });

    it("contact revenu en erreur : la date du silence ne compte plus", async () => {
      proposer({ prisAt: new Date("2027-02-20T10:00:00Z") });
      bd.rebonds.push("p1");
      expect(await aDecider()).toEqual(["p1"]);
    });

    it("rencontre saisie après le silence mais tenue avant : à décider", async () => {
      proposer({
        rendezVousCle: "rencontre:x1",
        prisAt: new Date("2027-02-20T10:00:00Z"),
        rendezVousAt: RESERVEE,
      });
      expect(await aDecider()).toEqual(["p1"]);
    });
  });
});
