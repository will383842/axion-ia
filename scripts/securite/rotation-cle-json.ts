/**
 * ROTATION DE LA CLÉ PII : chiffrés rangés DANS un JSON (`COLONNES_JSON`). Lancé par `rotation-cle-pii.ts`.
 * Procédure : docs/runbooks/R30-rotation-cle-pii.md.
 *
 * Le document est parcouru en entier ; seules les chaînes de la forme stricte d'un chiffré sont des FEUILLES. Chaque
 * feuille est réécrite SEULE, en SQL, à condition que la valeur lue soit encore à ce chemin : le reste du JSON n'est
 * ni relu ni réécrit, et `updated_at` ne bouge pas. Sinon on relit la ligne et on reprend, puis « conflit ».
 * Noms SQL : ceux du registre seulement, échappés ; toutes les valeurs en paramètres.
 * Journal : totaux, identifiants de ligne et chemins DÉCLARÉS ; jamais une valeur ni un autre nom de clé JSON.
 */
import { createHash, createHmac } from "node:crypto";

import { COLONNES_JSON, type ColonneJsonChiffree } from "@/lib/pii-colonnes-chiffrees";
import { cleQuiDechiffre, decryptPii, encryptPii } from "@/lib/pii-crypto";

import { ident } from "./inventaire-colonnes-chiffrees";
import type { ClientRotation, ControleColonne, RapportColonne } from "./rotation-cle-pii";

const TAILLE_LOT = 200;
const TENTATIVES = 3;

const FORME = /^enc:v[12]:[0-9a-f]{24}:(?:[0-9a-f]{2})+:[0-9a-f]{32}$/;
const PORTE_UN_PREFIXE = /enc:v[12]:/;

export interface FeuilleChiffree {
  chemin: string[];
  valeur: string;
}

/**
 * Toutes les chaînes chiffrées d'un document. `suspectes` : une chaîne (ou un nom de clé) qui contient `enc:v1:` ou
 * `enc:v2:` sans en avoir la forme, ce qu'un visiteur peut taper dans un formulaire.
 */
export function trouverFeuilles(doc: unknown): {
  feuilles: FeuilleChiffree[];
  suspectes: string[][];
} {
  const feuilles: FeuilleChiffree[] = [];
  const suspectes: string[][] = [];
  const descendre = (valeur: unknown, chemin: string[]): void => {
    if (typeof valeur === "string") {
      if (FORME.test(valeur)) feuilles.push({ chemin, valeur });
      else if (PORTE_UN_PREFIXE.test(valeur)) suspectes.push(chemin);
    } else if (typeof valeur === "object" && valeur !== null) {
      for (const [cle, v] of Object.entries(valeur)) {
        if (PORTE_UN_PREFIXE.test(cle)) suspectes.push([...chemin, cle]);
        descendre(v, [...chemin, cle]);
      }
    }
  };
  descendre(doc, []);
  return { feuilles, suspectes };
}

/** Le chemin déclaré qui correspond (`[]` = un indice), sinon `undefined`. */
function declarationDe(col: ColonneJsonChiffree, chemin: readonly string[]): string | undefined {
  return col.chemins.find((declare) => {
    const attendu = declare.replaceAll("[]", ".[]").split(".");
    return (
      attendu.length === chemin.length &&
      attendu.every((s, i) => (s === "[]" ? /^\d+$/.test(chemin[i] ?? "") : s === chemin[i]))
    );
  });
}

export function cheminDeclare(col: ColonneJsonChiffree, chemin: readonly string[]): boolean {
  return declarationDe(col, chemin) !== undefined;
}

/** Ce qui sort au journal : un nom de clé non déclaré peut être une donnée, il n'est jamais affiché. */
function libelle(col: ColonneJsonChiffree, chemin: readonly string[]): string {
  return declarationDe(col, chemin) ?? `hors chemin (profondeur ${chemin.length})`;
}

type Ligne = { cle: string; doc: string | null };

function selection(col: ColonneJsonChiffree): string {
  return (
    `SELECT ${ident(col.cle.colonne)}::text AS cle, ${ident(col.colonne)}::text AS doc ` +
    `FROM ${ident(col.table)}`
  );
}
const typeCle = (col: ColonneJsonChiffree): string => (col.cle.type === "uuid" ? "uuid" : "text");

/** Les lignes qui portent `enc:v`, par lots ordonnés sur la clé primaire ; le premier lot part sans curseur. */
async function* parcourir(client: ClientRotation, col: ColonneJsonChiffree): AsyncGenerator<Ligne> {
  const cle = ident(col.cle.colonne);
  const filtre = `position('enc:v' in ${ident(col.colonne)}::text) > 0`;
  let curseur: string | undefined;
  for (;;) {
    const suite = curseur === undefined ? "" : ` AND ${cle} > $1::${typeCle(col)}`;
    const lot = await client.$queryRawUnsafe<Ligne[]>(
      `${selection(col)} WHERE ${filtre}${suite} ORDER BY ${cle} LIMIT ${TAILLE_LOT}`,
      ...(curseur === undefined ? [] : [curseur]),
    );
    for (const ligne of lot) {
      curseur = ligne.cle;
      yield ligne;
    }
    if (lot.length < TAILLE_LOT) return;
  }
}

const documentDe = (ligne: Ligne | undefined): unknown =>
  ligne?.doc == null ? null : (JSON.parse(ligne.doc) as unknown);

/** `enc:v2:` sans donnée liée connue : aucune colonne JSON n'en déclare, donc illisible. */
function classer(valeur: string): "courante" | "lecture" | "illisible" {
  if (!valeur.startsWith("enc:v1:")) return "illisible";
  return cleQuiDechiffre(valeur) ?? "illisible";
}

/** Le même clair sous la clé courante, ou `null` si ce n'est pas exactement possible (chiffré imbriqué). */
function rechiffrer(ancien: string): string | null {
  const clair = decryptPii(ancien);
  const neuf = encryptPii(clair);
  return cleQuiDechiffre(neuf) === "courante" && decryptPii(neuf) === clair ? neuf : null;
}

function rapportVide(col: ColonneJsonChiffree): RapportColonne {
  return {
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
    suspectes: 0,
    horsChemin: 0,
    nonTraitables: 0,
    idsIllisibles: [],
    idsConflits: [],
  };
}

async function traiterLigne(
  client: ClientRotation,
  col: ColonneJsonChiffree,
  r: RapportColonne,
  premiere: Ligne,
  appliquer: boolean,
): Promise<void> {
  const id = premiere.cle;
  const ecriture =
    `UPDATE ${ident(col.table)} SET ${ident(col.colonne)} = ` +
    `jsonb_set(${ident(col.colonne)}, $1::text[], to_jsonb($2::text), false) ` +
    `WHERE ${ident(col.cle.colonne)} = $3::${typeCle(col)} AND ${ident(col.colonne)} #>> $1::text[] = $4`;
  // Compté PAR VALEUR : après une relecture, une liste décalée ne compte rien deux fois, une valeur neuve si.
  const comptees = new Map<string, number>();
  let suspectesComptees = 0;
  let ligne: Ligne | undefined = premiere;

  for (let essai = 0; essai < TENTATIVES && ligne; essai += 1) {
    const { feuilles, suspectes } = trouverFeuilles(documentDe(ligne));
    if (suspectes.length > suspectesComptees) {
      r.suspectes += suspectes.length - suspectesComptees;
      suspectesComptees = suspectes.length;
    }
    const vues = new Map<string, number>();
    const aEcrire: Array<{ chemin: string[]; valeur: string; neuf: string }> = [];
    for (const { chemin, valeur } of feuilles) {
      const rang = (vues.get(valeur) ?? 0) + 1;
      vues.set(valeur, rang);
      const classe = classer(valeur);
      const nouvelle = rang > (comptees.get(valeur) ?? 0);
      if (nouvelle) {
        comptees.set(valeur, rang);
        if (!cheminDeclare(col, chemin)) r.horsChemin += 1;
        if (classe === "courante") r.courante += 1;
        else if (classe === "lecture") r.lecture += 1;
        else {
          r.illisibles += 1;
          r.idsIllisibles.push(`${id} ${libelle(col, chemin)}`);
        }
      }
      if (classe !== "lecture") continue;
      // `jsonb_set` ne change rien sur un chemin vide.
      const neuf = chemin.length === 0 ? null : appliquer ? rechiffrer(valeur) : undefined;
      if (neuf === null) {
        if (nouvelle) r.nonTraitables += 1;
      } else if (neuf !== undefined) aEcrire.push({ chemin, valeur, neuf });
    }

    let refusee: { chemin: string[] } | undefined;
    for (const f of aEcrire) {
      const n = await client.$executeRawUnsafe(ecriture, f.chemin, f.neuf, id, f.valeur);
      if (n !== 1) {
        refusee = f;
        break;
      }
      r.reecrites += 1;
      // Écrite : si l'application remet l'ancienne valeur, elle sera comptée de nouveau.
      comptees.set(f.valeur, (comptees.get(f.valeur) ?? 1) - 1);
    }
    if (!refusee) return;
    // La valeur a changé, la liste s'est décalée ou la ligne a disparu : on relit, on n'écrase rien.
    r.reprises += 1;
    [ligne] = await client.$queryRawUnsafe<Ligne[]>(
      `${selection(col)} WHERE ${ident(col.cle.colonne)} = $1::${typeCle(col)}`,
      id,
    );
    if (essai === TENTATIVES - 1 && ligne) {
      r.conflits += 1;
      r.idsConflits.push(`${id} ${libelle(col, refusee.chemin)}`);
    }
  }
}

const choisies = (colonnes: readonly ColonneJsonChiffree[] | undefined, table?: string) =>
  (colonnes ?? COLONNES_JSON).filter((c) => !table || c.modele === table);

export async function rotationJson(o: {
  client: ClientRotation;
  colonnes?: readonly ColonneJsonChiffree[];
  mode?: "essai" | "appliquer";
  table?: string;
  journal?: (ligne: string) => void;
}): Promise<RapportColonne[]> {
  const journal = o.journal ?? (() => undefined);
  const rapports: RapportColonne[] = [];
  for (const col of choisies(o.colonnes, o.table)) {
    const r = rapportVide(col);
    rapports.push(r);
    for await (const ligne of parcourir(o.client, col)) {
      r.lues += 1;
      await traiterLigne(o.client, col, r, ligne, o.mode === "appliquer");
    }
    journal(
      `${col.modele}.${col.champ} [json] : lues=${r.lues} courante=${r.courante} lecture=${r.lecture} ` +
        `illisibles=${r.illisibles} suspectes=${r.suspectes} horsChemin=${r.horsChemin} ` +
        `nonTraitables=${r.nonTraitables} reecrites=${r.reecrites} conflits=${r.conflits}`,
    );
  }
  return rapports;
}

/**
 * Empreinte des CLAIRS des feuilles (lecture seule) : `identifiant | chemin | sha256(clair)`, triés. Identique avant
 * et après une rotation. Les suspectes ne sont pas des chiffrés : la rotation n'y touche pas, elles sont hors empreinte.
 */
export async function controleJson(o: {
  client: ClientRotation;
  colonnes?: readonly ColonneJsonChiffree[];
  table?: string;
  journal?: (ligne: string) => void;
}): Promise<ControleColonne[]> {
  const journal = o.journal ?? (() => undefined);
  const sel = process.env["PII_CONTROLE_SEL"];
  const resultats: ControleColonne[] = [];
  for (const col of choisies(o.colonnes, o.table)) {
    let lues = 0;
    let illisibles = 0;
    const lignes: string[] = [];
    for await (const ligne of parcourir(o.client, col)) {
      lues += 1;
      for (const { chemin, valeur } of trouverFeuilles(documentDe(ligne)).feuilles) {
        if (classer(valeur) === "illisible") {
          illisibles += 1;
          continue;
        }
        const clair = createHash("sha256").update(decryptPii(valeur), "utf8").digest("hex");
        lignes.push(JSON.stringify([ligne.cle, chemin, clair]));
      }
    }
    const h = sel ? createHmac("sha256", sel) : createHash("sha256");
    h.update(JSON.stringify([`${col.modele}.${col.champ}`, lignes.sort()]));
    const r: ControleColonne = {
      modele: col.modele,
      champ: col.champ,
      lues,
      valeurs: lignes.length,
      illisibles,
      vides: 0,
      empreinte: h.digest("hex"),
    };
    resultats.push(r);
    journal(
      `${col.modele}.${col.champ} [json] : lues=${r.lues} valeurs=${r.valeurs} illisibles=${r.illisibles} ` +
        `empreinte=${r.empreinte}`,
    );
  }
  return resultats;
}
