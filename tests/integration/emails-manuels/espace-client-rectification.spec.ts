/**
 * Espace client (ADR 0086, REFONTE-479) : après une rectification, ni l'original ni ses copies ne sont servis.
 * Contre un vrai Postgres migré, par le vrai `generateDocument` et la vraie lecture. Seuls le rendu PDF et le
 * stockage sont doublés. Sans `DATABASE_URL`, il ÉCHOUE. Rangé ici, car Gate D joue ce dossier.
 */
import { randomInt, randomUUID } from "node:crypto";
import React from "react";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({
  default: () => ({ auth: async () => null, handlers: {}, signIn: vi.fn(), signOut: vi.fn() }),
  AuthError: class extends Error {},
  CredentialsSignin: class extends Error {},
}));
vi.mock("next-auth/providers/credentials", () => ({ default: () => ({}) }));
vi.mock("@/server/qualiopi/documents/render", () => ({
  renderPdfToBuffer: async () => ({
    buffer: Buffer.from("%PDF"),
    hashSha256: "0".repeat(64),
    sizeBytes: 4,
  }),
  storeAndSignPdf: async () => null,
}));

/** GARDE : ce test écrit et supprime. Base locale jetable seulement. */
function verifierBaseJetable(): void {
  const brut = process.env["DATABASE_URL"];
  if (!brut) throw new Error("DATABASE_URL absent : ce test exige Postgres");
  const u = new URL(brut);
  const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
  const locale = ["localhost", "127.0.0.1"].includes(u.hostname);
  if (!locale || !(/test/i.test(base) || base === "axion_ia_ci")) {
    throw new Error(`REFUS : base jetable seulement. Reçu : « ${u.hostname}/${base} ».`);
  }
}
verifierBaseJetable();

const { prisma } = await import("../../../src/lib/prisma");
const { generateDocument } =
  await import("../../../src/server/qualiopi/documents/documents-service");
const { lirePerimetre } = await import("../../../src/server/espace-client/lecture/perimetre");
const { trouverPiece } = await import("../../../src/server/espace-client/lecture/pieces");

const MARQUE = `ec-rectif-${Date.now()}`;
const MOTIF = "Intitulé corrigé à la demande du client";
let n = 0;
const numero = () => `${MARQUE}-${++n}`;

let formationId = "";
const clients: string[] = [];
const sessions: string[] = [];
const stagiaires: string[] = [];

async function fiche(): Promise<string> {
  const { id } = await prisma.client.create({
    data: {
      numero: numero(),
      type: "entreprise",
      raisonSociale: "Société d'essai",
      siren: String(randomInt(100_000_000, 999_999_999)),
    },
  });
  clients.push(id);
  return id;
}

async function session(clientId: string): Promise<string> {
  const { id } = await prisma.trainingSession.create({
    data: {
      numero: numero(),
      titreSession: "Session d'essai",
      formationId,
      clientId,
      dateDebut: new Date("2026-12-28T08:00:00Z"),
      dateFin: new Date("2026-12-28T16:00:00Z"),
      modalite: "presentiel",
      montantHtCents: 100_000,
      nbParticipantsPrevus: 5,
    } as never,
  });
  sessions.push(id);
  return id;
}

async function stagiaire(): Promise<string> {
  const { id } = await prisma.trainee.create({
    data: { nom: "Essai", prenom: "Alix", email: `${randomUUID()}@exemple.invalid` },
  });
  stagiaires.push(id);
  return id;
}

type Demande = Omit<Parameters<typeof generateDocument>[0], "element" | "buildElement">;
/** Une génération par le vrai service ; les références sont rangées pour le ménage. */
const generer = (demande: Demande) =>
  generateDocument({ ...demande, element: React.createElement("div", { data: {} }) });

const lue = (id: string) =>
  prisma.documentGenere.findUniqueOrThrow({
    where: { id },
    select: { estCopie: true, remplaceeParNumero: true, numero: true, metadata: true },
  });
const remplaceePar = async (id: string) => (await lue(id)).remplaceeParNumero;

async function servie(clientId: string, id: string): Promise<boolean> {
  const perimetre = await lirePerimetre(clientId);
  if (perimetre === null) throw new Error("périmètre attendu");
  return (await trouverPiece(perimetre, "responsable", "document", id)) !== null;
}

beforeAll(async () => {
  const offre = await prisma.offreSite.create({
    data: {
      code: MARQUE,
      titreFr: "Offre d'essai",
      slug: MARQUE,
      formatPedagogique: "collectif_1jour",
      anglePedagogiqueFr: "Essai",
      publicViseFr: "Essai",
      dureeHeuresMin: 7,
      dureeHeuresMax: 7,
      tarifType: "sur_devis",
      promessePrincipaleFr: "Essai",
    } as never,
  });
  const f = await prisma.formation.create({
    data: {
      numero: MARQUE,
      slug: MARQUE,
      titre: "Formation d'essai",
      offreSiteId: offre.id,
      dureeHeures: 7,
    },
  });
  formationId = f.id;
});

afterAll(async () => {
  verifierBaseJetable();
  await prisma.$transaction(async (tx) => {
    await tx.documentSignatureToken.deleteMany({
      where: { documentGenere: { sessionId: { in: sessions } } },
    });
    await tx.documentGenere.deleteMany({ where: { sessionId: { in: sessions } } });
    await tx.trainingSession.deleteMany({ where: { id: { in: sessions } } });
    await tx.trainee.deleteMany({ where: { id: { in: stagiaires } } });
    await tx.formation.deleteMany({ where: { slug: MARQUE } });
    await tx.offreSite.deleteMany({ where: { code: MARQUE } });
    await tx.client.deleteMany({ where: { id: { in: clients } } });
  });
  await prisma.$disconnect();
});

describe("rectification d'une pièce : les copies suivent l'original", () => {
  it("motif seul : ni l'original ni la copie ne sont servis, la nouvelle l'est", async () => {
    const client = await fiche();
    const demande: Demande = { type: "programme", refs: { sessionId: await session(client) } };
    const original = await generer(demande);
    const copie = await generer(demande);
    expect((await lue(copie.id)).estCopie).toBe(true);
    expect([await servie(client, original.id), await servie(client, copie.id)]).toEqual([
      true,
      true,
    ]);

    const nouvelle = await generer({ ...demande, rectificationMotif: MOTIF });

    expect(await remplaceePar(original.id)).toBe(nouvelle.numero);
    expect(await remplaceePar(copie.id)).toBe(nouvelle.numero);
    expect(await remplaceePar(nouvelle.id)).toBeNull();
    expect([
      await servie(client, original.id),
      await servie(client, copie.id),
      await servie(client, nouvelle.id),
    ]).toEqual([false, false, true]);

    // Une copie tirée APRÈS la rectification est celle de la nouvelle pièce : elle reste servie.
    const apres = await generer(demande);
    expect((await lue(apres.id)).estCopie).toBe(true);
    expect(await remplaceePar(apres.id)).toBeNull();
    expect(await servie(client, apres.id)).toBe(true);
  });

  it("les liens de signature d'une copie remplacée meurent, comme ceux de l'original", async () => {
    const demande: Demande = {
      type: "convention",
      refs: { sessionId: await session(await fiche()) },
    };
    await generer(demande);
    const copie = await generer(demande);
    const { id } = await prisma.documentSignatureToken.create({
      data: {
        documentGenereId: copie.id,
        partie: "client",
        tokenHash: randomUUID().replaceAll("-", "").padEnd(64, "0"),
        signataireNom: "Camille Dupré",
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });

    await generer({ ...demande, rectificationMotif: MOTIF });

    const lien = await prisma.documentSignatureToken.findUniqueOrThrow({ where: { id } });
    expect(lien.revokedAt).not.toBeNull();
  });

  it("kit OPCO : original, copie corrigée, rectification : l'original est visé, la copie remplacée", async () => {
    const demande: Demande = {
      type: "kit_opco",
      refs: { sessionId: await session(await fiche()) },
    };
    const original = await generer(demande); // le « 018 »
    const copie = await generer(demande); // le « 024 »

    const nouvelle = await generer({ ...demande, rectificationMotif: MOTIF });

    expect((await lue(nouvelle.id)).metadata).toMatchObject({
      rectifie: { numero: original.numero },
    });
    expect(await remplaceePar(original.id)).toBe(nouvelle.numero);
    expect(await remplaceePar(copie.id)).toBe(nouvelle.numero);
  });

  it("la copie d'une AUTRE pièce n'est jamais touchée", async () => {
    const client = await fiche();
    const [ici, ailleurs] = [await session(client), await session(client)];
    const [lui, autre] = [await stagiaire(), await stagiaire()];
    const piece: Demande = {
      type: "certificat_realisation",
      refs: { sessionId: ici, traineeId: lui },
    };
    const autres: Demande[] = [
      { type: "certificat_realisation", refs: { sessionId: ici, traineeId: autre } },
      { type: "certificat_realisation", refs: { sessionId: ailleurs, traineeId: lui } },
      { type: "grille_evaluation", refs: { sessionId: ici, traineeId: lui } },
    ];
    await generer(piece);
    const copie = await generer(piece);
    const temoins: string[] = [];
    for (const d of autres) {
      temoins.push((await generer(d)).id, (await generer(d)).id);
    }

    const nouvelle = await generer({ ...piece, rectificationMotif: MOTIF });

    expect(await remplaceePar(copie.id)).toBe(nouvelle.numero);
    expect(await Promise.all(temoins.map(remplaceePar))).toEqual(temoins.map(() => null));
  });

  it("copie annulée ou déjà remplacée : laissée telle quelle", async () => {
    const demande: Demande = {
      type: "programme",
      refs: { sessionId: await session(await fiche()) },
    };
    await generer(demande);
    const annulee = await generer(demande);
    const dejaRemplacee = await generer(demande);
    await prisma.documentGenere.update({
      where: { id: annulee.id },
      data: { annuleeAt: new Date(), annuleeMotif: "Annulée pour cet essai", annuleePar: "essai" },
    });
    await prisma.documentGenere.update({
      where: { id: dejaRemplacee.id },
      data: { remplaceeParNumero: "AXI-AVANT" },
    });

    await generer({ ...demande, rectificationMotif: MOTIF });

    expect(await remplaceePar(annulee.id)).toBeNull();
    expect(await remplaceePar(dejaRemplacee.id)).toBe("AXI-AVANT");
  });

  it("`rectifie` explicite sur la même pièce : la copie est remplacée aussi", async () => {
    const demande: Demande = {
      type: "attestation",
      refs: { sessionId: await session(await fiche()), traineeId: await stagiaire() },
    };
    const original = await generer(demande);
    const copie = await generer(demande);

    const nouvelle = await generer({
      ...demande,
      rectifie: { numero: original.numero, motif: MOTIF },
    });

    expect(await remplaceePar(original.id)).toBe(nouvelle.numero);
    expect(await remplaceePar(copie.id)).toBe(nouvelle.numero);
  });

  it("`rectifie` explicite désignant une autre pièce : seule la pièce nommée est marquée", async () => {
    const sessionId = await session(await fiche());
    const mienne: Demande = {
      type: "attestation",
      refs: { sessionId, traineeId: await stagiaire() },
    };
    const sienne: Demande = {
      type: "attestation",
      refs: { sessionId, traineeId: await stagiaire() },
    };
    await generer(mienne);
    const maCopie = await generer(mienne);
    const autreOriginal = await generer(sienne);
    const autreCopie = await generer(sienne);

    const nouvelle = await generer({
      ...mienne,
      rectifie: { numero: autreOriginal.numero, motif: MOTIF },
    });

    expect(await remplaceePar(autreOriginal.id)).toBe(nouvelle.numero);
    expect(await remplaceePar(maCopie.id)).toBeNull();
    expect(await remplaceePar(autreCopie.id)).toBeNull();
  });

  it("lettre de mission : la copie destinée à un autre formateur de la session n'est pas touchée", async () => {
    const sessionId = await session(await fiche());
    const [a, b] = await Promise.all(
      ["A", "B"].map((nom) =>
        prisma.trainer.create({
          data: {
            nom,
            prenom: "Essai",
            email: `${randomUUID()}@exemple.invalid`,
            statut: "salarie",
          },
        }),
      ),
    );
    const de = (trainerId: string): Demande => ({
      type: "lettre_mission",
      refs: { sessionId, trainerId },
    });
    await generer(de(a!.id));
    const copieA = await generer(de(a!.id));
    const copieB = await generer({ ...de(b!.id), estCopie: true });

    const nouvelle = await generer({ ...de(a!.id), rectificationMotif: MOTIF });

    expect(await remplaceePar(copieA.id)).toBe(nouvelle.numero);
    expect(await remplaceePar(copieB.id)).toBeNull();

    await prisma.documentGenere.deleteMany({ where: { sessionId } });
    await prisma.trainer.deleteMany({ where: { id: { in: [a!.id, b!.id] } } });
  });
});
