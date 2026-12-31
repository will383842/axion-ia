// TRI D'UN MESSAGE REÇU : fonctions PURES. Aucune lecture, aucune écriture, aucun service externe, aucune IA.
//
// Codes et liens de connexion : le contrôle porte sur l'objet et le résumé, AVANT toute écriture. Dans le
// doute il masque : la ligne reste visible (expéditeur, date, lien Zoho), sans objet ni extrait. Pour un
// expéditeur automatique, le doute commence dès un nombre ou un mot de code (`ressembleAUnCode`).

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
import { estAdministration, estServiceConnu } from "./administration";
import type { Categorie, Dossier, MotifAutomatique, RaisonExclusion } from "./categories";
import { CATEGORIE_SANS_TEXTE } from "./valeurs";

export type MessageATrier = Pick<
  MessageZoho,
  "fromAddress" | "subject" | "summary" | "toAddress" | "ccAddress" | "sender" | "aPieceJointe"
>;

/** Ce qui sera enregistré, en clair : l'appelant chiffre. `objet: null` = vide ou masqué. */
export interface MessageGarde {
  readonly adresse: string;
  readonly nom: string | null;
  readonly objet: string | null;
  readonly extrait: string | null;
  readonly categorie: Categorie;
  readonly destinataire: string;
  /** Message automatique ou lettre : inscrit directement dans « Rangés automatiquement ». `null` : à traiter. */
  readonly rangement: MotifAutomatique | null;
}

export type Tri = { readonly garde: MessageGarde } | { readonly exclu: RaisonExclusion };

const NOM_MAX = 200;
const LIEN_RETIRE = "[lien retiré]";
const INVISIBLES = /[\u00ad\u034f\u200b-\u200f\u2060\ufeff]/g;

const CONTROLES = /[\u0000-\u0008\u000e-\u001f\u007f]/g;
const DEMI_CARACTERES = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;

/** Sans les caractères que la base refuse (NUL, demi-caractères Unicode) ni les autres contrôles. */
export function sansCaractereInvalide(t: string): string {
  return t.replace(CONTROLES, "").replace(DEMI_CARACTERES, "");
}

/** Une adresse ou une liste d'adresses de la liste Zoho : entités décodées, caractères invalides retirés. */
function champAdresse(brut: string | null | undefined): string {
  return sansCaractereInvalide(decoderEntites(brut ?? ""));
}

/** Texte lisible d'un champ de la liste Zoho : balises retirées, entités décodées (même doublées). */
function enClair(brut: string | null | undefined): string {
  let t = sansCaractereInvalide(brut ?? "").replace(INVISIBLES, "");
  for (let i = 0; i < 3; i++) {
    const suivant = sansCaractereInvalide(texteDepuisHtml(t)).replace(INVISIBLES, "");
    if (suivant === t) break;
    t = suivant;
  }
  return t.replace(/\s+/g, " ").trim();
}

const URLS =
  /\b[a-z][a-z0-9+.-]*:\s?\/\/\s?\S+|\bwww\.\S+|(?<![@\w.-])(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:\/|[?#](?=\S))\S*/gi;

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
  "\\b(?:code|otp|pin|passcode|password|mot de passe)\\b(?!\\s+(?:postal|ape|naf|promo|du travail|de conduite|civil|penal))";
const CODES_ET_LIENS: readonly RegExp[] = [
  // « code … 482913 », « code : 48 29 13 », « code is G-482913 »
  new RegExp(`${MOT_CODE}[^.\\n]{0,60}?(?<!\\d)(?:\\d[\\s-]?){4,8}(?!\\d)`),
  // « code : AB12-CD34 »
  new RegExp(`${MOT_CODE}\\s*(?:est|is|:)\\s*(?=[a-z-]*\\d)[a-z0-9-]{4,}`),
  // « 482913 est votre code », « 482 913 is your code »
  /(?<!\d)(?:\d[\s-]?){3,7}\d\s+(?:est|is)\b[^.\n]{0,30}\bcode\b/,
  // « Voici votre code. 482913 » : le nombre suit dans une autre phrase.
  /\b(?:votre|mon|your|my) code\b(?!\s+(?:postal|ape|naf|promo|de conduite))[^\n]{0,40}?(?<![\d/])\d{3}[\s-]?\d{1,5}(?![\d/])/,
  // « mdp : … », « Token: … »
  /\b(?:mdp|token|jeton|passcode)\b\s*(?:est\b|is\b|:|=)\s*\S{4,}/,
  /\b(?:code|lien)s? (?:de |d')(?:verification|connexion|confirmation|securite|validation|acces|activation|authentification)\b/,
  /\busage unique\b|\bone[- ]time\b|\bmagic link\b|\bsign[- ]?in link\b|\bidentifiants? de connexion\b/,
  /\b(?:verification|security|login|access|confirmation) code\b/,
  /\breinitialis\w*\b[^.\n]{0,40}\bmot de passe\b|\breset\b[^.\n]{0,20}\bpassword\b/,
  /\bmot de passe (?:provisoire|temporaire|oublie)\b|\b(?:mot de passe|password)\s*(?:est|is|:)/,
  /\bconfirme[rz]? votre (?:adresse|compte|e-?mail)\b|\bverify your\b/,
  // « mdp Tulipe22 » sans deux-points, « pwd: … », digicode.
  /\b(?:mdp|pwd)\b\s*:?\s*(?=\S*\d)\S{4,}/,
  /\bpwd\b\s*[:=]\s*\S{4,}/,
  /\bdigicode\b[^.\n]{0,20}?(?<!\d)\d{3,}/,
  // Un lien qui ouvre une session.
  /(?::\/\/|www\.)\S*(?:token|login|signin|sign-in|connexion|magic|reset|otp|verif|auth|activat)/,
];

/** « Your code: XKQPTR » : un code tout en lettres majuscules, reconnu avant la mise en minuscules. */
const CODE_EN_MAJUSCULES = /\b[Cc][Oo][Dd][Ee]\s*[:=]\s*[A-Z0-9-]{4,}(?![\wÀ-ÿ])/;

export function contientCodeOuLienDeConnexion(brut: string): boolean {
  const clair = enClair(brut);
  const t = normaliser(clair);
  return CODE_EN_MAJUSCULES.test(clair) || CODES_ET_LIENS.some((r) => r.test(t));
}

// Le doute, pour un expéditeur automatique seulement : un numéro de dossier ou un montant écrit par une
// personne reste lisible.
const INDICES_DE_CODE: readonly RegExp[] = [
  /\b(?:mdp|token|jeton|cles?|codes?|passcode|otp|pin|password|mot de passe)\b/,
  // Un nombre isolé de 4 à 8 chiffres, espaces et tirets admis. Un téléphone (10 chiffres) n'en est pas un.
  /(?<!\d[\s.-]?)\d(?:[\s.-]?\d){3,7}(?![\s.-]?\d)/,
  // Lettres et chiffres mêlés (« AB12CD34 »).
  /\b(?=[a-z0-9-]*\d)(?=[a-z0-9-]*[a-z])[a-z0-9-]{6,}\b/,
];

function ressembleAUnCode(brut: string): boolean {
  // NFKD : des chiffres de pleine largeur restent des chiffres.
  const t = normaliser(sansUrl(brut).normalize("NFKD"));
  return INDICES_DE_CODE.some((r) => r.test(t));
}

// Banque ou service connu écrivant sans en-tête : ce qui est daté, chiffré en argent ou annoncé n'est pas un code.
// Après « saisissez », « entrez », « tapez », une année ou un montant est peut-être le code : il n'est pas retiré.
const APRES_SAISIE = String.raw`(?<!\b(?:saisissez|saisir|entrez|entrer|tapez|taper|composez|enter)\b[^.\n|]{0,20})`;
const HORS_CODES: readonly RegExp[] = [
  /\bcodes? (?:postal|ape|naf|promo|du travail|de conduite|civil|penal)\b(?:\s*(?:est\b|:))?\s*(?:\d{4,5}[a-z]?\b)?/g,
  /\b(?:dossier|facture)\b(?:\s+(?:n ?[°o]\.?|numero))?\s*[:#]?\s*(?=[a-z-]*\d)[a-z0-9-]+/g,
  // « client » seul ne suffit pas : « n° » ou « : » doit l'accompagner.
  /(?:(?:\bn ?[°o]\.?|\bnumero) client\b|\bclient\b(?= *(?::|#|n ?[°o]|numero)))(?:\s*(?:n ?[°o]\.?|numero))?\s*[:#]?\s*(?=[a-z-]*\d)[a-z0-9-]+/g,
  /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-](?:\d{4}|\d{2}))\b/g,
  new RegExp(
    `${APRES_SAISIE}(?<![a-z0-9-])\\d{1,3}(?:[ .]?\\d{3})*(?:[.,]\\d{1,2})? ?(?:k?€|euros?\\b|eur\\b)`,
    "g",
  ),
  new RegExp(`${APRES_SAISIE}(?<![\\d-])(?:19|20)\\d{2}(?![\\d-])`, "g"),
  // Article de loi.
  /\barticles? [lrd]\.? ?\d{3,4}(?:-\d{1,3}){0,3}\b/g,
];

/** Numéros annoncés, lieux et quantités : retirés seulement si le message ne demande pas de taper un code. */
const HORS_CODES_SANS_CONSIGNE: readonly RegExp[] = [
  /\b(?:prise en charge|reference|ref\b\.?|formulaire|cerfa|n ?°)(?:\s*(?:n ?[°o]\.?|numero))?\s*[:#]?\s*(?=[a-z-]*\d)[a-z0-9-]+/g,
  // Certification enregistrée.
  /\b(?:rs|rncp) ?\d{3,6}\b/g,
  /\bsess(?:ion)?-\d{4}-\d{1,4}\b/g,
  /\b(?:salle|bureau|etage|batiment) \d{1,4}\b/g,
  /(?<![\d-])\d{1,4}(?: ?(?:bis|ter))?,? (?:rue|avenue|av\.|boulevard|bd|place|chemin|allee|impasse|quai|route|cours)\b/g,
  /(?<![\d-])\d{1,3}(?:[ .]?\d{3})* (?:collaborateurs?|salaries?|personnes?|employes?|agents?|stagiaires?|participants?|adherents?|entreprises?|heures?)\b/g,
];

const CONSIGNE_DE_CODE =
  /\b(?:saisissez|saisir|entrez|entrer|tapez|taper|composez|enter|codes?(?! (?:postal|ape|naf|promo|du travail|de conduite|civil|penal))|otp|pin|passcode|password|mot de passe|connexion|connecter|verification|authentification|pour (?:valider|confirmer|acceder))\b/;

const enMinuscules = (brut: string): string => normaliser(sansUrl(brut).normalize("NFKD"));

/** Le champ sans ce qui est annoncé comme autre chose qu'un code. */
function sansNumerosConnus(brut: string, consigne: boolean): string {
  const regles = consigne ? HORS_CODES : [...HORS_CODES_SANS_CONSIGNE, ...HORS_CODES];
  return regles.reduce((reste, r) => reste.replace(r, " | "), enMinuscules(brut));
}

/** Banque ou service : une forme courte juste après « saisissez », « entrez », « tapez ». */
const SAISIE_COURTE =
  /\b(?:[Ss]aisissez|[Ee]ntrez|[Tt]apez|[Cc]omposez|[Ee]nter)\b[^.\n]{0,20}?(?<![\w.,-])(?:\d{3}|[A-Z]{4,}(?![\wÀ-ÿ])|(?=[\w#!$%&*@]*\d)(?=[\w#!$%&*@]*[A-Za-z])[\w#!$%&*@]{4,})/;
/** Un champ d'un seul mot mêlant lettres, chiffres et signes (« Xk9#mP »). */
const MOT_A_SIGNES_SEUL = /^(?=\S*\d)(?=\S*[A-Za-z])(?=\S*[#!$%&*=+])\S{5,}$/;

/** Un champ fait d'un seul nombre de 4 à 8 chiffres : masqué quel que soit l'expéditeur. */
const NOMBRE_SEUL = /^(?:(?:re|tr|fwd?) ?: ?)*(?:\d[ .-]?){3,7}\d ?[.!]?$/i;
/** Formes courtes d'un robot : un champ d'un seul mot en capitales, ou un nombre de 3 chiffres hors montant. */
const MOT_EN_CAPITALES_SEUL = /^(?:(?:[Rr][Ee]|[Tt][Rr]|[Ff][Ww][Dd]?) ?: ?)*[A-Z]{5,10} ?[.!]?$/;
/** Mots courants écrits en capitales : ce ne sont pas des codes. */
const MOT_COURANT =
  /^(?:(?:re|tr|fwd?) ?: ?)*(?:rappel|urgent|relance|alerte|information|important|bonjour|convocation|facture|attention|notification|message|invitation|signature|confirmation|annulation|virement|releve|urssaf|cotisation) ?[.!]?$/i;
/** Seul chez une personne inconnue : une année proche ou un montant rond n'est pas un code. */
const ANNEE_OU_MONTANT_ROND =
  /^(?:(?:re|tr|fwd?) ?: ?)*(?:20[2-3]\d|[1-9]\d?[ .]?(?:00|000)) ?[.!]?$/i;
const motEnCapitales = (t: string): boolean =>
  MOT_EN_CAPITALES_SEUL.test(t) && !MOT_COURANT.test(t);
const TROIS_CHIFFRES = /(?<![\w.,/-]|\d )\d{3}(?![\w/-]|[.,]\d| \d| ?(?:%|€|\$|euros?\b|eur\b))/i;

/** L'objet et le résumé sans citation, en clair : chacun est jugé seul. */
function champs(m: MessageATrier): readonly string[] {
  const resume = enClair(m.summary);
  return [enClair(m.subject), extraitCourt(resume) ?? resume].map((c) =>
    sansUrl(c).normalize("NFKD"),
  );
}

function porteUnCode(m: MessageATrier): boolean {
  return contientCodeOuLienDeConnexion(`${m.subject}\n${m.summary}`);
}

/**
 * Objets d'un message de code. « Code entreprise : 1234567 », « code de sécurité sociale », « code de
 * validation du dossier » ou un lien vers un espace n'en sont pas.
 */
const OBJETS_DE_CODE: readonly RegExp[] = [
  /\b(?:code|lien)s? (?:de |d')(?:verification|connexion|confirmation|securite|validation|acces|activation|authentification)\b(?!\s+(?:sociale|(?:du|de la|de votre|des) (?:dossier|demande|formation|action|convention|facture))\b)/,
  /\b(?:verification|security|login|access|confirmation) code\b/,
  /\busage unique\b|\bone[- ]time\b|\bmagic link\b|\bsign[- ]?in link\b/,
  /\breinitialis\w*\b[^.]{0,40}\bmot de passe\b|\breset\b[^.]{0,20}\bpassword\b/,
  /\bmot de passe (?:provisoire|temporaire|oublie)\b/,
  /\b(?:votre|your) code\b(?!\s+(?:postal|ape|naf|promo|entreprise|client|du travail|de conduite|de securite sociale))/,
  /\b(?:code|otp|pin|passcode)\b\s*(?::|est\b|is\b)?\s*(?:\d[\s-]?){3,7}\d(?!\d)/,
  /(?<!\d)(?:\d[\s-]?){3,7}\d\s+(?:est|is)\b[^.]{0,30}\bcode\b/,
];

function objetPorteUnCode(m: MessageATrier): boolean {
  const t = normaliser(enClair(m.subject));
  return OBJETS_DE_CODE.some((r) => r.test(t));
}

const ADRESSE_ROBOT =
  /(?:^|[._+-])(?:no[._-]?reply|do[._-]?not[._-]?reply|ne[._-]?pas[._-]?repondre|mailer[._-]?daemon|postmaster)(?:$|[._+-])/;

function estRobot(adresse: string): boolean {
  return ADRESSE_ROBOT.test(adresse.slice(0, adresse.lastIndexOf("@")));
}

/**
 * Objet qui se présente comme une candidature, une demande de stage ou un devis : au début de l'objet, ou
 * par une formule nette. Texte déjà normalisé (minuscules, sans accents).
 */
const OBJET_DE_DEMANDE =
  /^(?:(?:re|tr|fwd?) ?: ?)*(?:(?:ma |mon )?(?:candidature|candidater|postuler|cv\b|demande (?:de |d')(?:stage|alternance|apprentissage|devis|emploi)|recherche (?:de |d')(?:un )?(?:stage|alternance|apprentissage)|stage\b|alternance\b|devis\b))|\bcandidature spontanee\b|\bdemande de (?:stage|devis)\b/;

/** Ce que dit un logiciel d'absence : une vraie réponse automatique, pas un simple envoi par une application. */
function estReponseDAbsence(entetes: Entetes): boolean {
  const lire = (n: string): string[] => (entetes[n] ?? []).map((v) => v.trim().toLowerCase());
  return (
    lire("auto-submitted").some((v) => v.startsWith("auto-replied")) ||
    lire("x-autoreply").some((v) => v !== "" && v !== "no") ||
    lire("x-autorespond").length > 0 ||
    lire("precedence").includes("auto_reply")
  );
}

/**
 * Une personne écrit-elle derrière une adresse « noreply » ? Candidature ou client avec pièce jointe, ou
 * objet de demande. Ne valent pas : grands services connus, lettres d'information, réponses d'absence.
 * `entetes: null` (illisibles) : dans le doute, oui. Les codes et les rapports sont écartés par l'appelant.
 */
export function estDemandeSousAdresseRobot(m: {
  readonly adresse: string;
  readonly objet: string;
  readonly categorie: Categorie;
  readonly aPieceJointe: boolean;
  readonly entetes: Entetes | null;
}): boolean {
  if (!estRobot(m.adresse) || estServiceConnu(m.adresse)) return false;
  if (m.entetes && (estNewsletter(m.entetes) || estReponseDAbsence(m.entetes))) return false;
  const objet = enClair(m.objet);
  if (estReponseAutomatique({ entetes: null, objet })) return false;
  return (
    (m.aPieceJointe && (m.categorie === "candidature" || m.categorie === "client-prospect")) ||
    OBJET_DE_DEMANDE.test(normaliser(objet))
  );
}

/** Adresses de service, pour le masquage SEULEMENT : elles n'écartent ni ne rangent rien. */
const ADRESSE_DE_SERVICE =
  /^(?:notifications?|alertes?|alerts?|securite|security|accounts?|verify|verification|auth|otp|login|connexion)(?:$|[._+-])/;

/** L'adresse de l'expéditeur, normalisée ; `null` si elle est illisible. */
export function adresseDe(m: MessageATrier): string | null {
  return (
    adresseExpediteur(champAdresse(m.fromAddress)) ?? adresseExpediteur(champAdresse(m.sender))
  );
}

/** Raison d'écarter ce message d'après son seul expéditeur, ou `null`. Ne vaut pas pour une boîte réservée. */
export function exclusionSansReseau(m: MessageATrier): RaisonExclusion | null {
  const adresse = adresseDe(m);
  if (!adresse) return "expediteur-illisible";
  if (estAdresseDeNotreDomaine(adresse)) return "notre-domaine";
  if (estRobot(adresse)) return porteUnCode(m) ? "code-connexion" : "robot";
  return null;
}

const PRECEDENCE_DE_LISTE = /^\s*(?:bulk|junk|list)\s*$/i;

const HOTE_AXION = /(?:^|\.)axion-ia\.(?:com|fr)$/i;

/** Un `List-Id` de notre domaine : notre boîte est un groupe qui l'ajoute à tout ce qu'elle reçoit. */
function estListeAxion(listId: string): boolean {
  const v = champAdresse(listId);
  return HOTE_AXION.test((/<([^<>]*)>\s*$/.exec(v)?.[1] ?? v).trim());
}

/** Toutes les cibles de ce `List-Unsubscribe` sont-elles chez nous ? Illisible : non. */
function desabonneChezNous(valeur: string): boolean {
  const cibles = [...champAdresse(valeur).matchAll(/<([^<>]*)>/g)].map((x) => x[1]!.trim());
  return (
    cibles.length > 0 &&
    cibles.every((c) => {
      try {
        const u = new URL(c);
        return HOTE_AXION.test(
          u.protocol === "mailto:" ? u.pathname.slice(u.pathname.lastIndexOf("@") + 1) : u.hostname,
        );
      } catch {
        return false;
      }
    })
  );
}

/** Une lettre d'un TIERS : les marques posées par une liste de notre domaine ne comptent pas. */
function estNewsletter(e: Entetes): boolean {
  const listes = e["list-id"] ?? [];
  const deTiers = listes.some((v) => !estListeAxion(v));
  const notreListe = listes.length > 0 && !deTiers;
  return (
    deTiers ||
    (e["list-unsubscribe"] ?? []).some((v) => !desabonneChezNous(v)) ||
    (!notreListe && (e["precedence"] ?? []).some((v) => PRECEDENCE_DE_LISTE.test(v)))
  );
}

/**
 * Réponse automatique au sens des autres relevés (`estReponseAutomatique`), sauf `Precedence: bulk/list/junk`
 * seul : c'est la marque d'un envoi en nombre, traité comme une newsletter (donc avec ses exceptions).
 *
 * L'objet n'est PAS donné : les en-têtes sont lus, eux seuls décident. « Absence à la formation de jeudi »,
 * écrit par une personne, doit rester visible ; une vraie réponse d'absence sans en-tête aussi, dans le doute.
 */
function estAutomatique(entetes: Entetes): boolean {
  const e = {
    ...entetes,
    precedence: (entetes["precedence"] ?? []).filter((v) => !PRECEDENCE_DE_LISTE.test(v)),
  };
  return estReponseAutomatique({ entetes: e, objet: "" });
}

const ADRESSES_AXION = /[^\s<>"',;:()]+@(?:[\w-]+\.)*axion-ia\.(?:com|fr)(?![\w-]|\.\w)/gi;
const EN_TETES_DESTINATAIRE = [
  "to",
  "cc",
  "bcc",
  "delivered-to",
  "x-delivered-to",
  "x-original-to",
  "x-forwarded-to",
  "envelope-to",
  "x-envelope-to",
];

/**
 * Une copie cachée n'est écrite ni dans `To` ni dans `Cc`. Deux autres traces la montrent parfois : le « for »
 * d'un `Received`, et le `List-Id` d'une adresse de groupe de notre domaine (`dpo.axion-ia.com`).
 */
function destinatairesDeTransport(entetes: Entetes): string[] {
  const recus = (entetes["received"] ?? []).flatMap((v) =>
    [...champAdresse(v).matchAll(/\bfor\s+(<[^<>]*>|[^\s;]+)/gi)].map((x) => x[1]!),
  );
  const groupes = (entetes["list-id"] ?? [])
    .filter(estListeAxion)
    .map((v) => champAdresse(v).replace(/([\w-]+)\.(axion-ia\.(?:com|fr))/gi, "$1@$2"));
  return [...recus, ...groupes];
}

/** Nos adresses qui ont reçu le message : liste Zoho d'abord, puis en-têtes (copie cachée, alias). */
function nosAdresses(m: MessageATrier, entetes: Entetes | null): string[] {
  const champs = [
    m.toAddress ?? "",
    m.ccAddress ?? "",
    ...EN_TETES_DESTINATAIRE.flatMap((n) => entetes?.[n] ?? []),
    ...(entetes ? destinatairesDeTransport(entetes) : []),
  ];
  return champs.flatMap((c) => champAdresse(c).toLowerCase().match(ADRESSES_AXION) ?? []);
}

/** Boîtes réservées : demandes de droits, handicap, accessibilité. Ni objet ni extrait gardés. */
const BOITES_RESERVEES = /^(?:dpo|handicap|accessibilite)(?:\+[^@]*)?@/;

// Rapports envoyés par les serveurs de messagerie (DMARC, RFC 7489 ; TLS, RFC 8460). Il faut l'objet normalisé
// ET une seconde preuve. L'objet est ancré au début : une réponse ou un transfert écrit par une personne reste.
const OBJET_RAPPORT =
  /^(?:\[preview\]\s*)?(?:dmarc aggregate\s+)?report domain:\s*\S.*?\breport-id:/i;
const BOITE_DMARC = /^dmarc(?:\+[^@]*)?@/;
/** Types qu'aucun logiciel de courrier ne donne à un message écrit par une personne. */
const TYPE_RAPPORT =
  /^\s*(?:application\/(?:x-)?(?:gzip|zip|zip-compressed|tlsrpt\+(?:gzip|json))\b|multipart\/report\s*;[^]*report-type\s*=\s*"?(?:feedback-report|tlsrpt)\b)/i;

function objetDeRapport(objet: string | null | undefined): boolean {
  return OBJET_RAPPORT.test(enClair(objet));
}

function enTeteDeRapport(e: Entetes): boolean {
  return (
    (e["tls-report-domain"]?.length ?? 0) > 0 ||
    (e["tls-report-submitter"]?.length ?? 0) > 0 ||
    (e["content-type"] ?? []).some((v) => TYPE_RAPPORT.test(v))
  );
}

/** Rapport automatique ? Ne vaut pas pour une boîte réservée : l'appelant le vérifie d'abord. */
export function estRapportAutomatique(m: MessageATrier, entetes: Entetes | null): boolean {
  return (
    objetDeRapport(m.subject) &&
    (nosAdresses(m, entetes).some((a) => BOITE_DMARC.test(a)) ||
      (entetes !== null && enTeteDeRapport(entetes)))
  );
}

/** Même règle sur une ligne déjà inscrite, dont les en-têtes ne sont pas gardés : objet ET boîte dmarc@. */
export function estLigneDeRapport(objet: string, destinataire: string): boolean {
  return objetDeRapport(objet) && BOITE_DMARC.test(destinataire);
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

/** 320 caractères au plus ; la coupe ne laisse pas de demi-caractère. */
function destinataireCourt(adresse: string): string {
  return sansCaractereInvalide(adresse.slice(0, 320));
}

export function categoriser(
  m: MessageATrier,
  entetes: Entetes | null,
): { readonly categorie: Categorie; readonly destinataire: string } {
  const adresses = nosAdresses(m, entetes);
  const sensible = adresses.find((a) => BOITES_RESERVEES.test(a));
  if (sensible) return { categorie: "dpo-handicap", destinataire: destinataireCourt(sensible) };
  // Le résumé sans ce que la personne cite de nos propres messages.
  const texte = normaliser(`${enClair(m.subject)}\n${extraitCourt(enClair(m.summary)) ?? ""}`);
  return {
    categorie: MOTS.find(([, r]) => r.test(texte))?.[0] ?? "autre",
    destinataire: destinataireCourt(adresses[0] ?? `contact@${DOMAINE_AXION}`),
  };
}

// Publicité que les en-têtes ne disent pas. Peu de marques, et nettes : une personne écartée à tort ne serait
// vue nulle part, alors qu'une publicité gardée ne coûte qu'une ligne de plus.
const OBJET_PUBLICITAIRE =
  /(?:^|\s)[-−]\s?\d{1,2}\s?%|\bjusqu'a\s+[-−]?\s?\d{1,2}\s?%|\b(?:offres? (?:exclusive|limitee|flash)s?|ventes? flash)\b/;
const DESABONNEMENT = /\b(?:(?:se|vous) desabonner|desabonnez[- ]vous|unsubscribe)\b/;

function ressembleAUnePublicite(m: MessageATrier): boolean {
  const objet = normaliser(enClair(m.subject));
  // Une question posée dans l'objet : c'est peut-être une personne, elle reste visible.
  if (objet.includes("?")) return false;
  return (
    OBJET_PUBLICITAIRE.test(objet) ||
    DESABONNEMENT.test(`${objet}\n${normaliser(enClair(m.summary))}`)
  );
}

/**
 * Dans le Spam, tout message est gardé (onglet « Spam à vérifier ») sauf une publicité reconnue, seulement
 * comptée. Lettres d'information et messages automatiques sont écartés par leurs en-têtes, dans `classer`.
 * Une candidature, une demande réservée et une réponse ne sont jamais prises pour une publicité.
 */
export function aRetenirDuSpam(m: MessageATrier): boolean {
  const { categorie } = categoriser(m, null);
  if (categorie === "candidature" || categorie === "dpo-handicap") return true;
  return objetEstUneReponse(enClair(m.subject)) || !ressembleAUnePublicite(m);
}

/** Adressé à une boîte réservée ? `entetes: null` : d'après la liste Zoho seule, donc sans les copies cachées. */
export function pourBoiteReservee(m: MessageATrier, entetes: Entetes | null): boolean {
  return nosAdresses(m, entetes).some((a) => BOITES_RESERVEES.test(a));
}

/** Tient lieu d'adresse quand celle de l'expéditeur est illisible : la colonne ne peut pas être vide. */
export const ADRESSE_ILLISIBLE = "expediteur-illisible@message.invalid";

function nomAffiche(m: MessageATrier, automate: boolean): string | null {
  const de = champAdresse(m.fromAddress);
  const avantAdresse = /^(.*?)<[^<>]+>\s*$/.exec(de)?.[1] ?? "";
  const nom = sansUrl(avantAdresse.replace(/"/g, "").trim() || (m.sender ?? "").replace(/"/g, ""));
  if (!nom || nom.includes("@") || contientCodeOuLienDeConnexion(nom)) return null;
  if (automate && ressembleAUnCode(nom)) return null;
  return nom.slice(0, NOM_MAX);
}

/**
 * Le tri complet. `entetes: null` = illisibles après plusieurs essais : le message est gardé quand même,
 * sans objet ni extrait. Un message pour une boîte réservée n'est jamais exclu ni rangé, quel que soit son
 * expéditeur.
 *
 * Une adresse « noreply » ne suffit pas à ranger la demande d'une personne (`estDemandeSousAdresseRobot`).
 *
 * Messages automatiques et lettres : en réception, inscrits et rangés d'office (expéditeur, date, objet, jamais
 * d'extrait) ; dans le Spam, seulement comptés. Exception : un avis d'administration reste à traiter, sauf si
 * son objet porte le code.
 */
export function classer(
  m: MessageATrier,
  entetes: Entetes | null,
  dossier: Dossier = "reception",
): Tri {
  const { categorie, destinataire } = categoriser(m, entetes);
  const reserve = categorie === CATEGORIE_SANS_TEXTE;
  const adresse = adresseDe(m);
  if (!reserve) {
    if (!adresse) return { exclu: "expediteur-illisible" };
    if (estAdresseDeNotreDomaine(adresse)) return { exclu: "notre-domaine" };
  }
  const code = porteUnCode(m);
  const administration = !reserve && adresse !== null && estAdministration(adresse);
  const avis = administration && !objetPorteUnCode(m);
  // En-têtes illisibles : une copie cachée à une boîte réservée ne se verrait pas. Inscrit, sans texte.
  const rapport = !reserve && entetes !== null && estRapportAutomatique(m, entetes);
  // Un robot : par son adresse ou ses en-têtes. Un automate compte en plus les lettres.
  const robot =
    (adresse !== null &&
      (estRobot(adresse) || ADRESSE_DE_SERVICE.test(adresse.slice(0, adresse.lastIndexOf("@"))))) ||
    (entetes !== null && estAutomatique(entetes));
  const automate = robot || (entetes !== null && estNewsletter(entetes));
  const automatique = code ? "code-connexion" : "message-automatique";
  let rangement: MotifAutomatique | null = null;
  if (rapport) rangement = "rapport-automatique";
  else if (!reserve && !avis) {
    const personne =
      !code &&
      estDemandeSousAdresseRobot({
        adresse: adresse!,
        objet: m.subject,
        categorie,
        aPieceJointe: m.aPieceJointe === true,
        entetes,
      });
    if (!personne && (estRobot(adresse!) || (entetes && estAutomatique(entetes))))
      rangement = automatique;
    else if (
      entetes &&
      estNewsletter(entetes) &&
      categorie !== "candidature" &&
      !objetEstUneReponse(enClair(m.subject))
    ) {
      rangement = "lettre-information";
    }
  }
  if (rangement !== null && dossier === "spam") {
    return {
      exclu:
        rangement === "lettre-information"
          ? "newsletter"
          : rangement === "code-connexion"
            ? "code-connexion"
            : "robot",
    };
  }
  // Un rapport de messagerie, prouvé deux fois, porte des identifiants qui ne sont pas des codes.
  const textes = champs(m);
  const connu = administration || (adresse !== null && estServiceConnu(adresse));
  const consigne = CONSIGNE_DE_CODE.test(enMinuscules(`${m.subject}\n${m.summary}`));
  const nombreSeul = (t: string): boolean =>
    NOMBRE_SEUL.test(t) && (automate || connu || consigne || !ANNEE_OU_MONTANT_ROND.test(t));
  const doute =
    !rapport &&
    (textes.some(nombreSeul) ||
      (automate && ressembleAUnCode(`${m.subject}\n${m.summary}`)) ||
      (robot &&
        textes.some(
          (t) => motEnCapitales(t) || TROIS_CHIFFRES.test(sansNumerosConnus(t, consigne)),
        )) ||
      (connu &&
        (textes.some(
          (t) => motEnCapitales(t) || MOT_A_SIGNES_SEUL.test(t) || SAISIE_COURTE.test(t),
        ) ||
          [m.subject, m.summary].some((t) => ressembleAUnCode(sansNumerosConnus(t, consigne))))));
  const masquer = code || doute || reserve || entetes === null;
  const objet = sansUrl(m.subject);
  return {
    garde: {
      adresse: adresse ?? ADRESSE_ILLISIBLE,
      nom: nomAffiche(m, automate),
      objet: masquer || !objet ? null : objetEnregistre(objet),
      extrait: masquer || rangement !== null ? null : extraitCourt(sansUrl(m.summary)),
      categorie: administration && categorie !== "candidature" ? "autre" : categorie,
      destinataire,
      rangement,
    },
  };
}
