// Unified contact — Server Action (2026-05-24).
//
// Remplace 6 server actions distinctes (submitContactAction,
// subscribeNewsletterAction, submitAuditAction, submitAuditRequestAction,
// submitImplementationAction, submitQuoteRequestAction) par une seule qui
// dispatche sur `type`.
//
// Pattern hérité de submitContactAction (le plus mature) :
//   - rate-limit Redis 3/10min/IP
//   - honeypot (champ `website`)
//   - Cloudflare Turnstile verify
//   - Zod parse (discriminé par type)
//   - encryptPii sur PII (prénom/nom/email/téléphone ; civilité facultative en clair)
//   - hashIp SHA-256 RGPD
//   - UTM funnel + referrerCity capture
//   - Submission.create (table polymorphe, type = `unified-{...}`)
//   - Telegram tag dispatch
//   - Email transactionnel (audit-confirmed | implementation-confirmed | contact-confirmed)
//   - Sentry captureException
//
// Voir _AUDIT/FORMS-UNIFICATION-2026-05-24/02-DESIGN.md §7.

"use server";

import * as Sentry from "@sentry/nextjs";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { finaliserPiecesJointes, type IssuePiece } from "@/server/contact/pieces-jointes";
import { envoyerAccuseDiffere } from "@/server/contact/accuse-contact";
import { traiterContactUnifie, type UnifiedContactState } from "./traiter";

export type { UnifiedContactState } from "./traiter";

// ---- Server action --------------------------------------------------------
// Le cœur vit dans `traiter.ts` (sans « use server ») : la sous-page d'un collaborateur
// l'appelle avec le rattachement décidé côté serveur (`actions-equipe.ts`).

export async function submitUnifiedContactAction(
  _prev: UnifiedContactState,
  formData: FormData,
): Promise<UnifiedContactState> {
  return traiterContactUnifie(formData);
}

// ---- Fin d'envoi des pièces jointes (2026-10-15) ----------------------------

export type FinPiecesJointesState = { ok: true; pieces: ReadonlyArray<IssuePiece> } | { ok: false };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JETON = /^[A-Za-z0-9_-]{43}$/;

/**
 * Le navigateur a fini d'envoyer (ou d'échouer à envoyer) ses fichiers : le
 * serveur les contrôle, les range, puis fait partir l'accusé de réception
 * différé. Rien ne se passe sans le JETON rendu avec les URL : un identifiant
 * de demande seul ne suffit pas. Ne lève jamais — au pire, « pièces non reçues ».
 */
export async function finaliserPiecesJointesAction(
  submissionId: string,
  jeton: string,
): Promise<FinPiecesJointesState> {
  if (typeof submissionId !== "string" || !UUID.test(submissionId)) return { ok: false };
  if (typeof jeton !== "string" || !JETON.test(jeton)) return { ok: false };
  const ip = await getClientIp();
  const rl = await checkRateLimit(`unified-contact-pieces:${ip}`, { limit: 10, windowSec: 600 });
  if (!rl.allowed) return { ok: false };
  try {
    const bilan = await finaliserPiecesJointes(submissionId, jeton);
    if (bilan.controlees) {
      try {
        const parti = await envoyerAccuseDiffere(submissionId);
        if (!parti) {
          Sentry.captureMessage("[unified-contact] accusé différé non parti", {
            level: "warning",
            tags: { action: "finaliserPiecesJointesAction", step: "email" },
          });
        }
      } catch (mailErr) {
        Sentry.captureException(mailErr, {
          tags: { action: "finaliserPiecesJointesAction", step: "email" },
        });
      }
    }
    return { ok: true, pieces: bilan.pieces };
  } catch (err) {
    Sentry.captureException(err, {
      tags: { action: "finaliserPiecesJointesAction", step: "pieces-jointes" },
    });
    return { ok: false };
  }
}
