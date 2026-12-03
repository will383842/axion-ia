// G9-11 : les champs d'une fiche et la recherche d'un extrait cité par un contrôleur.

export const CHAMPS_TEXTE = [
  "title",
  "alt",
  "caption",
  "description",
  "aiSummary",
  "metaTitle",
  "metaDescription",
  "ogTitle",
  "ogDescription",
  "embedTitle",
  "keywordsPrimary",
];

export const CHAMPS_FICHE = [...CHAMPS_TEXTE, "keywordsSecondary", "faq", "liens", "angle"];

/** « faq[0].reponse » → « faq » ; un nom inconnu → `null`. */
export function racineChamp(champ) {
  const racine = String(champ ?? "")
    .trim()
    .split(/[.[\s]/)[0];
  return CHAMPS_FICHE.includes(racine) ? racine : null;
}

const comparable = (texte) =>
  String(texte).normalize("NFC").replace(/’/g, "'").replace(/\s+/g, " ").trim().toLowerCase();

const textesDe = (valeur) =>
  typeof valeur === "string"
    ? [valeur]
    : valeur && typeof valeur === "object"
      ? Object.values(valeur).flatMap(textesDe)
      : [];

/** L'extrait cité (guillemets et points de suspension de bord ôtés) est-il dans ce champ ? */
export function extraitPresent(fiche, champ, extrait) {
  const cherche = comparable(extrait)
    .replace(/^(?:[«"“…]|\.\.\.|\s)+/, "")
    .replace(/(?:[»"”…]|\.\.\.|\s)+$/, "");
  return (
    cherche.length > 0 && textesDe(fiche?.[champ]).some((t) => comparable(t).includes(cherche))
  );
}
