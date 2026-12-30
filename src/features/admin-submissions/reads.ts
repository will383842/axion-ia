/**
 * `admin-submissions/reads.ts` — **LA LECTURE DES SOUMISSIONS, SANS SESSION.**
 *
 * ⚠️ **CE FICHIER N'EST PAS UN MODULE `"use server"`, ET C'EST TOUT LE POINT.**
 *    Dans un fichier de Server Actions, *chaque export devient un point d'entrée
 *    réseau*. Une lecture sans garde de session exportée depuis `actions.ts`
 *    serait donc appelable par n'importe qui, depuis un navigateur. Elle vit ici,
 *    où seul du code serveur peut l'importer.
 *
 * ═══ POURQUOI ELLE EXISTE ═══
 *
 * `listSubmissionsAction` commençait par `requireAdminReadSession()`, qui appelle
 * `auth()` — et `auth()` lit un **cookie de navigateur**. La boîte de réception
 * (`admin-inbox/queries.ts:88`) passait par cette action, donc **elle exigeait
 * une session de navigateur**.
 *
 * Un appel MCP n'en a pas. Il porte un secret partagé dans un en-tête, pas un
 * cookie. Sans cette extraction, l'outil `axionia.inbox.recent` ne pouvait pas
 * exister — c'est le constat d'audit qui a créé le lot 4a : « la couche service
 * d'Axion-IA, déclarée existante et réutilisable, l'était pour un agrégateur sur
 * six ».
 *
 * ═══ CE QUE CETTE EXTRACTION NE FAIT PAS ═══
 *
 * ⚠️ **ELLE N'ÉLARGIT RIEN.** Le corps est déplacé *sans une modification*, et
 *    `listSubmissionsAction` garde sa garde à l'identique : elle appelle
 *    désormais cette fonction, après avoir vérifié la session. Tout appelant qui
 *    passait par l'action continue d'être gardé exactement comme avant.
 *
 *    L'habilitation du canal MCP est portée **ailleurs** — par le secret partagé
 *    du handler et par le profil du socle —, jamais par ce fichier. Le défaut
 *    qu'on ferme ici est l'inverse du défaut #871 (« le rôle `reader` voyait le
 *    hub de facturation que la secrétaire ne voyait pas ») : la garde ne doit ni
 *    disparaître, ni diverger selon le chemin d'appel.
 */

import { prisma } from "@/lib/prisma";
import {
  etapeLaPlusAvancee,
  type EtapeApporteur,
} from "@/lib/commercial-application/etape-apporteur";
import { lirePii } from "./pii-tolerante";

import {
  listSubmissionsSchema,
  buildSubmissionsWhere,
  normalizeSearch,
  matchSubmissionSearch,
  type ListSubmissionsInput,
} from "./query";
import { canalPartnersOuvert } from "@/server/partners-sync/config";
import type {
  SubmissionType,
  SubmissionStatus,
  Locale,
  Prisma,
} from "../../../prisma/generated/client";

export interface SubmissionListItem {
  id: string;
  type: SubmissionType;
  status: SubmissionStatus;
  locale: Locale;
  companyName: string;
  contactName: string;
  contactEmail: string;
  /** Téléphone déchiffré (2026-08-13 — colonne Téléphone du listing). Null si absent. */
  contactPhone: string | null;
  /** Extrait du contenu (details.message, tronqué à 300 caractères) pour
   *  l'afficher directement dans le listing (demande Will 2026-08-13). */
  messageExtrait: string | null;
  sector: string | null;
  assignedTo: string | null;
  submittedAt: Date;
  // Sprint Notif Infra 2026-05-26 / fix P1-2 — champs reply system pour
  // afficher les badges Sans réponse / Répondu (N) / Échec dans le listing.
  replyCount: number;
  needsAttention: boolean;
  archivedAt: Date | null;
  /** Corbeille (2026-07-10) — non null = soft-deleted (dans la corbeille). */
  deletedAt: Date | null;
  lastRepliedAt: Date | null;
  /** Status delivery de la DERNIÈRE reply (null si aucune). */
  lastReplyStatus: string | null;
  /** Form v2 (2026-05-28) — type fin extrait de details.unifiedType. Les 5
   * nouveaux types (presse, recrutement, speaker, investisseur, support_client)
   * sont stockés en DB comme SubmissionType.contact + details.unifiedType. */
  unifiedType: string | null;
  /** details.subType — le slug de la formation (devis express des fiches) ou la
   * granularité fine (audit-flash, chatbot…). C'est LE contexte que la boîte de
   * réception affichait « — » alors qu'il était en base (relevé P1-08). */
  subType: string | null;
  /** details.origine — `ecran-1-du-dossier`, `saisie-manuelle`… Dit si l'absence
   * d'accusé de réception automatique est VOULUE (cf. `lib/contact/accuse-attendu`). */
  origine: string | null;
  /**
   * details.sansSuiteAt — horodatage du classement « sans suite ».
   *
   * 🔑 CE N'EST PAS UN SYNONYME D'ARCHIVÉ, et c'est tout l'intérêt. Les deux
   * écrivent `status: archived` (une seule vérité pour l'état du dossier),
   * mais « archivé » veut dire « rangé » et « sans suite » veut dire « on a
   * décidé de ne pas donner suite ». Sans cette marque, la console ne sait plus
   * distinguer un dossier qu'on a écarté d'un dossier qu'on a simplement rangé.
   */
  sansSuiteAt: string | null;
  /**
   * details.pretASignerAt — horodatage du clic « prêt à signer » (INT-T22), qui a
   * transmis le candidat à Axion Partners.
   *
   * ⚠️ Exposé sous un AUTRE NOM que la clé, et c'est voulu : le cliquet des
   * écrivains (`pnpm partners:cliquet-ecrivains`) tient toute construction de la
   * clé `pretASignerAt` pour une écriture de la marque, qui doit émettre
   * `candidature.recue`. Un lecteur la lit, il ne la reconstruit pas.
   */
  pretASignerLe: string | null;
  /**
   * details.contratDemande.le — le candidat a cliqué « Je souhaite devenir apporteur d'affaires –
   * recevoir mon contrat » dans l'e-mail « après notre échange » (ISO). Pour une liste regroupée par
   * personne : la demande la plus RÉCENTE de toutes ses lignes (`listerPersonnesApporteurs`).
   */
  contratDemandeLe: string | null;
  /**
   * Combien de lignes la MÊME personne occupe dans ce périmètre (≥ 1).
   *
   * 🔑 `1` pour toute liste non regroupée : le champ dit toujours la vérité,
   * il ne vaut jamais `null` « parce qu'on ne regroupe pas ici ». Un champ
   * facultatif aurait forcé chaque lecteur à décider quoi faire du vide.
   */
  lignesDeLaPersonne: number;
  /** L'étape la plus avancée de la personne — `null` hors périmètre apporteurs. */
  etape: EtapeApporteur | null;
  /**
   * Fiche du tunnel vidéo : `contactName` ne porte QUE le prénom (le nom n'est
   * pas demandé). La liste le range alors dans la colonne « Prénom ».
   */
  prenomSeul?: boolean;
}

export interface SubmissionListResult {
  items: SubmissionListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  /**
   * Le canal Partners est ouvert : « Prêt à signer » n'est proposé qu'à cette condition
   * (INT-T22). Lu ICI et non dans la page, que la garde d'inertie interdit (R4).
   */
  transmissionPartnersOuverte: boolean;
}

// Plafond partagé par les deux lectures en mémoire (recherche, regroupement
// par personne). Une boîte admin ne l'approche pas : voir la mesure R1.
const SCAN_CAP = 2000;

// Sélection partagée liste + recherche.
const SELECT_LISTE = {
  id: true,
  type: true,
  status: true,
  locale: true,
  companyName: true,
  contactName: true,
  contactEmail: true,
  contactPhone: true,
  sector: true,
  assignedTo: true,
  submittedAt: true,
  replyCount: true,
  needsAttention: true,
  archivedAt: true,
  deletedAt: true,
  lastRepliedAt: true,
  contactEmailHash: true,
  // Form v2 — `details` JSON contient unifiedType (le champ `type` DB n'a que
  // 5 valeurs enum, vs 12 types unifiés).
  details: true,
  // Dernière reply → lastReplyStatus (badge "Échec envoi").
  replies: {
    orderBy: { repliedAt: "desc" },
    take: 1,
    select: { deliveryStatus: true },
  },
} satisfies Prisma.SubmissionSelect;

/**
 * L'état d'envoi de la DERNIÈRE réponse d'une fiche (`null` si aucune) : la même ligne que
 * `lastReplyStatus` dans la liste. Aucun droit décidé ici : l'appelant a déjà vérifié la session.
 */
export async function lireStatutDernierEnvoi(submissionId: string): Promise<string | null> {
  const derniere = await prisma.submissionReply.findFirst({
    where: { submissionId },
    orderBy: { repliedAt: "desc" },
    select: { deliveryStatus: true },
  });
  return derniere?.deliveryStatus ?? null;
}

/** `details.contratDemande.le` s'il est une date lisible (ISO), sinon `null`. */
function contratDemandeDe(details: Record<string, unknown> | null): string | null {
  const d = details?.["contratDemande"];
  const le = d && typeof d === "object" ? (d as { le?: unknown }).le : undefined;
  return typeof le === "string" && !Number.isNaN(Date.parse(le)) ? le : null;
}

// Mappe une ligne DB → SubmissionListItem. DÉCHIFFRE le PII : contactName /
// contactEmail sont stockés chiffrés (enc:v1) par le formulaire ; decryptPii
// est un no-op sur les valeurs en clair (leads chatbot) → sûr partout.
const mapRow = (s: Prisma.SubmissionGetPayload<{ select: typeof SELECT_LISTE }>) => {
  const details =
    s.details && typeof s.details === "object" && !Array.isArray(s.details)
      ? (s.details as Record<string, unknown>)
      : null;
  const unifiedType =
    details && typeof details.unifiedType === "string" ? details.unifiedType : null;
  const subType = details && typeof details.subType === "string" ? details.subType : null;
  const origine = details && typeof details.origine === "string" ? details.origine : null;
  const sansSuiteAt =
    details && typeof details.sansSuiteAt === "string" ? details.sansSuiteAt : null;
  const pretASignerLe =
    details && typeof details.pretASignerAt === "string" ? details.pretASignerAt : null;
  const contratDemandeLe = contratDemandeDe(details);
  const rawMessage = details && typeof details.message === "string" ? details.message.trim() : "";
  return {
    id: s.id,
    type: s.type,
    status: s.status,
    locale: s.locale,
    companyName: s.companyName,
    contactName: lirePii(s.contactName, "liste"),
    contactEmail: lirePii(s.contactEmail, "liste"),
    contactPhone: s.contactPhone ? lirePii(s.contactPhone, "liste") : null,
    messageExtrait: rawMessage
      ? rawMessage.length > 300
        ? `${rawMessage.slice(0, 300)}…`
        : rawMessage
      : null,
    sector: s.sector,
    assignedTo: s.assignedTo,
    submittedAt: s.submittedAt,
    replyCount: s.replyCount,
    needsAttention: s.needsAttention,
    archivedAt: s.archivedAt,
    deletedAt: s.deletedAt,
    lastRepliedAt: s.lastRepliedAt,
    lastReplyStatus: s.replies[0]?.deliveryStatus ?? null,
    unifiedType,
    subType,
    origine,
    sansSuiteAt,
    pretASignerLe,
    contratDemandeLe,
    lignesDeLaPersonne: 1,
    etape: null,
    prenomSeul: details?.["vsl"] !== undefined && details?.["vsl"] !== null,
  };
};

/**
 * **TOUTES les personnes du périmètre apporteurs**, une ligne par personne, sans
 * pagination (plafond de lecture : 2000 lignes). `listSubmissions` la découpe en
 * pages ; la liste par étape (`liste-apporteurs-par-etape.ts`) en a besoin entière
 * pour compter et filtrer AVANT de découper.
 *
 * ── UNE LIGNE PAR PERSONNE ───────────────────────────────────────────────
 *
 * La console montrait une ligne par FORMULAIRE : une personne qui laisse ses
 * cinq champs, revient valider l'écran 1, puis envoie son dossier complet
 * occupait trois lignes. Mesuré le 19/09 (R2) : 2 personnes sur 2 lignes.
 *
 * 🔑 REGROUPEMENT EN MÉMOIRE, ET C'EST UN CHOIX MESURÉ. Un `groupBy` SQL
 * paginerait en base, mais il rassemblerait TOUS les `contactEmailHash` nuls
 * dans un seul groupe — c'est-à-dire cinq personnes distinctes fondues en une
 * (R3 : 5 lignes sur 17 sans empreinte). La population entière du périmètre
 * tient en 17 lignes, et grandit de 5 à 8 par mois (R1) : le plafond de 2000
 * laisse vingt ans de marge, et le jour où il serait atteint la liste serait
 * TRONQUÉE, pas fausse.
 *
 * Avec une recherche libre, on filtre d'abord en mémoire (texte déchiffré), puis on
 * regroupe de la même façon : les compteurs comptent des personnes.
 */
export interface OptionsPersonnesApporteurs {
  /** Personnes (clé = empreinte d'e-mail, sinon `id:<id>`) à ne pas rendre : déjà dans les actifs. */
  readonly exclureCles?: ReadonlySet<string>;
  /** Ne garder que les personnes dont la ligne représentative est rangée (archivée). */
  readonly seulementRangees?: boolean;
}

/** La clé d'une personne : l'empreinte quand elle existe, l'identifiant sinon. */
const clePersonne = (l: { id: string; contactEmailHash: string | null }): string =>
  l.contactEmailHash ?? `id:${l.id}`;

/**
 * Les clés des personnes d'une vue, SANS déchiffrer (on ne lit que l'id et
 * l'empreinte). Ignore la recherche libre : sert à savoir « cette personne est-elle
 * déjà dans les actifs ? », pas à filtrer un texte.
 */
export async function clesPersonnesApporteurs(parsed: ListSubmissionsInput): Promise<Set<string>> {
  const lignes = await prisma.submission.findMany({
    where: buildSubmissionsWhere({ ...parsed, search: undefined }),
    take: SCAN_CAP,
    select: { id: true, contactEmailHash: true },
  });
  return new Set(lignes.map(clePersonne));
}

/**
 * Combien de personnes dans une vue, sans déchiffrer quoi que ce soit (même
 * regroupement que `listerPersonnesApporteurs`, mais on ne lit que l'id,
 * l'empreinte et `archivedAt`). Avec une recherche libre, le texte est chiffré :
 * on retombe sur la lecture complète (seul cas coûteux, volontaire).
 */
export async function compterPersonnesApporteurs(
  parsed: ListSubmissionsInput,
  options: OptionsPersonnesApporteurs = {},
): Promise<number> {
  if (normalizeSearch(parsed.search)) {
    return (await listerPersonnesApporteurs(parsed, options)).length;
  }
  const lignes = await prisma.submission.findMany({
    where: buildSubmissionsWhere(parsed),
    orderBy: { submittedAt: parsed.tri === "ancien" ? "asc" : "desc" },
    take: SCAN_CAP,
    select: { id: true, contactEmailHash: true, archivedAt: true },
  });
  const premiere = new Map<string, { archivedAt: Date | null }>();
  for (const l of lignes) {
    const cle = clePersonne(l);
    if (!premiere.has(cle)) premiere.set(cle, l);
  }
  let n = 0;
  for (const [cle, l] of premiere) {
    if (options.exclureCles?.has(cle)) continue;
    if (options.seulementRangees && l.archivedAt === null) continue;
    n += 1;
  }
  return n;
}

export async function listerPersonnesApporteurs(
  parsed: ListSubmissionsInput,
  options: OptionsPersonnesApporteurs = {},
): Promise<SubmissionListItem[]> {
  const where = buildSubmissionsWhere(parsed);
  const searchQ = normalizeSearch(parsed.search);
  const lignes = await prisma.submission.findMany({
    where,
    orderBy: { submittedAt: parsed.tri === "ancien" ? "asc" : "desc" },
    take: SCAN_CAP,
    select: SELECT_LISTE,
  });

  // Clé : l'empreinte quand elle existe, l'identifiant sinon. 🔑 Se replier
  // sur l'id isole la ligne au lieu de la confondre avec les autres orphelines
  // — une personne de trop vaut mieux que deux personnes fondues en une.
  const cleDe = (l: (typeof lignes)[number]): string => clePersonne(l);

  // Avec une recherche, on trouve d'abord les PERSONNES dont une ligne correspond (texte
  // déchiffré), puis on regroupe TOUTES les lignes de ces personnes : l'étape la plus avancée
  // ne dépend pas de la ligne qui a répondu à la recherche, et la personne est comptée une fois.
  const clesTrouvees = searchQ
    ? new Set(lignes.filter((l) => matchSubmissionSearch(mapRow(l), searchQ)).map(cleDe))
    : null;

  const groupes = new Map<string, typeof lignes>();
  for (const l of lignes) {
    const cle = cleDe(l);
    if (clesTrouvees && !clesTrouvees.has(cle)) continue;
    const g = groupes.get(cle);
    if (g) g.push(l);
    else groupes.set(cle, [l]);
  }

  // `lignes` est déjà trié selon `tri` : le premier élément de chaque groupe est
  // la ligne la plus récente (ou la plus ancienne), et l'ordre d'insertion des
  // groupes suit celui des personnes. Rien à retrier.
  // Avec une recherche, la ligne montrée est la première qui CORRESPOND (pas une autre ligne de la
  // même personne) ; l'étape, elle, reste calculée sur toutes les lignes du groupe.
  const gardes = [...groupes.entries()].filter(
    ([cle, g]) =>
      !options.exclureCles?.has(cle) && (!options.seulementRangees || g[0]!.archivedAt !== null),
  );
  return gardes.map(([, g]) => {
    const montree =
      (searchQ ? g.find((l) => matchSubmissionSearch(mapRow(l), searchQ)) : undefined) ?? g[0]!;
    // La demande de contrat vit sur la ligne qui a reçu l'e-mail, pas forcément sur la ligne montrée :
    // on lit TOUTES les lignes de la personne, la plus récente l'emporte.
    const demandes = g
      .map((l) => contratDemandeDe(l.details as Record<string, unknown> | null))
      .filter((x): x is string => x !== null)
      .sort();
    const ecrites = g
      .map((l) => l.lastRepliedAt)
      .filter((x): x is Date => !!x)
      .sort((a, b) => a.getTime() - b.getTime());
    return {
      ...mapRow(montree),
      // Notre dernière réponse écrite, toutes lignes de la personne confondues.
      lastRepliedAt: ecrites[ecrites.length - 1] ?? null,
      contratDemandeLe: demandes.length > 0 ? (demandes[demandes.length - 1] as string) : null,
      lignesDeLaPersonne: g.length,
      etape: etapeLaPlusAvancee(g),
    };
  });
}

/**
 * **LE CORPS DE `listSubmissionsAction`, MOT POUR MOT, MOINS SA GARDE.**
 *
 * Ne l'appeler que depuis un contexte qui a DÉJÀ établi le droit de lire :
 * `listSubmissionsAction` (session de navigateur) ou le handler `/api/mcp`
 * (secret partagé). Ce fichier ne décide d'aucun droit — c'est la règle du
 * contrat d'adaptateur : « ne jamais décider d'un droit ».
 */
export async function listSubmissions(
  input: Partial<ListSubmissionsInput> = {},
): Promise<SubmissionListResult> {
  const parsed = listSubmissionsSchema.parse(input);

  // Un SEUL constructeur de `where`, partagé avec l'export CSV (cf. `./query`).
  //
  // NB : la recherche par email/nom N'EST PAS un filtre SQL. `contactEmail` /
  // `contactName` sont chiffrés au repos (AES-GCM, IV aléatoire → non
  // déterministe), donc un `contains` SQL ne matche jamais. On filtre en mémoire
  // après déchiffrement (voir plus bas). `companyName` reste en clair.
  const where = buildSubmissionsWhere(parsed);
  const select = SELECT_LISTE;

  const searchQ = normalizeSearch(parsed.search);

  let mapped: ReturnType<typeof mapRow>[];
  let total: number;
  // ── UNE LIGNE PAR PERSONNE, sur le seul périmètre apporteurs ───────────
  if (parsed.perimetre === "apporteurs" && !searchQ) {
    const personnes = await listerPersonnesApporteurs(parsed);
    const debut = (parsed.page - 1) * parsed.pageSize;
    return {
      items: personnes.slice(debut, debut + parsed.pageSize),
      // Le total compte des PERSONNES, pas des lignes : sinon la pagination
      // annoncerait des pages qui n'existent pas.
      total: personnes.length,
      page: parsed.page,
      pageSize: parsed.pageSize,
      totalPages: Math.max(1, Math.ceil(personnes.length / parsed.pageSize)),
      transmissionPartnersOuverte: canalPartnersOuvert(),
    };
  }

  if (searchQ) {
    // Scan borné des plus récents (matchant les AUTRES filtres) → déchiffre →
    // filtre + pagine en mémoire. Une boîte admin dépasse rarement ce plafond.
    const scanned = await prisma.submission.findMany({
      where,
      orderBy: { submittedAt: parsed.tri === "ancien" ? "asc" : "desc" },
      take: SCAN_CAP,
      select,
    });
    const filtered = scanned.map(mapRow).filter((r) => matchSubmissionSearch(r, searchQ));
    total = filtered.length;
    const start = (parsed.page - 1) * parsed.pageSize;
    mapped = filtered.slice(start, start + parsed.pageSize);
  } else {
    const [count, items] = await Promise.all([
      prisma.submission.count({ where }),
      prisma.submission.findMany({
        where,
        orderBy: { submittedAt: parsed.tri === "ancien" ? "asc" : "desc" },
        skip: (parsed.page - 1) * parsed.pageSize,
        take: parsed.pageSize,
        select,
      }),
    ]);
    total = count;
    mapped = items.map(mapRow);
  }

  return {
    items: mapped,
    total,
    page: parsed.page,
    pageSize: parsed.pageSize,
    totalPages: Math.max(1, Math.ceil(total / parsed.pageSize)),
    transmissionPartnersOuverte: canalPartnersOuvert(),
  };
}
