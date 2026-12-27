// Constantes pures, partagées par le worker de publication, les actions et les écrans.

/** Début du motif posé sur le job quand un doublon renvoie une approbation humaine en relecture. */
export const PREFIXE_RETENUE_DOUBLON = "Publication retenue : ";

export const STATUTS_QUARANTAINE = ["quarantined_critical", "quarantined_factcheck"] as const;

export const estEnQuarantaine = (statut: string | null | undefined): boolean =>
  typeof statut === "string" && (STATUTS_QUARANTAINE as ReadonlyArray<string>).includes(statut);

export const MESSAGE_QUARANTAINE =
  "Ce contenu est en quarantaine (rejet du contrôle qualité) : seule « Publier quand même » (super_admin) peut le publier.";
