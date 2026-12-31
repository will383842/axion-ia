// Schéma du corps de /api/internal/deploy-notify. Dans un module voisin : un fichier `route.ts`
// de Next ne peut exporter que les verbes HTTP et ses options de segment.
import { z } from "zod";

export const BodySchema = z.object({
  /** Résultat global : `true` si build ET deploy ont réussi. */
  success: z.boolean(),
  /** SHA court du commit déployé. */
  sha: z.string().max(64).optional(),
  branch: z.string().max(200).optional(),
  actor: z.string().max(120).optional(),
  /** Sujet du commit — tronqué, il finit dans un message Telegram. */
  subject: z.string().max(300).optional(),
  /** Conclusions GitHub des deux jobs (`success` / `failure` / `skipped`…). */
  buildResult: z.string().max(40).optional(),
  deployResult: z.string().max(40).optional(),
  /** Lien vers le run GitHub Actions. */
  runUrl: z.string().url().max(500).optional(),
  /** P-obs-3a — journal : cible déployée (`site`, `worker`…), identifiant du run, PR du lot. `.catch(undefined)` : un champ mal formé ne fait jamais perdre l'alerte. */
  cible: z.string().max(40).optional().catch(undefined),
  runId: z
    .string()
    .regex(/^\d{1,20}$/)
    .optional()
    .catch(undefined),
  prs: z.array(z.number().int().positive().max(1_000_000)).max(100).optional().catch(undefined),
  /** P-obs-3b : SHA court de la prod avant ce déploiement ; `prsTronque` = le lot dépassait 100 PR (le workflow n'en envoie jamais plus de 100). */
  previousSha: z
    .string()
    .regex(/^[0-9a-fA-F]{7,64}$/)
    .optional()
    .catch(undefined),
  prsTronque: z.boolean().optional().catch(undefined),
  /** Panne déjà annoncée : journaliser sans notifier. Mal formé = on notifie. */
  silencieux: z.boolean().optional().catch(undefined),
  /** Premier succès après une panne : envoyé en attendant la réponse, comme un échec. */
  retour: z.boolean().optional().catch(undefined),
});
