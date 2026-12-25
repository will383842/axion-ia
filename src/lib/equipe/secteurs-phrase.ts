/**
 * Un secteur de la liste fermée du questionnaire, avec son article, pour une phrase
 * (« le bâtiment et les travaux publics »). Module PUR. Un libellé hors table (« Autre », ancien nom libre)
 * ne devient jamais une phrase : `null`.
 */
const FORMES: Readonly<Record<string, string>> = {
  "Bâtiment et travaux publics": "le bâtiment et les travaux publics",
  "Artisanat du bâtiment (plomberie, électricité, menuiserie)": "l'artisanat du bâtiment",
  "Immobilier et agences": "l'immobilier",
  "Architecture et bureaux d'études": "l'architecture et les bureaux d'études",
  "Industrie et fabrication": "l'industrie",
  Agroalimentaire: "l'agroalimentaire",
  "Agriculture, viticulture et pêche": "l'agriculture, la viticulture et la pêche",
  "Commerce de détail": "le commerce de détail",
  "Commerce de gros et négoce": "le commerce de gros et le négoce",
  "E-commerce et vente à distance": "le e-commerce",
  Hôtellerie: "l'hôtellerie",
  "Restauration et métiers de bouche": "la restauration et les métiers de bouche",
  "Tourisme et loisirs": "le tourisme et les loisirs",
  "Transport et logistique": "le transport et la logistique",
  "Automobile et garages": "l'automobile et les garages",
  "Énergie et environnement": "l'énergie et l'environnement",
  "Santé : cabinets médicaux et paramédicaux": "la santé",
  "Pharmacie et optique": "la pharmacie et l'optique",
  "Services à la personne et aide à domicile": "les services à la personne",
  "Établissements médico-sociaux": "le médico-social",
  "Droit : avocats, notaires, huissiers": "le droit",
  "Comptabilité, expertise comptable et finance": "la comptabilité et la finance",
  "Assurance et banque": "l'assurance et la banque",
  "Conseil et services aux entreprises": "le conseil aux entreprises",
  "Ressources humaines et recrutement": "les ressources humaines et le recrutement",
  "Marketing, communication et publicité": "le marketing et la communication",
  "Informatique et numérique": "l'informatique et le numérique",
  "Formation et enseignement": "la formation et l'enseignement",
  "Associations et économie sociale": "les associations et l'économie sociale",
  "Collectivités locales et administrations": "les collectivités et les administrations",
  "Sport et bien-être": "le sport et le bien-être",
  "Beauté et coiffure": "la beauté et la coiffure",
  "Culture, médias et édition": "la culture, les médias et l'édition",
  "Artisanat d'art et métiers d'art": "l'artisanat d'art",
  "Nettoyage, sécurité et services généraux": "le nettoyage et la sécurité",
};

/** La forme avec article d'un secteur de la liste fermée ; `null` pour « Autre » et tout libellé inconnu. */
export function secteurDansPhrase(nom: string): string | null {
  const n = nom.trim();
  return Object.prototype.hasOwnProperty.call(FORMES, n) ? FORMES[n]! : null;
}

/** Le premier secteur de la liste qui a une forme, sinon `null`. */
export function premierSecteurEnPhrase(secteurs: ReadonlyArray<{ nom: string }>): string | null {
  for (const s of secteurs) {
    const f = secteurDansPhrase(s.nom);
    if (f) return f;
  }
  return null;
}
