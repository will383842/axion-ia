/**
 * Émission + envoi des liens de signature — le SERVICE, appelable des deux côtés.
 *
 * 🔴 Il existe parce que deux appelants en ont besoin et qu'aucun des deux ne
 * peut appeler l'autre :
 *
 *  · la Server Action `envoyerLiensEmargementAction`, derrière `requireAdminWrite` ;
 *  · le cron `formation-crons.liens-emargement-j0`, qui n'a pas de session admin.
 *
 * Recopier la logique dans le worker aurait produit exactement le défaut que ce
 * chantier corrige ailleurs : deux exemplaires d'une même règle, dont l'un
 * cesse un jour de suivre l'autre. Le `dossiers-pipeline.ts` du 16/08 en est
 * l'exemple — une règle recopiée « à l'identique » avait divergé au premier
 * changement.
 *
 * ⚠️ Ce module n'AUTORISE rien : l'habilitation se vérifie chez l'appelant.
 * Émettre et envoyer un lien de signature n'engage pas l'organisme — c'est
 * signer qui engage —, donc l'automatiser est légitime. La frontière du plan
 * est respectée.
 */

import { capturerException } from "@/lib/observability/sentry-capture";
import { inscriptionsActives } from "@/server/qualiopi/inscriptions/inscriptions-actives";
import { prisma } from "@/lib/prisma";
import { enqueueEmail } from "@/server/queue/queues";
import { verdictAvantEnvoi } from "@/server/email/suppression";
import {
  creerTokenInscription,
  TokenEmargementError,
} from "@/server/qualiopi/emargement/token-service";
import { inscriptionAttendSonLien } from "@/server/qualiopi/emargement/remise-lien";
import { libelleDemiJournee } from "@/server/qualiopi/emargement/demi-journee/fenetre";

export interface EchecEnvoiLien {
  stagiaireNom: string;
  motif: string;
}

export type ResultatEnvoiLiens =
  { ok: true; envoyes: number; echecs: EchecEnvoiLien[] } | { ok: false; motif: string };

/** Libellé des motifs de la liste de suppression — dits, jamais maquillés en panne. */
const MOTIF_SUPPRESSION: Record<string, string> = {
  rebond_dur: "adresse en rebond définitif",
  desabonne: "désabonnement",
  oppose: "opposition aux envois",
};

/**
 * Révoque un jeton fabriqué pour un e-mail qui n'est PAS parti.
 *
 * 🔴 Relecture de #1096 (review 5209451470). Le jeton est fabriqué AVANT la mise
 * en file — il faut son clair pour écrire le lien. Si la file refuse, ce jeton
 * n'est entre les mains de personne : son clair meurt avec la valeur de retour.
 * Laissé vivant, il se lisait « fabriqué aujourd'hui » (`remise-lien.ts`), la
 * raison qui protège un QR de salle, et plus aucun passage ne le remplaçait : le
 * lien partait le lendemain de la formation.
 *
 * Aucune colonne neuve : l'état qui distingue « fabriqué pour la salle » de
 * « fabriqué par l'envoi et non parti » n'est pas à stocker, il est à ne pas
 * laisser exister. Un QR de salle ne passe jamais par ici.
 *
 * `envoyeAt: null` dans le filtre : on ne révoque jamais un jeton déjà remis.
 * Fail-soft : un échec de révocation se journalise, il ne masque pas l'échec
 * d'envoi que l'appelant doit rapporter.
 */
async function revoquerJetonNonParti(tokenId: string, motif: string): Promise<void> {
  try {
    await prisma.emargementToken.updateMany({
      where: { id: tokenId, envoyeAt: null, revokedAt: null },
      data: { revokedAt: new Date(), revokedMotif: motif },
    });
  } catch (err) {
    console.error(
      `[envoi-liens] jeton ${tokenId} NON parti et non révoqué — il bloquera le rattrapage ` +
        "jusqu'au lendemain :",
      err instanceof Error ? err.message : String(err),
    );
  }
}

/**
 * Émet un jeton neuf pour chaque stagiaire visé et le lui envoie.
 *
 * ⚠️ Chaque envoi RÉVOQUE le lien précédent du même stagiaire — conséquence
 * directe de « un seul jeton vivant par inscription » (`creerTokenInscription`).
 * L'appelant doit le dire à l'utilisateur ; le service, lui, ne peut pas le
 * deviner.
 *
 * ## `cible: "sans_lien_remis"` — la maille de l'envoi AUTOMATIQUE (2026-09-15)
 *
 * 🔴 Le cron servait la SESSION entière, et seulement si AUCUN inscrit n'avait
 * de lien remis. Un seul stagiaire servi (renvoi ciblé, rappel J-7) suffisait
 * donc à priver tous les autres, et un inscrit ajouté le deuxième jour n'était
 * jamais vu. La maille est désormais l'INSCRIPTION : seuls ceux dont aucun lien
 * vivant n'est entre les mains de quelqu'un sont servis (`remise-lien.ts`).
 * Le renvoi de la console garde son contrat — tous les visés, toujours.
 */
export async function envoyerLiensPourSession(input: {
  sessionId: string;
  /** Absent = tous les inscrits actifs. */
  enrollmentId?: string | undefined;
  origine: "console" | "cron-j0";
  /**
   * `tous` (défaut) : chaque inscrit visé reçoit un lien neuf.
   * `sans_lien_remis` : seulement ceux qui n'ont aucun lien entre les mains.
   */
  cible?: "tous" | "sans_lien_remis";
}): Promise<ResultatEnvoiLiens> {
  const maintenant = new Date();
  const seulementSansLien = input.cible === "sans_lien_remis";
  const formation = await prisma.trainingSession.findUnique({
    where: { id: input.sessionId },
    select: {
      numero: true,
      titreSession: true,
      dateDebut: true,
      dateFin: true,
      enrollments: {
        where: {
          ...inscriptionsActives(),
          trainee: { deletedAt: null },
          ...(input.enrollmentId !== undefined ? { id: input.enrollmentId } : {}),
        },
        select: {
          id: true,
          trainee: { select: { email: true, nom: true, prenom: true } },
          // Les jetons VIVANTS, pour savoir qui a déjà un lien entre les mains.
          // Lus dans la même requête : une lecture par inscrit serait N+1.
          emargementTokens: {
            where: { revokedAt: null, expiresAt: { gt: maintenant } },
            select: { envoyeAt: true, usedAt: true, createdAt: true },
          },
        },
        orderBy: { trainee: { nom: "asc" } },
      },
    },
  });

  if (formation === null) return { ok: false, motif: "Session introuvable" };

  const aServir = seulementSansLien
    ? formation.enrollments.filter((e) =>
        inscriptionAttendSonLien(e.emargementTokens ?? [], maintenant),
      )
    : formation.enrollments;

  // Personne n'attend son lien : ce n'est pas un échec, il n'y a rien à faire.
  if (seulementSansLien && formation.enrollments.length > 0 && aServir.length === 0) {
    return { ok: true, envoyes: 0, echecs: [] };
  }

  if (formation.enrollments.length === 0) {
    return {
      ok: false,
      motif:
        input.enrollmentId !== undefined
          ? "Ce stagiaire n'est plus inscrit à cette session."
          : "Aucun stagiaire actif inscrit à cette session.",
    };
  }

  const base = (process.env["NEXT_PUBLIC_SITE_URL"] ?? "https://axion-ia.com").replace(/\/+$/, "");
  const echecs: EchecEnvoiLien[] = [];
  let envoyes = 0;

  for (const inscription of aServir) {
    const nom = `${inscription.trainee.prenom} ${inscription.trainee.nom}`.trim();
    // Jeton fabriqué dans ce tour ET dont l'e-mail n'est pas encore accepté.
    let jetonEnSuspens: string | null = null;
    try {
      // 🔴 La liste de suppression AVANT le jeton, sur le chemin automatique.
      //
      // `enqueueEmail` la consulte aussi — mais APRÈS que `creerTokenInscription`
      // a fabriqué un jeton neuf, donc révoqué le précédent. Passage horaire
      // oblige, une adresse morte faisait tourner un jeton par heure, et l'échec
      // se lisait « file indisponible, réessayez » : un motif faux, qui envoie
      // chercher une panne qui n'existe pas.
      if (seulementSansLien) {
        const verdict = await verdictAvantEnvoi(inscription.trainee.email, {
          template: "qualiopi-emargement-lien",
          marketing: false,
        });
        if (verdict.retenu) {
          echecs.push({
            stagiaireNom: nom,
            motif: `Adresse retenue par la liste de suppression (${MOTIF_SUPPRESSION[verdict.motif] ?? verdict.motif}) — aucun lien émis. Corrigez l'adresse, ou faites signer en mode groupe.`,
          });
          continue;
        }
      }
      const { token, tokenId, demiJournee } = await creerTokenInscription({
        enrollmentId: inscription.id,
        dateFinSession: formation.dateFin,
        // Le lien est LIÉ à l'adresse qui le reçoit (ADR 0048 §4.1) : c'est la
        // même adresse deux lignes plus bas, jamais une autre.
        destinataireEmail: inscription.trainee.email,
      });
      jetonEnSuspens = tokenId;
      const envoi = await enqueueEmail(
        "qualiopi-emargement-lien",
        inscription.trainee.email,
        "fr",
        {
          stagiairePrenomNom: nom,
          prenom: inscription.trainee.prenom,
          titreFormation: formation.titreSession,
          dateDebutFormation: formation.dateDebut.toLocaleDateString("fr-FR", {
            day: "numeric",
            month: "long",
            year: "numeric",
          }),
          lienEmargement: `${base}/fr/portail/emarger/${token}`,
          numeroSession: formation.numero,
          // QNC L06 : le lien ne sert que cette demi-journée — l'e-mail le dit,
          // au lieu de promettre « valable 48 h après la session ».
          ...(demiJournee !== undefined
            ? { demiJourneeLibelle: libelleDemiJournee(demiJournee.prevue) }
            : {}),
        },
        // 🔴 `jobId` horodaté : le cas d'usage principal EST le renvoi (un
        // stagiaire qui a perdu son lien). Un jobId stable ferait dédoublonner
        // BullMQ — l'admin lirait « envoyé » et rien ne partirait.
        {
          jobId: `qualiopi-emargement-lien-${inscription.id}-${Date.now()}`,
          entityType: "Enrollment",
          entityId: inscription.id,
        },
      );
      // 🔴 2026-08-19 (constat `D5-3-01`, même famille que la convocation) —
      // `envoyes++` était inconditionnel. `enqueueEmail` ne lève pas : elle rend
      // `{ enqueued: false }` si la file est absente, et
      // `{ enqueued: false, garePourValidation: true }` si l'envoi part en
      // corbeille de validation.
      //
      // L'admin lisait donc « 8 liens envoyés » alors que rien n'était parti —
      // et ce compteur est la SEULE chose qui lui dit si ses stagiaires peuvent
      // émarger le jour J. Le mécanisme d'échec nommé existait déjà juste en
      // dessous (`echecs.push`) : il suffisait de s'en servir.
      if (!envoi.enqueued) {
        // Garé en validation : le message ET son lien sont conservés dans la
        // corbeille, ils partiront à l'approbation. Tout autre refus : le lien
        // n'ira nulle part, le jeton ne doit pas survivre.
        if (envoi.garePourValidation !== true) {
          await revoquerJetonNonParti(tokenId, "Envoi automatique non parti — lien jamais remis");
        }
        jetonEnSuspens = null;
        echecs.push({
          stagiaireNom: nom,
          motif:
            envoi.garePourValidation === true
              ? "E-mail garé en corbeille de validation — le lien ne partira qu'après approbation."
              : envoi.retenu !== undefined
                ? `Adresse retenue par la liste de suppression (${MOTIF_SUPPRESSION[envoi.retenu] ?? envoi.retenu}) — le lien n'est pas parti.`
                : "File de messages indisponible — le lien n'est pas parti, réessayez.",
        });
        continue;
      }
      // 🔴 2026-09-06 — MARQUER LE JETON COMME REMIS, et seulement ici.
      //
      // C'est la seule ligne de code qui sépare « fabriqué » de « envoyé ».
      // Sans elle, la garde anti-réémission du cron `liens-emargement-j0` lit
      // l'EXISTENCE d'un jeton vivant : un clic sur « Émettre les liens »
      // (qui n'expédie rien, par décision) la désarmait définitivement, et plus
      // aucun lien ne partait — vécu sur AXI-SESS-2026-001.
      //
      // Posée APRÈS le `if (!envoi.enqueued)` ci-dessus, jamais avant : c'est la
      // même doctrine que `convocationEnvoyeeAt` et `exemplaireSigneEnvoyeAt`.
      // Un horodatage posé avant l'envoi affirme un fait qui n'a pas eu lieu.
      //
      // 🔴 `try/catch` ET NON `.catch()`. Le compteur reste incrémenté quoi
      // qu'il arrive : l'e-mail EST accepté par la file à ce stade, le stagiaire
      // recevra son lien même si cette écriture échoue. Faire échouer l'envoi
      // pour une marque non posée inverserait le remède et le mal — le seul coût
      // d'un échec ici est qu'un passage du cron pourra réémettre, ce qui est
      // visible et sans perte de preuve.
      //
      // ⚠️ Le `.catch()` d'origine ne suffisait PAS, et un test voisin l'a montré
      // avant la production : il n'intercepte qu'une promesse rejetée. Si l'accès
      // `prisma.emargementToken` lève d'abord — client non initialisé, modèle
      // absent d'un double de test —, l'exception est SYNCHRONE, aucun `.catch()`
      // n'est encore attaché, et elle remonte au `try` de la boucle. L'envoi
      // réussi était alors rapporté comme « Envoi impossible » : exactement
      // l'inversion que le paragraphe ci-dessus dit vouloir éviter, écrite deux
      // lignes plus bas. Un fail-soft qui ne couvre qu'une moitié des façons
      // d'échouer n'est pas un fail-soft.
      try {
        await prisma.emargementToken.update({
          where: { id: tokenId },
          data: { envoyeAt: new Date() },
        });
      } catch (err) {
        console.error(
          `[envoi-liens] jeton ${tokenId} REMIS mais non marqué — le cron ` +
            "pourra le réémettre :",
          err instanceof Error ? err.message : String(err),
        );
      }
      jetonEnSuspens = null;
      envoyes++;
    } catch (err) {
      // La mise en file a LEVÉ après la fabrication : même raisonnement.
      if (jetonEnSuspens !== null) {
        await revoquerJetonNonParti(jetonEnSuspens, "Envoi en erreur — lien jamais remis");
      }
      if (err instanceof TokenEmargementError) {
        // Le motif le plus fréquent, et le seul actionnable : aucune journée
        // déclarée. Le message du service dit déjà quoi faire.
        echecs.push({ stagiaireNom: nom, motif: err.message });
      } else {
        capturerException(err, {
          tags: { service: "envoyerLiensPourSession", origine: input.origine },
          extra: { sessionId: input.sessionId, enrollmentId: inscription.id },
        });
        echecs.push({
          stagiaireNom: nom,
          motif: "Envoi impossible — l'incident a été enregistré. Réessayez pour cette personne.",
        });
      }
    }
  }

  if (envoyes === 0) {
    return {
      ok: false,
      motif:
        echecs[0]?.motif ??
        "Aucun lien n'a pu être envoyé. Vérifiez que les journées de la session sont déclarées.",
    };
  }

  return { ok: true, envoyes, echecs };
}
