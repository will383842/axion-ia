// Next.js 16 instrumentation hook — runs once per runtime (node + edge).
// Sentry server/edge init lives here per @sentry/nextjs v10 conventions.
import * as Sentry from "@sentry/nextjs";

export async function register() {
  if (process.env["NEXT_RUNTIME"] === "nodejs") {
    await import("./sentry.server.config");
    // Enfileur d'e-mails du hub de notifications (doublon des demandes de clients) : chargeur
    // PARESSEUX, `queues.ts` n'est importé qu'au premier envoi. Dans la branche pour la même raison
    // que ci-dessous (bundle edge).
    const { poserChargeurEnfileurEmail } = await import("@/server/notifications/enfileur-email");
    poserChargeurEnfileurEmail(() => import("@/server/queue/queues").then((m) => m.enqueueEmail));
    await seedQualiopiReferenceDataOnBoot();
    // Cas concrets : alerte si le contrôle des pages ne tourne plus (worker mort). Import dans la branche.
    const { demarrerVeilleur } = await import("@/server/cas-concrets/veilleur");
    demarrerVeilleur();
    // L'import reste DANS cette branche : `NEXT_RUNTIME` est remplacé au build et le
    // bundle edge élimine la branche entière. Posé hors de la branche, il était compilé
    // pour edge, qui refuse `node:crypto` (Gate B et Gate C rouges sur #1181).
    await alerterGrillePartnersOnBoot(() => import("@/server/partners-sync/grille/export"));
    // Disque du VPS (incident du 2026-10-10, mesure du 2026-10-23) : le cache ISR
    // grossissait de ~12 Go par jour sans jamais rien retirer. Même raison que
    // ci-dessus pour l'import DANS la branche (`node:fs` refusé par edge).
    try {
      const { demarrerElagueurCacheIsr } = await import("@/server/cache/elagueur-cache-isr");
      demarrerElagueurCacheIsr();
    } catch (err) {
      console.error(
        "[cache-isr:elagage] démarrage impossible (le serveur démarre quand même) :",
        err instanceof Error ? err.message : String(err),
      );
    }
    // Pages d'équipe pré-rendues VIDES sur la base factice : recalcul lancé en arrière-plan,
    // sans `await` (le serveur n'écoute pas encore pendant `register()`).
    try {
      const { demarrerRecalculEquipeAuDemarrage } =
        await import("@/server/equipe/recalcul-au-demarrage");
      demarrerRecalculEquipeAuDemarrage();
    } catch (err) {
      console.error(
        "[equipe:recalcul-demarrage] démarrage impossible (le serveur démarre quand même) :",
        err instanceof Error ? err.message : String(err),
      );
    }

    // Ouverture automatique des vagues : une mise en ligne repart du plancher du code, on fait relire la base au
    // serveur dès qu'il écoute. Sans `await` : le démarrage n'attend pas.
    const { reconcilierAuDemarrage } =
      await import("@/server/cas-concrets/reconcilier-au-demarrage");
    void reconcilierAuDemarrage();
  }
  if (process.env["NEXT_RUNTIME"] === "edge") {
    await import("./sentry.edge.config");
  }
}

/**
 * Seed AUTOMATIQUE du référentiel Qualiopi (offres + config + grilles) au démarrage
 * du serveur Node, une fois par boot. Rend le système opérationnel sans étape manuelle
 * post-déploiement (le même seed reste pilotable depuis /qualiopi/config).
 *
 * Garde-fous : jamais au build (stub.invalid), désactivable via QUALIOPI_AUTO_SEED=false,
 * idempotent + verrou Postgres côté service, et 100 % fail-soft (une erreur de seed ne
 * doit JAMAIS empêcher le serveur de démarrer).
 */
async function seedQualiopiReferenceDataOnBoot(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return; // build (ADR 0026)
  if (process.env["QUALIOPI_AUTO_SEED"] === "false") return; // kill-switch
  try {
    const { prisma } = await import("@/lib/prisma");
    const { seedQualiopiReferenceData } = await import("@/server/qualiopi/seed/reference-data");
    const report = await seedQualiopiReferenceData(prisma);
    // Alerte SEULEMENT si le seed a tourné mais laisse le référentiel incomplet
    // (sinon silence : succès = pas de bruit dans les logs).
    if (report.ran && (report.offresCount === 0 || report.grilleActiveCle == null)) {
      console.warn(
        `[qualiopi:auto-seed] référentiel incomplet après seed — offres=${report.offresCount}, grille=${report.grilleActiveCle ?? "aucune"}.`,
      );
    }
  } catch (err) {
    // Fail-soft : on logge et on laisse le serveur démarrer.
    console.error(
      "[qualiopi:auto-seed] échec (best-effort, le serveur démarre quand même) :",
      err instanceof Error ? err.message : String(err),
    );
  }
}

/**
 * Axion Partners (DM-03-A, HYP-W6-BIS) : alerte au démarrage listant les paliers de
 * `pricing.ts` dont la commission est BLOQUÉE (barème indéfini) et les anomalies de
 * cohérence de la grille. INERTE sans `PARTNERS_SYNC_ENABLED=true` (la fonction appelée
 * sort avant tout calcul). N'écrit rien, n'appelle rien ; fail-soft.
 */
async function alerterGrillePartnersOnBoot(
  charger: () => Promise<{ alerterBaremesIndefinisAuDemarrage: () => unknown }>,
): Promise<void> {
  try {
    const { alerterBaremesIndefinisAuDemarrage } = await charger();
    alerterBaremesIndefinisAuDemarrage();
  } catch (err) {
    console.error(
      "[partners:grille] alerte de démarrage impossible (le serveur démarre quand même) :",
      err instanceof Error ? err.message : String(err),
    );
  }
}

// Hand server-side render errors to Sentry. Le scrub PII est appliqué par
// `beforeSend` posé dans `sentry.server.config.ts` et `sentry.edge.config.ts`
// (audit E2E 2026-05-11 P0-CONF-06 — RGPD Art. 32).
export function onRequestError(err: unknown): void {
  Sentry.captureException(err);
}
