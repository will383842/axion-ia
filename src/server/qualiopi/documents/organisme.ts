/**
 * Qualiopi — Identité organisme de formation.
 *
 * Lit les paramètres depuis `SiteSetting` (cat. `qualiopi`) via
 * `getQualiopiConfig`. Défauts vides si non renseignés.
 *
 * Exporté pour les templates PDF (convention, attestation, certificat, etc.)
 * qui en dépendent — NE PAS duplication ces lectures ailleurs.
 */

import { getQualiopiConfig } from "@/server/qualiopi/config/site-settings";
import { resolveLegalIdentity } from "@/lib/legal-identity";
import { mentionTva, regimeTvaDepuisConfig } from "@/server/qualiopi/legal/tva";

/** Identité complète de l'organisme de formation. */
export interface OrganismeIdentite {
  raisonSociale: string;
  nda: string;
  qualiopi: string;
  siret: string;
  adresseSiege: string;
  adresseExercice: string;
  /** Email/téléphone de contact GÉNÉRAL de l'OF (convention, facture, réclamations). */
  email: string;
  telephone: string;
  site: string;
  /** Contact du référent handicap (sections handicap uniquement). Optionnel. */
  referentHandicapEmail?: string;
  /**
   * Nom et téléphone du référent handicap.
   *
   * 🔴 Audit pré-visite 2026-08-03. La convocation n'affichait que l'email, et
   * cet email est le contact GÉNÉRAL de l'OF (`contact@axion-ia.com`). Le
   * stagiaire lisait donc « Référent handicap : contact@axion-ia.com » —
   * une adresse générique, qui n'identifie personne.
   *
   * L'indicateur 26 demande un référent **identifié et joignable**, et
   * l'indicateur 26 du Référentiel national qualité impose sa désignation. Le nom et le téléphone étaient
   * pourtant en configuration (`referent_handicap_nom`,
   * `referent_handicap_telephone`) et déjà lus par `conformite-service.ts` —
   * seule la couche document les laissait tomber.
   */
  referentHandicapNom?: string;
  referentHandicapTelephone?: string;
  /** Contact DPO / RGPD (exercice des droits). Fallback = email général. Optionnel. */
  dpoEmail?: string;
  /**
   * Représentant légal SIGNATAIRE des pièces de l'organisme (nom et qualité).
   *
   * 🔴 Audit des pièces réelles 2026-09-30. L'attestation imprimait « Je
   * soussigné AXION IA SAS certifie que… » et « Le représentant légal : AXION
   * IA SAS » : une personne morale ne « soussigne » pas, elle est représentée
   * par une personne physique. Le nom et la qualité existaient en configuration
   * (`dirigeant_nom`, `dirigeant_fonction`, lus par la procédure de
   * sous-traitance et le contrat de travail) : seule la couche document les
   * laissait tomber. Lus ICI, une fois, ils atteignent tous les gabarits sans
   * que chaque producteur ait à les recopier.
   *
   * Vides si non renseignés : les gabarits retombent alors sur « le
   * représentant légal de <raison sociale> », jamais sur la raison sociale
   * présentée comme une personne. Cf. `representant-legal.ts`.
   */
  representantLegalNom?: string;
  representantLegalQualite?: string;
  /**
   * Identité COMMERCIALE — mentions obligatoires des factures.
   *
   * 🔴 Audit certification 2026-07-26 (F26). La facture ne recevait que
   * `raisonSociale`, `siret`, `nda` et les adresses. Il manquait quatre mentions
   * que la loi impose à toute société commerciale :
   *   - forme juridique, capital social, RCS + ville  → art. R123-238 C. com. ;
   *   - n° de TVA intracommunautaire dès 150 €        → art. 242 nonies A CGI.
   *
   * La donnée existait déjà dans `LegalIdentity` (`src/lib/legal-identity.ts`),
   * qui alimente les mentions légales publiques : deux structures coexistaient
   * sans se parler, et la facture utilisait la plus pauvre. On lit désormais la
   * MÊME source (`legal_overrides`) — une seule saisie, aucune divergence
   * possible entre le site et les pièces comptables.
   *
   * `null` tant que Will n'a pas renseigné le champ : les blocs correspondants
   * sont alors omis du PDF plutôt qu'affichés vides.
   *
   * FACULTATIFS au sens du type, et c'est délibéré : seule la facture porte ces
   * mentions. Les convocations, attestations et supports n'en ont pas l'usage et
   * ne doivent pas être forcés de les fournir — les rendre obligatoires
   * n'ajouterait aucune garantie, juste un champ `null` recopié partout.
   */
  /**
   * Mention légale de TVA correspondant au régime CONFIGURÉ, ou `null` si le
   * régime est « assujetti » (aucune mention à porter).
   *
   * 🔴 Audit certification 2026-07-26 (F25, complément). Six templates —
   * convention, convention tripartite, contrat de formation et les trois kits
   * financeurs — imprimaient `LEGAL_MENTIONS.factureExonerationTva` EN DUR,
   * c'est-à-dire l'exonération 261-4-4°, alors que `regime_tva` vaut
   * « assujetti » en production. Mon premier correctif n'avait couvert que le
   * devis et les pages publiques : ces six-là passaient encore.
   *
   * C'est plus grave sur ces pièces que sur une page marketing : la convention
   * et le contrat engagent contractuellement, et les kits partent chez un
   * financeur (OPCO, CPF, France Travail). Annoncer une exonération qu'on ne
   * détient pas y a une portée directe.
   */
  mentionTvaRegime?: string | null;
  formeJuridique?: string | null;
  capitalSocial?: string | null;
  rcsVille?: string | null;
  siren?: string | null;
  tvaIntracom?: string | null;
}

/**
 * Lit l'identité de l'organisme depuis la config Qualiopi.
 * Défauts vides ("") si une clé n'est pas encore renseignée.
 * Stub-aware : en build stub.invalid, `getQualiopiConfig` retourne les défauts.
 */
export async function getOrganismeIdentite(): Promise<OrganismeIdentite> {
  const [
    raisonSociale,
    nda,
    qualiopi,
    siret,
    adresseSiege,
    adresseExercice,
    email,
    telephone,
    site,
    referentHandicapEmail,
    referentHandicapNom,
    referentHandicapTelephone,
    dpoEmail,
    dirigeantNom,
    dirigeantFonction,
  ] = await Promise.all([
    getQualiopiConfig("raison_sociale"),
    getQualiopiConfig("nda_numero"),
    getQualiopiConfig("qualiopi_numero"),
    getQualiopiConfig("siret"),
    getQualiopiConfig("adresse_siege"),
    getQualiopiConfig("adresse_exercice"),
    // Contact GÉNÉRAL de l'OF (plus le contact handicap — corrigé audit 2026-06-10).
    getQualiopiConfig("email_organisme"),
    getQualiopiConfig("telephone_organisme"),
    getQualiopiConfig("site_url"),
    getQualiopiConfig("referent_handicap_email"),
    getQualiopiConfig("referent_handicap_nom"),
    getQualiopiConfig("referent_handicap_telephone"),
    getQualiopiConfig("dpo_contact_email"),
    getQualiopiConfig("dirigeant_nom"),
    getQualiopiConfig("dirigeant_fonction"),
  ]);

  // F25 — la mention TVA se LIT dans la config, elle ne se décrète pas dans un
  // template. `null` pour « assujetti » : rien à porter, et les blocs sont omis.
  // Lue par le verrou (`regimeTvaDepuisConfig`), comme les devis et les factures : une exonération
  // saisie en configuration ne s'imprime sur aucune pièce.
  const mentionTvaRegime = mentionTva(regimeTvaDepuisConfig(await getQualiopiConfig("regime_tva")));

  const emailOrganisme = email || "";

  // F26 — identité commerciale lue depuis `legal_overrides`, la MÊME clé que les
  // mentions légales publiques. Enveloppée : une facture ne doit pas échouer
  // parce que le bloc légal est absent, elle doit sortir avec ce qu'on a — les
  // champs manquants sont simplement omis du PDF.
  let legal: Awaited<ReturnType<typeof resolveLegalIdentity>> | null = null;
  try {
    legal = await resolveLegalIdentity();
  } catch {
    legal = null;
  }

  return {
    raisonSociale: raisonSociale || "",
    nda: nda || "",
    qualiopi: qualiopi || "",
    siret: siret || "",
    adresseSiege: adresseSiege || "",
    adresseExercice: adresseExercice || "",
    email: emailOrganisme,
    telephone: telephone || "",
    site: site || "",
    referentHandicapEmail: referentHandicapEmail || "",
    referentHandicapNom: referentHandicapNom || "",
    referentHandicapTelephone: referentHandicapTelephone || "",
    // DPO non renseigné → on retombe sur le contact général de l'OF (jamais le handicap).
    dpoEmail: dpoEmail || emailOrganisme,
    representantLegalNom: typeof dirigeantNom === "string" ? dirigeantNom.trim() : "",
    representantLegalQualite: typeof dirigeantFonction === "string" ? dirigeantFonction.trim() : "",
    mentionTvaRegime,
    formeJuridique: legal?.legalForm ?? null,
    capitalSocial: legal?.capitalSocial ?? null,
    rcsVille: legal?.rcsVille ?? null,
    siren: legal?.siren ?? null,
    tvaIntracom: legal?.vatNumber ?? null,
  };
}
