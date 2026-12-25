/**
 * COMMANDE « À ATTRIBUER » DÉCIDÉE « AUCUNE », CONTRE UN VRAI POSTGRES.
 *
 *     pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/commission-decision-aucune-postgres.spec.ts
 *
 * Une ligne « à attribuer » décidée « aucun apporteur » (`aucune = vrai`) ne crée aucune commission, même quand
 * `presentation_id` est renseigné (cas d'une ligne écrite à la main ou par une ancienne version). Le témoin
 * (même scénario, `aucune = faux`) en crée une : sans lui, un scénario incomplet passerait pour une réussite.
 *
 * Sans `DATABASE_URL`, ce fichier ÉCHOUE. Il REFUSE de tourner contre une base qui n'est pas jetable.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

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

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: () => undefined }));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/envois", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  envoyer: async () => "envoye",
}));

import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { encryptPii } from "../../../src/lib/pii-crypto";
import { prisma } from "../../../src/lib/prisma";
import { passerFacturationApporteurs } from "../../../src/features/apporteurs-reseau/passage-quotidien";

// SIREN fictif, clé de Luhn valable.
const SIREN = "123456782";
const MAINTENANT = new Date();
const JOURS = 86_400_000;
const il_y_a = (j: number) => new Date(MAINTENANT.getTime() - j * JOURS);

const crees = {
  apporteurs: [] as string[],
  presentations: [] as string[],
  clients: [] as string[],
  devis: [] as string[],
  factures: [] as string[],
};

/** Un SIRET fictif à clé de Luhn valable, rattaché au SIREN donné. */
function siretValideDe(siren: string): string {
  for (let n = 0; n < 100000; n++) {
    const s = `${siren}${String(n).padStart(5, "0")}`;
    let somme = 0;
    for (let i = 0; i < 14; i++) {
      let c = Number(s[13 - i]);
      if (i % 2 === 1) {
        c *= 2;
        if (c > 9) c -= 9;
      }
      somme += c;
    }
    if (somme % 10 === 0) return s;
  }
  throw new Error("aucun SIRET");
}

/**
 * `etablissement` : la présentation est rattachée à UN établissement qui n'est pas celui de la commande, donc la
 * commande passe « à attribuer » (choix de la console) au lieu de suivre la présentation seule.
 */
async function semer(
  aucune: boolean,
  etablissement = false,
): Promise<{ factureId: string; presentationId: string }> {
  const court = randomUUID().slice(0, 8);
  const email = `decision-aucune-${court}@example.test`;
  const apporteur = await prisma.apporteurReseau.create({
    data: {
      prenom: encryptPii("Test")!,
      nom: encryptPii(court)!,
      email: encryptPii(email)!,
      emailHash: hashEmailForLookup(email)!,
      statut: "signe",
      telephone: encryptPii("0102030405")!,
      siren: "552100554",
      denomination: `decision-aucune-${court}`,
      adresse: "1 rue de l'Essai, 75001 Paris",
      statutJuridique: "micro_entrepreneur",
      regimeTva: "franchise_293b",
      iban: encryptPii("FR7630006000011234567890189")!,
      signeParApporteurAt: il_y_a(200),
      signeParSocieteAt: il_y_a(200),
      signatureApporteur: { version: "2.6", nom: `Test ${court}` },
    },
    select: { id: true },
  });
  crees.apporteurs.push(apporteur.id);
  const presentation = await prisma.presentationEntreprise.create({
    data: {
      apporteurId: apporteur.id,
      siren: SIREN,
      denomination: `decision-aucune-${court}`,
      personneNom: encryptPii("Personne")!,
      personneEmail: encryptPii("p@example.test")!,
      recueAt: il_y_a(100),
      statut: "confirmee",
      confirmeeAt: il_y_a(99),
      protegeeJusquAt: new Date(MAINTENANT.getTime() + 60 * JOURS),
    },
    select: { id: true },
  });
  crees.presentations.push(presentation.id);
  if (etablissement)
    await prisma.presentationEtablissement.create({
      data: { presentationId: presentation.id, siret: siretValideDe(SIREN), entreprise: false },
    });
  const client = await prisma.client.create({
    data: { numero: `DA-${court}`, raisonSociale: `Client ${court}`, siren: SIREN },
    select: { id: true },
  });
  crees.clients.push(client.id);
  const devis = await prisma.devis.create({
    data: {
      numero: `DA-DEV-${court}`,
      clientId: client.id,
      lignes: [],
      montantTotalHtCents: 400_000,
      mentionTva: "TVA 20 %",
      statut: "accepte",
      sentAt: il_y_a(60),
      acceptedAt: il_y_a(50),
      dateValidite: il_y_a(20),
    },
    select: { id: true },
  });
  crees.devis.push(devis.id);
  const facture = await prisma.factureFormation.create({
    data: {
      numero: `DA-FAC-${court}`,
      clientId: client.id,
      devisId: devis.id,
      activite: "implementation",
      destinataire: "entreprise",
      destinataireNom: `Client ${court}`,
      montantHtCents: 400_000,
      statut: "payee",
      emiseAt: il_y_a(40),
      paidAt: il_y_a(5),
    },
    select: { id: true },
  });
  crees.factures.push(facture.id);
  await prisma.commandeAAttribuer.create({
    data: {
      factureId: facture.id,
      siren: SIREN,
      candidats: [presentation.id],
      presentationId: presentation.id,
      aucune,
      decideeAt: il_y_a(1),
    },
  });
  return { factureId: facture.id, presentationId: presentation.id };
}

const commissionsDe = (factureId: string) =>
  prisma.commissionApporteur.count({ where: { factureId } });

async function nettoyer(): Promise<void> {
  await prisma.commissionApporteur.deleteMany({ where: { factureId: { in: crees.factures } } });
  await prisma.presentationEtablissement.deleteMany({
    where: { presentationId: { in: crees.presentations } },
  });
  await prisma.commandeAAttribuer.deleteMany({ where: { factureId: { in: crees.factures } } });
  await prisma.factureFormation.deleteMany({ where: { id: { in: crees.factures } } });
  await prisma.devis.deleteMany({ where: { id: { in: crees.devis } } });
  await prisma.client.deleteMany({ where: { id: { in: crees.clients } } });
  await prisma.presentationEntreprise.deleteMany({ where: { id: { in: crees.presentations } } });
  await prisma.apporteurReseau.deleteMany({ where: { id: { in: crees.apporteurs } } });
  for (const k of Object.keys(crees) as Array<keyof typeof crees>) crees[k] = [];
}

// Une présentation d'un autre test sur le même SIREN rendrait la commande ambiguë : chaque cas repart à vide.
beforeEach(nettoyer);
afterAll(async () => {
  await nettoyer();
  await prisma.$disconnect();
});

describe("ligne « à attribuer » décidée, contre un vrai Postgres", () => {
  it("témoin : décision « attribuée » (aucune = faux) : une commission naît", async () => {
    const { factureId } = await semer(false);
    await passerFacturationApporteurs(MAINTENANT);
    expect(await commissionsDe(factureId)).toBe(1);
  });

  it("aucune = vrai ET presentation_id renseigné : aucune commission", async () => {
    const { factureId } = await semer(true);
    await passerFacturationApporteurs(MAINTENANT);
    expect(await commissionsDe(factureId)).toBe(0);
  });

  it("commande « à attribuer » : témoin, décision attribuée : une commission naît", async () => {
    const { factureId } = await semer(false, true);
    await passerFacturationApporteurs(MAINTENANT);
    expect(await commissionsDe(factureId)).toBe(1);
  });

  it("commande « à attribuer » : aucune = vrai ET presentation_id renseigné : aucune commission", async () => {
    const { factureId } = await semer(true, true);
    await passerFacturationApporteurs(MAINTENANT);
    expect(await commissionsDe(factureId)).toBe(0);
  });
});
