// Construction du texte de /llms.txt, partagée par la route publique et l'écran de lecture de la console.
// Extrait de `src/app/llms.txt/route.ts` sans changer la sortie.

import { sansDateDeCreation } from "@/lib/identite-sans-date-creation";
import {
  ACCESSIBILITE_LLMS,
  anglaisServi,
  auFormatNorme,
  enteteLlms,
  ficheFondateurLlms,
  ligneConditionsLlms,
  ligneGarantieLlms,
  ligneMentionsLegalesLlms,
  ligneTarifsLlms,
  parOuCommencerLlms,
} from "@/app/_llms/faits-communs";
import {
  ligneCartographieLlms,
  ligneGlossaireLlms,
  ligneObservatoireLlms,
  offresLlms,
  sectionPrestationsLlms,
  sectionQuestionsCourtesLlms,
} from "@/app/_llms/reference";
import { AI_ACT_NAV } from "@/components/nav/prestations-nav";
import { GUIDE_IA_PAGES } from "@/content/guide-ia";
import { DEDUCTION_JOURNEE_IA, remplacerJetons } from "@/content/journee-ia-commun";
import { CAS_CONCRETS_AFFICHES } from "@/content/preuves-sociales";
import { FOUNDER } from "@/lib/brand";
import { casConcretsAllumes } from "@/lib/cas-concrets/cle";
import { COORDONNEES_PUBLIQUES } from "@/lib/identite-legale-ssot";
import { guideApporteursPourLlms, ligneGuideApporteursLlms } from "@/app/_llms/guide-apporteurs";
import { EN_BREF_APPORTEURS } from "@/content/recrutement/en-bref-apporteurs";
import { SITE_URL } from "@/lib/seo";
// R7 (ordre de Williams du 08/11/2026) : aucun montant public hors Journée IA.
import { recollerMontantsMasques } from "@/lib/seo/montant-public-texte";
import { avisPublies } from "@/server/reviews/presence";
import {
  BlogLlmsIndisponibleError,
  actualitesPourLlms,
  articlesBlogPourLlms,
  sectionActualitesLlms,
  sectionBlogLlms,
} from "@/app/_llms/blog";
import { ligneInfographiesLlms, pagesAvecInfographiesPourLlms } from "@/app/_llms/infographies";
import {
  MAX_COLLABORATEURS_LLMS_COURT,
  collaborateursPourLlms,
  hubsTypePourLlms,
  sectionCollaborateursLlms,
} from "@/app/_llms/collaborateurs";
import { casPourLlms, mentionCasLlms } from "@/app/_llms/cas";
import { mentionSituationsLlms, situationsPourLlms } from "@/app/_llms/situations";
import { videosPubliees } from "@/server/videos/lecture";
import { PHRASE_LLMS } from "@/app/[locale]/affiches-ia/_v2027/contenu-2027";
import { AFFICHES_IA_OUVERTE } from "@/content/affiches";
import {
  PAGE_AFFICHES_EN_BREF,
  PAGE_CATALOGUE_EN_BREF,
  PAGES_PUBLICS_ET_SECTEURS,
  lignesEnBrefLlms,
} from "@/app/_llms/pages-en-bref";
import { sectionVideosLlms } from "@/server/videos/llms";

export async function construireLlmsTxt(): Promise<{ texte: string; blogIndisponible: boolean }> {
  let blogIndisponible = false;
  const [
    videos,
    avisEnLigne,
    articlesBlog,
    actualites,
    pagesInfographies,
    collaborateurs,
    hubsType,
  ] = await Promise.all([
    videosPubliees(),
    avisPublies(),
    articlesBlogPourLlms({ strict: true }).catch((err: unknown) => {
      if (!(err instanceof BlogLlmsIndisponibleError)) throw err;
      blogIndisponible = true;
      return [];
    }),
    actualitesPourLlms(),
    pagesAvecInfographiesPourLlms(),
    collaborateursPourLlms(),
    hubsTypePourLlms(),
  ]);
  const sectionCollaborateurs = sectionCollaborateursLlms(
    collaborateurs,
    SITE_URL,
    MAX_COLLABORATEURS_LLMS_COURT,
    hubsType,
  );
  const sectionBlog =
    sectionBlogLlms(articlesBlog, SITE_URL, true) +
    sectionActualitesLlms(actualites, SITE_URL, true);

  // La Journée IA : sa description (nœud Service), puis la garantie et la déduction, mot pour mot.
  const [journee, ...autourDeLaJournee] = offresLlms(SITE_URL, "journee");
  const lignesJournee = [
    ...(journee
      ? [
          `- [${journee.nom}](${journee.url}): ${journee.definition} ${ligneGarantieLlms()} ${remplacerJetons(DEDUCTION_JOURNEE_IA)}`,
          // Les conditions exactes de la garantie, puis la page des tarifs.
          ligneConditionsLlms(SITE_URL),
          ligneTarifsLlms(SITE_URL),
          ligneCartographieLlms(SITE_URL),
        ]
      : []),
    ...autourDeLaJournee.map((o) => `- [${o.nom}](${o.url}): ${o.definition}`),
  ].join("\n");

  const ligneGuideApporteurs = ligneGuideApporteursLlms(
    await guideApporteursPourLlms(SITE_URL),
    SITE_URL,
  );

  // Avis clients : même règle que les pages /avis (404 tant qu'aucun avis n'est publié).
  // Annoncer /fr/avis et son flux sans avis publié, c'était envoyer les moteurs sur des 404.
  const ligneAvis = avisEnLigne
    ? `- [Avis clients](${SITE_URL}/fr/avis): chaque avis est déposé par un client puis contrôlé à la main avant publication ; les avis positifs comme négatifs sont publiés. Règles de contrôle : [Comment nous contrôlons les avis](${SITE_URL}/fr/avis/charte). Flux RSS : ${SITE_URL}/fr/avis/feed.xml.\n`
    : "";
  // Les ANCIENS cas restent éteints (retrait du 2026-11-08). La ligne suit aussi la clé du hub 2027, dont les pages
  // sont des exemples types : ne jamais les annoncer comme des missions réalisées.
  // Les pages de situation y sont comptées ; leur liste est dans `/llms-full.txt` (ce fichier-ci est plafonné).
  const ligneCasConcrets =
    CAS_CONCRETS_AFFICHES || casConcretsAllumes()
      ? `- [Cas concrets](${SITE_URL}/fr/cas-concrets): exemples types de tâches préparées par l'IA, non tirés de clients réels.${mentionSituationsLlms(await situationsPourLlms())}${mentionCasLlms(await casPourLlms())}\n`
      : "";

  // Le catalogue et les affiches, seulement quand ils sont ouverts.
  const ligneCatalogue = lignesEnBrefLlms(
    [
      PAGE_CATALOGUE_EN_BREF,
      ...(AFFICHES_IA_OUVERTE ? [{ ...PAGE_AFFICHES_EN_BREF, enBref: PHRASE_LLMS }] : []),
    ],
    SITE_URL,
  )
    .map((l) => `${l}\n`)
    .join("");

  // L'index des secteurs ; les autres pages « En bref » sont dans `/llms-full.txt` (fichier plafonné).
  const ligneSecteurs = lignesEnBrefLlms(
    PAGES_PUBLICS_ET_SECTEURS.filter((p) => p.cle === "secteurs"),
    SITE_URL,
  )
    .map((l) => `${l}\n`)
    .join("");

  // Vidéos : la section et son plan du site n'existent que s'il y a des vidéos publiées.
  const videosListe = auFormatNorme(sectionVideosLlms(videos, SITE_URL));
  const sectionVideos =
    videosListe &&
    `${videosListe}- [Plan du site des vidéos](${SITE_URL}/sitemap-videos.xml): liste des vidéos publiées.\n`;

  const body = `${enteteLlms(SITE_URL)}

${parOuCommencerLlms(SITE_URL)}

## La Journée IA, offre phare

${lignesJournee}

${sectionPrestationsLlms(SITE_URL)}

${sectionQuestionsCourtesLlms(SITE_URL)}

## Ressources de référence

${ligneGlossaireLlms(SITE_URL)}
- [${AI_ACT_NAV.labelFr}](${SITE_URL}/fr${AI_ACT_NAV.href}): ${AI_ACT_NAV.descriptionFr}
- [FAQ](${SITE_URL}/fr/faq): questions fréquentes des dirigeants et de leurs équipes.
- [Base de connaissances](${SITE_URL}/fr/connaissances): fiches sourcées.
- [Guide IA entreprise 2026](${SITE_URL}/fr/guide-ia): guide PDF gratuit de ${GUIDE_IA_PAGES} pages : usages, coûts, données, AI Act, retour sur investissement.
- [Actualités IA](${SITE_URL}/fr/actualites): veille pour les dirigeants. Version texte (articles indexables seulement) : ${SITE_URL}/api/markdown/actualites/{slug}.
${ligneCatalogue}${ligneSecteurs}${ligneCasConcrets}${ligneAvis}
## Qui sommes-nous, contact

- [À propos](${SITE_URL}/fr/a-propos): Axion-IA.com, ${sansDateDeCreation() ? "son équipe" : "entreprise française,"} et sa façon de travailler.
- [${FOUNDER.fullName}, fondateur et dirigeant](${ficheFondateurLlms(SITE_URL)}): fiche du fondateur. Profil LinkedIn : ${FOUNDER.linkedin}. Page LinkedIn de l’entreprise : ${COORDONNEES_PUBLIQUES.linkedinEntreprise}.
${ligneMentionsLegalesLlms(SITE_URL)}
- [Contact](${SITE_URL}/fr/contact): ${COORDONNEES_PUBLIQUES.contactEmail}.
- [Presse](${SITE_URL}/fr/presse): dossier de presse.
- [Accessibilité](${SITE_URL}/fr/accessibilite): ${ACCESSIBILITE_LLMS}

${sectionCollaborateurs}${sectionBlog}${sectionVideos}
## Optional

- [Version complète](${SITE_URL}/llms-full.txt): réponses développées, conditions de la garantie, glossaire, FAQ, galerie, versions texte (Markdown).
- [Comparaisons](${SITE_URL}/fr/comparaisons): Axion-IA.com face aux autres options.
${ligneObservatoireLlms(SITE_URL)}
- [Rejoindre l'équipe Axion-IA.com](${SITE_URL}/fr/devenir-commercial-ia): ${EN_BREF_APPORTEURS}
${ligneGuideApporteurs}- [Banque d’images](${SITE_URL}/fr/galerie): visuels Axion IA SAS sous licence CC BY 4.0, hors logos et images à droits réservés ; les images faites par IA n'annoncent aucune licence. Attribution : « Axion-IA.com, CC BY 4.0 ». Logo Axion-IA.com : tous droits réservés, usage de presse et de citation autorisé.
- [Plan du site](${SITE_URL}/sitemap-index.xml): tous les plans du site.
- [Plan de la base de connaissances](${SITE_URL}/sitemap-knowledge.xml): fiches publiées, datées.
- [Plan des images](${SITE_URL}/sitemaps/images-fr.xml): images du site, version française.
${ligneInfographiesLlms(pagesInfographies, SITE_URL)}${anglaisServi() ? `- [Plan des images, version anglaise](${SITE_URL}/sitemaps/images-en.xml): les images du site, version anglaise.\n` : ""}`;

  return { texte: recollerMontantsMasques(body), blogIndisponible };
}
