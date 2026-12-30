/**
 * Annulations automatiques d'une pièce pendant une signature (REFONTE-446). Postgres RÉEL (étape
 * « Devis : tests d'intégration »).
 *
 * Règle : une annulation automatique prend le verrou de la pièce AVANT d'écrire. Une pièce signée
 * reste au registre.
 *
 * Réel : `seDesister`, `deciderFinCollaboration`, `reevaluerMission` (fermeture de mission).
 * Simulé : interrupteurs (allumés), e-mails, alertes, journal, rang suivant.
 *
 * Numéros uniques : le fichier se rejoue sur la même base (jetable).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { PrismaClient, type Prisma } from "../../../prisma/generated/client";
import { lignesDEssai, retirerLignesDEssai } from "./menage-essai";

vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => true) }));
vi.mock("@/server/journal/journaliser", () => ({ journaliser: vi.fn(async () => true) }));
vi.mock("@/server/qualiopi/formateurs-independants/envois", () => ({
  envoyer: vi.fn(async () => "envoye"),
}));
vi.mock("@/server/qualiopi/formateurs-independants/interrupteur-allume", () => ({
  interrupteurAllume: vi.fn(async () => true),
}));
vi.mock("@/server/qualiopi/formateurs-independants/interrupteurs-envoi", async (original) => ({
  ...(await original<
    typeof import("@/server/qualiopi/formateurs-independants/interrupteurs-envoi")
  >()),
  envoiAllume: vi.fn(async () => true),
}));
vi.mock("@/server/qualiopi/trainers/mission-formateur", async (original) => ({
  ...(await original<typeof import("@/server/qualiopi/trainers/mission-formateur")>()),
  retirerSollicitationsDuFormateur: vi.fn(async () => undefined),
}));
vi.mock("@/server/qualiopi/formateurs-independants/activation", () => ({
  changerActivationFormateur: vi.fn(async () => ({ ok: true })),
}));

import { seDesister } from "../../../src/server/qualiopi/formateurs-independants/choix-formateur-service";
import { deciderFinCollaboration } from "../../../src/server/qualiopi/formateurs-independants/fin-collaboration-service";
import { reevaluerMission } from "../../../src/server/qualiopi/formateurs-independants/moteur-mission";

const db = new PrismaClient();
const JOUR = 86_400_000;
const HASH = "c".repeat(64);
const suffixe = () => randomUUID().slice(0, 10).toUpperCase();
const adminId = "00000000-0000-4000-8000-000000004460";
let formationId = "";
/** Identifiants créés par ce fichier : le ménage part d'eux. */
const crees = lignesDEssai();

beforeAll(async () => {
  if (!process.env["DATABASE_URL"]) throw new Error("DATABASE_URL (base d'essai) est obligatoire.");
  await db.adminUser.upsert({
    where: { id: adminId },
    create: {
      id: adminId,
      name: "Admin essai 446",
      email: "admin-446@exemple.test",
      passwordHash: "x".repeat(20),
      role: "super_admin",
    },
    update: {},
  });
  const s = suffixe();
  const offre = await db.offreSite.create({
    data: {
      code: `T446-${s}`,
      titreFr: "Offre d'essai",
      slug: `t446-${s.toLowerCase()}`,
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
      numero: `T446-${s}`,
      titre: "Formation d'essai",
      slug: `t446-f-${s.toLowerCase()}`,
      offreSiteId: offre.id,
      dureeHeures: 7,
    },
  });
  formationId = formation.id;
  crees.formationIds.push(formation.id);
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
      email: `t446-${s.toLowerCase()}@exemple.invalid`,
      statut: "sous_traitant",
    },
  });
  crees.formateurIds.push(cree.id);
  return cree;
}

async function session(trainerId: string) {
  return db.trainingSession.create({
    data: {
      numero: `T446-S-${suffixe()}`,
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
) {
  return db.documentGenere.create({
    data: {
      type,
      numero: `T446-DOC-${suffixe()}`,
      trainerId,
      ...(sessionId ? { sessionId } : {}),
      hashSha256: HASH,
      statutSignature: "en_attente",
      suppressionPrevueAt: new Date(Date.now() + 365 * JOUR),
    },
  });
}

/**
 * Signature « en cours » : verrou de la pièce tenu, preuve écrite, statut posé, pas encore validée.
 */
async function signatureEnCours(pieceId: string, statut: "partielle" | "signee") {
  let pret!: () => void;
  let valider!: () => void;
  const prete = new Promise<void>((r) => (pret = r));
  const fin = new Promise<void>((r) => (valider = r));
  const resultat = db.$transaction(
    async (tx: Prisma.TransactionClient) => {
      await tx.$queryRaw`SELECT id FROM documents_generes WHERE id = ${pieceId}::uuid FOR NO KEY UPDATE`;
      await tx.documentSignature.create({
        data: {
          documentGenereId: pieceId,
          provider: "interne",
          partie: "formateur",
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
        data: { statutSignature: statut },
      });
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

async function resteEnAttente(p: Promise<unknown>): Promise<boolean> {
  const verdict = await Promise.race([
    p.then(
      () => "fini",
      () => "fini",
    ),
    new Promise<string>((r) => setTimeout(() => r("attend"), 800)),
  ]);
  return verdict === "attend";
}

const annulee = async (id: string) =>
  (await db.documentGenere.findUniqueOrThrow({ where: { id } })).annuleeAt !== null;

// ── Essais ───────────────────────────────────────────────────────────────────

describe("REFONTE-446 : une annulation automatique attend la signature en cours", () => {
  it("désistement : la lettre signée à l'instant reste au registre, l'autre est annulée", async () => {
    const f = await formateur();
    const s = await session(f.id);
    const signee = await piece("lettre_mission", f.id, s.id);
    const vierge = await piece("lettre_mission", f.id, s.id);
    const mission = await db.missionFormateur.create({
      data: { sessionId: s.id, trainerId: f.id, statut: "acceptee" },
    });
    const enCours = await signatureEnCours(signee.id, "partielle");
    const g = seDesister({ trainerId: f.id, missionId: mission.id, maintenant: new Date() });
    expect(await resteEnAttente(g)).toBe(true);
    await enCours.valider();
    expect(await g).toMatchObject({ ok: true });
    expect(await annulee(signee.id)).toBe(false);
    expect(await annulee(vierge.id)).toBe(true);
  });

  it("fin de collaboration : la lettre et le contrat signés à l'instant restent au registre", async () => {
    const f = await formateur();
    const lettre = await piece("lettre_mission", f.id);
    const contrat = await piece("contrat_sous_traitance", f.id);
    const vierge = await piece("lettre_mission", f.id);
    const enCoursLettre = await signatureEnCours(lettre.id, "partielle");
    const enCoursContrat = await signatureEnCours(contrat.id, "signee");
    const maintenant = new Date();
    const g = deciderFinCollaboration(
      {
        trainerId: f.id,
        motif: "manquement",
        dateEffet: maintenant,
        irreparable: true,
        note: "Essai 446",
        userId: adminId,
        role: "super_admin",
        annuleePar: "essai",
      },
      maintenant,
    );
    expect(await resteEnAttente(g)).toBe(true);
    await enCoursLettre.valider();
    await enCoursContrat.valider();
    expect(await g).toMatchObject({ ok: true, close: true });
    expect(await annulee(lettre.id)).toBe(false);
    expect(await annulee(contrat.id)).toBe(false);
    expect(await annulee(vierge.id)).toBe(true);
  });

  it("fermeture de mission : la lettre signée à l'instant n'est pas annulée", async () => {
    const f = await formateur();
    const s = await session(f.id);
    await db.trainingSession.update({ where: { id: s.id }, data: { formateurPrincipalId: null } });
    const lettre = await piece("lettre_mission", f.id, s.id);
    const mission = await db.missionFormateur.create({
      data: { sessionId: s.id, trainerId: f.id, statut: "retiree", lettreMissionId: lettre.id },
    });
    const enCours = await signatureEnCours(lettre.id, "partielle");
    const g = reevaluerMission(mission.id, "passage", new Date());
    expect(await resteEnAttente(g)).toBe(true);
    await enCours.valider();
    expect(await g).toMatchObject({ etape: "close", action: "rien" });
    expect(await annulee(lettre.id)).toBe(false);
  });
});
