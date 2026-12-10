/**
 * « Ma page web » (lot 7) : « Demander une modification » d'une page EN LIGNE. Constantes et choix fermés, module neutre
 * (lu par l'application, la console et le worker).
 *
 * Décision de Will (10/12) : aucune publication automatique. La demande est traitée par le chef, ne touche que les
 * sections visées, passe l'examen ; les nouveaux textes restent des `proposition` et la page en ligne ne change pas
 * tant qu'un administrateur n'a pas cliqué « Valider et publier ».
 */

/** La section de `team_member_textes` qui porte le texte de la demande (jamais lu comme un texte de la page). */
export const SECTION_DEMANDE_MODIFICATION = "demande_modification";
/** `origine_demande` de la ligne `chef` qui traite une demande de modification (VarChar 32). */
export const ORIGINE_MODIFICATION_PAGE = "modification_page";

/** Les choix à cliquer (liste fermée, écrite par nous). */
export const NATURES_MODIFICATION = ["erreur", "mot", "photo", "autre"] as const;
export type NatureModification = (typeof NATURES_MODIFICATION)[number];

export const LIBELLES_NATURE: Readonly<Record<NatureModification, string>> = {
  erreur: "Une erreur sur moi",
  mot: "Un mot à changer",
  photo: "La photo",
  autre: "Autre chose",
};

/** Quelques mots suffisent. */
export const DEMANDE_MIN_CARACTERES = 5;
export const DEMANDE_MAX_CARACTERES = 800;
/** Au plus trois sections visées : la demande reste ciblée. */
export const SECTIONS_VISEES_MAX = 3;

export function estNatureModification(v: unknown): v is NatureModification {
  return typeof v === "string" && (NATURES_MODIFICATION as readonly string[]).includes(v);
}

/** Motifs de la ligne `chef` d'une demande de modification (codes courts, VarChar 40). */
export const MOTIF_MODIFICATION = {
  prete: "modif_prete",
  publiee: "modif_publiee",
  ecartee: "modif_ecartee",
  bloqueePrefixe: "modif_bloquee_",
} as const;

/** Pur : la nature lue dans les `constats` d'une ligne `chef`, ou `null`. */
export function constatsModification(constats: unknown): {
  demandeId: string | null;
  nature: NatureModification | null;
  sections: string[];
  propositions: string[];
} {
  const c =
    typeof constats === "object" && constats !== null ? (constats as Record<string, unknown>) : {};
  const liste = (v: unknown, max: number): string[] =>
    Array.isArray(v)
      ? v.filter((x): x is string => typeof x === "string" && x.length <= 64).slice(0, max)
      : [];
  return {
    demandeId: typeof c["demande"] === "string" ? c["demande"] : null,
    nature: estNatureModification(c["nature"]) ? c["nature"] : null,
    sections: liste(c["sections"], SECTIONS_VISEES_MAX),
    propositions: liste(c["propositions"], 20),
  };
}
