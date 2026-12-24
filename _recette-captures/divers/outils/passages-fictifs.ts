/**
 * Passages FICTIFS pour voir « Ils parlent de nous ». Jamais dans `src/` : ce texte remplace la ligne
 * `export const PASSAGES … = [];` dans une COPIE du dépôt, hors de git (voir `copie-ils-parlent.sh`).
 */
import type { Passage } from "../../../src/content/ils-parlent-de-nous";

export const PASSAGES_FICTIFS: readonly Passage[] = [
  {
    id: "article-fictif",
    type: "presse",
    titre: "Un atelier d’essai pour les artisans : que faut-il en retenir ?",
    media: "Le Journal fictif",
    urlMedia: "https://journal-fictif.invalid",
    url: "https://journal-fictif.invalid/article",
    date: "2026-11-18",
    verifieLe: "2026-12-20",
    auteur: "Dominique Exemple",
    resume:
      "Résumé fictif : le journal imaginaire raconte une matinée d’atelier et ce que chaque artisan en a retenu.",
    citation: "Une courte citation inventée pour la recette.",
    capture: {
      src: "/recette-fictive/capture-titre.png",
      largeur: 1200,
      hauteur: 300,
      alt: "Capture du titre de l’article fictif, Le Journal fictif, 18 novembre 2026",
    },
  },
  {
    id: "article-fictif-sans-capture",
    type: "presse",
    titre: "Article fictif sans capture du titre",
    media: "Hebdo imaginaire",
    url: "https://hebdo-imaginaire.invalid/article",
    date: "2026-10-02",
    verifieLe: "2026-12-20",
    resume:
      "Résumé fictif d’un second article, pour voir une carte sans image à côté d’une carte avec image.",
    citation: "Une autre citation inventée.",
  },
  {
    id: "video-fictive",
    type: "videos",
    titre: "Entretien fictif : relire ses devis sans y passer la soirée",
    media: "Chaîne fictive",
    url: "https://chaine-fictive.invalid/video",
    date: "2026-12-01",
    verifieLe: "2026-12-20",
    auteur: "Camille Exemple",
    resume: "Résumé fictif d’un entretien imaginaire de douze minutes, découpé en moments clés.",
    duree: "PT12M40S",
    vignette: "/recette-fictive/vignette-video.png",
    slug: "entretien-fictif",
    momentsCles: [
      { titre: "Présentation de l’invité fictif", debut: 0, fin: 130 },
      { titre: "Le devis relu en direct", debut: 130, fin: 480 },
      { titre: "Questions du public", debut: 480, fin: 760 },
    ],
    transcription:
      "Transcription fictive. Bonjour, ceci est un texte d’essai pour voir le bloc déplié.",
    transcriptionAutorisee: true,
  },
  {
    id: "podcast-fictif",
    type: "podcasts",
    titre: "Épisode fictif sans vignette",
    media: "Podcast imaginaire",
    url: "https://podcast-imaginaire.invalid/episode",
    date: "2026-09-15",
    verifieLe: "2026-12-20",
    resume: "Résumé fictif d’un épisode imaginaire, pour voir une fiche de podcast sans vignette.",
    slug: "episode-fictif",
  },
  {
    id: "site-fictif",
    type: "sites",
    titre: "Mention fictive sur un blog",
    media: "Blog imaginaire",
    url: "https://blog-imaginaire.invalid/billet",
    date: "2026-08-20",
    verifieLe: "2026-12-20",
    resume: "Résumé fictif d’un billet de blog imaginaire qui mentionne un atelier d’essai.",
    citation: "Encore une citation inventée.",
    sponsorise: true,
  },
];
