/**
 * Console V10, liste des apporteurs : les actions groupées. Module pur.
 *
 * Deux gestes seulement, et seulement pour un dossier jamais signé : le classer, ou le remettre.
 * Rien qui touche à l'argent, à un contrat, à un envoi ou à un effacement : ces gestes se font
 * un par un, depuis la fiche.
 */

export const GESTES_EN_MASSE = ["classer", "remettre"] as const;
export type GesteMasse = (typeof GESTES_EN_MASSE)[number];

/** « À compléter » et « Refusé » ne sont posés qu'après la signature : jamais en groupe. */
export const STATUTS_GROUPABLES: ReadonlyArray<string> = ["dossier_en_cours"];

/** Le geste proposé sur un onglet de la liste, ou `null`. */
export function gesteDeLOnglet(onglet: string): GesteMasse | null {
  if (onglet === "retires") return "remettre";
  return onglet === "en_cours" ? "classer" : null;
}

export const MOTIFS_DE_REFUS = {
  introuvable: "dossier introuvable",
  efface: "dossier effacé",
  engage: "contrat signé ou en cours : à traiter depuis la fiche",
  deja: "dossier déjà classé",
  pas_classe: "dossier non classé",
  echec: "échec : dossier laissé tel quel",
} as const;
export type CodeRefus = keyof typeof MOTIFS_DE_REFUS;

export const codeDeRefus = (v: string): CodeRefus =>
  Object.hasOwn(MOTIFS_DE_REFUS, v) ? (v as CodeRefus) : "echec";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lit `?refus=id.code,id.code` : une entrée mal formée est ignorée. */
export function lireRefus(brut: unknown): Array<{ id: string; code: CodeRefus }> {
  return (typeof brut === "string" ? brut : "")
    .split(",")
    .slice(0, 200)
    .flatMap((v) => {
      const [id = "", code = ""] = v.split(".");
      return UUID.test(id) ? [{ id: id.toLowerCase(), code: codeDeRefus(code) }] : [];
    });
}
