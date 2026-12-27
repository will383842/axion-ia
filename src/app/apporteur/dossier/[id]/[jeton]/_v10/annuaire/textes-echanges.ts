/** Textes de « Mes échanges » : ses seules lignes, aucun nombre, aucune cause de refus. */
export const TEXTES_ECHANGES = {
  titre: "Mes échanges",
  sousTitre: "Vos déclarations et vos informations.",
  onglet: "Mes échanges",
  etiquetteFiltre: "Afficher",
  filtres: { tout: "Tout", declarations: "Déclarations", informations: "Informations" },
  declaration: "Déclaration envoyée",
  informations: {
    propose: { titre: "Information reçue", detail: "Merci. Nous la vérifions." },
    valide: { titre: "Information retenue", detail: "Merci pour votre aide." },
    refuse: { titre: "Information non retenue", detail: "Merci de l'avoir signalée." },
  },
  vide: "Vos déclarations et vos informations s'afficheront ici.",
  panne: "Échanges momentanément indisponibles. Ils sont conservés. Réessayez plus tard.",
} as const;
