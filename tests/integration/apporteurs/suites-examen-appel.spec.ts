/**
 * SUITES D'UN EXAMEN D'APPEL SUR LA COMMISSION, CONTRE UN VRAI POSTGRES.
 *
 *     pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/suites-examen-appel.spec.ts
 *
 * Ouverture (alerte si une commission est déjà versée), clôture « ne pas retenir » (présentation « dementie » dans la
 * transaction, puis suites sur la commission), rejeu, naissance d'une commission sous verrou, et les courses entre ces
 * gestes et la facturation / le versement, jouées pour de vrai avec deux connexions.
 *
 * Sans `DATABASE_URL`, ce fichier ÉCHOUE. Il REFUSE de tourner contre une base qui n'est pas jetable.
 */
// @vitest-environment node

import { randomInt, randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => {
  const brut = process.env["DATABASE_URL"];
  if (!brut) throw new Error("DATABASE_URL absent : ce test exige Postgres");
  const u = new URL(brut);
  const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
  const hoteAdmis = ["localhost", "127.0.0.1", "postgres"].includes(u.hostname);
  if (!hoteAdmis || !(/test/i.test(base) || base === "axion_ia_ci")) {
    throw new Error(`REFUS : base non jetable (hôte « ${u.hostname} », base « ${base} »).`);
  }
  return { ok: true };
});
void env;
// Le vrai écrivain chiffre le motif : une clé d'essai suffit (jamais une vraie).
process.env["PII_ENCRYPTION_KEY"] ??= "a".repeat(64);

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  /** Appelée DANS la transaction de la naissance, après le verrou des demandes et avant la relecture. */
  pauseSousVerrouNaissance: null as null | (() => Promise<void>),
  /** Appelée DANS la clôture, après l'écriture de la ligne et avant le commit. */
  pauseDansCloture: null as null | (() => Promise<void>),
  /** Appelée juste APRÈS la lecture hors transaction de l'état d'examen (facturation, versement). */
  apresLecture: null as null | (() => Promise<void>),
  /** Les avoirs émis : libellé de période et numéro. */
  pdf: [] as Array<{ numero: string; periodeLibelle: string }>,
  /** Prochains PDF d'avoir refusés (panne simulée). */
  pdfRefuses: 0,
  /** Alertes internes demandées : une seule par clé. */
  alertes: [] as Array<{ jobId: string; code: string }>,
  /** Mise en file des alertes en panne : rien ne part, rien n'est noté. */
  alertesEnPanne: false,
  /** Les e-mails d'argent demandés : gabarit et clé d'envoi. */
  emails: [] as Array<{ gabarit: string; jobId: string }>,
  /** Appelée une fois, quand le passage lit la fiche du PARRAIN pour sa part (donc après la commission du filleul). */
  avantPartParrain: null as null | (() => Promise<void>),
  /** Identifiant de l'apporteur parrain surveillé par `avantPartParrain`. */
  parrainSurveille: "",
  /** La prochaine lecture `activityLog.findFirst` échoue (panne de lecture simulée), une seule fois. */
  lectureTraceEchoue: false,
}));

// Le vrai client, avec deux crochets d'essai : une panne de la prochaine `activityLog.findFirst`, et un point d'arrêt à la lecture de la fiche du parrain.
vi.mock("@/lib/prisma", async (importOriginal) => {
  const reel = await importOriginal<typeof import("@/lib/prisma")>();
  const client = reel.prisma;
  const lier = (cible: object, prop: string | symbol) => {
    const v = Reflect.get(cible, prop, cible) as unknown;
    return typeof v === "function" ? (v as (...x: unknown[]) => unknown).bind(cible) : v;
  };
  const prisma = new Proxy(client, {
    get(cible, prop) {
      if (prop === "apporteurReseau")
        return new Proxy(cible.apporteurReseau, {
          get(d, p) {
            if (p !== "findUnique") return lier(d, p);
            return async (a: { where?: { id?: string } }) => {
              if (h.avantPartParrain && a.where?.id === h.parrainSurveille) {
                const f = h.avantPartParrain;
                h.avantPartParrain = null; // une seule fois
                await f();
              }
              return cible.apporteurReseau.findUnique(a as never);
            };
          },
        });
      if (prop !== "activityLog") return lier(cible, prop);
      return new Proxy(cible.activityLog, {
        get(d, p) {
          if (p === "findFirst" && h.lectureTraceEchoue)
            return async () => {
              h.lectureTraceEchoue = false;
              throw new Error("lecture impossible");
            };
          return lier(d, p);
        },
      });
    },
  });
  return { ...reel, prisma };
});
vi.mock("@/lib/r2-storage", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getObjectBufferR2: async () => Buffer.from("%PDF-1.4"),
  isR2Configured: () => true,
  putObjectR2: async () => undefined,
  uploadToR2: async () => undefined,
  deleteObjectR2: async () => undefined,
  existsInR2: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: () => undefined }));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async (a: { jobId: string; code: string }) => {
    // Comme le vrai : une seule fois par clé.
    if (h.alertesEnPanne || h.alertes.some((x) => x.jobId === a.jobId)) return false;
    h.alertes.push({ jobId: a.jobId, code: a.code });
    return true;
  },
}));
vi.mock("@/features/apporteurs-reseau/envoi-argent", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  envoyerEmailArgent: async (e: { gabarit: string; jobId: string }) => {
    h.emails.push({ gabarit: e.gabarit, jobId: e.jobId });
  },
}));
vi.mock("@/features/apporteurs-reseau/envois", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  envoyer: async () => "envoye",
}));
vi.mock("@/features/apporteurs-reseau/commissions", async (importOriginal) => {
  const reel = await importOriginal<Record<string, unknown>>();
  const { prisma: base } = await import("@/lib/prisma");
  const { totalTtcPieceCents } = await import("@/features/apporteurs-reseau/autofacture-donnees");
  return {
    ...reel,
    // Les alertes sont simulées en mémoire : « déjà envoyée » se lit là, comme le vrai le lit dans le journal.
    dejaEnvoye: async (jobId: string) => h.alertes.some((x) => x.jobId === jobId),
    genererPdfAutofacture: async (e: {
      apporteurId: string;
      numero: string;
      periodeLibelle?: string;
      commissionIds: string[];
      tentative?: string;
    }) => {
      if (h.pdfRefuses > 0) {
        h.pdfRefuses -= 1;
        return null;
      }
      h.pdf.push({ numero: e.numero, periodeLibelle: e.periodeLibelle ?? "" });
      const [ap, lignes] = await Promise.all([
        base.apporteurReseau.findUniqueOrThrow({
          where: { id: e.apporteurId },
          select: { regimeTva: true, numeroTva: true },
        }),
        base.commissionApporteur.findMany({
          where: { id: { in: e.commissionIds } },
          select: { montantCents: true },
        }),
      ]);
      const ht = lignes.reduce((t, l) => t + Math.abs(l.montantCents ?? 0), 0);
      const ttc = totalTtcPieceCents(
        ap.regimeTva,
        lignes.map((l) => Math.abs(l.montantCents ?? 0)),
      );
      return {
        r2Key: `essai/${e.apporteurId}/${e.numero}.${e.tentative ?? "x"}.pdf`,
        cleDefinitive: `essai/${e.apporteurId}/${e.numero}.pdf`,
        buffer: Buffer.from("%PDF-1.4"),
        filename: `${e.numero}.pdf`,
        totalTtcCents: ttc,
        regimeTva: ap.regimeTva as "assujetti" | "franchise_293b",
        numeroTva: ap.numeroTva ?? null,
        totalHtCents: ht,
        totalTvaCents: ttc - ht,
      };
    },
    publierPdfApresCommit: async () => new Map<string, string>(),
    supprimerPdfTentatives: async () => undefined,
  };
});
vi.mock("@/features/apporteurs-reseau/paiement-telegram/annonce", () => ({
  annoncerAVirer: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/annuaire", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  lireEntrepriseParSiren: async (siren: string) => ({
    ok: true,
    entreprise: { siren, active: true, francaise: true, naf: "7022Z" },
  }),
}));
vi.mock("@/features/apporteurs-reseau/examen-commission", async (importOriginal) => {
  const reel =
    await importOriginal<typeof import("@/features/apporteurs-reseau/examen-commission")>();
  return {
    ...reel,
    etatExamenPresentations: async (...a: Parameters<typeof reel.etatExamenPresentations>) => {
      const r = await reel.etatExamenPresentations(...a);
      if (h.apresLecture) {
        const f = h.apresLecture;
        h.apresLecture = null; // une seule fois
        await f();
      }
      return r;
    },
    etatExamenDansTransaction: async (...a: Parameters<typeof reel.etatExamenDansTransaction>) => {
      if (h.pauseSousVerrouNaissance) await h.pauseSousVerrouNaissance();
      return reel.etatExamenDansTransaction(...a);
    },
  };
});

import { encryptPii } from "../../../src/lib/pii-crypto";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { prisma } from "../../../src/lib/prisma";
import {
  appliquerAppelNonRetenu,
  rejouerAppelsNonRetenus,
} from "../../../src/features/apporteurs-reseau/appel-non-retenu";
import {
  CONTROLE_EN_EXAMEN as CONTROLE_EN_EXAMEN_COMMISSION,
  etatExamenPresentations,
} from "../../../src/features/apporteurs-reseau/examen-commission";
import {
  facturerApporteur,
  marquerVerse,
} from "../../../src/features/apporteurs-reseau/facturation";
import {
  constaterManquement,
  regenererAvoirsSansPiece,
} from "../../../src/features/apporteurs-reseau/manquement";
import {
  ecrireSousVerrouDeLAppel,
  passerFacturationApporteurs,
} from "../../../src/features/apporteurs-reseau/passage-quotidien";

/** La reprise ne prend qu'un avoir émis depuis plus de 15 minutes. */
const passage = () => new Date(Date.now() + 20 * 60_000);
import { reserverPresentation } from "../../../src/server/equipe/demandes/appel-reservation";
import { CONTROLE_EN_EXAMEN as CONTROLE_EN_EXAMEN_EQUIPE } from "../../../src/server/equipe/demandes/appel-equipe";
import {
  cloreExamen,
  depsExamenParDefaut,
  ouvrirExamen,
  type DbExamen,
} from "../../../src/server/equipe/demandes/examen-appel";

const SIREN = "987654324";
const SIREN_ENTREPRISE = "123456782";
const IBAN = "FR7630006000011234567890189";
const PREFIXE = "Suites-examen-";
const MOTIF = "Motif d'essai suffisamment long";

const apporteurs: string[] = [];
const presentations: string[] = [];
let adminId = "";

const attendre = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Une porte : `attendre()` bloque jusqu'à `ouvrir()`. */
function porte() {
  let ouvrir!: () => void;
  const p = new Promise<void>((r) => (ouvrir = r));
  return { attendre: () => p, ouvrir };
}

async function semerApporteur(o: { parrainId?: string } = {}): Promise<string> {
  const court = randomUUID().slice(0, 8);
  const email = `${PREFIXE}${court}@example.test`;
  const maintenant = new Date();
  const a = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Test")!,
      nom: encryptPii(court)!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: "signe",
      telephone: encryptPii("0102030405")!,
      siren: SIREN,
      denomination: `${PREFIXE}${court}`,
      adresse: "1 rue de l'Essai, 75001 Paris",
      statutJuridique: "micro_entrepreneur",
      regimeTva: "franchise_293b",
      iban: encryptPii(IBAN)!,
      signeParApporteurAt: maintenant,
      signeParSocieteAt: maintenant,
      signatureApporteur: { version: "2.6", nom: `Test ${court}` },
      ...(o.parrainId ? { parrainId: o.parrainId } : {}),
    },
    select: { id: true },
  });
  apporteurs.push(a.id);
  return a.id;
}

async function semerPresentation(
  apporteurId: string,
  o: {
    recueAt?: Date;
    statut?: "reservee" | "confirmee" | "terminee" | "dementie";
    siren?: string;
    confirmeeAt?: Date;
    protegeeJusquAt?: Date;
  } = {},
): Promise<string> {
  const p = await prisma.presentationEntreprise.create({
    data: {
      apporteurId,
      siren: o.siren ?? SIREN_ENTREPRISE,
      denomination: `${PREFIXE}societe`,
      personneNom: encryptPii("Personne")!,
      personneEmail: encryptPii("p@example.test")!,
      recueAt: o.recueAt ?? new Date(),
      statut: o.statut ?? "confirmee",
      ...(o.confirmeeAt ? { confirmeeAt: o.confirmeeAt } : {}),
      ...(o.protegeeJusquAt ? { protegeeJusquAt: o.protegeeJusquAt } : {}),
    },
    select: { id: true },
  });
  presentations.push(p.id);
  return p.id;
}

async function semerCommission(
  apporteurId: string,
  presentationId: string | null,
  o: { montant?: number; parrainage?: boolean; versee?: boolean; factureId?: string } = {},
): Promise<string> {
  const c = await prisma.commissionApporteur.create({
    data: {
      apporteurId,
      presentationId,
      factureId: o.factureId ?? randomUUID(),
      parrainage: o.parrainage ?? false,
      activite: "formation",
      factureHtCents: 100000,
      montantCents: o.montant ?? 10000,
      statut: o.versee ? "versee" : "due",
      ...(o.versee
        ? {
            verseeAt: new Date(),
            autofactureNumero: `AXI-APP-2099-${Math.floor(Math.random() * 90_000_000 + 1_000_000)}`,
            autofactureEmiseAt: new Date(),
          }
        : {}),
    },
    select: { id: true },
  });
  return c.id;
}

/** Une demande `appel_v4` + sa ligne d'appel, née de l'appel (`recueAt` de la présentation = `declareAt`). */
async function semerAppel(
  presentationId: string,
  o: {
    controle: string;
    controleAt?: Date | null;
    regime?: string;
    nee?: boolean;
    forcee?: boolean;
  },
): Promise<{ demandeId: string; ligneId: string }> {
  const p = await prisma.presentationEntreprise.findUniqueOrThrow({
    where: { id: presentationId },
    select: { recueAt: true, apporteurId: true },
  });
  const demandeId = randomUUID();
  const ligneId = randomUUID();
  const declareAt = o.nee === false ? new Date(p.recueAt.getTime() - 3_600_000) : p.recueAt;
  await prisma.teamMemberDemande.create({
    data: {
      id: demandeId,
      submissionId: randomUUID(),
      memberId: randomUUID(),
      informe: "avec_coordonnees",
      regime: o.regime ?? "appel_v4",
      presentationId,
    },
  });
  await prisma.teamMemberDemandeAppel.create({
    data: {
      id: ligneId,
      demandeId,
      auteur: "apporteur",
      nature: "contact",
      faitAt: declareAt,
      declareAt,
      moyen: "telephone",
      controle: o.controle,
      ...(o.controleAt ? { controleAt: o.controleAt } : {}),
    },
  });
  await prisma.teamMemberDemande.update({
    where: { id: demandeId },
    data: { appelContactId: ligneId },
  });
  if (o.forcee) {
    await prisma.apporteurAffectationForcee.create({
      data: {
        apporteurId: p.apporteurId,
        siren: SIREN_ENTREPRISE,
        presentationId,
        demandeId,
        motif: "motif d'essai suffisamment long",
        parId: "admin-test",
      },
    });
  }
  return { demandeId, ligneId };
}

const adminPath = (s: string) => s;
/** Les dépendances de l'examen : vraies, sauf la session, l'interrupteur et le rafraîchissement. */
function deps(extra: { db?: DbExamen } = {}) {
  // Le courrier à l'apporteur n'est pas l'objet de ces essais (il a ses propres tests) : aucun courrier, comme le prévoit
  // `DepsExamen.courrierNonRetenu` quand il est absent. Sinon le vrai envoi, sans file d'e-mails ici, rend « non parti ».
  const { courrierNonRetenu: _courrier, ...base } = depsExamenParDefaut({
    session: async () => ({ userId: adminId, role: "super_admin" }),
    interrupteur: async () => true,
    revalider: () => undefined,
    ...(extra.db ? {} : {}),
  });
  return base;
}
/** Même chose, avec une pause DANS la transaction de la clôture (après l'écriture de la ligne, avant le commit). */
function depsAvecPause() {
  const base = deps();
  const db: DbExamen = {
    adminUser: base.db.adminUser,
    teamMemberDemande: base.db.teamMemberDemande,
    teamMemberEvent: base.db.teamMemberEvent,
    $transaction: (fn, options) =>
      base.db.$transaction(async (tx) => {
        const enveloppe = new Proxy(tx, {
          get(cible, prop) {
            if (prop === "presentationEntreprise")
              return {
                findUnique: (a: Record<string, unknown>) =>
                  cible.presentationEntreprise.findUnique(a),
                updateMany: async (a: Record<string, unknown>) => {
                  if (h.pauseDansCloture) await h.pauseDansCloture();
                  return cible.presentationEntreprise.updateMany(a);
                },
              };
            const v = Reflect.get(cible, prop) as unknown;
            return typeof v === "function" ? (v as (...x: unknown[]) => unknown).bind(cible) : v;
          },
        });
        return fn(enveloppe as never);
      }, options),
  };
  return { ...base, db };
}

const FAITS_ESSAI = "Des faits d'essai suffisamment décrits.";
const ouvrir = (demandeId: string, ligneId: string, d = deps()) =>
  ouvrirExamen({ demandeId, ligneId, derniereLigneId: ligneId, motif: MOTIF }, d, adminPath);
const clore = (
  demandeId: string,
  ligneId: string,
  decision: "maintenir" | "ne_pas_retenir",
  d = deps(),
) =>
  cloreExamen(
    {
      demandeId,
      ligneId,
      derniereLigneId: ligneId,
      motif: MOTIF,
      decision,
      // « Ne pas retenir » exige les faits communiqués à l'apporteur (courrier d'examen défavorable).
      ...(decision === "ne_pas_retenir" ? { faits: FAITS_ESSAI } : {}),
    },
    d,
    adminPath,
  );

async function ligneAppel(id: string) {
  return prisma.teamMemberDemandeAppel.findUniqueOrThrow({
    where: { id },
    select: { controle: true, controleAt: true },
  });
}
async function statutPresentation(id: string) {
  return (await prisma.presentationEntreprise.findUniqueOrThrow({ where: { id } })).statut;
}
async function commission(id: string) {
  return prisma.commissionApporteur.findUniqueOrThrow({
    where: { id },
    select: { statut: true, autofactureNumero: true, verseeAt: true, montantCents: true },
  });
}
async function avoirsDe(commissionId: string) {
  return prisma.commissionApporteur.findMany({
    where: { palier: `reprise-de:${commissionId}` },
    select: { id: true, avoirNumero: true, statut: true, montantCents: true },
  });
}
/** Photographie de toutes les lignes de commission d'une présentation (pour « même état après rejeu »). */
async function etat(presentationId: string) {
  const lignes = await prisma.commissionApporteur.findMany({
    where: { presentationId },
    orderBy: { id: "asc" },
    select: {
      id: true,
      statut: true,
      autofactureNumero: true,
      verseeAt: true,
      montantCents: true,
      avoirNumero: true,
    },
  });
  const origines = lignes.map((l) => l.id);
  const avoirs = await prisma.commissionApporteur.findMany({
    where: { palier: { in: origines.map((i) => `reprise-de:${i}`) } },
    orderBy: { id: "asc" },
    select: { id: true, statut: true, avoirNumero: true, montantCents: true },
  });
  return JSON.stringify({ lignes, avoirs });
}
async function facturer(apporteurId: string): Promise<string> {
  const r = await facturerApporteur(apporteurId);
  if (!r.ok) throw new Error(`facturation refusée : ${r.message}`);
  return r.numero;
}

beforeAll(async () => {
  await prisma.$queryRaw`SELECT 1`;
  const annee = Number(
    new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric" }).format(
      new Date(),
    ),
  );
  // La série repart au-dessus d'un numéro propre à cette exécution (tables en ajout seul).
  const seq = Math.floor((Date.now() - 1_700_000_000_000) / 1000) * 50;
  await prisma.commissionApporteur.create({
    data: {
      apporteurId: await semerApporteur(),
      factureId: randomUUID(),
      activite: "formation",
      factureHtCents: 0,
      montantCents: 0,
      statut: "annulee",
      autofactureNumero: `AXI-APP-${annee}-${String(seq).padStart(4, "0")}`,
    },
  });
  const a = await prisma.adminUser.create({
    data: {
      name: `${PREFIXE}admin`,
      email: `${PREFIXE}${randomUUID().slice(0, 8)}@example.test`,
      passwordHash: "x".repeat(60),
      role: "super_admin",
      status: "active",
    },
    select: { id: true },
  });
  adminId = a.id;
});

beforeEach(() => {
  h.pauseSousVerrouNaissance = null;
  h.pauseDansCloture = null;
  h.apresLecture = null;
  h.pdf = [];
  h.pdfRefuses = 0;
  h.alertes = [];
  h.emails = [];
  h.lectureTraceEchoue = false;
  h.avantPartParrain = null;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("constante de l'examen", () => {
  it("la valeur écrite par l'équipe est celle que lit la commission : « doute », et c'est ce que la base porte", async () => {
    expect(CONTROLE_EN_EXAMEN_EQUIPE).toBe("doute");
    expect(CONTROLE_EN_EXAMEN_COMMISSION).toBe(CONTROLE_EN_EXAMEN_EQUIPE);
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    await semerCommission(a, p);
    const { demandeId, ligneId } = await semerAppel(p, { controle: "coherent" });
    expect(await ouvrir(demandeId, ligneId)).toMatchObject({ ok: true });
    expect((await ligneAppel(ligneId)).controle).toBe("doute");
    // Et la commission le voit : la présentation est « en examen ».
    expect((await etatExamenPresentations(prisma, [p])).enExamen.has(p)).toBe(true);
  });
});

describe("ouverture", () => {
  it("accepte « a_controler » ET « coherent » sans date de contrôle ; refuse un « coherent » déjà daté", async () => {
    const a = await semerApporteur();
    const p1 = await semerPresentation(a);
    const p2 = await semerPresentation(a);
    const p3 = await semerPresentation(a);
    const un = await semerAppel(p1, { controle: "a_controler" });
    const deux = await semerAppel(p2, { controle: "coherent" });
    const trois = await semerAppel(p3, { controle: "coherent", controleAt: new Date() });
    expect(await ouvrir(un.demandeId, un.ligneId)).toMatchObject({ ok: true });
    expect(await ouvrir(deux.demandeId, deux.ligneId)).toMatchObject({ ok: true });
    expect(await ouvrir(trois.demandeId, trois.ligneId)).toMatchObject({
      ok: false,
      code: "deja_clos",
    });
    expect((await ligneAppel(un.ligneId)).controle).toBe("doute");
    expect((await ligneAppel(trois.ligneId)).controle).toBe("coherent");
  });

  it("une commission déjà versée : UNE alerte interne, la commission n'est pas touchée", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p, { versee: true });
    const { demandeId, ligneId } = await semerAppel(p, { controle: "a_controler" });
    await ouvrir(demandeId, ligneId);
    expect(h.alertes.filter((x) => x.jobId === `appel-deja-verse-${p}`)).toHaveLength(1);
    expect((await commission(c)).statut).toBe("versee");
  });

  it("une commission déjà versée, alerte en panne : la suite échoue à l'écran, l'examen est écrit", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    await semerCommission(a, p, { versee: true });
    const { demandeId, ligneId } = await semerAppel(p, { controle: "a_controler" });
    h.alertesEnPanne = true;
    const r = await ouvrir(demandeId, ligneId);
    h.alertesEnPanne = false;
    expect(r).toMatchObject({ ok: true, suiteEchouee: true });
    expect((await ligneAppel(ligneId)).controle).toBe("doute");
    expect(h.alertes).toEqual([]);
  });

  it("alerte déjà partie à l'ouverture : la clôture compte l'équipe comme prévenue ; sinon, elle ne l'affirme pas", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    await semerCommission(a, p, { versee: true });
    const x = await semerAppel(p, { controle: "a_controler" });
    expect(await ouvrir(x.demandeId, x.ligneId)).toMatchObject({
      ok: true,
      message: "Examen ouvert.",
    });
    const r = await clore(x.demandeId, x.ligneId, "ne_pas_retenir");
    expect(r.ok && r.message).toContain("l'équipe est prévenue");
    expect(h.alertes.filter((y) => y.jobId === `appel-deja-verse-${p}`)).toHaveLength(1);

    const q = await semerPresentation(a);
    await semerCommission(a, q, { versee: true });
    const y = await semerAppel(q, { controle: "doute", controleAt: new Date() });
    h.alertesEnPanne = true;
    const r2 = await clore(y.demandeId, y.ligneId, "ne_pas_retenir");
    h.alertesEnPanne = false;
    expect(r2.ok && r2.message).toContain("à examiner dans Apporteurs › Commissions");
    expect(r2.ok && r2.message).not.toContain("prévenue");
  });

  it("aucune alerte quand rien n'est versé, ni quand la demande n'est pas d'un appel (garde_v3)", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    await semerCommission(a, p);
    const x = await semerAppel(p, { controle: "a_controler" });
    await ouvrir(x.demandeId, x.ligneId);
    const q = await semerPresentation(a);
    await semerCommission(a, q, { versee: true });
    const y = await semerAppel(q, { controle: "a_controler", regime: "garde_v3" });
    await ouvrir(y.demandeId, y.ligneId);
    expect(h.alertes).toEqual([]);
  });
});

describe("« ne pas retenir » : la présentation née de l'appel passe « dementie » dans la transaction", () => {
  it("présentation « dementie » ; « maintenir » ne la touche pas", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const q = await semerPresentation(a);
    const x = await semerAppel(p, { controle: "doute", controleAt: new Date() });
    const y = await semerAppel(q, { controle: "doute", controleAt: new Date() });
    expect(await clore(x.demandeId, x.ligneId, "ne_pas_retenir")).toMatchObject({
      ok: true,
      message:
        "Appel non retenu. La présentation liée à cet appel est terminée. Aucune commission n'a été modifiée.",
    });
    expect(await clore(y.demandeId, y.ligneId, "maintenir")).toMatchObject({
      ok: true,
      message: "Appel maintenu.",
    });
    expect(await statutPresentation(p)).toBe("dementie");
    expect(await statutPresentation(q)).toBe("confirmee");
  });

  it("si la suite sur la commission échoue après le commit, la clôture et la présentation restent écrites", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    const x = await semerAppel(p, { controle: "doute", controleAt: new Date() });
    const d = deps();
    const avecPanne = {
      ...d,
      suites: {
        apresNonRetenu: async () => {
          throw new Error("panne simulée");
        },
      },
    };
    expect(await clore(x.demandeId, x.ligneId, "ne_pas_retenir", avecPanne)).toMatchObject({
      ok: true,
    });
    expect(await statutPresentation(p)).toBe("dementie");
    expect((await commission(c)).statut).toBe("due"); // pas encore appliquée : le passage quotidien la rejoue
    expect(await rejouerAppelsNonRetenus(new Date())).toBeGreaterThanOrEqual(1);
    expect((await commission(c)).statut).toBe("annulee");
  });
});

describe("périmètre : rien d'autre n'est jamais touché", () => {
  it("demande garde_v3, présentation ordinaire, attribution forcée, présentation non née de l'appel", async () => {
    const a = await semerApporteur();
    const cas: Array<{ nom: string; p: string; c: string; demandeId?: string; ligneId?: string }> =
      [];
    for (const [nom, o] of [
      ["garde_v3", { controle: "doute", regime: "garde_v3" }],
      ["forcee", { controle: "doute", forcee: true }],
      ["pas_nee_de_l_appel", { controle: "doute", nee: false }],
    ] as const) {
      const p = await semerPresentation(a);
      const c = await semerCommission(a, p);
      const x = await semerAppel(p, { ...o, controleAt: new Date() });
      cas.push({ nom, p, c, ...x });
    }
    // Une présentation ordinaire : aucune demande du tout.
    const ordinaire = await semerPresentation(a);
    const cOrd = await semerCommission(a, ordinaire);
    for (const k of cas) {
      expect(await clore(k.demandeId!, k.ligneId!, "ne_pas_retenir")).toMatchObject({ ok: true });
      // Même rejouée explicitement, la fonction ne touche rien : l'appel n'est pas « non retenu » pour la commission.
      expect((await appliquerAppelNonRetenu(k.p)).applique).toBe(false);
      expect(await statutPresentation(k.p)).toBe("confirmee");
      expect((await commission(k.c)).statut).toBe("due");
    }
    expect((await appliquerAppelNonRetenu(ordinaire)).applique).toBe(false);
    expect((await commission(cOrd)).statut).toBe("due");
  });

  it("le passage quotidien ne rejoue rien pour une présentation hors périmètre", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    await semerAppel(p, { controle: "non_retenue", controleAt: new Date(), regime: "garde_v3" });
    await rejouerAppelsNonRetenus(new Date());
    expect((await commission(c)).statut).toBe("due");
  });

  it("examen clos « maintenir » : la commission suit son cours (facturée, puis versée)", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    const x = await semerAppel(p, { controle: "a_controler" });
    await ouvrir(x.demandeId, x.ligneId);
    expect((await ligneAppel(x.ligneId)).controle).toBe("doute");
    await clore(x.demandeId, x.ligneId, "maintenir");
    expect((await appliquerAppelNonRetenu(p)).applique).toBe(false);
    const numero = await facturer(a);
    expect(await marquerVerse(a, new Date(), numero)).toMatchObject({ ok: true });
    expect((await commission(c)).statut).toBe("versee");
    expect(h.pdf).toHaveLength(1); // l'autofacture seule : aucun avoir
  });
});

describe("suites sur la commission, selon son état", () => {
  it("non facturée : « annulee », part du parrain comprise ; le rejeu laisse le même état", async () => {
    const filleul = await semerApporteur();
    const parrain = await semerApporteur();
    const p = await semerPresentation(filleul);
    const facture = randomUUID();
    const c1 = await semerCommission(filleul, p, { factureId: facture });
    const c2 = await semerCommission(parrain, p, { factureId: facture, parrainage: true });
    const x = await semerAppel(p, { controle: "doute", controleAt: new Date() });
    await clore(x.demandeId, x.ligneId, "ne_pas_retenir");
    expect((await commission(c1)).statut).toBe("annulee");
    expect((await commission(c2)).statut).toBe("annulee");
    const avant = await etat(p);
    await appliquerAppelNonRetenu(p);
    await appliquerAppelNonRetenu(p);
    expect(await etat(p)).toBe(avant);
  });

  it("facturée non versée : « retenue » + UN avoir au libellé neutre, une seule fois même rejouée 3 fois", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    const x = await semerAppel(p, { controle: "doute", controleAt: new Date() });
    // Facturée AVANT la décision : l'autofacture est émise, pas versée. (Un examen ouvert ne bloque pas la facture.)
    const numero = await facturer(a);
    h.pdf = [];
    await clore(x.demandeId, x.ligneId, "ne_pas_retenir");
    expect((await commission(c)).statut).toBe("retenue");
    expect((await commission(c)).autofactureNumero).toBe(numero);
    const apres1 = await etat(p);
    await appliquerAppelNonRetenu(p);
    await appliquerAppelNonRetenu(p);
    expect(await etat(p)).toBe(apres1);
    const avoirs = await avoirsDe(c);
    expect(avoirs).toHaveLength(1);
    expect(avoirs[0]!.montantCents).toBe(-10000);
    expect(h.pdf).toHaveLength(1); // un seul avoir émis
    expect(h.pdf[0]!.periodeLibelle).toMatch(/^régularisation de l'autofacture au /);
    expect(h.pdf[0]!.periodeLibelle).not.toMatch(/manquement|4\.5 bis|appel|examen/i);
  });

  it("facturée entre la lecture et l'écriture : jamais annulée à l'aveugle, retenue avec avoir au rejeu", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    await semerAppel(p, { controle: "non_retenue", controleAt: new Date() });
    // L'autofacturation passe entre la lecture des lignes et l'écriture de l'annulation.
    await appliquerAppelNonRetenu(p, new Date(), async () => {
      await prisma.commissionApporteur.update({
        where: { id: c },
        data: {
          autofactureNumero: `AXI-APP-2099-${randomInt(1_000_000, 99_999_999)}`,
          autofactureEmiseAt: new Date(),
        },
      });
    });
    expect((await commission(c)).statut).toBe("due"); // l'annulation conditionnelle n'a rien écrit
    await appliquerAppelNonRetenu(p); // le rejeu la voit facturée : retenue + avoir
    expect((await commission(c)).statut).toBe("retenue");
    expect(await avoirsDe(c)).toHaveLength(1);
  });

  it("déjà versée : intacte, UNE alerte même rejouée", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p, { versee: true });
    const x = await semerAppel(p, { controle: "doute", controleAt: new Date() });
    await clore(x.demandeId, x.ligneId, "ne_pas_retenir");
    await appliquerAppelNonRetenu(p);
    await appliquerAppelNonRetenu(p);
    expect((await commission(c)).statut).toBe("versee");
    expect(await avoirsDe(c)).toHaveLength(0);
    expect(h.alertes.filter((y) => y.jobId === `appel-deja-verse-${p}`)).toHaveLength(1);
  });

  it("la trace ne porte aucun motif", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    const x = await semerAppel(p, { controle: "doute", controleAt: new Date() });
    await clore(x.demandeId, x.ligneId, "ne_pas_retenir");
    const trace = await prisma.activityLog.findFirstOrThrow({
      where: { targetId: c, action: "commission_apporteur.annulee_appel_non_retenu" },
    });
    expect(JSON.stringify(trace.changes)).not.toMatch(/motif/i);
    expect(JSON.stringify(trace.changes)).not.toContain(MOTIF);
  });

  it("passage quotidien : rejoue pour une ligne non retenue qui porte encore une commission vivante", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    await semerAppel(p, { controle: "non_retenue", controleAt: new Date() }); // posée sans passer par la clôture
    expect(await rejouerAppelsNonRetenus(new Date())).toBeGreaterThanOrEqual(1);
    expect((await commission(c)).statut).toBe("annulee");
  });
});

describe("libellé de l'avoir à la régénération", () => {
  it("un avoir d'appel non retenu garde son libellé neutre ; un avoir de manquement garde le sien", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    const x = await semerAppel(p, { controle: "doute", controleAt: new Date() });
    await facturer(a);
    h.pdf = [];
    h.pdfRefuses = 1; // le PDF de l'avoir échoue à l'émission : la régénération le refera
    await clore(x.demandeId, x.ligneId, "ne_pas_retenir");
    expect(h.pdf).toHaveLength(0);
    expect(await avoirsDe(c)).toHaveLength(1);
    await regenererAvoirsSansPiece(passage());
    const numeroAvoir = (await avoirsDe(c))[0]!.avoirNumero;
    const regenere = h.pdf.filter((y) => y.numero === numeroAvoir);
    expect(regenere).toHaveLength(1);
    expect(regenere[0]!.periodeLibelle).toMatch(/^régularisation de l'autofacture au /);
    expect(regenere[0]!.periodeLibelle).not.toMatch(/manquement|4\.5 bis/);

    // Témoin : une présentation de manquement (sans appel non retenu) garde le libellé du manquement.
    const b = await semerApporteur();
    const q = await semerPresentation(b);
    await semerCommission(b, q);
    await facturer(b);
    h.pdf = [];
    h.pdfRefuses = 1;
    await constaterManquement({
      presentationId: q,
      faits: "Des faits d'essai suffisamment décrits.",
    });
    const [ligneQ] = await prisma.commissionApporteur.findMany({ where: { presentationId: q } });
    const numeroQ = (await avoirsDe(ligneQ!.id))[0]!.avoirNumero;
    await regenererAvoirsSansPiece(passage());
    expect(
      h.pdf.filter((y) => y.numero === numeroQ).every((y) => /manquement/.test(y.periodeLibelle)),
    ).toBe(true);
    expect(h.pdf.some((y) => y.numero === numeroQ)).toBe(true);
  });

  it("un avoir neutre régénéré n'envoie AUCUN e-mail de manquement (comme le chemin normal) ; le manquement, lui, l'envoie", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    const x = await semerAppel(p, { controle: "doute", controleAt: new Date() });
    await facturer(a);
    h.pdfRefuses = 1;
    await clore(x.demandeId, x.ligneId, "ne_pas_retenir");
    h.emails = [];
    await regenererAvoirsSansPiece(passage());
    const numero = (await avoirsDe(c))[0]!.avoirNumero!;
    expect(h.pdf.some((y) => y.numero === numero)).toBe(true); // la pièce est bien refaite
    expect(h.emails.filter((e) => e.gabarit === "apporteur-manquement")).toEqual([]);
    expect(h.emails).toEqual([]);

    // Témoin : l'avoir d'un manquement constaté part, lui, avec son e-mail.
    const b = await semerApporteur();
    const q = await semerPresentation(b);
    const cq = await semerCommission(b, q);
    await facturer(b);
    h.pdfRefuses = 1;
    await constaterManquement({
      presentationId: q,
      faits: "Des faits d'essai suffisamment décrits.",
    });
    h.emails = [];
    await regenererAvoirsSansPiece(passage());
    const numeroQ = (await avoirsDe(cq))[0]!.avoirNumero!;
    expect(
      h.emails.some((e) => e.gabarit === "apporteur-manquement" && e.jobId.includes(numeroQ)),
    ).toBe(true);
  });

  it("le libellé neutre se décide sur la trace écrite à l'émission : une affectation forcée posée après coup ne le change pas", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    const x = await semerAppel(p, { controle: "doute", controleAt: new Date() });
    await facturer(a);
    h.pdfRefuses = 1;
    await clore(x.demandeId, x.ligneId, "ne_pas_retenir");
    // Après coup, la présentation n'est plus déduite « non retenue » (affectation forcée).
    await prisma.apporteurAffectationForcee.create({
      data: {
        apporteurId: a,
        siren: SIREN_ENTREPRISE,
        presentationId: p,
        demandeId: x.demandeId,
        motif: "motif d'essai suffisamment long",
        parId: "admin-test",
      },
    });
    h.pdf = [];
    h.emails = [];
    await regenererAvoirsSansPiece(passage());
    const numero = (await avoirsDe(c))[0]!.avoirNumero!;
    const refait = h.pdf.filter((y) => y.numero === numero);
    expect(refait).toHaveLength(1);
    expect(refait[0]!.periodeLibelle).toMatch(/^régularisation de l'autofacture au /);
    expect(refait[0]!.periodeLibelle).not.toMatch(/manquement|4\.5 bis/);
    expect(h.emails).toEqual([]);
  });

  it("lecture de la trace impossible : l'avoir est sauté pour ce passage (jamais le libellé du manquement), repris au suivant", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    const x = await semerAppel(p, { controle: "doute", controleAt: new Date() });
    await facturer(a);
    h.pdfRefuses = 1;
    await clore(x.demandeId, x.ligneId, "ne_pas_retenir");
    const numero = (await avoirsDe(c))[0]!.avoirNumero!;
    h.pdf = [];
    h.emails = [];
    h.lectureTraceEchoue = true;
    try {
      await regenererAvoirsSansPiece(passage());
    } finally {
      h.lectureTraceEchoue = false;
    }
    expect(h.pdf.filter((y) => y.numero === numero)).toEqual([]);
    expect(h.emails).toEqual([]);
    // Passage suivant : la lecture marche, l'avoir est refait avec le libellé neutre.
    await regenererAvoirsSansPiece(passage());
    const refait = h.pdf.filter((y) => y.numero === numero);
    expect(refait).toHaveLength(1);
    expect(refait[0]!.periodeLibelle).toMatch(/^régularisation de l'autofacture au /);
  });
});

describe("trace de libération d'une reprise bloquée par une retenue d'appel non retenu", () => {
  it("le journal ne cite ni manquement ni article", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    const x = await semerAppel(p, { controle: "doute", controleAt: new Date() });
    const numero = await facturer(a);
    // Une reprise non soldée, imputée sur la même autofacture : la retenue la laisse sans ligne libre.
    const reprise = await prisma.commissionApporteur.create({
      data: {
        apporteurId: a,
        factureId: randomUUID(),
        activite: "formation",
        palier: `reprise-de:${randomUUID()}`,
        factureHtCents: 0,
        montantCents: -3000,
        statut: "reprise",
        autofactureNumero: numero,
        releveMois: "2099-01",
      },
      select: { id: true },
    });
    await clore(x.demandeId, x.ligneId, "ne_pas_retenir");
    expect((await commission(c)).statut).toBe("retenue");
    const traces = await prisma.activityLog.findMany({
      where: { action: "commission_apporteur.reprise_liberee", targetId: reprise.id },
      select: { changes: true },
    });
    expect(traces).toHaveLength(1);
    expect(JSON.stringify(traces[0]!.changes)).not.toMatch(/manquement|4\.5 bis|art\./i);
  });
});

describe("l'écrivain réel de la présentation (appel-reservation.ts)", () => {
  it("`recueAt` de la présentation = `declareAt` de la ligne : la présentation est bien « née de l'appel »", async () => {
    const a = await semerApporteur();
    const sub = await prisma.submission.create({
      data: {
        type: "contact",
        companyName: `${PREFIXE}societe`,
        contactName: encryptPii("Jean Essai")!,
        contactEmail: `${PREFIXE}${randomUUID().slice(0, 8)}@example.test`,
        details: {},
      },
      select: { id: true },
    });
    const declareAt = new Date();
    const demandeId = randomUUID();
    const ligneId = randomUUID();
    const pid = await prisma.$transaction(async (tx) => {
      const id = await reserverPresentation(
        tx,
        { submissionId: sub.id, siret: `${SIREN_ENTREPRISE}00010` },
        SIREN_ENTREPRISE,
        a,
        declareAt,
      );
      await tx.teamMemberDemande.create({
        data: {
          id: demandeId,
          submissionId: sub.id,
          memberId: randomUUID(),
          informe: "avec_coordonnees",
          regime: "appel_v4",
          presentationId: id,
        },
      });
      await tx.teamMemberDemandeAppel.create({
        data: {
          id: ligneId,
          demandeId,
          auteur: "apporteur",
          nature: "contact",
          faitAt: declareAt,
          declareAt,
          moyen: "telephone",
          controle: "a_controler",
        },
      });
      await tx.teamMemberDemande.update({
        where: { id: demandeId },
        data: { appelContactId: ligneId },
      });
      return id;
    });
    presentations.push(pid);
    const ecrite = await prisma.presentationEntreprise.findUniqueOrThrow({ where: { id: pid } });
    expect(ecrite.recueAt.getTime()).toBe(declareAt.getTime());
    // Ouverture puis clôture par les vrais gestes : le lien tient de bout en bout.
    expect(await ouvrir(demandeId, ligneId)).toMatchObject({ ok: true });
    expect((await etatExamenPresentations(prisma, [pid])).enExamen.has(pid)).toBe(true);
    expect(await clore(demandeId, ligneId, "ne_pas_retenir")).toMatchObject({ ok: true });
    expect(await statutPresentation(pid)).toBe("dementie");
  });
});

describe("FOR UPDATE effectif", () => {
  it("pendant la clôture, la demande est verrouillée pour toute autre connexion", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const x = await semerAppel(p, { controle: "doute", controleAt: new Date() });
    const enPause = porte();
    const liberer = porte();
    h.pauseDansCloture = async () => {
      enPause.ouvrir();
      await liberer.attendre();
    };
    const cloture = clore(x.demandeId, x.ligneId, "ne_pas_retenir", depsAvecPause());
    await enPause.attendre();
    // Une autre connexion : ni verrou exclusif ni verrou partagé ne s'obtient sans attendre.
    const tenter = (mode: "UPDATE" | "SHARE") =>
      prisma.$transaction(async (tx) =>
        mode === "UPDATE"
          ? tx.$queryRaw`SELECT id FROM team_member_demandes WHERE id = ${x.demandeId}::uuid FOR UPDATE NOWAIT`
          : tx.$queryRaw`SELECT id FROM team_member_demandes WHERE id = ${x.demandeId}::uuid FOR SHARE NOWAIT`,
      );
    await expect(tenter("UPDATE")).rejects.toThrow();
    await expect(tenter("SHARE")).rejects.toThrow();
    liberer.ouvrir();
    expect(await cloture).toMatchObject({ ok: true });
    // Après le commit, le verrou est rendu.
    await expect(tenter("UPDATE")).resolves.toBeDefined();
  });
});

describe("naissance d'une commission sous verrou (SIREN, puis demandes, puis relecture)", () => {
  const naitre = (a: string, p: string, factureId = randomUUID()) =>
    ecrireSousVerrouDeLAppel({ id: p, siren: SIREN_ENTREPRISE }, true, async (tx) => {
      await tx.commissionApporteur.create({
        data: {
          apporteurId: a,
          presentationId: p,
          factureId,
          activite: "formation",
          factureHtCents: 100000,
          montantCents: 10000,
          statut: "due",
        },
      });
    });

  it("sans examen : la commission naît", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    expect(await naitre(a, p)).toBe("ecrite");
    expect(await prisma.commissionApporteur.count({ where: { presentationId: p } })).toBe(1);
  });

  it("course ouverture / naissance : l'ouverture attend la naissance, la commission naît non versée", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const x = await semerAppel(p, { controle: "a_controler" });
    const enPause = porte();
    const liberer = porte();
    const ordre: string[] = [];
    h.pauseSousVerrouNaissance = async () => {
      h.pauseSousVerrouNaissance = null;
      enPause.ouvrir();
      await liberer.attendre();
    };
    const naissance = naitre(a, p).then((r) => {
      ordre.push("naissance");
      return r;
    });
    await enPause.attendre();
    const ouverture = ouvrir(x.demandeId, x.ligneId).then((r) => {
      ordre.push("ouverture");
      return r;
    });
    await attendre(400); // l'ouverture a eu le temps de passer si rien ne la retenait
    expect(ordre).toEqual([]);
    liberer.ouvrir();
    expect(await naissance).toBe("ecrite");
    expect(await ouverture).toMatchObject({ ok: true });
    expect(ordre).toEqual(["naissance", "ouverture"]);
    const lignes = await prisma.commissionApporteur.findMany({ where: { presentationId: p } });
    expect(lignes).toHaveLength(1);
    expect(lignes[0]!.verseeAt).toBeNull();
    expect((await etatExamenPresentations(prisma, [p])).enExamen.has(p)).toBe(true);
  });

  it("course clôture / naissance : la clôture tient la demande, la naissance relit APRÈS et n'écrit rien", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const x = await semerAppel(p, { controle: "doute", controleAt: new Date() });
    const enPause = porte();
    const liberer = porte();
    h.pauseDansCloture = async () => {
      enPause.ouvrir();
      await liberer.attendre();
    };
    const cloture = clore(x.demandeId, x.ligneId, "ne_pas_retenir", depsAvecPause());
    await enPause.attendre();
    let fini = false;
    const naissance = naitre(a, p).then((r) => {
      fini = true;
      return r;
    });
    await attendre(400);
    expect(fini).toBe(false); // la naissance attend le verrou de la demande
    liberer.ouvrir();
    expect(await cloture).toMatchObject({ ok: true });
    expect(await naissance).toBe("ecartee");
    expect(await prisma.commissionApporteur.count({ where: { presentationId: p } })).toBe(0);
  });

  it("l'autre ordre : la naissance tient son verrou, la clôture attend, puis annule la commission née", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const x = await semerAppel(p, { controle: "doute", controleAt: new Date() });
    const enPause = porte();
    const liberer = porte();
    h.pauseSousVerrouNaissance = async () => {
      h.pauseSousVerrouNaissance = null;
      enPause.ouvrir();
      await liberer.attendre();
    };
    const naissance = naitre(a, p);
    await enPause.attendre();
    let finie = false;
    const cloture = clore(x.demandeId, x.ligneId, "ne_pas_retenir").then((r) => {
      finie = true;
      return r;
    });
    await attendre(400);
    expect(finie).toBe(false);
    liberer.ouvrir();
    expect(await naissance).toBe("ecrite");
    expect(await cloture).toMatchObject({ ok: true });
    const [ligne] = await prisma.commissionApporteur.findMany({ where: { presentationId: p } });
    expect(ligne!.statut).toBe("annulee");
  });

  it("un appel déjà non retenu (ligne posée sans clôture, présentation encore protégée) : rien ne naît", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    await semerAppel(p, { controle: "non_retenue", controleAt: new Date() });
    expect(await naitre(a, p)).toBe("ecartee");
    expect(await prisma.commissionApporteur.count({ where: { presentationId: p } })).toBe(0);
  });

  it("une présentation démentie : rien ne naît non plus", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a, { statut: "dementie" });
    expect(await naitre(a, p)).toBe("ecartee");
    expect(await prisma.commissionApporteur.count({ where: { presentationId: p } })).toBe(0);
  });
});

describe("courses avec la facturation et le versement", () => {
  it("course clôture / autofacturation : la décision tombe entre la lecture et la transaction, rien n'est facturé", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    const x = await semerAppel(p, { controle: "coherent" });
    h.apresLecture = async () => {
      await ouvrir(x.demandeId, x.ligneId);
      await clore(x.demandeId, x.ligneId, "ne_pas_retenir");
    };
    const r = await facturerApporteur(a).catch((e: Error) => ({ ok: false, message: e.message }));
    expect(r.ok).toBe(false);
    expect((await commission(c)).autofactureNumero).toBeNull();
    // Les suites ont déjà tout fait : la commission n'a jamais été facturée, elle est annulée.
    expect((await commission(c)).statut).toBe("annulee");
  });

  it("course clôture / versement : la décision tombe entre la lecture et la transaction, rien n'est versé", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    const x = await semerAppel(p, { controle: "coherent" });
    const numero = await facturer(a);
    h.apresLecture = async () => {
      await ouvrir(x.demandeId, x.ligneId);
      await clore(x.demandeId, x.ligneId, "ne_pas_retenir");
    };
    const r = await marquerVerse(a, new Date(), numero).catch((e: Error) => ({
      ok: false,
      message: e.message,
    }));
    expect(r.ok).toBe(false);
    const apres = await commission(c);
    expect(apres.verseeAt).toBeNull();
    expect(apres.statut).not.toBe("versee");
    // L'autofacture était émise : la clôture l'a retenue avec un avoir, une seule fois.
    expect(apres.statut).toBe("retenue");
    expect(await avoirsDe(c)).toHaveLength(1);
  });

  it("l'autre ordre : le versement a eu lieu avant la clôture : la commission versée n'est pas touchée, une alerte", async () => {
    const a = await semerApporteur();
    const p = await semerPresentation(a);
    const c = await semerCommission(a, p);
    const x = await semerAppel(p, { controle: "coherent" });
    const numero = await facturer(a);
    expect(await marquerVerse(a, new Date(), numero)).toMatchObject({ ok: true });
    await ouvrir(x.demandeId, x.ligneId);
    expect(h.alertes.some((y) => y.jobId === `appel-deja-verse-${p}`)).toBe(true);
    await clore(x.demandeId, x.ligneId, "ne_pas_retenir");
    expect((await commission(c)).statut).toBe("versee");
    expect(await avoirsDe(c)).toHaveLength(0);
    expect(h.alertes.filter((y) => y.jobId === `appel-deja-verse-${p}`)).toHaveLength(1);
  });
});

describe("le passage lui-même : chemin contrôlé et part du parrain", () => {
  /** Un SIREN valide (clé de Luhn), propre à chaque essai : aucune autre présentation ne couvre la commande. */
  function sirenNeuf(): string {
    const base = String(randomInt(10_000_000, 99_999_999));
    for (let c = 0; c < 10; c += 1) {
      const t = `${base}${c}`;
      let somme = 0;
      for (let i = 0; i < 9; i += 1) {
        let d = Number(t[8 - i]);
        if (i % 2 === 1) {
          d *= 2;
          if (d > 9) d -= 9;
        }
        somme += d;
      }
      if (somme % 10 === 0) return t;
    }
    throw new Error("SIREN d'essai introuvable");
  }
  const jours = (n: number) => new Date(Date.now() + n * 86_400_000);

  /** La commande payée du client de ce SIREN : c'est ce que le passage transforme en commission. */
  async function semerCommande(siren: string): Promise<void> {
    const court = randomUUID().slice(0, 8);
    const client = await prisma.client.create({
      data: { numero: `${PREFIXE}C-${court}`, raisonSociale: `${PREFIXE}client`, siren },
      select: { id: true },
    });
    await prisma.factureFormation.create({
      data: {
        numero: `${PREFIXE}F-${court}`,
        destinataire: "entreprise",
        destinataireNom: `${PREFIXE}client`,
        montantHtCents: 100000,
        statut: "payee",
        clientId: client.id,
        activite: "formation",
        emiseAt: new Date(),
        paidAt: new Date(),
      },
    });
  }
  /** Présentation « réservée » (non confirmée) : sa commission passe par le chemin CONTRÔLÉ. */
  async function semerReservee(apporteurId: string, siren: string): Promise<string> {
    const p = await semerPresentation(apporteurId, {
      siren,
      statut: "reservee",
      recueAt: jours(-10),
    });
    await prisma.presentationReservation.create({
      data: { presentationId: p, regle: "rendez_vous", reserveeJusquAt: jours(60) },
    });
    return p;
  }
  /** Présentation confirmée et protégée : chemin direct, avec part du parrain. */
  const semerConfirmee = (apporteurId: string, siren: string) =>
    semerPresentation(apporteurId, {
      siren,
      recueAt: jours(-10),
      confirmeeAt: jours(-9),
      protegeeJusquAt: jours(300),
    });
  const commissionsDe = (presentationId: string) =>
    prisma.commissionApporteur.findMany({
      where: { presentationId },
      select: { id: true, statut: true, parrainage: true },
    });

  it("témoin : sans clôture, le passage fait naître la commission du chemin contrôlé", async () => {
    const siren = sirenNeuf();
    const a = await semerApporteur();
    const p = await semerReservee(a, siren);
    await semerAppel(p, { controle: "doute", controleAt: new Date() });
    await semerCommande(siren);
    await passerFacturationApporteurs(new Date());
    expect(await commissionsDe(p)).toHaveLength(1);
  });

  it("chemin contrôlé : la clôture tient la demande, le passage relit APRÈS et n'écrit rien", async () => {
    const siren = sirenNeuf();
    const a = await semerApporteur();
    const p = await semerReservee(a, siren);
    const x = await semerAppel(p, { controle: "doute", controleAt: new Date() });
    await semerCommande(siren);
    const enPause = porte();
    const liberer = porte();
    h.pauseDansCloture = async () => {
      enPause.ouvrir();
      await liberer.attendre();
    };
    const cloture = clore(x.demandeId, x.ligneId, "ne_pas_retenir", depsAvecPause());
    await enPause.attendre();
    let fini = false;
    const passage = passerFacturationApporteurs(new Date()).then(() => {
      fini = true;
    });
    await attendre(1500);
    expect(fini).toBe(false); // le passage attend le verrou de la demande, sous le verrou du SIREN
    liberer.ouvrir();
    expect(await cloture).toMatchObject({ ok: true });
    await passage;
    expect(await commissionsDe(p)).toEqual([]);
  });

  it("témoin : sans clôture, le passage fait naître la commission du filleul ET la part du parrain", async () => {
    const siren = sirenNeuf();
    const parrain = await semerApporteur();
    const filleul = await semerApporteur({ parrainId: parrain });
    const p = await semerConfirmee(filleul, siren);
    await semerAppel(p, { controle: "doute", controleAt: new Date() });
    await semerCommande(siren);
    await passerFacturationApporteurs(new Date());
    const lignes = await commissionsDe(p);
    expect(lignes.filter((l) => !l.parrainage)).toHaveLength(1);
    expect(lignes.filter((l) => l.parrainage)).toHaveLength(1);
  });

  it("part du parrain : la clôture tombe entre la commission du filleul et la part du parrain, la part ne naît pas", async () => {
    const siren = sirenNeuf();
    const parrain = await semerApporteur();
    const filleul = await semerApporteur({ parrainId: parrain });
    const p = await semerConfirmee(filleul, siren);
    const x = await semerAppel(p, { controle: "doute", controleAt: new Date() });
    await semerCommande(siren);
    h.parrainSurveille = parrain;
    h.avantPartParrain = async () => {
      expect((await commissionsDe(p)).filter((l) => !l.parrainage)).toHaveLength(1); // le filleul est déjà né
      expect(await clore(x.demandeId, x.ligneId, "ne_pas_retenir")).toMatchObject({ ok: true });
    };
    await passerFacturationApporteurs(new Date());
    expect(h.avantPartParrain).toBeNull(); // le crochet a bien joué
    expect((await commissionsDe(p)).filter((l) => l.parrainage)).toEqual([]);
  });
});
