// REFONTE-416 (décision de Will, 29/12/2026) : une offre salariée est en vivier et le dit clairement
// (page, FAQ, candidature, JobPosting) ; les offres ouvertes aux freelances et indépendants sont exceptées.
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

import type { JobOffer } from "../../../prisma/generated/client";

const m = vi.hoisted(() => ({ offre: null as unknown, offres: [] as unknown[] }));

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => true,
  avecApercu: (_c: string, x: unknown) => x,
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("next/navigation", () => ({ notFound: vi.fn() }));
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
vi.mock("@/lib/careers/job-offers", async (original) => ({
  ...(await original<typeof import("@/lib/careers/job-offers")>()),
  getJobOfferBySlug: async () => m.offre,
  listSuggestedOffers: async () => [],
}));
vi.mock("@/server/qualiopi/formateurs-independants/etats-entree", () => ({
  lireEtatsEntree: async () => ({ formulaire_freelance: false, nature_offre: false }),
  lireEtatsFormateurs: async () => ({ invitation_auto: false }),
}));
vi.mock("@/components/qualiopi/affirmations-en-base", () => ({
  neutraliserSelonInterrupteur: <T,>(x: T) => x,
}));
vi.mock("@/components/reviews/BlocAvisCollaborateurs", () => ({
  BlocAvisCollaborateurs: () => null,
}));
vi.mock("@/components/forms/JobApplicationForm", () => ({
  JobApplicationForm: () => <form data-temoin="formulaire" />,
}));
vi.mock("@/components/forms/FormulaireFormateurFreelance", () => ({
  FormulaireFormateurFreelance: () => <form data-temoin="formulaire" />,
}));

import FicheOffre from "@/app/[locale]/carrieres/[slug]/page";
import PagePostuler from "@/app/[locale]/carrieres/[slug]/postuler/page";
import { CorpsCarrieres2027 } from "@/app/[locale]/carrieres/_v2027/Corps";
import { buildOfferFaq } from "@/lib/careers/faq-offre";
import {
  PHRASE_VIVIER,
  SLUGS_OFFRES_OUVERTES,
  estOffreVivier,
  ligneRepartition,
  statutOffre,
} from "@/lib/careers/offre-ouverte";
import { buildJobPostingJsonLd } from "@/lib/seo/job-posting";

const PHRASE =
  "Vivier de candidatures : pas de poste à pourvoir immédiatement. Nous vous contactons dès qu'un besoin s'ouvre.";

function offre(over: Record<string, unknown> = {}): JobOffer {
  return {
    id: "o1",
    slug: "developpeur",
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
    screeningQuestions: null,
    salaryVisible: false,
    isCommission: false,
    perks: null,
    indexationTier: "tier_1_indexable",
    datePosted: new Date("2026-06-01T00:00:00Z"),
    publishedAt: new Date("2026-06-01T00:00:00Z"),
    updatedAt: new Date("2026-06-01T00:00:00Z"),
    validThrough: null,
    filledAt: null,
    ...over,
  } as unknown as JobOffer;
}

/** Texte rendu, entités et espaces insécables ramenées aux signes ordinaires. */
const texte = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/[\u00a0\u202f]/g, " ");

const params = { params: Promise.resolve({ locale: "fr", slug: "x" }) };

async function rendreFiche(o: JobOffer) {
  m.offre = o;
  const el = (await FicheOffre(params)) as ReactElement<{
    d: { jsonLd: Array<Record<string, unknown> | null> };
  }>;
  const corps = el.type as (p: unknown) => Promise<ReactElement>;
  const html = renderToStaticMarkup(await corps(el.props));
  const visible = texte(html.replace(/<script[\s\S]*?<\/script>/g, " "));
  return { visible, jsonLd: el.props.d.jsonLd };
}

async function rendrePostuler(o: JobOffer) {
  m.offre = o;
  return texte(renderToStaticMarkup(await PagePostuler(params)));
}

describe("statutOffre", () => {
  it.each([
    ["CDI", offre(), "vivier"],
    ["stage", offre({ employmentType: "INTERN" }), "vivier"],
    ["temps partiel", offre({ employmentType: "PART_TIME" }), "vivier"],
    ["CDI, « indépendant » dans le texte", offre({ slug: "formateur-ia-itinerant" }), "vivier"],
    ["CONTRACTOR en premier type", offre({ employmentType: "CONTRACTOR" }), "independant"],
    ["CONTRACTOR en second type", offre({ secondaryEmploymentType: "CONTRACTOR" }), "independant"],
    ["slug freelance", offre({ slug: "formateur-ia-freelance" }), "independant"],
  ])("%s → %s", (_cas, o, attendu) => {
    expect(statutOffre(o)).toBe(attendu);
    expect(estOffreVivier(o)).toBe(attendu === "vivier");
  });

  it("slug ouvert → ouverte (la liste réelle reste vide)", () => {
    expect(SLUGS_OFFRES_OUVERTES.size).toBe(0);
    const ouvertes = SLUGS_OFFRES_OUVERTES as Set<string>;
    ouvertes.add("developpeur");
    try {
      expect(statutOffre(offre())).toBe("ouverte");
    } finally {
      ouvertes.delete("developpeur");
    }
  });
});

describe("vivier : la même phrase partout", () => {
  it("la phrase est celle décidée", () => expect(PHRASE_VIVIER.fr).toBe(PHRASE));

  it("fiche : pastille, phrase avant le bouton, FAQ et JobPosting", async () => {
    const { visible, jsonLd } = await rendreFiche(offre());
    expect(visible).toContain("<span>Vivier de candidatures</span>");
    expect(visible).not.toContain("Recrutement permanent");
    expect(visible.indexOf(PHRASE)).toBeGreaterThan(-1);
    expect(visible.indexOf(PHRASE)).toBeLessThan(visible.indexOf('data-cta="career-apply-hero"'));
    expect(visible).toContain('data-cta="career-apply-hero"');
    expect(String(jsonLd[0]?.description).startsWith(`<p>${PHRASE}</p>`)).toBe(true);
    expect(jsonLd[0]?.title).toBe("Développeur");
    expect(String(jsonLd[0]?.validThrough)).toMatch(/^\d{4}-12-31T23:59:59\+01:00$/);
    // La page dit la même date que la balise.
    expect(visible).toContain(
      `candidatures jusqu’au 31 décembre ${String(jsonLd[0]?.validThrough).slice(0, 4)}`,
    );
    const faq = JSON.stringify(buildOfferFaq(offre(), "Développeur", true));
    expect(faq).toContain(PHRASE);
    expect(faq).not.toContain("Recrutement permanent");
    expect(
      JSON.stringify(buildOfferFaq(offre(), "Formateur", true, { intervenant: true })),
    ).toContain(PHRASE);
  });

  it("candidature : la phrase est avant le formulaire", async () => {
    const html = await rendrePostuler(offre());
    expect(html.indexOf(PHRASE)).toBeGreaterThan(-1);
    expect(html.indexOf(PHRASE)).toBeLessThan(html.indexOf('data-temoin="formulaire"'));
  });

  it("indépendant : phrase absente partout, JobPosting présent et inchangé", async () => {
    const o = offre({ employmentType: "CONTRACTOR" });
    const { visible, jsonLd } = await rendreFiche(o);
    expect(visible).not.toMatch(/vivier/i);
    expect(visible).toContain("<span>Recrutement permanent</span>");
    expect(jsonLd[0]?.["@type"]).toBe("JobPosting");
    expect(jsonLd[0]?.description).toBe("<p>Mission</p>");
    expect(buildJobPostingJsonLd(o)?.description).toBe("<p>Mission</p>");
    expect(JSON.stringify(buildOfferFaq(o, "Dev", true))).not.toMatch(/vivier/i);
    expect(await rendrePostuler(o)).not.toMatch(/vivier/i);
  });
});

describe("hub : compteurs calculés", () => {
  const vivier = (i: number) => offre({ id: `v${i}`, slug: `v${i}` });
  const indep = (i: number) => offre({ id: `i${i}`, slug: `i${i}`, employmentType: "CONTRACTOR" });

  it.each([
    [
      [vivier(1), vivier(2), indep(1), indep(2)],
      "2 en vivier de candidatures, 2 ouverts aux freelances et indépendants",
    ],
    [[vivier(1), indep(1)], "1 en vivier de candidatures, 1 ouvert aux freelances et indépendants"],
    [[vivier(1)], "1 en vivier de candidatures"],
    [[indep(1), indep(2)], "2 ouverts aux freelances et indépendants"],
    [[], ""],
  ])("ligne de répartition (%#)", (offres, attendu) => {
    expect(ligneRepartition(offres)).toBe(attendu);
  });

  it.each([
    [2, "métiers"],
    [1, "métier"],
  ])("en grand : %i %s, et une étiquette par carte en vivier seulement", async (n, mot) => {
    const offres = n === 2 ? [vivier(1), indep(1)] : [vivier(1)];
    const html = texte(
      renderToStaticMarkup(
        await CorpsCarrieres2027({
          toutes: offres,
          offres,
          filtres: {},
          villes: ["Lyon"],
          itemList: {},
        }),
      ),
    );
    expect(html).toContain(`<b>${n}</b><span>${mot}</span>`);
    expect(html).toContain(ligneRepartition(offres));
    expect(html).not.toMatch(/postes? ouverts?/);
    expect(html.match(/class="car-vivier"/g)).toHaveLength(1);
    expect(html).toContain("Les postes salariés sont en vivier de candidatures.");
  });

  it("zéro offre : ni nombre ni ligne", async () => {
    const html = texte(
      renderToStaticMarkup(
        await CorpsCarrieres2027({
          toutes: [],
          offres: [],
          filtres: {},
          villes: [],
          itemList: {},
        }),
      ),
    );
    expect(html).not.toContain('class="car-gros"');
    expect(html).not.toContain("car-repart");
  });
});
