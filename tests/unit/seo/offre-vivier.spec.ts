// Règle Google for Jobs : pas de JobPosting pour un poste qui n'est pas ouvert.
// Par défaut une offre est un « vivier » ; seule une offre explicitement ouverte
// (`offre-ouverte.ts`) porte le balisage — et alors la page ne dit plus « vivier ».
import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { JobOffer } from "../../../prisma/generated/client";

const findMany = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { jobOffer: { findMany: (a: unknown) => findMany(a) } },
}));

const OUVERTE = "offre-ouverte-test";
const VIVIER = "offre-vivier-test";

vi.mock("@/lib/careers/offre-ouverte", () => ({
  estOffreExplicitementOuverte: (slug: string) => slug === "offre-ouverte-test",
  estOffreVivier: (slug: string) => slug !== "offre-ouverte-test",
}));

import { buildJobPostingJsonLd } from "@/lib/seo/job-posting";
import { buildOfferFaq } from "@/lib/careers/faq-offre";

function offre(slug: string): JobOffer {
  return {
    id: "00000000-0000-0000-0000-000000000001",
    slug,
    status: "published",
    category: "developpement",
    titleFr: "Développeur",
    titleEn: "Developer",
    summaryFr: "Résumé",
    summaryEn: "Summary",
    bodyFr: "<p>Mission</p>",
    bodyEn: "<p>Mission</p>",
    employmentType: "FULL_TIME",
    secondaryEmploymentType: null,
    workMode: "remote",
    city: null,
    region: null,
    country: "FR",
    jobLocations: null,
    applicantCountries: [],
    salaryMin: null,
    salaryMax: null,
    salaryPeriod: "YEAR",
    salaryCurrency: "EUR",
    salaryVisible: false,
    isCommission: false,
    perks: null,
    indexationTier: "tier_1_indexable",
    datePosted: new Date("2026-06-01T00:00:00.000Z"),
    validThrough: null,
    publishedAt: new Date("2026-06-01T00:00:00.000Z"),
    filledAt: null,
  } as unknown as JobOffer;
}

describe("offre en vivier : aucun JobPosting", () => {
  it("vivier (défaut) → null ; ouverte → JobPosting", () => {
    expect(buildJobPostingJsonLd(offre(VIVIER), "fr")).toBeNull();
    expect(buildJobPostingJsonLd(offre(OUVERTE), "fr")?.["@type"]).toBe("JobPosting");
  });

  it("l'offre ouverte ne dit ni « vivier » ni « prochains recrutements »", () => {
    const ouverte = buildOfferFaq(offre(OUVERTE), "Développeur", true);
    const texte = JSON.stringify(ouverte);
    expect(texte).not.toMatch(/Vivier de talents|prochains recrutements/i);
    const vivier = JSON.stringify(buildOfferFaq(offre(VIVIER), "Développeur", true));
    expect(vivier).toMatch(/prochains recrutements/);
  });

  it("le vivier par défaut : aucun slug n'est ouvert sans décision explicite", async () => {
    const reel = await vi.importActual<typeof import("@/lib/careers/offre-ouverte")>(
      "@/lib/careers/offre-ouverte",
    );
    expect(reel.SLUGS_OFFRES_OUVERTES.size).toBe(0);
    expect(reel.estOffreVivier("n-importe-quelle-offre")).toBe(true);
  });

  it("la page n'affiche « Vivier de talents » et la phrase de vivier que pour un vivier", () => {
    const src = readFileSync("src/app/[locale]/carrieres/[slug]/page.tsx", "utf8");
    expect(src).toMatch(/\{vivier\s*\?\s*isFr\s*\?\s*"Vivier de talents"/);
    expect(src).toMatch(/!isClosed && vivier \?/);
    // Le JobPosting ne s'émet que si le constructeur le rend.
    expect(src).toMatch(/jobPosting \? <JsonLd data=\{jobPosting\}/);
  });
});

describe("sitemap des offres", () => {
  beforeEach(() => {
    findMany.mockResolvedValue([
      { slug: VIVIER, updatedAt: new Date("2026-06-02T00:00:00Z"), validThrough: null },
      { slug: OUVERTE, updatedAt: new Date("2026-06-03T00:00:00Z"), validThrough: null },
    ]);
  });
  it("garde les offres en vivier au plan (URL indexable, sans JobPosting)", async () => {
    const { GET } = await import("../../../src/app/sitemap-carrieres.xml/route");
    const xml = await (await GET()).text();
    expect(xml).toContain(`/fr/carrieres/${OUVERTE}`);
    expect(xml).toContain(`/fr/carrieres/${VIVIER}`);
  });
});

describe("API d'indexation Google", () => {
  it("un vivier n'envoie jamais URL_UPDATED : seulement URL_DELETED", () => {
    const src = readFileSync("src/features/admin-job-offers/actions.ts", "utf8");
    const bloc = src.slice(src.indexOf("function pingOfferIndexing"));
    const vivier = bloc.slice(bloc.indexOf("estOffreVivier(slug)"), bloc.indexOf("// Guard"));
    expect(vivier).toContain('lifecycleEvent: "delete"');
    expect(vivier).not.toContain('"publish"');
    expect(vivier).toMatch(/return;/);
  });
});
