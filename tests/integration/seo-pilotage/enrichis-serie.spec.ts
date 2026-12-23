/**
 * @vitest-environment node
 * P-mesure-3 sur une vraie base Postgres : la migration, l'écriture en transaction et l'agrégation SQL
 * de la série, comparée à un calcul naïf (dernier état connu de chaque chemin).
 *
 * Opt-in : `SEO_ENRICHIS_TEST_DATABASE_URL` doit pointer un serveur JETABLE (droit CREATE DATABASE).
 * Une base neuve est créée puis supprimée. Sans la variable, le fichier est ignoré.
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { PrismaClient } from "../../../prisma/generated/client";
import { archiverEnrichis } from "@/server/seo-pilotage/inspection/enrichis-archive";
import { detaillerEnrichis, TYPE_AUCUN } from "@/server/seo-pilotage/inspection/enrichis";
import { serieEnrichisParType } from "@/server/seo-pilotage/lecture-unique/enrichis";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

const URL_BASE = process.env["SEO_ENRICHIS_TEST_DATABASE_URL"];
const BASE = `enrichis_test_${process.pid}`;
const MAINTENANT = new Date("2026-12-23T09:00:00Z");
const jour = (i: number) =>
  new Date(Date.parse("2026-12-23T00:00:00Z") - i * 86_400_000).toISOString().slice(0, 10);

describe.skipIf(!URL_BASE)("série des résultats enrichis (Postgres)", () => {
  let admin: PrismaClient;
  let db: PrismaClient;

  beforeAll(async () => {
    admin = new PrismaClient({ datasources: { db: { url: URL_BASE! } } });
    await admin.$executeRawUnsafe(`CREATE DATABASE "${BASE}"`);
    const u = new URL(URL_BASE!);
    u.pathname = `/${BASE}`;
    db = new PrismaClient({ datasources: { db: { url: u.toString() } } });
  });

  afterAll(async () => {
    await db?.$disconnect();
    await admin?.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${BASE}" WITH (FORCE)`);
    await admin?.$disconnect();
  });

  it("table absente = série vide, puis la migration passe sur une base vierge", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await serieEnrichisParType(db, MAINTENANT)).toEqual({ jours: [] });
    const sql = readFileSync(
      "prisma/migrations/20261223140000_gsc_inspection_enrichi/migration.sql",
      "utf8",
    );
    for (const ordre of sql.replace(/^--.*$/gm, "").split(";")) {
      if (ordre.trim()) await db.$executeRawUnsafe(ordre);
    }
  });

  it("2 passages le même jour : type disparu remis à 0, pas de doublon ni de compte", async () => {
    const faq = detaillerEnrichis({
      detectedItems: [{ richResultType: "FAQ", items: [{}] }],
    })!;
    await archiverEnrichis(db, "/x", MAINTENANT, faq, null);
    await archiverEnrichis(db, "/x", MAINTENANT, detaillerEnrichis({})!, null);
    const lignes = await db.gscInspectionEnrichi.findMany({ where: { chemin: "/x" } });
    expect(lignes.map((l) => [l.type, l.elements]).sort()).toEqual([
      ["FAQ", 0],
      [TYPE_AUCUN, 0],
    ]);
    const serie = await serieEnrichisParType(db, MAINTENANT);
    expect(serie?.jours.at(-1)).toMatchObject({ chemins: 1, types: {} });
    await db.$executeRawUnsafe(`TRUNCATE gsc_inspection_enrichi`);
  });

  it("l'agrégation SQL égale le dernier état connu, amorce comprise", async () => {
    // Tirage reproductible : 40 chemins, visites irrégulières sur 110 jours, types qui vont et viennent.
    let graine = 7;
    const alea = (n: number) => (graine = (graine * 48271) % 2147483647) % n;
    const donnees: Array<{
      chemin: string;
      jour: Date;
      type: string;
      elements: number;
      valides: number;
      erreurs: number;
      avertissements: number;
    }> = [];
    for (let c = 0; c < 40; c++) {
      for (let i = 110; i >= 0; i -= 1 + alea(25)) {
        const types = ["FAQ", "Course", "Video"].filter(() => alea(2) === 0);
        for (const type of types.length ? types : [TYPE_AUCUN]) {
          const n = type === TYPE_AUCUN ? 0 : 1 + alea(5);
          donnees.push({
            chemin: `/p${c}`,
            jour: new Date(`${jour(i)}T00:00:00Z`),
            type,
            elements: n,
            valides: n,
            erreurs: n ? alea(2) : 0,
            avertissements: n ? alea(3) : 0,
          });
        }
      }
    }
    await db.gscInspectionEnrichi.createMany({ data: donnees });

    const lues = donnees
      .map((l) => ({ ...l, j: l.jour.toISOString().slice(0, 10) }))
      .filter((l) => l.j >= jour(91));
    const attendu = [...new Set(lues.map((l) => l.j))]
      .filter((j) => j >= jour(60))
      .sort()
      .map((j) => {
        const dernier = new Map<string, string>();
        for (const l of lues) {
          if (l.j <= j && l.j > (dernier.get(l.chemin) ?? "")) dernier.set(l.chemin, l.j);
        }
        const types: Record<string, Record<string, number>> = {};
        for (const l of lues) {
          if (l.type === TYPE_AUCUN || dernier.get(l.chemin) !== l.j) continue;
          const t = (types[l.type] ??= {
            pages: 0,
            elements: 0,
            valides: 0,
            erreurs: 0,
            avertissements: 0,
          });
          t["pages"]! += 1;
          t["elements"]! += l.elements;
          t["valides"]! += l.valides;
          t["erreurs"]! += l.erreurs;
          t["avertissements"]! += l.avertissements;
        }
        return { jour: j, chemins: dernier.size, types };
      });

    const serie = await serieEnrichisParType(db, MAINTENANT);
    expect(serie?.jours.length).toBeGreaterThan(30);
    expect(serie?.jours).toEqual(attendu);
  });
});
