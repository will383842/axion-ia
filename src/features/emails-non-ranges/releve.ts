// E-MAILS NON RANGÉS : le relevé (lot du 28/12/2026, PR 2).
//
// Un message est « non rangé » si son identifiant Zoho n'est dans aucune des quatre tables de réponses, même
// si son expéditeur a une fiche. Ce relevé les inscrit dans `emails_non_ranges` pour qu'un humain les voie.
//
// ── Ce qu'il ne fait JAMAIS (verrouillé par `aucun-envoi-possible.spec.ts`) ─
//   · envoyer, notifier, enfiler une tâche, créer une fiche : le graphe d'imports n'y mène pas ;
//   · écrire ailleurs que dans `emails_non_ranges` et `settings`, ni supprimer une ligne ;
//   · lire le corps d'un message ou une pièce jointe ; modifier la boîte (GET seulement) ;
//   · journaliser autre chose que des nombres et des noms d'erreurs.
//
// ── Un passage, pour la réception puis pour le Spam (curseurs séparés) ─────
//   1. liste du plus ancien au plus récent depuis le curseur moins 2 h ; premier passage : 7 décembre 2026 ;
//      un message de moins de 45 minutes attend, pour laisser passer les autres relevés ;
//   2. exclusions sans réseau, messages déjà rangés ou déjà inscrits, adresses mises à l'écart ;
//   3. en-têtes, 200 lectures au plus par passage ; tri (`classer.ts`) ; chiffrement ; écriture ;
//   4. curseur, identifiants exclus du recouvrement (ni relus ni recomptés) et compte rendu, ensemble.
// Puis le retrait automatique (`retrait.ts`).
//
// Un message illisible 5 fois pendant 24 h est inscrit sans objet ni extrait : jamais abandonné.
//
// ── Interrupteur `EMAILS_NON_RANGES_ENABLED` (WORKER seulement), éteint par défaut ─
//   `true` : actif. `essai` : lit et compte, sans rien écrire ni avancer. Toute autre valeur : rien, ni
//   réseau ni base.
//
// ⚠️ Tourne dans le WORKER (tsx, hors Next) : ni `server-only`, ni `@/env`, ni Sentry.

import { empreintesConnues } from "@/features/admin-emails/zoho-envoyes/personnes-connues";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import {
  estTableOuColonneAbsente,
  type Entetes,
} from "@/lib/commercial-application/reponse-entrante";
import { encryptPii, isEncryptedPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import {
  creerClientZohoMail,
  lireConfigZohoMail,
  type ClientZohoMail,
  type ClientZohoMailContact,
  type MessageZoho,
} from "@/server/zoho-mail/client";
import type { MotifRangement, RaisonExclusion } from "./categories";
import type {
  CategorieNonRange as Categorie,
  DossierNonRange as Dossier,
  SituationNonRange as Situation,
} from "./valeurs";
import { chiffrerTexteOuNull } from "./chiffrer-texte";
import {
  aRetenirDuSpam,
  adresseDe,
  classer,
  exclusionSansReseau,
  type MessageGarde,
} from "./classer";
import {
  ajouterExclusions,
  jourDeParis,
  pourLEcran,
  type CompteRendu,
  type NombresParRaison,
} from "./compte-rendu-releve";
import { CLE_COMPTE_RENDU, chargerCompteRendu } from "./compte-rendu-lecture";
import { identifiantsRanges } from "./rapprochement";
import { retirerLignesRangees } from "./retrait";

export const INTERRUPTEUR = "EMAILS_NON_RANGES_ENABLED";
export type ModeReleve = "actif" | "essai" | "eteint";
export function modeReleve(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ModeReleve {
  const v = env[INTERRUPTEUR];
  return v === "true" ? "actif" : v === "essai" ? "essai" : "eteint";
}

/** Clés de la table `settings` : un curseur par dossier, et le compte rendu lu par l'écran. */
export const CLES_ETAT = {
  reception: "emails-non-ranges.curseur",
  spam: "emails-non-ranges.curseur-spam",
  compteRendu: CLE_COMPTE_RENDU,
} as const;

/** Début de la reprise : 7 décembre 2026, minuit à Paris. */
export const DEBUT_REPRISE = new Date("2026-12-06T23:00:00Z");
const CHEVAUCHEMENT_MS = 2 * 60 * 60 * 1000;
const ATTENTE_MS = 45 * 60 * 1000;
export const LECTURES_ENTETES_MAX = 200;
const ECHECS_MAX = 5;
const ECHECS_DUREE_MIN_MS = 24 * 60 * 60 * 1000;
/** Au-delà, c'est Zoho (ou la base) qui ne répond plus, pas un message : le passage s'arrête. */
const ECHECS_DE_SUITE_MAX = 10;
/** La file est partagée (un seul passage à la fois) : un Zoho très lent ne doit pas retenir les autres. */
const DUREE_MAX_MS = 4 * 60 * 1000;

/** Le client Zoho, réduit à ce que ce relevé a le droit d'appeler : ni contenu, ni dossier « Envoyés ». */
export type ClientReleve = Pick<ClientZohoMail, "listerMessagesRecus" | "lireEntetes"> &
  Pick<ClientZohoMailContact, "listerMessagesIndesirables">;

export interface BilanDossier {
  /** La liste n'a pas pu être lue : rien n'a bougé, repris au passage suivant. */
  readonly injoignable?: true;
  readonly lus: number;
  /** Lignes écrites (en essai : lignes qui l'auraient été). */
  readonly enregistres: number;
  readonly categories: Partial<Record<Categorie, number>>;
  readonly dejaRanges: number;
  readonly dejaConnus: number;
  readonly exclus: NombresParRaison;
  readonly enAttente: number;
  readonly illisibles: number;
  readonly complet: boolean;
  readonly plafond: boolean;
  readonly bloque: boolean;
}

export interface BilanPassage {
  readonly mode: ModeReleve;
  readonly suspendu?:
    "eteint" | "build" | "config-absente" | "cle-absente" | "table-absente" | "base-illisible";
  readonly reception?: BilanDossier;
  readonly spam?: BilanDossier;
  readonly retires?: Record<MotifRangement, number>;
}

let configAbsenteDite = false;

function dire(quoi: string): void {
  console.warn(`[emails-non-ranges] ${quoi}`);
}

// ── État d'un dossier ───────────────────────────────────────────────────────

interface Etat {
  readonly depuis: Date | null;
  /** Identifiants examinés et non inscrits, encore dans le recouvrement : ni relus ni recomptés. */
  readonly vus: ReadonlySet<string>;
  /** Échecs par message : nombre, et date du premier. */
  readonly echecs: Readonly<Record<string, { readonly n: number; readonly a: string }>>;
}

/** Une panne de base LÈVE (passage suspendu) : repartir du 7 décembre fausserait les comptes. */
async function lireEtat(dossier: Dossier): Promise<Etat> {
  const ligne = await prisma.setting.findUnique({
    where: { key: CLES_ETAT[dossier] },
    select: { value: true },
  });
  const v = (ligne?.value ?? {}) as { depuis?: unknown; vus?: unknown; echecs?: unknown };
  const t = typeof v.depuis === "string" ? Date.parse(v.depuis) : NaN;
  const echecs: Record<string, { n: number; a: string }> = {};
  for (const [id, e] of Object.entries((v.echecs ?? {}) as Record<string, unknown>)) {
    const { n, a } = (e ?? {}) as { n?: unknown; a?: unknown };
    if (typeof n === "number" && typeof a === "string") echecs[id] = { n, a };
  }
  return {
    depuis: Number.isFinite(t) ? new Date(t) : null,
    vus: new Set(Array.isArray(v.vus) ? v.vus.filter((x) => typeof x === "string") : []),
    echecs,
  };
}

// ── Écriture d'une ligne ────────────────────────────────────────────────────

/** 🔑 Sans clé, `encryptPii` rend le texte EN CLAIR : on lève, rien n'est écrit. */
function chiffrer(clair: string | null): string | null {
  const chiffre = chiffrerTexteOuNull(clair);
  if (chiffre !== null && !isEncryptedPii(chiffre)) throw new Error("chiffrement indisponible");
  return chiffre;
}

type Issue = "enregistre" | "deja-connu" | "adresse-ecartee";

async function enregistrer(
  dossier: Dossier,
  m: MessageZoho,
  g: MessageGarde,
  fromEmailHash: string,
  internetMessageId: string | null,
  situation: Situation,
  essai: boolean,
): Promise<Issue> {
  if (internetMessageId) {
    // Le même message sous un autre identifiant Zoho : il a changé de dossier.
    const jumeau = await prisma.emailNonRange.findFirst({
      where: { internetMessageId, fromEmailHash },
      select: { id: true, dossier: true },
    });
    if (jumeau) {
      if (!essai && dossier === "reception" && jumeau.dossier === "spam") {
        await sortirDuSpam(jumeau.id, m);
      }
      return "deja-connu";
    }
  }
  // Relu juste avant d'écrire : une demande d'effacement a pu arriver pendant le passage.
  if (await prisma.emailOpposition.findFirst({ where: ecartee([fromEmailHash]) })) {
    return "adresse-ecartee";
  }
  const data = {
    zohoMessageId: m.messageId,
    zohoFolderId: m.folderId || null,
    internetMessageId,
    dossier,
    recuLe: m.receivedAt,
    fromEmailHash,
    adresseChiffree: chiffrer(g.adresse)!, // jamais vide : lue par `adresseDe`
    nomChiffre: chiffrer(g.nom),
    objetChiffre: chiffrer(g.objet),
    extraitChiffre: chiffrer(g.extrait),
    categorie: g.categorie,
    destinataire: g.destinataire,
    situation,
    aPieceJointe: m.aPieceJointe === true,
  };
  if (essai) return "enregistre";
  try {
    await prisma.emailNonRange.create({ data, select: { id: true } });
    return "enregistre";
  } catch (e) {
    if ((e as { code?: unknown } | null)?.code === "P2002") return "deja-connu";
    throw e;
  }
}

function ecartee(empreintes: readonly string[]) {
  return { emailHash: { in: [...empreintes] }, effacementDemandeLe: { not: null } };
}

async function sortirDuSpam(id: string, m: MessageZoho): Promise<void> {
  await prisma.emailNonRange.update({
    where: { id },
    data: {
      dossier: "reception" satisfies Dossier,
      zohoMessageId: m.messageId,
      zohoFolderId: m.folderId || null,
    },
  });
}

/** Le `Message-ID`, sans caractère de contrôle (la base les refuse), 500 caractères au plus. */
function messageIdInternet(entetes: Entetes): string | null {
  const brut = entetes["message-id"]?.[0] ?? "";
  return (
    brut
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim()
      .slice(0, 500) || null
  );
}

// ── Un dossier ──────────────────────────────────────────────────────────────

interface Passage {
  readonly client: ClientReleve;
  readonly maintenant: Date;
  readonly essai: boolean;
  /** Échéance réelle (horloge du processus). */
  readonly finMs: number;
  lectures: number;
}

const BILAN_VIDE: BilanDossier = {
  lus: 0,
  enregistres: 0,
  categories: {},
  dejaRanges: 0,
  dejaConnus: 0,
  exclus: {},
  enAttente: 0,
  illisibles: 0,
  complet: true,
  plafond: false,
  bloque: false,
};

async function releverDossier(p: Passage, dossier: Dossier): Promise<BilanDossier> {
  const { client, maintenant, essai } = p;
  const etat = await lireEtat(dossier);
  const depuis = new Date(
    Math.max(DEBUT_REPRISE.getTime(), etat.depuis ? etat.depuis.getTime() - CHEVAUCHEMENT_MS : 0),
  );
  const options = { plusAnciensDabord: true } as const;
  let liste: Awaited<ReturnType<ClientReleve["listerMessagesRecus"]>>;
  try {
    liste =
      dossier === "reception"
        ? await client.listerMessagesRecus(depuis, options)
        : await client.listerMessagesIndesirables(depuis, options);
  } catch (e) {
    dire(`dossier ${dossier} illisible (${nomErreurNeutre(e)}) : repris au passage suivant.`);
    return { ...BILAN_VIDE, injoignable: true };
  }

  const limite = new Date(maintenant.getTime() - ATTENTE_MS);
  const nouveaux = liste.messages.filter((m) => !etat.vus.has(m.messageId));
  const murs = nouveaux
    .filter((m) => m.receivedAt <= limite)
    .sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime());

  // ── Ce que la base sait déjà, en une fois ─────────────────────────────────
  const aRegarder = murs.flatMap((m) => {
    if (exclusionSansReseau(m)) return [];
    const adresse = adresseDe(m)!;
    return [{ id: m.messageId, adresse, empreinte: hashEmailForLookup(adresse)! }];
  });
  const empreinteDe = new Map(aRegarder.map((x) => [x.id, x.empreinte]));
  const empreintes = [...new Set(aRegarder.map((x) => x.empreinte))];
  const ids = aRegarder.map((x) => x.id);
  const [ranges, inscrits, oppositions, connues] = await Promise.all([
    identifiantsRanges(ids),
    prisma.emailNonRange.findMany({
      where: { zohoMessageId: { in: ids } },
      select: { id: true, zohoMessageId: true, dossier: true },
    }),
    prisma.emailOpposition.findMany({ where: ecartee(empreintes), select: { emailHash: true } }),
    empreintesConnues(empreintes, new Map(aRegarder.map((x) => [x.empreinte, x.adresse]))),
  ]);
  const inscrit = new Map(inscrits.map((l) => [l.zohoMessageId, l]));
  const aLEcart = new Set(oppositions.map((o) => o.emailHash));

  // ── Message par message, du plus ancien au plus récent ────────────────────
  const exclus: NombresParRaison = {};
  const exclusParJour: Record<string, NombresParRaison> = {};
  const categories: Partial<Record<Categorie, number>> = {};
  const vus = new Set(etat.vus);
  const echecs = { ...etat.echecs };
  /** Le plus ancien message non réglé : le curseur ne le dépasse pas. */
  let enSuspens: Date | null = null;
  let enregistres = 0;
  let dejaRanges = 0;
  let dejaConnus = 0;
  let illisibles = 0;
  let echecsDeSuite = 0;
  let plafond = false;
  const lecturesAvant = p.lectures;

  const exclure = (m: MessageZoho, raison: RaisonExclusion): void => {
    vus.add(m.messageId);
    delete echecs[m.messageId];
    exclus[raison] = (exclus[raison] ?? 0) + 1;
    const jour = (exclusParJour[jourDeParis(m.receivedAt)] ??= {});
    jour[raison] = (jour[raison] ?? 0) + 1;
  };
  const inscrire = async (
    m: MessageZoho,
    entetes: Entetes | null,
    empreinte: string,
  ): Promise<void> => {
    const tri = classer(m, entetes);
    if ("exclu" in tri) return exclure(m, tri.exclu);
    const issue = await enregistrer(
      dossier,
      m,
      tri.garde,
      empreinte,
      entetes ? messageIdInternet(entetes) : null,
      connues.has(empreinte) ? "connu" : "inconnu",
      essai,
    );
    if (issue === "adresse-ecartee") return exclure(m, issue);
    delete echecs[m.messageId];
    if (issue === "deja-connu") {
      vus.add(m.messageId); // sous un autre identifiant : ses en-têtes ne sont pas relus
      dejaConnus += 1;
      return;
    }
    enregistres += 1;
    categories[tri.garde.categorie] = (categories[tri.garde.categorie] ?? 0) + 1;
  };

  for (const m of murs) {
    const exclu = exclusionSansReseau(m);
    if (exclu) {
      exclure(m, exclu);
      continue;
    }
    const empreinte = empreinteDe.get(m.messageId)!;
    if (ranges.has(m.messageId)) {
      dejaRanges += 1;
      continue;
    }
    const ligne = inscrit.get(m.messageId);
    if (ligne) {
      if (!essai && dossier === "reception" && ligne.dossier === "spam") {
        await sortirDuSpam(ligne.id, m);
      }
      dejaConnus += 1;
      continue;
    }
    if (aLEcart.has(empreinte)) {
      exclure(m, "adresse-ecartee");
      continue;
    }
    if (dossier === "spam" && !aRetenirDuSpam(m)) {
      exclure(m, "spam-autre");
      continue;
    }
    if (p.lectures >= LECTURES_ENTETES_MAX || Date.now() >= p.finMs) {
      plafond = true;
      enSuspens ??= m.receivedAt;
      break;
    }
    p.lectures += 1;
    try {
      await inscrire(m, await client.lireEntetes(m.folderId, m.messageId), empreinte);
      echecsDeSuite = 0;
    } catch (e) {
      if (estTableOuColonneAbsente(e)) throw e;
      const avant = echecs[m.messageId];
      const n = (avant?.n ?? 0) + 1;
      const a = avant?.a ?? maintenant.toISOString();
      echecs[m.messageId] = { n, a };
      if (
        !essai &&
        n >= ECHECS_MAX &&
        maintenant.getTime() - Date.parse(a) >= ECHECS_DUREE_MIN_MS
      ) {
        try {
          await inscrire(m, null, empreinte);
          continue;
        } catch (e2) {
          if (estTableOuColonneAbsente(e2)) throw e2;
        }
      }
      illisibles += 1;
      enSuspens ??= m.receivedAt;
      dire(`un message n'a pas pu être lu ou inscrit (${nomErreurNeutre(e)}) : il sera repris.`);
      if (++echecsDeSuite >= ECHECS_DE_SUITE_MAX) break;
    }
  }

  // ── Curseur ───────────────────────────────────────────────────────────────
  // Jamais en arrière : un message en suspens est au pire dans le recouvrement, donc relu.
  const dernierLu = liste.messages.reduce((max, m) => Math.max(max, m.receivedAt.getTime()), 0);
  const but = Math.min(
    limite.getTime(),
    liste.complet ? Infinity : dernierLu,
    enSuspens ? enSuspens.getTime() : Infinity,
  );
  // Un dossier qui n'a rien pu lire parce que l'autre a pris tout le plafond n'est pas bloqué : il attend son tour.
  const tourPasse = p.lectures > lecturesAvant;
  const ancien = etat.depuis?.getTime() ?? DEBUT_REPRISE.getTime();
  const curseur = new Date(Math.max(ancien, but));
  const bloque =
    ((plafond && tourPasse) || !liste.complet) &&
    etat.depuis !== null &&
    curseur.getTime() <= ancien;
  if (bloque) dire(`dossier ${dossier} : le curseur n'avance plus, à regarder.`);

  const bilan: BilanDossier = {
    lus: liste.messages.length,
    enregistres,
    categories,
    dejaRanges,
    dejaConnus,
    exclus,
    enAttente: nouveaux.length - murs.length,
    illisibles,
    complet: liste.complet,
    plafond,
    bloque,
  };
  if (essai) return bilan;

  const debutSuivant = curseur.getTime() - CHEVAUCHEMENT_MS;
  const encoreLus = new Set(
    liste.messages.filter((m) => m.receivedAt.getTime() >= debutSuivant).map((m) => m.messageId),
  );
  const detail: CompteRendu = {
    ...ajouterExclusions(await chargerCompteRendu(), dossier, exclusParJour, maintenant),
    [dossier]: {
      passeLe: maintenant.toISOString(),
      curseur: curseur.toISOString(),
      complet: bilan.complet,
      plafond,
      bloque,
      illisibles,
      enAttente: bilan.enAttente,
    },
  };
  const compteRendu = { ...detail, ...pourLEcran(detail, maintenant) };
  const valeur = {
    depuis: curseur.toISOString(),
    vus: [...vus].filter((id) => encoreLus.has(id)),
    echecs: Object.fromEntries(Object.entries(echecs).filter(([id]) => encoreLus.has(id))),
  };
  // Ensemble ou pas du tout : sinon un exclu serait compté deux fois.
  await prisma.$transaction([
    prisma.setting.upsert({
      where: { key: CLES_ETAT[dossier] },
      create: {
        key: CLES_ETAT[dossier],
        value: valeur,
        description: `Relevé des e-mails non rangés (${dossier}) : début du prochain passage.`,
      },
      update: { value: valeur },
    }),
    prisma.setting.upsert({
      where: { key: CLES_ETAT.compteRendu },
      create: {
        key: CLES_ETAT.compteRendu,
        value: compteRendu,
        description: "Relevé des e-mails non rangés : compte rendu affiché dans la console.",
      },
      update: { value: compteRendu },
    }),
  ]);
  return bilan;
}

// ── Le passage ──────────────────────────────────────────────────────────────

export async function passerEmailsNonRanges(
  opts: {
    readonly maintenant?: Date;
    readonly client?: ClientReleve;
    readonly env?: Readonly<Record<string, string | undefined>>;
  } = {},
): Promise<BilanPassage> {
  const mode = modeReleve(opts.env);
  if (mode === "eteint") return { mode, suspendu: "eteint" };
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return { mode, suspendu: "build" };
  if (!isEncryptedPii(encryptPii("essai"))) {
    dire("clé de chiffrement absente : rien n'est lu ni écrit.");
    return { mode, suspendu: "cle-absente" };
  }
  let client = opts.client;
  if (!client) {
    const config = lireConfigZohoMail();
    if (!config) {
      if (!configAbsenteDite) dire("variables ZOHO_MAIL_* absentes du worker : rien n'est relevé.");
      configAbsenteDite = true;
      return { mode, suspendu: "config-absente" };
    }
    client = creerClientZohoMail(config);
  }

  const maintenant = opts.maintenant ?? new Date();
  const essai = mode === "essai";
  const passage: Passage = {
    client,
    maintenant,
    essai,
    finMs: Date.now() + DUREE_MAX_MS,
    lectures: 0,
  };
  try {
    await prisma.emailNonRange.findFirst({ select: { id: true } }); // table présente ?
    const reception = await releverDossier(passage, "reception");
    const spam = await releverDossier(passage, "spam");
    let retires: BilanPassage["retires"];
    if (!essai) {
      try {
        retires = await retirerLignesRangees(maintenant);
      } catch (e) {
        dire(`retrait automatique interrompu (${nomErreurNeutre(e)}) : repris au passage suivant.`);
      }
    }
    return { mode, reception, spam, ...(retires ? { retires } : {}) };
  } catch (e) {
    if (estTableOuColonneAbsente(e)) {
      dire("table absente (migration pas encore jouée) : passage reporté.");
      return { mode, suspendu: "table-absente" };
    }
    dire(`passage interrompu (${nomErreurNeutre(e)}) : repris au suivant.`);
    return { mode, suspendu: "base-illisible" };
  }
}
