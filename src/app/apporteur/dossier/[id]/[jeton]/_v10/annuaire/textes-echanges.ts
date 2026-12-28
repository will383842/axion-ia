/** Textes de « Mes échanges » : ses seules lignes, aucun nombre, aucune cause de refus. */
export const TEXTES_ECHANGES = {
  titre: "Mes échanges",
  sousTitre: "Vos déclarations et vos informations.",
  etiquetteFiltre: "Afficher",
  filtres: { tout: "Tout", declarations: "Déclarations", informations: "Informations" },
  declaration: "Déclaration envoyée",
  informations: {
    propose: { titre: "Information reçue", detail: "merci. Nous la vérifions." },
    valide: { titre: "Information retenue", detail: "merci pour votre aide." },
    refuse: { titre: "Information non retenue", detail: "merci de l'avoir signalée." },
  },
  autre: "Information",
  vide: "Vos déclarations et vos informations s'afficheront ici.",
  panne: "Échanges momentanément indisponibles. Ils sont conservés. Réessayez plus tard.",
} as const;
