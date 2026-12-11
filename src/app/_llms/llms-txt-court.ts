// Construction du texte de /llms.txt, partagée par la route publique et l'écran de lecture de la console.
// Extrait de `src/app/llms.txt/route.ts` sans changer la sortie.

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
import { TOUR_PREFIX, TOUR_PUBLIC } from "@/features/tour-de-france/visibilite";
import { FOUNDER } from "@/lib/brand";
import { COORDONNEES_PUBLIQUES } from "@/lib/identite-legale-ssot";
import { EN_BREF_APPORTEURS } from "@/content/recrutement/en-bref-apporteurs";
import { SITE_URL } from "@/lib/seo";
// R7 (ordre de Williams du 08/11/2026) : aucun montant public hors Journée IA.
import { recollerMontantsMasques } from "@/lib/seo/montant-public-texte";
import { avisPublies } from "@/server/reviews/presence";
import { BlogLlmsIndisponibleError, articlesBlogPourLlms, sectionBlogLlms } from "@/app/_llms/blog";
import { ligneInfographiesLlms, pagesAvecInfographiesPourLlms } from "@/app/_llms/infographies";
import {
  MAX_COLLABORATEURS_LLMS_COURT,
  collaborateursPourLlms,
  hubsTypePourLlms,
  sectionCollaborateursLlms,
} from "@/app/_llms/collaborateurs";
import { videosPubliees } from "@/server/videos/lecture";
import { sectionVideosLlms } from "@/server/videos/llms";

export async function construireLlmsTxt(): Promise<{ texte: string; blogIndisponible: boolean }> {
  let blogIndisponible = false;
  const [videos, avisEnLigne, articlesBlog, pagesInfographies, collaborateurs, hubsType] =
    await Promise.all([
      videosPubliees(),
      avisPublies(),
      articlesBlogPourLlms({ strict: true }).catch((err: unknown) => {
        if (!(err instanceof BlogLlmsIndisponibleError)) throw err;
        blogIndisponible = true;
        return [];
      }),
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
  const sectionBlog = sectionBlogLlms(articlesBlog, SITE_URL, true);

  // La Journée IA : sa description (nœud Service), puis la garantie et la déduction, mot pour mot.
  const [journee, ...autourDeLaJournee] = offresLlms(SITE_URL, "journee");
  const lignesJournee = [
    ...(journee
      ? [
          `- [${journee.nom}](${journee.url}): ${journee.definition} ${ligneGarantieLlms()} ${remplacerJetons(DEDUCTION_JOURNEE_IA)}`,
          // Les conditions exactes de la garantie, puis la page des tarifs.
          ligneConditionsLlms(SITE_URL),
          ligneTarifsLlms(SITE_URL),
        ]
      : []),
    ...autourDeLaJournee.map((o) => `- [${o.nom}](${o.url}): ${o.definition}`),
  ].join("\n");

  // Avis clients : même règle que les pages /avis (404 tant qu'aucun avis n'est publié).
  // Annoncer /fr/avis et son flux sans avis publié, c'était envoyer les moteurs sur des 404.
  const ligneAvis = avisEnLigne
    ? `- [Avis clients](${SITE_URL}/fr/avis): chaque avis est déposé par un client puis contrôlé à la main avant publication ; les avis positifs comme négatifs sont publiés. Règles de contrôle : [Comment nous contrôlons les avis](${SITE_URL}/fr/avis/charte). Flux RSS : ${SITE_URL}/fr/avis/feed.xml.\n`
    : "";
  // Les cas concrets sont éteints (retrait du 2026-11-08) : la ligne ne revient qu'avec l'interrupteur.
  const ligneCasConcrets = CAS_CONCRETS_AFFICHES
    ? `- [Cas concrets](${SITE_URL}/fr/cas-concrets): exemples de missions.\n`
    : "";

  // Vidéos : la section et son plan du site n'existent que s'il y a des vidéos publiées.
  const videosListe = auFormatNorme(sectionVideosLlms(videos, SITE_URL));
  const sectionVideos =
    videosListe &&
    `${videosListe}- [Plan du site des vidéos](${SITE_URL}/sitemap-videos.xml): liste des vidéos publiées.\n`;

  // Tour France IA (2026-10-25 ; modèle « 5 journées offertes par ville, sur sélection, en
  // échange d'un podcast » le 2026-10-27) : ligne visible SEULEMENT quand la landing est ouverte
  // (`TOUR_PUBLIC`). Refermée, elle répond 404 : la citer ici l'exposerait. Son texte est celui
  // de `main`, inchangé, en attente de la décision du dirigeant ; elle est rangée en « Optional ».
  const sectionTour = TOUR_PUBLIC
    ? auFormatNorme(`- [Tour France IA](${SITE_URL}${TOUR_PREFIX}) — organisé par Axion-IA.com, fondé par Williams Jullin. Une journée offerte dans l'entreprise, de la TPE à l'ETI, tous secteurs : un audit de son activité, qui chiffre ce que l'IA peut lui apporter, puis une formation de 4 h de son équipe, en intra-entreprise et en présentiel, qui est l'une des mesures possibles au titre de l'article 4 de l'AI Act. Le Tour va de ville en ville : une ville s'ouvre dès 5 demandes, puis une semaine, une entreprise par jour. La journée est offerte aux 5 entreprises retenues par ville, en échange d'un podcast tourné chez elles ; la sélection se fait sur une visio de 30 minutes, sans engagement, puis un court questionnaire. Sinon, la même journée est proposée à un tarif Tour. Le vendredi soir, un dîner des dirigeants, facultatif et non compris dans la journée offerte. Conditions générales : ${SITE_URL}${TOUR_PREFIX}/conditions-generales. Aucun lien avec le Tour de France cycliste.
`)
    : "";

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
${ligneCasConcrets}${ligneAvis}
## Qui sommes-nous, contact

- [À propos](${SITE_URL}/fr/a-propos): Axion-IA.com, start-up française, et sa façon de travailler.
- [${FOUNDER.fullName}, fondateur et dirigeant](${ficheFondateurLlms(SITE_URL)}): fiche du fondateur. Profil LinkedIn : ${FOUNDER.linkedin}. Page LinkedIn de l’entreprise : ${COORDONNEES_PUBLIQUES.linkedinEntreprise}.
${ligneMentionsLegalesLlms(SITE_URL)}
- [Contact](${SITE_URL}/fr/contact): ${COORDONNEES_PUBLIQUES.contactEmail}.
- [Presse](${SITE_URL}/fr/presse): dossier de presse.
- [Accessibilité](${SITE_URL}/fr/accessibilite): ${ACCESSIBILITE_LLMS}

${sectionCollaborateurs}${sectionBlog}${sectionVideos}
## Optional

- [Version complète](${SITE_URL}/llms-full.txt): réponses développées, conditions de la garantie, glossaire, FAQ, galerie.
- [Comparaisons](${SITE_URL}/fr/comparaisons): Axion-IA.com face aux autres options.
${ligneObservatoireLlms(SITE_URL)}
${sectionTour}- [Devenir collaborateur Axion-IA.com](${SITE_URL}/fr/devenir-commercial-ia): ${EN_BREF_APPORTEURS}
- [Banque d’images](${SITE_URL}/fr/galerie): visuels Axion IA SAS sous licence CC BY 4.0, hors logos et images à droits réservés. Attribution : « Axion IA SAS, CC BY 4.0 ». Logo Axion-IA et images à droits réservés : tous droits réservés.
- [Plan du site](${SITE_URL}/sitemap-index.xml): tous les plans du site.
- [Plan de la base de connaissances](${SITE_URL}/sitemap-knowledge.xml): fiches publiées, datées.
- [Plan des images](${SITE_URL}/sitemaps/images-fr.xml): images du site, version française.
${ligneInfographiesLlms(pagesInfographies, SITE_URL)}${anglaisServi() ? `- [Plan des images, version anglaise](${SITE_URL}/sitemaps/images-en.xml): les images du site, version anglaise.\n` : ""}`;

  return { texte: recollerMontantsMasques(body), blogIndisponible };
}
