// llms-full.txt — la version longue de `llms.txt`, pour l'agent ou l'outil qui veut tout lire en
// une fois (usage répandu, hors de la norme llmstxt.org elle-même).
//
// Refonte du 20/11/2026 (audit `geo/llms/AUDIT-ET-PLAN-LLMS-TXT.md`, § 3.3) : même en-tête que
// `llms.txt`, au caractère près, puis le détail de chaque section. En français seulement : la
// version anglaise du site est désactivée.
//
// 🔑 Ce fichier rend aussi des textes PARTAGÉS avec des pages du site (FAQ de `transversal.ts`,
// glossaire). Une entrée qui porte un mot ou un sujet hors de ce canal (`propreLlms`) est
// écartée d'ici, sans toucher à sa source : elle reste servie par sa page.

import { sansDateDeCreation } from "@/lib/identite-sans-date-creation";
import {
  ACCESSIBILITE_LLMS,
  auFormatNorme,
  enteteLlms,
  FACTURATION_LLMS,
  ficheFondateurLlms,
  ligneConditionsLlms,
  ligneGarantieLlms,
  ligneMentionsLegalesLlms,
  ligneTarifsLlms,
  parOuCommencerLlms,
  propreLlms,
} from "@/app/_llms/faits-communs";
import {
  ligneCartographieLlms,
  ligneObservatoireLlms,
  offresLlms,
  sectionGlossaireLlms,
  sectionPrestationsCompleteLlms,
  sectionQuestionsCompletesLlms,
} from "@/app/_llms/reference";
import { BRAS_DROIT_IA, NOM_COMPLET_BRAS_DROIT_IA } from "@/content/bras-droit-ia";
import { CASE_STUDIES } from "@/content/case-studies";
import {
  DEDUCTION_JOURNEE_IA,
  DELAI_DEMANDE_REMBOURSEMENT_JOURS,
  DELAI_REPONSE_REMBOURSEMENT_JOURS,
  DELAI_VIREMENT_REMBOURSEMENT_JOURS,
  MENTION_DECLARATION_OF,
  RAPPORT_COMPLET,
  remplacerJetons,
} from "@/content/journee-ia-commun";
import { CAS_CONCRETS_AFFICHES } from "@/content/preuves-sociales";
import { resoudreJetonsPublics } from "@/content/pricing-tokens";
import { QUESTIONS_REFERENCE } from "@/content/questions-reference";
import {
  APPORTEURS_QUESTIONS_LLMS,
  EN_BREF_APPORTEURS,
} from "@/content/recrutement/en-bref-apporteurs";
import { FAQ_GLOBAL } from "@/content/transversal";
import { FOUNDER } from "@/lib/brand";
import { COORDONNEES_PUBLIQUES } from "@/lib/identite-legale-ssot";
import { SITE_URL } from "@/lib/seo";
import { avisPublies } from "@/server/reviews/presence";
// R7 (ordre de Williams du 08/11/2026) : aucun montant public hors Journée IA.
import { recollerMontantsMasques } from "@/lib/seo/montant-public-texte";
import { ligneInfographiesLlms, pagesAvecInfographiesPourLlms } from "@/app/_llms/infographies";
import {
  BlogLlmsIndisponibleError,
  actualitesPourLlms,
  articlesBlogPourLlms,
  sectionActualitesLlms,
  sectionBlogLlms,
} from "@/app/_llms/blog";
import {
  rubriquesGaleriePourLlms,
  sectionRubriquesGalerieLlms,
} from "@/app/_llms/rubriques-galerie";
import { guideApporteursPourLlms, sectionGuideApporteursLlms } from "@/app/_llms/guide-apporteurs";
import { imagesPharesPourLlms, sectionImagesPharesLlms } from "@/app/_llms/images-phares";
import {
  collaborateursPourLlms,
  hubsTypePourLlms,
  sectionCollaborateursLlms,
} from "@/app/_llms/collaborateurs";
import { casPourLlms, sectionCasLlms } from "@/app/_llms/cas";
import { sectionSituationsLlms, situationsPourLlms } from "@/app/_llms/situations";
import {
  PAGES_PUBLICS_ET_SECTEURS,
  PAGES_REFERENCE_EN_BREF,
  lignesEnBrefLlms,
} from "@/app/_llms/pages-en-bref";
import { videosPubliees } from "@/server/videos/lecture";
import { sectionVideosLlms } from "@/server/videos/llms";

// 🔁 `nodejs` et non `edge` (lot W3 des vidéos, ADR 0070) : la section « Vidéos » lit la
// base (via `lecture.ts`, qui rend [] interrupteur éteint ou base factice du build). Jamais
// `force-static`. Rendu à la demande ; cache porté par `Cache-Control` (CDN).
export const runtime = "nodejs";
// 🔑 Rendu À LA DEMANDE (02/12/2026 : même défaut que `sitemap-blog.xml`). En ISR, la route est
// prérendue au build avec `DATABASE_URL=stub.invalid` : la section Blog y est vide et le fichier
// part dans l'image sans articles. Le cache est porté par `Cache-Control` (CDN), pas par Next.
// Panne de la base : lecture stricte des articles ; en cas d'échec la réponse part en `no-store`.
export const dynamic = "force-dynamic";

/**
 * Ce que la FAQ partagée affirme et que ce canal ne relaie pas, en plus de `propreLlms` :
 * chiffres de résultat, délais de réponse ou de livraison, noms de villes, qualificatifs sur
 * les intervenants. Aucun n'est prouvé par le code.
 */
const FAQ_HORS_CANAL =
  /%|\d\s?×|×\s?\d|\bROI\b|senior|constaté|\d+\s?h(?:eures)?\s(?:ouvrées|par (?:jour|semaine))|sous \d+\s?(?:h|heures|jours)\b|en \d+ (?:jours|semaines|mois)|\bParis\b|Lyon|Marseille|garanti|international|étranger/i;

/** Ce qui n'est pas une des cinq offres du guide : aucune question qui le présente. */
const HORS_OFFRES = /coaching|sites? (?:web|internet)|sites? vitrines?/i;

/** Compare deux questions sans tenir compte de la casse ni du dessin de l'apostrophe. */
const cleQuestion = (q: string) =>
  q.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim();

export async function GET() {
  let blogIndisponible = false;
  const articlesBlog = await articlesBlogPourLlms({ strict: true }).catch((err: unknown) => {
    if (!(err instanceof BlogLlmsIndisponibleError)) throw err;
    blogIndisponible = true;
    return [];
  });
  const sectionBlog =
    sectionBlogLlms(articlesBlog, SITE_URL) +
    sectionActualitesLlms(await actualitesPourLlms(), SITE_URL);
  // LLMS-1 : toutes les fiches indexables, éteint par défaut (`equipe.llms_collaborateurs`).
  const sectionCollaborateurs = sectionCollaborateursLlms(
    await collaborateursPourLlms(),
    SITE_URL,
    Infinity,
    // F2 : hubs par type indexables (N ≥ 2), sous `equipe.hubs_par_type` en plus.
    await hubsTypePourLlms(),
  );
  const ligneInfographies = ligneInfographiesLlms(await pagesAvecInfographiesPourLlms(), SITE_URL);
  const sectionInfographies = ligneInfographies ? `\n## Infographies\n\n${ligneInfographies}` : "";
  const [rubriquesGalerie, imagesPhares] = await Promise.all([
    rubriquesGaleriePourLlms(),
    imagesPharesPourLlms(),
  ]);
  const sectionVideos = auFormatNorme(sectionVideosLlms(await videosPubliees(), SITE_URL, true));
  const sectionSituations = sectionSituationsLlms(await situationsPourLlms(), SITE_URL);
  const sectionGuideApporteurs = sectionGuideApporteursLlms(
    await guideApporteursPourLlms(SITE_URL),
  );
  const sectionCas = sectionCasLlms(await casPourLlms(), SITE_URL);
  // Avis clients (M20) : même règle que les pages /avis (rien tant qu'aucun avis n'est publié).
  const sectionAvis = (await avisPublies())
    ? `## Avis clients\n\nChaque avis est déposé par un client, relu à la main par le fondateur avant publication ; les avis positifs comme négatifs sont publiés, du plus récent au plus ancien, sans tri sur la note. Tous les avis : ${SITE_URL}/fr/avis. Règles de contrôle : ${SITE_URL}/fr/avis/charte. Flux RSS : ${SITE_URL}/fr/avis/feed.xml.\n\n`
    : "";

  // `FAQ_GLOBAL` et `CASE_STUDIES` sont de la PROSE STOCKÉE : leurs montants sont écrits en
  // jetons `{{price:…}}`, résolus au rendu depuis `pricing.ts` (cf. `pricing-tokens.ts`).
  const renderFr = (s: string) => resoudreJetonsPublics(s);

  // La FAQ partagée (`transversal.ts`) : ses RÉPONSES ne sont plus recopiées ici. Elles portent
  // des affirmations que le code ne prouve pas (chiffres de résultat, délais, frais), et les
  // corriger relève de leur source, pas de ce fichier. On liste donc les questions, chacune avec
  // le lien de sa page ; sont écartées celles dont la question ou la réponse est hors canal, et
  // celles qui doublonnent une question de référence (servie plus haut).
  const questionsDeReference = new Set(
    Object.values(QUESTIONS_REFERENCE).map((q) => cleQuestion(q.question)),
  );
  const faqBlock = FAQ_GLOBAL.filter((f) => {
    const texte = renderFr(`${f.fr.question} ${f.fr.answer}`);
    return (
      propreLlms(texte) &&
      !FAQ_HORS_CANAL.test(texte) &&
      !HORS_OFFRES.test(f.fr.question) &&
      !questionsDeReference.has(cleQuestion(f.fr.question))
    );
  })
    .map((f) => `- [${renderFr(f.fr.question)}](${SITE_URL}/fr/faq/${f.id})`)
    .join("\n");

  const caseBlock = (CAS_CONCRETS_AFFICHES ? CASE_STUDIES : [])
    .map(
      (c) =>
        `### ${renderFr(c.fr.title)} (${c.industry}, ${c.size})\n\n${renderFr(c.fr.excerpt)} · Métrique : ${c.metric}.`,
    )
    .join("\n\n");

  const [journee, ...autourDeLaJournee] = offresLlms(SITE_URL, "journee");
  const sectionJournee = [
    "## La Journée IA, offre phare",
    "",
    ...(journee
      ? [
          journee.definition,
          "",
          RAPPORT_COMPLET,
          "",
          ligneGarantieLlms(),
          "",
          `Demande écrite sous ${DELAI_DEMANDE_REMBOURSEMENT_JOURS} jours après la remise du rapport ; réponse écrite sous ${DELAI_REPONSE_REMBOURSEMENT_JOURS} jours ; virement sous ${DELAI_VIREMENT_REMBOURSEMENT_JOURS} jours après l’acceptation. Une seule fois par entreprise ou par groupe. Conditions complètes : ${SITE_URL}/fr/conditions-generales (article 47.10).`,
          "",
          remplacerJetons(DEDUCTION_JOURNEE_IA),
          "",
          `Page : ${journee.url}`,
          "",
          ligneConditionsLlms(SITE_URL),
          ligneTarifsLlms(SITE_URL),
          ligneCartographieLlms(SITE_URL),
        ]
      : []),
    ...autourDeLaJournee.flatMap((o) => [
      "",
      `### ${o.nom}`,
      "",
      o.definition,
      "",
      `Page : ${o.url}`,
    ]),
    "",
    `## ${NOM_COMPLET_BRAS_DROIT_IA}`,
    "",
    BRAS_DROIT_IA.paragraphe,
  ].join("\n");

  // Pages 2027 en ligne : une ligne par page, texte du bloc « En bref » de la page.
  const lignesEnBref = lignesEnBrefLlms(
    [...PAGES_PUBLICS_ET_SECTEURS, ...PAGES_REFERENCE_EN_BREF],
    SITE_URL,
  );
  const sectionEnBref =
    lignesEnBref.length > 0
      ? `## Publics, secteurs et pages de référence\n\n${lignesEnBref.join("\n")}\n\n`
      : "";

  const body = `${enteteLlms(SITE_URL)}

${parOuCommencerLlms(SITE_URL)}

${sectionJournee}

${sectionPrestationsCompleteLlms(SITE_URL)}

${sectionQuestionsCompletesLlms(SITE_URL)}

${sectionGlossaireLlms(SITE_URL)}

${sectionEnBref}## FAQ

Les questions fréquentes des dirigeants et de leurs équipes, chacune sur sa page. Toutes les questions : ${SITE_URL}/fr/faq

${faqBlock}

${CAS_CONCRETS_AFFICHES ? `## Cas concrets\n\n${caseBlock}\n\n` : ""}${sectionSituations}${sectionCas}${sectionAvis}## Qui sommes-nous, contact

Axion-IA.com est ${sansDateDeCreation() ? `dirigée par ${FOUNDER.fullName}` : `une entreprise française fondée par ${FOUNDER.fullName}, son dirigeant`} ; ses collaborateurs interviennent dans les locaux des entreprises.

- [À propos](${SITE_URL}/fr/a-propos): Axion-IA.com, sa fondation et sa façon de travailler.
- [${FOUNDER.fullName}, fondateur et dirigeant](${ficheFondateurLlms(SITE_URL)}): fiche du fondateur. Profil LinkedIn : ${FOUNDER.linkedin}. Page LinkedIn de l’entreprise : ${COORDONNEES_PUBLIQUES.linkedinEntreprise}.
${ligneMentionsLegalesLlms(SITE_URL)}
- [Contact](${SITE_URL}/fr/contact): ${COORDONNEES_PUBLIQUES.contactEmail}.
- [Presse](${SITE_URL}/fr/presse): dossier de presse et contact dédié.
- [Accessibilité](${SITE_URL}/fr/accessibilite): ${ACCESSIBILITE_LLMS}

${FACTURATION_LLMS}

Organisme de formation : ${MENTION_DECLARATION_OF}

${sectionCollaborateurs}## Actualités IA

Axion-IA.com publie une veille sur l’IA pour les dirigeants : chaque article est daté, et sa date fait foi. Aucune cadence de publication n’est promise.

- [Actualités IA](${SITE_URL}/fr/actualites): tous les articles.
- [Flux RSS des actualités](${SITE_URL}/fr/actualites/feed.xml): les derniers articles.
- Version texte des articles indexables seulement : ${SITE_URL}/api/markdown/actualites/{slug} (404 pour une page non indexée)

${sectionRubriquesGalerieLlms(rubriquesGalerie, SITE_URL)}${sectionImagesPharesLlms(imagesPhares, SITE_URL)}## Rejoindre l'équipe Axion-IA.com

${EN_BREF_APPORTEURS}

${APPORTEURS_QUESTIONS_LLMS.map((q) => `**${q.question}** ${q.reponse}`).join("\n\n")}

Pages : ${SITE_URL}/fr/devenir-commercial-ia · dossier de 3 minutes : ${SITE_URL}/fr/devenir-commercial-ia/candidature

${sectionGuideApporteurs}${sectionBlog}${sectionVideos}
## Versions texte (Markdown)

Les pages indexables de ces rubriques existent aussi en texte brut ; remplacer {slug} par la fin de l’adresse de la page (404 pour une page non indexée).

${["blog", "actualites", "guides", "centre-aide", "faq", "glossaire", "connaissances"]
  .map((type) => `- Version texte, /fr/${type}/{slug} : ${SITE_URL}/api/markdown/${type}/{slug}`)
  .join("\n")}

## Observatoire

${ligneObservatoireLlms(SITE_URL)}
${sectionInfographies}`;

  return new Response(recollerMontantsMasques(body), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      // Base muette : liste d'articles incomplète → jamais mise en cache (ni CDN ni navigateur).
      "Cache-Control": blogIndisponible
        ? "no-store"
        : "public, max-age=3600, stale-while-revalidate=86400, stale-if-error=604800",
      // Lisible par tous, mais sans intérêt dans les résultats de recherche.
      "X-Robots-Tag": "noindex",
    },
  });
}
