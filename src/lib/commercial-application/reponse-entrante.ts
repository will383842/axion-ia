// RÉPONSES ENTRANTES DES CANDIDATS APPORTEURS — les règles, en module PUR (2026-09-27).
//
// Décision de Will du 2026-09-27 : quand une personne invitée à l'échange
// répond par e-mail à son invitation, la console doit le savoir — la fiche et
// la liste affichent « A répondu le JJ/MM », et ses rappels s'arrêtent.
//
// Ce module ne lit rien et n'écrit rien : il dit si un message est une réponse
// AUTOMATIQUE, il taille l'objet et l'extrait, il reconnaît l'adresse de
// l'expéditeur. Le relevé vit dans `features/commercial-application/
// reponses-entrantes-apporteur.ts`, le client Zoho dans `server/zoho-mail/`.
//
// ── Pourquoi garder une réponse automatique, sans arrêter les rappels ─────
// Un « je suis absent jusqu'au 12 » n'est pas une réponse de la personne :
// elle n'a rien lu. Arrêter ses rappels sur un message de son logiciel lui
// ferait perdre l'invitation. On le GARDE quand même (marqué `auto`) : la fiche
// dit ainsi pourquoi un rappel est parti alors que « quelque chose » est
// arrivé, et Will voit la date de retour annoncée.

import { decoderEntites } from "@/lib/email/apercu-lecteur";

/** Longueur maximale de l'objet enregistré (colonne `VARCHAR(500)`). */
export const LONGUEUR_OBJET_MAX = 500;
/** Longueur maximale de l'extrait affiché — jamais le corps complet. */
export const LONGUEUR_EXTRAIT_MAX = 300;

/** En-têtes d'un message, noms en minuscules → valeurs (un en-tête peut se répéter). */
export type Entetes = Readonly<Record<string, readonly string[]>>;

/** Normalise une table d'en-têtes : noms en minuscules, valeurs en tableau de chaînes. */
export function normaliserEntetes(brut: unknown): Entetes {
  const sortie: Record<string, string[]> = {};
  if (!brut || typeof brut !== "object" || Array.isArray(brut)) return sortie;
  for (const [nom, valeur] of Object.entries(brut as Record<string, unknown>)) {
    const valeurs = (Array.isArray(valeur) ? valeur : [valeur])
      .filter((v): v is string | number => typeof v === "string" || typeof v === "number")
      .map(String);
    const cle = nom.trim().toLowerCase();
    sortie[cle] = [...(sortie[cle] ?? []), ...valeurs];
  }
  return sortie;
}

function valeurs(e: Entetes, nom: string): string[] {
  return (e[nom] ?? []).map((v) => v.trim().toLowerCase());
}

/**
 * Objets typiques d'une réponse automatique, en français et en anglais. Ancrés
 * en DÉBUT d'objet : « Re: absence de réponse ? » écrit par une personne ne
 * doit pas passer pour un message de logiciel.
 */
const OBJETS_AUTOMATIQUES: readonly RegExp[] = [
  /^(re\s*:\s*)?r[ée]ponse automatique\b/i,
  /^(re\s*:\s*)?(message|r[ée]ponse)\s+d'absence\b/i,
  /^(re\s*:\s*)?absen(ce|t)\b/i,
  /^(re\s*:\s*)?auto(matic)?[\s-]?(reply|response|réponse)\b/i,
  /^(re\s*:\s*)?out of (the )?office\b/i,
  /^(re\s*:\s*)?(je suis |i am |i'm )?(actuellement )?(absent|away)\b/i,
  /^(re\s*:\s*)?accus[ée] de r[ée]ception\b/i,
  /^(re\s*:\s*)?(delivery status notification|undeliverable|mail delivery failed)\b/i,
];

/**
 * Le message est-il une réponse AUTOMATIQUE ?
 *
 * Par ordre de fiabilité :
 *   · `Auto-Submitted` (RFC 3834) autre que `no` ;
 *   · `X-Autoreply`, `X-Autorespond` ;
 *   · `Precedence: auto_reply | bulk | junk | list` ;
 *   · à défaut d'en-têtes lisibles, l'OBJET.
 */
export function estReponseAutomatique(msg: {
  readonly entetes: Entetes | null;
  readonly objet: string;
}): boolean {
  const e = msg.entetes;
  if (e) {
    if (valeurs(e, "auto-submitted").some((v) => v !== "" && v !== "no")) return true;
    if (valeurs(e, "x-autoreply").some((v) => v !== "" && v !== "no")) return true;
    if (valeurs(e, "x-autorespond").length > 0) return true;
    // ⚠️ PAS `X-Auto-Response-Suppress` : Exchange le pose aussi sur des
    // messages écrits par une personne. Il demande de ne pas LUI répondre
    // automatiquement ; il ne dit pas que le message l'est.
    if (valeurs(e, "precedence").some((v) => /^(auto_reply|bulk|junk|list)$/.test(v))) return true;
  }
  return OBJETS_AUTOMATIQUES.some((r) => r.test(msg.objet.trim()));
}

/** L'adresse d'un expéditeur — « Camille <camille@exemple.fr> » ou nue —, normalisée ; `null` si illisible. */
export function adresseExpediteur(brut: string | null | undefined): string | null {
  if (!brut) return null;
  const chevrons = /<([^<>\s]+@[^<>\s]+)>/.exec(brut);
  const candidate = (chevrons ? chevrons[1]! : brut).trim().toLowerCase();
  return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(candidate) ? candidate : null;
}

/** Coupe sur une frontière de mot, ajoute « … » si le texte a été raccourci. */
function tailler(texte: string, max: number): string {
  if (texte.length <= max) return texte;
  const coupe = texte.slice(0, max - 1);
  const espace = coupe.lastIndexOf(" ");
  return `${(espace > max * 0.6 ? coupe.slice(0, espace) : coupe).trimEnd()}…`;
}

/** L'objet enregistré : espaces repliés, ≤ 500 caractères, « (sans objet) » si vide. */
export function objetEnregistre(brut: string | null | undefined): string {
  const t = decoderEntites(brut ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return t ? tailler(t, LONGUEUR_OBJET_MAX) : "(sans objet)";
}

/**
 * Début de la citation du message d'origine — « Le 27 sept. 2026 à 19:30,
 * Axion-IA a écrit : », « On Sat, Sep 27, 2026 at … wrote: », « ----- Message
 * d'origine ----- », « De : ». Ce qui suit n'est pas la réponse de la personne :
 * c'est NOTRE invitation qu'elle cite.
 */
const DEBUT_CITATION =
  /\s(le\s.{4,80}?a\s[ée]crit\s?:|on\s.{4,80}?wrote\s?:|-{2,}\s?(message d'origine|original message|forwarded message)|de\s?:\s.{1,120}?envoy[ée]\s?:|from\s?:\s.{1,120}?sent\s?:)/i;

/**
 * L'extrait affiché : le résumé que Zoho donne du corps, SANS la citation de
 * l'invitation, espaces repliés, ≤ 300 caractères. `null` s'il ne reste rien.
 */
export function extraitCourt(resume: string | null | undefined): string | null {
  const plat = ` ${decoderEntites(resume ?? "")
    .replace(/\s+/g, " ")
    .trim()}`;
  const m = DEBUT_CITATION.exec(plat);
  const utile = (m ? plat.slice(0, m.index) : plat).trim();
  return utile ? tailler(utile, LONGUEUR_EXTRAIT_MAX) : null;
}

/**
 * L'erreur Prisma dit-elle que la table n'existe pas (P2021) ?
 *
 * Cas ATTENDU pendant l'heure qui suit la fusion : le worker atterrit ~50 min
 * avant que l'app ne joue la migration (`AGENTS.md`, « DEUX conteneurs »).
 * Pendant cette fenêtre, la table des réponses entrantes est absente — donc
 * vide, en vérité : rien n'a pu y être écrit.
 */
export function estTableAbsente(e: unknown): boolean {
  if (!e || typeof e !== "object") return false;
  const code = (e as { code?: unknown }).code;
  return code === "P2021";
}

/**
 * La table (P2021) OU une colonne (P2022) n'existe pas encore ? Même fenêtre « DEUX conteneurs » que
 * ci-dessus, pour les colonnes ajoutées par une migration additive (lot L5a) : le worker peut
 * atterrir avant que l'app ne joue la migration. Un code qui écrit ces colonnes s'arrête alors
 * SANS avancer son curseur.
 */
export function estTableOuColonneAbsente(e: unknown): boolean {
  if (!e || typeof e !== "object") return false;
  const code = (e as { code?: unknown }).code;
  return code === "P2021" || code === "P2022";
}

/**
 * Lien « Ouvrir dans Zoho » vers le message dans l'interface web. L'API ne
 * renvoie qu'une adresse d'API (`URI`) ; ce lien suit le format des permaliens
 * de l'interface (`/zm/#mail/folder/inbox/p/<messageId>`), sans garantie
 * contractuelle de Zoho — au pire il ouvre la boîte de réception.
 */
export function lienZoho(
  dc: string,
  zohoMessageId: string,
  dossier: "inbox" | "sent" | "spam" = "inbox",
): string {
  return `https://mail.zoho.${dc}/zm/#mail/folder/${dossier}/p/${encodeURIComponent(zohoMessageId)}`;
}

// ── Réponses des CONTACTS (lot L5b, 2026-12) ────────────────────────────────
// Fonctions PURES : le relevé `features/admin-submissions/reponses-entrantes-contact.ts` les
// appelle, la fiche du message les relit. Aucune lecture, aucune écriture ici.

/** Le texte entier gardé d'une réponse reçue : 20 000 caractères au plus, avant chiffrement (décision RGPD). */
export const LONGUEUR_CORPS_MAX = 20_000;

/** Notre domaine d'envoi : un message qui en vient n'est jamais une réponse d'une personne. */
export const DOMAINE_AXION = "axion-ia.com";

/** L'adresse de la sonde de livraison (lot L4e) : exclue de TOUS les relevés. */
export const ADRESSE_SONDE_LIVRAISON = `sonde-livraison@${DOMAINE_AXION}`;

/** L'adresse (déjà normalisée par `adresseExpediteur`) est-elle de NOTRE domaine, sous-domaines compris ? */
export function estAdresseDeNotreDomaine(adresse: string | null | undefined): boolean {
  if (!adresse) return false;
  const domaine = adresse.slice(adresse.lastIndexOf("@") + 1).toLowerCase();
  return domaine === DOMAINE_AXION || domaine.endsWith(`.${DOMAINE_AXION}`);
}

/** L'objet commence par « Re : » ou « RE: » (et rien d'autre : « Reçu » ni « Référence » n'en sont). */
export function objetEstUneReponse(objet: string | null | undefined): boolean {
  return /^\s*re\s*(\[\d+\])?\s*:/i.test(objet ?? "");
}

const ENTITES_NOMMEES: Readonly<Record<string, string>> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  hellip: "…",
  eacute: "é",
  egrave: "è",
  ecirc: "ê",
  agrave: "à",
  acirc: "â",
  ccedil: "ç",
  ocirc: "ô",
  ucirc: "û",
  ugrave: "ù",
  icirc: "î",
  euro: "€",
  laquo: "«",
  raquo: "»",
  rsquo: "’",
  lsquo: "‘",
  ndash: "–",
  mdash: "—",
};

function decoderToutesEntites(s: string): string {
  return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (tout, corps: string) => {
    if (corps[0] === "#") {
      const n =
        corps[1] === "x" || corps[1] === "X"
          ? parseInt(corps.slice(2), 16)
          : Number(corps.slice(1));
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    }
    return ENTITES_NOMMEES[corps.toLowerCase()] ?? tout;
  });
}

/**
 * Le TEXTE d'un message reçu en HTML : jamais le HTML lui-même n'est gardé ni affiché.
 * Les scripts, styles et commentaires sont retirés ; les paragraphes et les sauts de ligne
 * deviennent des retours à la ligne ; une citation (`<blockquote>`) garde son « > » en début de
 * ligne, ce qui permet à `separerCitation` de la replier. Espaces invisibles retirés.
 */
export function texteDepuisHtml(html: string | null | undefined): string {
  let t = html ?? "";
  t = t.replace(/<(script|style|head|title)\b[\s\S]*?<\/\1\s*>/gi, "");
  t = t.replace(/<!--[\s\S]*?-->/g, "");
  t = t.replace(/<br\s*\/?>/gi, "\n");
  t = t.replace(/<li\b[^>]*>/gi, "\n- ");
  t = t.replace(/<\/(p|div|li|tr|h[1-6]|table|ul|ol|pre)\s*>/gi, "\n");
  t = t.replace(/<(p|div|tr|h[1-6]|ul|ol|pre|table)\b[^>]*>/gi, "\n");
  // Citations : de la plus profonde à la plus externe, chaque ligne préfixée par « > ».
  const interieur = /<blockquote\b[^>]*>((?:(?!<blockquote\b)[\s\S])*?)<\/blockquote\s*>/i;
  for (let i = 0; i < 30 && interieur.test(t); i++) {
    t = t.replace(
      interieur,
      (_tout, dedans: string) =>
        `\n${dedans
          .replace(/<[^>]*>/g, "")
          .split("\n")
          .map((l) => `> ${l}`)
          .join("\n")}\n`,
    );
  }
  t = t.replace(/<[^>]*>/g, "");
  t = decoderToutesEntites(t);
  t = t
    .replace(/\r/g, "")
    .replace(/[\u00a0\u200b-\u200f\u2028-\u202f\u2060\u034f\ufeff]/g, " ")
    .replace(/\t/g, " ");
  const lignes = t.split("\n").map((l) => l.replace(/ {2,}/g, " ").trimEnd());
  return lignes
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Coupe le texte à `max` caractères (jamais au milieu d'une paire de substitution), « … » en fin si coupé. */
export function tronquerCorps(texte: string, max: number = LONGUEUR_CORPS_MAX): string {
  if (texte.length <= max) return texte;
  let fin = max - 1;
  const dernier = texte.charCodeAt(fin - 1);
  if (dernier >= 0xd800 && dernier <= 0xdbff) fin -= 1;
  return `${texte.slice(0, fin)}…`;
}

const CITATION_UNE_LIGNE = /^\s*-{0,}\s*(le|on)\s.{4,300}?(a\s[ée]crit|wrote)\s*-{0,}\s*:?\s*$/i;
const CITATION_SEPARATEUR =
  /^\s*-{2,}\s*(message d'origine|original message|forwarded message|message transf[ée]r[ée])/i;
const CITATION_ENTETE_DE = /^\s*(de|from)\s?:\s.+/i;
const CITATION_ENTETE_SUITE = /^\s*(envoy[ée]|sent|date|objet|subject|[àa]|to)\s?:/i;

/**
 * Sépare ce que la personne a ÉCRIT de ce qu'elle CITE de notre message. La citation commence à la
 * première marque reconnue : « Le … a écrit : », « On … wrote: », « ----- Message d'origine -----»,
 * un bloc « De : … Envoyé : », ou une ligne commençant par « > ». Aucune marque : tout est la
 * réponse. Le texte n'est jamais modifié ni raccourci : `reponse` + `citation` redonnent l'entier.
 */
export function separerCitation(texte: string): {
  readonly reponse: string;
  readonly citation: string | null;
} {
  const lignes = texte.split("\n");
  let coupe = -1;
  for (let i = 0; i < lignes.length && coupe < 0; i++) {
    const l = lignes[i] ?? "";
    const suivante = lignes[i + 1] ?? "";
    if (/^\s*>/.test(l) || CITATION_SEPARATEUR.test(l) || CITATION_UNE_LIGNE.test(l)) coupe = i;
    else if (CITATION_UNE_LIGNE.test(`${l} ${suivante}`) && /^\s*-{0,}\s*(le|on)\s/i.test(l))
      coupe = i;
    else if (CITATION_ENTETE_DE.test(l)) {
      const proches = lignes.slice(i + 1, i + 5);
      if (proches.some((x) => CITATION_ENTETE_SUITE.test(x))) coupe = i;
    }
  }
  if (coupe < 0) return { reponse: texte.trim(), citation: null };
  const reponse = lignes.slice(0, coupe).join("\n").trim();
  const citation = lignes.slice(coupe).join("\n").trim();
  return { reponse, citation: citation || null };
}

const MESSAGE_ID_REPONSE = /<reponse-([A-Za-z0-9]{8,40})@axion-ia\.com>/g;

/** Le `Message-ID` que le lot L4f pose sur une réponse partie de la console. */
export function messageIdDeReponse(idReponse: string): string {
  return `<reponse-${idReponse}@${DOMAINE_AXION}>`;
}

/**
 * Les identifiants de nos réponses (`SubmissionReply.id`) que ce message désigne par ses en-têtes
 * `In-Reply-To` puis `References`, sans doublon, dans cet ordre. Vide si aucun : le message ne
 * répond pas à une de NOS réponses (ou l'en-tête n'a pas survécu au relais).
 */
export function idReponseDepuisEntetes(entetes: Entetes | null | undefined): string[] {
  if (!entetes) return [];
  const vus = new Set<string>();
  for (const nom of ["in-reply-to", "references"]) {
    for (const valeur of entetes[nom] ?? []) {
      for (const m of valeur.matchAll(MESSAGE_ID_REPONSE)) {
        if (m[1]) vus.add(m[1]);
      }
    }
  }
  return [...vus];
}
