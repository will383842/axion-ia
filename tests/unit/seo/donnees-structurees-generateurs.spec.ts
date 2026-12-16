// @vitest-environment node
/**
 * Lot 17 — le JSON-LD produit par les VRAIS générateurs du site passe le validateur maison.
 *
 * Un exemplaire par type du plan : BreadcrumbList, FAQPage, Course, JobPosting, VideoObject,
 * Organization, LocalBusiness (+ WebPage et Service, présents sur toutes les pages du budget).
 * Aucun générateur d'`Event` n'existe dans le code : voir le `it.todo` en fin de fichier.
 * Les règles elles-mêmes sont éprouvées sur des cas faux dans `donnees-structurees-regles.spec.ts`.
 */
import { describe, expect, it, vi } from "vitest";

// Ces tests portent sur la FORME du JobPosting : on le suppose émis pour une offre
// ouverte. La règle « un vivier n'émet aucun JobPosting » est dans offre-vivier.spec.ts.
vi.mock("@/lib/careers/offre-ouverte", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/careers/offre-ouverte")>()),
  estOffreExplicitementOuverte: () => true,
  estOffreVivier: () => false,
}));
import {
  buildBreadcrumbJsonLd,
  buildCourseJsonLd,
  buildFaqJsonLd,
  buildLocalBusinessJsonLd,
  buildOrganizationJsonLd,
  buildWebPageJsonLd,
} from "@/lib/seo";
import { buildJobPostingJsonLd } from "@/lib/seo/job-posting";
import { buildApporteurJobPostingJsonLd } from "@/lib/seo/job-posting-apporteur";
import { buildVideoPageJsonLd } from "@/lib/seo/video-jsonld";
import { orgAggregateJsonLd } from "@/server/reviews/jsonld";
import type { VideoPubliee } from "@/server/videos/lecture";
import { aplatir, typesDe, validerJsonLd } from "./_utils/jsonld-regles";

const SITE = "https://axion-ia.com";

const video = (): VideoPubliee => {
  const base = "/medias/videos/ma-video/v3";
  const f = (chemin: string, type: string) => ({ chemin: `${base}/${chemin}`, type, octets: 1 });
  return {
    slug: "ma-video",
    version: 3,
    theme: "automatisation",
    titre: "Automatiser ses relances clients en quelques minutes",
    description:
      "Une description de la vidéo qui fait plus de quatre-vingts caractères pour être honnête.",
    resume: "r".repeat(400),
    aRetenir: ["a", "b", "c"],
    questions: [],
    chapitres: [
      { titre: "Pourquoi relancer", debutSecondes: 0 },
      { titre: "Automatiser sans perdre le ton", debutSecondes: 42 },
    ],
    fichiers: {
      video: f("video-1080p.mp4", "video/mp4"),
      affiche169: f("affiche-16x9.avif", "image/avif"),
      vignette43: f("vignette-4x3.avif", "image/avif"),
      vignette11: f("vignette-1x1.avif", "image/avif"),
      sousTitres: f("sous-titres.fr.vtt", "text/vtt"),
    },
    transcription: null,
    dureeSecondes: 184,
    serie: null,
    lien: { type: "service", chemin: "/fr/implementation" },
    iaVoixGeneree: false,
    iaDoubleNumerique: false,
    williamsALImage: false,
    publieeLe: new Date("2026-11-02T09:00:00Z"),
    modifieeLe: new Date("2026-11-05T09:00:00Z"),
  } as VideoPubliee;
};

const offre = (over: Record<string, unknown> = {}) =>
  ({
    id: "00000000-0000-0000-0000-000000000001",
    slug: "dev-fullstack-lyon",
    status: "published",
    titleFr: "Développeur Fullstack",
    titleEn: "Fullstack Developer",
    summaryFr: "Résumé",
    summaryEn: "Summary",
    bodyFr: "<p>Mission</p>",
    bodyTextFr: "Mission",
    bodyEn: "<p>Mission</p>",
    bodyTextEn: "Mission",
    employmentType: "FULL_TIME",
    secondaryEmploymentType: null,
    workMode: "on_site",
    city: "Lyon",
    region: "Auvergne-Rhône-Alpes",
    country: "FR",
    applicantCountries: [],
    salaryVisible: false,
    isCommission: false,
    indexationTier: "tier_1_indexable",
    datePosted: new Date("2026-06-01T00:00:00.000Z"),
    validThrough: null,
    publishedAt: new Date("2026-06-01T00:00:00.000Z"),
    filledAt: null,
    createdAt: new Date("2026-06-01T00:00:00.000Z"),
    updatedAt: new Date("2026-06-01T00:00:00.000Z"),
    ...over,
  }) as unknown as Parameters<typeof buildJobPostingJsonLd>[0];

const ITEMS = [
  { name: "Accueil", href: "/" },
  { name: "Audit", href: "/audit" },
  { name: "Flash", href: "/audit/flash" },
];

const CAS: ReadonlyArray<{ type: string; doc: () => unknown }> = [
  { type: "BreadcrumbList", doc: () => buildBreadcrumbJsonLd({ locale: "fr", items: ITEMS }) },
  {
    type: "FAQPage",
    doc: () =>
      buildFaqJsonLd({
        items: [
          { question: "Combien de temps dure l'audit ?", answer: "Une demi-journée sur place." },
          { question: "Qui intervient ?", answer: "Un consultant IA, pas un stagiaire." },
        ],
      }),
  },
  {
    type: "Course",
    doc: () =>
      buildCourseJsonLd({
        locale: "fr",
        path: "/formations/ia-pour-dirigeants",
        name: "IA pour dirigeants",
        description: "Une journée pour décider quoi automatiser, avec des cas de PME.",
      }),
  },
  { type: "JobPosting", doc: () => buildJobPostingJsonLd(offre()) },
  { type: "JobPosting", doc: () => buildApporteurJobPostingJsonLd("fr") },
  { type: "VideoObject", doc: () => buildVideoPageJsonLd(video(), { siteUrl: SITE }) },
  { type: "Organization", doc: () => buildOrganizationJsonLd({ locale: "fr" }) },
  {
    type: "ProfessionalService",
    doc: () =>
      buildLocalBusinessJsonLd({
        locale: "fr",
        path: "/implantations/auvergne-rhone-alpes/lyon",
        name: "Cabinet IA opérationnel à Lyon",
        description: "Axion-IA intervient chez les dirigeants de PME de la métropole de Lyon.",
        areaServed: { type: "City", name: "Lyon" },
      }),
  },
  {
    type: "WebPage",
    doc: () =>
      buildWebPageJsonLd({
        locale: "fr",
        path: "/audit",
        name: "Audit IA",
        description: "Un audit pour savoir où l'IA vous fait gagner du temps.",
      } as Parameters<typeof buildWebPageJsonLd>[0]),
  },
];

describe("JSON-LD des vrais générateurs : conforme au validateur maison", () => {
  it.each(CAS.map((c, i) => [`${c.type} #${i + 1}`, c] as const))("%s", (_n, cas) => {
    const doc = cas.doc();
    expect(doc, "le générateur ne rend rien").toBeTruthy();
    expect(aplatir(doc).flatMap(typesDe), `type ${cas.type} absent du JSON-LD produit`).toContain(
      cas.type,
    );
    expect(validerJsonLd(doc)).toEqual([]);
  });

  it("le JSON-LD Organization du layout ne porte ni AggregateRating ni Review", () => {
    const orga = aplatir(buildOrganizationJsonLd({ locale: "fr" })).filter((n) =>
      typesDe(n).some((t) => t === "Organization" || t === "ProfessionalService"),
    );
    expect(orga.length).toBeGreaterThan(0);
    for (const n of orga) {
      expect(n.aggregateRating).toBeUndefined();
      expect(n.review).toBeUndefined();
    }
  });

  // ⚠️ DÉFAUT RÉEL TROUVÉ (à corriger hors de ce lot, qui ne touche pas au code produit) :
  // `orgAggregateJsonLd` (src/server/reviews/jsonld.ts) émet une `Organization` portant un
  // `aggregateRating` sur Axion-IA elle-même, pour le hub /avis. Google n'admet pas ces
  // étoiles (avis auto-référencés). Le test ci-dessous décrit l'état voulu ; le cas connu est
  // isolé ici pour que le reste de la suite reste vert.
  describe("défauts connus du code existant (liste d'exceptions)", () => {
    it("orgAggregateJsonLd : le défaut est bien celui que le validateur détecte", () => {
      const doc = orgAggregateJsonLd({ ratingValue: 4.9, reviewCount: 25, bestRating: 5 } as never);
      expect(doc).not.toBeNull();
      expect(validerJsonLd(doc).join(" ")).toMatch(
        /« aggregateRating » portant sur l'organisation/,
      );
    });
    it.todo(
      "orgAggregateJsonLd ne doit plus émettre d'aggregateRating sur Organization (hub /avis)",
    );
  });

  it.todo("Event : aucun générateur dans le code ; ajouter le test dès qu'un Event est émis");
});
