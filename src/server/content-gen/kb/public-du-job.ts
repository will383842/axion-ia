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
  ETI: "dirigeant-eti",
  GRANDE_ENTREPRISE: "direction-grand-groupe",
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
