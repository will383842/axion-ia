/**
 * @vitest-environment node
 * Une description refusée ou expirée ne se repaie pas avant la fin de sa pause, sur une vraie base.
 *
 * Opt-in : `PROPOSITIONS_TEST_DATABASE_URL` doit pointer une base JETABLE, migrations appliquées
 * (`prisma migrate deploy`). Sans la variable, le fichier est ignoré. Aucun appel à Claude.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { PrismaClient } from "../../../prisma/generated/client";
import { refuserProposition } from "@/server/seo-pilotage/actions/appliquer";
import { tachePropositions } from "@/server/seo-pilotage/actions/proposer-tache";
import { lireOpportunitesContenu } from "@/server/seo-pilotage/maj-propositions/lecture";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));

const URL_BASE = process.env["PROPOSITIONS_TEST_DATABASE_URL"];
const S = `repetition-${process.pid}`;
const JOUR = 86_400_000;
const NOW = new Date("2027-06-07T08:00:00Z");
const ilYA = (jours: number): Date => new Date(NOW.getTime() - jours * JOUR);

describe.skipIf(!URL_BASE)("propositions sans répétition (Postgres)", () => {
  const db = new PrismaClient({ datasources: { db: { url: URL_BASE ?? "" } } });
  let articleId = "";

  const nettoyer = async () => {
    await db.seoModification.deleteMany({ where: { url: { startsWith: `/fr/blog/${S}` } } });
    await db.seoOpportunite.deleteMany({ where: { cible: { startsWith: `/fr/blog/${S}` } } });
    await db.article.deleteMany({ where: { translations: { some: { slug: { startsWith: S } } } } });
    await db.contentGenConfig.deleteMany({ where: { key: "pilotage_seo" } });
  };
  const piste = (semaine: string, action = "titre_meta", etat = "ouverte") =>
    db.seoOpportunite.create({
      data: {
        semaine: new Date(semaine),
        detecteur: action === "titre_meta" ? "a" : "e",
        cible: `/fr/blog/${S}`,
        typePage: "article",
        priorite: 5,
        etat,
        details: { action, motif: "essai", gainClics: 9, confiance: 1 },
      },
    });
  const proposition = (etat: string, proposeeLe: Date, champ = "metaDescription") =>
    db.seoModification.create({
      data: {
        cibleType: "article",
        cibleId: articleId,
        url: `/fr/blog/${S}`,
        champ,
        etat,
        proposeeLe,
        origine: "essai",
      },
    });
  /** Un passage de la tâche ; rend le nombre d'appels qui auraient été payés. */
  const passer = async (): Promise<number> => {
    const payer = vi.fn(async () => ({ texte: "Une description plus claire.", coutUsd: 0 }));
    const r = await tachePropositions({
      prisma: db,
      maintenant: () => NOW,
      env: { CONTENT_PILOTAGE_SEO: "true" },
      creerPorteur: vi.fn().mockResolvedValue({ jobId: "j", contentType: "blog_article" }),
      blogClaudeActif: () => true,
      fabriquerProduireTexte: () => payer,
      conforme: async () => true,
      disjoncte: async () => false,
    });
    expect(r).toEqual({ issue: "fait" });
    return payer.mock.calls.length;
  };

  beforeEach(async () => {
    await nettoyer();
    await db.contentGenConfig.create({
      data: { key: "pilotage_seo", value: { mode: "proposition" } },
    });
    articleId = (
      await db.article.create({
        data: {
          status: "published",
          translations: {
            create: {
              locale: "fr",
              slug: S,
              title: S,
              body: "<p>x</p>",
              metaDescription: "Avant.",
            },
          },
        },
      })
    ).id;
  });
  afterAll(async () => {
    await nettoyer();
    await db.$disconnect();
  });

  it.each([
    [89, 0],
    [91, 1],
  ])("refusée il y a %i jours, 13 jours après sa création : %i appel", async (jours, appels) => {
    const p = await proposition("proposee", ilYA(jours + 13));
    expect(await refuserProposition(db as never, p.id, "u1", ilYA(jours))).toEqual({ ok: true });
    await piste("2027-06-07");
    expect(await passer()).toBe(appels);
    expect(await db.seoModification.count({ where: { cibleId: articleId } })).toBe(1 + appels);
  });

  it.each([
    [27, 0],
    [29, 1],
  ])("expirée depuis %i jours : %i appel", async (jours, appels) => {
    await proposition("expiree", ilYA(14 + jours));
    await piste("2027-06-07");
    expect(await passer()).toBe(appels);
  });

  it("proposition que CE passage fait expirer : aucun appel, elle devient expirée", async () => {
    const p = await proposition("proposee", ilYA(15));
    await piste("2027-06-07");
    expect(await passer()).toBe(0);
    expect((await db.seoModification.findUniqueOrThrow({ where: { id: p.id } })).etat).toBe(
      "expiree",
    );
  });

  it("refus d'un autre champ : la description se propose", async () => {
    await proposition("refusee", ilYA(5), "metaTitle");
    await piste("2027-06-07");
    expect(await passer()).toBe(1);
  });

  it("dernier calcul seulement, pour les deux tâches", async () => {
    await piste("2027-05-31");
    await piste("2027-05-31", "mise_a_jour");
    expect((await lireOpportunitesContenu(db, NOW)).map((o) => o.slug)).toEqual([S]);
    await piste("2027-06-07", "titre_meta", "traitee");
    expect(await lireOpportunitesContenu(db, NOW)).toEqual([]);
    expect(await passer()).toBe(0);
  });
});
