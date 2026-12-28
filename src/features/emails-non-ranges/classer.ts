// TRI D'UN MESSAGE REÇU : fonctions PURES. Aucune lecture, aucune écriture, aucun service externe, aucune IA.
//
// Codes et liens de connexion : le contrôle porte sur l'objet et le résumé, AVANT toute écriture. Dans le
// doute il masque : la ligne reste visible (expéditeur, date, lien Zoho), sans objet ni extrait.

import { decoderEntites } from "@/lib/email/apercu-lecteur";
import {
  DOMAINE_AXION,
  adresseExpediteur,
  estAdresseDeNotreDomaine,
  estReponseAutomatique,
  extraitCourt,
  objetEnregistre,
  objetEstUneReponse,
  texteDepuisHtml,
  type Entetes,
} from "@/lib/commercial-application/reponse-entrante";
import type { MessageZoho } from "@/server/zoho-mail/client";
import type { RaisonExclusion } from "./categories";
import { CATEGORIE_SANS_TEXTE, type CategorieNonRange as Categorie } from "./valeurs";

export type MessageATrier = Pick<
  MessageZoho,
  "fromAddress" | "subject" | "summary" | "toAddress" | "ccAddress" | "sender"
>;

/** Ce qui sera enregistré, en clair : l'appelant chiffre. `objet: null` = vide ou masqué. */
export interface MessageGarde {
  readonly adresse: string;
  readonly nom: string | null;
  readonly objet: string | null;
  readonly extrait: string | null;
  readonly categorie: Categorie;
  readonly destinataire: string;
}

export type Tri = { readonly garde: MessageGarde } | { readonly exclu: RaisonExclusion };

const NOM_MAX = 200;
const LIEN_RETIRE = "[lien retiré]";
const INVISIBLES = /[\u00ad\u034f\u200b-\u200f\u2060\ufeff]/g;

/** Texte lisible d'un champ de la liste Zoho : balises retirées, entités décodées (même doublées). */
function enClair(brut: string | null | undefined): string {
  let t = (brut ?? "").replace(INVISIBLES, "");
  for (let i = 0; i < 3; i++) {
    const suivant = texteDepuisHtml(t).replace(INVISIBLES, "");
    if (suivant === t) break;
    t = suivant;
  }
  return t.replace(/\s+/g, " ").trim();
}

const URLS =
  /\b[a-z][a-z0-9+.-]*:\s?\/\/\s?\S+|\bwww\.\S+|(?<![@\w.-])(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?\/\S*/gi;

/** Le texte sans aucune adresse web : un lien peut porter un jeton d'accès. */
export function sansUrl(brut: string | null | undefined): string {
  return enClair(brut).replace(URLS, LIEN_RETIRE);
}

/** Minuscules, sans accents ni apostrophes typographiques : pour reconnaître des mots. */
function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘]/g, "'")
    .toLowerCase();
}

const MOT_CODE =
  "\\b(?:code|otp|pin|passcode|password|mot de passe)\\b(?!\\s+(?:postal|ape|naf|promo|du travail|civil|penal))";
const CODES_ET_LIENS: readonly RegExp[] = [
  // « code … 482913 », « code : 48 29 13 », « code is G-482913 »
  new RegExp(`${MOT_CODE}[^.\\n]{0,60}?(?<!\\d)(?:\\d[\\s-]?){4,8}(?!\\d)`),
  // « code : AB12-CD34 »
  new RegExp(`${MOT_CODE}\\s*(?:est|is|:)\\s*(?=[a-z-]*\\d)[a-z0-9-]{4,}`),
  // « 482913 est votre code »
  /\b\d{4,8}\b\s+(?:est|is)\b[^.\n]{0,30}\bcode\b/,
  /\b(?:code|lien)s? (?:de |d')(?:verification|connexion|confirmation|securite|validation|acces|activation|authentification)\b/,
  /\busage unique\b|\bone[- ]time\b|\bmagic link\b|\bsign[- ]?in link\b|\bidentifiants? de connexion\b/,
  /\b(?:verification|security|login|access|confirmation) code\b/,
  /\breinitialis\w*\b[^.\n]{0,40}\bmot de passe\b|\breset\b[^.\n]{0,20}\bpassword\b/,
  /\bmot de passe (?:provisoire|temporaire|oublie)\b|\b(?:mot de passe|password)\s*(?:est|is|:)/,
  /\bconfirme[rz]? votre (?:adresse|compte|e-?mail)\b|\bverify your\b/,
  // Un lien qui ouvre une session.
  /(?::\/\/|www\.)\S*(?:token|login|signin|sign-in|connexion|magic|reset|otp|verif|auth|activat)/,
];

export function contientCodeOuLienDeConnexion(brut: string): boolean {
  const t = normaliser(enClair(brut));
  return CODES_ET_LIENS.some((r) => r.test(t));
}

function porteUnCode(m: MessageATrier): boolean {
  return contientCodeOuLienDeConnexion(`${m.subject}\n${m.summary}`);
}

const ADRESSE_ROBOT =
  /(?:^|[._+-])(?:no[._-]?reply|do[._-]?not[._-]?reply|ne[._-]?pas[._-]?repondre|mailer[._-]?daemon|postmaster)(?:$|[._+-])/;

function estRobot(adresse: string): boolean {
  return ADRESSE_ROBOT.test(adresse.slice(0, adresse.lastIndexOf("@")));
}

/** L'adresse de l'expéditeur, normalisée ; `null` si elle est illisible. */
export function adresseDe(m: MessageATrier): string | null {
  return (
    adresseExpediteur(decoderEntites(m.fromAddress)) ??
    adresseExpediteur(decoderEntites(m.sender ?? ""))
  );
}

/** Raison d'écarter ce message sans lire ses en-têtes, ou `null`. */
export function exclusionSansReseau(m: MessageATrier): RaisonExclusion | null {
  const adresse = adresseDe(m);
  if (!adresse) return "expediteur-illisible";
  if (estAdresseDeNotreDomaine(adresse)) return "notre-domaine";
  if (estRobot(adresse)) return porteUnCode(m) ? "code-connexion" : "robot";
  return null;
}

const PRECEDENCE_DE_LISTE = /^\s*(?:bulk|junk|list)\s*$/i;

function estNewsletter(e: Entetes): boolean {
  return (
    (e["list-unsubscribe"]?.length ?? 0) > 0 ||
    (e["list-id"]?.length ?? 0) > 0 ||
    (e["precedence"] ?? []).some((v) => PRECEDENCE_DE_LISTE.test(v))
  );
}

/**
 * Réponse automatique au sens des autres relevés (`estReponseAutomatique`), sauf `Precedence: bulk/list/junk`
 * seul : c'est la marque d'un envoi en nombre, traité comme une newsletter (donc avec ses exceptions).
 */
function estAutomatique(m: MessageATrier, entetes: Entetes | null): boolean {
  const e = entetes && {
    ...entetes,
    precedence: (entetes["precedence"] ?? []).filter((v) => !PRECEDENCE_DE_LISTE.test(v)),
  };
  return estReponseAutomatique({ entetes: e, objet: enClair(m.subject) });
}

const ADRESSES_AXION = /[^\s<>"',;:()]+@(?:[\w-]+\.)*axion-ia\.(?:com|fr)(?![\w-]|\.\w)/gi;
const EN_TETES_DESTINATAIRE = ["to", "cc", "delivered-to", "x-original-to", "envelope-to"];

/** Nos adresses qui ont reçu le message : liste Zoho d'abord, puis en-têtes (copie cachée, alias). */
function nosAdresses(m: MessageATrier, entetes: Entetes | null): string[] {
  const champs = [
    m.toAddress ?? "",
    m.ccAddress ?? "",
    ...EN_TETES_DESTINATAIRE.flatMap((n) => entetes?.[n] ?? []),
  ];
  return champs.flatMap((c) => decoderEntites(c).toLowerCase().match(ADRESSES_AXION) ?? []);
}

const MOTS: ReadonlyArray<readonly [Categorie, RegExp]> = [
  [
    "candidature",
    /\b(?:candidatures?|candidate?|postuler?|cv|curriculum|lettre de motivation|stages?|alternance|apprentissage)\b|(?<!\bla )\bposte\b(?! de travail| informatique)/,
  ],
  [
    "partenaire-presse",
    /\b(?:partenariats?|partenaires?|presse|journalistes?|interviews?|reportages?|redaction)\b/,
  ],
  ["client-prospect", /\b(?:devis|tarifs?|formations?|audits?|rendez-vous|rdv)\b/],
];

export function categoriser(
  m: MessageATrier,
  entetes: Entetes | null,
): { readonly categorie: Categorie; readonly destinataire: string } {
  const adresses = nosAdresses(m, entetes);
  const sensible = adresses.find((a) => /^(?:dpo|handicap)(?:\+[^@]*)?@/.test(a));
  if (sensible) return { categorie: "dpo-handicap", destinataire: sensible.slice(0, 320) };
  // Le résumé sans ce que la personne cite de nos propres messages.
  const texte = normaliser(`${enClair(m.subject)}\n${extraitCourt(enClair(m.summary)) ?? ""}`);
  return {
    categorie: MOTS.find(([, r]) => r.test(texte))?.[0] ?? "autre",
    destinataire: (adresses[0] ?? `contact@${DOMAINE_AXION}`).slice(0, 320),
  };
}

/** Dans le Spam, seuls ces messages sont gardés ; le reste est un nombre. */
export function aRetenirDuSpam(m: MessageATrier): boolean {
  const { categorie } = categoriser(m, null);
  return (
    categorie === "candidature" ||
    categorie === "dpo-handicap" ||
    objetEstUneReponse(enClair(m.subject))
  );
}

function nomAffiche(m: MessageATrier): string | null {
  const de = decoderEntites(m.fromAddress);
  const avantAdresse = /^(.*?)<[^<>]+>\s*$/.exec(de)?.[1] ?? "";
  const nom = sansUrl(avantAdresse.replace(/"/g, "").trim() || (m.sender ?? "").replace(/"/g, ""));
  if (!nom || nom.includes("@") || contientCodeOuLienDeConnexion(nom)) return null;
  return nom.slice(0, NOM_MAX);
}

/**
 * Le tri complet. `entetes: null` = illisibles après plusieurs essais : le message est gardé quand même,
 * sans objet ni extrait.
 */
export function classer(m: MessageATrier, entetes: Entetes | null): Tri {
  const exclu = exclusionSansReseau(m);
  if (exclu) return { exclu };
  const { categorie, destinataire } = categoriser(m, entetes);
  const code = porteUnCode(m);
  if (entetes) {
    if (estAutomatique(m, entetes)) return { exclu: code ? "code-connexion" : "robot" };
    if (
      estNewsletter(entetes) &&
      categorie !== "candidature" &&
      !objetEstUneReponse(enClair(m.subject))
    ) {
      return { exclu: "newsletter" };
    }
  }
  const masquer = code || categorie === CATEGORIE_SANS_TEXTE || entetes === null;
  const objet = sansUrl(m.subject);
  return {
    garde: {
      adresse: adresseDe(m)!,
      nom: nomAffiche(m),
      objet: masquer || !objet ? null : objetEnregistre(objet),
      extrait: masquer ? null : extraitCourt(sansUrl(m.summary)),
      categorie,
      destinataire,
    },
  };
}
