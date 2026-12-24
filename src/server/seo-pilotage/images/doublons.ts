/**
 * Doublons et orphelines de la banque d'images (lot P-images-5).
 *
 * Une seule URL par image : on repère les fichiers identiques (empreinte exacte SHA-256) et les
 * fichiers visuellement très proches (dHash maison avec Sharp, distance de Hamming <= 5).
 * Une image « orpheline » est dans la banque mais dans aucune page ni aucun plan.
 *
 * MESURE seulement : aucune suppression, aucune écriture. Le rapport hebdomadaire ne contient
 * que des chemins relatifs à la banque et des nombres.
 *
 * Une « orpheline » est une CANDIDATE : ni les plans d'images, ni les pages lues, ni le code
 * ne citent son nom de fichier. Un chemin composé (`/illustrations/x/${slug}.avif`) couvre tous les
 * fichiers de sa forme ; les autres compositions restent invisibles : à vérifier à la main.
 */
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { basename, join, relative } from "node:path";

export const DISTANCE_MAX_PERCEPTUELLE = 5;
const EXTENSIONS = /\.(avif|webp|jpe?g|png)$/i;
/** Un aplat (ou presque) donne un dHash sans information : jamais rapproché d'un autre. */
const PERCEPTUELLE_MUETTE = "0000000000000000";
const FICHIERS_CODE = /\.(tsx?|jsx?|json|mdx?|css)$/i;
const NOM_IMAGE = /[\w%.@-]+\.(?:avif|webp|jpe?g|png)/gi;

/** Chemin composé écrit en toutes lettres à partir de `/illustrations/`. */
const CHEMIN_COMPOSE =
  /\/illustrations\/(?:[\w./-]|\$\{[^}`\n]*\})*\$\{[^}`\n]*\}(?:[\w./-]|\$\{[^}`\n]*\})*\.(?:avif|webp|jpe?g|png)/gi;

export interface FichierBanque {
  /** Chemin public, ex. `/illustrations/x.avif`. */
  readonly chemin: string;
  readonly exacte: string;
  /** dHash 64 bits en hexadécimal (16 caractères), `null` si illisible. */
  readonly perceptuelle: string | null;
}

export interface GroupeDoublons {
  readonly type: "exact" | "perceptuel";
  readonly chemins: readonly string[];
}

export interface RapportDoublons {
  readonly fichiers: number;
  readonly groupes: readonly GroupeDoublons[];
  readonly orphelines: readonly string[];
}

export function empreinteExacte(octets: Uint8Array): string {
  return createHash("sha256").update(octets).digest("hex");
}

/** dHash : réduction 9x8 en niveaux de gris, un bit par comparaison horizontale. */
export async function empreintePerceptuelle(octets: Uint8Array): Promise<string | null> {
  try {
    const { default: sharp } = await import("sharp");
    const { data } = await sharp(Buffer.from(octets))
      .greyscale()
      .resize(9, 8, { fit: "fill" })
      .raw()
      .toBuffer({ resolveWithObject: true });
    let bits = "";
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        bits += data[y * 9 + x]! > data[y * 9 + x + 1]! ? "1" : "0";
      }
    }
    let hex = "";
    for (let i = 0; i < 64; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
    return hex;
  } catch {
    return null;
  }
}

export function distanceHamming(a: string, b: string): number {
  let d = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    let x = parseInt(a[i]!, 16) ^ parseInt(b[i]!, 16);
    while (x) {
      d += x & 1;
      x >>= 1;
    }
  }
  return d;
}

export function trouverDoublons(fichiers: readonly FichierBanque[]): GroupeDoublons[] {
  const groupes: GroupeDoublons[] = [];
  const parHash = new Map<string, string[]>();
  for (const f of fichiers) parHash.set(f.exacte, [...(parHash.get(f.exacte) ?? []), f.chemin]);
  for (const chemins of parHash.values()) {
    if (chemins.length > 1) groupes.push({ type: "exact", chemins: [...chemins].sort() });
  }
  // Perceptuel : un représentant par contenu exact, regroupé par composantes connexes.
  const uniques = [...new Map(fichiers.map((f) => [f.exacte, f])).values()].filter(
    (f) => f.perceptuelle !== null && f.perceptuelle !== PERCEPTUELLE_MUETTE,
  );
  const parent = uniques.map((_, i) => i);
  const racine = (i: number): number => (parent[i] === i ? i : (parent[i] = racine(parent[i]!)));
  for (let i = 0; i < uniques.length; i++) {
    for (let j = i + 1; j < uniques.length; j++) {
      if (
        distanceHamming(uniques[i]!.perceptuelle!, uniques[j]!.perceptuelle!) <=
        DISTANCE_MAX_PERCEPTUELLE
      ) {
        parent[racine(j)] = racine(i);
      }
    }
  }
  const composantes = new Map<number, string[]>();
  uniques.forEach((f, i) => {
    const r = racine(i);
    composantes.set(r, [...(composantes.get(r) ?? []), f.chemin]);
  });
  for (const chemins of composantes.values()) {
    if (chemins.length > 1) groupes.push({ type: "perceptuel", chemins: chemins.sort() });
  }
  return groupes;
}

export function trouverOrphelines(
  fichiers: readonly FichierBanque[],
  references: ReadonlySet<string>,
  motifs: readonly RegExp[] = [],
): string[] {
  return fichiers
    .map((f) => f.chemin)
    .filter((c) => !references.has(basename(c)) && !motifs.some((m) => m.test(c)))
    .sort();
}

async function lister(dossier: string): Promise<string[]> {
  const sortie: string[] = [];
  for (const e of await readdir(dossier, { withFileTypes: true })) {
    const p = join(dossier, e.name);
    if (e.isDirectory()) sortie.push(...(await lister(p)));
    else if (EXTENSIONS.test(e.name)) sortie.push(p);
  }
  return sortie;
}

export interface ReferencesCode {
  readonly noms: Set<string>;
  readonly motifs: readonly RegExp[];
}

/** `…/${slug}.avif` → expression qui couvre un seul segment à chaque emplacement variable. */
function motifDe(chemin: string): RegExp {
  const morceaux = chemin.split(/\$\{[^}]*\}/).map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`${morceaux.join("[^/]+")}$`);
}

/** Images citées par le code (hors tests). Dossier illisible : lève. */
export async function referencesDuCode(dossiers: readonly string[]): Promise<ReferencesCode> {
  const noms = new Set<string>();
  const composes = new Set<string>();
  const visiter = async (dossier: string): Promise<void> => {
    for (const e of await readdir(dossier, { withFileTypes: true })) {
      const p = join(dossier, e.name);
      if (e.isDirectory()) {
        if (e.name !== "__tests__" && e.name !== "node_modules") await visiter(p);
      } else if (FICHIERS_CODE.test(e.name) && !/\.(spec|test)\./.test(e.name)) {
        const texte = await readFile(p, "utf8");
        for (const m of texte.matchAll(NOM_IMAGE)) noms.add(m[0]);
        for (const m of texte.matchAll(CHEMIN_COMPOSE)) composes.add(m[0]);
      }
    }
  };
  for (const d of dossiers) await visiter(d);
  return { noms, motifs: [...composes].map(motifDe) };
}

/** Lit la banque (`public/<sousDossier>`) et rapporte doublons et orphelines. Ne supprime rien. */
export async function rapportDoublons(
  racinePublic: string,
  sousDossier: string,
  references: ReadonlySet<string>,
  motifs: readonly RegExp[] = [],
): Promise<RapportDoublons> {
  const fichiers: FichierBanque[] = [];
  for (const p of (await lister(join(racinePublic, sousDossier))).sort()) {
    const octets = await readFile(p);
    fichiers.push({
      chemin: "/" + relative(racinePublic, p).split("\\").join("/"),
      exacte: empreinteExacte(octets),
      perceptuelle: await empreintePerceptuelle(octets),
    });
  }
  return {
    fichiers: fichiers.length,
    groupes: trouverDoublons(fichiers),
    orphelines: trouverOrphelines(fichiers, references, motifs),
  };
}
