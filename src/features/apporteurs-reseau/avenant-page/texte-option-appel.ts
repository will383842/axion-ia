/**
 * Avenant « option d'appel » (`option-appel-v1`) — version, remplissage et lecture du texte.
 *
 * Le modèle figé vit dans `texte-option-appel-modele.ts`. Ici :
 *  · `remplirPropositionAppel` : les PARTIES et le contrat signé, à la proposition ; les trois champs de
 *    clôture (`{{APPORTEUR_SIGNATAIRE}}`, `{{DATE_ACCEPTATION}}`, `{{TEXTE_SHA256}}`) restent en place ;
 *  · `remplirAcceptationAppel` : la clôture, au clic (signataire, date, empreinte du texte lu).
 * Un champ inconnu, vide ou qui réintroduit `{{` fait échouer : mieux vaut ne rien produire qu'un avenant
 * où figure un champ technique.
 *
 * Versions du contrat admises : 2.8, 2.9 et 2.11 seulement (article 1.3 de l'avenant). La version est celle du
 * contrat RÉELLEMENT signé, avenant de contrat enregistré compris (`versionContratPourAvenantAppel`).
 *
 * ⚠️ Module PUR : aucune base, aucun `server-only`.
 */

import { createHash } from "node:crypto";

import { avenantEnVigueur, avenantsEnregistres, versionNormalisee } from "../regle-attribution";
import { TEXTE_AVENANT_APPEL_V1 } from "./texte-option-appel-modele";

export { TEXTE_AVENANT_APPEL_V1 };

/** Version rangée dans `team_page_avenants.version`. */
export const VERSION_AVENANT_APPEL = "option-appel-v1";

/** Empreinte du MODÈLE non rempli (verrouillée par le test d'empreinte figée). */
export const EMPREINTE_MODELE_AVENANT_APPEL =
  "0793caea8fd6e737f186f817ceea9602ca240be61ea7d33591711fc2387e2a43";

/**
 * Versions du contrat auxquelles l'avenant s'applique (article 1.3 ; 2.13 : article 5.4 de l'avenant n° 4).
 * 2.10, 2.6 et toute autre : refus.
 */
export const VERSIONS_CONTRAT_AVENANT_APPEL: readonly string[] = ["2.8", "2.9", "2.11", "2.13"];

/** Les deux cases, libellés EXACTS du texte (article 16.1). */
export const CASES_AVENANT_APPEL = [
  {
    cle: "avenant_appel_resume_lu",
    texte: "J'ai lu le résumé des changements, y compris ce qui m'est moins favorable.",
  },
  {
    cle: "avenant_appel_accepte",
    texte: "J'accepte l'avenant « Demandes reçues par votre page : option d'appel ».",
  },
] as const;

export function sha256TexteAppel(texte: string): string {
  return createHash("sha256").update(texte, "utf8").digest("hex");
}

/** Ce qui est rempli à la PROPOSITION. */
export interface PartiesAvenantAppel {
  societeIdentite: string;
  apporteurPartie: string;
  apporteurStatut: string;
  apporteurSiren: string;
  apporteurEtablissement: string;
  apporteurRepresentant: string;
  versionSignee: string;
  dateContresignature: string;
  contratSigneSha256: string;
}

/** Ce qui est rempli à l'ACCEPTATION. */
export interface ClotureAvenantAppel {
  apporteurSignataire: string;
  dateAcceptation: string;
  texteSha256: string;
}

type ValeursAvenantAppel = PartiesAvenantAppel & ClotureAvenantAppel;

const CHAMPS: Readonly<Record<string, keyof ValeursAvenantAppel>> = {
  SOCIETE_IDENTITE: "societeIdentite",
  APPORTEUR_PARTIE: "apporteurPartie",
  APPORTEUR_STATUT: "apporteurStatut",
  APPORTEUR_SIREN: "apporteurSiren",
  APPORTEUR_ETABLISSEMENT: "apporteurEtablissement",
  APPORTEUR_REPRESENTANT: "apporteurRepresentant",
  VERSION_SIGNEE: "versionSignee",
  DATE_CONTRESIGNATURE: "dateContresignature",
  CONTRAT_SIGNE_SHA256: "contratSigneSha256",
  APPORTEUR_SIGNATAIRE: "apporteurSignataire",
  DATE_ACCEPTATION: "dateAcceptation",
  TEXTE_SHA256: "texteSha256",
};

const CHAMPS_DE_CLOTURE: ReadonlySet<string> = new Set([
  "APPORTEUR_SIGNATAIRE",
  "DATE_ACCEPTATION",
  "TEXTE_SHA256",
]);

function remplir(
  modele: string,
  valeurs: Partial<ValeursAvenantAppel>,
  aRemplir: (cle: string) => boolean,
): string {
  return modele.replace(/\{\{([A-Z0-9_]+)\}\}/g, (marque, cle: string) => {
    const champ = CHAMPS[cle];
    if (!champ) throw new Error(`Champ d'avenant inconnu : ${cle}`);
    if (!aRemplir(cle)) return marque;
    const valeur = valeurs[champ];
    if (typeof valeur !== "string" || valeur.trim().length === 0) {
      throw new Error(`Champ d'avenant vide : ${cle}`);
    }
    if (valeur.includes("{{") || valeur.includes("}}")) {
      throw new Error(`Champ d'avenant invalide : ${cle}`);
    }
    return valeur;
  });
}

/** Remplit les parties (à la proposition). La clôture reste en place. */
export function remplirPropositionAppel(
  valeurs: PartiesAvenantAppel,
  modele: string = TEXTE_AVENANT_APPEL_V1,
): string {
  // Toute clé inconnue de l'objet reçu est refusée : un appelant ne glisse pas une clôture par erreur.
  for (const k of Object.keys(valeurs)) {
    if (!Object.values(CHAMPS).includes(k as keyof ValeursAvenantAppel) || isCloture(k)) {
      throw new Error(`Champ d'avenant inconnu : ${k}`);
    }
  }
  return remplir(modele, valeurs, (cle) => !CHAMPS_DE_CLOTURE.has(cle));
}

function isCloture(champ: string): boolean {
  return ["apporteurSignataire", "dateAcceptation", "texteSha256"].includes(champ);
}

/** Remplit la clôture d'un texte de proposition : signataire, date du clic, empreinte du texte lu. */
export function remplirAcceptationAppel(texte: string, cloture: ClotureAvenantAppel): string {
  for (const k of Object.keys(cloture)) {
    if (!isCloture(k)) throw new Error(`Champ d'avenant inconnu : ${k}`);
  }
  const rempli = remplir(texte, cloture, (cle) => CHAMPS_DE_CLOTURE.has(cle));
  if (rempli.includes("{{")) throw new Error("Le texte de l'avenant garde un champ non rempli.");
  return rempli;
}

/**
 * Le texte tel que la personne le LIT avant d'accepter : sans les deux cases (rendues en vraies cases sous le
 * texte) ni les trois lignes de clôture, qui se remplissent au clic.
 */
export function texteLisibleAppel(texte: string): string {
  const i = texte.indexOf("\n- [ ] ");
  return (i >= 0 ? texte.slice(0, i) : texte).trimEnd();
}

/** Le « Résumé des changements » seul (titre compris), montré AVANT le texte entier. */
export function resumeDesChangementsAppel(texte: string): string {
  const debut = texte.indexOf("### Résumé des changements");
  if (debut < 0) return "";
  const fin = texte.indexOf("\n---", debut);
  return (fin < 0 ? texte.slice(debut) : texte.slice(debut, fin)).trimEnd();
}

/** `versionCible` d'un avenant de contrat (propriété propre), sinon `undefined`. */
function versionCibleDe(avenant: unknown): unknown {
  if (typeof avenant !== "object" || avenant === null || Array.isArray(avenant)) return undefined;
  if (!Object.hasOwn(avenant, "versionCible")) return undefined;
  return (avenant as { versionCible?: unknown }).versionCible;
}

function versionDeSignature(signature: unknown): string | null {
  if (typeof signature !== "object" || signature === null || Array.isArray(signature)) return null;
  if (!Object.hasOwn(signature, "version")) return null;
  return versionNormalisee((signature as { version?: unknown }).version);
}

function rang(v: string): number[] {
  return v.split(".").map(Number);
}

function plusGrande(a: string, b: string): string {
  const x = rang(a);
  const y = rang(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d > 0 ? a : b;
  }
  return a;
}

/**
 * La version du contrat en vigueur pour l'avenant d'appel à l'instant `a` : celle de la signature, ou celle
 * d'un avenant de contrat ENREGISTRÉ et déjà en vigueur (`avenantEnVigueur`), la plus haute des deux. Rend la
 * version seulement si elle est admise (2.8, 2.9, 2.11, 2.13) ; sinon `null`. L'avenant n° 3 (2.12) est ignoré : il ne
 * change que le paragraphe « Garantie » et ne retire pas le droit à cet avenant.
 */
export function versionContratPourAvenantAppel(
  signature: unknown,
  avenantsContrat: unknown,
  a: Date,
): string | null {
  const signee = versionDeSignature(signature);
  const sansLeNumero3 = avenantsEnregistres(avenantsContrat)
    .map((x) => x.avenant)
    .filter((x) => versionCibleDe(x) !== "2.12");
  const enVigueur = avenantEnVigueur(sansLeNumero3, a);
  const cible = enVigueur === null ? null : versionNormalisee(versionCibleDe(enVigueur));
  const retenue = signee && cible ? plusGrande(signee, cible) : (signee ?? cible);
  return retenue && VERSIONS_CONTRAT_AVENANT_APPEL.includes(retenue) ? retenue : null;
}
