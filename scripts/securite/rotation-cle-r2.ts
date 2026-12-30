/**
 * ROTATION DE LA CLÉ PII : les fichiers chiffrés dans R2 (#2464, fiche 4). Procédure : docs/runbooks/R30-rotation-cle-pii.md.
 *
 * Usage (dans le conteneur du worker, depuis /app, ou depuis un clone du dépôt ; avec DATABASE_URL, les variables R2_*,
 * PII_ENCRYPTION_KEY = NOUVELLE clé, PII_ENCRYPTION_KEYS_LECTURE = ANCIENNE clé et PII_EMPREINTE_SECRET posé) :
 *   node_modules/.bin/tsx scripts/securite/rotation-cle-r2.ts                          # essai (par défaut) : n'écrit rien
 *   … rotation-cle-r2.ts --appliquer --limite 1   # réécrit une seule facture
 *   … rotation-cle-r2.ts --appliquer              # réécrit les factures
 *   … rotation-cle-r2.ts --inventaire             # en plus : tout le compartiment, 4 octets par objet
 *
 * Factures : réécrites sur place, à condition que l'objet n'ait pas changé (`If-Match`), après contrôle de l'empreinte
 * gardée en base et relecture ; une facture déjà sous la clé courante est comparée aussi à cette empreinte. Son des visios : JAMAIS réécrit, seulement compté.
 * Ce script ne supprime aucun objet. Il n'affiche que des nombres et des noms d'objets.
 *
 * `--appliquer` est REFUSÉ, avant toute écriture, sans les deux clés bien formées et différentes (`verifierCles`), sans
 * `PII_EMPREINTE_SECRET` (ou si la clé courante vaut sa valeur), ou
 * si le témoin de clé (`settings`, clé `visio.temoin-cle`) ne se déchiffre pas avec la clé courante. En essai, les
 * mêmes manques n'arrêtent pas le comptage mais empêchent de conclure.
 * Codes de sortie (priorité 2 > 1 > 3 > 0) : 2 = refus d'usage, rien n'est écrit ; 1 = anomalie ou échec ;
 * 3 = verdict non concluant ; 0 = verdict complet.
 *
 * L'image du worker copie ce fichier et ceux qu'il importe de `scripts/` (`Dockerfile.worker`).
 */
import { createHash } from "node:crypto";

import {
  chiffrerOctetsPii,
  cleQuiDechiffre,
  cleQuiDechiffreOctets,
  dechiffrerOctetsPii,
  decryptPii,
  ENTETE_OCTETS_V1,
} from "@/lib/pii-crypto";
import { FICHIERS_CHIFFRES, type FichierChiffre } from "@/lib/pii-fichiers-chiffres";
import { CLE_REGLAGE_TEMOIN, TEXTE_TEMOIN } from "@/server/visio/temoin-cle";

import { CODE, RefusArgument, verifierCles } from "./rotation-cle-pii";

const TYPE_CONTENU = "application/octet-stream";
/** Au-delà, une facture n'est pas lue (dépôt borné à 10 Mo, plus l'enveloppe de chiffrement). */
export const TAILLE_MAX_FACTURE_CHIFFREE = 11 * 1024 * 1024;
/** Son : nombre de noms affichés par genre de cas (des centaines d'objets par heure d'appel). */
const NOMS_AFFICHES_SON = 10;

export interface ObjetListe {
  cle: string;
  modifieLe: Date | null;
  taille: number;
  etag: string;
}
/** Le stockage vu par le script (injectable). VOLONTAIREMENT sans aucune fonction de suppression. */
export interface PortR2 {
  lister(prefixe: string, suite?: string): Promise<{ objets: ObjetListe[]; suite: string | null }>;
  /** `null` = l'objet n'existe pas. Une panne LÈVE. */
  entete(cle: string): Promise<{ taille: number; etag: string } | null>;
  /** `null` = l'objet a changé ou disparu depuis le relevé de `etag`. Une panne LÈVE. */
  lire(cle: string, etag: string, plage?: string): Promise<Buffer | null>;
  /** `false` = l'objet a changé ou disparu : rien n'a été écrit. */
  remplacer(cle: string, octets: Buffer, etag: string, contentType: string): Promise<boolean>;
}

export interface RapportPrefixe extends FichierChiffre {
  objets: number;
  courante: number;
  /** Trouvés sous une clé de lecture (l'ancienne), réécrits compris. */
  lecture: number;
  illisibles: number;
  nonAxb1: number;
  sansLigne: number;
  empreinteDifferente: number;
  /** Parmi `empreinteDifferente` : ceux déjà sous la clé courante (ils ne sont pas « restants »). */
  couranteDifferente: number;
  reecrits: number;
  conflits: number;
  /** Disparus entre la liste et la lecture. Son : purge en cours, sans objet. Facture : à instruire. */
  disparus: number;
  /** Nommés par la base (`cle_r2`) mais pas par la liste du stockage. */
  absents: number;
  /** Plus gros que la borne : jamais lus. */
  tropGros: number;
  plusAncien: Date | null;
  /** Noms d'objets (identifiants) des cas à instruire. */
  cas: {
    restants: string[];
    illisibles: string[];
    nonAxb1: string[];
    sansLigne: string[];
    empreinteDifferente: string[];
    conflits: string[];
    disparus: string[];
    absents: string[];
    tropGros: string[];
  };
}
type Genre = keyof RapportPrefixe["cas"];
export interface RapportR2 {
  mode: "essai" | "appliquer";
  prefixes: RapportPrefixe[];
  listeComplete: boolean;
  limite: number | null;
  inventaire?: Record<string, number>;
  /** Les `cle_r2` de la base ont été cherchés dans la liste du stockage. */
  baseComparee: boolean;
  /** Raisons pour lesquelles les clés ne sont pas prouvées (essai) : aucune conclusion possible. */
  nonProuve: string[];
}

/** Toutes les pages d'un préfixe. Rend `false` si la liste n'a pas pu être lue jusqu'au bout. */
async function parcourir(
  port: PortR2,
  prefixe: string,
  traiter: (o: ObjetListe) => Promise<void>,
): Promise<boolean> {
  let suite: string | undefined;
  for (;;) {
    let page: Awaited<ReturnType<PortR2["lister"]>>;
    try {
      page = await port.lister(prefixe, suite);
    } catch {
      return false;
    }
    for (const o of page.objets) await traiter(o);
    if (page.suite === null) return true;
    if (page.suite === suite) return false;
    suite = page.suite;
  }
}

/** Relevé puis lecture à etag constant. */
async function lireEntier(
  port: PortR2,
  cle: string,
  borne = Infinity,
): Promise<{ octets: Buffer; etag: string } | "disparu" | "change" | "trop-gros"> {
  const tete = await port.entete(cle);
  if (!tete) return "disparu";
  if (tete.taille > borne) return "trop-gros";
  const octets = await port.lire(cle, tete.etag);
  if (octets) return { octets, etag: tete.etag };
  return (await port.entete(cle)) ? "change" : "disparu";
}

const empreinte = (clair: Buffer): string => createHash("sha256").update(clair).digest("hex");

const estAxb1 = (o: Buffer): boolean =>
  o.subarray(0, ENTETE_OCTETS_V1.length).equals(ENTETE_OCTETS_V1);

/** `true` si l'objet se relit sous la clé courante avec exactement ce clair. */
async function estReecrit(port: PortR2, cle: string, clair: Buffer): Promise<boolean> {
  const relu = await lireEntier(port, cle, TAILLE_MAX_FACTURE_CHIFFREE);
  if (typeof relu === "string" || cleQuiDechiffreOctets(relu.octets) !== "courante") return false;
  return dechiffrerOctetsPii(relu.octets).equals(clair);
}

/** Réécrit UN objet déjà déchiffré. `false` : conflit (rien d'écrasé) ou relecture finale manquée. */
async function reecrire(port: PortR2, cle: string, clair: Buffer, etag: string): Promise<boolean> {
  const neuf = chiffrerOctetsPii(clair);
  if (cleQuiDechiffreOctets(neuf) !== "courante" || !dechiffrerOctetsPii(neuf).equals(clair))
    throw new Error("[rotation-cle-r2] le rechiffrement ne se relit pas : écriture refusée");
  // Un refus (412) peut suivre un envoi réussi dont la réponse s'est perdue (le SDK réessaie) : on relit.
  await port.remplacer(cle, neuf, etag, TYPE_CONTENU);
  return estReecrit(port, cle, clair);
}

/** Nom affichable : entier sous un préfixe du registre, sinon le premier dossier seulement. */
function nommer(cle: string): string {
  return FICHIERS_CHIFFRES.some((f) => cle.startsWith(f.prefixe)) ? cle : `${prefixeDe(cle)}…`;
}

export async function rotationR2(opts: {
  port: PortR2;
  /** SHA-256 du clair gardé en base pour cet objet ; `null` = aucune ligne. */
  empreinteAttendue: (cle: string) => Promise<string | null>;
  mode?: "essai" | "appliquer";
  /** Tous les `cle_r2` non nuls de la base. Sans lui, le verdict est refusé. */
  clesEnBase?: () => Promise<readonly string[]>;
  /** Nombre maximal de réécritures. */
  limite?: number;
  journal?: (ligne: string) => void;
}): Promise<RapportR2> {
  const { port } = opts;
  const mode = opts.mode ?? "essai";
  const journal = opts.journal ?? (() => undefined);
  const rapport: RapportR2 = {
    mode,
    prefixes: [],
    listeComplete: true,
    limite: opts.limite ?? null,
    baseComparee: false,
    nonProuve: [],
  };
  let essais = 0;
  // AVANT la liste : un fichier déposé pendant le passage ne doit pas paraître « absent ».
  const attendues = opts.clesEnBase ? await opts.clesEnBase() : null;

  for (const f of FICHIERS_CHIFFRES) {
    const r: RapportPrefixe = {
      ...f,
      objets: 0,
      courante: 0,
      lecture: 0,
      illisibles: 0,
      nonAxb1: 0,
      sansLigne: 0,
      empreinteDifferente: 0,
      couranteDifferente: 0,
      reecrits: 0,
      conflits: 0,
      disparus: 0,
      absents: 0,
      tropGros: 0,
      plusAncien: null,
      cas: {
        restants: [],
        illisibles: [],
        nonAxb1: [],
        sansLigne: [],
        empreinteDifferente: [],
        conflits: [],
        disparus: [],
        absents: [],
        tropGros: [],
      },
    };
    rapport.prefixes.push(r);
    const reecrivable = f.mode === "reecrire";
    const vues = new Set<string>();
    /** Range un cas et l'imprime tout de suite : une panne plus loin ne le fait pas perdre. */
    const noter = (genre: Genre, cle: string): void => {
      r.cas[genre].push(cle);
      if (reecrivable || r.cas[genre].length <= NOMS_AFFICHES_SON)
        journal(`à instruire [${genre}] ${cle}`);
    };
    const traiter = async ({ cle, modifieLe }: ObjetListe): Promise<void> => {
      r.objets += 1;
      if (modifieLe && (!r.plusAncien || modifieLe < r.plusAncien)) r.plusAncien = modifieLe;
      const conflit = (): void => {
        r.conflits += 1;
        noter("conflits", cle);
      };
      const lu = await lireEntier(port, cle, reecrivable ? TAILLE_MAX_FACTURE_CHIFFREE : Infinity);
      if (lu === "disparu") {
        r.disparus += 1;
        if (reecrivable) noter("disparus", cle);
        return;
      }
      if (lu === "trop-gros") {
        r.tropGros += 1;
        noter("tropGros", cle);
        return;
      }
      if (lu === "change") return conflit();
      if (!estAxb1(lu.octets)) {
        r.nonAxb1 += 1;
        noter("nonAxb1", cle);
        return;
      }
      const classe = cleQuiDechiffreOctets(lu.octets);
      if (classe === "courante") {
        r.courante += 1;
        if (!reecrivable) return;
        // « Bonne clé » ne dit pas « bon contenu » : comparé aussi quand la base a une empreinte. Jamais d'écriture.
        const enBase = await opts.empreinteAttendue(cle);
        if (enBase !== null && empreinte(dechiffrerOctetsPii(lu.octets)) !== enBase) {
          r.empreinteDifferente += 1;
          r.couranteDifferente += 1;
          noter("empreinteDifferente", cle);
        }
        return;
      }
      if (classe === null) {
        r.illisibles += 1;
        noter("illisibles", cle);
        return;
      }
      r.lecture += 1;
      if (!reecrivable) return noter("restants", cle);
      const clair = dechiffrerOctetsPii(lu.octets);
      const attendue = await opts.empreinteAttendue(cle);
      if (attendue === null) {
        r.sansLigne += 1;
        noter("sansLigne", cle);
      } else if (empreinte(clair) !== attendue) {
        r.empreinteDifferente += 1;
        noter("empreinteDifferente", cle);
        return;
      }
      if (mode !== "appliquer" || essais >= (opts.limite ?? Infinity))
        return noter("restants", cle);
      essais += 1;
      if (await reecrire(port, cle, clair, lu.etag)) r.reecrits += 1;
      else conflit();
    };
    const complete = await parcourir(port, f.prefixe, async (o) => {
      vues.add(o.cle);
      try {
        await traiter(o);
      } catch (e) {
        // Le nom de l'objet seul : l'erreur elle-même n'est jamais affichée.
        journal(`ÉCHEC sur l'objet ${o.cle}`);
        throw e;
      }
    });
    // Liste incomplète : un « absent » ne voudrait rien dire.
    if (reecrivable && attendues && complete) {
      rapport.baseComparee = true;
      for (const cle of attendues)
        if (!vues.has(cle)) {
          r.absents += 1;
          noter("absents", cle);
        }
    }
    if (!complete) rapport.listeComplete = false;
    journal(
      `${f.prefixe} [${f.mode}] : objets=${r.objets} courante=${r.courante} lecture=${r.lecture} ` +
        `illisibles=${r.illisibles} nonAXB1=${r.nonAxb1} sansLigne=${r.sansLigne} ` +
        `empreinteDifferente=${r.empreinteDifferente} reecrits=${r.reecrits} conflits=${r.conflits} ` +
        `disparus=${r.disparus} absents=${r.absents} tropGros=${r.tropGros}` +
        (f.mode === "attendre-purge" && r.plusAncien
          ? ` plusAncien=${r.plusAncien.toISOString()}`
          : "") +
        (complete ? "" : " | LISTE INCOMPLÈTE"),
    );
  }
  return rapport;
}

/** Préfixe d'un nom d'objet : un préfixe du registre, sinon le premier dossier (jamais un nom de fichier). */
function prefixeDe(cle: string): string {
  const connu = FICHIERS_CHIFFRES.find((f) => cle.startsWith(f.prefixe));
  if (connu) return connu.prefixe;
  const i = cle.indexOf("/");
  return i < 0 ? "(racine)" : cle.slice(0, i + 1);
}

/**
 * Compte, par préfixe, les objets `AXB1` de TOUT le compartiment (4 octets lus par objet) : trouve un usage oublié.
 * Lève si la liste ou un objet n'a pas pu être lu : un inventaire partiel ne conclut rien.
 */
export async function inventaireAxb1(opts: {
  port: PortR2;
  journal?: (ligne: string) => void;
}): Promise<Record<string, number>> {
  const { port } = opts;
  const comptes: Record<string, number> = {};
  const compter = async ({ cle, taille }: ObjetListe): Promise<void> => {
    if (taille < ENTETE_OCTETS_V1.length) return;
    for (let essai = 0; essai < 3; essai += 1) {
      const tete = await port.entete(cle);
      if (!tete || tete.taille < ENTETE_OCTETS_V1.length) return;
      const debut = await port.lire(cle, tete.etag, `bytes=0-${ENTETE_OCTETS_V1.length - 1}`);
      if (!debut) continue;
      if (estAxb1(debut)) comptes[prefixeDe(cle)] = (comptes[prefixeDe(cle)] ?? 0) + 1;
      return;
    }
    throw new Error("[rotation-cle-r2] un objet change sans cesse : inventaire incomplet");
  };
  const complete = await parcourir(port, "", async (o) => {
    try {
      await compter(o);
    } catch (e) {
      opts.journal?.(`ÉCHEC sur l'objet ${nommer(o.cle)}`);
      throw e;
    }
  });
  if (!complete) throw new Error("[rotation-cle-r2] liste incomplète : inventaire incomplet");
  for (const [prefixe, n] of Object.entries(comptes))
    opts.journal?.(`inventaire ${prefixe} : ${n} objet(s) AXB1`);
  return comptes;
}

export function conclusionR2(r: RapportR2): {
  complet: boolean;
  /** Au moins un cas à instruire (code 1), et pas seulement un passage non concluant (code 3). */
  anomalie: boolean;
  lignes: string[];
} {
  const lignes: string[] = [];
  const refus: string[] = [...r.nonProuve];
  let anomalie = !r.listeComplete;
  for (const p of r.prefixes) {
    const reecrivable = p.mode === "reecrire";
    const anomalies: Array<[number, string]> = [
      [p.illisibles, "illisible(s)"],
      [p.conflits, "conflit(s), relancer"],
      [p.empreinteDifferente, "à empreinte différente de la base"],
      ...(reecrivable
        ? ([
            [p.nonAxb1, "non AXB1 (vide, abîmé ou en clair)"],
            [p.disparus, "disparu(s) entre la liste et la lecture"],
            [p.absents, "nommé(s) par la base et absent(s) du stockage"],
          ] as Array<[number, string]>)
        : []),
    ];
    for (const [n, texte] of anomalies)
      if (n > 0) {
        anomalie = true;
        refus.push(`${p.prefixe} : ${n} ${texte}`);
      }
    const restant = p.lecture - p.reecrits - (p.empreinteDifferente - p.couranteDifferente);
    if (restant > 0) refus.push(`${p.prefixe} : ${restant} objet(s) encore sous l'ancienne clé`);
    if (p.tropGros > 0) refus.push(`${p.prefixe} : ${p.tropGros} trop gros, non lu(s)`);
    if (reecrivable && p.objets === 0)
      refus.push(`${p.prefixe} : aucun objet (mauvais compartiment ?)`);
    for (const [genre, noms] of Object.entries(p.cas)) {
      const affiches = reecrivable ? noms : noms.slice(0, NOMS_AFFICHES_SON);
      for (const nom of affiches) lignes.push(`à instruire [${genre}] ${nom}`);
      if (noms.length > affiches.length)
        lignes.push(`à instruire [${genre}] … et ${noms.length - affiches.length} autre(s)`);
    }
  }
  if (!r.listeComplete) refus.push("liste incomplète");
  if (!r.baseComparee) refus.push("base non comparée avec le stockage");
  if (r.limite !== null) refus.push("--limite utilisée");
  if (!r.inventaire)
    refus.push("inventaire non fait (--inventaire) : préfixes inconnus non vérifiés");
  const connus = new Set(FICHIERS_CHIFFRES.map((f) => f.prefixe));
  for (const [prefixe, n] of Object.entries(r.inventaire ?? {}))
    if (!connus.has(prefixe) && n > 0)
      refus.push(`préfixe inconnu portant AXB1 : ${prefixe} (${n} objet(s))`);
  for (const motif of refus) lignes.push(`⛔ ${motif}`);
  lignes.push(
    refus.length === 0
      ? "VERDICT R2 : complet (plus aucun fichier sous l'ancienne clé dans ce compartiment)."
      : "VERDICT R2 : REFUSÉ, ne retirez pas l'ancienne clé.",
  );
  return { complet: refus.length === 0, anomalie, lignes };
}

function lireArguments(args: readonly string[]) {
  let mode: "essai" | "appliquer" = "essai";
  let inventaire = false;
  let limite: number | undefined;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--appliquer") mode = "appliquer";
    else if (args[i] === "--inventaire") inventaire = true;
    else if (args[i] === "--limite" && /^[1-9]\d*$/.test(args[i + 1] ?? "")) {
      limite = Number(args[(i += 1)]);
    } else
      throw new RefusArgument(
        "arguments admis : --appliquer, --limite <n>, --inventaire. Rien n'a été écrit.",
      );
  }
  return { mode, inventaire, limite };
}

/** Les SEULES fonctions de stockage que le script emploie (liste blanche, vérifiée par test). */
export type FonctionsR2 = Pick<
  Awaited<typeof import("@/lib/r2-storage")>,
  | "isR2Configured"
  | "listerObjetsR2"
  | "enteteObjetR2"
  | "lirePlageObjetR2"
  | "fluxObjetGeneralR2"
  | "remplacerObjetR2SiInchange"
  | "ObjetR2Modifie"
>;

/** Lectures seules en base. */
export interface BaseR2 {
  setting: {
    findUnique(a: {
      where: { key: string };
      select: { value: true };
    }): Promise<{ value: unknown } | null>;
  };
  apporteurFactureRecue: {
    findMany(a: {
      where: { cleR2: { not: null } };
      select: { cleR2: true };
    }): Promise<Array<{ cleR2: string | null }>>;
    findFirst(a: {
      where: { cleR2: string };
      select: { sha256: true };
    }): Promise<{ sha256: string } | null>;
  };
}

export function portR2(r2: FonctionsR2): PortR2 {
  const absent = (e: unknown): boolean =>
    e instanceof r2.ObjetR2Modifie ||
    (e as { name?: string })?.name === "NoSuchKey" ||
    (e as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode === 404;
  return {
    lister: (prefixe, suite) => r2.listerObjetsR2(prefixe, suite),
    entete: (cle) => r2.enteteObjetR2(cle),
    lire: async (cle, etag, plage) => {
      try {
        if (plage) return Buffer.from(await r2.lirePlageObjetR2(cle, plage, etag));
        const morceaux: Uint8Array[] = [];
        for await (const m of await r2.fluxObjetGeneralR2(cle, etag)) morceaux.push(m);
        return Buffer.concat(morceaux);
      } catch (e) {
        if (absent(e)) return null;
        throw e;
      }
    },
    remplacer: (cle, octets, etag, type) => r2.remplacerObjetR2SiInchange(cle, octets, etag, type),
  };
}

/** Refus des clés pour une écriture, ou `null`. Jamais de clé dans le message. */
function motifCles(): string | null {
  try {
    verifierCles(true, true);
  } catch (e) {
    if (e instanceof RefusArgument) return e.message;
    throw e;
  }
  // Pendant une rotation, PII_EMPREINTE_SECRET porte l'ANCIENNE clé (R30) : la retrouver en clé courante = inversion.
  const courante = (process.env["PII_ENCRYPTION_KEY"] ?? "").toLowerCase();
  const empreinteSecret = (process.env["PII_EMPREINTE_SECRET"] ?? "").toLowerCase();
  if (!empreinteSecret)
    return "PII_EMPREINTE_SECRET absente : impossible de vérifier que les clés ne sont pas inversées (R30, phase A). Rien n'a été écrit.";
  if (empreinteSecret === courante)
    return "PII_ENCRYPTION_KEY est la valeur de PII_EMPREINTE_SECRET (l'ancienne clé) : clés inversées ou phase B absente. Rien n'a été écrit.";
  return null;
}

/**
 * Le témoin de clé écrit par le site doit se déchiffrer avec la clé COURANTE, pas avec une clé de lecture.
 * Rend la raison du refus, ou `null`.
 */
async function motifTemoin(base: BaseR2): Promise<string | null> {
  const ligne = await base.setting.findUnique({
    where: { key: CLE_REGLAGE_TEMOIN },
    select: { value: true },
  });
  const chiffre = (ligne?.value as { chiffre?: unknown } | null | undefined)?.chiffre;
  if (
    typeof chiffre === "string" &&
    cleQuiDechiffre(chiffre) === "courante" &&
    decryptPii(chiffre) === TEXTE_TEMOIN
  )
    return null;
  return (
    `témoin de clé (settings, « ${CLE_REGLAGE_TEMOIN} ») absent ou non lisible avec la clé courante : ` +
    "rien ne prouve que le site écrit avec elle. Après la phase B, lancer d'abord " +
    "rotation-cle-pii.ts --appliquer --table setting. Rien n'a été écrit."
  );
}

async function lancerMode(
  args: readonly string[],
  ouvrir: { r2: () => Promise<FonctionsR2>; base: () => Promise<BaseR2> },
  journal: (ligne: string) => void,
): Promise<number> {
  const { mode, inventaire, limite } = lireArguments(args);
  verifierCles(false, true); // clé courante présente et bien formée
  const cles = motifCles();
  if (cles && mode === "appliquer") throw new RefusArgument(cles);
  const r2 = await ouvrir.r2();
  if (!r2.isR2Configured()) throw new RefusArgument("R2 non configuré. Rien n'a été écrit.");
  const base = await ouvrir.base();
  const temoin = await motifTemoin(base);
  if (temoin && mode === "appliquer") throw new RefusArgument(temoin);
  const port = portR2(r2);

  journal(`MODE : ${mode === "appliquer" ? "APPLIQUER" : "ESSAI (rien n'est écrit)"}`);
  const rapport = await rotationR2({
    port,
    mode,
    ...(limite ? { limite } : {}),
    journal,
    empreinteAttendue: async (cle) =>
      (
        await base.apporteurFactureRecue.findFirst({
          where: { cleR2: cle },
          select: { sha256: true },
        })
      )?.sha256 ?? null,
    clesEnBase: async () =>
      (
        await base.apporteurFactureRecue.findMany({
          where: { cleR2: { not: null } },
          select: { cleR2: true },
        })
      ).flatMap((f) => (f.cleR2 === null ? [] : [f.cleR2])),
  });
  rapport.nonProuve.push(...[cles, temoin].filter((m): m is string => m !== null));
  if (inventaire) rapport.inventaire = await inventaireAxb1({ port, journal });
  const verdict = conclusionR2(rapport);
  for (const l of verdict.lignes) journal(l);
  if (verdict.anomalie) return CODE.anomalie;
  return verdict.complet ? CODE.ok : CODE.nonConcluant;
}

/** Lance le mode demandé et REND le code de sortie (`CODE`) ; ne lève jamais. */
export async function executer(
  args: readonly string[],
  ouvrir: { r2: () => Promise<FonctionsR2>; base: () => Promise<BaseR2> },
  journal: (ligne: string) => void,
  erreur: (ligne: string) => void = journal,
): Promise<number> {
  try {
    return await lancerMode(args, ouvrir, journal);
  } catch (e) {
    if (e instanceof RefusArgument) {
      erreur(`rotation-cle-r2 : refus : ${e.message}`);
      return CODE.refus;
    }
    // Ni `e.message` ni la pile : le nom ou le code seulement.
    const code = (e as { code?: unknown } | null)?.code;
    erreur(
      `rotation-cle-r2 : échec : ${typeof code === "string" ? code : e instanceof Error ? e.name : "erreur"}`,
    );
    return CODE.anomalie;
  }
}

if (process.argv[1]?.endsWith("rotation-cle-r2.ts")) {
  executer(
    process.argv.slice(2),
    {
      r2: () => import("@/lib/r2-storage"),
      base: async () => {
        // Client propre au script, journal de Prisma COUPÉ : une erreur peut citer le contenu d'une ligne.
        const { PrismaClient } = await import("../../prisma/generated/client");
        return new PrismaClient({ log: [], errorFormat: "minimal" }) as unknown as BaseR2;
      },
    },
    (l) => console.log(l),
    (l) => console.error(l),
  ).then(
    (code) => process.exit(code),
    () => process.exit(CODE.anomalie),
  );
}
