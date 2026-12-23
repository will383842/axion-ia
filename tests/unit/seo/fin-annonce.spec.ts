// N2 — fin d'annonce à la date de fin (`validThrough`) : la page reste en 200 en
// noindex, Google doit la relire (URL_UPDATED), une seule fois par offre.
import { describe, it, expect, vi } from "vitest";
import { SITE_URL } from "@/lib/seo";
import { notifierFinsDAnnonce, cleDejaEnvoye } from "@/server/careers/fin-annonce";
import { buildJobPostingJsonLd } from "@/lib/seo/job-posting";
import type { JobOffer } from "../../../prisma/generated/client";

vi.mock("@/lib/careers/offre-ouverte", () => ({
  estOffreExplicitementOuverte: () => true,
  estOffreVivier: () => false,
}));

const now = new Date("2026-12-10T08:30:00Z");
const h = (n: number) => new Date(now.getTime() - n * 3_600_000);

function entree(over: Partial<Parameters<typeof notifierFinsDAnnonce>[0]> = {}) {
  const envoyer = vi.fn(async (_url: string) => true);
  const liberer = vi.fn(async (_cle: string) => {});
  const dejaEnvoye = vi.fn(async (_cle: string) => false);
  return {
    envoyer,
    dejaEnvoye,
    liberer,
    args: {
      now,
      interrupteurAllume: true,
      lister: async () => [
        { slug: "expiree-hier", validThrough: h(24) },
        { slug: "expiree-il-y-a-3-jours", validThrough: h(72) },
        { slug: "sans-date", validThrough: null },
        { slug: "pas-encore", validThrough: h(-48) },
      ],
      dejaEnvoye,
      envoyer,
      liberer,
      ...over,
    },
  };
}

describe("notifierFinsDAnnonce", () => {
  it("expirée depuis moins de 48 h : URL_UPDATED envoyé une fois", async () => {
    const { args, envoyer } = entree();
    const r = await notifierFinsDAnnonce(args);
    expect(envoyer).toHaveBeenCalledTimes(1);
    expect(envoyer).toHaveBeenCalledWith(`${SITE_URL}/fr/carrieres/expiree-hier`);
    expect(r.envoyees).toEqual(["expiree-hier"]);
  });
  it("expirée il y a 3 jours, sans date de fin, pas encore expirée : rien", async () => {
    const { args, envoyer } = entree({
      lister: async () => [
        { slug: "a", validThrough: h(72) },
        { slug: "b", validThrough: null },
        { slug: "c", validThrough: h(-48) },
      ],
    });
    await notifierFinsDAnnonce(args);
    expect(envoyer).not.toHaveBeenCalled();
  });
  it("interrupteur éteint : rien, et la base n'est même pas lue", async () => {
    const lister = vi.fn(async () => []);
    const { args, envoyer } = entree({ interrupteurAllume: false, lister });
    const r = await notifierFinsDAnnonce(args);
    expect(envoyer).not.toHaveBeenCalled();
    expect(lister).not.toHaveBeenCalled();
    expect(r.envoyees).toEqual([]);
  });
  it("une offre déjà notifiée n'est pas renvoyée (clé envoye:offre-fin:<slug>:<date de fin>)", async () => {
    const { args, envoyer, dejaEnvoye } = entree();
    dejaEnvoye.mockResolvedValue(true);
    await notifierFinsDAnnonce(args);
    expect(dejaEnvoye).toHaveBeenCalledWith("envoye:offre-fin:expiree-hier:2026-12-09");
    expect(envoyer).not.toHaveBeenCalled();
  });
  it("envoi non mis en file : le marqueur est retiré, rien n'est compté", async () => {
    const { args, envoyer, liberer } = entree();
    envoyer.mockResolvedValue(false);
    const r = await notifierFinsDAnnonce(args);
    expect(liberer).toHaveBeenCalledWith("envoye:offre-fin:expiree-hier:2026-12-09");
    expect(r.envoyees).toEqual([]);
  });
});

describe("offre prolongée", () => {
  it("une nouvelle date de fin donne un nouveau marqueur : la seconde échéance est signalée", () => {
    expect(cleDejaEnvoye("x", h(24))).not.toBe(cleDejaEnvoye("x", h(24 * 8)));
  });
});

describe("JobPosting d'une offre expirée", () => {
  it("aucun JobPosting si validThrough est passée", () => {
    vi.useFakeTimers({ now });
    const offre = {
      slug: "expiree",
      status: "published",
      filledAt: null,
      isCommission: false,
      indexationTier: "tier_1_indexable",
      validThrough: h(1),
    } as unknown as JobOffer;
    try {
      expect(buildJobPostingJsonLd(offre)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("tâche quotidienne : aucune sélection par slug", () => {
  it("le worker ne filtre plus sur estOffreExplicitementOuverte (vivier compris)", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/server/queue/workers/qualiopi-formation-crons-worker.ts", "utf8");
    const debut = src.indexOf("async function handleOffresFinAnnonce");
    const fin = src.indexOf("// J-0", debut);
    expect(src.slice(debut, fin)).not.toContain("estOffreExplicitementOuverte");
  });
});
