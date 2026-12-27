/**
 * « Ils parlent de nous » : données des passages (refonte 2027, décisions de Williams du 16/12/2026).
 *
 * ⛔ UNIQUEMENT DES PASSAGES RÉELS. Jamais un exemple, jamais un communiqué à nous, jamais un passage
 * sponsorisé présenté comme éditorial. Le fichier est VIDE au départ : tant que `PASSAGES` ne contient pas
 * de vrai passage, la page répond 404 (décision D5) ; elle n'est indexable qu'à partir de 3 passages.
 *
 * Un article n'est JAMAIS recopié : capture du titre seul, média, date, courte citation, résumé écrit par nous, lien.
 * Une vidéo ou un podcast riche peut avoir une fiche (`slug`) ; la transcription n'est publiée que si la vidéo est à
 * nous ou avec l'accord écrit du média (`transcriptionAutorisee`).
 */

export type TypePassage = "presse" | "videos" | "podcasts" | "sites";

/** Capture du titre de l'article (outil `scripts/refonte/capture-titre.mjs`, validée par un humain). */
export interface CapturePassage {
  /** Chemin public de l'image WebP (sous `public/`). */
  src: string;
  /** Largeur et hauteur RÉELLES de l'image (aucune déformation, aucun saut de mise en page). */
  largeur: number;
  hauteur: number;
  /** « Capture du titre de l'article « … », [média], [date] » */
  alt: string;
}

interface PassageCommun {
  /** Identifiant stable et unique : sert d'ancre sur le hub (`#<id>`). Lettres minuscules, chiffres, tirets. */
  id: string;
  /** Titre du passage, en TEXTE (la capture ne le remplace jamais). */
  titre: string;
  /** Nom du média (ou de la chaîne, du podcast, du site). */
  media: string;
  /** Adresse du média (page d'accueil), pour `publisher.url`. */
  urlMedia?: string;
  /** Adresse de la source (https). */
  url: string;
  /** AAAA-MM-JJ : date de parution. */
  date: string;
  /** AAAA-MM-JJ : dernier contrôle du lien (routine mensuelle ou humain). */
  verifieLe: string;
  /** Auteur ou intervenant, si connu. */
  auteur?: string;
  /** Notre résumé, 2 à 3 lignes, écrit avec nos mots. */
  resume: string;
  /** Contenu payé : le lien sort en `rel="sponsored"` et la carte le dit. Jamais une mention achetée dans `subjectOf`. */
  sponsorise?: boolean;
  /** Carte « à vérifier » (lien cassé, titre changé) : invisible du public. */
  aVerifier?: boolean;
}

export interface PassageArticle extends PassageCommun {
  type: "presse" | "sites";
  /** Courte citation (une à deux phrases, mot pour mot, entre guillemets à l'affichage). */
  citation: string;
  capture?: CapturePassage;
}

export interface MomentCle {
  titre: string;
  /** Début en secondes (le premier vaut 0 ; tous différents). */
  debut: number;
  /** Fin en secondes. */
  fin: number;
}

export interface PassageVideo extends PassageCommun {
  type: "videos" | "podcasts";
  /** Identifiant YouTube : adresse horodatée des moments clés et `embedUrl` du JSON-LD (aucun lecteur intégré, la CSP l'interdit). */
  idYoutube?: string;
  /**
   * Vignette de la PLATEFORME (jamais une copie hébergée chez nous, sauf vidéo à nous). Une adresse de tiers ne sert
   * qu'au JSON-LD ; seule une vignette de notre site (`/…`) est affichée (aucun chargement de tiers avant le clic).
   */
  vignette?: string;
  /** Genre affiché dans la pastille de la fiche (« Vidéo · entretien »). Absent : « Vidéo » seul, jamais deviné. */
  genre?: "entretien" | "reportage" | "épisode";
  /** Durée ISO 8601 (ex. `PT12M40S`). */
  duree?: string;
  momentsCles?: readonly MomentCle[];
  /** Transcription : seulement si `transcriptionAutorisee` (vidéo à nous ou accord écrit du média). */
  transcription?: string;
  transcriptionAutorisee?: boolean;
  /** Adresse de la fiche : présent SEULEMENT pour un passage riche (≥ ~300 mots utiles). */
  slug?: string;
}

export type Passage = PassageArticle | PassageVideo;

export const estArticle = (p: Passage): p is PassageArticle =>
  p.type === "presse" || p.type === "sites";
export const estVideo = (p: Passage): p is PassageVideo => !estArticle(p);

/** Vide au départ : aucun passage réel à ce jour (16/12/2026). */
export const PASSAGES: readonly Passage[] = [];

/** Nombre de passages réels à partir duquel la page est indexable (décision du 16/12). */
export const SEUIL_INDEXATION = 3;

export const LIBELLES_TYPES: Record<
  TypePassage,
  { pluriel: string; ancre: string; intro: string }
> = {
  presse: { pluriel: "Presse", ancre: "presse", intro: "Articles de journaux et de revues" },
  videos: { pluriel: "Vidéos", ancre: "videos", intro: "Entretiens et reportages" },
  podcasts: {
    pluriel: "Podcasts",
    ancre: "podcasts",
    intro: "Épisodes où nous sommes invités",
  },
  sites: {
    pluriel: "Sites et blogs",
    ancre: "sites",
    intro: "Mentions indépendantes, sans contrepartie",
  },
};

export const ORDRE_TYPES: readonly TypePassage[] = ["presse", "videos", "podcasts", "sites"];

/** Passages visibles du public : ni « à vérifier » ni sans lien. Le plus récent d'abord. */
export function passagesVisibles(source: readonly Passage[] = PASSAGES): Passage[] {
  return source
    .filter((p) => !p.aVerifier && p.url.startsWith("https://"))
    .slice()
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export function passageParSlug(
  slug: string,
  source: readonly Passage[] = PASSAGES,
): PassageVideo | undefined {
  return passagesVisibles(source).find(
    (p): p is PassageVideo => (p.type === "videos" || p.type === "podcasts") && p.slug === slug,
  );
}

export function slugsFiches(source: readonly Passage[] = PASSAGES): string[] {
  return passagesVisibles(source).flatMap((p) =>
    (p.type === "videos" || p.type === "podcasts") && p.slug ? [p.slug] : [],
  );
}

/** Erreurs de schéma d'un passage (liste vide = valide). Appelée par le test, jamais au rendu. */
export function erreursPassage(p: Passage): string[] {
  const e: string[] = [];
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.id)) e.push("id invalide");
  if (!p.titre.trim()) e.push("titre vide");
  if (!p.media.trim()) e.push("média vide");
  if (!/^https:\/\//.test(p.url)) e.push("url non https");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date)) e.push("date invalide");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.verifieLe)) e.push("verifieLe invalide");
  if (p.resume.trim().length < 40) e.push("résumé trop court");
  if (estArticle(p)) {
    if (!p.citation.trim() || p.citation.length > 300) e.push("citation vide ou trop longue");
    if (p.capture && (!p.capture.largeur || !p.capture.hauteur || !p.capture.alt))
      e.push("capture sans dimensions ou sans alt");
  } else {
    // Google ignore une vidéo décrite sans vignette (`thumbnailUrl`).
    if (p.type === "videos" && !p.vignette) e.push("vidéo sans vignette");
    if (p.transcription && !p.transcriptionAutorisee) e.push("transcription sans autorisation");
    if (p.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug)) e.push("slug invalide");
    const m = p.momentsCles ?? [];
    if (m.length && m[0]?.debut !== 0) e.push("le premier moment clé doit débuter à 0");
    if (new Set(m.map((x) => x.debut)).size !== m.length)
      e.push("débuts de moments clés en double");
  }
  return e;
}
