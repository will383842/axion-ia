/**
 * Changer l'entreprise d'une place, repasser une session d'inter à intra : contre un VRAI Postgres.
 *
 *   DATABASE_URL=… DIRECT_URL=… pnpm test:integration tests/integration/verrou-dossier
 *
 * Données FICTIVES, semées puis supprimées par ce fichier. Les courses sont jouées avec de vraies
 * transactions concurrentes : ce sont elles qui prouvent les verrous de ligne.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

const h = vi.hoisted(() => ({
  userId: "",
  /** Exécuté entre la LECTURE de l'inscription et la CRÉATION de la facture. */
  pendantEmission: null as null | (() => Promise<void>),
  /** Exécuté dans la transaction qui vient de verrouiller une inscription. */
  placeVerrouillee: null as null | ((tx: Tx) => Promise<void>),
  /** Exécuté pendant l'émission d'un devis, qui tient déjà ses sessions. */
  devisVerrouille: null as null | (() => Promise<void>),
  /** Exécuté dans la transaction qui vient de verrouiller une session (report, bascule). */
  sessionVerrouillee: null as null | (() => Promise<void>),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/server/actions/knowledge/_guards", () => {
  const s = async () => ({ userId: h.userId, role: "super_admin", email: "dir@exemple.invalid" });
  return {
    requireAdminRead: s,
    requireAdminWrite: s,
    requireAdminPublish: s,
    requireAdminDelete: s,
    requireSuperAdmin: s,
  };
});
vi.mock("@/server/qualiopi/sessions/reaffectation", async (original) => {
  const vrai = await original<typeof import("@/server/qualiopi/sessions/reaffectation")>();
  return {
    ...vrai,
    verrouillerInscription: async (tx: Tx, id: string) => {
      const place = await vrai.verrouillerInscription(tx, id);
      await h.placeVerrouillee?.(tx);
      return place;
    },
    verrouillerSession: async (tx: Tx, id: string) => {
      const session = await vrai.verrouillerSession(tx, id);
      await h.sessionVerrouillee?.();
      return session;
    },
    refusDevisPlacesFacturees: async (...a: Parameters<typeof vrai.refusDevisPlacesFacturees>) => {
      await h.devisVerrouille?.();
      return vrai.refusDevisPlacesFacturees(...a);
    },
  };
});
vi.mock("@/server/qualiopi/documents/organisme", async (original) => ({
  ...(await original<typeof import("@/server/qualiopi/documents/organisme")>()),
  getOrganismeIdentite: async () => {
    await h.pendantEmission?.();
    return {};
  },
}));
vi.mock("@/server/qualiopi/documents/conformite", async (original) => ({
  ...(await original<typeof import("@/server/qualiopi/documents/conformite")>()),
  champsIdentiteManquants: () => [],
  assertOrganismeComplet: () => undefined,
}));

import { prisma } from "@/lib/prisma";
import {
  setEnrollmentFinancementAction,
  setSessionInterEntreprisesAction,
} from "@/server/actions/qualiopi/inter-entreprises";
import {
  apercuFactureDepuisDevisAction,
  genererAvoirAction,
  genererFactureDepuisDevisAction,
} from "@/server/actions/qualiopi/facturation-hub";
import { genererFactureParInscriptionAction } from "@/server/actions/qualiopi/factures-inter";
import { enregistrerPaiementFacture } from "@/server/qualiopi/financements/facture-libre";
import { emettreFactureFormationSession } from "@/server/qualiopi/financements/facture-formation-emission";
import { enrollTraineeAction } from "@/server/actions/qualiopi/enrollments";
import { REFUS_FACTURE_SESSION_INTER } from "@/server/qualiopi/financements/inter-entreprises";
import { reportSessionAction } from "@/server/actions/qualiopi/sessions-recurrentes";
import {
  alignerDossiersSurSubrogation,
  enregistrerMontantAccorde,
  transitionnerDossier,
} from "@/server/qualiopi/financements/dossier-financement";

/**
 * Comme l'écran : aperçu, puis émission avec les montants affichés. Les crochets des courses sont
 * suspendus pendant l'aperçu : ils visent l'émission. Un refus de l'aperçu est celui de l'émission.
 */
async function confirmerDevis(entree: { devisId: string; acomptePercent?: number }) {
  const demande = {
    nature: entree.acomptePercent === undefined ? "solde" : "acompte",
    ...entree,
  };
  const { pendantEmission, placeVerrouillee, devisVerrouille, sessionVerrouillee } = h;
  h.pendantEmission = h.placeVerrouillee = h.devisVerrouille = h.sessionVerrouillee = null;
  const apercu = await apercuFactureDepuisDevisAction(demande);
  Object.assign(h, { pendantEmission, placeVerrouillee, devisVerrouille, sessionVerrouillee });
  const montants =
    "data" in apercu ? apercu.data : { htCents: 0, ttcCents: 0, dejaFactureHtCents: 0 };
  return genererFactureDepuisDevisAction({
    ...demande,
    montantHtConfirmeCents: montants.htCents,
    montantTtcConfirmeCents: montants.ttcCents,
    dejaFactureConfirmeCents: montants.dejaFactureHtCents,
  });
}

const SIREN_A = "732829320";
const SIREN_B = "552100554";
const marque = `REAFF-${randomUUID().slice(0, 8)}`;
const ids = {
  offre: "",
  formation: "",
  a: "",
  b: "",
  sessions: [] as string[],
  particuliers: [] as string[],
};
const stagiaires: string[] = [];
let compteur = 0;
const suivant = () => `${marque}-${++compteur}`;

async function session(p: { inter: boolean; clientId: string | null }): Promise<string> {
  const s = await prisma.trainingSession.create({
    data: {
      numero: suivant(),
      titreSession: "Session d'essai",
      formationId: ids.formation,
      dateDebut: new Date("2027-03-01T09:00:00Z"),
      dateFin: new Date("2027-03-01T17:00:00Z"),
      modalite: "presentiel",
      montantHtCents: 100_000,
      nbParticipantsPrevus: 2,
      interEntreprises: p.inter,
      clientId: p.clientId,
    },
    select: { id: true },
  });
  ids.sessions.push(s.id);
  return s.id;
}

async function inscription(
  sessionId: string,
  clientId: string | null,
  statut: "planifiee" | "abandon" | "exclu" = "planifiee",
): Promise<{ id: string; traineeId: string; sessionId: string }> {
  const t = await prisma.trainee.create({
    data: { nom: "Essai", prenom: "Alex", email: `${suivant()}@exemple.invalid` },
    select: { id: true },
  });
  stagiaires.push(t.id);
  const e = await prisma.enrollment.create({
    data: {
      sessionId,
      traineeId: t.id,
      clientId,
      statut,
      ...(statut === "planifiee" ? {} : { sortieAt: new Date(), sortieMotif: "Départ (essai)" }),
    },
    select: { id: true },
  });
  return { id: e.id, traineeId: t.id, sessionId };
}

const donneesFacture = (
  e: { id: string; sessionId: string },
  p: {
    siret?: string;
    statut?: "brouillon" | "emise" | "annulee";
    ht?: number;
    avoirDeId?: string;
    geste?: boolean;
    /** Facture de la session entière, sans inscription. */
    globale?: boolean;
  } = {},
) => ({
  numero: suivant(),
  sessionId: e.sessionId,
  ...(p.avoirDeId
    ? { avoirDeId: p.avoirDeId, gesteCommercial: p.geste === true }
    : p.globale === true
      ? {}
      : { enrollmentId: e.id }),
  destinataire: "entreprise" as const,
  destinataireNom: "Entreprise d'essai",
  destinataireSiret: p.siret ?? null,
  montantHtCents: p.ht ?? 100_000,
  statut: p.statut ?? ("emise" as const),
});

const facture = (...a: Parameters<typeof donneesFacture>) =>
  prisma.factureFormation.create({ data: donneesFacture(...a), select: { id: true } });

const piece = (
  e: { traineeId: string; sessionId: string },
  type: "attestation" | "attestation_partielle" | "certificat_realisation" | "convocation",
  p: { annulee?: boolean; specimen?: boolean } = {},
) =>
  prisma.documentGenere.create({
    data: {
      type,
      numero: suivant(),
      sessionId: e.sessionId,
      traineeId: e.traineeId,
      hashSha256: "0".repeat(64),
      suppressionPrevueAt: new Date("2040-01-01"),
      ...(p.annulee ? { annuleeAt: new Date(), annuleeMotif: "Annulée pour l'essai" } : {}),
      ...(p.specimen ? { metadata: { specimen: true } } : { metadata: { renderData: {} } }),
    },
  });

const employeur = async (id: string) =>
  (await prisma.enrollment.findUniqueOrThrow({ where: { id }, select: { clientId: true } }))
    .clientId;
const estInter = async (id: string) =>
  (
    await prisma.trainingSession.findUniqueOrThrow({
      where: { id },
      select: { interEntreprises: true },
    })
  ).interEntreprises;
const traces = (targetId: string) =>
  prisma.activityLog.findMany({ where: { targetId }, orderBy: { createdAt: "asc" } });

/**
 * Attend qu'une autre connexion soit BLOQUÉE par un verrou que tient `tx` (lu dans `pg_locks`),
 * au lieu de dormir un temps fixe. Si `action` se termine sans jamais attendre, le verrou manque.
 */
async function attendreUnBloque(tx: Tx, action: Promise<unknown>): Promise<void> {
  let finie = false;
  const fin = () => void (finie = true);
  action.then(fin, fin);
  const [moi] = await tx.$queryRaw<[{ pid: number }]>`SELECT pg_backend_pid() AS pid`;
  const limite = Date.now() + 4_000; // sous le délai de 5 s d'une transaction Prisma
  while (Date.now() < limite) {
    const [{ n }] = await prisma.$queryRaw<[{ n: number }]>`
      SELECT count(*)::int AS n FROM pg_locks
      WHERE NOT granted AND ${moi.pid}::int = ANY(pg_blocking_pids(pid))`;
    if (n > 0) return;
    if (finie) throw new Error("l'action s'est terminée sans attendre le verrou");
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error("aucune connexion bloquée par cette transaction");
}

/** Garde `travail` dans une transaction ouverte, lance `action`, valide, puis rend son résultat. */
async function pendantUneTransaction<T>(
  travail: (tx: Tx) => Promise<unknown>,
  action: () => Promise<T>,
): Promise<T> {
  let enCours!: Promise<T>;
  await prisma.$transaction(async (tx) => {
    await travail(tx);
    enCours = action();
    await attendreUnBloque(tx, enCours);
  });
  return enCours;
}

beforeAll(async () => {
  const admin = await prisma.adminUser.create({
    data: { name: "Direction (essai)", email: `${marque}@exemple.invalid`, passwordHash: "x" },
    select: { id: true },
  });
  h.userId = admin.id;
  const offre = await prisma.offreSite.create({
    data: {
      code: marque,
      titreFr: "Offre d'essai",
      slug: marque.toLowerCase(),
      formatPedagogique: "collectif_1jour",
      publicViseFr: "Public",
      dureeHeuresMin: 7,
      dureeHeuresMax: 7,
      tarifType: "fixe",
      promessePrincipaleFr: "Promesse",
      anglePedagogiqueFr: "Angle",
    },
    select: { id: true },
  });
  ids.offre = offre.id;
  const formation = await prisma.formation.create({
    data: {
      numero: marque,
      titre: "Formation d'essai",
      slug: marque.toLowerCase(),
      offreSiteId: offre.id,
      dureeHeures: 7,
    },
    select: { id: true },
  });
  ids.formation = formation.id;
  const client = (nom: string, siren: string) =>
    prisma.client.create({
      data: { numero: suivant(), raisonSociale: nom, siren, siret: `${siren}00013` },
      select: { id: true },
    });
  ids.a = (await client("Entreprise A (essai)", SIREN_A)).id;
  ids.b = (await client("Entreprise B (essai)", SIREN_B)).id;
});

beforeEach(() => {
  h.pendantEmission = null;
  h.placeVerrouillee = null;
  h.devisVerrouille = null;
  h.sessionVerrouillee = null;
});

afterAll(async () => {
  const desSessions = { sessionId: { in: ids.sessions } };
  await prisma.payment.deleteMany({ where: { factureFormation: { is: desSessions } } });
  await prisma.factureFormation.deleteMany({ where: { ...desSessions, avoirDeId: { not: null } } });
  // Un avoir émis par la console ne porte pas la session de sa facture.
  await prisma.factureFormation.deleteMany({ where: { avoirDe: { is: desSessions } } });
  await prisma.factureFormation.deleteMany({ where: desSessions });
  await prisma.documentGenere.deleteMany({ where: desSessions });
  await prisma.formationTransition.deleteMany({ where: desSessions });
  await prisma.dossierFinancement.deleteMany({
    where: { trainingSessionId: { in: ids.sessions } },
  });
  const desDevis = { devis: { numero: { startsWith: marque } } };
  await prisma.factureFormation.deleteMany({ where: { avoirDe: { is: desDevis } } });
  await prisma.factureFormation.deleteMany({ where: desDevis });
  await prisma.trainingSession.deleteMany({ where: { formationId: ids.formation } });
  await prisma.devis.deleteMany({ where: { numero: { startsWith: marque } } });
  await prisma.trainee.deleteMany({ where: { id: { in: stagiaires } } });
  await prisma.client.deleteMany({ where: { id: { in: [ids.a, ids.b, ...ids.particuliers] } } });
  await prisma.formation.deleteMany({ where: { id: ids.formation } });
  await prisma.offreSite.deleteMany({ where: { id: ids.offre } });
  await prisma.activityLog.deleteMany({ where: { adminUserId: h.userId } });
  await prisma.adminUser.deleteMany({ where: { id: h.userId } });
  await prisma.$disconnect();
});

describe("changer l'entreprise d'une place", () => {
  const changer = (enrollmentId: string, clientId: string | null) =>
    setEnrollmentFinancementAction({ enrollmentId, clientId });

  async function place(clientId: string | null) {
    return inscription(await session({ inter: true, clientId: null }), clientId);
  }

  it("sans aucune pièce : le changement passe, et la trace garde l'ancien et le nouvel employeur", async () => {
    const e = await place(ids.a);
    expect(await changer(e.id, ids.b)).toEqual({ data: { enrollmentId: e.id } });
    expect(await employeur(e.id)).toBe(ids.b);
    const [t] = await traces(e.id);
    expect(t).toMatchObject({
      action: "qualiopi.enrollment.financement",
      adminUserId: h.userId,
      changes: { clientId: ids.b, employeur: { avant: ids.a, apres: ids.b } },
    });
  });

  it.each(["brouillon", "emise"] as const)(
    "facture « %s » : refus, rien n'est écrit",
    async (s) => {
      const e = await place(ids.a);
      await facture(e, { statut: s, siret: `${SIREN_A}00013` });
      for (const vers of [ids.b, null]) {
        const r = await setEnrollmentFinancementAction({
          enrollmentId: e.id,
          clientId: vers,
          montantHtEuros: 12,
        });
        expect(r).toEqual({ error: expect.stringMatching(/facture.*avoir/i) });
      }
      const relu = await prisma.enrollment.findUniqueOrThrow({ where: { id: e.id } });
      expect(relu).toMatchObject({ clientId: ids.a, montantHtCents: null });
      expect(await traces(e.id)).toEqual([]);
    },
  );

  it("facture annulée : ne bloque pas", async () => {
    const e = await place(ids.a);
    await facture(e, { statut: "annulee" });
    expect(await changer(e.id, ids.b)).toHaveProperty("data");
  });

  it("avoir total : ne bloque pas ; avoir partiel ou avoir annulé : bloque", async () => {
    const total = await place(ids.a);
    const f = await facture(total);
    await facture(total, { avoirDeId: f.id, ht: -100_000 });
    expect(await changer(total.id, ids.b)).toHaveProperty("data");

    const partiel = await place(ids.a);
    const g = await facture(partiel);
    await facture(partiel, { avoirDeId: g.id, ht: -99_999 });
    expect(await changer(partiel.id, ids.b)).toHaveProperty("error");

    const annule = await place(ids.a);
    const k = await facture(annule);
    await facture(annule, { avoirDeId: k.id, ht: -100_000, statut: "annulee" });
    expect(await changer(annule.id, ids.b)).toHaveProperty("error");
  });

  it.each(["attestation", "attestation_partielle", "certificat_realisation"] as const)(
    "%s émise : refus ; annulée ou spécimen : permis",
    async (type) => {
      const e = await place(ids.a);
      await piece(e, type, { annulee: true });
      await piece(e, type, { specimen: true });
      expect(await changer(e.id, ids.b)).toHaveProperty("data");
      await piece(e, type);
      expect(await changer(e.id, ids.a)).toEqual({
        error: expect.stringMatching(/attestation ou un certificat.*Annulez/i),
      });
      expect(await employeur(e.id)).toBe(ids.b);
    },
  );

  it("la pièce d'un autre stagiaire, d'une autre session, ou une convocation ne bloquent pas", async () => {
    const e = await place(ids.a);
    const voisin = await inscription(e.sessionId, ids.a);
    await piece(voisin, "attestation");
    await facture(voisin);
    await piece({ ...e, sessionId: voisin.sessionId }, "convocation");
    const ailleurs = await session({ inter: true, clientId: null });
    await piece({ traineeId: e.traineeId, sessionId: ailleurs }, "attestation");
    expect(await changer(e.id, ids.b)).toHaveProperty("data");
  });

  it("même employeur : les autres champs restent modifiables malgré la facture", async () => {
    const e = await place(ids.a);
    await facture(e);
    await piece(e, "attestation");
    const r = await setEnrollmentFinancementAction({
      enrollmentId: e.id,
      clientId: ids.a,
      montantHtEuros: 250,
      numeroDossierOpco: "D-1",
    });
    expect(r).toHaveProperty("data");
    expect(await prisma.enrollment.findUniqueOrThrow({ where: { id: e.id } })).toMatchObject({
      clientId: ids.a,
      montantHtCents: 25_000,
      numeroDossierOpco: "D-1",
    });
    const vide = await place(null);
    await facture(vide);
    expect(await changer(vide.id, null)).toHaveProperty("data");
  });

  it("aucun employeur → l'entreprise facturée (même SIREN) : permis ; une autre, ou SIRET absent : refus", async () => {
    const e = await place(null);
    await facture(e, { siret: "732 829 320 00099" });
    expect(await changer(e.id, ids.b)).toHaveProperty("error");
    expect(await changer(e.id, ids.a)).toHaveProperty("data");

    const sansSiret = await place(null);
    await facture(sansSiret, { siret: `${SIREN_A}00013` });
    await facture(sansSiret);
    expect(await changer(sansSiret.id, ids.a)).toHaveProperty("error");
  });

  it("aucun employeur, session intra de A et attestation, passée en inter : B refusé, A permis", async () => {
    const s = await session({ inter: false, clientId: ids.a });
    const e = await inscription(s, null);
    await piece(e, "attestation");
    expect(
      await setSessionInterEntreprisesAction({ sessionId: s, interEntreprises: true }),
    ).toHaveProperty("data");
    expect(await changer(e.id, ids.b)).toEqual({
      error: expect.stringMatching(/attestation ou un certificat/i),
    });
    expect(await employeur(e.id)).toBeNull();
    expect(await changer(e.id, ids.a)).toHaveProperty("data");
  });

  it("aucun employeur, session de A : pièce annulée ou spécimen, B permis", async () => {
    const e = await inscription(await session({ inter: true, clientId: ids.a }), null);
    await piece(e, "attestation", { annulee: true });
    await piece(e, "certificat_realisation", { specimen: true });
    expect(await changer(e.id, ids.b)).toHaveProperty("data");
  });

  it("aucun employeur, session sans client et attestation : permis", async () => {
    const e = await place(null);
    await piece(e, "attestation");
    expect(await changer(e.id, ids.b)).toHaveProperty("data");
  });

  it("d'une entreprise à celle de la facture : refus (l'exception ne vaut que depuis « aucun »)", async () => {
    const e = await place(ids.b);
    await facture(e, { siret: `${SIREN_A}00013` });
    expect(await changer(e.id, ids.a)).toHaveProperty("error");
  });

  it("trace impossible à écrire : le changement est annulé avec elle", async () => {
    const e = await place(ids.a);
    const vrai = h.userId;
    h.userId = randomUUID(); // aucun compte : la clé étrangère du journal refuse
    const r = await changer(e.id, ids.b).finally(() => (h.userId = vrai));
    expect(r).toHaveProperty("error");
    expect(await employeur(e.id)).toBe(ids.a);
  });

  it("COURSE : une facture en cours d'écriture est attendue, puis bloque", async () => {
    const e = await place(ids.a);
    const r = await pendantUneTransaction(
      (tx) => tx.factureFormation.create({ data: donneesFacture(e) }),
      () => changer(e.id, ids.b),
    );
    expect(r).toHaveProperty("error");
    expect(await employeur(e.id)).toBe(ids.a);
  });

  it("COURSE : l'employeur change pendant l'émission → la facture n'est pas créée à l'ancien nom", async () => {
    const e = await place(ids.a);
    await prisma.enrollment.update({
      where: { id: e.id },
      data: { financementType: "direct", montantHtCents: 50_000 },
    });
    h.pendantEmission = async () => {
      h.pendantEmission = null;
      expect(await changer(e.id, ids.b)).toHaveProperty("data");
    };
    expect(await genererFactureParInscriptionAction({ enrollmentId: e.id })).toEqual({
      error: expect.stringMatching(/vient de changer/),
    });
    expect(await prisma.factureFormation.count({ where: { enrollmentId: e.id } })).toBe(0);
    // Relancée, elle part au nom de la nouvelle entreprise.
    expect(await genererFactureParInscriptionAction({ enrollmentId: e.id })).toHaveProperty("data");
    expect(
      await prisma.factureFormation.findFirstOrThrow({ where: { enrollmentId: e.id } }),
    ).toMatchObject({ destinataireSiret: `${SIREN_B}00013`, statut: "emise" });
  });
});

describe("refacturer une place", () => {
  const facturer = (enrollmentId: string) => genererFactureParInscriptionAction({ enrollmentId });
  const facturesDe = (enrollmentId: string) =>
    prisma.factureFormation.findMany({ where: { enrollmentId }, orderBy: { createdAt: "asc" } });

  async function placeFacturable() {
    const e = await inscription(await session({ inter: true, clientId: null }), ids.a);
    await prisma.enrollment.update({
      where: { id: e.id },
      data: { financementType: "direct", montantHtCents: 50_000 },
    });
    return e;
  }

  async function avecAvoir(p: { ht: number; geste?: boolean }) {
    const e = await placeFacturable();
    expect(await facturer(e.id)).toHaveProperty("data");
    const [origine] = await facturesDe(e.id);
    await facture(e, { avoirDeId: origine!.id, ...p });
    return e;
  }

  it("avoir d'annulation total : l'entreprise change, puis la place se refacture à son nom", async () => {
    const e = await avecAvoir({ ht: -50_000 });
    expect(
      await setEnrollmentFinancementAction({ enrollmentId: e.id, clientId: ids.b }),
    ).toHaveProperty("data");
    expect(await facturer(e.id)).toHaveProperty("data");
    const factures = await facturesDe(e.id);
    expect(factures.map((f) => f.destinataireSiret)).toEqual([
      `${SIREN_A}00013`,
      `${SIREN_B}00013`,
    ]);
    // La nouvelle facture est vivante : pas de troisième.
    expect(await facturer(e.id)).toEqual({ error: expect.stringContaining(factures[1]!.numero) });
  });

  it.each([
    ["partiel", { ht: -49_999 }],
    ["total de geste commercial", { ht: -50_000, geste: true }],
  ])("avoir %s : ni refacturation, ni changement d'entreprise", async (_n, avoir) => {
    const e = await avecAvoir(avoir);
    expect(await facturer(e.id)).toEqual({ error: expect.stringMatching(/déjà facturée/) });
    expect(await setEnrollmentFinancementAction({ enrollmentId: e.id, clientId: ids.b })).toEqual({
      error: expect.stringMatching(/facture.*avoir/i),
    });
    expect(await facturesDe(e.id)).toHaveLength(1);
  });

  it("COURSE : deux clics simultanés → une facture, un numéro", async () => {
    const e = await placeFacturable();
    // Les deux clics ont passé le premier contrôle quand la barrière s'ouvre.
    let arrives = 0;
    let ouvrir!: () => void;
    const barriere = new Promise<void>((r) => (ouvrir = r));
    h.pendantEmission = async () => {
      if (++arrives === 2) ouvrir();
      await barriere;
    };
    const resultats = await Promise.all([facturer(e.id), facturer(e.id)]);
    expect(arrives).toBe(2);
    const factures = await facturesDe(e.id);
    expect(factures).toHaveLength(1);
    expect(resultats.filter((r) => "data" in r)).toHaveLength(1);
    expect(resultats.filter((r) => "error" in r)).toEqual([
      { error: expect.stringContaining(`déjà facturée (${factures[0]!.numero})`) },
    ]);
    // Le refus n'a pas entamé la série : la facture suivante porte le numéro d'après.
    h.pendantEmission = null;
    const autre = await placeFacturable();
    expect(await facturer(autre.id)).toHaveProperty("data");
    const rang = (numero: string) => Number(numero.split("-").at(-1));
    const [suivante] = await facturesDe(autre.id);
    expect(rang(suivante!.numero)).toBe(rang(factures[0]!.numero) + 1);
  });
});

describe("repasser une session d'inter à intra", () => {
  const basculer = (sessionId: string, interEntreprises: boolean) =>
    setSessionInterEntreprisesAction({ sessionId, interEntreprises });

  it("toutes les places chez le client de la session : permis, avec trace avant / après", async () => {
    const s = await session({ inter: true, clientId: ids.a });
    await inscription(s, ids.a);
    expect(await basculer(s, false)).toEqual({ data: { sessionId: s } });
    expect(await estInter(s)).toBe(false);
    const [t] = await traces(s);
    expect(t).toMatchObject({
      action: "qualiopi.session.inter_entreprises",
      changes: { interEntreprises: false, avant: true, apres: false },
    });
  });

  it.each([
    ["sans employeur", () => null],
    ["d'une autre entreprise", () => ids.b],
  ])("une place %s : refus, rien n'est écrit", async (_n, autre) => {
    const s = await session({ inter: true, clientId: ids.a });
    await inscription(s, ids.a);
    await inscription(s, autre());
    expect(await basculer(s, false)).toEqual({
      error: expect.stringMatching(/^1 place .*Payeur/s),
    });
    expect(await estInter(s)).toBe(true);
    expect(await traces(s)).toEqual([]);
  });

  // Avant le 27/12/2026, une session sans client était refusée même vide : une case cochée par
  // erreur ne se décochait plus. Seule une place COMPTÉE justifie le refus.
  it("session sans client et vide : permis (case cochée par erreur)", async () => {
    const s = await session({ inter: true, clientId: null });
    expect(await basculer(s, false)).toEqual({ data: { sessionId: s } });
    expect(await estInter(s)).toBe(false);
  });

  it.each([
    ["avec employeur", () => ids.a],
    ["sans employeur", () => null],
  ])("session sans client, une place %s : refus", async (_n, qui) => {
    const s = await session({ inter: true, clientId: null });
    await inscription(s, qui());
    expect(await basculer(s, false)).toEqual({
      error: expect.stringMatching(/entreprise cliente/),
    });
    expect(await estInter(s)).toBe(true);
  });

  it("session sans client, un abandon : permis sans pièce, refus avec", async () => {
    const nue = await session({ inter: true, clientId: null });
    await inscription(nue, ids.a, "abandon");
    expect(await basculer(nue, false)).toHaveProperty("data");

    const avecPiece = await session({ inter: true, clientId: null });
    await piece(await inscription(avecPiece, ids.a, "abandon"), "attestation");
    expect(await basculer(avecPiece, false)).toHaveProperty("error");
  });

  it.each(["abandon", "exclu"] as const)(
    "place « %s » d'une autre entreprise : sans pièce, permis ; avec pièce ou facture, refus",
    async (statut) => {
      const nue = await session({ inter: true, clientId: ids.a });
      const e = await inscription(nue, ids.b, statut);
      await piece(e, "convocation", { annulee: true });
      expect(await basculer(nue, false)).toHaveProperty("data");

      const avecPiece = await session({ inter: true, clientId: ids.a });
      await piece(await inscription(avecPiece, ids.b, statut), "convocation");
      expect(await basculer(avecPiece, false)).toHaveProperty("error");

      const avecFacture = await session({ inter: true, clientId: ids.a });
      const sortie = await inscription(avecFacture, null, statut);
      const f = await facture(sortie);
      expect(await basculer(avecFacture, false)).toHaveProperty("error");
      // Un geste commercial ne l'éteint pas ; l'avoir qui annule le reste, si.
      await facture(sortie, { avoirDeId: f.id, ht: -10_000, geste: true });
      expect(await basculer(avecFacture, false)).toHaveProperty("error");
      await facture(sortie, { avoirDeId: f.id, ht: -90_000 });
      expect(await basculer(avecFacture, false)).toHaveProperty("data");
    },
  );

  it("intra → inter, et intra → intra, restent permis avec des places sans employeur", async () => {
    const s = await session({ inter: false, clientId: ids.a });
    await inscription(s, null);
    expect(await basculer(s, false)).toHaveProperty("data");
    expect(await basculer(s, true)).toHaveProperty("data");
    expect(await estInter(s)).toBe(true);
    // Inter → inter : jamais refusé non plus.
    expect(await basculer(s, true)).toHaveProperty("data");
  });

  it("trace impossible à écrire : la bascule est annulée avec elle", async () => {
    const s = await session({ inter: false, clientId: ids.a });
    const vrai = h.userId;
    h.userId = randomUUID();
    const r = await basculer(s, true).finally(() => (h.userId = vrai));
    expect(r).toHaveProperty("error");
    expect(await estInter(s)).toBe(false);
  });

  it("COURSE : un changement d'employeur en cours est attendu, puis bloque", async () => {
    const s = await session({ inter: true, clientId: ids.a });
    const e = await inscription(s, ids.a);
    const r = await pendantUneTransaction(
      (tx) => tx.enrollment.update({ where: { id: e.id }, data: { clientId: ids.b } }),
      () => basculer(s, false),
    );
    expect(r).toHaveProperty("error");
    expect(await estInter(s)).toBe(true);
  });

  it("COURSE : une inscription en cours d'ajout est attendue, puis bloque", async () => {
    const s = await session({ inter: true, clientId: ids.a });
    const t = await inscription(await session({ inter: true, clientId: null }), null);
    const r = await pendantUneTransaction(
      (tx) => tx.enrollment.create({ data: { sessionId: s, traineeId: t.traineeId } }),
      () => basculer(s, false),
    );
    expect(r).toHaveProperty("error");
    expect(await estInter(s)).toBe(true);
  });
});

describe("émettre une facture pendant un retour en intra", () => {
  const basculer = (sessionId: string) =>
    setSessionInterEntreprisesAction({ sessionId, interEntreprises: false });

  async function placeFacturable() {
    const e = await inscription(await session({ inter: true, clientId: ids.a }), ids.a);
    await prisma.enrollment.update({
      where: { id: e.id },
      data: { financementType: "direct", montantHtCents: 50_000 },
    });
    return e;
  }

  it("COURSE : l'émission tient la place, la bascule attend : aucun interblocage", async () => {
    const e = await placeFacturable();
    let bascule!: ReturnType<typeof basculer>;
    h.placeVerrouillee = async (tx) => {
      h.placeVerrouillee = null;
      bascule = basculer(e.sessionId);
      // Prise dans le mauvais ordre, la bascule tiendrait ici la session et attendrait la place :
      // la création de la facture, juste après, fermerait la boucle.
      await attendreUnBloque(tx, bascule);
    };
    expect(await genererFactureParInscriptionAction({ enrollmentId: e.id })).toHaveProperty("data");
    expect(await bascule).toEqual({ data: { sessionId: e.sessionId } });
    expect(await prisma.factureFormation.count({ where: { enrollmentId: e.id } })).toBe(1);
    expect(await estInter(e.sessionId)).toBe(false);
  });

  it("COURSE : la bascule est en cours : l'émission l'attend, puis refuse", async () => {
    const e = await placeFacturable();
    const r = await pendantUneTransaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "training_sessions" WHERE id = ${e.sessionId}::uuid FOR UPDATE`;
        await tx.trainingSession.update({
          where: { id: e.sessionId },
          data: { interEntreprises: false },
        });
      },
      () => genererFactureParInscriptionAction({ enrollmentId: e.id }),
    );
    expect(r).toEqual({ error: expect.stringMatching(/repasser en intra/) });
    expect(await prisma.factureFormation.count({ where: { enrollmentId: e.id } })).toBe(0);
  });

  it("la session repasse en intra entre la lecture et l'émission : refus, aucune facture", async () => {
    const e = await placeFacturable();
    h.pendantEmission = async () => {
      expect(await basculer(e.sessionId)).toHaveProperty("data");
    };
    expect(await genererFactureParInscriptionAction({ enrollmentId: e.id })).toEqual({
      error: expect.stringMatching(/repasser en intra/),
    });
    expect(await prisma.factureFormation.count({ where: { enrollmentId: e.id } })).toBe(0);
  });

  it("session reportée, avant ou pendant l'émission : la place restée dessus ne se facture pas", async () => {
    const reporterSession = (id: string) =>
      prisma.trainingSession.update({ where: { id }, data: { statut: "reportee" } });
    const sans = await placeFacturable();
    await reporterSession(sans.sessionId);
    const refus = { error: "Cette session a été reportée : facturez la session qui la remplace." };
    expect(await genererFactureParInscriptionAction({ enrollmentId: sans.id })).toEqual(refus);

    const avec = await placeFacturable();
    const remplacante = await session({ inter: true, clientId: ids.a });
    const { numero } = await prisma.trainingSession.update({
      where: { id: remplacante },
      data: { sessionReporteeId: avec.sessionId },
      select: { numero: true },
    });
    h.pendantEmission = async () => {
      await reporterSession(avec.sessionId);
    };
    expect(await genererFactureParInscriptionAction({ enrollmentId: avec.id })).toEqual({
      error: `Cette session a été reportée : facturez la session ${numero}, qui la remplace.`,
    });
    for (const e of [sans, avec]) {
      expect(await prisma.factureFormation.count({ where: { enrollmentId: e.id } })).toBe(0);
    }
  });

  it("la place change de session entre la lecture et l'émission : refus, aucune facture", async () => {
    const e = await placeFacturable();
    const autre = await session({ inter: true, clientId: ids.a });
    h.pendantEmission = async () => {
      await prisma.enrollment.update({ where: { id: e.id }, data: { sessionId: autre } });
    };
    expect(await genererFactureParInscriptionAction({ enrollmentId: e.id })).toEqual({
      error: expect.stringMatching(/changer de session/),
    });
    expect(await prisma.factureFormation.count({ where: { enrollmentId: e.id } })).toBe(0);
  });
});

describe("une session facturée globalement ne se facture pas une seconde fois par place", () => {
  const versInter = (sessionId: string) =>
    setSessionInterEntreprisesAction({ sessionId, interEntreprises: true });
  const facturerPlace = (enrollmentId: string) =>
    genererFactureParInscriptionAction({ enrollmentId });
  const facturerSession = (sessionId: string) =>
    emettreFactureFormationSession({
      sessionId,
      destinataire: "entreprise",
      ventilation: "forfait",
    });
  const originales = (sessionId: string) =>
    prisma.factureFormation.count({ where: { sessionId, avoirDeId: null } });

  async function place(inter: boolean) {
    const e = await inscription(await session({ inter, clientId: ids.a }), ids.a);
    await prisma.enrollment.update({
      where: { id: e.id },
      data: { financementType: "direct", montantHtCents: 50_000 },
    });
    return e;
  }

  it("intra réellement facturée, puis inter : refus qui nomme la facture, rien n'est écrit", async () => {
    const e = await place(false);
    const emise = await facturerSession(e.sessionId);
    if (!("data" in emise)) throw new Error(emise.error);
    const r = await versInter(e.sessionId);
    expect(r).toEqual({ error: expect.stringMatching(/déjà facturée.*avoir total/) });
    expect(r).toEqual({ error: expect.stringContaining(emise.data.numero) });
    expect(await estInter(e.sessionId)).toBe(false);
    expect(await traces(e.sessionId)).toEqual([]);
  });

  // `montants` : les avoirs posés sur une facture globale de 100 000 centimes.
  const cas = [
    ["brouillon", "brouillon", [], false],
    ["émise", "emise", [], false],
    ["annulée", "annulee", [], true],
    ["avoir total", "emise", [{ ht: -100_000 }], true],
    ["avoir partiel", "emise", [{ ht: -99_999 }], false],
    ["avoir total lui-même annulé", "emise", [{ ht: -100_000, statut: "annulee" }], false],
    ["geste commercial, même total", "emise", [{ ht: -100_000, geste: true }], false],
    [
      "geste, puis annulation du reste",
      "emise",
      [{ ht: -100, geste: true }, { ht: -99_900 }],
      true,
    ],
  ] as const;

  async function avecGlobale(
    inter: boolean,
    statut: (typeof cas)[number][1],
    avoirs: (typeof cas)[number][2],
  ) {
    const e = await place(inter);
    const f = await facture(e, { globale: true, statut });
    for (const a of avoirs) await facture(e, { ...a, avoirDeId: f.id });
    return e;
  }

  it.each(cas)("passage en inter, facture globale « %s »", async (_n, statut, avoirs, permis) => {
    const e = await avecGlobale(false, statut, avoirs);
    expect(await versInter(e.sessionId)).toHaveProperty(permis ? "data" : "error");
    expect(await estInter(e.sessionId)).toBe(permis);
  });

  it.each(cas)(
    "émission par place, session déjà en inter, facture globale « %s »",
    async (_n, statut, avoirs, permis) => {
      const e = await avecGlobale(true, statut, avoirs);
      const r = await facturerPlace(e.id);
      if (permis) expect(r).toHaveProperty("data");
      else expect(r).toEqual({ error: expect.stringMatching(/facture globale.*avoir total/) });
      expect(await prisma.factureFormation.count({ where: { enrollmentId: e.id } })).toBe(
        permis ? 1 : 0,
      );
    },
  );

  it.each(cas)("seconde facture globale, première « %s »", async (_n, statut, avoirs, permis) => {
    const e = await avecGlobale(false, statut, avoirs);
    expect(await facturerSession(e.sessionId)).toHaveProperty(permis ? "data" : "error");
    expect(await originales(e.sessionId)).toBe(permis ? 2 : 1);
  });

  it("la facture d'une AUTRE place, ou d'une autre session, ne bloque pas", async () => {
    const e = await place(true);
    await facture(await inscription(e.sessionId, ids.b));
    await facture(await place(false), { globale: true });
    expect(await facturerPlace(e.id)).toHaveProperty("data");
    const intra = await place(false);
    await facture(intra);
    expect(await versInter(intra.sessionId)).toHaveProperty("data");
  });

  const reporter = async <E extends { id: string; sessionId: string }>(e: E) => {
    const r = await reportSessionAction({
      sessionId: e.sessionId,
      nouvelleDateDebut: new Date("2027-04-01T09:00:00Z"),
      nouvelleDateFin: new Date("2027-04-01T17:00:00Z"),
      motif: "Report d'essai",
    });
    expect(r).toHaveProperty("data");
    const { sessionId } = await prisma.enrollment.findUniqueOrThrow({ where: { id: e.id } });
    ids.sessions.push(sessionId);
    expect(sessionId).not.toBe(e.sessionId);
    return { ...e, sessionId };
  };
  /** Le devis accepté de la session. */
  async function devisDe(sessionId: string, clientId: string) {
    const devis = await prisma.devis.create({
      data: {
        numero: suivant(),
        clientId,
        activite: "formation",
        statut: "accepte",
        lignes: [{ designation: "Formation", quantite: 1, prixUnitaireHtCents: 100_000 }],
        montantTotalHtCents: 100_000,
        mentionTva: "Essai",
        dateValidite: new Date("2027-12-31"),
      },
      select: { id: true },
    });
    await prisma.trainingSession.update({
      where: { id: sessionId },
      data: { devisId: devis.id },
    });
    return devis;
  }
  /** Une facture émise depuis le devis de la session : elle ne porte pas de session. */
  async function factureDuDevis(sessionId: string, clientId: string) {
    const devis = await devisDe(sessionId, clientId);
    return prisma.factureFormation.create({
      data: {
        numero: suivant(),
        devisId: devis.id,
        clientId,
        destinataire: "entreprise",
        destinataireNom: "Entreprise d'essai",
        montantHtCents: 30_000,
        statut: "emise",
      },
      select: { id: true, numero: true },
    });
  }

  it("facturée, puis reportée DEUX fois : ni passage en inter, ni facture de place", async () => {
    const intra = await place(false);
    await facture(intra, { globale: true });
    const versDeux = await reporter(await reporter(intra));
    expect(await versInter(versDeux.sessionId)).toEqual({
      error: expect.stringMatching(/déjà facturée.*avoir total/),
    });
    const inter = await place(true);
    await facture(inter, { globale: true });
    expect(await facturerPlace((await reporter(inter)).id)).toEqual({
      error: expect.stringMatching(/facture globale.*avoir total/),
    });
  });

  it("facture du devis (acompte) : refus, même après un report ; annulée, elle libère", async () => {
    const intra = await place(false);
    const f = await factureDuDevis(intra.sessionId, ids.a);
    expect(await versInter(intra.sessionId)).toEqual({ error: expect.stringContaining(f.numero) });
    const reportee = await reporter(intra);
    expect(await versInter(reportee.sessionId)).toEqual({
      error: expect.stringContaining(f.numero),
    });
    await prisma.factureFormation.update({ where: { id: f.id }, data: { statut: "annulee" } });
    expect(await versInter(reportee.sessionId)).toHaveProperty("data");
  });

  it("inter, facture du devis de A : la place de A est refusée, celle de B se facture", async () => {
    const deA = await place(true);
    const deB = await inscription(deA.sessionId, ids.b);
    await prisma.enrollment.update({
      where: { id: deB.id },
      data: { financementType: "direct", montantHtCents: 50_000 },
    });
    await factureDuDevis(deA.sessionId, ids.a);
    expect(await facturerPlace(deA.id)).toEqual({
      error: expect.stringMatching(/facture globale.*avoir total/),
    });
    expect(await facturerPlace(deB.id)).toHaveProperty("data");
  });

  /** Subrogation : l'OPCO doit 600 €, l'entreprise 400 €. */
  async function enSubrogation(sessionId: string, partOpco = 60_000) {
    await prisma.trainingSession.update({
      where: { id: sessionId },
      data: {
        financementType: "opco",
        opcoStatut: "accord_recu",
        opcoSubrogation: true,
        numeroDossierOpco: "D-1",
      },
    });
    await prisma.dossierFinancement.create({
      data: {
        type: "opco",
        subrogation: true,
        trainingSessionId: sessionId,
        payeurs: {
          create: [
            { payeurType: "opco_subroge", payeurNom: "Atlas", montantAttenduCents: partOpco },
            {
              payeurType: "entreprise",
              payeurNom: "Entreprise A",
              montantAttenduCents: 100_000 - partOpco,
            },
          ],
        },
      },
    });
  }
  const facturerA = (sessionId: string, destinataire: "opco" | "entreprise") =>
    emettreFactureFormationSession({ sessionId, destinataire, ventilation: "forfait" });

  describe("facture globale d'une session de remplacement", () => {
    const refusNommant = (numero: string) => ({
      error: expect.stringMatching(new RegExp(`${numero}.*avoir total`)),
      code: "deja_facturee",
    });
    const numeroDe = async (id: string) =>
      (await prisma.factureFormation.findUniqueOrThrow({ where: { id } })).numero;

    it.each([1, 2])(
      "facturée, puis reportée %i fois : refus ; un avoir total libère",
      async (n) => {
        const e = await place(false);
        const emise = await facturerSession(e.sessionId);
        if (!("data" in emise)) throw new Error(emise.error);
        let derniere = e;
        for (let i = 0; i < n; i++) derniere = await reporter(derniere);
        expect(await facturerSession(derniere.sessionId)).toEqual(refusNommant(emise.data.numero));
        expect(await originales(derniere.sessionId)).toBe(0);
        await facture(e, { avoirDeId: emise.data.factureId, ht: -100_000 });
        expect(await facturerSession(derniere.sessionId)).toHaveProperty("data");
      },
    );

    it("la session d'origine ne se facture plus : le refus nomme sa remplaçante", async () => {
      const e = await place(false);
      const { sessionId } = await reporter(e);
      const { numero } = await prisma.trainingSession.findUniqueOrThrow({
        where: { id: sessionId },
      });
      const refus = { error: expect.stringMatching(new RegExp(`reportée.*${numero}`)) };
      expect(await facturerSession(e.sessionId)).toEqual(refus);
      expect(await facturerSession(sessionId)).toHaveProperty("data");
      expect(await facturerSession(e.sessionId)).toEqual(refus);
      expect(await originales(e.sessionId)).toBe(0);
    });

    it("session reportée sans remplaçante : refus, sans numéro", async () => {
      const e = await place(false);
      await prisma.trainingSession.update({
        where: { id: e.sessionId },
        data: { statut: "reportee" },
      });
      expect(await facturerSession(e.sessionId)).toEqual({
        error: "Cette session a été reportée : facturez la session qui la remplace.",
      });
    });

    it.each(cas)("facture d'avant le report « %s »", async (_n, statut, avoirs, permis) => {
      const { sessionId } = await reporter(await avecGlobale(false, statut, avoirs));
      expect(await facturerSession(sessionId)).toHaveProperty(permis ? "data" : "error");
      expect(await originales(sessionId)).toBe(permis ? 1 : 0);
    });

    it("une place facturée avant le report, ou une facture du devis : refus", async () => {
      const e = await place(false);
      const f = await facture(e);
      expect(await facturerSession((await reporter(e)).sessionId)).toEqual(
        refusNommant(await numeroDe(f.id)),
      );
      const parDevis = await place(false);
      const g = await factureDuDevis(parDevis.sessionId, ids.a);
      expect(await facturerSession((await reporter(parDevis)).sessionId)).toEqual(
        refusNommant(g.numero),
      );
    });

    it("deux créances : la part déjà facturée est refusée, l'autre reste permise", async () => {
      const e = await place(false);
      await enSubrogation(e.sessionId);
      const opco = await facturerA(e.sessionId, "opco");
      if (!("data" in opco)) throw new Error(opco.error);
      const { sessionId } = await reporter(e);
      await enSubrogation(sessionId);
      expect(await facturerA(sessionId, "opco")).toEqual({
        error: expect.stringMatching(new RegExp(`${opco.data.numero}.*avoir total`)),
      });
      expect(await facturerA(sessionId, "entreprise")).toHaveProperty("data");
      await facture(e, { avoirDeId: opco.data.factureId, ht: -60_000 });
      expect(await facturerA(sessionId, "opco")).toHaveProperty("data");
      expect(await originales(sessionId)).toBe(2);
    });

    it("OPCO facturé 1 000 € avant le report, 600 € accordés après : rien de plus, sauf avoir", async () => {
      const e = await place(false);
      await enSubrogation(e.sessionId, 100_000);
      const opco = await facturerA(e.sessionId, "opco");
      if (!("data" in opco)) throw new Error(opco.error);
      const { sessionId } = await reporter(e);
      await enSubrogation(sessionId);
      for (const qui of ["opco", "entreprise"] as const) {
        expect(await facturerA(sessionId, qui)).toEqual(refusNommant(opco.data.numero));
      }
      // Ramenée à 600 € par un avoir partiel, elle vaut la part de l'OPCO : le reste se facture.
      await facture(e, { avoirDeId: opco.data.factureId, ht: -40_000 });
      expect(await facturerA(sessionId, "opco")).toHaveProperty("error");
      expect(await facturerA(sessionId, "entreprise")).toHaveProperty("data");
      expect(await originales(sessionId)).toBe(1);
    });

    it("part OPCO facturée, puis financement direct : la facture au prix entier est refusée", async () => {
      const e = await place(false);
      await enSubrogation(e.sessionId);
      const opco = await facturerA(e.sessionId, "opco");
      if (!("data" in opco)) throw new Error(opco.error);
      const { sessionId } = await reporter(e);
      await prisma.trainingSession.update({
        where: { id: sessionId },
        data: { financementType: "direct" },
      });
      expect(await facturerSession(sessionId)).toEqual(refusNommant(opco.data.numero));
    });

    it("acompte du devis : bloque la part de l'entreprise, pas celle de l'OPCO", async () => {
      const e = await place(false);
      const f = await factureDuDevis(e.sessionId, ids.a);
      const { sessionId } = await reporter(e);
      await enSubrogation(sessionId);
      expect(await facturerA(sessionId, "entreprise")).toEqual({
        error: expect.stringContaining(f.numero),
      });
      expect(await facturerA(sessionId, "opco")).toHaveProperty("data");
    });
  });

  describe("session dont le devis est déjà facturé", () => {
    it("sans report : refus qui renvoie vers le devis, et le solde s'y facture", async () => {
      const e = await place(false);
      const devis = await devisDe(e.sessionId, ids.a);
      const acompte = await confirmerDevis({
        devisId: devis.id,
        acomptePercent: 30,
      });
      if (!("data" in acompte)) throw new Error(acompte.error);
      const r = await facturerSession(e.sessionId);
      expect(r).toEqual({
        error: expect.stringMatching(
          new RegExp(`${acompte.data.numero}.*solde.*depuis le devis.*avoir total`),
        ),
        code: "deja_facturee",
      });
      expect(r).toEqual({
        error: expect.not.stringMatching(/report|remplace/),
        code: "deja_facturee",
      });
      expect(await originales(e.sessionId)).toBe(0);
      const solde = await confirmerDevis({ devisId: devis.id });
      if (!("data" in solde)) throw new Error(solde.error);
      expect(
        await prisma.factureFormation.findUniqueOrThrow({ where: { id: solde.data.factureId } }),
      ).toMatchObject({ montantHtCents: 70_000 });
    });

    it.each(cas)("facture du devis « %s »", async (_n, statut, avoirs, permis) => {
      const e = await place(false);
      const f = await factureDuDevis(e.sessionId, ids.a);
      await prisma.factureFormation.update({
        where: { id: f.id },
        data: { statut, montantHtCents: 100_000 },
      });
      for (const a of avoirs) await facture(e, { ...a, avoirDeId: f.id });
      expect(await facturerSession(e.sessionId)).toHaveProperty(permis ? "data" : "error");
    });

    it("session de remplacement avec son propre devis : la facture de ce devis compte", async () => {
      const { sessionId } = await reporter(await place(false));
      const f = await factureDuDevis(sessionId, ids.a);
      expect(await facturerSession(sessionId)).toEqual({
        error: expect.stringContaining(f.numero),
        code: "deja_facturee",
      });
    });

    it("même devis avant et après le report : son acompte ne compte qu'une fois", async () => {
      const e = await place(false);
      const f = await factureDuDevis(e.sessionId, ids.a);
      const { devisId } = await prisma.trainingSession.findUniqueOrThrow({
        where: { id: e.sessionId },
      });
      const { sessionId } = await reporter(e);
      await prisma.trainingSession.update({ where: { id: sessionId }, data: { devisId } });
      await enSubrogation(sessionId);
      // Compté deux fois, 300 € dépasseraient la part de 400 € et bloqueraient aussi l'OPCO.
      expect(await facturerA(sessionId, "entreprise")).toEqual({
        error: expect.stringContaining(f.numero),
      });
      expect(await facturerA(sessionId, "opco")).toHaveProperty("data");
    });
  });

  it("créance facturée puis annulée par un avoir total : elle se refacture, une seule fois", async () => {
    const e = await place(false);
    await enSubrogation(e.sessionId);
    const premiere = await facturerA(e.sessionId, "opco");
    if (!("data" in premiere)) throw new Error(premiere.error);
    await facture(e, { avoirDeId: premiere.data.factureId, ht: -60_000, geste: true });
    expect(await facturerA(e.sessionId, "opco")).toHaveProperty("error");
    await prisma.factureFormation.deleteMany({ where: { avoirDeId: premiere.data.factureId } });
    await facture(e, { avoirDeId: premiere.data.factureId, ht: -60_000 });
    const seconde = await facturerA(e.sessionId, "opco");
    if (!("data" in seconde)) throw new Error(seconde.error);
    // La créance suit la nouvelle facture ; l'ancienne reste liée à son dossier.
    const [creance] = await prisma.dossierPayeur.findMany({
      where: { payeurType: "opco_subroge", dossier: { trainingSessionId: e.sessionId } },
    });
    expect(creance?.factureFormationId).toBe(seconde.data.factureId);
    expect(
      await prisma.factureFormation.count({
        where: { sessionId: e.sessionId, avoirDeId: null, dossierFinancementId: { not: null } },
      }),
    ).toBe(2);
    expect(await facturerA(e.sessionId, "opco")).toHaveProperty("error");
    expect(await facturerA(e.sessionId, "entreprise")).toHaveProperty("data");
  });

  describe("la décision du financeur arrive après la facture de l'OPCO (1 000 €)", () => {
    /** L'inscription suit le financement et le prix de la session. */
    const suivreLaSession = (enrollmentId: string) =>
      prisma.enrollment.update({
        where: { id: enrollmentId },
        data: { financementType: null, montantHtCents: null },
      });
    /** Dossier envoyé, part OPCO de 1 000 € facturée, puis `avoirs` posés sur cette facture. */
    async function factureAvantDecision(
      avoirs: ReadonlyArray<{ ht: number; geste?: boolean }>,
    ): Promise<{ e: { id: string; sessionId: string }; dossierId: string; factureId: string }> {
      const e = await place(false);
      await enSubrogation(e.sessionId, 100_000);
      await suivreLaSession(e.id);
      const opco = await facturerA(e.sessionId, "opco");
      if (!("data" in opco)) throw new Error(opco.error);
      for (const a of avoirs) await facture(e, { ...a, avoirDeId: opco.data.factureId });
      const { id } = await prisma.dossierFinancement.findFirstOrThrow({
        where: { trainingSessionId: e.sessionId },
      });
      await prisma.dossierPayeur.deleteMany({ where: { dossierId: id, montantAttenduCents: 0 } });
      await prisma.dossierFinancement.update({ where: { id }, data: { statut: "envoye" } });
      return { e, dossierId: id, factureId: opco.data.factureId };
    }
    const decider = (dossierId: string, accordeCents: number | null) =>
      transitionnerDossier({
        dossierId,
        ...(accordeCents === null
          ? { vers: "refuse" as const }
          : { vers: "accord_recu" as const, montantAccordeCents: accordeCents }),
      });
    /** Les parts du dossier : type, montant, facture encore liée ou non. */
    const parts = async (dossierId: string) =>
      (
        await prisma.dossierPayeur.findMany({
          where: { dossierId },
          orderBy: { montantAttenduCents: "desc" },
        })
      ).map((p) => [p.payeurType, p.montantAttenduCents, p.factureFormationId]);

    const TOTAL = [{ ht: -100_000 }];

    it("avoir total puis accord à 600 € : 600 € à l'OPCO, 400 € à l'entreprise", async () => {
      const { e, dossierId, factureId } = await factureAvantDecision(TOTAL);
      await decider(dossierId, 60_000);
      expect(await parts(dossierId)).toEqual([
        ["opco_subroge", 60_000, null],
        ["entreprise", 40_000, null],
      ]);
      expect(await facturerA(e.sessionId, "opco")).toMatchObject({
        data: { totalHtCents: 60_000 },
      });
      expect(await facturerA(e.sessionId, "entreprise")).toMatchObject({
        data: { totalHtCents: 40_000 },
      });
      // La facture annulée et son avoir restent, rattachés à leur session et à leur dossier.
      const ancienne = await prisma.factureFormation.findUniqueOrThrow({
        where: { id: factureId },
        include: { avoirs: true },
      });
      expect(ancienne).toMatchObject({
        sessionId: e.sessionId,
        dossierFinancementId: dossierId,
        montantHtCents: 100_000,
        avoirs: [{ montantHtCents: -100_000 }],
      });
    });

    it("avoir total puis refus : 1 000 € à l'entreprise, rien à l'OPCO", async () => {
      const { dossierId } = await factureAvantDecision(TOTAL);
      await decider(dossierId, null);
      expect(await parts(dossierId)).toEqual([["entreprise", 100_000, null]]);
    });

    it("facture vivante : la part reste engagée, rien ne s'ajoute (accord à 600 €, ou refus)", async () => {
      for (const accorde of [60_000, null]) {
        const { e, dossierId, factureId } = await factureAvantDecision([]);
        await decider(dossierId, accorde);
        expect(await parts(dossierId)).toEqual([["opco_subroge", 100_000, factureId]]);
        expect(await facturerA(e.sessionId, "entreprise")).toHaveProperty("error");
      }
    });

    it("geste commercial, même total : la part reste engagée pour 1 000 €", async () => {
      const { dossierId, factureId } = await factureAvantDecision([{ ht: -100_000, geste: true }]);
      await decider(dossierId, 60_000);
      expect(await parts(dossierId)).toEqual([["opco_subroge", 100_000, factureId]]);
    });

    it("avoir partiel de 400 € : la part reste engagée, pour les 600 € encore facturés", async () => {
      const { dossierId, factureId } = await factureAvantDecision([{ ht: -40_000 }]);
      await decider(dossierId, 60_000);
      expect(await parts(dossierId)).toEqual([
        ["opco_subroge", 100_000, factureId],
        ["entreprise", 40_000, null],
      ]);
    });

    describe("puis la facture est annulée : les parts suivent la décision déjà rendue", () => {
      const avoir = async (factureId: string, p: object = {}) => {
        const r = await genererAvoirAction({ factureId, motif: "Annulation d'essai", ...p });
        expect(r).toEqual({ data: { avoirId: expect.any(String), numero: expect.any(String) } });
      };

      const statutDe = async (id: string) =>
        (await prisma.dossierFinancement.findUniqueOrThrow({ where: { id } })).statut;
      const payer = async (id: string, htCents: number) =>
        enregistrerPaiementFacture({
          factureId: id,
          // TTC net de l'avoir : la facture porte sa propre TVA.
          montantCents: await prisma.factureFormation
            .findUniqueOrThrow({ where: { id } })
            .then((f) => Math.round((f.montantTtcCents! * htCents) / f.montantHtCents)),
          paidAt: new Date("2027-03-15"),
          mode: "manual_wire",
          recordedByAdminId: h.userId,
        });

      it("refus, puis avoir total : 1 000 € à l'entreprise, qui se facturent", async () => {
        const { e, dossierId, factureId } = await factureAvantDecision([]);
        await decider(dossierId, null);
        expect(await parts(dossierId)).toEqual([["opco_subroge", 100_000, factureId]]);
        await avoir(factureId);
        expect(await parts(dossierId)).toEqual([["entreprise", 100_000, null]]);
        expect(await facturerA(e.sessionId, "opco")).toHaveProperty("error");
        expect(await facturerA(e.sessionId, "entreprise")).toMatchObject({
          data: { totalHtCents: 100_000 },
        });
      });

      it("accord à 600 €, puis avoir total, en une ou deux fois : 600 € et 400 €", async () => {
        for (const montants of [[undefined], [40_000, undefined]]) {
          const { e, dossierId, factureId } = await factureAvantDecision([]);
          await decider(dossierId, 60_000);
          for (const m of montants) {
            expect((await parts(dossierId))[0]).toEqual(["opco_subroge", 100_000, factureId]);
            await avoir(factureId, m === undefined ? {} : { montantPartielHtCents: m });
          }
          expect(await parts(dossierId)).toEqual([
            ["opco_subroge", 60_000, null],
            ["entreprise", 40_000, null],
          ]);
          for (const [qui, ht] of [
            ["opco", 60_000],
            ["entreprise", 40_000],
          ] as const) {
            expect(await facturerA(e.sessionId, qui)).toMatchObject({ data: { totalHtCents: ht } });
          }
        }
      });

      it.each(["facture", "paiement_recu"] as const)(
        "accord à 600 €, dossier passé à « %s », puis avoir total : 600 € et 400 €",
        async (statut) => {
          const { dossierId, factureId } = await factureAvantDecision([]);
          await decider(dossierId, 60_000);
          await transitionnerDossier({ dossierId, vers: "facture" });
          if (statut === "paiement_recu") await transitionnerDossier({ dossierId, vers: statut });
          await avoir(factureId);
          expect(await parts(dossierId)).toEqual([
            ["opco_subroge", 60_000, null],
            ["entreprise", 40_000, null],
          ]);
        },
      );

      it("dossier « facture » sans montant accordé : parts inchangées, l'avoir le signale", async () => {
        const { dossierId, factureId } = await factureAvantDecision([]);
        await transitionnerDossier({ dossierId, vers: "accord_recu" });
        await transitionnerDossier({ dossierId, vers: "facture" });
        expect(await genererAvoirAction({ factureId, motif: "Annulation d'essai" })).toMatchObject({
          data: { avertissement: expect.stringContaining("n'ont pas pu être recalculées") },
        });
        expect(await parts(dossierId)).toEqual([["opco_subroge", 100_000, factureId]]);
      });

      it("accord à 600 €, puis avoir PARTIEL de 400 € et paiement : 400 € restent à facturer", async () => {
        const { e, dossierId, factureId } = await factureAvantDecision([]);
        await transitionnerDossier({ dossierId, vers: "accord_recu" });
        await transitionnerDossier({ dossierId, vers: "facture" });
        await enregistrerMontantAccorde({ dossierId, montantAccordeCents: 60_000 });
        const statut = () => statutDe(dossierId);
        // Encaissé d'abord : c'est l'avoir qui solde la facture et prévient le dossier.
        await payer(factureId, 60_000);
        await avoir(factureId, { montantPartielHtCents: 40_000 });
        const attendu = [
          ["opco_subroge", 100_000, factureId],
          ["entreprise", 40_000, null],
        ];
        expect(await parts(dossierId)).toEqual(attendu);
        expect(await statut()).toBe("facture");
        // Rejoué : rien ne change.
        expect(await enregistrerMontantAccorde({ dossierId, montantAccordeCents: 60_000 })).toEqual(
          {
            partsAJour: true,
          },
        );
        expect(await parts(dossierId)).toEqual(attendu);
        const reste = await facturerA(e.sessionId, "entreprise");
        if (!("data" in reste)) throw new Error(reste.error);
        expect(reste).toMatchObject({ data: { totalHtCents: 40_000 } });
        await payer(reste.data.factureId, 40_000);
        expect(await statut()).toBe("paiement_recu");
      });

      it.each(["paiement puis avoir", "avoir puis paiement"])(
        "accord sans montant, 600 € payés et avoir de 400 € (%s) : reste « facture », puis 600 / 400",
        async (ordre) => {
          const { dossierId, factureId } = await factureAvantDecision([]);
          await transitionnerDossier({ dossierId, vers: "accord_recu" });
          await transitionnerDossier({ dossierId, vers: "facture" });
          const gestes = [
            () => payer(factureId, 60_000),
            // Sans montant accordé, l'avoir rend un avertissement : les parts attendent.
            () =>
              genererAvoirAction({
                factureId,
                motif: "Annulation d'essai",
                montantPartielHtCents: 40_000,
              }),
          ];
          if (ordre === "avoir puis paiement") gestes.reverse();
          for (const geste of gestes) await geste();
          expect(await statutDe(dossierId)).toBe("facture");
          expect(await parts(dossierId)).toEqual([["opco_subroge", 100_000, factureId]]);
          await enregistrerMontantAccorde({ dossierId, montantAccordeCents: 60_000 });
          expect(await parts(dossierId)).toEqual([
            ["opco_subroge", 100_000, factureId],
            ["entreprise", 40_000, null],
          ]);
        },
      );

      it("part entièrement payée, puis remboursement de 100 € : rien à refacturer", async () => {
        const { dossierId, factureId } = await factureAvantDecision([]);
        await decider(dossierId, 100_000);
        await payer(factureId, 100_000);
        await avoir(factureId, { montantPartielHtCents: 10_000 });
        expect(await parts(dossierId)).toEqual([["opco_subroge", 100_000, factureId]]);
      });

      it("accord au-dessus du prix de la session : refusé, le dossier ne bouge pas", async () => {
        const { dossierId } = await factureAvantDecision([]);
        await expect(decider(dossierId, 1_000_000)).rejects.toThrow(/ne peut pas dépasser/);
        expect(await statutDe(dossierId)).toBe("envoye");
      });

      describe("accord enregistré sans montant, puis montant saisi : 600 €", () => {
        const saisir = (dossierId: string, montantAccordeCents = 60_000) =>
          enregistrerMontantAccorde({ dossierId, montantAccordeCents });
        const PARTAGE = [
          ["opco_subroge", 60_000, null],
          ["entreprise", 40_000, null],
        ];

        it("rien de facturé : 600 € à l'OPCO, 400 € à l'entreprise", async () => {
          const { dossierId } = await factureAvantDecision(TOTAL);
          await transitionnerDossier({ dossierId, vers: "accord_recu" });
          expect(await parts(dossierId)).toEqual([["opco_subroge", 100_000, null]]);
          expect(await saisir(dossierId)).toEqual({ partsAJour: true });
          expect(await parts(dossierId)).toEqual(PARTAGE);
          await expect(saisir(dossierId, 70_000)).rejects.toThrow(/déjà enregistré/);
        });

        it("1 000 € déjà facturés à l'OPCO : part inchangée, l'avoir total la libère", async () => {
          const { dossierId, factureId } = await factureAvantDecision([]);
          await transitionnerDossier({ dossierId, vers: "accord_recu" });
          await transitionnerDossier({ dossierId, vers: "facture" });
          expect(await saisir(dossierId)).toEqual({ partsAJour: true });
          expect(await parts(dossierId)).toEqual([["opco_subroge", 100_000, factureId]]);
          await avoir(factureId);
          expect(await parts(dossierId)).toEqual(PARTAGE);
        });

        it("COURSE : deux saisies simultanées, une seule réussit, les parts suivent la sienne", async () => {
          for (let i = 0; i < 6; i++) {
            const { dossierId } = await factureAvantDecision(TOTAL);
            await transitionnerDossier({ dossierId, vers: "accord_recu" });
            const montants = [60_000, 70_000];
            const r = await Promise.allSettled(montants.map((m) => saisir(dossierId, m)));
            expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
            const gagnant = montants[r.findIndex((x) => x.status === "fulfilled")]!;
            expect(await parts(dossierId)).toEqual([
              ["opco_subroge", gagnant, null],
              ["entreprise", 100_000 - gagnant, null],
            ]);
          }
        });
      });

      it("part entreprise annulée puis refacturée et payée : le dossier passe à « paiement reçu »", async () => {
        const e = await place(false);
        await enSubrogation(e.sessionId);
        await suivreLaSession(e.id);
        const { id } = await prisma.dossierFinancement.findFirstOrThrow({
          where: { trainingSessionId: e.sessionId },
        });
        await prisma.dossierFinancement.update({
          where: { id },
          data: { statut: "facture", montantAccordeCents: 60_000 },
        });
        const facturer = async (qui: "opco" | "entreprise") => {
          const r = await facturerA(e.sessionId, qui);
          if (!("data" in r)) throw new Error(r.error);
          return r.data.factureId;
        };
        const payer = async (factureId: string) => {
          const f = await prisma.factureFormation.findUniqueOrThrow({ where: { id: factureId } });
          await enregistrerPaiementFacture({
            factureId,
            montantCents: f.montantTtcCents!,
            paidAt: new Date("2027-03-15"),
            mode: "manual_wire",
            recordedByAdminId: h.userId,
          });
        };
        const statut = async () =>
          (await prisma.dossierFinancement.findUniqueOrThrow({ where: { id } })).statut;

        await payer(await facturer("opco"));
        const deuxieme = await facturer("entreprise");
        await avoir(deuxieme);
        // La part de 400 € est à refacturer : le dossier n'est pas soldé.
        expect(await statut()).toBe("facture");
        const troisieme = await facturer("entreprise");
        expect(await statut()).toBe("facture");
        await payer(troisieme);
        expect(await statut()).toBe("paiement_recu");
      });

      it("geste commercial total, ou aucune décision : rien ne bouge", async () => {
        const geste = await factureAvantDecision([]);
        await decider(geste.dossierId, null);
        await avoir(geste.factureId, { gesteCommercial: true });
        expect(await parts(geste.dossierId)).toEqual([["opco_subroge", 100_000, geste.factureId]]);
        const attente = await factureAvantDecision([]);
        await avoir(attente.factureId);
        expect(await parts(attente.dossierId)).toEqual([
          ["opco_subroge", 100_000, attente.factureId],
        ]);
      });

      it("la part de l'entreprise, facturée et vivante, n'est pas touchée", async () => {
        const e = await place(false);
        await enSubrogation(e.sessionId);
        await suivreLaSession(e.id);
        const opco = await facturerA(e.sessionId, "opco");
        const entreprise = await facturerA(e.sessionId, "entreprise");
        if (!("data" in opco) || !("data" in entreprise)) throw new Error("émission refusée");
        const { id } = await prisma.dossierFinancement.findFirstOrThrow({
          where: { trainingSessionId: e.sessionId },
        });
        await prisma.dossierFinancement.update({ where: { id }, data: { statut: "envoye" } });
        await decider(id, null);
        await avoir(opco.data.factureId);
        // Le refus met 1 000 € à l'entreprise : 400 € déjà facturés, 600 € à facturer.
        expect(await parts(id)).toEqual([
          ["entreprise", 60_000, null],
          ["entreprise", 40_000, entreprise.data.factureId],
        ]);
      });

      it("COURSE : avoir et décision simultanés : le même résultat, quel que soit l'ordre", async () => {
        for (let i = 0; i < 6; i++) {
          const { dossierId, factureId } = await factureAvantDecision([]);
          await Promise.all([avoir(factureId), decider(dossierId, 60_000)]);
          expect(await parts(dossierId)).toEqual([
            ["opco_subroge", 60_000, null],
            ["entreprise", 40_000, null],
          ]);
        }
      });

      it("COURSE : avoir pendant l'émission d'une autre part : elle garde sa facture", async () => {
        const e = await place(false);
        await enSubrogation(e.sessionId);
        await suivreLaSession(e.id);
        const opco = await facturerA(e.sessionId, "opco");
        if (!("data" in opco)) throw new Error(opco.error);
        const { id } = await prisma.dossierFinancement.findFirstOrThrow({
          where: { trainingSessionId: e.sessionId },
        });
        await prisma.dossierFinancement.update({
          where: { id },
          data: { statut: "accord_recu", montantAccordeCents: 60_000 },
        });
        let annulation: Promise<void> | null = null;
        h.pendantEmission = async () => {
          h.pendantEmission = null;
          let finie = false;
          annulation = avoir(opco.data.factureId).finally(() => void (finie = true));
          // Jusqu'à ce que le recalcul attende l'émission (ou soit passé sans l'attendre).
          for (let i = 0; i < 300 && !finie; i++) {
            const [{ n }] = await prisma.$queryRaw<[{ n: number }]>`
              SELECT count(*)::int AS n FROM pg_locks WHERE locktype = 'advisory' AND NOT granted`;
            if (n > 0) return;
            await new Promise((r) => setTimeout(r, 10));
          }
        };
        const entreprise = await facturerA(e.sessionId, "entreprise");
        if (!("data" in entreprise)) throw new Error(entreprise.error);
        await annulation;
        expect(await parts(id)).toEqual([
          ["opco_subroge", 60_000, null],
          ["entreprise", 40_000, entreprise.data.factureId],
        ]);
      });
    });

    it("second dossier sur la même session : la part facturée du premier compte", async () => {
      const { e } = await factureAvantDecision([]);
      const second = await prisma.dossierFinancement.create({
        data: { type: "opco", statut: "envoye", trainingSessionId: e.sessionId, subrogation: true },
      });
      await decider(second.id, 60_000);
      expect(await parts(second.id)).toEqual([]);
    });

    it("subrogation décochée : le dossier suit après un avoir total, reste engagé sinon", async () => {
      const libre = await factureAvantDecision(TOTAL);
      await prisma.trainingSession.update({
        where: { id: libre.e.sessionId },
        data: { opcoSubrogation: false },
      });
      expect(await alignerDossiersSurSubrogation(libre.e.sessionId, false)).toEqual({
        alignes: [libre.dossierId],
        engages: [],
        nonRecalcules: [],
      });
      expect(await parts(libre.dossierId)).toEqual([["entreprise", 100_000, null]]);

      const engage = await factureAvantDecision([{ ht: -40_000 }]);
      expect(await alignerDossiersSurSubrogation(engage.e.sessionId, false)).toEqual({
        alignes: [],
        engages: [{ id: engage.dossierId, statut: "envoye" }],
        nonRecalcules: [],
      });
    });

    describe.each(["facture", "paiement_recu"] as const)(
      "dossier « %s » (600 € accordés), puis subrogation décochée",
      (statut) => {
        /** Accord, passage au statut, avoir éventuel par la console, puis changement de circuit. */
        async function decocher(p: { avoirHtCents?: number | "total"; accorde?: number | null }) {
          const { e, dossierId, factureId } = await factureAvantDecision([]);
          await decider(dossierId, 60_000);
          await transitionnerDossier({ dossierId, vers: "facture" });
          if (statut === "paiement_recu") await transitionnerDossier({ dossierId, vers: statut });
          if (p.accorde === null) {
            await prisma.dossierFinancement.update({
              where: { id: dossierId },
              data: { montantAccordeCents: null },
            });
          }
          if (p.avoirHtCents !== undefined) {
            const r = await genererAvoirAction({
              factureId,
              motif: "Changement de circuit (essai)",
              ...(p.avoirHtCents === "total" ? {} : { montantPartielHtCents: p.avoirHtCents }),
            });
            expect(r).toHaveProperty("data");
          }
          const avant = await parts(dossierId);
          await prisma.trainingSession.update({
            where: { id: e.sessionId },
            data: { opcoSubrogation: false },
          });
          const resultat = await alignerDossiersSurSubrogation(e.sessionId, false);
          const { subrogation } = await prisma.dossierFinancement.findUniqueOrThrow({
            where: { id: dossierId },
          });
          return { e, dossierId, avant, apres: await parts(dossierId), subrogation, resultat };
        }

        it("avoir total : 1 000 € à l'entreprise, qui se facturent", async () => {
          const r = await decocher({ avoirHtCents: "total" });
          expect(r.resultat).toEqual({ alignes: [r.dossierId], engages: [], nonRecalcules: [] });
          expect(r.apres).toEqual([["entreprise", 100_000, null]]);
          expect(r.subrogation).toBe(false);
          expect(await facturerA(r.e.sessionId, "entreprise")).toMatchObject({
            data: { totalHtCents: 100_000 },
          });
        });

        it.each([
          ["facture vivante", {}],
          ["avoir partiel", { avoirHtCents: 40_000 }],
        ])("%s : engagé, rien n'est écrit", async (_n, p) => {
          const r = await decocher(p);
          expect(r.resultat).toEqual({
            alignes: [],
            engages: [{ id: r.dossierId, statut }],
            nonRecalcules: [],
          });
          expect(r.apres).toEqual(r.avant);
          expect(r.subrogation).toBe(true);
        });

        it("avoir total, montant accordé absent : à vérifier, rien n'est écrit", async () => {
          const r = await decocher({ avoirHtCents: "total", accorde: null });
          expect(r.resultat).toEqual({ alignes: [], engages: [], nonRecalcules: [r.dossierId] });
          expect(r.apres).toEqual(r.avant);
          expect(r.subrogation).toBe(true);
        });
      },
    );

    it("dossier clos, avoir total : jamais touché", async () => {
      const { e, dossierId } = await factureAvantDecision(TOTAL);
      await prisma.dossierFinancement.update({
        where: { id: dossierId },
        data: { statut: "clos", montantAccordeCents: 60_000 },
      });
      const avant = await parts(dossierId);
      expect(await alignerDossiersSurSubrogation(e.sessionId, false)).toEqual({
        alignes: [],
        engages: [],
        nonRecalcules: [],
      });
      expect(await parts(dossierId)).toEqual(avant);
    });
  });

  describe("facturer un devis dont des places sont déjà facturées", () => {
    const facturerDevis = (devisId: string) => confirmerDevis({ devisId });
    const acompteDevis = (devisId: string, acomptePercent: number) =>
      confirmerDevis({ devisId, acomptePercent });
    const facturesDuDevis = (devisId: string) =>
      prisma.factureFormation.count({ where: { devisId } });

    it("place de A facturée, devis de A : refus sans numéro consommé ; l'avoir total libère", async () => {
      const e = await place(true);
      const devis = await devisDe(e.sessionId, ids.a);
      const emise = await facturerPlace(e.id);
      if (!("data" in emise)) throw new Error(emise.error);
      expect(await facturerDevis(devis.id)).toEqual({
        error: expect.stringMatching(new RegExp(`${emise.data.numero}.*avoir total`)),
      });
      expect(await facturesDuDevis(devis.id)).toBe(0);
      await facture(e, { avoirDeId: emise.data.id, ht: -50_000 });
      const r = await facturerDevis(devis.id);
      if (!("data" in r)) throw new Error(r.error);
      const rang = (numero: string) => Number(numero.split("-").at(-1));
      expect(rang(r.data.numero)).toBe(rang(emise.data.numero) + 1);
    });

    it.each([1, 2])("reportée %i fois, facturée avant ou après : refus", async (n) => {
      for (const avant of [true, false]) {
        const e = await place(true);
        const devis = await devisDe(e.sessionId, ids.a);
        if (avant) await facture(e);
        let derniere = e;
        for (let i = 0; i < n; i++) derniere = await reporter(derniere);
        if (!avant) await facture(derniere);
        expect(await facturerDevis(devis.id)).toEqual({
          error: expect.stringMatching(/places.*avoir total/),
        });
        expect(await facturesDuDevis(devis.id)).toBe(0);
      }
    });

    it("facture de place annulée, ou d'une autre entreprise : permis", async () => {
      const e = await place(true);
      const devis = await devisDe(e.sessionId, ids.a);
      await facture(e, { statut: "annulee" });
      await facture(await inscription(e.sessionId, ids.b));
      expect(await facturerDevis(devis.id)).toHaveProperty("data");
    });

    it("place sans employeur : refus si le client de la session la paie, permis si France Travail", async () => {
      for (const destinataire of ["entreprise", "france_travail"] as const) {
        const e = await inscription(await session({ inter: true, clientId: ids.a }), null);
        const devis = await devisDe(e.sessionId, ids.a);
        await prisma.factureFormation.create({ data: { ...donneesFacture(e), destinataire } });
        expect(await facturerDevis(devis.id)).toHaveProperty(
          destinataire === "entreprise" ? "error" : "data",
        );
      }
    });

    it.each([0, 1])("session facturée globalement, reportée %i fois : devis refusé", async (n) => {
      const e = await place(false);
      const devis = await devisDe(e.sessionId, ids.a);
      const emise = await facturerSession(e.sessionId);
      if (!("data" in emise)) throw new Error(emise.error);
      if (n === 1) await reporter(e);
      const refus = {
        error: expect.stringMatching(new RegExp(`${emise.data.numero}.*avoir total`)),
      };
      expect(await facturerDevis(devis.id)).toEqual(refus);
      expect(await acompteDevis(devis.id, 10)).toEqual(refus);
      expect(await facturesDuDevis(devis.id)).toBe(0);
      await facture(e, { avoirDeId: emise.data.factureId, ht: -100_000 });
      expect(await facturerDevis(devis.id)).toHaveProperty("data");
    });

    it("acompte de 300 €, part OPCO de 655,50 € : le solde vaut 44,50 € HT, 53,40 € TTC", async () => {
      const e = await place(false);
      const devis = await devisDe(e.sessionId, ids.a);
      await enSubrogation(e.sessionId, 65_550);
      const opco = await facturerA(e.sessionId, "opco");
      if (!("data" in opco)) throw new Error(opco.error);
      expect(await acompteDevis(devis.id, 30)).toHaveProperty("data");
      const solde = await facturerDevis(devis.id);
      if (!("data" in solde)) throw new Error(solde.error);
      const emise = await prisma.factureFormation.findUniqueOrThrow({
        where: { id: solde.data.factureId },
      });
      expect(emise).toMatchObject({
        montantHtCents: 4_450,
        montantTvaCents: 890,
        montantTtcCents: 5_340,
      });
      expect(JSON.stringify(emise.lignes)).toContain(
        `Part déjà facturée, facture ${opco.data.numero}`,
      );
      // Les trois factures font exactement le devis : 1 000 € HT, 200 € de TVA, 1 200 € TTC.
      const total = await prisma.factureFormation.aggregate({
        where: { OR: [{ sessionId: e.sessionId }, { devisId: devis.id }] },
        _sum: { montantHtCents: true, montantTvaCents: true, montantTtcCents: true },
      });
      expect(total._sum).toEqual({
        montantHtCents: 100_000,
        montantTvaCents: 20_000,
        montantTtcCents: 120_000,
      });
      expect(await facturerDevis(devis.id)).toHaveProperty("error");
    });

    it("part OPCO de 600 € facturée : les acomptes du devis s'arrêtent à 400 €, puis plus de solde", async () => {
      const e = await place(false);
      const devis = await devisDe(e.sessionId, ids.a);
      await enSubrogation(e.sessionId);
      const opco = await facturerA(e.sessionId, "opco");
      if (!("data" in opco)) throw new Error(opco.error);
      expect(await acompteDevis(devis.id, 41)).toEqual({
        error: expect.stringMatching(new RegExp(`${opco.data.numero}.*400,00 € HT`)),
      });
      expect(await acompteDevis(devis.id, 30)).toHaveProperty("data");
      expect(await acompteDevis(devis.id, 11)).toEqual({
        error: expect.stringMatching(/100,00 € HT/),
      });
      expect(await acompteDevis(devis.id, 10)).toHaveProperty("data");
      expect(await acompteDevis(devis.id, 1)).toHaveProperty("error");
      expect(await facturerDevis(devis.id)).toEqual({
        error: expect.stringMatching(
          new RegExp(`${opco.data.numero}.*Il ne reste rien à facturer`),
        ),
      });
    });

    it("part OPCO réduite par un avoir partiel : elle compte pour son montant net", async () => {
      const e = await place(false);
      const devis = await devisDe(e.sessionId, ids.a);
      await enSubrogation(e.sessionId);
      const opco = await facturerA(e.sessionId, "opco");
      if (!("data" in opco)) throw new Error(opco.error);
      await facture(e, { avoirDeId: opco.data.factureId, ht: -20_000 });
      expect(await acompteDevis(devis.id, 61)).toHaveProperty("error");
      expect(await acompteDevis(devis.id, 60)).toHaveProperty("data");
    });

    it("acompte de 300 € réduit de 100 €, part OPCO de 600 € : solde de 200 €, puis plus rien", async () => {
      const e = await place(false);
      const devis = await devisDe(e.sessionId, ids.a);
      await enSubrogation(e.sessionId);
      expect(await facturerA(e.sessionId, "opco")).toHaveProperty("data");
      const acompte = await acompteDevis(devis.id, 30);
      if (!("data" in acompte)) throw new Error(acompte.error);
      const avoir = await genererAvoirAction({
        factureId: acompte.data.factureId,
        motif: "Réduction d'essai",
        montantPartielHtCents: 10_000,
      });
      expect(avoir).toHaveProperty("data");
      const solde = await facturerDevis(devis.id);
      if (!("data" in solde)) throw new Error(solde.error);
      expect(
        await prisma.factureFormation.findUniqueOrThrow({ where: { id: solde.data.factureId } }),
      ).toMatchObject({ montantHtCents: 20_000, montantTvaCents: 4_000, montantTtcCents: 24_000 });
      expect(await facturerDevis(devis.id)).toHaveProperty("error");
    });

    it("COURSE : avoir partiel et solde simultanés : jamais plus que le devis", async () => {
      for (let i = 0; i < 6; i++) {
        const e = await place(false);
        const devis = await devisDe(e.sessionId, ids.a);
        const acompte = await acompteDevis(devis.id, 30);
        if (!("data" in acompte)) throw new Error(acompte.error);
        const [avoir, solde] = await Promise.all([
          genererAvoirAction({
            factureId: acompte.data.factureId,
            motif: "Réduction d'essai",
            montantPartielHtCents: 10_000,
          }),
          facturerDevis(devis.id),
        ]);
        expect(avoir).toHaveProperty("data");
        if ("error" in solde) {
          expect(solde.error).toMatch(/rechargez la page/);
          continue;
        }
        const emise = await prisma.factureFormation.findUniqueOrThrow({
          where: { id: solde.data.factureId },
        });
        // 700 € : calculé avant l'avoir ; 800 € : après. Net facturé : 900 € ou 1 000 €.
        expect([70_000, 80_000]).toContain(emise.montantHtCents);
      }
    });

    it("particulier, 200 € déjà facturés depuis la session : 30 % refusé sans numéro consommé", async () => {
      const particulier = await prisma.client.create({
        data: { numero: suivant(), raisonSociale: "Alex Essai", type: "particulier" },
        select: { id: true },
      });
      ids.particuliers.push(particulier.id);
      const e = await place(false);
      const devis = await devisDe(e.sessionId, particulier.id);
      await prisma.devis.update({
        where: { id: devis.id },
        data: { acceptedAt: new Date("2020-01-01") },
      });
      await prisma.factureFormation.create({
        data: { ...donneesFacture(e, { globale: true, ht: 20_000 }), destinataire: "stagiaire" },
      });
      const premier = await acompteDevis(devis.id, 1);
      if (!("data" in premier)) throw new Error(premier.error);
      expect(await acompteDevis(devis.id, 30)).toEqual({
        error: expect.stringContaining("L6353-6"),
      });
      expect(await facturesDuDevis(devis.id)).toBe(1);
      const suivante = await acompteDevis(devis.id, 9);
      if (!("data" in suivante)) throw new Error(suivante.error);
      const rang = (numero: string) => Number(numero.split("-").at(-1));
      expect(rang(suivante.data.numero)).toBe(rang(premier.data.numero) + 1);
    });

    it("devis de deux sessions : l'une facturée à part, l'autre se facture encore", async () => {
      const e = await place(false);
      const devis = await devisDe(e.sessionId, ids.a);
      const autre = await place(false);
      await prisma.trainingSession.update({
        where: { id: autre.sessionId },
        data: { devisId: devis.id },
      });
      await prisma.devis.update({
        where: { id: devis.id },
        data: {
          lignes: [{ designation: "Formation", quantite: 2, prixUnitaireHtCents: 100_000 }],
          montantTotalHtCents: 200_000,
        },
      });
      expect(await facturerSession(e.sessionId)).toHaveProperty("data");
      expect(await acompteDevis(devis.id, 51)).toHaveProperty("error");
      expect(await acompteDevis(devis.id, 50)).toHaveProperty("data");
    });

    it("COURSE : place demandée pendant l'émission du devis → refus, une seule facture", async () => {
      const e = await place(true);
      const devis = await devisDe(e.sessionId, ids.a);
      let r: unknown;
      h.devisVerrouille = async () => {
        h.devisVerrouille = null;
        r = await facturerPlace(e.id);
      };
      expect(await facturerDevis(devis.id)).toHaveProperty("data");
      expect(r).toEqual({ error: expect.stringMatching(/en cours/) });
      expect(await originales(e.sessionId)).toBe(0);
    });

    it("COURSE : devis facturé pendant l'émission d'une place → refus, une seule facture", async () => {
      const e = await place(true);
      const devis = await devisDe(e.sessionId, ids.a);
      let r: unknown;
      h.placeVerrouillee = async () => {
        h.placeVerrouillee = null;
        r = await facturerDevis(devis.id);
      };
      expect(await facturerPlace(e.id)).toHaveProperty("data");
      expect(r).toEqual({ error: expect.stringMatching(/en cours/) });
      expect(await facturesDuDevis(devis.id)).toBe(0);
    });
  });

  describe("facture globale contre devis", () => {
    const facturesEmises = (sessionId: string, devisId: string) =>
      prisma.factureFormation.count({ where: { OR: [{ sessionId }, { devisId }] } });

    it("COURSE : facture globale demandée pendant l'émission du devis → refus, une seule facture", async () => {
      const e = await place(false);
      const devis = await devisDe(e.sessionId, ids.a);
      let r: unknown;
      h.devisVerrouille = async () => {
        h.devisVerrouille = null;
        r = await facturerSession(e.sessionId);
      };
      expect(await confirmerDevis({ devisId: devis.id })).toHaveProperty("data");
      expect(r).toMatchObject({ code: "verrou_pris" });
      expect(await originales(e.sessionId)).toBe(0);
      expect(await facturesEmises(e.sessionId, devis.id)).toBe(1);
    });

    it("COURSE : devis facturé pendant l'émission globale → refus, une seule facture", async () => {
      const e = await place(false);
      const devis = await devisDe(e.sessionId, ids.a);
      let r: unknown;
      h.pendantEmission = async () => {
        h.pendantEmission = null;
        r = await confirmerDevis({ devisId: devis.id });
      };
      expect(await facturerSession(e.sessionId)).toHaveProperty("data");
      expect(r).toEqual({ error: expect.stringMatching(/en cours/) });
      expect(await originales(e.sessionId)).toBe(1);
      expect(await facturesEmises(e.sessionId, devis.id)).toBe(1);
    });

    it("COURSE : les deux demandées en même temps → jamais plus d'une facture", async () => {
      const e = await place(false);
      const devis = await devisDe(e.sessionId, ids.a);
      await Promise.all([facturerSession(e.sessionId), confirmerDevis({ devisId: devis.id })]);
      expect(await facturesEmises(e.sessionId, devis.id)).toBeLessThanOrEqual(1);
    });
  });

  it("COURSE : bascule demandée pendant l'émission globale → refus, la session reste intra", async () => {
    const e = await place(false);
    let r: unknown;
    h.pendantEmission = async () => {
      h.pendantEmission = null;
      r = await versInter(e.sessionId);
    };
    expect(await facturerSession(e.sessionId)).toHaveProperty("data");
    expect(r).toEqual({ error: expect.stringMatching(/en cours/) });
    expect(await estInter(e.sessionId)).toBe(false);
  });

  it("COURSE : place facturée pendant l'émission globale → refus, une seule facture", async () => {
    // Intra au départ : une session inter ne se facture jamais globalement. Elle devient inter pendant
    // l'émission, par une écriture directe (l'action, elle, refuse).
    const e = await place(false);
    let r: unknown;
    h.pendantEmission = async () => {
      h.pendantEmission = null;
      await prisma.trainingSession.update({
        where: { id: e.sessionId },
        data: { interEntreprises: true },
      });
      r = await facturerPlace(e.id);
    };
    expect(await facturerSession(e.sessionId)).toHaveProperty("data");
    expect(r).toEqual({ error: expect.stringMatching(/en cours/) });
    expect(await originales(e.sessionId)).toBe(1);
  });

  it("session inter : la facture globale est refusée, la place se facture", async () => {
    const e = await place(true);
    expect(await facturerSession(e.sessionId)).toEqual({ error: REFUS_FACTURE_SESSION_INTER });
    expect(await originales(e.sessionId)).toBe(0);
    expect(await facturerPlace(e.id)).toHaveProperty("data");
  });

  it("COURSE : émission globale demandée pendant celle d'une place → refus, une seule facture", async () => {
    const e = await place(true);
    let r: unknown;
    h.placeVerrouillee = async () => {
      h.placeVerrouillee = null;
      r = await facturerSession(e.sessionId);
    };
    expect(await facturerPlace(e.id)).toHaveProperty("data");
    expect(r).toMatchObject({ code: "verrou_pris" });
    expect(await originales(e.sessionId)).toBe(1);
  });

  describe("report demandé pendant une facturation, et inversement", () => {
    const tenterReport = (sessionId: string) =>
      reportSessionAction({
        sessionId,
        nouvelleDateDebut: new Date("2027-04-01T09:00:00Z"),
        nouvelleDateFin: new Date("2027-04-01T17:00:00Z"),
        motif: "Report d'essai",
      });
    const statutDe = async (id: string) =>
      (await prisma.trainingSession.findUniqueOrThrow({ where: { id }, select: { statut: true } }))
        .statut;
    const remplacantes = (id: string) =>
      prisma.trainingSession.count({ where: { sessionReporteeId: id } });
    const enCours = expect.stringMatching(/en cours/);

    it("COURSE : report pendant l'émission globale, d'une place ou du devis : refus, rien ne bouge", async () => {
      for (const quoi of ["globale", "place", "devis"] as const) {
        const e = await place(quoi === "place");
        const devis = quoi === "devis" ? await devisDe(e.sessionId, ids.a) : null;
        let r: unknown;
        const pendant = async () => {
          h.pendantEmission = h.placeVerrouillee = h.devisVerrouille = null;
          r = await tenterReport(e.sessionId);
        };
        if (quoi === "globale") h.pendantEmission = pendant;
        else if (quoi === "place") h.placeVerrouillee = pendant;
        else h.devisVerrouille = pendant;
        const emise = devis
          ? await confirmerDevis({ devisId: devis.id })
          : quoi === "place"
            ? await facturerPlace(e.id)
            : await facturerSession(e.sessionId);
        expect(emise).toHaveProperty("data");
        expect(r).toEqual({ error: enCours });
        expect(await statutDe(e.sessionId)).toBe("planifiee");
        expect(await remplacantes(e.sessionId)).toBe(0);
      }
    });

    it("COURSE : facturation pendant le report : refus partout, aucune facture", async () => {
      const e = await place(true);
      const devis = await devisDe(e.sessionId, ids.a);
      const r: unknown[] = [];
      h.sessionVerrouillee = async () => {
        h.sessionVerrouillee = null;
        r.push(await facturerSession(e.sessionId));
        r.push(await facturerPlace(e.id));
        r.push(await confirmerDevis({ devisId: devis.id }));
      };
      const { sessionId } = await reporter(e);
      expect(r).toEqual([
        { error: enCours, code: "verrou_pris" },
        { error: enCours },
        { error: enCours },
      ]);
      expect(
        await prisma.factureFormation.count({
          where: { OR: [{ sessionId: { in: [e.sessionId, sessionId] } }, { devisId: devis.id }] },
        }),
      ).toBe(0);
    });

    it("COURSE : la session change pendant que le report attend : refus, relu sous verrou", async () => {
      for (const data of [{ statut: "annulee" }, { montantHtCents: 90_000 }] as const) {
        const e = await place(false);
        const r = await pendantUneTransaction(
          (tx) => tx.trainingSession.update({ where: { id: e.sessionId }, data }),
          () => tenterReport(e.sessionId),
        );
        expect(r).toEqual({ error: expect.stringMatching(/vient de changer/) });
        expect(await remplacantes(e.sessionId)).toBe(0);
      }
    });

    it("COURSE : deux reports simultanés : une seule session de remplacement", async () => {
      const e = await place(false);
      const r = await Promise.all([tenterReport(e.sessionId), tenterReport(e.sessionId)]);
      expect(r.filter((x) => "data" in x)).toHaveLength(1);
      expect(await remplacantes(e.sessionId)).toBe(1);
    });
  });

  it("deux places de la même session se facturent en même temps", async () => {
    const e = await place(true);
    const voisine = await inscription(e.sessionId, ids.a);
    await prisma.enrollment.update({
      where: { id: voisine.id },
      data: { financementType: "direct", montantHtCents: 50_000 },
    });
    let r: unknown;
    h.placeVerrouillee = async () => {
      h.placeVerrouillee = null;
      r = await facturerPlace(voisine.id);
    };
    const premiere = await facturerPlace(e.id);
    expect(r).toHaveProperty("data");
    expect(premiere).toHaveProperty("data");
    expect(await originales(e.sessionId)).toBe(2);
  });
});

describe("reporter une session", () => {
  const reporterSession = async (sessionId: string): Promise<{ id: string; numero: string }> => {
    const r = await reportSessionAction({
      sessionId,
      nouvelleDateDebut: new Date("2027-04-01T09:00:00Z"),
      nouvelleDateFin: new Date("2027-04-01T17:00:00Z"),
      motif: "Report d'essai",
    });
    if (!("data" in r)) throw new Error(r.error);
    ids.sessions.push(r.data.nouvelleSessionId);
    return { id: r.data.nouvelleSessionId, numero: r.data.nouvelleSessionNumero };
  };
  const nouveauStagiaire = async () => {
    const t = await prisma.trainee.create({
      data: { nom: "Essai", prenom: "Sam", email: `${suivant()}@exemple.invalid` },
      select: { id: true },
    });
    stagiaires.push(t.id);
    return t.id;
  };
  const places = (sessionId: string) => prisma.enrollment.count({ where: { sessionId } });

  it("COURSE : place ajoutée pendant que le report attend la session : elle suit, et se facture", async () => {
    const s = await session({ inter: true, clientId: ids.a });
    await inscription(s, ids.a);
    const traineeId = await nouveauStagiaire();
    const nouvelle = await pendantUneTransaction(
      // La clé étrangère de l'inscription retient la session : le report a déjà tout lu, et attend.
      (tx) =>
        tx.enrollment.create({
          data: {
            sessionId: s,
            traineeId,
            clientId: ids.a,
            financementType: "direct",
            montantHtCents: 50_000,
          },
        }),
      () => reporterSession(s),
    );
    expect(await places(s)).toBe(0);
    expect(await places(nouvelle.id)).toBe(2);
    const { id } = await prisma.enrollment.findFirstOrThrow({ where: { traineeId } });
    expect(await genererFactureParInscriptionAction({ enrollmentId: id })).toHaveProperty("data");
  });

  it("session reportée : une nouvelle inscription est refusée et nomme la remplaçante, qui l'accepte", async () => {
    const s = await session({ inter: true, clientId: ids.a });
    const { id, numero } = await reporterSession(s);
    const traineeId = await nouveauStagiaire();
    expect(await enrollTraineeAction({ sessionId: s, traineeId })).toEqual({
      error: expect.stringContaining(numero),
    });
    expect(await places(s)).toBe(0);
    expect(await enrollTraineeAction({ sessionId: id, traineeId })).toHaveProperty("data");
  });

  it("COURSE : inscription demandée pendant le report : elle l'attend, puis est refusée", async () => {
    const s = await session({ inter: true, clientId: ids.a });
    const traineeId = await nouveauStagiaire();
    let demande: Promise<unknown> | null = null;
    h.sessionVerrouillee = async () => {
      h.sessionVerrouillee = null;
      let finie = false;
      demande = enrollTraineeAction({ sessionId: s, traineeId }).finally(() => void (finie = true));
      for (let i = 0; i < 300 && !finie; i++) {
        const [{ n }] = await prisma.$queryRaw<[{ n: number }]>`
          SELECT count(*)::int AS n FROM pg_locks WHERE NOT granted`;
        if (n > 0) return;
        await new Promise((r) => setTimeout(r, 10));
      }
    };
    const { numero } = await reporterSession(s);
    expect(await demande).toEqual({ error: expect.stringContaining(numero) });
    expect(await places(s)).toBe(0);
  });

  it.each([true, false])(
    "inter = %s : la session de remplacement garde la valeur",
    async (inter) => {
      const s = await session({ inter, clientId: ids.a });
      const e = await inscription(s, ids.b);
      const r = await reportSessionAction({
        sessionId: s,
        nouvelleDateDebut: new Date("2027-04-01T09:00:00Z"),
        nouvelleDateFin: new Date("2027-04-01T17:00:00Z"),
        motif: "Report d'essai",
      });
      expect(r).toHaveProperty("data");
      const { sessionId } = await prisma.enrollment.findUniqueOrThrow({ where: { id: e.id } });
      ids.sessions.push(sessionId);
      expect(sessionId).not.toBe(s);
      expect(await estInter(sessionId)).toBe(inter);
    },
  );
});
