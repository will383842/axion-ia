/**
 * Le lieu porté par le titre (module pur). Ni le brief ni le sujet n'ont de champ « lieu » : il n'est
 * tenu pour sûr que si le titre écrit « à » (« au », « aux ») suivi du nom exact, majuscules comprises,
 * d'une commune de la liste fermée du dépôt. Sinon rien n'est deviné.
 */
import { VILLES_CORE } from "@/content/villes/core";
import { normaliserTitre } from "./structure-hn";

export const LIEU_DU_TITRE_ABSENT = "lieu_du_titre_absent";

const echapper = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/['’]/g, "['’]");

/** « Le Mans » s'écrit « au Mans », « Les Herbiers » « aux Herbiers ». */
const tournure = (nom: string): string => {
  if (nom.startsWith("Le ")) return `[Aa]u ${echapper(nom.slice(3))}`;
  if (nom.startsWith("Les ")) return `[Aa]ux ${echapper(nom.slice(4))}`;
  return `[Àà] ${echapper(nom)}`;
};

export function lieuDuTitre(titre: string): string | null {
  const trouvee = VILLES_CORE.find((v) =>
    new RegExp(`(?<![\\p{L}\\p{N}-])${tournure(v.nameFr)}(?![\\p{L}\\p{N}-])`, "u").test(titre),
  );
  return trouvee?.nameFr ?? null;
}

/** Le texte affiché nomme-t-il la commune (« au Mans » nomme « Le Mans ») ? */
export function nommeLeLieu(texte: string, ville: string): boolean {
  const nom = normaliserTitre(ville.replace(/^Les? /, ""));
  return ` ${normaliserTitre(texte)} `.includes(` ${nom} `);
}
