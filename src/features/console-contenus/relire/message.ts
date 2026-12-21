// Message de retour d'une action de la page « À relire » (module PUR, partagé page ↔ actions).

export const COOKIE_MESSAGE = "cc-relire-message";

export const MESSAGE_ROLE_LECTURE = "Votre rôle permet de lire cette page, pas d'y décider.";

export const MESSAGE_ECHEC = "L'action a échoué. Rechargez la page, puis réessayez.";

/** Bornes de la consigne de « Demander des modifications » (10 : `requestEdits` ; 5 000 : son schéma). */
export const CONSIGNE_MIN = 10;
export const CONSIGNE_MAX = 5000;

export interface MessageRelire {
  readonly ok: boolean;
  readonly message: string;
  /** Fiche concernée (id de la file de relecture), pour afficher le message sous elle. */
  readonly id?: string;
}

/** Motifs de FORME seule (dérogation « Publier quand même »), en phrases simples. */
export const MOTIFS_FORME: Readonly<Record<string, string>> = {
  B07: "l'article n'apporte pas assez d'éléments originaux",
  B11: "la page est incomplète dans sa présentation (longueur, titres, description pour Google…)",
  B11c: "la réponse doit venir juste sous le titre",
};

/** Phrases pour un non-technicien, par critère de la porte qualité. */
export const MOTIFS_LISIBLES: Readonly<Record<string, string>> = {
  B01: "l'article enfreint une règle de la marque",
  B03: "un prix ou un fait de référence ne correspond pas",
  B05: "l'article ne répond pas à la question que se pose le lecteur",
  B06: "le sujet est déjà traité par une autre page",
  B07: "l'article n'apporte pas assez d'éléments originaux",
  B08: "la réponse doit venir tout en haut",
  B11: "la page est incomplète (souvent la description pour Google)",
  B11a: "il doit y avoir un seul titre principal",
  B11b: "les niveaux de titres sont mal enchaînés",
  B11c: "la réponse doit venir juste sous le titre",
  B13: "les liens vers les autres pages sont à revoir",
  B14: "l'auteur ou les dates sont à corriger",
  B15: "du texte caché a été détecté",
};

const RE_PORTE = /^Retenue par la porte qualité : ([^.]*)\./;
const RE_PORTE_FICHE = /^Retenu par la porte qualité : (.*)$/;
const RE_CODE = /^[A-Z]+\d*[a-z]?/;
const RE_FIN_CONSEIL = /\s*Corrigez le texte \(bouton[^)]*\) puis approuvez de nouveau\.\s*$/;

/** « B07 : libellé » pour un code connu ; un code inconnu reste tel quel (jamais perdu). */
function phrasesDeCodes(codes: ReadonlyArray<string>): string[] {
  return codes
    .map((i) => i.trim())
    .filter((i) => i !== "")
    .map((i) => {
      const code = RE_CODE.exec(i)?.[0] ?? i;
      const libelle = MOTIFS_LISIBLES[code];
      return libelle ? `${code} : ${libelle}` : code;
    });
}

/**
 * Message d'un refus de la porte qualité réécrit en français simple ; tout autre message est rendu
 * tel quel. Ne sert qu'à l'affichage : le cookie garde le message d'origine.
 */
export function motifLisible(message: string): string {
  const m = RE_PORTE.exec(message);
  if (!m) return message;
  const phrases = phrasesDeCodes((m[1] ?? "").split(","));
  if (phrases.length === 0) return message;
  return `Approbation refusée par la porte qualité. ${phrases.join(" ; ")}. Corrigez le texte (bouton « Plus d'actions » de la fiche, puis « Demander des modifications »), puis approuvez de nouveau.`;
}

/**
 * Ligne permanente de la fiche (`retenuePorte`, qui survit au cookie de 20 s) en français simple.
 * Autre forme de texte : rendue telle quelle.
 */
export function retenueLisible(texte: string): string {
  const m = RE_PORTE_FICHE.exec(texte);
  if (!m) return texte;
  const phrases = phrasesDeCodes((m[1] ?? "").split(","));
  if (phrases.length === 0 || /^\(motif/.test(m[1] ?? "")) return texte;
  return `Retenue par la porte qualité. ${phrases.join(" ; ")}.`;
}

/** Raison détaillée d'un refus de la porte (ce qui suit l'en-tête), sans la consigne finale ; `null` si absente. */
export function detailRefus(message: string): string | null {
  const m = RE_PORTE.exec(message);
  if (!m) return null;
  const detail = message.slice(m[0].length).replace(RE_FIN_CONSEIL, "").trim();
  return detail === "" ? null : detail;
}

/**
 * Vrai quand le refus est affiché sous une fiche présente dans la page : le bandeau du haut
 * ne doit alors pas le répéter (un seul `role="alert"`).
 */
export function refusAfficheSousFiche(
  message: MessageRelire | null,
  ...listes: ReadonlyArray<ReadonlyArray<{ readonly reviewId: string | null }>>
): boolean {
  if (!message || message.ok || !message.id) return false;
  return listes.some((l) => l.some((f) => f.reviewId === message.id));
}

/** Lit le cookie ; `null` si absent ou de forme inattendue. */
export function lireMessage(brut: string | undefined): MessageRelire | null {
  if (!brut) return null;
  try {
    const v = JSON.parse(brut) as Record<string, unknown>;
    if (typeof v.ok === "boolean" && typeof v.message === "string" && v.message !== "") {
      const base = { ok: v.ok, message: v.message.slice(0, 600) };
      return typeof v.id === "string" && v.id !== "" ? { ...base, id: v.id.slice(0, 100) } : base;
    }
  } catch {
    // cookie illisible : on l'ignore
  }
  return null;
}
