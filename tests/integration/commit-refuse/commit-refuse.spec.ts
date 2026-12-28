/**
 * Un `COMMIT` refusé par un contrôle DIFFÉRÉ de PostgreSQL doit remonter à
 * l'appelant. Prisma 5.22 rend un SUCCÈS à une transaction interactive dont le
 * `COMMIT` échoue : sans `controlerAvantDeValider`, l'écriture est perdue en
 * silence.
 *
 * Pour provoquer le refus dans chaque vraie fonction, un trigger différé
 * TEMPORAIRE est posé sur une table qu'elle écrit, puis retiré. Ce fichier
 * exige une base PostgreSQL JETABLE, toutes migrations appliquées, et laisse
 * ses lignes (les faits et les documents ne se suppriment pas).
 */

import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { PrismaClient } from "../../../prisma/generated/client";
import { defaireFusion } from "../../../src/features/dossier-client/defaire-fusion";
import { ajouterLien } from "../../../src/features/dossier-client/documents/ajouter";
import { fusionnerFiches } from "../../../src/features/dossier-client/fusionner";
import { validerRattachement } from "../../../src/features/dossier-client/rattacher";
import { validerApresLAppel } from "../../../src/features/dossier-client/valider";
import { depotEtapesPrisma } from "../../../src/server/visio/prise-d-etape";

if (!/@(127\.0\.0\.1|localhost)[:/]/.test(process.env["DATABASE_URL"] ?? "")) {
  throw new Error("DATABASE_URL local et jetable exigé : ce test pose des triggers temporaires");
}

const db = new PrismaClient();
const ADMIN = randomUUID();

beforeAll(async () => {
  await db.$executeRawUnsafe(
    `CREATE OR REPLACE FUNCTION test_refus_differe() RETURNS trigger LANGUAGE plpgsql AS $$
     BEGIN RAISE EXCEPTION 'refus différé de test' USING ERRCODE = 'AXD03'; END $$`,
  );
});

const poses: string[] = [];

async function refuserAuCommit(table: string): Promise<void> {
  await db.$executeRawUnsafe(
    `CREATE CONSTRAINT TRIGGER test_refus_differe AFTER INSERT OR UPDATE ON "${table}"
     DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION test_refus_differe()`,
  );
  poses.push(table);
}

afterEach(async () => {
  for (const table of poses.splice(0)) {
    await db.$executeRawUnsafe(`DROP TRIGGER IF EXISTS test_refus_differe ON "${table}"`);
  }
});

afterAll(async () => {
  await db.$executeRawUnsafe(`DROP FUNCTION IF EXISTS test_refus_differe()`);
  await db.$disconnect();
});

async function fiche(): Promise<string> {
  const c = await db.client.create({
    data: { numero: `T380-${randomUUID().slice(0, 12)}`, raisonSociale: "Fiche de test" },
    select: { id: true },
  });
  return c.id;
}

async function projet(clientId: string): Promise<string> {
  const p = await db.projet.create({
    data: { numero: `T380-${randomUUID().slice(0, 12)}`, clientId, titre: "Projet de test" },
    select: { id: true },
  });
  return p.id;
}

async function rencontre(clientId: string | null): Promise<string> {
  const r = await db.rencontre.create({
    data: {
      source: clientId === null ? "calendly" : "saisie_manuelle",
      type: "visio",
      titre: "Rendez-vous de test",
      statut: clientId === null ? null : "planifie",
      debutPrevu: new Date("2026-01-05T10:00:00Z"),
      clientId,
      rattachementStatut: clientId === null ? "a_classer" : "valide",
    },
    select: { id: true },
  });
  return r.id;
}

function fait(rencontreId: string, clientId: string | null) {
  return {
    rencontreId,
    clientId,
    portee: "a_ranger" as const,
    type: "besoin" as const,
    cle: "besoin",
    enonce: "test",
    certitude: "dit_explicitement" as const,
    confiance: "haute" as const,
    source: "saisie_manuelle" as const,
    locuteur: "axion" as const,
    constateLe: new Date(),
    statut: "propose" as const,
  };
}

async function etapeEnCours(rencontreId: string) {
  const t = await db.traitementVisio.create({
    data: { rencontreId, etape: "extraire", statut: "en_cours", execution: 1 },
    select: { id: true },
  });
  return {
    id: t.id,
    rencontreId,
    etape: "extraire" as const,
    compteRenduId: null,
    execution: 1,
    interruptions: 0,
    echecs: 0,
    premierEchecLe: null,
    classeErreur: null,
  };
}

describe("étape du circuit visio (terminer)", () => {
  it("un fait écrit sur l'ancienne fiche remonte en erreur, l'étape reste en cours", async () => {
    const [a, b] = [await fiche(), await fiche()];
    const r = await rencontre(b);
    const t = await etapeEnCours(r);
    await expect(
      depotEtapesPrisma(db).terminer(t, async (tx) => {
        await tx.fait.create({ data: fait(r, a) });
        return [];
      }),
    ).rejects.toThrow(/AXV03/);
    expect(await db.fait.count({ where: { rencontreId: r } })).toBe(0);
    const apres = await db.traitementVisio.findUniqueOrThrow({ where: { id: t.id } });
    expect(apres.statut).toBe("en_cours");
  });

  it("un fait sur la bonne fiche passe", async () => {
    const a = await fiche();
    const r = await rencontre(a);
    const t = await etapeEnCours(r);
    await depotEtapesPrisma(db).terminer(t, async (tx) => {
      await tx.fait.create({ data: fait(r, a) });
      return [];
    });
    expect(await db.fait.count({ where: { rencontreId: r } })).toBe(1);
  });
});

describe("documents de projet", () => {
  it("un refus au COMMIT devient un message pour l'utilisateur", async () => {
    const c = await fiche();
    const p = await projet(c);
    const entree = {
      clientId: c,
      projetId: p,
      cote: "interne" as const,
      nature: null,
      titre: "Lien de test",
      envoyeLe: null,
      parAdminId: ADMIN,
      lien: "https://exemple.invalid/page",
    };
    await refuserAuCommit("documents_projet");
    await expect(ajouterLien(db, entree)).rejects.toThrow(/refusée par la base/);
    expect(await db.documentProjet.count({ where: { projetId: p } })).toBe(0);
  });
});

describe("fusion et défaire", () => {
  it("la fusion refusée au COMMIT remonte ; acceptée sinon ; « Défaire » pareil", async () => {
    const [absorbee, absorbante] = [await fiche(), await fiche()];
    await projet(absorbee);
    const r = await rencontre(absorbee);
    await db.fait.create({ data: fait(r, absorbee) });
    const entree = {
      absorbeeId: absorbee,
      absorbanteId: absorbante,
      motif: "Deux fiches du même client de test",
      reporterSiren: false,
      parAdminId: ADMIN,
    };

    await refuserAuCommit("rencontres");
    await expect(fusionnerFiches(db, entree)).rejects.toThrow(/AXD03/);
    expect(await db.clientFusion.count({ where: { absorbeId: absorbee } })).toBe(0);
    await db.$executeRawUnsafe(`DROP TRIGGER test_refus_differe ON "rencontres"`);

    const { fusionId } = await fusionnerFiches(db, entree);
    expect((await db.rencontre.findUniqueOrThrow({ where: { id: r } })).clientId).toBe(absorbante);

    const defaire = { fusionId, motif: "Erreur de fusion de test", parAdminId: ADMIN };
    await refuserAuCommit("rencontres");
    await expect(defaireFusion(db, defaire)).rejects.toThrow(/AXD03/);
    await db.$executeRawUnsafe(`DROP TRIGGER test_refus_differe ON "rencontres"`);

    await defaireFusion(db, defaire);
    expect((await db.rencontre.findUniqueOrThrow({ where: { id: r } })).clientId).toBe(absorbee);
  });
});

describe("« Après l'appel »", () => {
  it("un refus au COMMIT remonte ; accepté sinon", async () => {
    const c = await fiche();
    const r = await rencontre(c);
    const entree = {
      rencontreId: r,
      parAdminId: ADMIN,
      projet: { mode: "aucun" as const },
      faitsCoches: [],
      note: null,
      suivi: { issue: "absent" as const, suite: null, suiteLe: null },
    };
    await refuserAuCommit("rencontre_suivis");
    await expect(validerApresLAppel(db, entree)).rejects.toThrow(/AXD03/);
    expect(await db.rencontreSuivi.count({ where: { rencontreId: r } })).toBe(0);
    await db.$executeRawUnsafe(`DROP TRIGGER test_refus_differe ON "rencontre_suivis"`);
    await validerApresLAppel(db, entree);
    expect(await db.rencontreSuivi.count({ where: { rencontreId: r } })).toBe(1);
  });
});

/**
 * Deux « Ranger » du même rendez-vous vers deux fiches. Un tiers tient la ligne
 * le temps que les deux transactions soient en attente : l'ordre est forcé.
 */
async function deuxRangements(avecFait: boolean) {
  const [a, b] = [await fiche(), await fiche()];
  const r = await rencontre(null);
  if (avecFait) await db.fait.create({ data: fait(r, null) });

  let liberer!: () => void;
  const verrouPose = new Promise<void>((pret) => {
    void db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM rencontres WHERE id = ${r}::uuid FOR UPDATE`;
        pret();
        await new Promise<void>((ok) => (liberer = ok));
      },
      { timeout: 30_000 },
    );
  });
  await verrouPose;

  const ranger = (clientId: string) =>
    db
      .$transaction(
        (tx) => validerRattachement(tx, { rencontreId: r, clientId, parAdminId: ADMIN }),
        { timeout: 30_000 },
      )
      .then(
        () => ({ clientId, erreur: null as string | null }),
        (e: unknown) => ({ clientId, erreur: String((e as Error).message) }),
      );
  const gestes = [ranger(a), ranger(b)];
  await new Promise((ok) => setTimeout(ok, 1_000));
  liberer();
  const issues = await Promise.all(gestes);
  return {
    issues,
    rencontre: await db.rencontre.findUniqueOrThrow({ where: { id: r } }),
    journal: await db.rencontreRattachementEvenement.findMany({ where: { rencontreId: r } }),
    faits: await db.fait.findMany({ where: { rencontreId: r } }),
  };
}

describe("deux « Ranger » simultanés", () => {
  it.each([true, false])("un seul réussit, l'autre est refusé (avec fait : %s)", async (avec) => {
    const s = await deuxRangements(avec);
    const reussis = s.issues.filter((i) => i.erreur === null);
    const refuses = s.issues.filter((i) => i.erreur !== null);
    expect(reussis).toHaveLength(1);
    expect(refuses[0]?.erreur).toMatch(/déjà rangé chez un autre client/);
    expect(s.rencontre.clientId).toBe(reussis[0]?.clientId);
    expect(s.journal).toHaveLength(1);
    for (const f of s.faits) expect(f.clientId).toBe(reussis[0]?.clientId);
  });
});
