// Challenges d'apporteurs — validation d'un clic de la console (lot J, #2464).
//
// Valider une prime la transforme en une `CommissionApporteur` ordinaire (`prime_challenge`) :
// c'est de l'argent qui SORT vers l'apporteur, donc le rôle le plus élevé seul (`valider_prime`),
// et chaque condition est relue AU CLIC : la prime est encore `a_valider`, le recompte du constat
// tient toujours le seuil, le contrat était en cours au jour d'atteinte, l'entreprise est active au
// registre (sans cache) et aucune commission retenue n'est en litige. La validation et la création de
// la commission sont écrites dans UNE transaction sérialisable : deux clics ne créent qu'une
// commission. L'autofacture part au passage horaire suivant, le relevé mensuel la reprend (H).
//
// Aucun e-mail, aucun message à un apporteur ne part d'ici. Chaque geste est tracé au journal d'audit,
// sans jamais bloquer le geste.

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import { lireEntrepriseParSiren, lireRegistre } from "./annuaire";
import { recompterPrime } from "./challenge-constat";
import { seuilAtteint } from "./challenge-regles";
import { statutApresVigilance } from "./commissions";
import { challengesConsoleActifs } from "./interrupteur-challenges-console";
import { challengesPrimesActifs } from "./interrupteur-challenges-primes";
import { ACTIVITE_PRIME_CHALLENGE, PREFIXE_PALIER_CHALLENGE } from "./prime-challenge";
import { versionContratSignee } from "./regles";
import { siretDe } from "./siret-apporteur";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JOUR_MS = 86_400_000;

export type CodeErreurPrime =
  | "eteint"
  | "session"
  | "role"
  | "inconnu"
  | "deja_decidee"
  | "contrat"
  | "registre"
  | "sous_seuil"
  | "litige"
  | "source"
  | "motif"
  | "technique";

export type ResultatPrime = { ok: true } | { ok: false; code: CodeErreurPrime; message: string };

const MESSAGES: Record<CodeErreurPrime, string> = {
  eteint: "La validation des primes est éteinte.",
  session: "Session expirée : reconnectez-vous.",
  role: "Seul un super administrateur peut valider ou refuser une prime.",
  inconnu: "Prime introuvable.",
  deja_decidee: "Cette prime a déjà été décidée.",
  contrat: "Aucun contrat en cours au jour d'atteinte du seuil : validation impossible.",
  registre:
    "L'entreprise n'est pas active au registre public (indisponible, introuvable ou SIREN invalide).",
  sous_seuil: "Le recompte est repassé sous le seuil : la prime n'est plus due.",
  litige: "Une commission retenue est en litige : validation impossible.",
  source: "Le recompte est indisponible (source manquante) : validation impossible.",
  motif: "Indiquez un motif de 3 à 300 caractères.",
  technique: "Validation impossible. Réessayez.",
};

const refus = (code: CodeErreurPrime): { ok: false; code: CodeErreurPrime; message: string } => ({
  ok: false,
  code,
  message: MESSAGES[code],
});

function texte(fd: FormData, cle: string): string {
  const v = fd.get(cle);
  return typeof v === "string" ? v : "";
}

const liste = () => adminPath("fr", "apporteurs/challenges");
const primesListe = (challengeId: string) =>
  UUID.test(challengeId)
    ? adminPath("fr", `apporteurs/challenges/${challengeId}/primes`)
    : liste();

type Session = { ok: true; adminId: string } | { ok: false; code: CodeErreurPrime };

async function sessionPrime(): Promise<Session> {
  if (!challengesConsoleActifs() || !challengesPrimesActifs())
    return { ok: false, code: "eteint" };
  const session = await auth();
  if (!session?.user?.id) return { ok: false, code: "session" };
  const role = (session.user as { role?: string }).role;
  if (!peutEngager(role, "valider_prime")) return { ok: false, code: "role" };
  return { ok: true, adminId: session.user.id };
}

/** Le contrat est conclu (contresigné) au plus tard le jour d'atteinte du seuil. */
function contratEnCoursLe(signeParSocieteAt: Date | null, atteintLe: Date): boolean {
  if (!signeParSocieteAt) return false;
  return signeParSocieteAt.getTime() < atteintLe.getTime() + JOUR_MS;
}

async function tracer(
  action: string,
  id: string,
  adminId: string,
  changes: Record<string, unknown>,
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: adminId,
        action,
        targetType: "challenge_prime",
        targetId: id,
        changes: changes as object,
      },
    });
  } catch {
    // La trace ne doit jamais faire échouer le geste.
  }
}

/**
 * Valide une prime `a_valider` : recompte, registre, litige, puis écrit `validee` + la commission
 * `prime_challenge` dans une transaction sérialisable (un seul clic ne peut créer qu'une commission).
 */
export async function validerPrime(id: string): Promise<ResultatPrime> {
  const s = await sessionPrime();
  if (!s.ok) return { ok: false, code: s.code, message: MESSAGES[s.code] };
  if (!UUID.test(id)) return refus("inconnu");

  try {
    const prime = await prisma.challengePrime.findUnique({ where: { id } });
    if (!prime) return refus("inconnu");
    if (prime.statut !== "a_valider") return refus("deja_decidee");

    const challenge = await prisma.challengeApporteur.findUnique({
      where: { id: prime.challengeId },
    });
    if (!challenge) return refus("inconnu");

    const apporteur = await prisma.apporteurReseau.findUnique({
      where: { id: prime.apporteurId },
      select: { id: true, siren: true, signatureApporteur: true, signeParSocieteAt: true },
    });
    if (!apporteur) return refus("inconnu");

    if (!contratEnCoursLe(apporteur.signeParSocieteAt, prime.atteintLe)) return refus("contrat");

    // Registre, lu au clic SANS cache : l'établissement (SIRET) s'il existe, sinon l'entreprise (SIREN).
    const siret = await siretDe(prime.apporteurId);
    const reg = siret
      ? await lireRegistre(siret)
      : await lireEntrepriseParSiren(apporteur.siren ?? "");
    if (!reg.ok || !reg.entreprise.active) return refus("registre");

    // Recompte par la même source que le constat : le seuil doit toujours être atteint.
    const recompte = await recompterPrime(
      {
        debutLe: challenge.debutLe,
        finLe: challenge.finLe,
        paiementJusquAu: challenge.paiementJusquAu,
        seuil: challenge.seuil,
      },
      prime.apporteurId,
    );
    if (!seuilAtteint(recompte.nbJournees, challenge.seuil) || recompte.atteintLe === null)
      return refus("sous_seuil");

    // Aucune commission retenue ne doit être en litige.
    const factureIds = [...new Set(recompte.preuves.map((p) => p.factureId))];
    const litiges = await prisma.commissionApporteur.findMany({
      where: {
        apporteurId: prime.apporteurId,
        parrainage: false,
        factureId: { in: factureIds },
        litigeDepuis: { not: null },
      },
      select: { id: true },
    });
    if (litiges.length > 0) return refus("litige");

    const versionContrat = versionContratSignee(apporteur.signatureApporteur);
    const vigilance = await statutApresVigilance(
      prime.apporteurId,
      challenge.primeHtCents,
      new Date(),
    );
    const maintenant = new Date();

    const ecrit = await prisma.$transaction(
      async (tx) => {
        // Relue SOUS VERROU : un second clic arrivé entre-temps ne crée rien.
        const relue = await tx.challengePrime.findUnique({ where: { id } });
        if (!relue || relue.statut !== "a_valider") return false;
        const commission = await tx.commissionApporteur.create({
          data: {
            apporteurId: prime.apporteurId,
            presentationId: null,
            factureId: prime.id,
            parrainage: false,
            activite: ACTIVITE_PRIME_CHALLENGE,
            palier: `${PREFIXE_PALIER_CHALLENGE}${challenge.id}`,
            prixPublicHtCents: null,
            factureHtCents: 0,
            montantCents: challenge.primeHtCents,
            statut: vigilance.statut,
            regleAppliquee: "prime_challenge",
            versionContrat,
          },
          select: { id: true },
        });
        const maj = await tx.challengePrime.updateMany({
          where: { id, statut: "a_valider" },
          data: {
            statut: "validee",
            decideePar: s.adminId,
            decideeAt: maintenant,
            commissionId: commission.id,
          },
        });
        if (maj.count !== 1) throw new Error("prime déjà décidée (double clic)");
        return true;
      },
      { isolationLevel: "Serializable" },
    );
    if (!ecrit) return refus("deja_decidee");
    await tracer("challenge_prime.validee", id, s.adminId, { statut: "validee" });
    return { ok: true };
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "apporteurs-prime-valider" } });
    return refus("technique");
  }
}

/** Refuse une prime `a_valider` : le motif est obligatoire, de 3 à 300 caractères. */
export async function refuserPrime(id: string, motif: string): Promise<ResultatPrime> {
  const s = await sessionPrime();
  if (!s.ok) return { ok: false, code: s.code, message: MESSAGES[s.code] };
  if (!UUID.test(id)) return refus("inconnu");
  const m = motif.trim();
  if (m.length < 3 || m.length > 300) return refus("motif");
  try {
    const r = await prisma.challengePrime.updateMany({
      where: { id, statut: "a_valider" },
      data: { statut: "refusee", motif: m, decideePar: s.adminId, decideeAt: new Date() },
    });
    if (r.count !== 1) return refus("deja_decidee");
    await tracer("challenge_prime.refusee", id, s.adminId, { statut: "refusee", motif: m });
    return { ok: true };
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "apporteurs-prime-refuser" } });
    return refus("technique");
  }
}

export async function validerPrimeAction(fd: FormData): Promise<void> {
  const id = texte(fd, "id");
  const challengeId = texte(fd, "challengeId");
  const r = await validerPrime(id);
  if (!r.ok) return redirect(`${primesListe(challengeId)}?erreur=${r.code}`);
  revalidatePath(primesListe(challengeId));
  redirect(`${primesListe(challengeId)}?retour=validee`);
}

export async function refuserPrimeAction(fd: FormData): Promise<void> {
  const id = texte(fd, "id");
  const challengeId = texte(fd, "challengeId");
  const r = await refuserPrime(id, texte(fd, "motif"));
  if (!r.ok) return redirect(`${primesListe(challengeId)}?erreur=${r.code}`);
  revalidatePath(primesListe(challengeId));
  redirect(`${primesListe(challengeId)}?retour=refusee`);
}
