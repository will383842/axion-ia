/**
 * P-gsc-3 : chute d'un résultat enrichi vue en 24-48 h, sur les jours récents COMPLETS de l'archive
 * (jamais les jours encore incomplets), comparés aux mêmes jours de semaine.
 */
import { describe, expect, it, vi } from "vitest";

import type { GscLotResultat, GscSearchAnalyticsParams } from "@/server/content-gen/seo/gsc-client";
import { alertesApparences, type ApparenceJourLue } from "../../alertes/apparences";
import { CLE_APPARENCES_COMPLET, lireCompletJusquau } from "../../lecture-unique/apparences";
import { archiverApparences } from "../apparences-archive";

const maintenant = new Date("2026-11-27T10:00:00Z");
const jour = (i: number, fin = "2026-11-26") =>
  new Date(Date.parse(`${fin}T00:00:00Z`) - i * 86_400_000).toISOString().slice(0, 10);

/** 30 jours jusqu'au 26/11 : définitifs jusqu'au 23, provisoires ensuite. */
function serie(valeur: (j: string) => number): ApparenceJourLue[] {
  return Array.from({ length: 30 }, (_, i) => jour(29 - i)).map((j) => ({
    jour: j,
    type: "FAQ",
    clics: 0,
    impressions: valeur(j),
    provisoire: j > "2026-11-23",
  }));
}
const chute = serie((j) => (j > "2026-11-24" ? 0 : 40));

describe("détecteur sur les jours récents complets", () => {
  it("sans repère : les jours provisoires n'alertent pas (comportement inchangé)", () => {
    expect(alertesApparences(chute, maintenant)).toEqual([]);
    expect(alertesApparences(chute, maintenant, null)).toEqual([]);
  });

  it("avec repère : disparition vue à J-1, les jours après le repère restent ignorés", () => {
    const a = alertesApparences(chute, maintenant, "2026-11-26");
    expect(a.map((x) => [x.cle, x.grave])).toEqual([["apparence-zero:FAQ", true]]);
    expect(alertesApparences(chute, maintenant, "2026-11-24")).toEqual([]);
  });

  it("creux de week-end régulier : pas de fausse baisse ; vraie baisse vue", () => {
    const weekEnd = (j: string) => [0, 6].includes(new Date(`${j}T00:00:00Z`).getUTCDay());
    const calme = serie((j) => (weekEnd(j) ? 25 : 100));
    // 21 au 23/11 : samedi, dimanche, lundi.
    expect(alertesApparences(calme, maintenant, "2026-11-23")).toEqual([]);
    const bas = serie((j) => (j > "2026-11-23" ? 50 : weekEnd(j) ? 25 : 100));
    expect(alertesApparences(bas, maintenant, "2026-11-26").map((x) => x.cle)).toEqual([
      "apparence-baisse:FAQ",
    ]);
  });

  it("un jour férié récent et complet n'est ni une baisse ni une disparition", () => {
    // Mercredi 11 novembre : provisoire, mais complet selon le repère.
    const s: ApparenceJourLue[] = Array.from({ length: 30 }, (_, i) =>
      jour(29 - i, "2026-11-11"),
    ).map((j) => ({
      jour: j,
      type: "FAQ",
      clics: 0,
      impressions: j === "2026-11-11" ? 0 : 40,
      provisoire: j > "2026-11-08",
    }));
    expect(alertesApparences(s, new Date("2026-11-12T10:00:00Z"), "2026-11-11")).toEqual([]);
  });
});

describe("repère « complet jusqu'au »", () => {
  async function archiver(incomplet: string | undefined) {
    const store = new Map<string, unknown>();
    const prisma = {
      contentGenConfig: {
        upsert: vi.fn(async (a: { where: { key: string }; create: { value: unknown } }) => {
          store.set(a.where.key, a.create.value);
        }),
        findUnique: vi.fn(async (a: { where: { key: string } }) =>
          store.has(a.where.key) ? { value: store.get(a.where.key) } : null,
        ),
      },
      gscApparenceJour: { findMany: vi.fn(async () => []), upsert: vi.fn(async () => ({})) },
    };
    const recherche = async (p: GscSearchAnalyticsParams): Promise<GscLotResultat> => ({
      etat: "ok",
      complet: true,
      rows: [
        {
          keys: [p.dataState === "all" ? "2026-11-26" : "2026-11-24"],
          clicks: 1,
          impressions: 5,
          ctr: 0.2,
          position: 2,
        },
      ],
      ...(p.dataState === "all" && incomplet ? { premierJourIncomplet: incomplet } : {}),
    });
    await archiverApparences({
      prisma: prisma as never,
      recherche,
      debut: "2026-08-27",
      fin: "2026-11-24",
      maintenant,
      releves: [],
      listeComplete: true,
    });
    return { store, prisma };
  }

  it("la veille du premier jour incomplet", async () => {
    const { prisma } = await archiver("2026-11-26");
    expect(await lireCompletJusquau(prisma as never, maintenant)).toBe("2026-11-25");
  });
  it("sans indication de Google : jamais plus récent que J-2", async () => {
    const { prisma } = await archiver(undefined);
    expect(await lireCompletJusquau(prisma as never, maintenant)).toBe("2026-11-25");
  });
  it("repère de plus de 48 h : ignoré", async () => {
    const { prisma, store } = await archiver(undefined);
    expect(store.has(CLE_APPARENCES_COMPLET)).toBe(true);
    const tard = new Date("2026-11-30T10:00:00Z");
    expect(await lireCompletJusquau(prisma as never, tard)).toBeNull();
  });
});
