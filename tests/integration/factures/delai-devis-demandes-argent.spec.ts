/**
 * REFONTE-488 — chaque chemin de demande d'argent, sur vrai Postgres : refus à J+7 23 h 59 (Paris),
 * accord à J+8 0 h. Devis signé des deux parties le 02/03/2027, argent possible le 10/03.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { journal, envois } = vi.hoisted(() => ({
  journal: [] as Array<{ action: string; targetId?: string }>,
  envois: [] as Array<{ template: string }>,
}));

vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => ({ userId: null, role: "super_admin" }),
  requireAdminRead: async () => ({ userId: null, role: "super_admin" }),
  requireHabilitation: async () => ({ userId: null, role: "super_admin" }),
  logQualiopiActivity: async (e: { action: string; targetId?: string }) => {
    journal.push(e);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/server/queue/queues", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  enqueueEmail: async (template: string) => {
    envois.push({ template });
    return { enqueued: true };
  },
}));
vi.mock("@/server/qualiopi/documents/documents-service", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  generateDocument: async () => {
    throw new Error("pas de PDF dans cet essai");
  },
}));
vi.mock("@/server/qualiopi/documents/organisme", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  getOrganismeIdentite: async () => ({ raisonSociale: "Organisme d'essai" }),
}));
vi.mock("@/server/qualiopi/documents/conformite", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  assertOrganismeComplet: () => {},
  champsIdentiteManquants: () => [],
}));

import { PrismaClient } from "../../../prisma/generated/client";
import { setAcompteAction } from "../../../src/server/actions/qualiopi/audit-missions";
import { genererFactureCoachingAction } from "../../../src/server/actions/qualiopi/coaching-facturation";
import {
  changerStatutPlanAction,
  creerPlanRecurrentAction,
  emettreFactureBrouillonAction,
  enregistrerPaiementFactureAction,
  envoyerRelanceAction,
  genererFactureDepuisDevisAction,
  genererFactureLibreAction,
} from "../../../src/server/actions/qualiopi/facturation-hub";
import { genererFactureParInscriptionAction } from "../../../src/server/actions/qualiopi/factures-inter";
import { genererFactureFormationAction } from "../../../src/server/actions/qualiopi/financements";
import { RELECTURES_AU_DEPART } from "../../../src/server/email/relecture-au-depart";
import { formationCronsHandler } from "../../../src/server/queue/workers/qualiopi-formation-crons-worker";
import { refusPaiementDevis } from "../../../src/server/qualiopi/devis/retractation/garde-paiement";
import { figerDecision } from "../../../src/server/qualiopi/devis/retractation/decision-figee";
import { genererFacturesDuLendemain } from "../../../src/server/qualiopi/financements/facture-auto-session";
import { preparerEnvoiFactureEmail } from "../../../src/server/qualiopi/financements/facture-envoi-email";

const db = new PrismaClient();
const HASH = "a".repeat(64);
const suffixe = () => randomUUID().slice(0, 10).toUpperCase();
const SIGNE_LE = new Date("2027-03-02T14:00:00Z");
const J7 = new Date("2027-03-09T22:59:00Z"); // 09/03 23 h 59 à Paris
const J8 = new Date("2027-03-09T23:00:00Z"); // 10/03 0 h à Paris
const REFUS = /Aucun paiement avant le 10\/03\/2027/;

const PROTEGEE = figerDecision({
  lieu: "sur_place",
  effectif: 3,
  source: "saisie",
  remisEnRendezVous: false,
});
let formationId = "";

beforeAll(async () => {
  if (!process.env["DATABASE_URL"]) throw new Error("DATABASE_URL (base d'essai) est obligatoire.");
  const s = suffixe();
  const offre = await db.offreSite.create({
    data: {
      code: `T488-${s}`,
      titreFr: "Offre d'essai",
      slug: `t488-${s.toLowerCase()}`,
      formatPedagogique: "collectif_1jour",
      publicViseFr: "Public",
      dureeHeuresMin: 7,
      dureeHeuresMax: 7,
      tarifType: "fixe",
      promessePrincipaleFr: "Promesse",
      anglePedagogiqueFr: "Angle",
    },
  });
  formationId = (
    await db.formation.create({
      data: {
        numero: `T488-${s}`,
        titre: "Formation d'essai",
        slug: `t488-f-${s.toLowerCase()}`,
        offreSiteId: offre.id,
        dureeHeures: 7,
      },
    })
  ).id;
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(J7);
  journal.length = 0;
  envois.length = 0;
});

afterAll(async () => {
  vi.useRealTimers();
  await db.$disconnect();
});

// ── Données ──────────────────────────────────────────────────────────────────

const client = () =>
  db.client.create({
    data: {
      numero: `T488-C-${suffixe()}`,
      raisonSociale: `Atelier ${suffixe()}`,
      siret: "00000000000000",
      adresse: "1 rue de l'Essai, 75000 Paris",
      contactEmail: "contact@exemple.invalid",
    },
  });

interface OptionsDevis {
  metadata?: object;
  signatures?: ReadonlyArray<"client" | "axionia">;
  clientId?: string;
}

async function devis(o: OptionsDevis = {}) {
  const clientId = o.clientId ?? (await client()).id;
  const piece = await db.documentGenere.create({
    data: {
      type: "devis",
      numero: `T488-P-${suffixe()}`,
      hashSha256: HASH,
      suppressionPrevueAt: new Date("2037-01-01"),
      metadata: (o.metadata ?? { retractation: PROTEGEE }) as never,
    },
  });
  for (const partie of o.signatures ?? ["client", "axionia"]) await signer(piece.id, partie);
  return db.devis.create({
    data: {
      numero: `T488-D-${suffixe()}`,
      clientId,
      activite: "implementation",
      lignes: [{ designation: "Mise en place", quantite: 1, prixUnitaireHtCents: 100_000 }],
      montantTotalHtCents: 100_000,
      mentionTva: "TVA 20 %",
      statut: "accepte",
      acceptedAt: SIGNE_LE,
      dateValidite: new Date("2027-12-31"),
      documentGenereId: piece.id,
    },
  });
}

async function signer(documentGenereId: string, partie: "client" | "axionia", signeAt = SIGNE_LE) {
  const precedente = await db.documentSignature.findFirst({
    where: { documentGenereId },
    orderBy: { createdAt: "desc" },
    select: { selfHash: true },
  });
  return db.documentSignature.create({
    data: {
      documentGenereId,
      provider: "interne",
      partie,
      signataireNom: "Signataire d'essai",
      methode: "confirmation_accessible",
      documentHashSha256: HASH,
      selfHash: randomUUID().replace(/-/g, "").padEnd(64, "0"),
      hashVersion: 1,
      mentionVersion: "1",
      consentementVersion: "1",
      signeAt,
      suppressionPrevueAt: new Date("2037-01-01"),
      prevHash: precedente?.selfHash ?? null,
    },
  });
}

const facture = (data: Record<string, unknown>) =>
  db.factureFormation.create({
    data: {
      numero: `T488-F-${suffixe()}`,
      activite: "implementation",
      destinataire: "entreprise",
      destinataireNom: "Atelier d'essai",
      montantHtCents: 100_000,
      montantTvaCents: 20_000,
      montantTtcCents: 120_000,
      regimeTva: "assujetti",
      lignes: [{ designation: "Mise en place", quantite: 1, prixUnitaireHtCents: 100_000 }],
      statut: "emise",
      emiseAt: new Date("2027-03-01"),
      echeanceAt: new Date("2027-03-05"),
      ...data,
    } as never,
  });

const session = (clientId: string, devisId: string | null, extra: object = {}) =>
  db.trainingSession.create({
    data: {
      numero: `T488-S-${suffixe()}`,
      titreSession: "Session d'essai",
      formationId,
      clientId,
      devisId,
      dateDebut: new Date("2027-03-08T08:00:00Z"),
      dateFin: new Date("2027-03-08T15:00:00Z"),
      modalite: "presentiel",
      statut: "realisee",
      montantHtCents: 100_000,
      nbParticipantsPrevus: 1,
      ...extra,
    } as never,
  });

const nbFactures = (where: object) => db.factureFormation.count({ where: where as never });

/** Appelle au J+7 (refus attendu), puis au J+8 (accord attendu). */
async function aLaBorne<T>(appel: () => Promise<T>): Promise<{ avant: T; apres: T }> {
  vi.setSystemTime(J7);
  const avant = await appel();
  vi.setSystemTime(J8);
  const apres = await appel();
  return { avant, apres };
}

const erreur = (r: unknown) => (r as { error?: string }).error;

// ── La garde ─────────────────────────────────────────────────────────────────

describe("la garde lit la pièce", () => {
  it("décision absente, ou non protégée : permis", async () => {
    const libre = figerDecision({
      lieu: "a_distance",
      effectif: null,
      source: null,
      remisEnRendezVous: false,
    });
    for (const metadata of [{}, { retractation: libre }]) {
      const d = await devis({ metadata, signatures: [] });
      expect(await refusPaiementDevis(d.id)).toBeNull();
    }
  });

  it("décision illisible : refus", async () => {
    const d = await devis({ metadata: { retractation: {} } });
    vi.setSystemTime(J8);
    expect((await refusPaiementDevis(d.id))?.motif).toBe("illisible");
  });

  it.each([["client"], ["axionia"]] as const)("seulement « %s » : refus", async (partie) => {
    const d = await devis({ signatures: [partie] });
    vi.setSystemTime(J8);
    const refus = await refusPaiementDevis(d.id);
    expect(refus?.message).toContain("pas encore signé des deux parties");
  });

  it("le délai part de la DERNIÈRE signature", async () => {
    const d = await devis({ signatures: ["client"] });
    await signer(d.documentGenereId!, "axionia", new Date("2027-03-04T09:00:00Z"));
    vi.setSystemTime(J8);
    expect((await refusPaiementDevis(d.id))?.possibleLe).toBe("2027-03-12");
  });

  it("particulier : inchangé", async () => {
    const d = await devis({ signatures: [] });
    await db.client.update({ where: { id: d.clientId }, data: { type: "particulier" } });
    expect(await refusPaiementDevis(d.id)).toBeNull();
  });

  it("devis révisé : chaque version lit sa propre pièce, l'ancienne expirée ne bloque rien", async () => {
    const ancien = await devis({ signatures: [] });
    await db.devis.update({ where: { id: ancien.id }, data: { statut: "expire" } });
    const nouveau = await devis({ metadata: {}, signatures: [], clientId: ancien.clientId });
    await db.devis.update({ where: { id: nouveau.id }, data: { replacesDevisId: ancien.id } });
    expect(await refusPaiementDevis(nouveau.id)).toBeNull();
    const r = await genererFactureLibreAction({
      clientId: ancien.clientId,
      activite: "audit",
      lignes: [{ designation: "Audit", quantite: 1, prixUnitaireHtCents: 1000 }],
    });
    expect(erreur(r)).toBeUndefined();
  });
});

// ── Factures liées à un devis ────────────────────────────────────────────────

describe("émission d'une facture liée à un devis", () => {
  it("depuis le devis", async () => {
    const d = await devis();
    const { avant, apres } = await aLaBorne(() =>
      genererFactureDepuisDevisAction({ devisId: d.id, acomptePercent: 30 }),
    );
    expect(erreur(avant)).toMatch(REFUS);
    expect(erreur(apres)).toBeUndefined();
    expect(await nbFactures({ devisId: d.id })).toBe(1);
  });

  it("depuis le devis, sans décision : émise dès J+7, comme avant", async () => {
    const d = await devis({ metadata: {}, signatures: [] });
    const r = await genererFactureDepuisDevisAction({ devisId: d.id });
    expect(erreur(r)).toBeUndefined();
  });

  it("de session, au bouton", async () => {
    const d = await devis();
    const s = await session(d.clientId, d.id);
    const { avant, apres } = await aLaBorne(() =>
      genererFactureFormationAction({
        sessionId: s.id,
        destinataire: "entreprise",
        ventilation: "forfait",
      }),
    );
    expect(erreur(avant)).toMatch(REFUS);
    expect(erreur(apres)).toBeUndefined();
    expect(await nbFactures({ sessionId: s.id })).toBe(1);
  });

  it("automatique du lendemain : attend à J+7, émet à J+8, une seule facture", async () => {
    const d = await devis();
    const s = await session(d.clientId, d.id);
    const avant = await genererFacturesDuLendemain(new Date());
    expect(avant.emises.filter((e) => e.sessionId === s.id)).toEqual([]);
    expect(avant.refusees.filter((e) => e.sessionId === s.id)).toEqual([]);
    expect(await db.activityLog.count({ where: { targetId: s.id } })).toBe(0);
    vi.setSystemTime(J8);
    const apres = await genererFacturesDuLendemain(new Date());
    expect(apres.emises.filter((e) => e.sessionId === s.id)).toHaveLength(1);
    await genererFacturesDuLendemain(new Date());
    expect(await nbFactures({ sessionId: s.id })).toBe(1);
  });

  it("par inscrit (inter)", async () => {
    const d = await devis();
    const s = await session(d.clientId, d.id, { interEntreprises: true });
    const trainee = await db.trainee.create({
      data: { nom: "Essai", prenom: "Camille", email: `t488-${suffixe()}@exemple.invalid` },
    });
    const e = await db.enrollment.create({
      data: {
        sessionId: s.id,
        traineeId: trainee.id,
        clientId: d.clientId,
        financementType: "direct",
        montantHtCents: 50_000,
      },
    });
    const { avant, apres } = await aLaBorne(() =>
      genererFactureParInscriptionAction({ enrollmentId: e.id }),
    );
    expect(erreur(avant)).toMatch(REFUS);
    expect(erreur(apres)).toBeUndefined();
    expect(await nbFactures({ enrollmentId: e.id })).toBe(1);
  });

  it("contresignature pendant l'émission : aucune facture à tort", async () => {
    const d = await devis({ signatures: ["client"] });
    const [r] = await Promise.all([
      genererFactureDepuisDevisAction({ devisId: d.id }),
      signer(d.documentGenereId!, "axionia"),
    ]);
    expect(erreur(r)).toBeDefined();
    expect(await nbFactures({ devisId: d.id })).toBe(0);
  });
});

// ── Sans devis lié ───────────────────────────────────────────────────────────

describe("sans devis lié : confirmation tant qu'un devis du client est dans son délai", () => {
  const lignes = [{ designation: "Audit", quantite: 1, prixUnitaireHtCents: 1000 }];

  it("facture libre", async () => {
    const d = await devis();
    const base = { clientId: d.clientId, activite: "audit" as const, lignes };
    const refus = await genererFactureLibreAction(base);
    expect(erreur(refus)).toContain(d.numero);
    expect(refus).toMatchObject({ devisAConfirmer: [{ id: d.id, numero: d.numero }] });
    expect(await nbFactures({ clientId: d.clientId })).toBe(0);
    const ok = await genererFactureLibreAction({ ...base, neConcernePasDevis: [d.id] });
    expect(erreur(ok)).toBeUndefined();
    expect(journal.map((j) => j.action)).toContain("facturation.delai_devis.hors_devis_confirme");
    vi.setSystemTime(J8);
    expect(erreur(await genererFactureLibreAction(base))).toBeUndefined();
  });

  it("coaching 1-to-1", async () => {
    const d = await devis();
    const trainee = await db.trainee.create({
      data: { nom: "Essai", prenom: "Sacha", email: `t488-${suffixe()}@exemple.invalid` },
    });
    const contrat = await db.coachingContract.create({
      data: {
        numero: `T488-K-${suffixe()}`,
        interventionSlug: "essai",
        montantHtCents: 50_000,
        clientId: d.clientId,
        traineeId: trainee.id,
      } as never,
    });
    const r = await genererFactureCoachingAction({ coachingContractId: contrat.id });
    expect(r.devisAConfirmer).toEqual([{ id: d.id, numero: d.numero }]);
    expect(await nbFactures({ coachingContractId: contrat.id })).toBe(0);
    vi.setSystemTime(J8);
    expect((await genererFactureCoachingAction({ coachingContractId: contrat.id })).ok).toBe(true);
  });

  it("plan créé à la main", async () => {
    const d = await devis();
    const base = {
      clientId: d.clientId,
      activite: "site_web" as const,
      lignes,
      premiereGenerationAt: "2027-04-01",
    };
    expect(erreur(await creerPlanRecurrentAction(base))).toContain(d.numero);
    expect(erreur(await creerPlanRecurrentAction({ ...base, neConcernePasDevis: [d.id] }))).toBe(
      undefined,
    );
    vi.setSystemTime(J8);
    expect(erreur(await creerPlanRecurrentAction(base))).toBeUndefined();
  });
});

// ── Abonnements ──────────────────────────────────────────────────────────────

const plan = (clientId: string, devisId: string, statut: "actif" | "pause") =>
  db.planRecurrent.create({
    data: {
      clientId,
      devisId,
      nature: "maintenance",
      activite: "site_web",
      lignes: [{ designation: "Maintenance", quantite: 1, prixUnitaireHtCents: 1000 }],
      prochaineGenerationAt: new Date("2027-04-01"),
      statut,
    },
  });

describe("abonnements", () => {
  it("passage à actif", async () => {
    const d = await devis();
    const p = await plan(d.clientId, d.id, "pause");
    const { avant, apres } = await aLaBorne(() =>
      changerStatutPlanAction({ planId: p.id, statut: "actif" }),
    );
    expect(erreur(avant)).toMatch(REFUS);
    expect(erreur(apres)).toBeUndefined();
  });

  it("émission d'un brouillon", async () => {
    const d = await devis();
    const p = await plan(d.clientId, d.id, "actif");
    const f = await facture({
      numero: `BROUILLON-${suffixe()}`,
      clientId: d.clientId,
      planRecurrentId: p.id,
      statut: "brouillon",
      emiseAt: null,
      echeanceAt: null,
    });
    const { avant, apres } = await aLaBorne(() =>
      emettreFactureBrouillonAction({ factureId: f.id }),
    );
    expect(erreur(avant)).toMatch(REFUS);
    expect(erreur(apres)).toBeUndefined();
  });
});

// ── Messages ─────────────────────────────────────────────────────────────────

async function factureLiee(extra: object = {}) {
  const d = await devis();
  const piece = await db.documentGenere.create({
    data: {
      type: "facture",
      numero: `T488-PF-${suffixe()}`,
      hashSha256: HASH,
      suppressionPrevueAt: new Date("2037-01-01"),
    },
  });
  const f = await facture({ clientId: d.clientId, devisId: d.id, documentId: piece.id, ...extra });
  return { d, f };
}

const relecture = (template: string, id: string) =>
  RELECTURES_AU_DEPART.get(template)!({ template, entityType: "FactureFormation", entityId: id });

describe("messages qui réclament", () => {
  it("e-mail de facture, à la préparation et au départ", async () => {
    const { f } = await factureLiee();
    const { avant, apres } = await aLaBorne(async () => ({
      envoi: await preparerEnvoiFactureEmail({ factureId: f.id }),
      depart: await relecture("facture-envoi", f.id),
    }));
    expect(erreur(avant.envoi)).toMatch(REFUS);
    expect(avant.depart).toMatch(REFUS);
    expect(erreur(apres.envoi)).toBeUndefined();
    expect(apres.depart).toBeNull();
    expect(envois).toHaveLength(1);
  });

  it("relance d'impayé, à l'envoi et au départ", async () => {
    const { f } = await factureLiee();
    const r = await db.relanceProposee.create({
      data: { type: "facture_retard", palier: "j1", factureFormationId: f.id, suggestion: "s" },
    });
    const { avant, apres } = await aLaBorne(async () => ({
      envoi: await envoyerRelanceAction({ relanceId: r.id, confirmationReleveBancaire: true }),
      depart: await relecture("qualiopi-relance-impayee", f.id),
    }));
    expect(erreur(avant.envoi)).toMatch(REFUS);
    expect(avant.depart).toMatch(REFUS);
    expect(erreur(apres.envoi)).toBeUndefined();
    expect(apres.depart).toBeNull();
  });

  it("propositions de relance du cron", async () => {
    const { f } = await factureLiee();
    const proposees = () => db.relanceProposee.count({ where: { factureFormationId: f.id } });
    await formationCronsHandler({
      type: "formation-crons.factures-retard",
      tick: new Date().toISOString(),
    });
    expect(await proposees()).toBe(0);
    vi.setSystemTime(J8);
    await formationCronsHandler({
      type: "formation-crons.factures-retard",
      tick: new Date().toISOString(),
    });
    expect(await proposees()).toBe(1);
  });
});

// ── Encaissement : on n'empêche rien, on signale ─────────────────────────────

describe("argent reçu trop tôt", () => {
  it("paiement saisi : enregistré, avec avertissement et trace", async () => {
    const { f } = await factureLiee();
    const saisie = (paidAt: string) =>
      enregistrerPaiementFactureAction({
        factureId: f.id,
        montantCents: 1000,
        paidAt,
        mode: "manual_wire",
      });
    const tot = await saisie("2027-03-09");
    expect(tot).toMatchObject({
      data: { avertissement: expect.stringContaining("Reçu trop tôt : à rendre") },
    });
    expect(journal.map((j) => j.action)).toContain("facturation.delai_devis.recu_trop_tot");
    vi.setSystemTime(J8);
    const ensuite = await saisie("2027-03-10");
    expect(erreur(ensuite)).toBeUndefined();
    expect((ensuite as { data: object }).data).not.toHaveProperty("avertissement");
  });

  it("« acompte reçu » sur une session", async () => {
    const d = await devis();
    const s = await session(d.clientId, d.id);
    const saisie = (dateVersement: string) =>
      setAcompteAction({ prestation: "formation", id: s.id, recu: true, dateVersement });
    expect(await saisie("2027-03-09")).toMatchObject({
      data: { avertissement: expect.stringContaining("à rendre") },
    });
    expect((await db.trainingSession.findUnique({ where: { id: s.id } }))?.acompteRecu).toBe(true);
    expect((await saisie("2027-03-10")) as object).toEqual({ data: { id: s.id } });
  });
});

// ── Ce qui reste libre ───────────────────────────────────────────────────────

describe("avoir et import : libres", () => {
  it("avoir pendant le délai", async () => {
    const { genererAvoirFacture } =
      await import("../../../src/server/qualiopi/financements/facture-libre");
    const { f } = await factureLiee();
    await genererAvoirFacture({ factureId: f.id, motif: "Erreur de facturation" });
    expect(await nbFactures({ avoirDeId: f.id })).toBe(1);
  });

  it("import d'historique pendant le délai", async () => {
    const { importerFacturesHistoriqueAction } =
      await import("../../../src/server/actions/qualiopi/facturation-hub");
    await devis();
    const numero = `HISTO-${suffixe()}`;
    const r = await importerFacturesHistoriqueAction({
      factures: [
        {
          numero,
          dateEmission: "2027-01-05",
          clientNom: `Histoire ${suffixe()}`,
          montantHtCents: 10_000,
          montantTtcCents: 12_000,
          statut: "emise",
        },
      ],
    });
    expect(erreur(r)).toBeUndefined();
    expect(await nbFactures({ numero })).toBe(1);
  });
});
