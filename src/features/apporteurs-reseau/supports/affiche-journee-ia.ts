// L'AFFICHE A4 de la Journée IA, version APPORTEUR (décision de Will, 10/12/2026) : elle REMPLACE toute autre fiche
// Journée IA. Module PUR (aucune base, aucun rendu) : les textes validés (maquette `AFFICHE-APPORTEUR-MAQUETTE.html`)
// et le modèle de l'apporteur (nom, téléphone, photo, QR de SA page, couleurs).
//
// Règles de contenu (MEMO-JOURNEE-IA-DECISIONS-WILLIAMS.md) : ni questionnaire, ni durée du premier échange, ni
// « prix ferme », jamais « TPE et PME » seuls, jamais « garanti », aucun point d'exclamation. L'outil offert se
// nomme « Le Bras droit IA, votre assistant intelligent ». Libellé côté client : « Votre contact Axion-IA.com ».

import { formaterTelephone } from "../carte-visite";
import type { PaletteFiche } from "@/lib/equipe/palette";

export { CLE_AFFICHE_JOURNEE_IA } from "./catalogue";

export const URL_APPEL = "https://axion-ia.com/appel";
export const LIBELLE_URL_APPEL = "axion-ia.com/appel";
export const LIBELLE_CONTACT = "Votre contact Axion-IA.com";

/** Les six gains du recto, dans l'ordre de la maquette. `badge` : pastille après le titre. */
export const GAINS_RECTO: readonly {
  titre: string;
  badge?: string;
  texte: string;
  gras?: string;
  etoiles?: string;
}[] = [
  {
    titre: "Au moins 10 000 € trouvés",
    texte: "Chez vous, chiffrés en euros.",
    gras: "Sinon, la journée est remboursée.",
    etoiles: "Et souvent bien plus.",
  },
  {
    titre: "Des heures gagnées dès le lendemain",
    texte:
      "Votre équipe formée l'après-midi, jusqu'à 15 personnes. Conforme à l'AI Act, attestation pour chacun.",
  },
  {
    titre: "Le Bras droit IA, votre assistant intelligent",
    badge: "GRATUIT 1 AN",
    texte: "Il fait gagner des heures à vos équipes,",
    gras: "tous les jours.",
  },
  {
    titre: "Votre entreprise mise en avant",
    badge: "OFFERT",
    texte:
      "Votre page sur Axion-IA.com, avec un lien vers votre site : plus visible sur Google, plus de clients.",
  },
  {
    titre: "Votre rapport de gains",
    texte:
      "Tout ce que vous pouvez gagner, en heures et en euros, et le plan pour y arriver. Vos priorités dès le soir.",
  },
  {
    titre: "La journée offerte pour la suite",
    texte: "Vous nous confiez l'automatisation et l'intégration de l'IA sous 60 jours ?",
    gras: "Les 1 490 € sont déduits.",
    etoiles: "**",
  },
];

export const MENTION_RECTO = {
  gras1: "*Gains identifiés :",
  corps1:
    " chiffrés dans votre rapport, pas encaissés. Sinon, remboursement sur demande écrite sous 30 jours après le rapport, si le décideur et les personnes prévues sont présents à l'audit. Une fois par entreprise, organisation ou groupe ; hors dépassements horaires. Prix HT. ",
  gras2: "**Déduction :",
  corps2:
    " devis de mise en place recommandée au rapport, signé sous 60 jours, dès 5 000 € HT hors abonnement et maintenance ; une fois ; hors formations ; sauf journée remboursée. Conditions au verso et axion-ia.com/conditions-generales. AXION IA SAS, RCS 108 018 631.",
} as const;

export const ETAPES_VERSO: readonly { titre: string; texte: string }[] = [
  { titre: "On en parle.", texte: "Gratuit, en visio ou par téléphone." },
  { titre: "La date.", texte: "Un devis écrit ; rien à payer en ligne." },
  { titre: "Le matin, l'audit.", texte: "Dans vos locaux : où partent vos heures." },
  { titre: "L'après-midi, la formation.", texte: "Jusqu'à 15 personnes, sur leurs dossiers." },
  { titre: "Le rapport.", texte: "Sous 10 jours ouvrés, avec le plan sur 90 jours." },
];

export const METIERS_VERSO: readonly { metier: string; texte: string }[] = [
  { metier: "Commercial", texte: "compte rendu et relance, depuis une dictée." },
  { metier: "Accueil", texte: "un brouillon de réponse, sans promettre de délai." },
  { metier: "Chantier", texte: "un compte rendu propre, tiré de ses notes." },
  { metier: "Achats", texte: "trois devis comparés ligne par ligne." },
  { metier: "Comptabilité", texte: "une formule de tableur, sans aucune donnée." },
  { metier: "RH", texte: "une offre d'emploi, déclinée en trois formats." },
  { metier: "Tout le monde", texte: "deux consignes essayées, à relancer lundi." },
];

export const QUESTIONS_VERSO: readonly { question: string; gras?: string; texte: string }[] = [
  {
    question: "« Et si vous ne trouvez pas 10 000 € ? »",
    gras: "La journée est remboursée.*",
    texte: "Hors de portée dès l'échange ? Nous ne vous la vendons pas.",
  },
  {
    question: "« Qui vérifie les gains ? »",
    gras: "Vous.",
    texte:
      "Chaque ligne du rapport donne ses heures, votre coût horaire et son calcul : rien n'est caché, tout se vérifie.",
  },
  {
    question: "« Nous sommes une association, une collectivité. »",
    texte: "La journée est la même : l'audit part de vos tâches, quelles qu'elles soient.",
  },
  {
    question: "« Nous utilisons déjà ChatGPT. »",
    texte:
      "Chacun s'en sert à sa façon. La journée donne à vos équipes des règles communes, écrites avec vous, et une méthode.",
  },
];

export const MENTION_VERSO = {
  gras1: "*Garantie de remboursement (CGV 47.10).",
  corps1:
    " Moins de 10 000 € HT de gains identifiés sur 12 mois ? Journée remboursée sur demande écrite sous 30 jours ; décideur et personnes prévues présents à l'audit ; une fois par SIREN, organisation ou groupe ; hors dépassements horaires. Gains estimés, non encaissés. ",
  gras2: "**Déduction (CGV 47.7).",
  corps2:
    " Devis de mise en place recommandée au rapport, signé sous 60 jours, dès 5 000 € HT hors abonnement ; une fois ; hors formations ; sauf journée remboursée. 1 788 € TTC. AXION IA, SAS, RCS 108 018 631. Conditions : axion-ia.com/conditions-generales · mentions légales : axion-ia.com/mentions-legales.",
} as const;

/** Les couleurs de l'affiche : celles de la page web v4 de la personne (palette = `presenteeComme`, jamais le prénom). */
export interface CouleursAffiche {
  /** Or (elle), anis (lui) ou safran (sans palette) : chiffres, badges, cachet, bouton sur fond sombre. */
  clair: string;
  /** Pastille « GRATUIT 1 AN » : or vif de la maquette (jaune charte), identique pour tous. */
  badge: string;
  /** Prune, vert, ou brique : liseré de la photo et initiales. */
  perso: string;
  /** Halos du fond sombre ; `null` : le fond sombre sans halo (dégradé encre → mocha d'origine). */
  halos: { a: string; b: string; c: string } | null;
}

export function couleursAffiche(palette: PaletteFiche | null): CouleursAffiche {
  if (palette === "collaboratrice")
    return {
      clair: "#e5a419",
      badge: "#e5a419",
      perso: "#8c1d5e",
      halos: { a: "#8c1d5e", b: "#e5a419", c: "#b23f16" },
    };
  if (palette === "collaborateur")
    return {
      clair: "#bcc93c",
      badge: "#bcc93c",
      perso: "#1c5b38",
      halos: { a: "#1c6e42", b: "#bcc93c", c: "#b23f16" },
    };
  return { clair: "#ffb000", badge: "#ffb21a", perso: "#b23f16", halos: null };
}

export interface DonneesAffiche {
  prenom: string;
  nom: string;
  telephone: string | null | undefined;
  /** Photo déposée (JPEG ou PNG) ; absente : un monogramme. */
  photo: Buffer | null;
  /** Adresse du QR : la page web de la personne si elle est en ligne, sinon la réservation d'un appel. */
  urlQr: string;
  /** La page de la personne est en ligne : le QR y mène (légende « la page de Camille »). */
  pageEnLigne: boolean;
  palette: PaletteFiche | null;
}

export interface ModeleAffiche {
  nomComplet: string;
  prenom: string;
  initiales: string;
  telephone: string | null;
  photo: Buffer | null;
  urlQr: string;
  legendeQr: string;
  couleurs: CouleursAffiche;
}

function propre(v: string | null | undefined, max: number): string {
  return (v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

/** Le modèle : tolère l'absence de photo, de téléphone, voire de nom (jamais de plantage). */
export function modeleAffiche(d: DonneesAffiche): ModeleAffiche {
  const prenom = propre(d.prenom, 40);
  const nom = propre(d.nom, 60);
  const nomComplet = [prenom, nom.toLocaleUpperCase("fr-FR")].filter(Boolean).join(" ");
  const initiales =
    [prenom, nom]
      .map((x) => x.charAt(0))
      .join("")
      .toLocaleUpperCase("fr-FR") || "A";
  return {
    nomComplet,
    prenom,
    initiales,
    telephone: d.telephone ? formaterTelephone(d.telephone) : null,
    photo: d.photo,
    urlQr: d.urlQr,
    legendeQr:
      d.pageEnLigne && prenom !== ""
        ? `Scannez : la page de ${prenom}`
        : "Scannez pour réserver un appel",
    couleurs: couleursAffiche(d.palette),
  };
}
