// JobPosting JSON-LD (Google for Jobs) pour une offre d'emploi DB.
// Crée ex nihilo (le JobPosting de /devenir-commercial-ia, mono-lieu et à distance, est
// construit à part dans `job-posting-apporteur.ts` — non réutilisable ici).
// Gère : remote→TELECOMMUTE vs Place ; baseSalary ;
// validThrough (saisie, sinon fin de l'année suivante : `fin-annonce-affichee.ts`) ;
// garde-fou published & !filled.
import { BRAND_LOGO, ORGANIZATION_SAME_AS, SITE_URL } from "@/lib/seo";
import { buildOrganizationSameAs } from "@/lib/seo/wikidata-sameas";
import { sanitizeContentGenHtml } from "@/server/content-gen/shared/html-sanitizer";
import { careerImage } from "@/content/careers/careers-images";
import {
  applicantCountryLabel,
  normalizeApplicantCountries,
  salaryLabel,
} from "@/lib/careers/format";
import { PHRASE_VIVIER, estOffreVivier } from "@/lib/careers/offre-ouverte";
import { dateFinAfficheeIso } from "@/lib/seo/fin-annonce-affichee";
import { alerterOffreSansLieu } from "@/lib/seo/offres-sans-lieu";
import type { JobOffer } from "../../../prisma/generated/client";

// Aligné sur le nœud Organization canonique (`seo.ts` `#organization`) : même
// `@id` (résolution d'entité Google/LLM), même `name`, `logo` (affiché dans la
// fiche Google for Jobs) et `sameAs` autoritatif (profil externe réel, pas la home).
export const HIRING_ORG = {
  "@type": "Organization",
  "@id": `${SITE_URL}/#organization`,
  name: "Axion-IA.com",
  url: SITE_URL,
  // Vrai logo carré (`BRAND_LOGO`, 512×512), pas la bannière OpenGraph 1200×630
  // que Google for Jobs recadrait (audit SEO 2026-11-11, M3).
  logo: BRAND_LOGO.url,
  // Identique au layout (`seo.ts`) : même liste, même ordre, aucune dérive d'entité.
  sameAs: [...buildOrganizationSameAs(), ...ORGANIZATION_SAME_AS],
} as const;

/**
 * `applicantLocationRequirements` — pays depuis lesquels on accepte les
 * candidatures. Google for Jobs s'en sert pour filtrer les offres TELECOMMUTE
 * sur le pays du chercheur : sans ce champ (ou avec la seule France, l'ancien
 * comportement en dur), une mission 100 % à distance ouverte à la francophonie
 * n'apparaît jamais à un candidat qui cherche depuis Casablanca ou Dakar.
 *
 * Un seul pays → objet ; plusieurs → tableau (schema.org accepte les deux).
 * Aucun pays déclaré → France, pour ne rien changer aux offres existantes.
 */
function applicantLocationRequirements(
  offer: Pick<JobOffer, "applicantCountries">,
  isFr: boolean,
): Record<string, unknown> | Array<Record<string, unknown>> {
  const codes = normalizeApplicantCountries(offer.applicantCountries);
  if (codes.length === 0) return { "@type": "Country", name: "France" };
  const nodes = codes.map((code) => ({
    "@type": "Country",
    name: applicantCountryLabel(code, isFr),
    // `identifier` = code ISO 3166-1 alpha-2 : lève l'ambiguïté des noms
    // traduits pour Google et les moteurs de réponse.
    identifier: code,
  }));
  return nodes.length === 1 ? nodes[0]! : nodes;
}

/**
 * Construit le JobPosting d'une offre. Renvoie `null` si l'offre ne doit PAS
 * exposer de JobPosting (non publiée ou pourvue) — évite les offres fantômes
 * dans Google for Jobs.
 */
export function buildJobPostingJsonLd(
  offer: JobOffer,
  locale: "fr" | "en" = "fr",
  /**
   * L0c-1 (interrupteur `formateurs.formulaire_freelance`) : offre de
   * formateur indépendant — une mission, pas un contrat de travail. Absent ou
   * faux : les données d'avant, à l'identique.
   */
  options: {
    readonly formateurFreelance?: boolean;
    /** Horloge, pour la date de fin automatique (la page passe la sienne : même date que son texte). */
    readonly maintenant?: Date;
  } = {},
): Record<string, unknown> | null {
  // Décision de Will (29/12/2026) : Google Emploi est gardé. Toute offre publiée reste une
  // annonce, vivier et commission compris ; un vivier le dit en tête de `description`, comme sa
  // page. Freelances et indépendants exceptés. Seules les gardes ci-dessous coupent.
  // Garde-fou cohérent avec l'indexabilité : pas de JobPosting si non-publiée,
  // pourvue, noindex (tier≠1) ou expirée (sinon Google for Jobs indexe une offre
  // qu'on a voulu cacher/clôturer).
  if (offer.status !== "published" || offer.filledAt) return null;
  if (offer.indexationTier !== "tier_1_indexable") return null;
  // Une offre ne se ferme JAMAIS seule : elle reste active et indexée tant qu'elle n'est pas retirée
  // à la main (archive / pourvue). Seule une `validThrough` SAISIE en console, et passée, la clôt.
  // La date calculée (31/12 de l'année suivante) n'est qu'un affichage : jamais en base, jamais lue
  // pour clôturer (décision du 31/12/2026, elle remplace celle du 03/07/2026).
  const explicitValidThrough = offer.validThrough;
  if (explicitValidThrough && explicitValidThrough.getTime() < Date.now()) return null;

  const isFr = locale === "fr";
  const title = isFr ? offer.titleFr : offer.titleEn;
  // Description sanitizée (whitelist) — le composant JsonLd n'échappe pas </script>.
  const corps = sanitizeContentGenHtml(isFr ? offer.bodyFr : offer.bodyEn);
  const description = estOffreVivier(offer)
    ? `<p>${PHRASE_VIVIER[isFr ? "fr" : "en"]}</p>${corps}`
    : corps;
  const posted = offer.publishedAt ?? offer.datePosted;

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title,
    description,
    identifier: {
      "@type": "PropertyValue",
      name: "Axion-IA.com",
      value: offer.slug,
    },
    datePosted: posted.toISOString(),
    // Date saisie en console (prioritaire), sinon 31/12 de l'année suivante, 23:59:59 à Paris.
    validThrough: dateFinAfficheeIso(explicitValidThrough, options.maintenant ?? new Date()),
    // Tableau si un second type est déclaré (« CDI ou freelance ») — schema.org
    // l'accepte nativement et Google matche alors les DEUX filtres de contrat.
    employmentType: offer.secondaryEmploymentType
      ? [offer.employmentType, offer.secondaryEmploymentType]
      : offer.employmentType,
    hiringOrganization: HIRING_ORG,
    // Image de l'annonce (recommandée par Google for Jobs). URL absolue.
    image: careerImage(offer.slug).url,
    directApply: true,
    // `url` = page de l'ANNONCE (schema.org/JobPosting.url), pas le formulaire
    // `/postuler` : l'intention « postuler directement » reste portée par `directApply`.
    url: `${SITE_URL}/${locale}/carrieres/${offer.slug}`,
    industry: isFr
      ? "Intelligence artificielle · Services aux entreprises"
      : "Artificial intelligence · Business services",
  };

  // jobBenefits depuis les perks pilotés en console (si présents).
  // Mission freelance : pas d'avantages de salarié.
  if (!options.formateurFreelance && Array.isArray(offer.perks)) {
    const benefits = (offer.perks as Array<{ labelFr?: string; labelEn?: string }>)
      .map((p) => (isFr ? p.labelFr : p.labelEn) ?? p.labelFr ?? p.labelEn)
      .filter((x): x is string => Boolean(x));
    if (benefits.length > 0) jsonLd.jobBenefits = benefits.join(", ");
  }

  // Lieu : multi-villes (itinérant/territorial) → tableau de Place (Google for Jobs
  // affiche l'offre dans toutes ces villes, 1 seule annonce, zéro page dupliquée) ;
  // sinon remote → TELECOMMUTE ; sinon Place si ville ; sinon France.
  // Mission freelance (L0c-1) : aucune ville nommée (même lexique que la FAQ) —
  // le pays seul suffit à Google for Jobs ; le lieu se lit dans la description.
  const multiLocations =
    Array.isArray(offer.jobLocations) && !options.formateurFreelance
      ? (offer.jobLocations as Array<{ city?: string; region?: string }>).filter((l) => l.city)
      : [];
  if (multiLocations.length > 0) {
    jsonLd.jobLocation = multiLocations.map((l) => ({
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        addressLocality: l.city,
        ...(l.region ? { addressRegion: l.region } : {}),
        addressCountry: offer.country,
      },
    }));
  } else if (offer.workMode === "remote") {
    jsonLd.jobLocationType = "TELECOMMUTE";
    jsonLd.applicantLocationRequirements = applicantLocationRequirements(offer, isFr);
  } else if (offer.city && options.formateurFreelance) {
    jsonLd.jobLocation = {
      "@type": "Place",
      address: { "@type": "PostalAddress", addressCountry: offer.country },
    };
    if (offer.workMode === "hybrid") {
      jsonLd.jobLocationType = "TELECOMMUTE";
      jsonLd.applicantLocationRequirements = applicantLocationRequirements(offer, isFr);
    }
  } else if (offer.city) {
    // Jamais la seule ville du siège : le poste est ouvert dans le pays entier
    // (« France entière » côté texte visible) — un second lieu, le pays seul.
    jsonLd.jobLocation = [
      {
        "@type": "Place",
        address: {
          "@type": "PostalAddress",
          addressLocality: offer.city,
          ...(offer.region ? { addressRegion: offer.region } : {}),
          addressCountry: offer.country,
        },
      },
      {
        "@type": "Place",
        address: { "@type": "PostalAddress", addressCountry: offer.country },
      },
    ];
    // Hybride = présentiel + télétravail : signaler les DEUX à Google for Jobs
    // (Place ci-dessus + TELECOMMUTE), sinon Google ne remonte pas l'offre sur
    // les recherches « télétravail ».
    if (offer.workMode === "hybrid") {
      jsonLd.jobLocationType = "TELECOMMUTE";
      jsonLd.applicantLocationRequirements = applicantLocationRequirements(offer, isFr);
    }
  } else {
    // Aucun lieu exploitable (ni multi-villes, ni distance, ni ville) : on n'invente rien,
    // pas de JobPosting (P-dc-6). L'alerte n'est écrite que sous JSONLD_VALIDATEUR_ENABLED.
    alerterOffreSansLieu(offer);
    return null;
  }

  // Rémunération : baseSalary
  // (uniquement si fourchette renseignée ET affichée publiquement).
  if (options.formateurFreelance) {
    // Une mission confiée à un indépendant : CONTRACTOR seul, jamais de
    // salaire de base. Le tarif se lit dans la description de l'offre.
    jsonLd.employmentType = "CONTRACTOR";
  } else if (offer.isCommission) {
    // Offre à commission : pas de salaire de base ; le texte visible dit « Commission
    // déplafonnée » (`salaryLabel`), repris tel quel ici.
    // Vigilance (plan N § 1.2) : une offre à commission balisée peut sortir du rapport Google
    // (règle « affiliation/MLM ») sans erreur visible : surveiller la Search Console.
    jsonLd.incentiveCompensation = salaryLabel(offer, isFr);
  } else if (offer.salaryVisible && (offer.salaryMin != null || offer.salaryMax != null)) {
    jsonLd.baseSalary = {
      "@type": "MonetaryAmount",
      currency: offer.salaryCurrency,
      value: {
        "@type": "QuantitativeValue",
        ...(offer.salaryMin != null ? { minValue: offer.salaryMin } : {}),
        ...(offer.salaryMax != null ? { maxValue: offer.salaryMax } : {}),
        unitText: offer.salaryPeriod,
      },
    };
  }

  return jsonLd;
}

/** Nom du type schema.org, seul endroit où la chaîne est écrite (garde « plus d'offre d'emploi »). */
export const TYPE_JOB_POSTING = "JobPosting" as const;
