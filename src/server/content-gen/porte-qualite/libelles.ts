/**
 * Libellés des critères de la porte et lecture du code de retenue. Module PUR et minuscule :
 * importable par la console (Server Component) sans rien tirer de la porte.
 */

export const LIBELLES_CRITERES: Readonly<Record<string, string>> = {
  B01: "doctrine",
  B03: "prix et faits canoniques",
  B05: "intention de recherche",
  B06: "sujet déjà traité",
  B07: "apport original",
  B08: "réponse directe en tête",
  B11: "complétude de la page",
  B11a: "un seul H1",
  B11b: "niveaux de titres",
  B11c: "réponse sous le H1",
  B13: "liens internes",
  B14: "auteur et dates",
  B15: "texte caché",
  // Notes GEO (signal seulement, jamais bloquantes)
  G1: "titres de section en questions",
  G2: "FAQ de 5 à 8 questions",
  G3: "réponses de FAQ de 40 à 60 mots",
  G4: "définition dans les premiers mots",
  G5: "chiffres sourcés avec leur année",
  G6: "liste ou tableau",
  G7: "actualité : date, source, acteur",
  G8: "réponse en tête de section",
};

export interface CodePorteLu {
  readonly ids: ReadonlyArray<string>;
  readonly origine: "publication" | "generation" | "autre";
  readonly code: string;
}

const RE_ID = /^[A-Z]+\d*[a-z]?$/;
const PREFIXES: ReadonlyArray<readonly [string, CodePorteLu["origine"]]> = [
  ["porte_a_corriger:", "publication"],
  ["porte_bloque:", "publication"],
  ["porte_controle_generation:", "generation"],
];

/** Lit `porte_<verdict>:<ids>` (worker) ou `porte_controle_generation:<ids>`. `null` : pas un code de porte. */
export function lireCodePorte(errorMessage: string | null | undefined): CodePorteLu | null {
  if (typeof errorMessage !== "string" || !errorMessage.startsWith("porte_")) return null;
  for (const [prefixe, origine] of PREFIXES) {
    if (errorMessage.startsWith(prefixe)) {
      const ids = errorMessage
        .slice(prefixe.length)
        .split(",")
        .map((i) => i.trim())
        .filter((i) => RE_ID.test(i));
      return { ids, origine, code: errorMessage };
    }
  }
  return { ids: [], origine: "autre", code: errorMessage };
}

/** « Retenu par la porte qualité : B07 (apport original), B11 (complétude de la page) ». Ne lève jamais. */
export function libelleRetenuePorte(errorMessage: string | null | undefined): string | null {
  try {
    const lu = lireCodePorte(errorMessage);
    if (!lu) return null;
    if (lu.origine === "autre" || lu.ids.length === 0) {
      const motif = lu.code
        .replace(/^porte_/, "")
        .replace(/[:_]+/g, " ")
        .trim();
      return `Retenu par la porte qualité (motif : ${motif})`;
    }
    const liste = lu.ids
      .map((id) => (LIBELLES_CRITERES[id] ? `${id} (${LIBELLES_CRITERES[id]})` : id))
      .join(", ");
    return `Retenu par la porte qualité : ${liste}`;
  } catch {
    return null;
  }
}

/**
 * C49 : motif de la dernière retenue de la porte qualité, lu dans les notes de la fiche. Le worker de
 * publication rejoue la porte APRÈS l'approbation : une fiche qu'il retient revient « en attente » avec
 * cette ligne ; sans elle la ligne réapparaissait sans explication. `null` si la porte n'a rien retenu.
 */
export function motifRetenuePorte(notes: string | null | undefined): string | null {
  const ligne = (notes ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith("Retenu par la porte qualité"))
    .pop();
  if (!ligne) return null;
  return ligne
    .replace(/^Retenu par la porte qualité/, "Retenue par la porte qualité")
    .slice(0, 500);
}
