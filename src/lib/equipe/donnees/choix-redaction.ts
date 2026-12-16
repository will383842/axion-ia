/**
 * Lot 2b « Ma page web » : réponses à CLIQUER, listes FERMÉES écrites par nous (aucune donnée libre n'y passe).
 * Enregistrées dans `categoryAnswers.categorie` sous trois identifiants facultatifs, libellés joints par « ; ».
 * Les libellés sont sans accord de genre (noms ou expressions invariables) : le rédacteur les reprend tels quels.
 * Huit choix au plus par liste (lisible sur téléphone).
 */
export const SEPARATEUR_CHOIX = " ; ";

export const CHOIX_REDACTION = {
  types_entreprises: {
    titre: "Les entreprises que vous accompagnez le plus souvent",
    choix: [
      "artisans",
      "commerces",
      "professions libérales",
      "TPE",
      "PME",
      "associations",
      "collectivités",
      "hôtellerie et restauration",
    ],
  },
  qualites: {
    titre: "Ce que l'on apprécie chez vous",
    choix: [
      "l'écoute",
      "la patience",
      "le franc-parler",
      "la pédagogie",
      "la rigueur",
      "la curiosité",
      "la bonne humeur",
      "le sens du concret",
    ],
  },
  facon_travailler: {
    titre: "Votre façon de travailler",
    choix: [
      "rendez-vous sur place",
      "visioconférence",
      "autour d'un café",
      "par téléphone",
      "par e-mail",
      "en petit groupe",
    ],
  },
} as const;

export type IdChoixRedaction = keyof typeof CHOIX_REDACTION;
export const IDS_CHOIX_REDACTION = Object.keys(CHOIX_REDACTION) as IdChoixRedaction[];

export function estIdChoixRedaction(id: string): id is IdChoixRedaction {
  return (IDS_CHOIX_REDACTION as string[]).includes(id);
}

/** Les choix cochés de la valeur enregistrée : dans l'ordre de la liste, sans doublon, inconnus écartés. */
export function choixCoches(id: IdChoixRedaction, valeur: string | undefined): string[] {
  const voulus = new Set((valeur ?? "").split(SEPARATEUR_CHOIX).map((v) => v.trim()));
  return (CHOIX_REDACTION[id].choix as readonly string[]).filter((c) => voulus.has(c));
}

export function joindreChoix(id: IdChoixRedaction, coches: readonly string[]): string {
  return choixCoches(id, coches.join(SEPARATEUR_CHOIX)).join(SEPARATEUR_CHOIX);
}

/** Vrai si la valeur ne porte que des choix de la liste (vide permis). Sert au schéma serveur. */
export function choixValides(id: IdChoixRedaction, valeur: string): boolean {
  if (valeur.trim() === "") return true;
  const parts = valeur.split(SEPARATEUR_CHOIX).map((v) => v.trim());
  const liste = CHOIX_REDACTION[id].choix as readonly string[];
  return parts.every((p) => liste.includes(p)) && new Set(parts).size === parts.length;
}

/** Les choix cochés dans les réponses enregistrées, par identifiant ; listes vides omises. */
export function choixDesReponses(
  reponses: Record<string, string>,
): Partial<Record<IdChoixRedaction, string[]>> {
  const r: Partial<Record<IdChoixRedaction, string[]>> = {};
  for (const id of IDS_CHOIX_REDACTION) {
    const c = choixCoches(id, reponses[id]);
    if (c.length > 0) r[id] = c;
  }
  return r;
}
