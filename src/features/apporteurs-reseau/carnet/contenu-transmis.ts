/**
 * Ce qui part quand un apporteur transmet un contact (lot 10-E2) : liste fermée, sans note ni texte
 * libre. Module PUR : l'écran récapitule exactement ce que la copie figée contient. Les longueurs sont
 * celles que le CRM accepte (`reseau-partners-v1.md`, § 6 bis).
 */

import { normaliserTelephone } from "../ma-liste";

import type { EntrepriseCarnet, PersonneCarnet } from "./service";

export interface ContenuTransmis {
  readonly entreprise: {
    readonly siren: string | null;
    readonly siret: string | null;
    readonly denomination: string;
    readonly code_postal: null;
    readonly ville: string | null;
    readonly site_web: null;
    readonly est_media: false;
  };
  readonly personne: {
    readonly prenom: string | null;
    readonly nom: string;
    readonly fonction: string | null;
    readonly email: string | null;
    readonly telephone: string | null;
  };
}

const borner = (v: string | null, max: number) =>
  v ? v.slice(0, max).replace(/[\ud800-\udbff]$/, "") : null;

/** `null` : ni adresse ni numéro transmissible, la personne ne peut pas être transmise. */
export function contenuATransmettre(
  e: EntrepriseCarnet,
  p: PersonneCarnet,
): ContenuTransmis | null {
  const email = p.email && p.email.length <= 254 ? p.email : null;
  const telephone = p.telephone ? normaliserTelephone(p.telephone) : null;
  if (!email && !telephone) return null;
  return {
    entreprise: {
      siren: e.siren,
      siret: e.siret,
      denomination: borner(e.entreprise, 200) ?? "",
      code_postal: null,
      ville: borner(e.ville, 100),
      site_web: null,
      est_media: false,
    },
    personne: {
      prenom: borner(p.prenom, 100),
      nom: borner(p.nom, 100) ?? "",
      fonction: borner(p.fonction, 100),
      email,
      telephone,
    },
  };
}
