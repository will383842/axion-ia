// Next.js 16 instrumentation hook — runs once per runtime (node + edge).
// Sentry server/edge init lives here per @sentry/nextjs v10 conventions.
import * as Sentry from "@sentry/nextjs";
import type { Event } from "@sentry/nextjs";

import {
  espaceV10Actif,
  espaceV10Pour,
  pilotesV10,
} from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";

export async function register() {
  if (process.env["NEXT_RUNTIME"] === "nodejs") {
    await import("./sentry.server.config");
    // Cache court de /fr/appel (éteint) : il ne sort que sur une page 200 en HTML, jamais sur une
    // erreur ni sur du RSC. Import dans la branche (`node:http` refusé par edge).
    const { reserverLeCacheCourtAuxPages } = await import("@/lib/http/cache-court-sortie");
    reserverLeCacheCourtAuxPages();
    // Enfileur d'e-mails du hub de notifications (doublon des demandes de clients) : chargeur
    // PARESSEUX, `queues.ts` n'est importé qu'au premier envoi. Dans la branche pour la même raison
    // que ci-dessous (bundle edge).
    const { poserChargeurEnfileurEmail } = await import("@/server/notifications/enfileur-email");
    poserChargeurEnfileurEmail(() => import("@/server/queue/queues").then((m) => m.enqueueEmail));
    await seedQualiopiReferenceDataOnBoot();
    // Cas concrets : alerte si le contrôle des pages ne tourne plus (worker mort). Import dans la branche.
    const { demarrerVeilleur } = await import("@/server/cas-concrets/veilleur");
    demarrerVeilleur();
    const { demarrerVeilleurPages } = await import("@/server/pages-apporteurs/veilleur");
    demarrerVeilleurPages();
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
    const { reconcilierPagesAuDemarrage } =
      await import("@/server/pages-apporteurs/reconcilier-au-demarrage");
    void reconcilierPagesAuDemarrage();
  }
  if (process.env["NEXT_RUNTIME"] === "edge") {
    await import("./sentry.edge.config");
  }
  // Étiquette d'écran de l'espace apporteur. Un processeur, et non `onRequestError` : les erreurs de
  // page et de route sont déjà capturées par l'enveloppe de `withSentryConfig`, et Sentry ignore la
  // seconde capture du même objet.
  try {
    Sentry.addEventProcessor(etiqueterEcran);
  } catch (err) {
    console.error(
      "[suivi-erreurs] étiquette d'écran non posée (le serveur démarre quand même) :",
      err instanceof Error ? err.message : String(err),
    );
  }
}

const D = "/apporteur/dossier/[id]/[jeton]";

/** Liste FERMÉE des écrans : une étiquette ne prend que ces valeurs, ou « autre ». */
export const MODELES_DECRAN: readonly string[] = [
  ...[
    "",
    // Adresse inconnue sous un lien personnel : « Cette page n'existe pas ».
    "/[...reste]",
    "/aide",
    "/avenant",
    "/avenant-appel",
    "/avenant-page",
    "/challenge",
    "/challenge/affiche/[challengeId]",
    "/challenge/affiche/[challengeId]/pdf",
    "/challenge/reglement/[challengeId]",
    "/challenge/reglements",
    "/charte",
    "/commissions",
    "/contrat",
    "/demandes",
    "/documents",
    "/entreprises",
    "/entreprises/echanges",
    "/entreprises/trouver",
    "/factures",
    "/factures/[numero]",
    "/fiche-commissions",
    "/guide",
    "/livret",
    "/ma-page",
    "/ma-page/apercu",
    "/ma-page/apercu/cadre",
    "/ma-page/corriger",
    "/ma-page/demandes-contact",
    "/ma-page/demandes-contact/export",
    "/ma-page/photo-espace",
    "/ma-page/photo/[taille]",
    "/ma-page/retirer",
    "/ma-page/sur-le-site",
    "/mes-commissions",
    "/outils",
    "/outils/[visuel]/png",
    "/outils/zip",
    "/photo",
    "/photo/recentes",
    "/photo/vignette",
    "/releves/[numero]",
    "/stats",
    "/supports",
    "/supports/carte/pdf",
    "/supports/catalogue/pdf",
    "/supports/dossier-media/pdf",
    "/supports/fiche/[cle]/pdf",
    "/supports/flyer-a5/[cle]/apercu/[face]",
    "/supports/flyer-a5/[cle]/pdf",
    "/supports/flyer/[cle]/pdf",
    "/supports/kit-reseaux",
    "/supports/kit-reseaux/[reseau]/[visuel]/png",
    "/supports/kit/zip",
  ].map((ecran) => D + ecran),
  "/apporteur/dossier/compte/[demande]/[signature]",
  "/apporteur/dossier/demande-contrat/[fiche]/[signature]",
  "/apporteur/dossier/email/[demande]/[signature]",
  "/apporteur/dossier/retrouver",
];

// Le plus précis d'abord : « compte/[demande]/… » passe avant « [id]/[jeton]/… ».
const fixes = (m: string): number => m.split("/").filter((s) => !s.startsWith("[")).length;
const PAR_PRECISION = [...MODELES_DECRAN]
  .sort((a, b) => fixes(b) - fixes(a))
  .map((modele) => ({ modele, segments: modele.split("/") }));

/** Chemin d'un nom de transaction (« GET /x », « Page Server Component (/x) ») ou d'une adresse. */
function cheminDe(source: string | undefined): string {
  if (!source) return "";
  const brut = /\(([^()]*)\)$/.exec(source)?.[1] ?? source.slice(source.lastIndexOf(" ") + 1);
  const sansHote = brut.replace(/^https?:\/\/[^/]*/, "");
  const segments = (sansHote.split(/[?#]/)[0] ?? "").split("/");
  // Barres de fin retirées sans expression régulière : `/\/+$/` est quadratique.
  let fin = segments.length;
  while (fin > 0 && segments[fin - 1] === "") fin -= 1;
  return segments.slice(0, fin).join("/");
}

function modeleDe(chemin: string): string {
  const segments = chemin.split("/");
  const trouve = PAR_PRECISION.find(
    (m) =>
      m.segments.length === segments.length &&
      m.segments.every((s, i) => s.startsWith("[") || s === segments[i]),
  );
  return trouve?.modele ?? "autre";
}

/** Espace servi à cet apporteur. L'identifiant sert au calcul seulement, jamais à l'étiquette. */
function espaceServi(adresse: string): "v10" | "actuel" | "inconnu" {
  // Seulement juste après « dossier » : ailleurs (liens signés), l'identifiant n'est pas le sien.
  const id = /^\/apporteur\/dossier\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:\/|$)/i.exec(
    adresse,
  )?.[1];
  if (id) return espaceV10Pour(id) ? "v10" : "actuel";
  if (espaceV10Actif()) return "v10";
  return pilotesV10().length === 0 ? "actuel" : "inconnu";
}

/** Pose `ecran` et `espace` sur les erreurs de l'espace apporteur ; laisse les autres intactes. */
export function etiqueterEcran<E extends Event>(event: E): E {
  if (event.type) return event; // mesures de performance : non étiquetées
  const adresse = cheminDe(event.request?.url);
  const transaction = cheminDe(event.transaction);
  // Une erreur de gabarit nomme le gabarit, pas la page : l'adresse passe alors d'abord.
  const sources = event.transaction?.startsWith("Layout")
    ? [adresse, transaction]
    : [transaction, adresse];
  const chemin = sources.find((c) => c.startsWith("/apporteur/"));
  if (chemin) {
    event.tags = { ...event.tags, ecran: modeleDe(chemin), espace: espaceServi(adresse) };
  }
  return event;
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
