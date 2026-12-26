// Décision de Will (09/12/2026) : une offre « vivier » reste une ANNONCE pour Google.
// Le JobPosting est émis pour toute offre publiée, non pourvue, non archivée, tier 1, non expirée ;
// le texte visible concorde (« Recrutement permanent ») ; validThrough saisie, sinon glissante.
import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { JobOffer } from "../../../prisma/generated/client";

const findMany = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { jobOffer: { findMany: (a: unknown) => findMany(a) } },
}));

// Aucun slug n'est « ouvert » : tout est vivier — et pourtant le JobPosting est émis.
vi.mock("@/lib/careers/offre-ouverte", () => ({
  estOffreExplicitementOuverte: () => false,
  estOffreVivier: () => true,
}));

import { buildJobPostingJsonLd } from "@/lib/seo/job-posting";
import { buildOfferFaq, RECRUTEMENT_REGULIER } from "@/lib/careers/faq-offre";

const VIVIER = "offre-vivier-test";

function offre(over: Partial<JobOffer> = {}): JobOffer {
  return {
    id: "00000000-0000-0000-0000-000000000001",
    slug: VIVIER,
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
    salaryMin: 40000,
    salaryMax: 50000,
    salaryPeriod: "YEAR",
    salaryCurrency: "EUR",
    salaryVisible: true,
    isCommission: false,
    perks: null,
    indexationTier: "tier_1_indexable",
    datePosted: new Date("2026-06-01T00:00:00.000Z"),
    validThrough: null,
    publishedAt: new Date("2026-06-01T00:00:00.000Z"),
    filledAt: null,
    updatedAt: new Date("2026-06-01T00:00:00.000Z"),
    ...over,
  } as unknown as JobOffer;
}

describe("offre vivier : le JobPosting reste émis", () => {
  it("vivier publié → JobPosting", () => {
    expect(buildJobPostingJsonLd(offre(), "fr")?.["@type"]).toBe("JobPosting");
  });

  it("absent si pourvue, archivée, brouillon, expirée ou tier 2", () => {
    expect(buildJobPostingJsonLd(offre({ filledAt: new Date() }))).toBeNull();
    expect(buildJobPostingJsonLd(offre({ status: "archived" }))).toBeNull();
    expect(buildJobPostingJsonLd(offre({ status: "draft" }))).toBeNull();
    expect(
      buildJobPostingJsonLd(offre({ validThrough: new Date("2020-01-01T00:00:00.000Z") })),
    ).toBeNull();
    expect(
      buildJobPostingJsonLd(offre({ indexationTier: "tier_2_noindex_follow" as never })),
    ).toBeNull();
  });

  it("reprend la date de fin saisie ; sinon une date glissante dans le futur", () => {
    expect(Date.parse(String(buildJobPostingJsonLd(offre())?.validThrough))).toBeGreaterThan(
      Date.now(),
    );
    const futur = new Date(Date.now() + 30 * 864e5);
    expect(buildJobPostingJsonLd(offre({ validThrough: futur }))?.validThrough).toBe(
      futur.toISOString(),
    );
  });

  it("champs requis et recommandés complets", () => {
    const j = buildJobPostingJsonLd(offre())!;
    for (const k of [
      "title",
      "description",
      "datePosted",
      "hiringOrganization",
      "employmentType",
      "identifier",
      "directApply",
      "baseSalary",
      "jobLocationType",
      "applicantLocationRequirements",
    ]) {
      expect(j, k).toHaveProperty(k);
    }
    expect(j.jobLocationType).toBe("TELECOMMUTE");
    expect(j.directApply).toBe(true);
    expect(String(j.description)).toContain("<p>");
    const org = j.hiringOrganization as Record<string, unknown>;
    expect(org.name).toBe("Axion-IA.com");
    expect(org.logo).toBeTruthy();
  });

  it("offre à commission : JobPosting avec la commission, texte concordant", () => {
    const j = buildJobPostingJsonLd(offre({ isCommission: true }))!;
    expect(j["@type"]).toBe("JobPosting");
    expect(j.baseSalary).toBeUndefined();
    expect(j.incentiveCompensation).toBe("Commission déplafonnée");
  });

  it("lieu : jamais une ville seule (France entière)", () => {
    const j = buildJobPostingJsonLd(
      offre({ workMode: "on_site", city: "Grenoble", region: "Auvergne-Rhône-Alpes" }),
    )!;
    const lieux = j.jobLocation as Array<{ address: Record<string, unknown> }>;
    expect(lieux).toHaveLength(2);
    expect(lieux[1]!.address.addressLocality).toBeUndefined();
    expect(lieux[1]!.address.addressCountry).toBe("FR");
  });
});

describe("concordance texte visible / balisage", () => {
  it("le texte du vivier dit « Recrutement permanent », honnêtement", () => {
    expect(RECRUTEMENT_REGULIER.fr).toBe(
      "Recrutement permanent : nous recevons les candidatures en continu.",
    );
    const texte = JSON.stringify(buildOfferFaq(offre(), "Développeur", true));
    expect(texte).toContain("Recrutement permanent");
    expect(texte).not.toMatch(/gain garanti|prochains recrutements|s'ouvrira/i);
  });

  it("la page affiche le badge de recrutement permanent et émet le JobPosting construit", () => {
    const src = readFileSync("src/app/[locale]/carrieres/[slug]/page.tsx", "utf8");
    expect(src).toContain('"Recrutement permanent"');
    expect(src).not.toContain('"Vivier de talents"');
    expect(src).toMatch(/jobPosting \? <JsonLd data=\{jobPosting\}/);
    expect(src).toContain("France entière");
    expect(src).not.toMatch(/Axion-IA(?!\.com)[^"'`]*[`"]/); // pas de « Axion-IA » seul dans les textes
  });
  it("un seul JobPosting par page, et un seul import depuis careers/format", () => {
    const page = readFileSync("src/app/[locale]/carrieres/[slug]/page.tsx", "utf8");
    expect((page.match(/buildJobPostingJsonLd\(/g) ?? []).length).toBe(1);
    const lib = readFileSync("src/lib/seo/job-posting.ts", "utf8");
    expect((lib.match(/from "@\/lib\/careers\/format"/g) ?? []).length).toBe(1);
  });
});

describe("sitemap des offres", () => {
  beforeEach(() => {
    findMany.mockResolvedValue([
      { slug: VIVIER, updatedAt: new Date("2026-06-02T00:00:00Z"), validThrough: null },
    ]);
  });
  it("garde les offres en vivier au plan", async () => {
    const { GET } = await import("../../../src/app/sitemap-carrieres.xml/route");
    expect(await (await GET()).text()).toContain(`/fr/carrieres/${VIVIER}`);
  });
});

describe("API d'indexation Google", () => {
  it("un vivier suit le même chemin que toute offre : plus de branche vivier", () => {
    const src = readFileSync("src/features/admin-job-offers/actions.ts", "utf8");
    expect(src).not.toContain("estOffreVivier");
  });
});
