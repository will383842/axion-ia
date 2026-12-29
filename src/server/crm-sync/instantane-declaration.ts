/**
 * Contenu d'une DÉCLARATION d'entreprise destinée au CRM (partie 1 : non branché).
 *
 * Module PUR : il reçoit des valeurs DÉJÀ déchiffrées, ne lit aucune base, n'envoie rien, n'écrit
 * aucun journal. Les clés du corps sont FERMÉES et leur ordre est stable : la clé d'idempotence
 * porte sur la chaîne exacte à envoyer. Ni besoin, ni note, ni montant, ni texte libre.
 *
 * ⚠️ Destiné au WORKER : aucun `server-only`, même indirect. La marque d'effacement est recopiée
 * ici (`rgpd-erase` tire la base) ; le test vérifie qu'elle reste celle du site.
 */

import { createHash } from "node:crypto";

import { PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";
import { sirenValide } from "@/lib/siret";

const MARQUE_EFFACEMENT = "[erased-rgpd-art17]";
const VERSION_INFORMATION = "information-article-14/v5";

type Facultatif = string | null | undefined;

export interface EntreeDeclaration {
  presentationId: string;
  apporteurId: string;
  siren: string;
  siret?: Facultatif;
  denomination: string;
  adresse?: Facultatif;
  /** Nom entier de la personne (`PresentationEntreprise.personneNom`). */
  personneNom: string;
  /** Enregistrés à part (`PresentationCoordonnees`), absents des présentations anciennes. */
  personnePrenom?: Facultatif;
  personneNomFamille?: Facultatif;
  personneEmail: string;
  personneTelephone?: Facultatif;
  personneFonction?: Facultatif;
}

export interface CorpsDeclaration {
  apporteur_ref: string;
  declaration_ref: string;
  emis_le: string;
  information_version: typeof VERSION_INFORMATION;
  entreprise: {
    siren: string;
    siret?: string;
    denomination: string;
    address?: string;
    postcode?: string;
    city?: string;
  };
  contact: {
    prenom?: string;
    nom: string;
    email: string;
    telephone?: string;
    fonction?: string;
  };
}

export interface ContenuDeclaration {
  corps: CorpsDeclaration;
  /** La chaîne EXACTE à signer puis à envoyer. */
  corpsJson: string;
  cleIdempotence: string;
}

/** Nomme le champ, JAMAIS sa valeur. */
export interface AnomalieDeclaration {
  motif: "effacee" | "illisible" | "invalide" | "vide";
  champ: keyof EntreeDeclaration | "emisLe";
}

const CHAMPS = [
  "presentationId",
  "apporteurId",
  "siren",
  "siret",
  "denomination",
  "adresse",
  "personneNom",
  "personnePrenom",
  "personneNomFamille",
  "personneEmail",
  "personneTelephone",
  "personneFonction",
] as const satisfies readonly (keyof EntreeDeclaration)[];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Valeur restée chiffrée : l'appelant a oublié de la déchiffrer. */
const CHIFFRE = /enc:v\d+:/;

/** Plus stricte que la saisie du site : ponctuation réservée et points en trop refusés. */
const LOCAL = String.raw`[^\s@.,;:<>()[\]\\"]+`;
const LIBELLE = String.raw`[\p{L}\p{N}](?:[\p{L}\p{M}\p{N}-]{0,61}[\p{L}\p{M}\p{N}])?`;
const EMAIL = new RegExp(`^${LOCAL}(?:\\.${LOCAL})*@${LIBELLE}(?:\\.${LIBELLE})+$`, "u");

/** Caractères invisibles (copier-coller) et symboles que le CRM refuse dans une adresse. */
const HORS_ADRESSE = /(?![$+<=>^`|~])[\p{C}\p{S}]/u;

const GRAPHEMES = new Intl.Segmenter("fr", { granularity: "grapheme" });

/** Au plus `max` unités UTF-16, sans couper un caractère composé. */
function couper(texte: string, max: number): string {
  if (texte.length <= max) return texte;
  let debut = "";
  for (const { segment } of GRAPHEMES.segment(texte)) {
    if (debut.length + segment.length > max) break;
    debut += segment;
  }
  return debut.trimEnd();
}

const net = (v: Facultatif): string => (v ?? "").trim();

/**
 * L'adresse est rangée « rue, 75001 Paris » (`composerAdresse`). Le CRM attend la rue, le code postal
 * et la ville à part. Une autre forme (saisie ancienne ou de la console) part telle quelle.
 */
function cleAdresse(adresse: string): { address?: string; postcode?: string; city?: string } {
  const [, rue, postcode, ville] = /^(.+), (\d{5}) (.+)$/s.exec(adresse) ?? [];
  if (rue && postcode && ville) {
    return { address: couper(rue.trim(), 300), postcode, city: couper(ville.trim(), 100) };
  }
  return adresse ? { address: couper(adresse, 300) } : {};
}

export function instantaneDeclaration(
  e: EntreeDeclaration,
  emisLe: Date,
): ContenuDeclaration | { anomalie: AnomalieDeclaration } {
  const refus = (motif: AnomalieDeclaration["motif"], champ: AnomalieDeclaration["champ"]) => ({
    anomalie: { motif, champ },
  });

  for (const champ of CHAMPS) {
    const valeur = e[champ] ?? "";
    if (valeur.includes(MARQUE_EFFACEMENT)) return refus("effacee", champ);
    if (valeur.includes(PII_DECRYPT_PLACEHOLDER) || CHIFFRE.test(valeur))
      return refus("illisible", champ);
  }

  if (!UUID.test(e.presentationId)) return refus("invalide", "presentationId");
  if (!UUID.test(e.apporteurId)) return refus("invalide", "apporteurId");
  if (!sirenValide(e.siren)) return refus("invalide", "siren");
  if (Number.isNaN(emisLe.getTime())) return refus("invalide", "emisLe");

  const siren = e.siren.replace(/\s+/g, "");
  const siret = (e.siret ?? "").replace(/\s+/g, "");
  const denomination = couper(net(e.denomination), 200);
  if (!denomination) return refus("vide", "denomination");

  // 100 au plus côté CRM, 200 admis à la saisie : un nom trop long serait refusé chaque jour.
  const prenomSepare = couper(net(e.personnePrenom), 100);
  const nomSepare = couper(net(e.personneNomFamille), 100);
  const separes = prenomSepare !== "" && nomSepare !== "";
  const nom = separes ? nomSepare : couper(net(e.personneNom), 100);
  if (!nom) return refus("vide", "personneNom");
  const email = net(e.personneEmail);
  if (!email) return refus("vide", "personneEmail");
  if (email.length > 254 || !EMAIL.test(email) || HORS_ADRESSE.test(email))
    return refus("invalide", "personneEmail");

  const adresse = net(e.adresse);
  const telephone = net(e.personneTelephone);
  const fonction = couper(net(e.personneFonction), 100);

  // L'ordre d'écriture des clés EST l'ordre du corps envoyé.
  const corps: CorpsDeclaration = {
    apporteur_ref: `site:apporteur:${e.apporteurId}`,
    declaration_ref: `site:presentation:${e.presentationId}`,
    emis_le: emisLe.toISOString(),
    information_version: VERSION_INFORMATION,
    entreprise: {
      siren,
      ...(/^\d{14}$/.test(siret) && siret.startsWith(siren) ? { siret } : {}),
      denomination,
      ...cleAdresse(adresse),
    },
    contact: {
      ...(separes ? { prenom: prenomSepare } : {}),
      nom,
      email,
      ...(telephone && telephone.length <= 30 ? { telephone } : {}),
      ...(fonction ? { fonction } : {}),
    },
  };
  const corpsJson = JSON.stringify(corps);
  const empreinte = createHash("sha256").update(corpsJson, "utf8").digest("hex").slice(0, 32);
  return { corps, corpsJson, cleIdempotence: `site-rd:${e.presentationId}:${empreinte}` };
}
