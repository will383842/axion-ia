import type { QuestionFaq } from "@/components/pages-2027/socle/Faq";
import { TRAITS_REGLES, type RegleAvis } from "./famille";

/** Questions du hub : mots du code actuel. Retirée : « partout en France » (rien ne prouve une telle répartition). */
export const FAQ_HUB: ReadonlyArray<QuestionFaq> = [
  {
    q: "Les avis clients Axion-IA.com sont-ils vérifiés ?",
    r: "Oui. Chaque avis est déposé via un formulaire, puis contrôlé manuellement par notre équipe (authenticité, cohérence) avant toute publication. Les avis reçus après une invitation liée à une vraie prestation portent un badge « Expérience vérifiée ». Les règles complètes sont sur la page « Comment nous contrôlons les avis ».",
  },
  {
    q: "Publiez-vous aussi les avis négatifs ?",
    r: "Oui. Nous publions les avis positifs comme négatifs. La modération sert à écarter les faux avis ou contenus illégaux, jamais à masquer une note basse. Les avis s'affichent du plus récent au plus ancien, sans tri sur la note.",
  },
  {
    q: "Comment est calculée la note globale ?",
    r: "La note globale est la moyenne des notes de tous les avis publiés, sur une échelle de 1 à 5. Elle n'est affichée qu'à compter de 5 avis publiés.",
  },
  {
    q: "Comment laisser un avis sur Axion-IA.com ?",
    r: "Rendez-vous sur la page « Déposer un avis », attribuez une note, décrivez votre expérience (contexte, résultats) et validez. Votre avis sera publié après vérification.",
  },
  {
    q: "Peut-on ajouter une photo à son avis client ?",
    r: "Oui, c'est optionnel : vous pouvez joindre un portrait ou un logo d'entreprise au moment du dépôt. Sans photo, un avatar de marque est généré automatiquement. Seules les données que vous consentez à publier sont affichées.",
  },
];

export const REGLES: ReadonlyArray<RegleAvis> = [
  {
    t: "Relu à la main",
    d: "Chaque avis est relu par notre équipe avant publication.",
    trait: TRAITS_REGLES.coche,
  },
  {
    t: "Négatifs publiés",
    d: "Une note basse n’est jamais une raison de refuser un avis.",
    trait: TRAITS_REGLES.etoile,
  },
  {
    t: "Du plus récent au plus ancien",
    d: "Aucun tri par note, aucun avis mis en avant pour sa note.",
    trait: TRAITS_REGLES.ordre,
  },
  {
    t: "Aucune contrepartie",
    d: "Ni remise, ni cadeau en échange d’un avis.",
    trait: TRAITS_REGLES.sansCadeau,
  },
];

export const ETAPES: ReadonlyArray<{ t: string; d: string }> = [
  {
    t: "Votre note et votre avis",
    d: "Une note sur 5, puis votre expérience : le contexte, les résultats.",
  },
  {
    t: "Vérification",
    d: "Notre équipe contrôle l’authenticité de chaque avis avant toute mise en ligne.",
  },
  {
    t: "Publication et réponse",
    d: "Une fois validé, votre avis est publié, et nous pouvons y répondre publiquement.",
  },
];

/** Bas du hub (plein ou vide). */
export const LIENS_HUB: ReadonlyArray<{ href: string; nom: string }> = [
  { href: "/fr/avis/charte", nom: "Comment nous contrôlons les avis" },
  { href: "/fr/avis/deposer", nom: "Déposer un avis" },
  { href: "/fr/journee-ia", nom: "La Journée IA" },
  { href: "/fr/contact", nom: "Contact" },
];
