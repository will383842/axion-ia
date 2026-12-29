/**
 * Fiches, technologies et code de réciprocité de « Retrouvez Axion-IA.com » : UN fichier de données, pas de code en dur
 * dans la page (liste vivante). Source : axion-plans-prive, 52-retrouvez/retrouvez.json (vérifié le 18/12/2026 ;
 * Répertoire Formations, Kompass, F6S et Crunchbase vérifiés le 29/12/2026).
 * `en-ligne` = lien vérifié, affiché ; `bientot` = aucun lien (jamais d'adresse non vérifiée). Ne citer que ce qui est réellement utilisé ou réellement publié.
 */
export type StatutFiche = "en-ligne" | "bientot";
export type GroupeFiche = "annuaires" | "parutions" | "reseaux";

export interface Fiche {
  id: string;
  groupe: GroupeFiche;
  nom: string;
  texte: string;
  url: string | null;
  statut: StatutFiche;
}

export const FICHES: ReadonlyArray<Fiche> = [
  {
    id: "trustpilot",
    groupe: "annuaires",
    nom: "Trustpilot",
    texte: "Notre fiche d’entreprise, au nom d’Axion-IA.com.",
    url: "https://fr.trustpilot.com/review/axion-ia.com",
    statut: "en-ligne",
  },
  {
    id: "kompass",
    groupe: "annuaires",
    nom: "Kompass",
    texte: "Notre fiche dans l’annuaire d’entreprises Kompass.",
    url: "https://fr.kompass.com/c/axion-ia/fra0fjncq/",
    statut: "en-ligne",
  },
  {
    id: "crunchbase",
    groupe: "annuaires",
    nom: "Crunchbase",
    texte: "Notre fiche dans la base internationale d’entreprises.",
    url: "https://www.crunchbase.com/organization/axion-ia",
    statut: "en-ligne",
  },
  {
    id: "formaverse-fiche",
    groupe: "annuaires",
    nom: "FormaVerse",
    texte: "Notre fiche d’organisme de formation sur FormaVerse.",
    url: "https://formaverse.fr/centres_de_formation/axion-ia-com",
    statut: "en-ligne",
  },
  {
    id: "pepites-tech",
    groupe: "annuaires",
    nom: "Les Pépites Tech",
    texte: "Notre fiche de présentation sur Les Pépites Tech.",
    url: "https://lespepitestech.com/startup-de-la-french-tech/axion-iacom",
    statut: "en-ligne",
  },
  {
    id: "f6s",
    groupe: "annuaires",
    nom: "F6S",
    texte: "Notre profil d’entreprise sur le site F6S.",
    url: "https://www.f6s.com/axion-ia1",
    statut: "en-ligne",
  },
  {
    id: "gralon",
    groupe: "annuaires",
    nom: "Gralon",
    texte: "Notre fiche est en attente de validation.",
    url: null,
    statut: "bientot",
  },
  {
    id: "repertoire-formations",
    groupe: "annuaires",
    nom: "Répertoire Formations",
    texte: "Notre fiche d’organisme de formation sur Répertoire Formations.",
    url: "https://www.repertoire-formations.fr/annuaire/organismes-de-formation/axion-ia-com.html",
    statut: "en-ligne",
  },
  {
    id: "formaverse-interview",
    groupe: "parutions",
    nom: "FormaVerse",
    texte: "Article « L’IA en entreprise : où est le concret ? ».",
    url: "https://formaverse.fr/article/domaines/data-ia-cybersecurite/ia-en-entreprise-ou-est-le-concret",
    statut: "en-ligne",
  },
  {
    id: "linkedin",
    groupe: "reseaux",
    nom: "LinkedIn",
    texte: "Notre page d’entreprise, pour suivre nos publications.",
    url: "https://www.linkedin.com/company/axion-ia-france",
    statut: "en-ligne",
  },
  {
    id: "facebook",
    groupe: "reseaux",
    nom: "Facebook",
    texte: "Notre page Facebook, pour suivre nos actualités.",
    url: "https://www.facebook.com/axioniacom/",
    statut: "en-ligne",
  },
  {
    id: "pinterest",
    groupe: "reseaux",
    nom: "Pinterest",
    texte: "Notre compte Pinterest, avec nos images.",
    url: "https://fr.pinterest.com/axion_ia/",
    statut: "en-ligne",
  },
];

export interface Technologie {
  nom: string;
  editeur: string;
  role: string;
}

/** Technologies confirmées dans le code du site. Mistral AI : non confirmé, donc absent. */
export const TECHNOLOGIES: ReadonlyArray<Technologie> = [
  { nom: "Claude", editeur: "Anthropic", role: "Un assistant IA pour rédiger et analyser." },
  { nom: "ChatGPT", editeur: "OpenAI", role: "Un assistant IA pour rédiger et analyser." },
  { nom: "Voyage AI", editeur: "Voyage AI", role: "Un outil pour chercher dans les textes." },
  { nom: "GitHub", editeur: "GitHub", role: "Le service qui héberge le code du site." },
];

export interface CodeAnnuaire {
  id: string;
  annuaire: string;
  texteLien: string;
  url: string;
  /** Faux = lien non actif (la fiche n'est pas encore validée) : seul le code est montré. */
  actif: boolean;
}

/** Code demandé en échange d'une fiche. Sans `nofollow`, `rel="noopener"` (condition de l'annuaire). */
export const CODES: ReadonlyArray<CodeAnnuaire> = [
  {
    id: "gralon",
    annuaire: "Gralon",
    texteLien: "Formation professionnelle",
    url: "https://www.gralon.net/annuaire/enseignement-et-formation/formation/formation-professionnelle.html",
    actif: false,
  },
];

/** Extrait HTML montré à l'annuaire (affiché tel quel dans la page). */
export function extraitCode(c: CodeAnnuaire): string {
  return `<a href='${c.url}' target='_blank' rel='noopener'>${c.texteLien}</a>`;
}
