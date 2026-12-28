// Console Contacts, étape 2 : un seul statut par contact, un seul filtre « Statut ».

import { describe, expect, it, vi } from "vitest";

const count = vi.fn(async (_a: { where: Record<string, unknown> }) => 0);
vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: { count: (a: { where: Record<string, unknown> }) => count(a) },
    calendlyEvent: { count: async () => 0 },
    jobApplication: { count: async () => 0 },
    podcastRequest: { count: async () => 0 },
  },
}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));

import { getInboxActionCounts } from "@/features/admin-inbox/counters";
import {
  VALEURS_FILTRE_STATUT,
  lireFiltreStatut,
} from "@/features/admin-submissions/filtre-statut";
import {
  FILTRE_HORS_APPORTEUR_PRISMA,
  buildSubmissionsWhere,
  listSubmissionsSchema,
} from "@/features/admin-submissions/query";
import { attendUneReponse, statutAffiche } from "@/features/admin-submissions/statut-affiche";

type Ligne = Parameters<typeof statutAffiche>[0];
const LE = new Date("2026-12-01T10:00:00Z");
const ligne = (plus: Partial<Ligne> = {}): Ligne => ({
  status: "new",
  sansSuiteAt: null,
  archivedAt: null,
  lastReplyStatus: null,
  replyCount: 0,
  ...plus,
});
const libelle = (plus: Partial<Ligne>) => statutAffiche(ligne(plus)).libelle;

describe("statutAffiche : table de vérité", () => {
  // Chaque ligne porte aussi tout ce que les rangs SUIVANTS regardent : c'est l'ordre qu'on teste.
  it.each<[string, Partial<Ligne>]>([
    [
      "Sans suite",
      {
        sansSuiteAt: LE.toISOString(),
        archivedAt: LE,
        status: "archived",
        lastReplyStatus: "failed",
        replyCount: 2,
      },
    ],
    ["Archivé", { archivedAt: LE, status: "in_progress", lastReplyStatus: "failed" }],
    ["Archivé", { status: "archived", lastReplyStatus: "bounced", replyCount: 2 }],
    ["Échec envoi", { lastReplyStatus: "failed" }],
    ["Échec envoi", { lastReplyStatus: "bounced", replyCount: 2, status: "processed" }],
    ["À traiter", {}],
    ["À traiter", { status: "in_progress" }],
    ["Répondu (3)", { replyCount: 3, lastReplyStatus: "sent" }],
    ["Répondu (1)", { replyCount: 1, status: "processed" }],
    ["Traité", { status: "processed" }],
  ])("%s", (attendu, faits) => {
    expect(libelle(faits)).toBe(attendu);
  });

  it.each(["qualifying", "negotiating", "converted", "lost"] as const)(
    "parcours B (%s) : l'état de la réponse, comme avant",
    (status) => {
      expect(libelle({ status })).toBe("À traiter");
      expect(libelle({ status, replyCount: 2 })).toBe("Répondu (2)");
      expect(libelle({ status, archivedAt: LE })).toBe("Archivé");
    },
  );
});

describe("« À traiter » : badge = filtre = compteur", () => {
  const STATUTS = [
    "new",
    "in_progress",
    "processed",
    "archived",
    "qualifying",
    "negotiating",
    "converted",
    "lost",
  ] as const;
  const JEU = STATUTS.flatMap((status) =>
    [0, 1].flatMap((replyCount) =>
      [null, LE].map((archivedAt) => ligne({ status, replyCount, archivedAt })),
    ),
  );

  /** Évalue les seules formes Prisma employées ici ; toute autre clause fait échouer le test. */
  function retenue(l: Ligne, where: Record<string, unknown>): boolean {
    return Object.entries(where).every(([cle, attendu]) => {
      if (cle === "deletedAt" && attendu === null) return true; // aucune ligne à la corbeille
      if (cle === "archivedAt" && attendu === null) return l.archivedAt === null;
      if (cle === "replyCount" && attendu === 0) return l.replyCount === 0;
      if (cle === "status") {
        const { notIn, ...reste } = attendu as { notIn: string[] };
        expect(reste).toEqual({});
        return !notIn.includes(l.status);
      }
      if (cle === "AND") {
        // Le compteur écarte les candidats apporteurs ; aucune ligne du jeu n'en est un.
        expect(attendu).toEqual([FILTRE_HORS_APPORTEUR_PRISMA]);
        return true;
      }
      throw new Error(`clause inattendue : ${cle}`);
    });
  }

  it("les trois retiennent les mêmes lignes", async () => {
    const { status, replyStatus } = lireFiltreStatut({ status: "unanswered" });
    const filtre = buildSubmissionsWhere(listSubmissionsSchema.parse({ status, replyStatus }));
    await getInboxActionCounts(false);
    const compteur = count.mock.calls[0]![0].where;

    const parBadge = JEU.filter((l) => statutAffiche(l).code === "a-traiter");
    expect(parBadge.length).toBe(6);
    expect(JEU.filter((l) => retenue(l, filtre as Record<string, unknown>))).toEqual(parBadge);
    expect(JEU.filter((l) => retenue(l, compteur))).toEqual(parBadge);
    expect(JEU.filter((l) => l.archivedAt === null && attendUneReponse(l))).toEqual(parBadge);
  });
});

describe("filtre « Statut » fusionné", () => {
  const requete = (params: Parameters<typeof lireFiltreStatut>[0]) => {
    const { status, replyStatus } = lireFiltreStatut(params);
    return buildSubmissionsWhere(listSubmissionsSchema.parse({ status, replyStatus }));
  };
  const ancienne = (params: Record<string, string>) =>
    buildSubmissionsWhere(listSubmissionsSchema.parse(params));

  const ANCIENS: Readonly<Record<(typeof VALEURS_FILTRE_STATUT)[number], Record<string, string>>> =
    {
      all: {},
      unanswered: { replyStatus: "unanswered" },
      answered: { replyStatus: "answered" },
      failed: { replyStatus: "failed" },
      new: { status: "new" },
      in_progress: { status: "in_progress" },
      processed: { status: "processed" },
      archived: { status: "archived" },
    };

  it.each(VALEURS_FILTRE_STATUT)("%s : même requête que l'ancien filtre, ancien lien lu", (v) => {
    expect(requete({ status: v })).toEqual(ancienne(ANCIENS[v]));
    expect(requete(ANCIENS[v])).toEqual(ancienne(ANCIENS[v]));
    expect(lireFiltreStatut(ANCIENS[v]).valeur).toBe(v);
  });

  it.each([
    { status: "nimporte" },
    { replyStatus: "nimporte" },
    { replyStatus: "new" },
    { status: "" },
    { status: ["new", "archived"] },
    { status: "constructor" },
    {},
  ])("valeur inconnue (%j) : Tous, sans erreur", (params) => {
    expect(lireFiltreStatut(params).valeur).toBe("all");
    expect(requete(params)).toEqual(ancienne({}));
  });

  it("jamais deux valeurs : le statut de réponse, imposé par « À traiter », l'emporte", () => {
    expect(lireFiltreStatut({ status: "processed", replyStatus: "unanswered" })).toEqual({
      valeur: "unanswered",
      status: undefined,
      replyStatus: "unanswered",
    });
  });
});

describe("non-régression", () => {
  it("la requête du périmètre apporteurs (archivage automatique, export) ne bouge pas", () => {
    expect(buildSubmissionsWhere(listSubmissionsSchema.parse({ perimetre: "apporteurs" }))).toEqual(
      {
        AND: [
          {
            AND: [
              { details: { path: ["unifiedType"], equals: "recrutement" } },
              { details: { path: ["subType"], equals: "candidature-commerciale" } },
            ],
          },
        ],
        deletedAt: null,
        archivedAt: null,
      },
    );
  });
});
