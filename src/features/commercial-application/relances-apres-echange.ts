// RAPPELS DE L'E-MAIL « APRÈS NOTRE ÉCHANGE » — le passage quotidien (2026-12-08).
//
// Deux rappels SANS pièce jointe, à J+3 puis J+5 du premier envoi (règle pure :
// `lib/commercial-application/relance-apres-echange.ts`). Ils partent même si la fiche est
// « non retenu » ou « sans suite » ; ils s'arrêtent si le contrat est demandé, si un dossier est
// ouvert, si la fiche est en corbeille ou archivée APRÈS l'envoi, si l'adresse a rebondi, s'est
// opposée, est interdite ou effacée.
//
// ── Pourquoi un BALAYAGE quotidien, et pas des jobs différés ──────────────
// Rien n'attend dans la file : quand la personne clique, qu'un dossier s'ouvre ou qu'une fiche est
// archivée, il n'y a aucun job à retirer — chaque chemin oublié aurait fait partir un rappel à
// quelqu'un qui a déjà répondu. L'état vit en base, un passage manqué est repris par le suivant.
//
// ── Ce qui empêche un doublon ─────────────────────────────────────────────
// `jobId` déterministe (empreinte + journal du premier envoi + étape) ; `dejaEnvoye(jobId)` lit le
// journal (tout statut sauf `failed`). Le point d'origine est le PREMIER envoi, jamais un rappel
// (leurs jobId portent le préfixe écarté ci-dessous) : l'horloge n'est jamais relancée.
//
// ⚠️ Module du graphe du WORKER : pas de `server-only`, et il n'importe NI `contrat-envoye-le.ts` NI
// `etape-apporteur-liste.ts` (qui le portent). Compte rendu SANS donnée personnelle.

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { ERASED_PLACEHOLDER } from "@/lib/rgpd-erase";
import {
  GABARIT_APRES_ECHANGE,
  PREFIXE_JOB_RAPPEL_APRES_ECHANGE,
  RAPPEL_APRES_ECHANGE_FIN_JOURS,
  jobIdRappelApresEchange,
  motifSansRelance,
  rappelDu,
  type EtatRelanceApresEchange,
  type MotifSansRelance,
} from "@/lib/commercial-application/relance-apres-echange";
import { dejaEnvoye } from "@/features/apporteurs-reseau/commissions";
import { enqueueEmail, retirerJobEmailEchoue } from "@/server/queue/queues";
import { verdictAvantEnvoi } from "@/server/email/verdict-envoi";
import { lireInterdiction } from "@/server/calendly/emails-bloques";

import { lienDemandeContrat } from "./jeton-demande-contrat";

export interface CompteRenduRelancesApresEchange {
  /** Personnes dont le premier envoi est dans la fenêtre. */
  readonly personnes: number;
  readonly envoyees: { j3: number; j5: number };
  /** Personnes écartées, par motif (jamais par personne). */
  readonly ecartees: Partial<Record<MotifSansRelance | "deja-envoye" | "non-enfile", number>>;
}

const JOUR_MS = 86_400_000;

export async function passerRelancesApresEchange(
  maintenant: Date = new Date(),
): Promise<CompteRenduRelancesApresEchange> {
  const envoyees = { j3: 0, j5: 0 };
  const ecartees: Record<string, number> = {};
  const ecarter = (m: string): void => {
    ecartees[m] = (ecartees[m] ?? 0) + 1;
  };

  // 1. Les PREMIERS envois de la fenêtre, partis (jamais un rappel : son jobId porte le préfixe).
  const envois = await prisma.emailLog.findMany({
    where: {
      template: GABARIT_APRES_ECHANGE,
      entityType: "Submission",
      status: "sent",
      sentAt: { gte: new Date(maintenant.getTime() - RAPPEL_APRES_ECHANGE_FIN_JOURS * JOUR_MS) },
      entityId: { not: null },
      OR: [{ jobId: null }, { NOT: { jobId: { startsWith: PREFIXE_JOB_RAPPEL_APRES_ECHANGE } } }],
    },
    select: {
      id: true,
      entityId: true,
      sentAt: true,
      jobId: true,
      bounceType: true,
      contenu: { select: { attachmentNames: true } },
    },
    orderBy: { sentAt: "desc" },
  });
  if (envois.length === 0) return { personnes: 0, envoyees, ecartees };

  // 2. Les fiches concernées.
  const ids = [...new Set(envois.map((e) => e.entityId as string))];
  const lignes = await prisma.submission.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      locale: true,
      contactName: true,
      contactEmail: true,
      contactEmailHash: true,
      status: true,
      archivedAt: true,
      deletedAt: true,
      details: true,
    },
  });
  const ligneParId = new Map(lignes.map((l) => [l.id, l]));
  const empreintes = [
    ...new Set(lignes.map((l) => l.contactEmailHash).filter((h): h is string => !!h)),
  ];
  const dossiers = await prisma.apporteurReseau.findMany({
    where: {
      OR: [
        { submissionId: { in: ids } },
        ...(empreintes.length ? [{ emailHash: { in: empreintes } }] : []),
      ],
    },
    select: { submissionId: true, emailHash: true },
  });
  const dossierDe = (l: { id: string; contactEmailHash: string | null }): boolean =>
    dossiers.some(
      (d) =>
        d.submissionId === l.id ||
        (l.contactEmailHash !== null && d.emailHash === l.contactEmailHash),
    );

  // 3. Un seul envoi retenu par PERSONNE : le plus récent (la liste est triée, plus récent d'abord).
  const vues = new Set<string>();
  let personnes = 0;
  for (const envoi of envois) {
    const ligne = ligneParId.get(envoi.entityId as string);
    if (!ligne || !envoi.sentAt) continue;
    const cle = ligne.contactEmailHash ?? `id:${ligne.id}`;
    if (vues.has(cle)) continue;
    vues.add(cle);
    personnes += 1;

    const rappel = rappelDu(envoi.sentAt, maintenant);
    if (rappel === null) continue; // pas encore J+3, ou plus de rappel : ce n'est pas un « écart »

    let email: string | null = null;
    let nom: string | null = null;
    try {
      email = decryptPii(ligne.contactEmail);
      nom = decryptPii(ligne.contactName);
    } catch {
      email = null;
    }
    const efface =
      !email || nom === ERASED_PLACEHOLDER || email.trim().toLowerCase().endsWith("@erased.local");

    const details = (ligne.details ?? {}) as Record<string, unknown>;
    const verdict = efface
      ? { retenu: false as const }
      : await verdictAvantEnvoi((email as string).trim(), {
          template: GABARIT_APRES_ECHANGE,
          marketing: false,
          sollicitation: true,
        });
    const interdit = efface ? false : (await lireInterdiction((email as string).trim())).interdit;
    const etat: EtatRelanceApresEchange = {
      contratDemande:
        typeof details["contratDemande"] === "object" && details["contratDemande"] !== null,
      dossierOuvert: dossierDe(ligne),
      corbeille: ligne.deletedAt !== null,
      archiveeLe: ligne.archivedAt ?? null,
      rebond: envoi.bounceType === "hard" || (verdict.retenu && verdict.motif === "rebond_dur"),
      oppose: verdict.retenu && (verdict.motif === "oppose" || verdict.motif === "desabonne"),
      interdit,
      efface: efface || (verdict.retenu && verdict.motif === "ecarte_effacement"),
    };
    const motif = motifSansRelance(etat, envoi.sentAt);
    if (motif) {
      ecarter(motif);
      continue;
    }

    const jobId = jobIdRappelApresEchange(cle, envoi.id, rappel);
    if (await dejaEnvoye(jobId)) {
      ecarter("deja-envoye");
      continue;
    }
    const demandeUrl = lienDemandeContrat(ligne.id, maintenant);
    if (!demandeUrl) {
      // Sans secret d'authentification, le lien n'existe pas : un rappel sans bouton n'a pas d'objet.
      ecarter("non-enfile");
      continue;
    }
    // Un job échoué du même rappel (gardé 30 jours) ferait ignorer cet ajout : on le retire.
    await retirerJobEmailEchoue(jobId);
    // SANS pièce jointe : les documents sont dans le premier e-mail.
    const res = await enqueueEmail(
      "apporteur-apres-echange",
      (email as string).trim(),
      "fr",
      {
        contactName: nom ?? "",
        demandeUrl,
        rappel,
        // Sans copie conservée, on ne sait pas : le rappel ne parle alors d'aucun document.
        premierSansPieces: !envoi.contenu?.attachmentNames?.length,
      },
      { entityType: "Submission", entityId: ligne.id, jobId },
    );
    if (res.enqueued || res.garePourValidation) envoyees[rappel === 1 ? "j3" : "j5"] += 1;
    else ecarter(res.retenu ? "oppose" : "non-enfile");
  }

  return { personnes, envoyees, ecartees };
}
