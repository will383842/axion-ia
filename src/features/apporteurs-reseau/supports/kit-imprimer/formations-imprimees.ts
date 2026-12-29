/**
 * La liste des formations à imprimer (verso du flyer Formations, puis dépliant), regroupée pour être lue.
 * Un essai la compare au catalogue (`catalog-v2.ts`) : une formation ajoutée, retirée ou renommée le fait
 * rougir, et il faut alors refaire le document imprimé. Aucun prix : « sur devis, après un échange ».
 * Sous « Par métier » et « Par secteur », seul le nom du métier ou du secteur est imprimé.
 */
export interface LigneFormationImprimee {
  /** Identifiant du catalogue. */
  readonly id: string;
  /** Titre du catalogue (`titreFr`), pour voir un renommage. */
  readonly titre: string;
  readonly libelle: string;
}

export interface GroupeFormationsImprimees {
  readonly groupe: string;
  readonly lignes: readonly LigneFormationImprimee[];
}

const ligne = (id: string, titre: string, libelle = titre): LigneFormationImprimee => ({
  id,
  titre,
  libelle,
});

export const FORMATIONS_IMPRIMEES: readonly GroupeFormationsImprimees[] = [
  {
    groupe: "Pour toute l'équipe",
    lignes: [
      ligne("ia-pour-bien-commencer", "IA pour bien commencer"),
      ligne(
        "ia-pour-bien-commencer-journee",
        "IA pour bien commencer — journée complète",
        "IA pour bien commencer, journée complète",
      ),
      ligne("ia-pour-les-equipes", "IA pour les équipes"),
      ligne("ia-pour-l-automatisation", "IA pour l'automatisation"),
    ],
  },
  {
    groupe: "Par métier",
    lignes: [
      ligne("ia-pour-les-rh", "IA pour les RH", "RH"),
      ligne("ia-pour-le-marketing", "IA pour le marketing", "marketing"),
      ligne("ia-pour-les-commerciaux", "IA pour les commerciaux", "commerciaux"),
      ligne("ia-pour-la-finance", "IA pour la finance", "finance"),
      ligne("ia-pour-le-juridique", "IA pour le juridique", "juridique"),
      ligne("ia-pour-la-production", "IA pour la production", "production"),
      ligne("ia-pour-les-achats", "IA pour les achats", "achats"),
      ligne("ia-pour-la-relation-client", "IA pour la relation client", "relation client"),
      ligne("ia-pour-l-it", "IA pour l'IT", "IT"),
    ],
  },
  {
    groupe: "Par secteur",
    lignes: [
      ligne("ia-pour-la-sante", "IA pour la santé", "santé"),
      ligne("ia-pour-le-btp", "IA pour le BTP", "BTP"),
      ligne("ia-pour-l-immobilier", "IA pour l'immobilier", "immobilier"),
      ligne("ia-pour-le-commerce", "IA pour le commerce", "commerce"),
      ligne(
        "ia-pour-l-hotellerie-restauration",
        "IA pour l'hôtellerie-restauration",
        "hôtellerie-restauration",
      ),
      ligne("ia-pour-l-industrie", "IA pour l'industrie", "industrie"),
      ligne(
        "ia-pour-le-transport-logistique",
        "IA pour le transport et la logistique",
        "transport et logistique",
      ),
      ligne(
        "ia-pour-la-banque-assurance",
        "IA pour la banque et l'assurance",
        "banque et assurance",
      ),
    ],
  },
  {
    groupe: "Pour toute l'entreprise",
    lignes: [
      ligne(
        "seminaire-ia-toute-l-entreprise-1j",
        "Séminaire IA — Mettre toute l'entreprise au diapason",
        "Séminaire IA, jusqu'à 50 personnes",
      ),
    ],
  },
];
