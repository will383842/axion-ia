// Layout admin (Sprint 15 step 5 / M9 init + sidebar M9 extension 2026-05-10).
//
// Pattern : URL secrete configurable via ADMIN_URL_PREFIX env. Le segment
// dynamique [adminPrefix] est valide runtime contre l'env — toute valeur
// differente → 404. Cela evite de hardcoder un nom de dossier sensible
// dans le repo public.
//
// Doctrine CLAUDE.md §14 : interface admin FR uniquement. Si le user
// arrive sur /en/<prefix>/* on redirige vers /fr/<prefix>/*.
//
// Layout = header global + sidebar persistante (toutes les sections M9 +
// les pages ops /infra et /alerts) + main content. La sidebar n'est
// affichée que pour les utilisateurs authentifiés (la page /login affiche
// son propre layout simplifié via children).

// Refonte admin mai 2026 — PR 1 (ADR 0028) :
//   - Import admin.css (tokens préfixés --color-admin-* etc., cloisonné admin).
//   - Import print.css (mediaquery print pour factures/devis/échéanciers).
//   - buildNav extrait vers src/lib/admin-nav.ts (SSOT, audit A1 finding #4).
//   - Mount AdminSessionExpiryWarning (mitigation §3.6 — heartbeat 5min).
// V1 visuel intact ; les ajouts sont passifs jusqu'à la PR 5/6.

import { challengesPrimesActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-primes";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { LIBELLE_ROLE } from "@/server/auth/garde-page";
import type { RoleAdmin } from "@/server/auth/habilitations";
import { compterMenu } from "@/features/console-contenus/compteurs";
import { compterCollaborateursAValider } from "@/server/admin/collaborateurs-nav-counts";
import { compterDemandesNav } from "@/server/admin/demandes-nav-counts";
import {
  AVIS_A_VALIDER_VIDES,
  compterAvisAValider,
  type CompteursAvisAValider,
} from "@/server/reviews/compteurs-a-valider";
import { lireEtatsEntree } from "@/server/qualiopi/formateurs-independants/etats-entree";
import { interrupteurAllume } from "@/server/qualiopi/formateurs-independants/interrupteur-allume";
import {
  FORMATEURS_NAV_VIDES,
  compterFormateursNav,
  type FormateursNavCounts,
} from "@/server/qualiopi/formateurs-independants/nav-counts";
import type { Metadata } from "next";
import { ID_BANNIERE_CONSENTEMENT } from "@/lib/analytics/surface-console";
import localFont from "next/font/local";
import { redirect, notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { auth, authActivation, signOut } from "@/auth";
import { headers } from "next/headers";
import { destinationSansSession } from "@/lib/garde-console-sans-session";
import type { Locale } from "@/i18n/routing";
import {
  AdminSessionExpiryWarning,
  AdminSidebarNav,
  AdminTopbar,
  AdminUserMenu,
  AdminNotificationsDropdown,
} from "@/components/admin/ui";
import type { AdminNotificationItem } from "@/components/admin/ui";
import { unstable_cache } from "next/cache";
import { peutVoirLesAppels, masqueLesCandidats } from "@/features/admin-calendly/acces";
import { peutVoirEmailsNonRanges } from "@/features/emails-non-ranges/acces";
import { compterEmailsNonRanges } from "@/features/emails-non-ranges/lecture";
import { entreesApporteursV10 } from "@/features/apporteurs-reseau/design-v10/entrees-console-v10";
import { ADMIN_LIENS_EPINGLES, buildAdminNav, type AdminNavItem } from "@/lib/admin-nav";
import { ecransFermes } from "@/server/auth/ecrans-par-role";
import { peutLireLesAlertes } from "@/server/qualiopi/alertes/routage";
import { AdminCommandPalette } from "./AdminCommandPalette";
import { ConsoleToaster } from "@/components/admin/ui/ConsoleToaster";
import { getDateDernierEchec, getFailedJobsCount } from "@/server/actions/content-gen/jobs";
import { notificationEchecs } from "@/server/content-gen/shared/notification-echecs";
import { lienConsole, lienReglage } from "@/features/console-contenus/liens";
import { prisma } from "@/lib/prisma";

// Refonte admin juin 2026 — police Inter pour TOUTE la console (lisibilité
// supérieure en petites tailles, référence des dashboards modernes). Exposée
// via la variable CSS `--font-admin`, appliquée par admin.css à
// `.admin-layout-v2 / .admin-layout` (et au rail `.admin-rail`).
// Self-host woff2 depuis `src/fonts/` ; admin = noindex/force-dynamic (hors
// budget Web Vitals des 15 pages publiques).
//
// 2026-08-16 — bascule `next/font/google` → `next/font/local` : le build ne
// dépend plus d'un fetch vivant vers fonts.gstatic.com. Voir le bandeau
// d'explication dans `src/app/[locale]/layout.tsx` et l'ADR 0027. Un seul
// fichier variable sert les quatre graisses, exactement comme le CSS que
// Google renvoyait pour `Inter:wght@400;500;600;700`.
const interAdmin = localFont({
  src: [
    { path: "../../../../fonts/inter-latin-var.woff2", weight: "400", style: "normal" },
    { path: "../../../../fonts/inter-latin-var.woff2", weight: "500", style: "normal" },
    { path: "../../../../fonts/inter-latin-var.woff2", weight: "600", style: "normal" },
    { path: "../../../../fonts/inter-latin-var.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
  variable: "--font-admin",
});

// Sprint Notif Infra 2026-05-26 / fix P1-1 audit 2026-05-27 — cache 30s du
// compteur "contacts sans réponse" pour éviter une query DB à chaque render
// SSR du layout admin (force-dynamic). Invalidation via revalidateTag
// "admin:contacts-unread" depuis les server actions reply/archive/markAttn.
const getUnreadContactsCount = unstable_cache(
  async (): Promise<number> => {
    return prisma.submission
      .count({ where: { needsAttention: true, archivedAt: null } })
      .catch(() => 0);
  },
  ["admin-contacts-unread-count"],
  { revalidate: 30, tags: ["admin:contacts-unread"] },
);

// Pastille « offres d'emploi à republier » (fraîcheur Google for Jobs,
// 2026-08-13). Cache 5 min — le compteur ne bouge qu'à la republication ou au
// vieillissement quotidien ; invalidation immédiate via revalidateTag
// "admin:job-offers-stale" depuis les server actions offres-emploi.
const getStaleJobPostingsCount = unstable_cache(
  async (): Promise<number> => {
    const { countStaleJobPostings } = await import("@/server/careers/freshness");
    return countStaleJobPostings().catch(() => 0);
  },
  // Pas de préfixe « admin- » dans la clé : le test admin-design-tokens
  // balaie toutes les chaînes `admin-*` comme des classes CSS candidates.
  ["job-offers-stale-count"],
  { revalidate: 300, tags: ["admin:job-offers-stale"] },
);

// Pastille « Rendez-vous » : les points à faire après les appels (2026-09-27).
// Cache 60 s — invalidé à l'enregistrement d'un point (`suivi-actions.ts`).
const getRendezVousAFaireCount = unstable_cache(
  async (): Promise<number> => {
    const { compterRendezVousAFaireLePoint } =
      await import("@/features/admin-rendezvous/suivi-queries");
    return compterRendezVousAFaireLePoint().catch(() => 0);
  },
  ["rendez-vous-a-faire-count"],
  { revalidate: 60, tags: ["admin:rendez-vous-a-faire"] },
);

import {
  getInboxActionCounts,
  EMPTY_INBOX_COUNTS,
  type InboxActionCounts,
} from "@/features/admin-inbox/counters";
import {
  compterQualiopiNav,
  COMPTEURS_VIDES,
  type QualiopiNavCounts,
} from "@/server/admin/qualiopi-nav-counts";
import {
  APPORTEURS_NAV_VIDES,
  compterApporteursNav,
  type ApporteursNavCounts,
} from "@/server/admin/apporteurs-nav-counts";

import {
  peutAgirSurLesApporteurs,
  peutEngager,
  peutConsulter,
  peutOuvrirRubriqueApporteurs,
} from "@/server/auth/habilitations";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { prefixeAdminAttendu, segmentConsole } from "@/lib/prefixe-admin";
import { metadataConsole } from "@/lib/titre-console";
// H7 L2 : la console charge la feuille complète, en plus de `public.css` du layout `[locale]`.
import "@/app/globals.css";
import "@/app/admin.css";
import "@/app/print.css";

export const dynamic = "force-dynamic";

// P0 audit Perfection 2026 — toutes les pages admin doivent être noindex.
// Le robots.txt ne suffit pas (il bloque /admin/ générique mais pas
// /[adminPrefix]/ dynamique). Cette propagation via layout couvre les
// 109 pages enfants en une seule déclaration.
/**
 * 🔴 171 PAGES DE LA CONSOLE S'ANNONÇAIENT COMME LE SITE MARKETING.
 *
 * Vérifié dans le navigateur en production, avec les deux contrôles :
 *   - /alerts (sans metadata propre) → onglet « Axion-IA — Cabinet IA
 *     opérationnel », alors que la page titre « Alertes ops » ;
 *   - /qualiopi/stagiaires (avec metadata) → onglet correct.
 *
 * Ce layout ne déclarait que « robots ». Sans « title », la résolution
 * remontait jusqu'au titre par défaut de la locale — celui du site public.
 * Sur 262 pages d'administration, 171 n'ont pas de titre propre : leur
 * onglet, leur favori et leur historique portaient le nom d'un autre site.
 *
 * Un défaut posé ici suffit : les 91 pages qui déclarent leur titre le gardent,
 * les 171 autres héritent d'un nom d'administration. Le gabarit du site public
 * (« … · Axion-IA ») est neutralisé pour la console : un écran interne n'a pas
 * à se présenter sous la marque commerciale.
 *
 * Ça ne se voit pas en lisant une page : il faut ouvrir un onglet.
 */
/**
 * 🔴 2026-09-10 — LA MARQUE ÉTAIT DOUBLÉE, ET LE BLOC CI-DESSUS L'IGNORAIT.
 *
 * Constaté au navigateur, en production, sur `/fr/<préfixe>/` : l'onglet lisait
 * **« Console admin | Axion-IA · Axion-IA »**. Le correctif de 2026 avait bien
 * retiré le titre marketing des 171 pages sans titre propre, mais il laissait
 * la marque deux fois.
 *
 * 🔑 LA CAUSE : `title.default` d'un segment ENFANT subit le `template` du
 * PARENT. `src/app/[locale]/layout.tsx` déclare `template: "%s · Axion-IA"`, et
 * seul `title.absolute` y échappe. Le `template: "%s"` posé ici gouverne les
 * ENFANTS de ce layout — il ne protège pas son propre `default`.
 *
 * ⚠️ NE PAS « corriger » en remplaçant `default` par `absolute`. `absolute` ne
 * sert PAS de repli aux segments enfants : les 171 pages sans titre propre
 * remonteraient chercher plus haut et retrouveraient le titre du site
 * marketing — exactement le défaut que ce bloc existe pour empêcher. Le seul
 * geste sûr est de retirer la marque d'ici et de laisser le parent la poser une
 * fois : l'onglet lit « Console admin · Axion-IA ».
 */
/**
 * 🔴 V1-16 (2026-11-18) — UNE 404 PUBLIQUE NE S'ANNONCE PLUS « CONSOLE ADMIN ».
 *
 * `notFound()` rend la 404 À L'INTÉRIEUR de ce layout : l'onglet d'une page
 * publique introuvable (ex. `/fr/cartographie`) portait « Console admin ».
 * Pire, le titre variait avec la validité du préfixe : un titre différent entre
 * un préfixe valide et un préfixe faux serait un oracle sur le préfixe secret.
 *
 * Règle : le titre ne dépend QUE de la session. Sans session authentifiée et
 * dotée d'un rôle reconnu, c'est « Page introuvable », que le préfixe soit
 * valide ou non. ⛔ Ne lire ici ni `adminPrefix` ni `ADMIN_URL_PREFIX` : verrouillé
 * par `src/lib/__tests__/titre-console.spec.ts`.
 */
export async function generateMetadata(): Promise<Metadata> {
  let authentifie = false;
  try {
    const session = (await auth()) as { user?: { role?: string | null } | null } | null;
    authentifie = Boolean(session?.user) && peutConsulter(session?.user?.role ?? null);
  } catch {
    authentifie = false;
  }
  return metadataConsole(authentifie);
}

interface AdminLayoutProps {
  children: React.ReactNode;
  params: Promise<{ locale: string; adminPrefix: string }>;
}

// P2-25 audit E2E NAV+CTA 2026-05-15 — markup sidebar extrait dans
// `components/admin/AdminSidebar.tsx` (client component pour aria-current
// dynamique). Le layout reste serveur + propage la nav via prop.
//
// Refonte admin mai 2026 PR 1 — buildNav() relocalisé dans
// src/lib/admin-nav.ts (SSOT, consommé aussi par AdminCommandPalette
// après PR 5). Le wrapper local préserve la signature historique.
// Le type des items de nav = SSOT `AdminNavItem` (src/lib/admin-nav.ts). On
// réutilise directement le type source pour éviter tout drift de l'union des
// groupes (l'ancien type local listait 6 groupes et omettait notamment
// « presse », « qualiopi », etc. — source de confusion, jamais bloquante car
// `buildAdminNav` reste la SSOT runtime).
type NavItem = AdminNavItem;

function buildNav(
  adminPrefix: string,
  formateursFreelance = false,
  dossiersEtContrats = false,
  entreesFormateurs: { missions: boolean } = { missions: false },
  virementsAFaire = false,
  apporteursV10?: ReturnType<typeof entreesApporteursV10>,
  emailsNonRanges = false,
): NavItem[] {
  // Délègue à la SSOT (src/lib/admin-nav.ts) pour éviter le drift avec
  // AdminCommandPalette qui consomme la même source. Copie mutable (la SSOT
  // renvoie un `readonly[]`).
  return [
    ...buildAdminNav(adminPrefix, {
      formateursFreelance,
      dossiersEtContrats,
      // Lot F — « À faire maintenant » et « Honoraires » suivent le groupe ; « Missions » suit
      // sa propre porte (`formateurs.missions_console`).
      entreesFormateurs: {
        aFaire: formateursFreelance,
        honoraires: formateursFreelance,
        missions: entreesFormateurs.missions,
      },
      virementsAFaire,
      // Lot DS-20 : `undefined` tant que la console V10 est éteinte = la barre d'avant.
      apporteursV10,
      emailsNonRanges,
    }),
  ];
}

// Server Action de déconnexion exposée au footer profil de la sidebar (rail
// mocha). POST via <form action> — évite le GET → 405 sur /api/auth/signout
// (Auth.js v5 attend un POST). Même pattern que DashboardV2Wrapper.logoutAction.
async function logoutAction(): Promise<void> {
  "use server";
  await signOut({ redirect: false });
  const prefix = segmentConsole();
  redirect(`/fr/${prefix}/login`);
}

/** « Responsable qualité », « Lecteur »… : le libellé unique des rôles, avec une capitale. */
function libelleDeRole(role: string | null): string {
  const l = LIBELLE_ROLE[role as RoleAdmin] ?? "";
  return l.charAt(0).toUpperCase() + l.slice(1);
}

export default async function AdminLayout({ children, params }: AdminLayoutProps) {
  const { locale, adminPrefix } = await params;
  const expectedPrefix = prefixeAdminAttendu();

  // 1. Valide segment URL contre env (404 silencieux sinon — pas de fingerprint).
  //    Production sans variable : `null`, donc tout est refusé.
  if (expectedPrefix === null || adminPrefix !== expectedPrefix) {
    notFound();
  }

  // 2. Force FR (CLAUDE.md §14 admin doctrine FR uniquement)
  if (locale !== "fr") {
    redirect(`/fr/${expectedPrefix}`);
  }

  setRequestLocale(locale as Locale);

  // Sidebar n'apparaît que pour les sessions authentifiées (la page /login a sa
  // propre UI via children — sans session, pas de sidebar).
  // NB : cast inline (PAS de `type AdminSession` local). Turbopack dev (Next
  // 16.2) capture à tort un alias de type déclaré DANS un module à "use server"
  // comme une valeur runtime → `ReferenceError: AdminSession is not defined`
  // (500 sur TOUTE la console admin). L'inliner supprime le binding nommé.
  // ⚠️ `role` s'ajoute au cast inline. Le commentaire ci-dessus explique pourquoi
  // il ne faut PAS déclarer un alias de type ici : Turbopack le capture comme
  // une valeur runtime et rend 500 sur toute la console.
  const session = (await auth()) as {
    user?: { email?: string | null; role?: string | null } | null;
  } | null;

  // 🔴 LA SEULE GARDE DE RÔLE DE LA CONSOLE (2026-08-28).
  //
  // Mesuré la veille : sur 305 pages `(admin)`, **216 ne portaient AUCUN test
  // de rôle**. Le callback `authorized()` d'Auth.js ne vérifie que
  // `isLoggedIn` — jamais le rôle — et aucun layout ne complétait. Un compte
  // authentifié SANS rôle reconnu atteignait donc ces 216 écrans.
  //
  // Le risque était faible (tout `AdminUser` porte un rôle aujourd'hui) mais
  // pas nul, et surtout il grandissait en silence : chaque page ajoutée sans
  // garde élargissait la surface sans que rien ne rougisse.
  //
  // 🔑 POURQUOI ICI ET PAS SUR LES 216 PAGES. Ce layout enveloppe les 305.
  // Une garde posée à un seul endroit ne peut pas être oubliée sur la page
  // suivante — c'est exactement la leçon du 2026-08-27, où 64 pages portaient
  // chacune leur propre liste de rôles et où trois écritures différentes
  // coexistaient sans que personne ne le sache.
  //
  // ⚠️ ELLE NE SE DÉCLENCHE QUE SUR UNE SESSION EXISTANTE. La page `/login`
  // vit DANS ce layout : refuser l'absence de session verrouillerait tout le
  // monde dehors, connexion comprise. Sans session, ce bloc ne fait rien et
  // `showSidebar` reste faux — le comportement d'avant, à l'identique.
  const roleSession = session?.user?.role ?? null;
  if (session?.user && !peutConsulter(roleSession)) {
    return (
      <AccesRefuse
        motif={
          "Votre compte n'a pas de rôle reconnu pour la console. " +
          "Demandez à un administrateur de vous en attribuer un."
        }
        retourHref={`/${locale}/${adminPrefix}/login`}
      />
    );
  }

  // Sans session utilisable : le proxy ne relit pas le compte, on tranche ici.
  if (!session?.user) {
    let chemin: string | null = null;
    try {
      chemin = (await headers()).get("x-pathname");
    } catch {
      chemin = null; // hors d'une requête
    }
    if (chemin !== null) {
      const restreinte = Boolean((await authActivation())?.user);
      const destination = destinationSansSession(chemin, `/fr/${expectedPrefix}`, restreinte);
      if (destination) redirect(destination);
    }
  }

  const showSidebar = Boolean(session?.user);
  // Lot L0h — groupe « Formateurs freelance », interrupteur `formateurs.menu_freelance`.
  // Lot L8 — entrée « Dossiers et contrats », interrupteur `formateurs.dossiers_contrats`.
  // Lot D (M9) — entrée « Virements à faire », interrupteur `formateurs.virements_a_faire`.
  const {
    menu_freelance: formateursFreelance,
    dossiers_contrats: dossiersEtContrats,
    virements_a_faire: virementsAFaire,
  } = await lireEtatsEntree();
  const missionsConsole = formateursFreelance
    ? await interrupteurAllume("missions_console")
    : false;
  // Lot 6-D : la barre et ⌘K reçoivent ce que le rôle peut ouvrir.
  const entrees = entreesApporteursV10();
  const apporteursV10 = entrees && {
    ...entrees,
    rubriqueOuverte: peutOuvrirRubriqueApporteurs(roleSession),
    trameOuverte: peutVoirLesAppels(roleSession),
  };
  // « E-mails non rangés » : la barre et ⌘K ne montrent pas un écran que le rôle ne peut pas ouvrir.
  const emailsNonRanges = peutVoirEmailsNonRanges(roleSession);
  // Les écrans que leur page refuse à ce rôle sortent de la barre et de ⌘K (même règle).
  const fermes = [...ecransFermes(adminPrefix, roleSession, peutLireLesAlertes)];
  const navComplete: NavItem[] = buildNav(
    adminPrefix,
    formateursFreelance,
    dossiersEtContrats,
    { missions: missionsConsole },
    virementsAFaire,
    apporteursV10,
    emailsNonRanges,
  );
  const nav = navComplete.filter((i) => !fermes.includes(i.href));
  const adminBase = `/fr/${adminPrefix}`;

  // Sprint A-suite P6 — Item 2. Badge rouge failed jobs sidebar.
  // Fire-and-forget au rendu SSR ; si DB non disponible (stub) → 0, pas de badge.
  let failedJobsCount = 0;
  // A-12 SP-X3 — Notifications topbar + badge alertes sidebar.
  const notificationItems: AdminNotificationItem[] = [];
  let alertsCount = 0;
  // Vérif Site Explorer — Badge anomalies high severity (non résolues).
  let siteExplorerAnomaliesHighCount = 0;
  // Sprint Notif Infra — Badge contacts sans réponse (needsAttention=true,
  // non archivés). Filtre par défaut de l'inbox côté listing.
  let unreadContactsCount = 0;
  // Badges « à traiter » de la boîte de réception (2026-07-29).
  let inboxCounts: InboxActionCounts = EMPTY_INBOX_COUNTS;
  // Pastilles console Qualiopi (refonte phase 1, 2026-08-01) : signatures en
  // attente + e-mails à valider + alertes non lues. Fail-soft interne → 0.
  let qualiopiCounts: QualiopiNavCounts = COMPTEURS_VIDES;
  // Pastille « offres d'emploi à republier » (fraîcheur Google for Jobs).
  let staleJobOffersCount = 0;
  // Pastille « Rendez-vous » — seulement pour qui peut voir les appels.
  let rendezVousAFaireCount = 0;
  // Pastille « Générateur de contenus » : nombre à relire (compteur existant, mis en cache 30 s).
  let contenusARelireCount = 0;
  // Pastilles du groupe « Apporteurs d'affaires » (fail-soft interne → 0).
  let apporteursCounts: ApporteursNavCounts = APPORTEURS_NAV_VIDES;
  // Pastilles du groupe « Formateurs freelance » (lot F) : rien n'est lu groupe éteint.
  let formateursCounts: FormateursNavCounts = FORMATEURS_NAV_VIDES;
  // Pastilles « Avis à valider » (fail-soft → 0).
  let avisCounts: CompteursAvisAValider = AVIS_A_VALIDER_VIDES;
  // Pastille « Collaborateurs » : fiches à valider (fail-soft → 0).
  let collaborateursAValider = 0;
  // Pastille « Demandes reçues » : à rappeler maintenant (calculée à la lecture, fail-soft → 0).
  let demandesARappeler = { maintenant: 0, nonRecontactes: 0 };
  // Pastille « E-mails non rangés » : comptée selon le rôle ; table absente ou panne → 0.
  let emailsNonRangesCount = 0;

  if (showSidebar) {
    // Fetch failedJobsCount + DB-stored anomaly alerts in parallel.
    const ANOMALY_KEYS = [
      "alert_quality_drop",
      "alert_reject_spike",
      "alert_pipeline_stall",
      "cost_cap_80_active",
    ] as const;

    const [
      failedCount,
      anomalyRows,
      siteExplorerHighCount,
      unreadCount,
      inboxActionCounts,
      qualiopiNavCounts,
      staleJobsCount,
      rdvAFaireCount,
      apporteursNavCounts,
      formateursNavCounts,
      avisNavCounts,
      collaborateursNavAValider,
      demandesNavARappeler,
      emailsNonRangesNav,
      contenusARelire,
    ] = await Promise.all([
      getFailedJobsCount().catch(() => 0),
      prisma.contentGenConfig
        .findMany({
          where: { key: { in: [...ANOMALY_KEYS] } },
          select: { key: true, value: true, updatedAt: true },
        })
        .catch(() => [] as Array<{ key: string; value: unknown; updatedAt: Date }>),
      prisma.siteRouteAnomaly
        .count({ where: { severity: "high", resolvedAt: null } })
        .catch(() => 0),
      getUnreadContactsCount(),
      getInboxActionCounts(masqueLesCandidats(roleSession)),
      compterQualiopiNav().catch(() => COMPTEURS_VIDES),
      getStaleJobPostingsCount().catch(() => 0),
      peutVoirLesAppels(roleSession) ? getRendezVousAFaireCount().catch(() => 0) : 0,
      // Lot 6-D : rien n'est lu ni envoyé pour un rôle à qui la rubrique est fermée.
      apporteursV10?.rubriqueOuverte === false
        ? APPORTEURS_NAV_VIDES
        : compterApporteursNav(new Date(), {
            contrats: peutAgirSurLesApporteurs(roleSession),
            ...(challengesPrimesActifs() && peutEngager(roleSession, "valider_prime")
              ? { primes: true }
              : {}),
            ...(challengesPaliersActifs() && peutEngager(roleSession, "valider_prime")
              ? { origines: true }
              : {}),
          }).catch(() => APPORTEURS_NAV_VIDES),
      formateursFreelance
        ? compterFormateursNav({
            dossiers: dossiersEtContrats,
            missions: missionsConsole,
            honoraires: true,
          }).catch(() => FORMATEURS_NAV_VIDES)
        : FORMATEURS_NAV_VIDES,
      compterAvisAValider().catch(() => AVIS_A_VALIDER_VIDES),
      compterCollaborateursAValider().catch(() => 0),
      compterDemandesNav(new Date()).catch(() => ({ maintenant: 0, nonRecontactes: 0 })),
      compterEmailsNonRanges(roleSession),
      compterMenu()
        .then((c) => c.aRelire)
        .catch(() => 0),
    ]);

    failedJobsCount = failedCount;
    siteExplorerAnomaliesHighCount = siteExplorerHighCount;
    unreadContactsCount = unreadCount;
    inboxCounts = inboxActionCounts;
    qualiopiCounts = qualiopiNavCounts;
    staleJobOffersCount = staleJobsCount;
    rendezVousAFaireCount = rdvAFaireCount;
    apporteursCounts = apporteursNavCounts;
    formateursCounts = formateursNavCounts;
    avisCounts = avisNavCounts;
    collaborateursAValider = collaborateursNavAValider;
    demandesARappeler = demandesNavARappeler;
    emailsNonRangesCount = emailsNonRangesNav;
    contenusARelireCount = contenusARelire;

    // Build notification items from DB anomaly alerts.
    for (const row of anomalyRows) {
      const val = row.value as {
        active?: boolean;
        message?: string;
        provider?: string;
        pct?: number;
      } | null;
      if (!val?.active) continue;

      if (row.key === "cost_cap_80_active") {
        const pct = val.pct ?? 0;
        const costNotif: AdminNotificationItem = {
          id: "cost_cap_80",
          title: `Coût ${pct >= 100 ? "plafond atteint" : `${pct}% du plafond`}`,
          href: lienReglage(adminPrefix, "rythme"),
          severity: pct >= 100 ? "destructive" : "warning",
          createdAt: row.updatedAt.toISOString(),
          ...(val.provider ? { description: `Provider : ${val.provider}` } : {}),
        };
        notificationItems.push(costNotif);
        alertsCount++; // cost cap counts as an ops alert
        continue;
      }

      const labelMap: Record<string, string> = {
        alert_quality_drop: "Chute qualité détectée",
        alert_reject_spike: "Spike de rejets",
        alert_pipeline_stall: "Pipeline bloqué",
      };
      const anomalyNotif: AdminNotificationItem = {
        id: row.key,
        title: labelMap[row.key] ?? row.key,
        href: lienConsole(adminPrefix, "relire", undefined, "en-panne"),
        severity: "destructive",
        createdAt: row.updatedAt.toISOString(),
        ...(val.message ? { description: val.message } : {}),
      };
      notificationItems.push(anomalyNotif);
    }

    // Failed jobs notification (if any).
    if (failedJobsCount > 0) {
      const dernierEchecAt = await getDateDernierEchec().catch(() => null);
      notificationItems.push(
        notificationEchecs({
          id: "failed_jobs",
          href: lienConsole(adminPrefix, "relire", undefined, "en-panne"),
          nombre: failedJobsCount,
          dernierEchecAt,
          maintenant: new Date(),
        }),
      );
    }

    // Sort: destructive first, then warning, then by date desc.
    const sevOrder: Record<AdminNotificationItem["severity"], number> = {
      destructive: 0,
      warning: 1,
      info: 2,
      success: 3,
    };
    notificationItems.sort(
      (a, b) =>
        (sevOrder[a.severity] ?? 3) - (sevOrder[b.severity] ?? 3) ||
        new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
    );
  }

  // CSS injecté côté admin (force-dynamic) pour masquer le Header/Footer publics
  // rendus par [locale]/layout.tsx. Cette approche remplace l'ancienne lecture
  // headers() dans le root layout qui forçait TOUTES les pages en dynamic (no-store),
  // cassant le BF-cache et dégradant le score Lighthouse best-practices des pages SSG.
  // 🔴 2026-12-04 (audit UI console apporteurs, L12) — on vise des ATTRIBUTS
  // STABLES (`data-chrome`), posés sur le <header> et le <footer> publics, et non
  // des classes de couleur : le pied public est passé de `bg-mocha-rich` à
  // `bg-sand` et le sélecteur ne le trouvait plus, donc ses liens publics
  // s'affichaient sous chaque page de la console.
  const adminHidePublicShellCss = `
    body:has(.admin-layout-v2) header[data-chrome="entete-public"],
    body:has(.admin-layout-v2) footer[data-chrome="pied-public"],
    body:has(.admin-layout-v2) aside.bg-sage-soft,
    body:has(.admin-layout) header[data-chrome="entete-public"],
    body:has(.admin-layout) footer[data-chrome="pied-public"],
    body:has(.admin-layout) aside.bg-sage-soft { display: none !important; }
    /* 🔴 2026-09-02 (audit certificateur) — LE QUATRIÈME ÉLÉMENT DU SHELL PUBLIC,
       oublié pendant que les trois autres étaient masqués : le BANDEAU DE
       CONSENTEMENT. Il s'affichait par-dessus la console, y compris sur l'écran
       « Conformité & mode auditeur » que l'auditrice lit le jour de sa venue.
       Il y est doublement hors sujet : la console n'est pas un site vitrine, et
       Clarity — le seul script que ce bandeau sert à autoriser — refuse
       désormais de s'y charger (lib/analytics/surface-console.ts). Aucun
       script tiers, donc aucun consentement à demander : la CNIL est constante
       là-dessus, et le dépôt applique déjà ce raisonnement aux pages
       d'atterrissage publicitaire.
       ⚠️ Le masquage est ici, en CSS, et PAS seulement dans le composant :
       depuis le correctif de CLS le bandeau est rendu au SERVEUR, et React 19
       ne répare pas une divergence de branche serveur/client — « This won't be
       patched up. » Un garde purement client le laissait à l'écran. C'est
       exactement la raison pour laquelle l'en-tête et le pied de page publics
       sont masqués ici plutôt que conditionnés là-bas. */
    body:has(.admin-layout-v2) #${ID_BANNIERE_CONSENTEMENT},
    body:has(.admin-layout) #${ID_BANNIERE_CONSENTEMENT} { display: none !important; }
    /* 2026-09-02 — plus de \`display: contents\` sur #main : il supprimait la
       boîte du landmark et le lien « Aller au contenu » n'amenait sur rien.
       On neutralise seulement la mise en page héritée de la coquille publique. */
    body:has(.admin-layout-v2) #main,
    body:has(.admin-layout) #main { display: block; padding: 0; margin: 0; max-width: none; }
  `.trim();

  if (showSidebar && session?.user) {
    // V2 shell permanent — feature flag supprimé 2026-05-20.
    // Le logout reste exposé par le dashboard root V2 (form action signOut).
    // L'AdminUserMenu n'a pas de logoutHref ici — éviterait un GET → 405 sur
    // /api/auth/signout (Auth.js v5 attend un POST).
    return (
      <div
        className={`admin-layout-v2 ${interAdmin.variable} min-h-screen bg-[color:var(--color-admin-bg)]`}
      >
        {}
        <style dangerouslySetInnerHTML={{ __html: adminHidePublicShellCss }} />
        <AdminTopbar
          brand={
            // Mobile uniquement : le rail (hors-écran sur mobile) porte
            // l'identité sur desktop. Décalé (pl) pour dégager le hamburger
            // flottant. Pastille « A » terracotta = écho du logo du rail.
            <span className="flex items-center gap-[var(--space-admin-3)] pl-[44px] lg:hidden">
              <span
                aria-hidden="true"
                className="flex h-[26px] w-[26px] items-center justify-center rounded-[var(--radius-admin-md)] bg-[color:var(--color-admin-rail-accent)] text-[length:var(--text-admin-sm)] font-bold text-white"
              >
                A
              </span>
              <span className="text-[length:var(--text-admin-base)] font-bold tracking-tight text-[color:var(--color-admin-fg)]">
                Axion-IA.com
              </span>
            </span>
          }
          commandPalette={
            <AdminCommandPalette
              adminPrefix={adminPrefix}
              // Lot IMP-17 : « À traiter » dans ⌘K, comme dans le rail (undefined si V10 éteinte).
              apporteursV10={apporteursV10}
              emailsNonRanges={emailsNonRanges}
              fermes={fermes}
            />
          }
          notifications={
            <AdminNotificationsDropdown items={notificationItems} allHref={`${adminBase}/alerts`} />
          }
          userMenu={
            session.user.email ? (
              <AdminUserMenu email={session.user.email} adminBase={adminBase} />
            ) : undefined
          }
        />
        <div className="flex">
          <AdminSidebarNav
            items={nav}
            failedJobsCount={failedJobsCount}
            alertsCount={alertsCount}
            siteExplorerAnomaliesHighCount={siteExplorerAnomaliesHighCount}
            unreadContactsCount={unreadContactsCount}
            inboxCounts={inboxCounts}
            qualiopiCounts={qualiopiCounts}
            staleJobOffersCount={staleJobOffersCount}
            rendezVousAFaireCount={rendezVousAFaireCount}
            rendezVousFerme={fermes.includes(`${adminBase}${ADMIN_LIENS_EPINGLES.rendezVous}`)}
            contenusARelireCount={contenusARelireCount}
            apporteursCounts={apporteursCounts}
            formateursCounts={formateursCounts}
            avisCounts={avisCounts}
            collaborateursCounts={{ aValider: collaborateursAValider }}
            demandesCounts={demandesARappeler}
            emailsNonRangesCount={emailsNonRangesCount}
            userEmail={session.user.email ?? null}
            roleLibelle={libelleDeRole(roleSession)}
            accountHref={adminBase}
            logoutAction={logoutAction}
          />
          {/* <div> et NON <main> : le layout [locale] porte déjà `<main id="main">`
              (src/app/[locale]/layout.tsx:370), cible du lien d'évitement. Le groupe
              de routes `(admin)` n'a AUCUN layout.tsx propre — il hérite donc de la
              coquille publique, et un <main> ici en produisait un SECOND, imbriqué.
              Mesuré par axe-core sur les quatre pages de la console, le 2026-08-22 :
              landmark-main-is-top-level · landmark-no-duplicate-main · landmark-unique,
              trois violations `moderate` par page. Le nom de classe est inchangé :
              `.admin-main` (admin.css:894) ne cible pas la balise. */}
          <div className="admin-main min-w-0 flex-1">{children}</div>
        </div>
        <AdminSessionExpiryWarning />
        <ConsoleToaster />
      </div>
    );
  }

  // Pas de session — page /login (children gère son propre rendu).
  return (
    <div className={`admin-layout ${interAdmin.variable}`}>
      {}
      <style dangerouslySetInnerHTML={{ __html: adminHidePublicShellCss }} />
      {/* <div> et NON <main> : même raison qu'au-dessus — le layout [locale] porte
          déjà `<main id="main">`, et `(admin)` n'a pas de layout propre. */}
      <div className="admin-main">{children}</div>
    </div>
  );
}
