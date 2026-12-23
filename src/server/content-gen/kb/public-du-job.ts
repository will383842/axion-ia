/**
 * Public de `kb/publics.ts` déduit des attributs d'un job (organisation d'abord, puis taille).
 * Pur : aucune entrée-sortie.
 */

import type { CompanySize, OrganisationType } from "../../../../prisma/generated/client";

const PAR_ORGANISATION: Readonly<Partial<Record<OrganisationType, string>>> = {
  mairie: "collectivite-services",
  collectivite: "collectivite-services",
  hopital: "hopital-sante-public",
  ecole: "enseignement-recherche-public",
  universite: "enseignement-recherche-public",
  association: "dirigeant-association",
  etablissement_public: "administration-etat",
  comite_entreprise: "representants-personnel",
};

const PAR_TAILLE: Readonly<Record<CompanySize, string>> = {
  TPE: "dirigeant-tpe",
  PME: "dirigeant-pme",
  // Décision du 22/12 : on ne vise plus les ETI ni les grands groupes. Une valeur de taille qui
  // reste en base (énumération inchangée) est rattachée à la fiche du dirigeant de PME.
  ETI: "dirigeant-pme",
  GRANDE_ENTREPRISE: "dirigeant-pme",
};

export function publicDuJob(a: {
  size?: CompanySize | null | undefined;
  org?: OrganisationType | null | undefined;
}): string | undefined {
  if (a.org && Object.prototype.hasOwnProperty.call(PAR_ORGANISATION, a.org)) {
    return PAR_ORGANISATION[a.org];
  }
  if (a.size && Object.prototype.hasOwnProperty.call(PAR_TAILLE, a.size)) {
    return PAR_TAILLE[a.size];
  }
  return undefined;
}
