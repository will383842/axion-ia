/**
 * ROTATION DE LA CLÉ PII : les fichiers chiffrés dans R2 (#2464, fiche 4). Procédure : docs/runbooks/R30-rotation-cle-pii.md.
 *
 * Usage (depuis un clone du dépôt, avec DATABASE_URL, les variables R2_*, PII_ENCRYPTION_KEY = NOUVELLE clé et
 * PII_ENCRYPTION_KEYS_LECTURE = ANCIENNE clé) :
 *   pnpm tsx scripts/securite/rotation-cle-r2.ts                          # essai (par défaut) : n'écrit rien
 *   pnpm tsx scripts/securite/rotation-cle-r2.ts --appliquer --limite 1   # réécrit une seule facture
 *   pnpm tsx scripts/securite/rotation-cle-r2.ts --appliquer              # réécrit les factures
 *   pnpm tsx scripts/securite/rotation-cle-r2.ts --inventaire             # en plus : tout le compartiment, 4 octets par objet
 *
 * Factures : réécrites sur place, à condition que l'objet n'ait pas changé (`If-Match`), après contrôle de l'empreinte
 * gardée en base et relecture. Son des visios : JAMAIS réécrit, seulement compté.
 * Ce script ne supprime aucun objet. Il n'affiche que des nombres et des noms d'objets.
 * Code de sortie : 0 = verdict complet ; 3 = verdict refusé ; 1 = échec ; 2 = argument refusé.
 */
import { createHash } from "node:crypto";

import {
  chiffrerOctetsPii,
  cleQuiDechiffreOctets,
  dechiffrerOctetsPii,
  ENTETE_OCTETS_V1,
} from "@/lib/pii-crypto";
import { FICHIERS_CHIFFRES, type FichierChiffre } from "@/lib/pii-fichiers-chiffres";

const TYPE_CONTENU = "application/octet-stream";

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
  reecrits: number;
  conflits: number;
  /** Disparus entre la liste et la lecture (purge en cours) : sans objet à traiter. */
  disparus: number;
  plusAncien: Date | null;
  /** Noms d'objets (identifiants) des cas à instruire. */
  cas: {
    restants: string[];
    illisibles: string[];
    nonAxb1: string[];
    sansLigne: string[];
    empreinteDifferente: string[];
    conflits: string[];
  };
}
export interface RapportR2 {
  mode: "essai" | "appliquer";
  prefixes: RapportPrefixe[];
  listeComplete: boolean;
  limite: number | null;
  inventaire?: Record<string, number>;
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
): Promise<{ octets: Buffer; etag: string } | "disparu" | "change"> {
  const tete = await port.entete(cle);
  if (!tete) return "disparu";
  const octets = await port.lire(cle, tete.etag);
  if (octets) return { octets, etag: tete.etag };
  return (await port.entete(cle)) ? "change" : "disparu";
}

const estAxb1 = (o: Buffer): boolean =>
  o.subarray(0, ENTETE_OCTETS_V1.length).equals(ENTETE_OCTETS_V1);

/** Réécrit UN objet déjà déchiffré. `false` : conflit (rien d'écrasé) ou relecture finale manquée. */
async function reecrire(port: PortR2, cle: string, clair: Buffer, etag: string): Promise<boolean> {
  const neuf = chiffrerOctetsPii(clair);
  if (cleQuiDechiffreOctets(neuf) !== "courante" || !dechiffrerOctetsPii(neuf).equals(clair))
    throw new Error("[rotation-cle-r2] le rechiffrement ne se relit pas : écriture refusée");
  if (!(await port.remplacer(cle, neuf, etag, TYPE_CONTENU))) return false;
  const relu = await lireEntier(port, cle);
  if (typeof relu === "string" || cleQuiDechiffreOctets(relu.octets) !== "courante") return false;
  return dechiffrerOctetsPii(relu.octets).equals(clair);
}

export async function rotationR2(opts: {
  port: PortR2;
  /** SHA-256 du clair gardé en base pour cet objet ; `null` = aucune ligne. */
  empreinteAttendue: (cle: string) => Promise<string | null>;
  mode?: "essai" | "appliquer";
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
  };
  let essais = 0;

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
      reecrits: 0,
      conflits: 0,
      disparus: 0,
      plusAncien: null,
      cas: {
        restants: [],
        illisibles: [],
        nonAxb1: [],
        sansLigne: [],
        empreinteDifferente: [],
        conflits: [],
      },
    };
    rapport.prefixes.push(r);
    const complete = await parcourir(port, f.prefixe, async ({ cle, modifieLe }) => {
      r.objets += 1;
      if (modifieLe && (!r.plusAncien || modifieLe < r.plusAncien)) r.plusAncien = modifieLe;
      const conflit = (): void => {
        r.conflits += 1;
        r.cas.conflits.push(cle);
      };
      const lu = await lireEntier(port, cle);
      if (lu === "disparu") {
        r.disparus += 1;
        return;
      }
      if (lu === "change") return conflit();
      if (!estAxb1(lu.octets)) {
        r.nonAxb1 += 1;
        r.cas.nonAxb1.push(cle);
        return;
      }
      const classe = cleQuiDechiffreOctets(lu.octets);
      if (classe === "courante") {
        r.courante += 1;
        return;
      }
      if (classe === null) {
        r.illisibles += 1;
        r.cas.illisibles.push(cle);
        return;
      }
      r.lecture += 1;
      if (f.mode !== "reecrire") {
        r.cas.restants.push(cle);
        return;
      }
      const clair = dechiffrerOctetsPii(lu.octets);
      const attendue = await opts.empreinteAttendue(cle);
      if (attendue === null) {
        r.sansLigne += 1;
        r.cas.sansLigne.push(cle);
      } else if (createHash("sha256").update(clair).digest("hex") !== attendue) {
        r.empreinteDifferente += 1;
        r.cas.empreinteDifferente.push(cle);
        return;
      }
      if (mode !== "appliquer" || essais >= (opts.limite ?? Infinity)) {
        r.cas.restants.push(cle);
        return;
      }
      essais += 1;
      if (await reecrire(port, cle, clair, lu.etag)) r.reecrits += 1;
      else conflit();
    });
    if (!complete) rapport.listeComplete = false;
    journal(
      `${f.prefixe} [${f.mode}] : objets=${r.objets} courante=${r.courante} lecture=${r.lecture} ` +
        `illisibles=${r.illisibles} nonAXB1=${r.nonAxb1} sansLigne=${r.sansLigne} ` +
        `empreinteDifferente=${r.empreinteDifferente} reecrits=${r.reecrits} conflits=${r.conflits} ` +
        `disparus=${r.disparus}` +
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
  const complete = await parcourir(port, "", async ({ cle, taille }) => {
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
  });
  if (!complete) throw new Error("[rotation-cle-r2] liste incomplète : inventaire incomplet");
  for (const [prefixe, n] of Object.entries(comptes))
    opts.journal?.(`inventaire ${prefixe} : ${n} objet(s) AXB1`);
  return comptes;
}

export function conclusionR2(r: RapportR2): { complet: boolean; lignes: string[] } {
  const lignes: string[] = [];
  const refus: string[] = [];
  for (const p of r.prefixes) {
    const restant = p.lecture - p.reecrits - p.empreinteDifferente;
    if (restant > 0) refus.push(`${p.prefixe} : ${restant} objet(s) encore sous l'ancienne clé`);
    if (p.illisibles > 0) refus.push(`${p.prefixe} : ${p.illisibles} illisible(s)`);
    if (p.conflits > 0) refus.push(`${p.prefixe} : ${p.conflits} conflit(s), relancer`);
    if (p.empreinteDifferente > 0)
      refus.push(`${p.prefixe} : ${p.empreinteDifferente} à empreinte différente de la base`);
    for (const [genre, noms] of Object.entries(p.cas))
      for (const nom of noms) lignes.push(`à instruire [${genre}] ${nom}`);
  }
  if (!r.listeComplete) refus.push("liste incomplète");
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
  return { complet: refus.length === 0, lignes };
}

class RefusArgument extends Error {
  override name = "RefusArgument";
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

async function principal(): Promise<number> {
  const { mode, inventaire, limite } = lireArguments(process.argv.slice(2));
  if (!process.env["PII_ENCRYPTION_KEY"])
    throw new Error("PII_ENCRYPTION_KEY absente : rien à faire.");
  const r2 = await import("@/lib/r2-storage");
  if (!r2.isR2Configured()) throw new Error("R2 non configuré : rien à faire.");
  const { prisma } = await import("@/lib/prisma");

  const absent = (e: unknown): boolean =>
    e instanceof r2.ObjetR2Modifie ||
    (e as { name?: string })?.name === "NoSuchKey" ||
    (e as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode === 404;
  const port: PortR2 = {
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
  const journal = (l: string): void => console.log(l);

  console.log(`MODE : ${mode === "appliquer" ? "APPLIQUER" : "ESSAI (rien n'est écrit)"}`);
  const rapport = await rotationR2({
    port,
    mode,
    ...(limite ? { limite } : {}),
    journal,
    empreinteAttendue: async (cle) =>
      (
        await prisma.apporteurFactureRecue.findFirst({
          where: { cleR2: cle },
          select: { sha256: true },
        })
      )?.sha256 ?? null,
  });
  if (inventaire) rapport.inventaire = await inventaireAxb1({ port, journal });
  const verdict = conclusionR2(rapport);
  for (const l of verdict.lignes) console.log(l);
  return verdict.complet ? 0 : 3;
}

if (process.argv[1]?.endsWith("rotation-cle-r2.ts")) {
  principal().then(
    (code) => process.exit(code),
    (e: unknown) => {
      if (e instanceof RefusArgument) {
        console.error(`rotation-cle-r2 : refus : ${e.message}`);
        process.exit(2);
      }
      // Ni `e.message` ni la pile : le nom ou le code seulement.
      const code = (e as { code?: unknown } | null)?.code;
      console.error(
        "rotation-cle-r2 : échec :",
        typeof code === "string" ? code : e instanceof Error ? e.name : "erreur",
      );
      process.exit(1);
    },
  );
}
