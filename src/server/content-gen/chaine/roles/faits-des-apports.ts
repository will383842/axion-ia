/**
 * Un apport réservé de type B (« chiffre sourcé ») doit avoir son sujet dans les faits à collecter :
 * sans cela le collecteur ne va pas chercher le chiffre et l'article ne peut pas le citer. Module PUR.
 */

import { nombresSitues } from "./nombres";

/** Taille maximale de `faitsACollecter` (schéma de sortie du stratège). */
export const FAITS_A_COLLECTER_MAX = 20;

const SOURCE =
  /https?:\/\/|\b[\w-]+\.(?:fr|gouv|eu|org|com)\b|(?<!\p{L})(?:selon|d['’]après|source|étude|enquête|baromètre|rapport|observatoire|insee|eurostat|bpifrance|dgfip|urssaf|dares|cnil|ademe|ocde|banque de france|france num|commission européenne|légifrance)(?!\p{L})/iu;

const mots = (t: string): Set<string> =>
  new Set(
    t
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .match(/\p{L}{4,}/gu) ?? [],
  );

/** Le sujet figure-t-il déjà : une question reprend au moins 60 % de ses mots. */
function dejaDemande(sujet: string, liste: ReadonlyArray<string>): boolean {
  const cherches = [...mots(sujet)];
  return liste.some((q) => {
    const presents = mots(q);
    return cherches.filter((m) => presents.has(m)).length >= Math.ceil(cherches.length * 0.6);
  });
}

export function completerFaitsDesApports(
  faits: ReadonlyArray<string>,
  apports: ReadonlyArray<{ readonly type: string; readonly description: string }>,
): { readonly liste: ReadonlyArray<string>; readonly pleine: boolean } {
  const liste = [...faits];
  let pleine = false;
  for (const { type, description } of apports) {
    const chiffre = nombresSitues(description).some((n) => n.notable && !n.annee);
    if (type !== "B" || !chiffre || !SOURCE.test(description)) continue;
    if (dejaDemande(description, liste)) continue;
    if (liste.length >= FAITS_A_COLLECTER_MAX) {
      pleine = true;
      continue;
    }
    liste.push(`Quel chiffre publie la source d'origine pour : ${description}`.slice(0, 300));
  }
  return { liste, pleine };
}
