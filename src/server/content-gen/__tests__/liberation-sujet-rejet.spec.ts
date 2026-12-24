/**
 * AUD-L35c — `libererIntentionsApresRejet` : le sujet réservé par le job d'une fiche rejetée
 * redevient libre, sans toucher aux autres intentions, et sans jamais lever.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const jobFindMany = vi.fn();
const intentionUpdateMany = vi.fn();
const articleFindMany = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { findMany: (a: unknown) => jobFindMany(a) },
    contentIntention: { updateMany: (a: unknown) => intentionUpdateMany(a) },
    article: { findMany: (a: unknown) => articleFindMany(a) },
  },
}));

import {
  libererIntentionsApresRejet,
  libererIntentionsDeJobsEcartes,
} from "../porte-qualite-contexte-reel-io";

type Intention = { cle: string; etat: string; source: string };
let registre: Intention[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@localhost:5432/db");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  registre = [
    { cle: "a", etat: "reservee", source: "porte:job-1" },
    { cle: "b", etat: "couverte", source: "porte:job-1" },
    { cle: "c", etat: "reservee", source: "porte:job-2" },
    { cle: "d", etat: "couverte", source: "carte_requetes" },
  ];
  jobFindMany.mockResolvedValue([{ id: "job-1" }]);
  articleFindMany.mockResolvedValue([]);
  intentionUpdateMany.mockImplementation(
    async (a: { where: { etat: string; source: { in: string[] } }; data: { etat: string } }) => {
      const cibles = registre.filter(
        (i) => i.etat === a.where.etat && a.where.source.in.includes(i.source),
      );
      for (const i of cibles) i.etat = a.data.etat;
      return { count: cibles.length };
    },
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("libererIntentionsApresRejet", () => {
  it("ne lit que les jobs annulés par un rejet de ces fiches", async () => {
    await libererIntentionsApresRejet(["r1"]);
    expect(jobFindMany).toHaveBeenCalledWith({
      where: {
        reviewQueue: { id: { in: ["r1"] } },
        status: "cancelled",
        errorMessage: "review_rejected",
      },
      select: { id: true },
    });
  });

  it("libère la réservation du job, et seulement elle (couverte et autre job intacts)", async () => {
    await libererIntentionsApresRejet(["r1"]);
    expect(intentionUpdateMany).toHaveBeenCalledWith({
      where: { etat: "reservee", source: { in: ["porte:job-1"] } },
      data: { etat: "libre" },
    });
    expect(registre.map((i) => i.etat)).toEqual(["libre", "couverte", "reservee", "couverte"]);
  });

  it("liste vide : aucune requête", async () => {
    await libererIntentionsApresRejet([]);
    expect(jobFindMany).not.toHaveBeenCalled();
    expect(intentionUpdateMany).not.toHaveBeenCalled();
  });

  it("base factice du build : aucune requête", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    await libererIntentionsApresRejet(["r1"]);
    expect(jobFindMany).not.toHaveBeenCalled();
  });

  it("aucun job concerné : aucune écriture", async () => {
    jobFindMany.mockResolvedValue([]);
    await libererIntentionsApresRejet(["r1"]);
    expect(intentionUpdateMany).not.toHaveBeenCalled();
  });

  it("panne à la lecture ou à l'écriture : avertit, ne lève jamais", async () => {
    jobFindMany.mockRejectedValueOnce(new Error("base coupée"));
    await expect(libererIntentionsApresRejet(["r1"])).resolves.toBeUndefined();
    intentionUpdateMany.mockRejectedValueOnce(new Error("base coupée"));
    await expect(libererIntentionsApresRejet(["r1"])).resolves.toBeUndefined();
    expect(console.warn).toHaveBeenCalledTimes(2);
  });
});

describe("libererIntentionsDeJobsEcartes (annulation ou écartement à la main)", () => {
  it("libère la réservation des jobs donnés, et seulement elle", async () => {
    await libererIntentionsDeJobsEcartes(["job-1"]);
    expect(registre.map((i) => i.etat)).toEqual(["libre", "couverte", "reservee", "couverte"]);
  });

  it("liste vide, build factice : aucune écriture ; panne : ne lève jamais", async () => {
    await libererIntentionsDeJobsEcartes([]);
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    await libererIntentionsDeJobsEcartes(["job-1"]);
    expect(intentionUpdateMany).not.toHaveBeenCalled();
    vi.stubEnv("DATABASE_URL", "postgresql://u:p@localhost:5432/db");
    intentionUpdateMany.mockRejectedValueOnce(new Error("base coupée"));
    await expect(libererIntentionsDeJobsEcartes(["job-1"])).resolves.toBeUndefined();
  });

  it("job avec un article rattaché : son sujet reste réservé, les autres sont rendus", async () => {
    articleFindMany.mockResolvedValue([{ generatedByJobId: "job-1" }]);
    await libererIntentionsDeJobsEcartes(["job-1", "job-2"]);
    expect(articleFindMany).toHaveBeenCalledWith({
      where: { generatedByJobId: { in: ["job-1", "job-2"] } },
      select: { generatedByJobId: true },
    });
    expect(registre.map((i) => i.etat)).toEqual(["reservee", "couverte", "libre", "couverte"]);
  });

  it("lecture des articles en panne : rien n'est rendu, ne lève jamais", async () => {
    articleFindMany.mockRejectedValueOnce(new Error("base coupée"));
    await expect(libererIntentionsDeJobsEcartes(["job-1"])).resolves.toBeUndefined();
    expect(intentionUpdateMany).not.toHaveBeenCalled();
  });

  it("article rafraîchi (rattaché à J2) : annuler J1 ne rend pas son sujet", async () => {
    jobFindMany.mockResolvedValue([{ id: "job-1", outputBlogPostId: "art-1" }]);
    articleFindMany.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: "art-1" }]);
    await libererIntentionsDeJobsEcartes(["job-1"]);
    expect(jobFindMany).toHaveBeenCalledWith({
      where: { id: { in: ["job-1"] } },
      select: { id: true, outputBlogPostId: true },
    });
    expect(articleFindMany).toHaveBeenLastCalledWith({
      where: { id: { in: ["art-1"] } },
      select: { id: true },
    });
    expect(intentionUpdateMany).not.toHaveBeenCalled();
    expect(registre.map((i) => i.etat)).toEqual(["reservee", "couverte", "reservee", "couverte"]);
  });

  it("article supprimé : le sujet est rendu", async () => {
    jobFindMany.mockResolvedValue([{ id: "job-1", outputBlogPostId: "art-1" }]);
    articleFindMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    await libererIntentionsDeJobsEcartes(["job-1"]);
    expect(articleFindMany).toHaveBeenCalledTimes(2);
    expect(registre.map((i) => i.etat)).toEqual(["libre", "couverte", "reservee", "couverte"]);
  });

  it("lecture des jobs en panne : aucune écriture, ne lève jamais", async () => {
    jobFindMany.mockRejectedValueOnce(new Error("base coupée"));
    await expect(libererIntentionsDeJobsEcartes(["job-1"])).resolves.toBeUndefined();
    expect(intentionUpdateMany).not.toHaveBeenCalled();
  });
});
