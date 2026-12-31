// Stockage des CV de candidature — VOLUME DISQUE dédié, HORS web-root.
// Les CV ne sont JAMAIS servis en statique : téléchargement via route admin
// authentifiée uniquement (cf. L4). Helper DÉDIÉ : ne PAS réutiliser
// getStorageBasePath() de l'image-bank (pointe /var/data/image-bank + couplé Sharp).
import { createReadStream } from "node:fs";
import { mkdir, writeFile, readFile, stat, unlink } from "node:fs/promises";
import { join, extname } from "node:path";
import { randomUUID } from "node:crypto";
import {
  analyserFlux,
  analyserOctets,
  type DossierFichier,
  type SourceFichier,
  type VerdictAntivirus,
} from "@/server/careers/clamav";
import { fichierNoteInfecte } from "@/server/securite/marques-analyse";

/** Racine de stockage des CV. Prod = volume Coolify ; dev = dossier git-ignoré hors public/. */
export function getCvStorageBasePath(): string {
  if (process.env.NODE_ENV === "production") {
    return process.env.CV_STORAGE_PATH ?? "/var/data/cv";
  }
  return process.env.CV_STORAGE_PATH ?? ".cv-storage";
}

/** Extensions de CV autorisées (miroir de la validation Zod côté Server Action). */
export const CV_ALLOWED_EXTENSIONS = [".pdf", ".doc", ".docx"] as const;
export const CV_ALLOWED_MIME = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;
export const CV_MAX_BYTES = 8 * 1024 * 1024; // 8 Mo

/** Nettoie un nom de fichier (anti path-traversal), conserve l'extension. */
export function sanitizeCvFileName(name: string): string {
  const ext = extname(name).toLowerCase();
  const base =
    name
      .slice(0, name.length - ext.length)
      .normalize("NFKD")
      .replace(/[^a-zA-Z0-9-_]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80) || "cv";
  return `${base}${ext}`;
}

/**
 * Écrit un CV sur disque, retourne son chemin absolu de stockage (à persister en DB).
 *
 * Le contrôle antivirus part APRÈS la réponse et ne fait que signaler : le dépôt est
 * enregistré quel que soit l'état de l'antivirus. `dossier` est lu à ce moment-là : la ligne
 * naît souvent après le fichier.
 */
export async function storeCv(
  buffer: Buffer,
  originalName: string,
  origine: string = "candidature",
  dossier?: () => DossierFichier | null,
): Promise<string> {
  const dir = join(getCvStorageBasePath(), randomUUID());
  await mkdir(dir, { recursive: true });
  const filePath = join(dir, sanitizeCvFileName(originalName));
  await writeFile(filePath, buffer);
  await controlerFichierRecu(buffer, origine, dossier);
  return filePath;
}

/**
 * Passe à l'antivirus, APRÈS la réponse, un fichier reçu que l'appelant enregistre : le verdict est
 * seulement signalé. Ne lève jamais et ne retarde personne.
 */
export async function controlerFichierRecu(
  octets: Buffer,
  circuit: string,
  dossier?: () => DossierFichier | null,
): Promise<void> {
  try {
    // À la demande : ce module est aussi chargé par le worker, qui n'a pas de réponse à attendre.
    const { executerApresReponse } = await import("@/lib/apres-reponse");
    executerApresReponse(async () => {
      const verdict = await analyserOctets(octets, DELAI_CONTROLE_DEPOT_MS, null);
      // Attendu ICI, la réponse étant partie : un arrêt du serveur laisse finir ce travail.
      const { signalerVerdict } = await import("@/server/securite/alertes-fichiers");
      const rattachement = dossier?.();
      await signalerVerdict(verdict, {
        circuit,
        conserve: true,
        ...(rattachement ? { dossier: rattachement } : {}),
      });
    }, "controle-fichier-recu");
  } catch {
    // Le contrôle ne fait jamais échouer un dépôt.
  }
}

const DELAI_CONTROLE_DEPOT_MS = 60_000;
const DELAI_OUVERTURE_MS = 30_000;

/** Contrôle à l'ouverture : allumé seulement par `CV_ANTIVIRUS_OUVERTURE=true`. */
function controleOuvertureActif(): boolean {
  return process.env.CV_ANTIVIRUS_OUVERTURE === "true";
}

export type LectureVerifiee =
  | { readonly etat: "ok"; readonly octets: Buffer }
  /** Refusé par l'antivirus : le fichier reste sur le disque, il n'est ni servi ni publié. */
  | { readonly etat: "infecte" }
  /** Pas de verdict : on peut réessayer. */
  | { readonly etat: "muet" }
  /** Plus gros que ce que l'antivirus lit : pas de verdict possible, inutile de réessayer. */
  | { readonly etat: "trop_gros" };

/** Ce qu'un dépôt apprend : un fichier trop gros y reste « sans verdict », comme avant. */
export type EtatDepot = "ok" | "infecte" | "muet";

/**
 * SEULE lecture d'un fichier reçu (CV, photo). Interrupteur allumé, le fichier passe à
 * l'antivirus à CHAQUE ouverture : cela couvre aussi les fichiers anciens et ceux reçus
 * pendant une panne. Éteint : simple lecture. Un fichier illisible lève, comme avant.
 */
export async function lireCvVerifie(
  storagePath: string,
  origine: string,
  { dossier, delaiMs = DELAI_OUVERTURE_MS }: { dossier?: DossierFichier; delaiMs?: number } = {},
): Promise<LectureVerifiee> {
  const octets = await readFile(storagePath);
  // Trouvé infecté par l'analyse des anciens fichiers : bloqué, interrupteur ou non.
  if (await fichierNoteInfecte(storagePath)) return { etat: "infecte" };
  if (!controleOuvertureActif()) return { etat: "ok", octets };

  let tropGros = false;
  const analyse = analyserOctets(octets, delaiMs, {
    circuit: origine,
    ...(dossier ? { dossier } : {}),
  }).then((verdict) => {
    tropGros = verdict.issue === "indisponible" && /size limit exceeded/i.test(verdict.raison);
    return verdict;
  });
  const etat = await borner(analyse, delaiMs);
  if (etat === "muet" && tropGros) return { etat: "trop_gros" };
  return etat === "ok" ? { etat, octets } : { etat };
}

/**
 * Pour un envoi fait depuis la console, qui publie ou verse le fichier aussitôt. Interrupteur
 * éteint : « ok » sans attendre, l'analyse part après la réponse. Allumé : le verdict est attendu.
 * L'appelant décide ; « muet » n'est pas un refus du fichier.
 */
export async function verifierAuDepot(
  octets: Buffer,
  circuit: string,
  delaiMs: number = DELAI_OUVERTURE_MS,
): Promise<EtatDepot> {
  if (!controleOuvertureActif()) {
    await controlerFichierRecu(octets, circuit);
    return "ok";
  }
  return borner(analyserOctets(octets, delaiMs, { circuit }), delaiMs);
}

/** Sous la coupure du relais HTTP (environ deux minutes), réponse comprise. */
export const DELAI_FLUX_MS = 45_000;

/** Raisons d'un antivirus qui a coupé ou refusé un fichier pour sa taille. */
const REFUS_DE_TAILLE = /size limit exceeded|^(read|write) (ECONNRESET|EPIPE)$/i;

/**
 * Comme `verifierAuDepot`, pour un fichier déjà posé au stockage et trop gros pour la mémoire :
 * il est relu en flux. Interrupteur éteint : « ok » sans rien lire. `surTropGros` est appelé quand
 * le « muet » vient de la taille du fichier.
 */
export async function verifierFluxAuDepot(
  ouvrir: () => Promise<AsyncIterable<Uint8Array>>,
  circuit: string,
  delaiMs: number = DELAI_FLUX_MS,
  surTropGros?: () => void,
): Promise<EtatDepot> {
  if (!controleOuvertureActif()) return "ok";
  const analyse = ouvrir().then(async (flux) => {
    const verdict = await analyserFlux(flux, delaiMs, circuit);
    if (verdict.issue === "indisponible" && REFUS_DE_TAILLE.test(verdict.raison)) surTropGros?.();
    return verdict;
  });
  return borner(analyse, delaiMs);
}

async function borner(analyse: Promise<VerdictAntivirus>, delaiMs: number): Promise<EtatDepot> {
  // Le délai du client antivirus est un délai d'INACTIVITÉ ; celui-ci borne l'attente totale.
  let minuteur: NodeJS.Timeout | undefined;
  const verdict = await Promise.race<VerdictAntivirus>([
    analyse,
    new Promise((resolve) => {
      minuteur = setTimeout(
        () => resolve({ issue: "indisponible", raison: "délai dépassé" }),
        delaiMs,
      );
    }),
  ]).catch((): VerdictAntivirus => ({ issue: "indisponible", raison: "erreur" }));
  clearTimeout(minuteur);

  if (verdict.issue === "sain") return "ok";
  return verdict.issue === "infecte" ? "infecte" : "muet";
}

/**
 * Passe un fichier du volume à l'antivirus en flux, pour l'analyse des anciens fichiers : rend un
 * verdict, jamais les octets.
 */
export function analyserFichierStocke(
  chemin: string,
  delaiMs: number,
  source: SourceFichier,
): Promise<VerdictAntivirus> {
  return analyserFlux(createReadStream(chemin), delaiMs, source);
}

/** Vrai seulement si le disque dit que le fichier n'existe pas (pas pour une autre panne). */
export async function fichierAbsent(storagePath: string | null | undefined): Promise<boolean> {
  if (!storagePath) return false;
  try {
    await stat(storagePath);
    return false;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "ENOENT";
  }
}

/**
 * Vrai si tout le dossier des fichiers manque (volume non monté) : un fichier « absent » ne dit alors rien,
 * et il ne faut rien redemander au candidat.
 */
export async function stockageInaccessible(): Promise<boolean> {
  return fichierAbsent(getCvStorageBasePath());
}

/** Supprime un CV du disque (droit à l'effacement RGPD). Best-effort, idempotent. */
export async function deleteCv(storagePath: string | null | undefined): Promise<void> {
  if (!storagePath) return;
  try {
    await unlink(storagePath);
  } catch {
    // déjà absent / déjà purgé — no-op
  }
}
