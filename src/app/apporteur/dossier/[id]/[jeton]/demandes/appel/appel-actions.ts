/**
 * Les quatre gestes de la carte « appel réel » : prendre, noter un essai, noter un contact, demander le message.
 * Branchés par `CarteAppelEspace`. Même garde que `garde-actions.ts` : débit par IP hachée (large) puis par apporteur, dossier relu PAR SON
 * LIEN, statut « signé », demande appartenant à l'apporteur, refus en emprunt. L'identité est toujours relue côté
 * serveur. Chaque action finit par une redirection (`?fait=` ou `?refus=`, plus `?demande=`), appelée HORS du try.
 *
 * Le moteur (`gestes.ts`) contrôle aussi que la date du fait n'est pas antérieure à la prise : cette date n'est pas lue ici.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones, aucun type.
 */

"use server";

import { redirect, RedirectType } from "next/navigation";

import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { refusActeEnEmprunt } from "@/features/apporteurs-reseau/emprunt/garde-acte";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature";
import { getClientIp } from "@/lib/client-ip";
import { fromParisLocalInput, toParisLocalInput } from "@/lib/calendar-grid";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, type RateLimitConfig } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";

import {
  MOTIFS_SANS_SUITE,
  MOYENS_CONTACT,
  MOYENS_ESSAI,
  SUITES_CONTACT,
  CODE_DEBIT,
  type CodeRefusPage,
  type MotifSansSuite,
  type ResultatGeste,
  type SuiteDemandee,
} from "./contrat-appel";
import { gestesAppel } from "./gestes";

// Deux plafonds : un par apporteur (dossier relu par son lien, donc un bureau ou un réseau mobile partagé ne se bloque pas
// entre collègues) et un plus large par adresse IP, contre l'abus avant toute lecture du dossier.
const LIMITE_APPORTEUR = {
  limit: 30,
  windowSec: 900,
  surPanne: "laisser-passer",
} as const satisfies RateLimitConfig;
const LIMITE_IP = {
  limit: 300,
  windowSec: 900,
  surPanne: "laisser-passer",
} as const satisfies RateLimitConfig;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_JOUR = /^\d{4}-\d{2}-\d{2}$/;
const HEURE_LOCALE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;
const NOTE_MAX = 500;
const PERSONNE_MAX = 120;

type Contexte = { apporteurId: string; demandeId: string };
type Issue = { url: string } | null;
const SAISIE: ResultatGeste = { ok: false, code: "saisie" };

async function debitIpAutorise(): Promise<boolean> {
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null; // sel absent : jamais d'IP en clair
  }
  return (await checkRateLimit(`apporteur-demandes:appel-ip:${ip ?? "sans-ip"}`, LIMITE_IP))
    .allowed;
}

async function debitApporteurAutorise(apporteurId: string): Promise<boolean> {
  return (await checkRateLimit(`apporteur-demandes:appel:${apporteurId}`, LIMITE_APPORTEUR))
    .allowed;
}

const texte = (fd: FormData, nom: string): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim() : "";
};
const dans = <T extends string>(liste: readonly T[], v: string): T | null =>
  (liste as readonly string[]).includes(v) ? (v as T) : null;

function adresse(
  id: string,
  jeton: string,
  demandeId: string,
  r: ResultatGeste | { ok: false; code: typeof CODE_DEBIT },
): string {
  const base = `/apporteur/dossier/${encodeURIComponent(id)}/${encodeURIComponent(jeton)}/demandes`;
  const q = r.ok ? `fait=${r.deja ? "deja" : r.fait}` : `refus=${r.code satisfies CodeRefusPage}`;
  return `${base}?${q}&demande=${encodeURIComponent(demandeId)}`;
}

/**
 * `AAAA-MM-JJTHH:MM` lu en heure de Paris, ou `null` si cette date ou cette heure n'existe pas (30/02, 31/04,
 * 24:00, heure sautée au passage à l'heure d'été). `fromParisLocalInput` reporte ces cas au lieu de les refuser :
 * on reformate donc l'instant en heure de Paris et on exige la saisie à l'identique.
 */
function lireHeureParis(local: string): Date | null {
  if (!HEURE_LOCALE.test(local)) return null;
  const d = fromParisLocalInput(local);
  return d && toParisLocalInput(d) === local.slice(0, 16) ? d : null;
}

/** Heure du fait : « à l'instant » ou date saisie en heure de Paris ; jamais dans le futur. */
function lireFaitAt(fd: FormData, maintenant: Date): Date | null {
  const quand = texte(fd, "quand");
  if (quand === "maintenant") return maintenant;
  if (quand !== "autre") return null;
  const d = lireHeureParis(texte(fd, "quandAt"));
  return d && d.getTime() <= maintenant.getTime() ? d : null;
}

function lireNote(fd: FormData, nom: string, max: number): string | null | undefined {
  const v = texte(fd, nom);
  if (v.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v)) return undefined;
  return v === "" ? null : v;
}

/**
 * Adresse de retour GÉNÉRIQUE : la même quand le débit est dépassé, quand le lien n'est pas valable, quand le dossier n'est pas
 * signé ou quand la demande n'est pas à la personne. Elle ne dit rien de ce qui a échoué (l'adresse ne contient que ce que
 * le formulaire a envoyé) : un clic a toujours un résultat visible, sans rien révéler. `null` : formulaire sans lien.
 */
function adresseGenerique(
  fd: FormData,
  code: "indisponible" | "debit" = "indisponible",
): string | null {
  const id = texte(fd, "id").slice(0, 100);
  const jeton = texte(fd, "jeton").slice(0, 100);
  if (!id || !jeton) return null;
  const demandeId = texte(fd, "demandeId");
  const base = `/apporteur/dossier/${encodeURIComponent(id)}/${encodeURIComponent(jeton)}/demandes`;
  return `${base}?refus=${code}${UUID.test(demandeId) ? `&demande=${encodeURIComponent(demandeId)}` : ""}`;
}

/** Garde commune puis geste. Rend l'adresse de retour, ou `null` quand rien n'est sûr (l'appelant rend alors l'adresse générique). */
async function executer(
  fd: FormData,
  geste: (c: Contexte, maintenant: Date) => Promise<ResultatGeste>,
): Promise<Issue> {
  if (!(await debitIpAutorise())) {
    const url = adresseGenerique(fd, "debit");
    return url ? { url } : null;
  }
  const jeton = texte(fd, "jeton").slice(0, 100);
  const dossier = await lireDossierParLien(texte(fd, "id").slice(0, 100), jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") return null;
  const demandeId = texte(fd, "demandeId");
  if (!UUID.test(demandeId)) return null;
  const propre = await prisma.teamMemberDemande.findFirst({
    where: { id: demandeId, apporteurId: dossier.id },
    select: { id: true },
  });
  if (!propre) return null;
  // À partir d'ici la demande est la sienne : on rend toujours un code. Le débit se compte par apporteur, et ne se dit
  // qu'à lui (jamais avant d'avoir vérifié que la demande est à lui).
  if (!(await debitApporteurAutorise(dossier.id))) {
    return { url: adresse(dossier.id, jeton, demandeId, { ok: false, code: CODE_DEBIT }) };
  }
  let r: ResultatGeste;
  try {
    r = (await refusActeEnEmprunt(dossier.id, jeton, "geste_appel"))
      ? { ok: false, code: "emprunt" }
      : await geste({ apporteurId: dossier.id, demandeId }, new Date());
  } catch {
    r = { ok: false, code: "indisponible" }; // rien de personnel au journal
  }
  return { url: adresse(dossier.id, jeton, demandeId, r) };
}

/** Garde enveloppée : jamais d'exception ; tout clic finit par une redirection (adresse précise, sinon générique). */
async function lancer(
  fd: FormData,
  geste: (c: Contexte, maintenant: Date) => Promise<ResultatGeste>,
): Promise<void> {
  let issue: Issue = null;
  try {
    issue = await executer(fd, geste);
  } catch {
    issue = null;
  }
  const url = issue?.url ?? adresseGenerique(fd);
  if (url) redirect(url, RedirectType.replace); // hors du try : redirect lève
}

export async function prendreAppel(fd: FormData): Promise<void> {
  await lancer(fd, (c) => gestesAppel().prendre(c));
}

export async function noterEssaiAppel(fd: FormData): Promise<void> {
  await lancer(fd, async (c, maintenant) => {
    const cleEnvoi = texte(fd, "cleEnvoi");
    const vues = texte(fd, "prolongationsVues");
    const moyen = dans(MOYENS_ESSAI, texte(fd, "comment"));
    const faitAt = lireFaitAt(fd, maintenant);
    if (!UUID.test(cleEnvoi) || !/^[012]$/.test(vues) || !moyen || !faitAt) return SAISIE;
    return gestesAppel().noterEssai({
      ...c,
      cleEnvoi,
      prolongationsVues: Number(vues) as 0 | 1 | 2,
      moyen,
      faitAt,
    });
  });
}

export async function noterContactAppel(fd: FormData): Promise<void> {
  await lancer(fd, async (c, maintenant) => {
    const cleEnvoi = texte(fd, "cleEnvoi");
    const moyen = dans(MOYENS_CONTACT, texte(fd, "comment"));
    const faitAt = lireFaitAt(fd, maintenant);
    const souhait = texte(fd, "souhait");
    const morceaux = souhait.split(":");
    const [tete = "", motifColle] = morceaux;
    // « Rien pour l'instant » est un vrai choix (`souhait=rien`) suivi d'un motif (`motif=…`) ; l'ancienne forme
    // collée (`rien:budget`) reste lue. Le motif n'est lu que si « rien » est choisi : un motif resté coché ne passe jamais.
    const motif = motifColle ?? (tete === "rien" ? texte(fd, "motif") || undefined : undefined);
    const suite: SuiteDemandee | null = dans(SUITES_CONTACT, tete);
    const motifSansSuite: MotifSansSuite | null = motif ? dans(MOTIFS_SANS_SUITE, motif) : null;
    const personne = lireNote(fd, "avecQui", PERSONNE_MAX);
    const note = lireNote(fd, "note", NOTE_MAX);
    const jour = texte(fd, "datePrevue");
    const midi = jour ? (DATE_JOUR.test(jour) ? lireHeureParis(`${jour}T12:00`) : null) : null;
    // `suiteAt` ne précède jamais `faitAt` : le plus tardif de midi (Paris) le jour prévu et de l'heure du fait.
    const suiteAt = midi && faitAt && midi.getTime() < faitAt.getTime() ? faitAt : midi;
    if (
      !UUID.test(cleEnvoi) ||
      !moyen ||
      !faitAt ||
      !suite ||
      personne === undefined ||
      note === undefined ||
      texte(fd, "certifie") !== "oui" ||
      (jour && !suiteAt) ||
      // trois morceaux ou plus (« rien:budget:x ») : refusé, pas tronqué
      morceaux.length > 2 ||
      // la date prévue ne précède pas le jour du fait (jour de Paris : une date du jour reste permise)
      (jour &&
        faitAt &&
        (suite === "rdv" || suite === "rappel" || suite === "documentation") &&
        jour < toParisLocalInput(faitAt).slice(0, 10)) ||
      // « rien » exige un motif de la liste ; toute autre suite n'en porte pas
      (suite === "rien" ? !motifSansSuite : motif !== undefined)
    ) {
      return SAISIE;
    }
    return gestesAppel().noterContact({
      ...c,
      cleEnvoi,
      moyen,
      faitAt,
      personneJointe: personne,
      suite,
      motifSansSuite,
      // la date prévue n'a de sens que pour une suite qui en attend une
      suiteAt: suite === "rdv" || suite === "rappel" || suite === "documentation" ? suiteAt : null,
      note,
      certifie: true,
    });
  });
}

export async function demanderMessageAppel(fd: FormData): Promise<void> {
  await lancer(fd, (c) => gestesAppel().demanderMessage(c));
}
