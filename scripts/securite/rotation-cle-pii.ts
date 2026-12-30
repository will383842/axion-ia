/**
 * ROTATION DE LA CLÉ DE CHIFFREMENT PII (#2464 PR P). Procédure : docs/runbooks/R30-rotation-cle-pii.md.
 *
 * Usage (dans le conteneur du worker, depuis /app, ou depuis un clone du dépôt ; avec DATABASE_URL, PII_ENCRYPTION_KEY =
 * NOUVELLE clé et PII_ENCRYPTION_KEYS_LECTURE = ANCIENNE clé) :
 *   node_modules/.bin/tsx scripts/securite/rotation-cle-pii.ts             # essai (par défaut) : compte, n'écrit rien
 *   … rotation-cle-pii.ts --appliquer --accepter-non-couverts              # réécrit
 *   … rotation-cle-pii.ts --appliquer --accepter-non-couverts --table apporteurReseau
 *   … rotation-cle-pii.ts --controle                                       # PR-2 : empreinte des CLAIRS, lecture seule
 *
 * `--appliquer` est REFUSÉ (code 2) sans ancienne clé de lecture, si une clé de lecture est mal formée ou identique à
 * la clé courante, ou sans `--accepter-non-couverts` tant qu'il reste des cas non couverts. Tout argument inconnu est
 * refusé. Code 1 : au moins une valeur illisible ou en conflit, ou échec en cours de route (relançable).
 *
 * L'image du worker ne copie que CE fichier de `scripts/` : ne lui ajouter un import hors de `src/` et de
 * `node_modules` qu'en le copiant aussi (`Dockerfile.worker`).
 *
 * Mode `--controle` (à lancer AVANT puis APRÈS la phase C, avec les mêmes clés) : pour chaque colonne du registre,
 * nombre de valeurs déchiffrées et empreinte SHA-256 de tous les clairs triés par identifiant, calculés EN MÉMOIRE ;
 * seuls des compteurs et des empreintes sortent, jamais une valeur. Une rotation réussie ne change AUCUNE empreinte
 * (les clairs sont les mêmes, seuls les chiffrés changent). `PII_CONTROLE_SEL` (facultatif, même valeur avant et après)
 * en fait une empreinte à clé (HMAC) : à poser si une colonne ne compte que quelques lignes à clair devinable.
 *
 * Pour chaque valeur du registre (`src/lib/pii-colonnes-chiffrees.ts`) :
 *   - lisible avec la clé courante  -> rien ;
 *   - lisible avec une clé de lecture -> déchiffrée puis rechiffrée avec la courante (même AAD), par une écriture
 *     CONDITIONNELLE sur l'ancienne valeur (`updateMany where { id, champ: ancien }`) ; si une autre écriture est passée
 *     entre-temps, la ligne est relue et reprise ;
 *   - chiffrée mais illisible -> listée par IDENTIFIANT seul, JAMAIS écrasée.
 * Lots de 200, curseur sur la clé primaire. Aucune valeur en clair ni aucune clé n'est journalisée.
 * Tables à déclencheur : `SET LOCAL axion.reecriture_pii = 'rotation'` dans la transaction d'écriture.
 */
import { createHash, createHmac, type Hash, type Hmac } from "node:crypto";

import {
  CAS_SPECIAUX,
  colonnesALire,
  type CasSpecial,
  type ColonneChiffree,
} from "@/lib/pii-colonnes-chiffrees";
import {
  cleQuiDechiffre,
  cleQuiDechiffreOctets,
  chiffrerOctetsPii,
  dechiffrerOctetsPii,
  decryptPii,
  encryptPii,
  isEncryptedPii,
  PII_DECRYPT_PLACEHOLDER,
} from "@/lib/pii-crypto";

export const TAILLE_LOT = 200;
const TENTATIVES = 3;

type Ligne = Record<string, unknown>;
interface Delegat {
  findMany(a: {
    where?: Ligne | undefined;
    orderBy: Ligne;
    take: number;
    select: Ligne;
  }): Promise<Ligne[]>;
  findUnique(a: { where: Ligne; select: Ligne }): Promise<Ligne | null>;
  updateMany(a: { where: Ligne; data: Ligne }): Promise<{ count: number }>;
}
/** Le sous-ensemble de Prisma dont le script a besoin (les délégués se lisent par nom de modèle). */
export interface ClientRotation {
  $executeRawUnsafe(sql: string): Promise<unknown>;
  $transaction<T>(f: (tx: ClientRotation) => Promise<T>): Promise<T>;
  [modele: string]: unknown;
}

export interface RapportColonne {
  modele: string;
  champ: string;
  lues: number;
  courante: number;
  lecture: number;
  illisibles: number;
  claires: number;
  vides: number;
  purgees: number;
  reecrites: number;
  reprises: number;
  conflits: number;
  /** Raison pour laquelle la colonne n'est pas (entièrement) traitée par le script : à lire AVANT de conclure. */
  ignoree?: string;
  /** Identifiants seulement. */
  idsIllisibles: string[];
  idsConflits: string[];
}
export interface RapportRotation {
  mode: "essai" | "appliquer";
  colonnes: RapportColonne[];
}

type Classe = "courante" | "lecture" | "illisible" | "claire" | "vide" | "purgee";

/** Descend le chemin d'une colonne JSON (`col.json`) ; `undefined` si une clé manque ou si ce n'est pas un objet. */
export function extraireJson(valeur: unknown, chemin: readonly string[]): unknown {
  let courant: unknown = valeur;
  for (const cle of chemin) {
    if (typeof courant !== "object" || courant === null || Array.isArray(courant)) return undefined;
    courant = (courant as Record<string, unknown>)[cle];
  }
  return courant;
}

/** La valeur chiffrée d'une ligne : la colonne elle-même, ou la chaîne au bout du chemin JSON. */
function valeurChiffree(col: ColonneChiffree, ligne: Ligne): unknown {
  const brut = ligne[col.champ];
  return col.json ? extraireJson(brut, col.json) : brut;
}

function classer(col: ColonneChiffree, valeur: unknown, id: string): Classe {
  if (valeur === null || valeur === undefined || valeur === "") return "vide";
  if (col.format === "octets") {
    if (!Buffer.isBuffer(valeur) && !(valeur instanceof Uint8Array)) return "claire";
    const r = cleQuiDechiffreOctets(Buffer.from(valeur));
    return r ?? "illisible";
  }
  if (typeof valeur !== "string") return "claire";
  if (valeur === "purge") return "purgee";
  if (!isEncryptedPii(valeur)) return "claire";
  const aad = col.aad?.({ id });
  const r = cleQuiDechiffre(valeur, aad);
  return r ?? "illisible";
}

function rechiffrer(col: ColonneChiffree, ancien: unknown, id: string): unknown {
  if (col.format === "octets") {
    return chiffrerOctetsPii(dechiffrerOctetsPii(Buffer.from(ancien as Uint8Array)));
  }
  const aad = col.aad?.({ id });
  const options = col.format === "v2" ? { aad: aad ?? "", cleExigee: true } : undefined;
  const clair = decryptPii(ancien as string, options);
  const neuf = encryptPii(clair, options);
  if (cleQuiDechiffre(neuf, aad) !== "courante") {
    throw new Error(
      "[rotation-cle-pii] le rechiffrement ne relit pas sous la clé courante : écriture refusée",
    );
  }
  return neuf;
}

export async function rotationPii(opts: {
  client: ClientRotation;
  colonnes?: readonly ColonneChiffree[];
  mode?: "essai" | "appliquer";
  table?: string;
  journal?: (ligne: string) => void;
}): Promise<RapportRotation> {
  const mode = opts.mode ?? "essai";
  const colonnes = (opts.colonnes ?? colonnesALire()).filter(
    (c) => !opts.table || c.modele === opts.table,
  );
  const journal = opts.journal ?? (() => undefined);
  const rapport: RapportRotation = { mode, colonnes: [] };

  for (const col of colonnes) {
    const r: RapportColonne = {
      modele: col.modele,
      champ: col.champ,
      lues: 0,
      courante: 0,
      lecture: 0,
      illisibles: 0,
      claires: 0,
      vides: 0,
      purgees: 0,
      reecrites: 0,
      reprises: 0,
      conflits: 0,
      idsIllisibles: [],
      idsConflits: [],
    };
    rapport.colonnes.push(r);
    if (col.nonParcourable) {
      // Connue du registre mais impossible à parcourir (clé composée) : signalée, JAMAIS comptée comme « 0 à traiter ».
      r.ignoree = col.nonParcourable;
      journal(`${col.modele}.${col.champ} : IGNORÉE (${col.nonParcourable})`);
      continue;
    }
    if (col.nonReecrivable) r.ignoree = col.nonReecrivable;
    const delegat = opts.client[col.modele] as Delegat;
    const select = {
      [col.cle]: true,
      [col.champ]: true,
      ...(col.majAt ? { [col.majAt]: true } : {}),
    };

    const ecrire = async (
      id: string,
      ancien: unknown,
      neuf: unknown,
      maj: unknown,
    ): Promise<number> => {
      // `majAt` fait partie de la condition : si l'application a modifié la ligne (même une autre colonne) depuis la lecture,
      // la mise à jour échoue, la ligne est relue et reprise ; `majAt` ne recule donc jamais (purge RGPD sur l'inactivité).
      const where = {
        [col.cle]: id,
        [col.champ]: ancien,
        ...(col.majAt ? { [col.majAt]: maj } : {}),
      };
      // `majAt` remis tel quel : une valeur explicite l'emporte sur `@updatedAt` (sinon l'inactivité repartirait à zéro).
      const data = { [col.champ]: neuf, ...(col.majAt ? { [col.majAt]: maj } : {}) };
      if (!col.declencheur) return (await delegat.updateMany({ where, data })).count;
      return opts.client.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL axion.reecriture_pii = 'rotation'");
        return (tx[col.modele] as Delegat).updateMany({ where, data }).then((x) => x.count);
      });
    };

    let curseur: string | undefined;
    for (;;) {
      const lot = await delegat.findMany({
        where: curseur === undefined ? undefined : { [col.cle]: { gt: curseur } },
        orderBy: { [col.cle]: "asc" },
        take: TAILLE_LOT,
        select,
      });
      if (lot.length === 0) break;
      for (const ligne of lot) {
        const id = String(ligne[col.cle]);
        curseur = id;
        r.lues += 1;
        try {
          let courant: Ligne | null = ligne;
          let premiere = true;
          for (let essai = 0; essai < TENTATIVES && courant; essai += 1) {
            const classe = classer(col, valeurChiffree(col, courant), id);
            if (premiere) {
              premiere = false;
              if (classe === "courante") r.courante += 1;
              else if (classe === "lecture") r.lecture += 1;
              else if (classe === "illisible") {
                r.illisibles += 1;
                r.idsIllisibles.push(id);
              } else if (classe === "claire") r.claires += 1;
              else if (classe === "vide") r.vides += 1;
              else r.purgees += 1;
            }
            // `nonReecrivable` (JSON) : comptée « lecture » mais JAMAIS écrite.
            if (classe !== "lecture" || mode === "essai" || col.nonReecrivable) break;
            const ancien = courant[col.champ];
            if (
              (await ecrire(
                id,
                ancien,
                rechiffrer(col, ancien, id),
                col.majAt ? courant[col.majAt] : undefined,
              )) === 1
            ) {
              r.reecrites += 1;
              break;
            }
            // Une autre écriture est passée : on relit la ligne et on recommence (sans jamais écraser).
            r.reprises += 1;
            courant = await delegat.findUnique({ where: { [col.cle]: id }, select });
            if (essai === TENTATIVES - 1) {
              r.conflits += 1;
              r.idsConflits.push(id);
            }
          }
        } catch (e) {
          // L'identifiant seul : l'erreur elle-même n'est jamais affichée (elle peut citer des arguments).
          journal(`ÉCHEC ${col.modele}.${col.champ} (id) : ${id}`);
          throw e;
        }
      }
      if (lot.length < TAILLE_LOT) break;
    }
    journal(
      `${col.modele}.${col.champ} : lues=${r.lues} courante=${r.courante} lecture=${r.lecture} illisibles=${r.illisibles} ` +
        `claires=${r.claires} vides=${r.vides} purgees=${r.purgees} reecrites=${r.reecrites} conflits=${r.conflits}` +
        (r.ignoree ? ` | NON RÉÉCRITE : ${r.ignoree}` : ""),
    );
  }
  return rapport;
}

// ─── Mode contrôle (PR-2) ────────────────────────────────────────────────────────────────────────────────────────

export interface ControleColonne {
  modele: string;
  champ: string;
  /** Lignes lues. */
  lues: number;
  /** Clairs retenus dans l'empreinte (déchiffrés, ou valeurs jamais chiffrées). */
  valeurs: number;
  illisibles: number;
  /** Vides, ou « purge » : hors empreinte. */
  vides: number;
  /** SHA-256 (hex) de l'ensemble des clairs triés par identifiant ; `null` si la colonne n'a pas été parcourue. */
  empreinte: string | null;
  ignoree?: string;
}
export interface RapportControle {
  colonnes: ControleColonne[];
  /** Empreinte de toutes les empreintes de colonnes, dans l'ordre du registre. */
  empreinteGlobale: string;
}

function hacheur(): Hash | Hmac {
  const sel = process.env["PII_CONTROLE_SEL"];
  return sel ? createHmac("sha256", sel) : createHash("sha256");
}

/** Écrit un morceau précédé de sa longueur : « ab »+« c » ne peut jamais valoir « a »+« bc ». */
function ajouter(h: Hash | Hmac, morceau: Buffer): void {
  const taille = Buffer.alloc(4);
  taille.writeUInt32BE(morceau.length);
  h.update(taille);
  h.update(morceau);
}

/** Le clair d'une valeur, ou `null` si elle est illisible. Ne lève jamais, n'affiche rien. */
function clairDe(col: ColonneChiffree, valeur: unknown, id: string): Buffer | null {
  try {
    if (col.format === "octets") {
      if (!Buffer.isBuffer(valeur) && !(valeur instanceof Uint8Array)) return null;
      return dechiffrerOctetsPii(Buffer.from(valeur));
    }
    if (typeof valeur !== "string") return null;
    const options =
      col.format === "v2" ? { aad: col.aad?.({ id }) ?? "", cleExigee: true } : undefined;
    const clair = decryptPii(valeur, options);
    return clair === PII_DECRYPT_PLACEHOLDER ? null : Buffer.from(clair, "utf8");
  } catch {
    return null;
  }
}

/**
 * Empreinte des CLAIRS de chaque colonne du registre (lecture seule, aucune écriture, aucun affichage de valeur).
 * Pour chaque ligne on garde en mémoire (identifiant, SHA-256 du clair), on trie par identifiant (ordre des points de
 * code : indépendant de la collation de la base), puis on hache l'ensemble. Avant et après une rotation, nombres et
 * empreintes doivent être IDENTIQUES.
 */
export async function controlePii(opts: {
  client: ClientRotation;
  colonnes?: readonly ColonneChiffree[];
  table?: string;
  journal?: (ligne: string) => void;
}): Promise<RapportControle> {
  const colonnes = (opts.colonnes ?? colonnesALire()).filter(
    (c) => !opts.table || c.modele === opts.table,
  );
  const journal = opts.journal ?? (() => undefined);
  const resultat: ControleColonne[] = [];
  const globale = hacheur();

  for (const col of colonnes) {
    const r: ControleColonne = {
      modele: col.modele,
      champ: col.champ,
      lues: 0,
      valeurs: 0,
      illisibles: 0,
      vides: 0,
      empreinte: null,
    };
    resultat.push(r);
    if (col.nonParcourable) {
      r.ignoree = col.nonParcourable;
      ajouter(globale, Buffer.from(`${col.modele}.${col.champ}:ignoree`, "utf8"));
      journal(`${col.modele}.${col.champ} : IGNORÉE (${col.nonParcourable})`);
      continue;
    }
    const delegat = opts.client[col.modele] as Delegat;
    const select = { [col.cle]: true, [col.champ]: true };
    const parLigne: Array<[string, string]> = [];

    let curseur: string | undefined;
    for (;;) {
      const lot = await delegat.findMany({
        where: curseur === undefined ? undefined : { [col.cle]: { gt: curseur } },
        orderBy: { [col.cle]: "asc" },
        take: TAILLE_LOT,
        select,
      });
      if (lot.length === 0) break;
      for (const ligne of lot) {
        const id = String(ligne[col.cle]);
        curseur = id;
        r.lues += 1;
        const valeur = valeurChiffree(col, ligne);
        const classe = classer(col, valeur, id);
        if (classe === "vide" || classe === "purgee") {
          r.vides += 1;
          continue;
        }
        let clair: Buffer | null;
        if (classe === "illisible") clair = null;
        else if (classe === "claire") {
          // Jamais chiffrée (ancienne ligne) : son clair est elle-même ; la rotation n'y touche pas.
          clair =
            typeof valeur === "string"
              ? Buffer.from(valeur, "utf8")
              : Buffer.isBuffer(valeur) || valeur instanceof Uint8Array
                ? Buffer.from(valeur)
                : Buffer.from(JSON.stringify(valeur) ?? "", "utf8");
        } else clair = clairDe(col, valeur, id);
        if (clair === null) {
          r.illisibles += 1;
          continue;
        }
        parLigne.push([id, createHash("sha256").update(clair).digest("hex")]);
      }
      if (lot.length < TAILLE_LOT) break;
    }

    parLigne.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const h = hacheur();
    ajouter(h, Buffer.from(`${col.modele}.${col.champ}`, "utf8"));
    for (const [id, digest] of parLigne) {
      ajouter(h, Buffer.from(id, "utf8"));
      ajouter(h, Buffer.from(digest, "hex"));
    }
    r.valeurs = parLigne.length;
    r.empreinte = h.digest("hex");
    ajouter(globale, Buffer.from(r.empreinte, "utf8"));
    journal(
      `${col.modele}.${col.champ} : lues=${r.lues} valeurs=${r.valeurs} illisibles=${r.illisibles} vides=${r.vides} ` +
        `empreinte=${r.empreinte}` +
        (col.nonReecrivable ? " (colonne non réécrite par le script)" : ""),
    );
  }
  return { colonnes: resultat, empreinteGlobale: globale.digest("hex") };
}

/** Refus d'un argument : son message ne cite que la ligne de commande et le registre, il peut donc être affiché. */
class RefusArgument extends Error {
  override name = "RefusArgument";
}

/**
 * Le modèle demandé par `--table`, ou `undefined` sans ce drapeau. Un nom absent ou inconnu est REFUSÉ : sans ce refus,
 * `--appliquer --table` réécrivait tout, et une faute de frappe ne traitait rien en sortant avec le code 0.
 */
function lireTable(args: readonly string[]): string | undefined {
  if (args.some((a) => a.startsWith("--table=")))
    throw new RefusArgument("écrire « --table <modèle> », avec une espace et sans « = ».");
  const i = args.indexOf("--table");
  if (i < 0) return undefined;
  const nom = args[i + 1];
  if (!nom || nom.startsWith("--"))
    throw new RefusArgument("--table attend un nom de modèle du registre. Rien n'a été écrit.");
  const connus = [...new Set(colonnesALire().map((c) => c.modele))].sort();
  if (!connus.includes(nom))
    throw new RefusArgument(
      `--table : « ${nom} » n'est pas au registre. Rien n'a été écrit. Modèles connus : ${connus.join(", ")}.`,
    );
  return nom;
}

const DRAPEAUX = ["--appliquer", "--controle", "--accepter-non-couverts"];
const CLE_HEXA = /^[0-9a-fA-F]{64}$/;

/** Les arguments compris. Un argument inconnu est REFUSÉ : « --tabel x » réécrivait toutes les tables. */
function lireArguments(args: readonly string[]) {
  const table = lireTable(args);
  const iTable = args.indexOf("--table");
  const inconnus = args.filter(
    (a, i) => !DRAPEAUX.includes(a) && a !== "--table" && !(iTable >= 0 && i === iTable + 1),
  ).length;
  // Le mot lui-même n'est pas répété : il pourrait être une clé collée par erreur.
  if (inconnus > 0)
    throw new RefusArgument(
      `${inconnus} argument(s) inconnu(s) (connus : ${DRAPEAUX.join(", ")}, --table <modèle>). Rien n'a été écrit.`,
    );
  const appliquer = args.includes("--appliquer");
  const controle = args.includes("--controle");
  if (appliquer && controle)
    throw new RefusArgument("--controle est en lecture seule : incompatible avec --appliquer.");
  return { table, appliquer, controle, accepte: args.includes("--accepter-non-couverts") };
}

/** Refus décidés AVANT toute connexion à la base. Aucun message ne contient une clé. */
function verifierCles(appliquer: boolean, accepte: boolean): void {
  const courante = process.env["PII_ENCRYPTION_KEY"] ?? "";
  if (!CLE_HEXA.test(courante))
    throw new RefusArgument(
      "PII_ENCRYPTION_KEY absente ou mal formée (64 caractères hexadécimaux). Rien n'a été écrit.",
    );
  if (!appliquer) return;
  const lecture = (process.env["PII_ENCRYPTION_KEYS_LECTURE"] ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter((c) => c !== "");
  if (lecture.length === 0)
    throw new RefusArgument(
      "--appliquer exige PII_ENCRYPTION_KEY = nouvelle clé ET PII_ENCRYPTION_KEYS_LECTURE = ancienne clé. Rien n'a été écrit.",
    );
  if (lecture.some((c) => !CLE_HEXA.test(c)))
    throw new RefusArgument("PII_ENCRYPTION_KEYS_LECTURE : clé mal formée. Rien n'a été écrit.");
  if (lecture.some((c) => c.toLowerCase() === courante.toLowerCase()))
    throw new RefusArgument(
      "la nouvelle clé est identique à une clé de lecture (ancienne). Rien n'a été écrit.",
    );
  const bloquees = colonnesALire().filter((c) => c.nonReecrivable || c.nonParcourable).length;
  if ((CAS_SPECIAUX.length > 0 || bloquees > 0) && !accepte)
    throw new RefusArgument(
      `${CAS_SPECIAUX.length} cas non couvert(s) et ${bloquees} colonne(s) non réécrite(s) (lancer l'essai pour les lire) : ajouter --accepter-non-couverts, et NE PAS retirer l'ancienne clé. Rien n'a été écrit.`,
    );
}

/** Lance le mode demandé et rend le code de sortie. La base n'est ouverte qu'après tous les refus. */
export async function executer(
  args: readonly string[],
  ouvrirClient: () => Promise<ClientRotation>,
  journal: (ligne: string) => void,
): Promise<number> {
  const { table, appliquer, controle, accepte } = lireArguments(args);
  verifierCles(appliquer, accepte);
  const client = await ouvrirClient();
  if (controle) {
    journal("MODE : CONTRÔLE (lecture seule ; seuls des nombres et des empreintes sortent)");
    const rapportControle = await controlePii({ client, ...(table ? { table } : {}), journal });
    const illisibles = rapportControle.colonnes.reduce((n, c) => n + c.illisibles, 0);
    const ignorees = rapportControle.colonnes.filter((c) => c.ignoree).length;
    journal(`EMPREINTE GLOBALE : ${rapportControle.empreinteGlobale}`);
    journal(
      `Colonnes : ${rapportControle.colonnes.length} ; illisibles : ${illisibles} ; non parcourues : ${ignorees}`,
    );
    for (const c of CAS_SPECIAUX.filter((x) => !x.lecture || x.lecture.nonParcourable))
      journal(`NON COUVERT par l'empreinte [${c.genre}] ${c.nom} : ${c.raison}`);
    if (illisibles === 0) return 0;
    journal(
      `⛔ ${illisibles} valeur(s) illisible(s) : code de sortie 1 (l'essai, sans --controle, donne les identifiants).`,
    );
    return 1;
  }
  journal(appliquer ? "MODE : APPLIQUER" : "MODE : ESSAI (rien n'est écrit)");
  const rapport = await rotationPii({
    client,
    mode: appliquer ? "appliquer" : "essai",
    ...(table ? { table } : {}),
    journal,
  });
  for (const c of rapport.colonnes) {
    if (c.idsIllisibles.length)
      journal(`ILLISIBLES ${c.modele}.${c.champ} (ids) : ${c.idsIllisibles.join(", ")}`);
    if (c.idsConflits.length)
      journal(`CONFLITS ${c.modele}.${c.champ} (ids) : ${c.idsConflits.join(", ")}`);
  }
  for (const l of conclusion(rapport, CAS_SPECIAUX, table)) journal(l);
  return rapport.colonnes.some((c) => c.illisibles > 0 || c.conflits > 0) ? 1 : 0;
}

async function principal(): Promise<number> {
  return executer(
    process.argv.slice(2),
    async () => {
      // Client propre au script, journal de Prisma COUPÉ : une erreur SQL peut citer le contenu d'une ligne.
      const { PrismaClient } = await import("../../prisma/generated/client");
      return new PrismaClient({ log: [], errorFormat: "minimal" }) as unknown as ClientRotation;
    },
    (l) => console.log(l),
  );
}

/**
 * Les dernières lignes du journal. Ne dit « plus aucune valeur » que si TOUT est couvert : pas de colonne non
 * réécrite, pas de cas spécial, pas de filtre `--table`.
 */
export function conclusion(
  rapport: RapportRotation,
  casSpeciaux: readonly CasSpecial[] = CAS_SPECIAUX,
  table?: string,
): string[] {
  // Les valeurs réécrites pendant ce passage ne sont plus à traiter. Les conflits sont déjà dans `lecture - reecrites`.
  const restant = rapport.colonnes.reduce((n, c) => n + c.lecture - c.reecrites + c.illisibles, 0);
  const nonReecrites = rapport.colonnes.filter((c) => c.ignoree);
  const lignes = [
    ...nonReecrites.map((c) => `NON RÉÉCRITE ${c.modele}.${c.champ} : ${c.ignoree}`),
    ...casSpeciaux.map((c) => `NON COUVERT [${c.genre}] ${c.nom} : ${c.raison}`),
  ];
  if (restant > 0) lignes.push(`À traiter : ${restant}`);
  if (nonReecrites.length > 0 || casSpeciaux.length > 0) {
    lignes.push(
      `⛔ ${nonReecrites.length} colonne(s) non réécrite(s) et ${casSpeciaux.length} cas non couvert(s) : ne retirez pas l'ancienne clé.`,
    );
  } else if (table) {
    lignes.push(`Essai limité à la table ${table} : rien ne peut être conclu pour le reste.`);
  } else if (restant === 0) {
    lignes.push("Plus aucune valeur sous l'ancienne clé ni illisible (périmètre du registre).");
  }
  return lignes;
}

if (process.argv[1]?.endsWith("rotation-cle-pii.ts")) {
  principal().then(
    (code) => process.exit(code),
    (e: unknown) => {
      if (e instanceof RefusArgument) {
        console.error(`rotation-cle-pii : refus : ${e.message}`);
        process.exit(2);
      }
      // Ni `e.message` (une erreur de validation Prisma peut citer des arguments) : le nom ou le code seulement.
      const code = (e as { code?: unknown } | null)?.code;
      console.error(
        "rotation-cle-pii : échec :",
        typeof code === "string" ? code : e instanceof Error ? e.name : "erreur",
      );
      process.exit(1);
    },
  );
}
