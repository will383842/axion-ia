import { describe, expect, it, vi } from "vitest";

const trouver = vi.fn();
const lire = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: {
      findMany: (...a: unknown[]) => trouver(...a),
      findUnique: (...a: unknown[]) => lire(...a),
    },
  },
}));

import { SUJETS_JOURNEE_IA } from "@/features/console-contenus/campagnes/sujets-journee-ia";
import { checkDedup } from "../dedup-guard";

const titre = "Comment préparer une journée IA dans votre entreprise ?";
const autrePublic = {
  id: "j1",
  inputPayload: { title: titre },
  anchorVilleSlug: null,
  targetAudienceSize: "TPE",
  targetAudienceOrganisation: "entreprise_privee",
};
const entree = {
  title: titre,
  targetAudienceSize: "PME",
  targetAudienceOrganisation: "entreprise_privee",
} as const;

describe("titre imposé par une campagne : l'exception de public ne joue pas", () => {
  it("même titre, autre public : refusé avant dépense", async () => {
    trouver.mockResolvedValue([autrePublic]);
    lire.mockResolvedValue({ inputPayload: { title: titre, offre: "Journée IA" } });
    expect((await checkDedup({ ...entree, excludeJobId: "j2" })).passed).toBe(false);
  });

  it("même titre renvoyé en correction dans une autre campagne : refusé", async () => {
    trouver.mockImplementation(async (a: { where: { status: { in: string[] } } }) =>
      a.where.status.in.includes("quality_improving") ? [autrePublic] : [],
    );
    lire.mockResolvedValue({ inputPayload: { title: titre, offre: "Journée IA" } });
    expect((await checkDedup({ ...entree, excludeJobId: "j2" })).passed).toBe(false);
  });

  it("sans titre imposé : comportement inchangé", async () => {
    trouver.mockResolvedValue([autrePublic]);
    lire.mockResolvedValue({ inputPayload: { title: titre } });
    expect((await checkDedup({ ...entree, excludeJobId: "j2" })).passed).toBe(true);
  });
});

describe("scénario : campagne de 15 titres, puis les 10 sujets proposés", () => {
  // Campagne A : 5 titres propres puis les 10 sujets ; à partir du rang 14, le public change.
  const titresA = [
    ...[
      "Facturer sans ressaisie : par où commencer au bureau ?",
      "Répondre aux demandes de devis sans y passer ses soirées",
      "Comptes rendus de chantier : les écrire sur place, vite",
      "Classer les pièces reçues par courriel sans y penser",
      "Préparer les plannings d'équipe en une seule saisie",
    ],
    ...SUJETS_JOURNEE_IA.slice(0, 10),
  ];
  const travaux = titresA.map((t, i) => ({
    id: `a${i + 1}`,
    inputPayload: { title: t, offre: "Journée IA" },
    anchorVilleSlug: null,
    targetAudienceSize: i + 1 >= 14 ? "TPE" : "PME",
    targetAudienceOrganisation: "entreprise_privee",
  }));

  it("aucun des 10 ne repasse, même aux rangs dont le public diffère", async () => {
    trouver.mockResolvedValue(travaux);
    lire.mockResolvedValue({ inputPayload: { offre: "Journée IA" } });
    for (const title of SUJETS_JOURNEE_IA.slice(0, 10)) {
      const r = await checkDedup({ ...entree, title, excludeJobId: "b1" });
      expect(r.passed, title).toBe(false);
    }
  });
});

describe("article en correction : il ne s'annule pas face à un doublon arrivé après lui", () => {
  const creeLe = new Date("2026-12-01T10:00:00Z");
  type Where = { NOT?: { status: string; createdAt: { gt: Date } } };
  const corpus = (status: string, createdAt: Date) =>
    trouver.mockImplementation(async (a: { where: Where }) => {
      const non = a.where.NOT;
      return non && non.status === status && createdAt > non.createdAt.gt
        ? []
        : [{ ...autrePublic, targetAudienceSize: "PME" }];
    });
  const avant = new Date("2026-11-30T10:00:00Z");
  const apres = new Date("2026-12-02T10:00:00Z");

  it.each([
    ["en file, créé après : écrit quand même", "queued", apres, true],
    ["en file, créé avant : refusé", "queued", avant, false],
    ["déjà en cours, créé après : refusé", "running", apres, false],
  ])("%s", async (_cas, status, createdAt, passe) => {
    corpus(status, createdAt);
    const r = await checkDedup({ ...entree, excludeJobId: "j2", reecritDepuis: creeLe });
    expect(r.passed).toBe(passe);
  });

  it("premier passage : le travail en file créé après reste comparé", async () => {
    corpus("queued", apres);
    expect((await checkDedup({ ...entree, excludeJobId: "j2" })).passed).toBe(false);
  });
});
