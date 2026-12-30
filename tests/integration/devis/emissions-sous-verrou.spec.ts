/**
 * Annulations faites par une ÉMISSION pendant une signature (REFONTE-477). Postgres RÉEL (étape
 * « Devis : tests d'intégration »).
 *
 * Règle : l'annulation prend le verrou de la pièce, puis écrit avec son filtre sur les signatures.
 *
 * Réel : `genererLettreMissionV2`, `preparerContratCadre`, `demanderCodeDuDossier`, les verrous.
 * Simulé : le rendu des pièces (une ligne est écrite, puis `h.pendantLeRendu` joue la signature),
 * les règles d'émission, le registre public, les interrupteurs et les envois.
 *
 * Numéros uniques : le fichier se rejoue sur la même base (jetable).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { PrismaClient, type Prisma } from "../../../prisma/generated/client";
import { lignesDEssai, retirerLignesDEssai } from "./menage-essai";

const h = vi.hoisted(() => ({
  pendantLeRendu: null as null | ((nouvelId: string) => Promise<void>),
  pendantLeRegistre: null as null | (() => Promise<void>),
  verdict: vi.fn(),
  preparerDossier: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => true) }));
vi.mock("@/server/qualiopi/documents/documents-service", () => ({
  generateDocument: vi.fn(
    async (i: {
      type: "lettre_mission" | "contrat_sous_traitance";
      refs: { trainerId: string; sessionId?: string };
      gabaritVersion: number;
    }) => {
      const { prisma } = await import("@/lib/prisma");
      const doc = await prisma.documentGenere.create({
        data: {
          type: i.type,
          numero: `T477-DOC-${randomUUID().slice(0, 10)}`,
          trainerId: i.refs.trainerId,
          ...(i.refs.sessionId ? { sessionId: i.refs.sessionId } : {}),
          metadata: { renderData: { gabaritVersion: i.gabaritVersion } },
          hashSha256: "c".repeat(64),
          statutSignature: "en_attente",
          suppressionPrevueAt: new Date(Date.now() + 365 * 86_400_000),
        },
      });
      await h.pendantLeRendu?.(doc.id);
      return { id: doc.id, numero: doc.numero };
    },
  ),
}));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({ qualiopi: "" }),
}));
vi.mock("@/server/qualiopi/config/site-settings", () => ({ getQualiopiConfig: async () => "" }));
vi.mock("@/server/qualiopi/documents/templates/contrat-cadre", () => ({
  ContratCadrePdf: () => null,
  champsManquantsContratCadre: () => [],
}));
vi.mock("@/server/qualiopi/documents/templates/lettre-mission-v2", () => ({
  LettreMissionV2Pdf: () => null,
}));
vi.mock("@/server/qualiopi/formateurs-independants/lettre-mission-v2-donnees", () => ({
  assemblerLettreV2: () => ({ ok: true, data: {}, annonce: {} }),
}));
vi.mock("@/server/qualiopi/formateurs-independants/contrat-cadre-en-vigueur", () => ({
  lireContratCadreSigne: async () => null,
}));
vi.mock(
  "@/server/qualiopi/formateurs-independants/contrat-cadre-emission-regles",
  async (original) => ({
    ...(await original<object>()),
    verdictEmissionContrat: (...a: unknown[]) => h.verdict(...a),
    donneesContratCadreIndependant: () => ({}),
  }),
);
vi.mock("@/server/qualiopi/formateurs-independants/prealables-faits", () => ({
  versionContratCadreEnVigueur: () => ({ version: 3 }),
}));
vi.mock("@/server/qualiopi/formateurs-independants/interrupteurs-etat", async () => {
  const { etatsParDefaut } =
    await import("../../../src/server/qualiopi/formateurs-independants/interrupteurs");
  return { lireEtatsInterrupteurs: async () => ({ ...etatsParDefaut(), contrat_auto: true }) };
});
vi.mock("@/server/qualiopi/formateurs-independants/controle", () => ({
  controlerRegistreFormateur: async () => ({ ok: true }),
}));
vi.mock("@/server/qualiopi/formateurs-independants/source-registre", () => ({
  sourceRegistreCommune: () => ({}),
}));
vi.mock("@/server/qualiopi/formateurs-independants/code-signature-envoi", () => ({
  envoyerCodeSignature: async () => ({ ok: true }),
}));
vi.mock("@/server/qualiopi/documents/signature/contrat-cadre-signature", async (original) => ({
  ...(await original<object>()),
  objectionContratCadre: async () => null,
}));

import { genererLettreMissionV2 } from "../../../src/server/qualiopi/documents/lettre-mission-v2-generation";
import { preparerContratCadre } from "../../../src/server/qualiopi/formateurs-independants/contrat-cadre-emission";
import { demanderCodeDuDossier } from "../../../src/server/qualiopi/formateurs-independants/contrat-dans-le-dossier";

const db = new PrismaClient();
const JOUR = 86_400_000;
const HASH = "c".repeat(64);
const suffixe = () => randomUUID().slice(0, 10).toUpperCase();
let formationId = "";
/** Identifiants créés par ce fichier : le ménage part d'eux. */
const crees = lignesDEssai();

beforeAll(async () => {
  if (!process.env["DATABASE_URL"]) throw new Error("DATABASE_URL (base d'essai) est obligatoire.");
  const s = suffixe();
  const offre = await db.offreSite.create({
    data: {
      code: `T477-${s}`,
      titreFr: "Offre d'essai",
      slug: `t477-${s.toLowerCase()}`,
      formatPedagogique: "collectif_1jour",
      publicViseFr: "Public",
      dureeHeuresMin: 7,
      dureeHeuresMax: 7,
      tarifType: "fixe",
      promessePrincipaleFr: "Promesse",
      anglePedagogiqueFr: "Angle",
    },
  });
  crees.offreIds.push(offre.id);
  const formation = await db.formation.create({
    data: {
      numero: `T477-${s}`,
      titre: "Formation d'essai",
      slug: `t477-f-${s.toLowerCase()}`,
      offreSiteId: offre.id,
      dureeHeures: 7,
    },
  });
  formationId = formation.id;
  crees.formationIds.push(formation.id);
});

beforeEach(() => {
  h.pendantLeRendu = null;
  h.pendantLeRegistre = null;
});

afterAll(async () => {
  await retirerLignesDEssai(db, crees);
  await db.$disconnect();
});

// ── Données ──────────────────────────────────────────────────────────────────

async function formateur() {
  const s = suffixe();
  const cree = await db.trainer.create({
    data: {
      nom: "Essai",
      prenom: "Alex",
      email: `t477-${s.toLowerCase()}@exemple.invalid`,
      statut: "sous_traitant",
      siret: "12345678900011",
    },
  });
  crees.formateurIds.push(cree.id);
  return cree;
}

async function session(trainerId: string) {
  return db.trainingSession.create({
    data: {
      numero: `T477-S-${suffixe()}`,
      titreSession: "Session d'essai",
      formationId,
      dateDebut: new Date(Date.now() + 40 * JOUR),
      dateFin: new Date(Date.now() + 40 * JOUR + 7 * 3_600_000),
      modalite: "presentiel",
      montantHtCents: 100_000,
      nbParticipantsPrevus: 2,
      formateurPrincipalId: trainerId,
    },
  });
}

function piece(
  type: "lettre_mission" | "contrat_sous_traitance",
  trainerId: string,
  sessionId?: string,
  version = 1,
  siret = "12345678900011",
) {
  return db.documentGenere.create({
    data: {
      type,
      numero: `T477-DOC-${suffixe()}`,
      trainerId,
      ...(sessionId ? { sessionId } : {}),
      metadata: { renderData: { gabaritVersion: version, data: { cocontractant: { siret } } } },
      hashSha256: HASH,
      statutSignature: "en_attente",
      suppressionPrevueAt: new Date(Date.now() + 365 * JOUR),
    },
  });
}

async function ecrireSignature(
  tx: Prisma.TransactionClient,
  pieceId: string,
  partie: "formateur" | "sous_traitant" | "axionia",
) {
  await tx.$queryRaw`SELECT id FROM documents_generes WHERE id = ${pieceId}::uuid FOR NO KEY UPDATE`;
  await tx.documentSignature.create({
    data: {
      documentGenereId: pieceId,
      provider: "interne",
      partie,
      signataireNom: "Alex Essai",
      documentHashSha256: HASH,
      methode: "confirmation_accessible",
      selfHash: (randomUUID() + randomUUID()).replace(/-/g, "").slice(0, 64),
      hashVersion: 3,
      mentionVersion: "essai",
      consentementVersion: "essai",
      signeAt: new Date(),
      suppressionPrevueAt: new Date(Date.now() + 365 * JOUR),
    },
  });
  await tx.documentGenere.update({
    where: { id: pieceId },
    data: { statutSignature: "partielle" },
  });
}

/** Signature « en cours » : verrou tenu, preuve écrite, pas encore validée. */
async function signatureEnCours(pieceId: string, partie: "formateur" | "sous_traitant") {
  let pret!: () => void;
  let valider!: () => void;
  const prete = new Promise<void>((r) => (pret = r));
  const fin = new Promise<void>((r) => (valider = r));
  const resultat = db.$transaction(
    async (tx) => {
      await ecrireSignature(tx, pieceId, partie);
      pret();
      await fin;
    },
    { timeout: 30_000, maxWait: 10_000 },
  );
  await prete;
  return {
    async valider() {
      valider();
      await resultat;
    },
  };
}

/**
 * Lance `emettre` avec une signature qui commence pendant le rendu et n'est validée qu'ensuite :
 * l'émission doit attendre, puis en tenir compte.
 */
async function emettrePendantUneSignature<T>(
  cible: (nouvelId: string) => string,
  partie: "formateur" | "sous_traitant",
  emettre: () => Promise<T>,
): Promise<T> {
  let enCours: Awaited<ReturnType<typeof signatureEnCours>> | null = null;
  let commencee!: () => void;
  const debut = new Promise<void>((r) => (commencee = r));
  h.pendantLeRendu = async (nouvelId) => {
    enCours = await signatureEnCours(cible(nouvelId), partie);
    commencee();
  };
  const g = emettre();
  await debut;
  const verdict = await Promise.race([
    g.then(
      () => "fini",
      () => "fini",
    ),
    new Promise<string>((r) => setTimeout(() => r("attend"), 800)),
  ]);
  await enCours!.valider();
  const resultat = await g;
  expect(verdict).toBe("attend");
  return resultat;
}

const annulee = async (id: string) =>
  (await db.documentGenere.findUniqueOrThrow({ where: { id } })).annuleeAt !== null;

// ── Essais ───────────────────────────────────────────────────────────────────

describe("lettre de mission : nouvelle émission", () => {
  it("une lettre signée par Axion seul est annulée", async () => {
    const f = await formateur();
    const s = await session(f.id);
    const ancienne = await piece("lettre_mission", f.id, s.id);
    await db.$transaction((tx) => ecrireSignature(tx, ancienne.id, "axionia"));
    const r = await genererLettreMissionV2({ sessionId: s.id, trainerId: f.id });
    expect(r).toMatchObject({ ok: true, lettreAnnuleeId: ancienne.id });
    expect(await annulee(ancienne.id)).toBe(true);
  });

  it("une lettre que le formateur signe pendant l'émission est conservée", async () => {
    const f = await formateur();
    const s = await session(f.id);
    const ancienne = await piece("lettre_mission", f.id, s.id);
    const r = await emettrePendantUneSignature(
      () => ancienne.id,
      "formateur",
      () => genererLettreMissionV2({ sessionId: s.id, trainerId: f.id }),
    );
    expect(r).toMatchObject({ ok: true, lettreAnnuleeId: null });
    expect(await annulee(ancienne.id)).toBe(false);
  });
});

describe("contrat-cadre : nouvelle préparation", () => {
  const preparer = (trainerId: string) =>
    preparerContratCadre({
      trainerId,
      maintenant: new Date(),
      lire: async () => ({ ok: false, raison: "indisponible" }) as never,
    });

  it("remplacement : la version signée pendant l'émission est conservée, l'autre annulée", async () => {
    const f = await formateur();
    const signee = await piece("contrat_sous_traitance", f.id);
    const vierge = await piece("contrat_sous_traitance", f.id);
    h.verdict.mockReturnValue({ ok: true, aRemplacer: [signee.id, vierge.id] });
    const r = await emettrePendantUneSignature(
      () => signee.id,
      "sous_traitant",
      () => preparer(f.id),
    );
    expect(r).toMatchObject({ ok: true, remplaces: 1 });
    expect(await annulee(signee.id)).toBe(false);
    expect(await annulee(vierge.id)).toBe(true);
  });

  it("doublon : la pièce neuve signée pendant la préparation est conservée", async () => {
    const f = await formateur();
    await piece("contrat_sous_traitance", f.id, undefined, 3);
    h.verdict.mockReturnValue({ ok: true, aRemplacer: [] });
    let neuve = "";
    const r = await emettrePendantUneSignature(
      (id) => (neuve = id),
      "sous_traitant",
      () => preparer(f.id),
    );
    expect(r).toMatchObject({ ok: false });
    expect(await annulee(neuve)).toBe(false);
  });

  it("doublon sans signature : la pièce neuve est annulée", async () => {
    const f = await formateur();
    await piece("contrat_sous_traitance", f.id, undefined, 3);
    h.verdict.mockReturnValue({ ok: true, aRemplacer: [] });
    let neuve = "";
    h.pendantLeRendu = async (id) => {
      neuve = id;
    };
    expect(await preparer(f.id)).toMatchObject({ ok: false });
    expect(await annulee(neuve)).toBe(true);
  });
});

describe("dossier en ligne : SIRET changé pendant une signature", () => {
  it("le contrat signé est repris, aucun second contrat n'est créé", async () => {
    const f = await formateur();
    const contrat = await piece("contrat_sous_traitance", f.id, undefined, 3, "99999999900011");
    const enCours = await signatureEnCours(contrat.id, "sous_traitant");
    const g = demanderCodeDuDossier(
      { id: f.id, siret: "12345678900011", email: f.email, prenom: f.prenom },
      new Date(),
      async () =>
        ({
          ok: true,
          entreprise: { siret: "12345678900011", active: true, adresse: "" },
        }) as never,
    );
    const verdict = await Promise.race([
      g.then(
        () => "fini",
        () => "fini",
      ),
      new Promise<string>((r) => setTimeout(() => r("attend"), 800)),
    ]);
    await enCours.valider();
    expect(await g).toMatchObject({ ok: true });
    expect(verdict).toBe("attend");
    expect(await annulee(contrat.id)).toBe(false);
    const vivants = await db.documentGenere.count({
      where: { trainerId: f.id, type: "contrat_sous_traitance", annuleeAt: null },
    });
    expect(vivants).toBe(1);
  });
});
