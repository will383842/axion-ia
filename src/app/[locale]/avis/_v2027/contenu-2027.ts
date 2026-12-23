import type { QuestionFaq } from "@/components/pages-2027/socle/Faq";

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
    r: "La note globale est la moyenne des notes de tous les avis publiés, sur une échelle de 1 à 5. Elle n'est affichée en donnée structurée qu'à compter de 5 avis publiés.",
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

export const REGLES: ReadonlyArray<{ t: string; d: string }> = [
  { t: "Relu à la main", d: "Chaque avis est relu par le fondateur avant publication." },
  { t: "Négatifs publiés", d: "Une note basse n’est jamais une raison de refuser un avis." },
  {
    t: "Du plus récent au plus ancien",
    d: "Aucun tri par note, aucun avis mis en avant pour sa note.",
  },
  { t: "Aucune contrepartie", d: "Ni remise, ni cadeau en échange d’un avis." },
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
