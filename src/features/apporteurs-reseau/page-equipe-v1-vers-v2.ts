/**
 * Pages « à valider » avec l'accord v1 : ce que les réponses v1 donnent comme point de départ au formulaire v2.
 *
 * Fonction PURE. `answers` est le JSON de la dernière soumission v1 de la fiche (`{ commun, categorie,
 * consentements, clause }`). Toute valeur non texte ou absente est ignorée. `promesse` et `premier_echange`
 * ne sont jamais repris : la v2 ne les pose plus.
 */
const txt = (v: unknown): string | null =>
  typeof v === "string" && v.trim() !== "" ? v.trim() : null;

const objet = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

export function reponsesV2DepuisV1(answers: unknown): Record<string, string> {
  const racine = objet(answers);
  const commun = objet(racine["commun"]);
  const categorie = objet(racine["categorie"]);
  const sortie: Record<string, string> = {};
  const poser = (cle: string, valeur: unknown): void => {
    const t = txt(valeur);
    if (t !== null) sortie[cle] = t;
  };

  for (const cle of ["prenom", "lieu", "intitule", "presentation"]) poser(cle, commun[cle]);
  if (Array.isArray(commun["langues"])) {
    const langues = commun["langues"].map(txt).filter((l): l is string => l !== null);
    if (langues.length > 0) sortie["langues"] = langues.join(", ");
  }

  for (const cle of Object.keys(categorie)) {
    if (cle === "pourquoi_axion" || cle === "reseaux" || cle.startsWith("terrain_")) {
      poser(cle, categorie[cle]);
    }
  }
  poser("etape_1_texte", categorie["metier_precedent"]);
  poser("secteur_1_phrase", categorie["entreprises_connues"]);
  return sortie;
}
