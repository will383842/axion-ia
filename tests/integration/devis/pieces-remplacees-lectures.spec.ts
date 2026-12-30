/**
 * Listes de la console face à une pièce remplacée ou annulée (REFONTE-446). Postgres RÉEL.
 *
 * « Dossiers et contrats » : un contrat remplacé et non entièrement signé n'est pas préféré au neuf.
 * « À traiter » : une pièce signée puis remplacée ou annulée ne masque pas la neuve.
 *
 * Numéros uniques : le fichier se rejoue sur la même base (jetable).
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { PrismaClient, type Prisma } from "../../../prisma/generated/client";
import { lignesDEssai, retirerLignesDEssai } from "./menage-essai";

vi.mock("server-only", () => ({}));

import { lireEtapeDuFormateur } from "../../../src/server/qualiopi/formateurs-independants/dossiers-et-contrats-lecture";
import { retirerPiecesRemplacees } from "../../../src/server/qualiopi/documents/signature/pieces-en-attente";

const db = new PrismaClient();
const JOUR = 86_400_000;
const suffixe = () => randomUUID().slice(0, 10).toUpperCase();
let formationId = "";
/** Identifiants créés par ce fichier : le ménage part d'eux. */
const crees = lignesDEssai();

beforeAll(async () => {
  if (!process.env["DATABASE_URL"]) throw new Error("DATABASE_URL (base d'essai) est obligatoire.");
  const s = suffixe();
  const offre = await db.offreSite.create({
    data: {
      code: `T446L-${s}`,
      titreFr: "Offre d'essai",
      slug: `t446l-${s.toLowerCase()}`,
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
      numero: `T446L-${s}`,
      titre: "Formation d'essai",
      slug: `t446l-f-${s.toLowerCase()}`,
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

function piece(data: Partial<Prisma.DocumentGenereUncheckedCreateInput>) {
  return db.documentGenere.create({
    data: {
      type: "convention",
      numero: `T446L-DOC-${suffixe()}`,
      hashSha256: "c".repeat(64),
      statutSignature: "en_attente",
      suppressionPrevueAt: new Date(Date.now() + 365 * JOUR),
      ...data,
    } as Prisma.DocumentGenereUncheckedCreateInput,
  });
}

describe("REFONTE-446 : « Dossiers et contrats »", () => {
  async function etape(ancien: {
    statutSignature: "partielle" | "signee";
    remplacee: boolean;
  }): Promise<string | undefined> {
    const s = suffixe();
    const f = await db.trainer.create({
      data: {
        nom: "Essai",
        prenom: "Alex",
        email: `t446l-${s.toLowerCase()}@exemple.invalid`,
        statut: "sous_traitant",
        actif: false,
      },
    });
    crees.formateurIds.push(f.id);
    const commun = {
      type: "contrat_sous_traitance" as const,
      trainerId: f.id,
      metadata: { renderData: { gabaritVersion: 4 } },
    };
    await piece({
      ...commun,
      statutSignature: ancien.statutSignature,
      createdAt: new Date(Date.now() - 2 * JOUR),
      ...(ancien.remplacee ? { remplaceeParNumero: "T446L-NEUVE" } : {}),
    });
    await piece(commun);
    return (await lireEtapeDuFormateur(f.id))?.cle;
  }

  it("un contrat remplacé, signé d'un seul côté, ne passe plus devant le neuf", async () => {
    const cle = await etape({ statutSignature: "partielle", remplacee: true });
    expect(cle).not.toBe("contrat_signe");
    expect(cle).toBeDefined();
  });

  it("un contrat entièrement signé reste affiché tant que le neuf ne l'est pas", async () => {
    expect(await etape({ statutSignature: "signee", remplacee: true })).toBe("contresigne");
  });

  it("un contrat signé d'un seul côté et non remplacé reste préféré", async () => {
    expect(await etape({ statutSignature: "partielle", remplacee: false })).toBe("contrat_signe");
  });
});

describe("REFONTE-446 : « À traiter »", () => {
  async function neuveListee(ancienne: Partial<Prisma.DocumentGenereUncheckedCreateInput>) {
    const session = await db.trainingSession.create({
      data: {
        numero: `T446L-S-${suffixe()}`,
        titreSession: "Session",
        formationId,
        dateDebut: new Date(Date.now() + 40 * JOUR),
        dateFin: new Date(Date.now() + 41 * JOUR),
        modalite: "presentiel",
        montantHtCents: 100_000,
        nbParticipantsPrevus: 2,
      },
    });
    await piece({ sessionId: session.id, statutSignature: "signee", ...ancienne });
    const neuve = await piece({ sessionId: session.id });
    // Le filtre de la liste, appelé directement : la liste affichée est tronquée à 30 lignes.
    const gardees = await retirerPiecesRemplacees([
      { id: neuve.id, sessionId: session.id, type: "convention" as const },
    ]);
    return gardees.length === 1;
  }

  it("une pièce signée puis remplacée ne masque plus la neuve", async () => {
    expect(await neuveListee({ remplaceeParNumero: "T446L-NEUVE" })).toBe(true);
  });

  it("une pièce signée puis annulée ne masque plus la neuve", async () => {
    expect(
      await neuveListee({
        annuleeAt: new Date(),
        annuleeMotif: "Essai 446 : annulée.",
        annuleePar: "essai",
      }),
    ).toBe(true);
  });

  it("une pièce signée et en vigueur masque toujours l'ancienne en attente", async () => {
    expect(await neuveListee({})).toBe(false);
  });
});
