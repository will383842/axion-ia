/**
 * Contrôle des OCTETS d'une pièce jointe du formulaire de contact (serveur).
 *
 * Sorti de `@/lib/contact/pieces-jointes` le 2026-10-16 : ce module est importé
 * par le formulaire (navigateur), et tout ce qui s'y trouve part dans le JS de
 * `/contact`. Signatures magiques, `VBA_OLE`, répertoire central ZIP et
 * `ScruteurPieceJointe` n'ont aucun usage côté navigateur : ils vivent ici.
 *
 * ⚠️ Pas de `import "server-only"` : le worker (`tsx`) importe la chaîne
 * `server/contact/pieces-jointes` et le paquet y lève à l'exécution. La
 * frontière est tenue par un test (`le-formulaire-nimporte-pas-lanalyse`).
 */

import { constants, inflateRawSync } from "node:zlib";

import {
  EXTENSIONS_MACROS,
  FORMATS_PIECE_JOINTE,
  MESSAGES_PIECES_JOINTES,
  extensionPieceJointe,
  formatDepuisExtension,
  type FormatPieceJointe,
} from "@/lib/contact/pieces-jointes";

// ---- Contrôle des octets -----------------------------------------------------
//
// Le serveur ne reçoit plus le fichier : il le LIT dans R2, par morceaux. Le
// contrôle se fait donc en trois lectures, chacune bornée :
//   1. le DÉBUT (`TAILLE_ENTETE_ANALYSEE`, par `Range`) — signature, balisage ;
//   2. pour un Office récent ou un ODT, la FIN puis le RÉPERTOIRE CENTRAL de
//      l'archive (par `Range`) — la liste des entrées, où se lisent les macros,
//      sans rien décompresser ni télécharger le reste ;
//   3. le flux complet, une fois, pour l'antivirus et l'empreinte — et, au
//      passage, les deux contrôles qui demandent tout le fichier (macros d'un
//      Office ancien, caractères de contrôle d'un texte) : `ScruteurPieceJointe`.

/** Octets lus au début du fichier (8 Ko au moins : balisage d'un texte). */
export const TAILLE_ENTETE_ANALYSEE = 8 * 1024;
/** Octets lus à la fin d'une archive : l'enregistrement de fin + son commentaire (64 Ko). */
export const TAILLE_FIN_ZIP_ANALYSEE = 22 + 0xffff;
/** Répertoire central lu au plus (au-delà : refusé, aucun document réel n'en a autant). */
export const TAILLE_MAX_REPERTOIRE_ZIP = 4 * 1024 * 1024;

export type MotifRefus = "format" | "macros" | "contenu";

export type ResultatAnalyse =
  | { readonly ok: true; readonly format: FormatPieceJointe; readonly mime: string }
  | { readonly ok: false; readonly motif: MotifRefus; readonly message: string };

function commencePar(o: Uint8Array, entete: ReadonlyArray<number>, decalage = 0): boolean {
  if (o.length < decalage + entete.length) return false;
  return entete.every((b, i) => o[decalage + i] === b);
}

function octetsAscii(texte: string): number[] {
  return Array.from(texte, (c) => c.charCodeAt(0));
}

function indexDe(o: Uint8Array, motif: ReadonlyArray<number>): number {
  const premier = motif[0]!;
  const fin = o.length - motif.length;
  for (let i = 0; i <= fin; i++) {
    if (o[i] !== premier) continue;
    let j = 1;
    while (j < motif.length && o[i + j] === motif[j]) j++;
    if (j === motif.length) return i;
  }
  return -1;
}

const ZIP = [0x50, 0x4b, 0x03, 0x04] as const;
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1] as const;
/** `_VBA_PROJECT` en UTF-16 : le flux où un Office ancien range ses macros. */
const VBA_OLE = Array.from("_VBA_PROJECT").flatMap((c) => [c.charCodeAt(0), 0]);
const MIMETYPE_ODT = octetsAscii("mimetypeapplication/vnd.oasis.opendocument.text");

/**
 * Un exécutable, quel que soit son nom : Windows (MZ), Linux (ELF), macOS
 * (Mach-O, binaire universel), script (`#!`).
 */
export function estExecutable(o: Uint8Array): boolean {
  return (
    commencePar(o, [0x4d, 0x5a]) ||
    commencePar(o, [0x7f, 0x45, 0x4c, 0x46]) ||
    commencePar(o, [0xfe, 0xed, 0xfa, 0xce]) ||
    commencePar(o, [0xfe, 0xed, 0xfa, 0xcf]) ||
    commencePar(o, [0xce, 0xfa, 0xed, 0xfe]) ||
    commencePar(o, [0xcf, 0xfa, 0xed, 0xfe]) ||
    commencePar(o, [0xca, 0xfe, 0xba, 0xbe]) ||
    commencePar(o, [0x23, 0x21])
  );
}

/**
 * Du balisage (HTML, SVG, XML) — refusé même sous `.txt` ou `.csv`. Le motif
 * n'est pas ancré : il se cherche dans les 8 premiers Ko, où qu'il soit.
 */
export function ressembleABalisage(o: Uint8Array): boolean {
  const debut = new TextDecoder("latin1").decode(o.subarray(0, TAILLE_ENTETE_ANALYSEE));
  return /<\s*(!doctype|html|head|body|svg|script|iframe|object|embed|\?xml)\b/i.test(debut);
}

/** Texte : aucun octet nul, aucun caractère de contrôle hors tabulation et sauts de ligne. */
function texteSain(o: Uint8Array): boolean {
  for (const b of o) {
    if (b === 0x09 || b === 0x0a || b === 0x0d || b === 0x0c) continue;
    if (b < 0x20 || b === 0x7f) return false;
  }
  return true;
}

/** Les formats dont la conformité se lit dans le RÉPERTOIRE CENTRAL de l'archive. */
export function demandeRepertoireZip(format: FormatPieceJointe): boolean {
  return format === "docx" || format === "xlsx" || format === "pptx" || format === "odt";
}

function refus(motif: MotifRefus, nom: string): ResultatAnalyse {
  return { ok: false, motif, message: MESSAGES_PIECES_JOINTES[motif](nom) };
}

/**
 * Lecture 1 — le DÉBUT du fichier (les `TAILLE_ENTETE_ANALYSEE` premiers
 * octets) correspond-il au format annoncé par l'extension ?
 */
export function analyserEntetePieceJointe(nom: string, debut: Uint8Array): ResultatAnalyse {
  const ext = extensionPieceJointe(nom);
  if (ext && EXTENSIONS_MACROS.has(ext)) return refus("macros", nom);
  const format = formatDepuisExtension(nom);
  if (!format) return refus("format", nom);
  if (estExecutable(debut)) return refus("contenu", nom);

  let conforme: boolean;
  switch (format) {
    case "pdf":
      conforme = commencePar(debut, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
      break;
    case "png":
      conforme = commencePar(debut, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      break;
    case "jpg":
      conforme = commencePar(debut, [0xff, 0xd8, 0xff]);
      break;
    case "zip":
    case "docx":
    case "xlsx":
    case "pptx":
      conforme = commencePar(debut, ZIP);
      break;
    case "odt":
      // L'entrée `mimetype` est la première, stockée sans compression (norme ODF) :
      // son nom (30 octets d'en-tête) puis son contenu.
      conforme = commencePar(debut, ZIP) && commencePar(debut, MIMETYPE_ODT, 30);
      break;
    case "doc":
    case "xls":
    case "ppt":
      conforme = commencePar(debut, OLE);
      break;
    case "txt":
    case "csv":
      conforme = !ressembleABalisage(debut);
      break;
  }
  if (!conforme) return refus("contenu", nom);
  return { ok: true, format, mime: FORMATS_PIECE_JOINTE[format].mime };
}

// ---- Répertoire central d'une archive ZIP -----------------------------------

const u16 = (o: Uint8Array, i: number) => o[i]! | (o[i + 1]! << 8);
const u32 = (o: Uint8Array, i: number) => (u16(o, i) + u16(o, i + 2) * 0x10000) >>> 0;
const u64 = (o: Uint8Array, i: number) => u32(o, i) + u32(o, i + 4) * 0x1_0000_0000;

export interface PlageRepertoire {
  /** Position ABSOLUE du répertoire central dans le fichier. */
  readonly debut: number;
  readonly taille: number;
}

/**
 * Lecture 2a — où est le répertoire central ? `fin` = les derniers octets du
 * fichier (`TAILLE_FIN_ZIP_ANALYSEE` au plus), `tailleTotale` = sa taille
 * réelle. Rend `null` si l'archive est illisible (refusée). Gère ZIP64.
 */
export function localiserRepertoireZip(
  fin: Uint8Array,
  tailleTotale: number,
): PlageRepertoire | null {
  const decalageFin = tailleTotale - fin.length;
  let eocd = -1;
  for (let i = fin.length - 22; i >= 0; i--) {
    if (fin[i] === 0x50 && fin[i + 1] === 0x4b && fin[i + 2] === 0x05 && fin[i + 3] === 0x06) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  let taille = u32(fin, eocd + 12);
  let debut = u32(fin, eocd + 16);
  if (taille === 0xffffffff || debut === 0xffffffff || u16(fin, eocd + 10) === 0xffff) {
    // ZIP64 : le localisateur (20 octets) précède l'enregistrement de fin.
    const loc = eocd - 20;
    if (loc < 0 || u32(fin, loc) !== 0x07064b50) return null;
    const enreg = u64(fin, loc + 8) - decalageFin;
    if (enreg < 0 || enreg + 56 > fin.length || u32(fin, enreg) !== 0x06064b50) return null;
    taille = u64(fin, enreg + 40);
    debut = u64(fin, enreg + 48);
  }
  if (taille <= 0 || debut < 0 || debut + taille > tailleTotale) return null;
  return { debut, taille };
}

/**
 * Lecture 2b — les NOMS des entrées, lus dans le répertoire central. Rend
 * `null` s'il est mal formé. Aucune donnée n'est décompressée.
 */
export function nomsRepertoireZip(repertoire: Uint8Array): string[] | null {
  const noms: string[] = [];
  const decodeur = new TextDecoder("utf-8");
  let i = 0;
  while (i + 46 <= repertoire.length) {
    if (u32(repertoire, i) !== 0x02014b50) return null;
    const lNom = u16(repertoire, i + 28);
    const lExtra = u16(repertoire, i + 30);
    const lComm = u16(repertoire, i + 32);
    if (i + 46 + lNom > repertoire.length) return null;
    noms.push(decodeur.decode(repertoire.subarray(i + 46, i + 46 + lNom)));
    i += 46 + lNom + lExtra + lComm;
  }
  return noms.length > 0 ? noms : null;
}

// ---- ODT : ce qui cache une macro, ou empêche de la voir (F7-S2) -------------

/** Un segment entier `basic` ou `scripts`, à la racine ou dans un sous-document. */
const MACRO_ODF = /(^|\/)(basic|scripts)\//;
/** Module ou bibliothèque Basic, quel que soit son dossier. */
const MODULE_BASIC = /\.(xba|xlb|bas)$/;
/**
 * Archive dans l'archive, document à macros ou programme embarqué : leur contenu
 * ne se lit pas dans le répertoire. En doute, refusé.
 */
const EMBARQUE_OPAQUE =
  /\.(zip|jar|class|7z|rar|gz|tar|odt|ott|ods|ots|odp|otp|odg|odm|odb|doc|dot|docm|dotm|xls|xlsm|xltm|xlsb|ppt|pptm|potm|ppsm|xlam|ppam|oxt|sxw|exe|dll|msi|scr|com|wsf|vbs|vbe|js|jse|py|bsh|sh|bat|cmd|ps1|lnk|hta)$/;
/** Taille décompressée ANNONCÉE au plus (le fichier lui-même pèse 25 Mo au plus). */
export const TAILLE_MAX_DECOMPRESSEE_ODT = 300 * 1024 * 1024;
/** Manifeste lu au plus, une fois décompressé. */
const TAILLE_MAX_MANIFESTE = 1024 * 1024;
/** Nom d'un en-tête local au plus : au-delà, refusé SANS être décodé. */
const TAILLE_MAX_NOM_LOCAL = 1024;
/** En-têtes locaux examinés au plus : borne le coût de faux en-têtes chevauchants. */
const MAX_ENTETES_LOCAUX = 20_000;
/** Octets gardés du début d'une entrée pour en lire la signature. */
const TAILLE_DEBUT_OBJET = 512;
/**
 * Budget CUMULÉ par fichier pour lire les signatures : les entrées peuvent se
 * chevaucher et viser toutes la même zone très compressée. Au-delà : refusé.
 */
const MAX_DECOMPRESSIONS = 10_000;
const MAX_OCTETS_DECOMPRESSES = 32 * 1024 * 1024;
/** Fin du fichier gardée pour relire le répertoire central. */
const TAILLE_QUEUE_ODT = TAILLE_MAX_REPERTOIRE_ZIP + 1024 * 1024;

/** Espaces et points de fin retirés (certains systèmes les ignorent), en temps linéaire. */
function sansFinNeutre(n: string): string {
  let fin = n.length;
  while (fin > 0 && (n[fin - 1] === " " || n[fin - 1] === ".")) fin--;
  return n.slice(0, fin);
}

/** Ce qu'il reste à décompresser pour UN fichier. */
interface Budget {
  appels: number;
  octets: number;
}

/** Ancien fichier Office (objet OLE), archive ou document ZIP, programme. */
function signatureRefusee(o: Uint8Array): boolean {
  return commencePar(o, OLE) || commencePar(o, ZIP) || estExecutable(o);
}

/**
 * Les premiers octets d'une entrée ont-ils une signature refusée ? Illisible,
 * indécidable ou budget épuisé : refusé. `debut` = les premiers octets de ses
 * données, `methode` = celle de l'en-tête local.
 */
function debutRefuse(debut: Uint8Array, methode: number, budget: Budget): boolean {
  if (methode === 0) return signatureRefusee(debut);
  if (commencePar(debut, OLE)) return true;
  if (methode !== 8) return true;
  // Par tranches croissantes : on ne décompresse que de quoi lire la signature.
  // Un appel rend au plus ~1 032 fois sa tranche (528 Ko) : le budget borne la somme.
  for (let n = 64; ; n *= 2) {
    if (--budget.appels < 0) return true;
    const tranche = debut.subarray(0, n);
    let lu: { buffer: Buffer; engine: { bytesWritten: number } };
    try {
      lu = inflateRawSync(tranche, {
        finishFlush: constants.Z_SYNC_FLUSH,
        info: true,
      }) as unknown as typeof lu;
    } catch {
      return true;
    }
    budget.octets -= lu.buffer.length;
    if (budget.octets < 0) return true;
    if (signatureRefusee(lu.buffer)) return true;
    if (lu.buffer.length >= OLE.length) return false;
    // Flux terminé avant 8 octets, sans signature refusée.
    if (lu.engine.bytesWritten < tranche.length) return false;
    // Tout est consommé sans 8 octets : indécidable si la capture est pleine.
    if (n >= debut.length) return debut.length >= TAILLE_DEBUT_OBJET;
  }
}

/** Les premiers octets des données d'une entrée, captés au fil du flux. */
class Capture {
  private readonly tampon: Uint8Array;
  private lus = 0;

  constructor(
    /** Position ABSOLUE de l'en-tête local, et de ses données. */
    readonly position: number,
    private readonly debut: number,
    readonly methode: number,
    max: number,
  ) {
    this.tampon = new Uint8Array(max);
  }

  /** `octets` commencent à la position absolue `depart`. Rend `true` une fois pleine. */
  alimenter(octets: Uint8Array, depart: number): boolean {
    const de = this.debut + this.lus - depart;
    if (de >= 0 && de < octets.length) {
      const part = octets.subarray(de, de + this.tampon.length - this.lus);
      this.tampon.set(part, this.lus);
      this.lus += part.length;
    }
    return this.lus === this.tampon.length;
  }

  get octets(): Uint8Array {
    return this.tampon.subarray(0, this.lus);
  }
}

/** Ce que le NOM d'une entrée d'un ODT suffit à refuser. */
function motifNomOdt(nomEntree: string): MotifRefus | null {
  const n = nomEntree.toLowerCase();
  // `\` ou caractère de contrôle : chaque lecteur découpe le chemin à sa façon.
  if (n.includes("\\") || /[\u0000-\u001f]/.test(n)) return "contenu";
  const court = sansFinNeutre(n);
  if (MACRO_ODF.test(n) || MODULE_BASIC.test(court)) return "macros";
  if (n === "encrypted-package" || EMBARQUE_OPAQUE.test(court)) return "contenu";
  return null;
}

/** Un en-tête local vu pendant le flux. */
interface EnteteLocal {
  /** Octets du nom, tels quels (deux noms invalides ne se confondent pas). */
  readonly nom: string;
  readonly methode: number;
  /** Position ABSOLUE de ses données. */
  readonly donnees: number;
  /** Annonce lui-même aucune donnée (et aucun descripteur à suivre). */
  readonly vide: boolean;
}

/**
 * Le répertoire central relu en entier : archive chiffrée, tailles démesurées,
 * données cachées avant ou après, entrée sans en-tête local concordant ou qui en
 * chevauche une autre, manifeste qui annonce un chiffrement ou des macros.
 * `queue` = les derniers octets du fichier, `taille` = sa taille réelle,
 * `locaux` = les en-têtes locaux vus, par position. `suivis` = les entrées
 * stockées dont les données commencent comme un en-tête ZIP, par position.
 */
function motifStructureOdt(
  queue: Uint8Array,
  taille: number,
  capte: Capture | null,
  locaux: ReadonlyMap<number, EnteteLocal>,
  suivis: ReadonlySet<number>,
): MotifRefus | null {
  const decalage = taille - queue.length;
  let eocd = queue.length - 22;
  while (eocd >= 0 && u32(queue, eocd) !== 0x06054b50) eocd--;
  // Rien après l'enregistrement de fin, hors son commentaire déclaré.
  if (eocd < 0 || eocd + 22 + u16(queue, eocd + 20) !== queue.length) return "contenu";
  const nombre = u16(queue, eocd + 10);
  const tailleRepertoire = u32(queue, eocd + 12);
  const debutRepertoire = u32(queue, eocd + 16);
  // Le répertoire finit exactement là où l'enregistrement de fin commence
  // (écarte aussi ZIP64, dont un ODT de 25 Mo n'a pas besoin).
  if (debutRepertoire + tailleRepertoire !== decalage + eocd) return "contenu";
  let i = debutRepertoire - decalage;
  if (i < 0) return "contenu";
  let lues = 0;
  let decompresse = 0;
  let manifeste: { methode: number; comprime: number; local: number } | null = null;
  const plages: Array<readonly [debut: number, fin: number]> = [];
  /** Taille stockée de chaque entrée, par position de son en-tête local. */
  const tailles = new Map<number, number>();
  while (i + 46 <= eocd) {
    if (u32(queue, i) !== 0x02014b50) return "contenu";
    if ((u16(queue, i + 8) & 0x1) !== 0) return "contenu"; // entrée chiffrée
    const lNom = u16(queue, i + 28);
    const lExtra = u16(queue, i + 30);
    const lComm = u16(queue, i + 32);
    const nom = new TextDecoder("utf-8").decode(queue.subarray(i + 46, i + 46 + lNom));
    decompresse += u32(queue, i + 24);
    // Champ « nom Unicode » : un second nom, que certains lecteurs préfèrent.
    for (let j = i + 46 + lNom; j + 4 <= i + 46 + lNom + lExtra; j += 4 + u16(queue, j + 2)) {
      if (u16(queue, j) === 0x7075) return "contenu";
    }
    // L'en-tête local désigné doit exister, avec le même nom et la même méthode :
    // sinon deux logiciels liraient deux choses différentes.
    const position = u32(queue, i + 42);
    const local = locaux.get(position);
    if (
      !local ||
      local.methode !== u16(queue, i + 10) ||
      local.nom !== Buffer.from(queue.subarray(i + 46, i + 46 + lNom)).toString("latin1")
    ) {
      return "contenu";
    }
    plages.push([position, local.donnees + u32(queue, i + 20)]);
    tailles.set(position, u32(queue, i + 20));
    if (nom.toLowerCase() === "meta-inf/manifest.xml") {
      if (manifeste) return "contenu";
      manifeste = {
        methode: u16(queue, i + 10),
        comprime: u32(queue, i + 20),
        local: u32(queue, i + 42),
      };
    }
    lues++;
    i += 46 + lNom + lExtra + lComm;
  }
  if (i !== eocd || lues !== nombre) return "contenu";
  if (decompresse > TAILLE_MAX_DECOMPRESSEE_ODT) return "contenu";
  // Les entrées se suivent avant le répertoire, sans chevauchement (un intervalle
  // reste permis : le descripteur de données de LibreOffice s'y loge).
  plages.sort((x, y) => x[0] - y[0]);
  let finPrecedente = 0;
  for (const [debut, fin] of plages) {
    if (debut < finPrecedente) return "contenu";
    finPrecedente = fin;
  }
  if (finPrecedente > debutRepertoire) return "contenu";
  // Une entrée VIDE est suivie de l'en-tête de l'entrée suivante : seul ce cas est
  // admis. Sinon, c'est une archive rangée dans le document.
  for (const position of suivis) {
    const local = locaux.get(position)!;
    const stockee = tailles.get(position);
    // Hors répertoire central, seul l'en-tête local dit sa taille.
    const vide = stockee === undefined ? local.vide : stockee === 0 && tailles.has(local.donnees);
    if (!vide) return "contenu";
  }
  return manifeste ? motifManifeste(manifeste, capte) : null;
}

/**
 * Un mot de passe ODF ne pose pas le drapeau ZIP : seul le manifeste le dit.
 * `capte` = ses données, lues pendant le flux ; il doit être celui que désigne
 * le répertoire central.
 */
function motifManifeste(
  m: { methode: number; comprime: number; local: number },
  capte: Capture | null,
): MotifRefus | null {
  if (!capte || capte.position !== m.local || m.comprime > capte.octets.length) return "contenu";
  const brut = capte.octets.subarray(0, m.comprime);
  let texte: string;
  try {
    if (m.methode === 0) {
      texte = new TextDecoder("utf-8").decode(brut);
    } else if (m.methode === 8) {
      texte = inflateRawSync(brut, { maxOutputLength: TAILLE_MAX_MANIFESTE }).toString("utf8");
    } else {
      return "contenu";
    }
  } catch {
    return "contenu";
  }
  // UTF-16 ou entités : le texte ne se cherche plus tel quel. En doute, refusé.
  if (signatureRefusee(Buffer.from(texte, "utf8"))) return "contenu";
  if (texte.includes("\u0000") || texte.includes("&#") || texte.includes("<!ENTITY")) {
    return "contenu";
  }
  if (/encryption-data|encrypted-key/i.test(texte)) return "contenu";
  if (/full-path\s*=\s*["']([^"']*\/)?(basic|scripts)\//i.test(texte)) return "macros";
  return null;
}

/**
 * Lecture 2c — la liste des entrées dit-elle le format annoncé, et sans
 * macros ? `vbaProject.bin` / `vbaData.xml` (Office), `Basic/` / `Scripts/` (ODF).
 */
export function analyserRepertoirePieceJointe(
  nom: string,
  format: FormatPieceJointe,
  noms: ReadonlyArray<string> | null,
): ResultatAnalyse {
  if (!noms) return refus("contenu", nom);
  const bas = noms.map((n) => n.toLowerCase());
  if (format === "odt") {
    // `Object 1/Basic/…` est refusé ; `pictures/basic-chart.png` ou `mybasic/x` restent acceptés.
    const motifs = noms.map(motifNomOdt);
    if (motifs.includes("macros")) return refus("macros", nom);
    if (motifs.includes("contenu")) return refus("contenu", nom);
  } else if (format === "docx" || format === "xlsx" || format === "pptx") {
    const dossier = format === "docx" ? "word/" : format === "xlsx" ? "xl/" : "ppt/";
    if (!bas.includes("[content_types].xml") || !bas.some((n) => n.startsWith(dossier))) {
      return refus("contenu", nom);
    }
    if (bas.some((n) => n.endsWith("vbaproject.bin") || n.endsWith("vbadata.xml"))) {
      return refus("macros", nom);
    }
  }
  return { ok: true, format, mime: FORMATS_PIECE_JOINTE[format].mime };
}

// ---- Lecture 3 : le flux complet --------------------------------------------

/**
 * Ce qui ne se voit qu'en lisant TOUT le fichier, morceau par morceau : les
 * macros d'un Office ancien (flux `_VBA_PROJECT`, n'importe où), un caractère de
 * contrôle au milieu d'un texte, les entrées cachées d'un ODT. Le recouvrement
 * entre deux morceaux garde un motif coupé en deux. D'un ODT ne sont gardés que
 * la FIN (répertoire central, 5 Mo au plus), le manifeste (1 Mo au plus), le
 * début de chaque entrée et le nom de chaque en-tête local (20 000 au plus).
 */
export class ScruteurPieceJointe {
  private queue = new Uint8Array(0);
  private motif: MotifRefus | null = null;
  private derniers: Uint8Array[] = [];
  private octetsGardes = 0;
  private total = 0;
  private manifeste: Capture | null = null;
  private objets: Capture[] = [];
  /** Entrées stockées commençant comme un ZIP : jugées avec le répertoire. */
  private readonly suivis = new Set<number>();
  private readonly locaux = new Map<number, EnteteLocal>();
  private readonly budget: Budget = {
    appels: MAX_DECOMPRESSIONS,
    octets: MAX_OCTETS_DECOMPRESSES,
  };
  private entetes = 0;
  private readonly decodeur = new TextDecoder("utf-8");
  /** En-têtes déjà examinés que le recouvrement fera relire. */
  private dejaVus = new Set<number>();
  /** Un en-tête annonce plus d'octets qu'il n'en est arrivé. */
  private enAttente = false;

  constructor(private readonly format: FormatPieceJointe) {}

  pousser(morceau: Uint8Array): void {
    if (this.motif) return;
    if (this.format === "txt" || this.format === "csv") {
      if (!texteSain(morceau)) this.motif = "contenu";
      return;
    }
    if (this.format === "doc" || this.format === "xls" || this.format === "ppt") {
      const vue = new Uint8Array(this.queue.length + morceau.length);
      vue.set(this.queue, 0);
      vue.set(morceau, this.queue.length);
      if (indexDe(vue, VBA_OLE) >= 0) this.motif = "macros";
      this.queue = vue.slice(Math.max(0, vue.length - (VBA_OLE.length - 1)));
    }
    if (this.format === "odt") {
      this.garderLaFin(morceau);
      this.chercherEntreesLocales(morceau);
    }
  }

  private garderLaFin(morceau: Uint8Array): void {
    this.total += morceau.length;
    this.derniers.push(morceau.slice());
    this.octetsGardes += morceau.length;
    while (this.octetsGardes - this.derniers[0]!.length >= TAILLE_QUEUE_ODT) {
      this.octetsGardes -= this.derniers.shift()!.length;
    }
  }

  /**
   * Les en-têtes LOCAUX : une entrée absente du répertoire central (ou nommée
   * autrement) réapparaît quand un logiciel « répare » l'archive. Coût linéaire :
   * nom et nombre d'en-têtes sont plafonnés, et on sort au premier refus.
   */
  private chercherEntreesLocales(morceau: Uint8Array): void {
    const vue = new Uint8Array(this.queue.length + morceau.length);
    vue.set(this.queue, 0);
    vue.set(morceau, this.queue.length);
    const base = this.total - vue.length; // position absolue de `vue[0]`
    this.alimenter(morceau, this.total - morceau.length);
    let reste = Math.max(0, vue.length - 3);
    this.enAttente = false;
    for (let i = vue.indexOf(0x50); i >= 0 && !this.motif; i = vue.indexOf(0x50, i + 1)) {
      if (i + 4 > vue.length) break;
      if (u32(vue, i) !== 0x04034b50 || this.dejaVus.has(base + i)) continue;
      let fin = Infinity;
      if (i + 30 <= vue.length) {
        const lNom = u16(vue, i + 26);
        if (lNom === 0 || lNom > TAILLE_MAX_NOM_LOCAL) {
          this.motif = "contenu";
          break;
        }
        fin = i + 30 + lNom;
      }
      if (fin > vue.length) {
        // En-tête incomplet : repris au morceau suivant, SANS arrêter l'examen de la suite.
        if (!this.enAttente) reste = i;
        this.enAttente = true;
        continue;
      }
      if (this.enAttente) this.dejaVus.add(base + i);
      this.examinerEntete(vue, i, fin, base);
    }
    this.queue = vue.slice(Math.min(reste, vue.length));
    // Les positions que le recouvrement ne fera plus relire sont oubliées.
    if (this.dejaVus.size > 0) {
      this.dejaVus = new Set([...this.dejaVus].filter((p) => p >= base + reste));
    }
  }

  private examinerEntete(vue: Uint8Array, i: number, fin: number, base: number): void {
    if (++this.entetes > MAX_ENTETES_LOCAUX) {
      this.motif = "contenu";
      return;
    }
    const nom = this.decodeur.decode(vue.subarray(i + 30, fin));
    this.motif = motifNomOdt(nom);
    if (this.motif) return;
    const debut = base + fin + u16(vue, i + 28);
    const methode = u16(vue, i + 8);
    this.locaux.set(base + i, {
      nom: Buffer.from(vue.subarray(i + 30, fin)).toString("latin1"),
      methode,
      donnees: debut,
      vide: (u16(vue, i + 6) & 0x8) === 0 && u32(vue, i + 18) === 0,
    });
    if (nom.toLowerCase() === "meta-inf/manifest.xml") {
      // Un seul : un second en-tête à ce nom cacherait lequel sera lu.
      if (this.manifeste) {
        this.motif = "contenu";
        return;
      }
      this.manifeste = new Capture(base + i, debut, methode, TAILLE_MAX_MANIFESTE);
      this.manifeste.alimenter(vue, base);
    } else {
      // Toute entrée, quelle que soit son extension : un objet OLE se renomme.
      const objet = new Capture(base + i, debut, methode, TAILLE_DEBUT_OBJET);
      if (objet.alimenter(vue, base)) this.juger(objet);
      else this.objets.push(objet);
    }
  }

  private alimenter(morceau: Uint8Array, depart: number): void {
    this.manifeste?.alimenter(morceau, depart);
    this.objets = this.objets.filter((o) => {
      if (!o.alimenter(morceau, depart)) return true;
      this.juger(o);
      return false;
    });
  }

  private juger(objet: Capture): void {
    if (this.motif || !debutRefuse(objet.octets, objet.methode, this.budget)) return;
    // Stockée et « PK » : vide ou pas, seule la taille du répertoire central le dit.
    if (objet.methode === 0 && commencePar(objet.octets, ZIP)) this.suivis.add(objet.position);
    else this.motif = "contenu";
  }

  verdict(nom: string): ResultatAnalyse {
    // Fichier fini : les débuts d'objets restés incomplets se jugent tels quels.
    for (const o of this.objets) this.juger(o);
    if (this.motif) return refus(this.motif, nom);
    if (this.enAttente) return refus("contenu", nom);
    if (this.format === "odt") {
      const motif = motifStructureOdt(
        Buffer.concat(this.derniers),
        this.total,
        this.manifeste,
        this.locaux,
        this.suivis,
      );
      if (motif) return refus(motif, nom);
    }
    return { ok: true, format: this.format, mime: FORMATS_PIECE_JOINTE[this.format].mime };
  }
}

/**
 * Les trois lectures sur un fichier ENTIER en mémoire — pour les tests et pour
 * qui détient déjà les octets. Le serveur, lui, les fait par `Range` dans R2.
 */
export function analyserOctetsPieceJointe(nom: string, o: Uint8Array): ResultatAnalyse {
  const entete = analyserEntetePieceJointe(nom, o.subarray(0, TAILLE_ENTETE_ANALYSEE));
  if (!entete.ok) return entete;
  if (demandeRepertoireZip(entete.format)) {
    const fin = o.subarray(Math.max(0, o.length - TAILLE_FIN_ZIP_ANALYSEE));
    const plage = localiserRepertoireZip(fin, o.length);
    const noms = plage
      ? nomsRepertoireZip(o.subarray(plage.debut, plage.debut + plage.taille))
      : null;
    const r = analyserRepertoirePieceJointe(nom, entete.format, noms);
    if (!r.ok) return r;
  }
  const scruteur = new ScruteurPieceJointe(entete.format);
  scruteur.pousser(o);
  return scruteur.verdict(nom);
}
