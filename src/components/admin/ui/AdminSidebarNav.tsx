"use client";
// use-client: usePathname pour aria-current + state collapse (browser-only).
//
// Refonte admin mai 2026 — PR 5 (ADR 0028, audit A1 findings #1/#2/#3/#5).
// Refonte « rail mocha premium » juin 2026 :
//   - Rail sombre contrastant (token mocha très foncé) sur app claire — pattern Vercel /
//     Linear / Stripe. PAS un dark mode (doctrine light only respectée :
//     seul le rail de nav est sombre). Tokens `--color-admin-rail-*`.
//   - Structure colonne flex : header de marque · recherche · nav scrollable
//     (flex-1) · footer profil épinglé (avatar + email + déconnexion).
//   - Lien actif : tuile teintée + barre d'accent terracotta + icône accent.
//   - Badges unifiés (token-isés, plus de bg-red-500 brut). Mode réduit :
//     point d'alerte sur l'icône au lieu du badge plein.
//   - Micro-interactions sobres (transitions colors/opacity, easing admin).
//   - Min target size WCAG 2.2 §2.5.8. Focus ring adapté fond sombre.
//   - Mobile hamburger : translate-x (CLS=0), masqué sm/md.
//
// Sidebar v2 « rail mocha premium » = composant permanent (flag supprimé
// 2026-05-20). La V1 (src/components/admin/AdminSidebar.tsx) a été SUPPRIMÉE
// le 2026-06-27 (code mort : aucun import, aucun JSX, styles CSS dédiés morts).

import { effacerTousLesBrouillons } from "@/components/admin/contacts/brouillon-reponse";
import { useEffect, useState, useMemo } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { HoverPrefetchLink } from "@/components/admin/ui/HoverPrefetchLink";
import {
  Wallet,
  Inbox,
  Images,
  FolderOpen,
  ScanSearch,
  CalendarDays,
  CalendarClock,
  CalendarRange,
  Clapperboard,
  Factory,
  Activity,
  Radar,
  ChevronRight,
  Menu,
  X,
  Search,
  LogOut,
  PanelLeftClose,
  PanelLeft,
  Newspaper,
  Sparkles,
  GraduationCap,
  Bot,
  Mail,
  Cog,
  CircleAlert,
  BookOpen,
  Users,
  BadgeCheck,
  Building2,
  type LucideIcon,
  Filter,
  Handshake,
  UserPlus,
  Printer,
  ListOrdered,
  Wrench,
  WandSparkles,
  Rocket,
  Link2,
} from "lucide-react";
import { navIcon } from "@/lib/admin-nav-icons";
import type { AdminNavItem, AdminNavGroup } from "@/lib/admin-nav";
import {
  ADMIN_ENTREE_GENERATEUR,
  ADMIN_LIENS_EPINGLES,
  ADMIN_LIENS_STUDIO,
  ADMIN_NAV_GROUP_LABELS,
  ordreDesGroupesNav,
  GROUP_POLE_LABELS,
  GROUP_POLE_ORDER,
  findActiveNavHref,
} from "@/lib/admin-nav";
import { cn } from "@/lib/utils";
import { agregerBadges, type BadgeTone as BadgeToneRollup } from "./badge-rollup";
import {
  badgeApporteurs,
  libelleElementsATraiter,
  type ApporteursNavCountsProp,
} from "./badges-apporteurs";
import { badgeCollaborateurs, type CollaborateursCountsProp } from "./badges-collaborateurs";
import { badgeDemandes, type DemandesCountsProp } from "./badges-demandes";
import { badgeEmailsNonRanges } from "./badges-emails-non-ranges";
import { badgeAvis, type AvisNavCountsProp } from "./badges-avis";
import { badgeFormateurs, type FormateursNavCountsProp } from "./badges-formateurs";

// Toutes les clés de pôles, tous groupes confondus (content_gen + qualiopi).
// Les clés sont disjointes entre groupes → un seul Set<string> pilote l'état
// plié/déplié sans collision. Sert à initialiser « tous les pôles fermés ».
const ALL_POLE_KEYS: ReadonlyArray<string> = Object.values(GROUP_POLE_ORDER).flat();

// Icône d'« onglet principal » par groupe (niveau 1 de la hiérarchie).
// Les icônes d'ITEM, elles, viennent du SSOT (`item.icon` = nom d'export
// lucide) résolu par `navIcon()` — l'ancien ICON_MAP par label est supprimé
// (refonte visuelle console 2026-08, chantier icônes).
const GROUP_ICON_MAP: Record<AdminNavGroup, LucideIcon> = {
  // Créé en C1 : l'écran « Visibilité », premier groupe du menu.
  visibilite: Radar,
  // Créé le 2026-10-25 : fiches clients en tête du menu.
  clients: Building2,
  // « Planification » (ex-« Activité quotidienne ») depuis le 2026-09-28.
  main: Activity,
  // Groupe `rendez-vous` supprimé le 2026-07-29 : les appels réservés sont un
  // canal de la boîte de réception, pas une rubrique à part (cf. admin-nav.ts).
  contacts: Inbox,
  // Groupes créés le 2026-09-28 (menu rangé par fréquence d'usage).
  apporteurs: Handshake,
  recrutement: UserPlus,
  "formateurs-freelance": GraduationCap,
  imprimes: Printer,
  tunnels: Filter,
  content: Newspaper,
  content_gen: Sparkles,
  qualiopi: GraduationCap,
  finances: Wallet,
  "documents-interventions": FolderOpen,
  // Équipe : les contrats de travail, tous postes confondus.
  equipe: Users,
  societe: Building2,
  "coaching-1to1": GraduationCap,
  "image-bank": Images,
  presse: Newspaper,
  chatbot: Bot,
  // Groupe `engagement` supprimé le 2026-09-19 : sa seule entrée, la
  // newsletter, a rejoint « E-mails ».
  emails: Mail,
  // « Technique » : Ops & monitoring + Système, réunis le 2026-09-28.
  ops: Wrench,
};

/**
 * Icône de PÔLE (niveau 2) — uniquement là où une famille métier gagne à être
 * reconnaissable d'un coup d'œil.
 *
 * 🔴 Ces six pôles portaient leur pictogramme DANS leur libellé, sous forme
 * d'emoji, depuis `src/lib/admin-nav.ts` (cf. le commentaire là-bas). Deux
 * raisons de le remonter ici plutôt que de simplement le supprimer : un module
 * de `lib` ne doit pas porter de pictogramme, et la barre latérale perdrait
 * l'aide au repérage que Will avait demandée. On garde donc l'intention, on
 * change le moyen — un composant lucide, aligné sur la grille, dont la graisse
 * ne dépend pas de la police du poste.
 *
 * Les pôles des autres groupes (content_gen, documents, image-bank) n'ont
 * jamais eu de pictogramme et n'en prennent pas : ce sont des sous-rubriques
 * d'un même métier, l'en-tête de groupe porte déjà l'icône qui les distingue.
 */
const POLE_ICON_MAP: Record<string, LucideIcon> = {
  a_traiter: CircleAlert,
  dossiers: FolderOpen,
  catalogue: BookOpen,
  intervenants: Users,
  conformite: BadgeCheck,
  reglages_suivi: Cog,
};

const COLLAPSE_LS_KEY = "admin-sidebar-collapsed";
// v2 : nouveau défaut « tous les groupes fermés » (accordéon). Clé bumpée pour
// que les utilisateurs existants repartent du nouveau comportement.
const GROUPS_COLLAPSED_LS_KEY = "admin-sidebar-groups-collapsed-v2";
// Sous-accordéon par pôle du groupe « Génération de contenu » (2026-06-27).
// Le groupe content_gen est subdivisé en 6 pôles (Lancer/Suivre/Publier/Villes/
// Qualité & Coûts/Réglages) repliables indépendamment. Set sérialisé des pôles
// FERMÉS (défaut : tous fermés sauf celui de la page courante).
const CONTENT_GEN_POLES_COLLAPSED_LS_KEY = "admin-content-gen-poles-collapsed-v1";

// Réexporté depuis `badge-rollup.ts` : le type vit avec la fonction qui décide
// de la tonalité d'une bulle, pour qu'ils ne puissent pas diverger.
type BadgeTone = BadgeToneRollup;

/** Calcule initiales (max 2 lettres) à partir d'un email pour l'avatar footer. */
function initialsFromEmail(email: string | undefined): string {
  if (!email) return "·";
  const local = email.split("@")[0] ?? email;
  const letters = local.replace(/[^a-zA-Z]/g, "");
  if (letters.length >= 2) return (letters[0]! + letters[1]!).toUpperCase();
  if (letters.length === 1) return letters[0]!.toUpperCase();
  return email[0]!.toUpperCase();
}

const LIENS_STUDIO_BARRE = [
  {
    cle: "studio",
    libelle: "Studio",
    titre: "Ouvrir le Studio (nouvel onglet)",
    Icone: Clapperboard,
  },
  {
    cle: "usine",
    libelle: "Usine à contenu",
    titre: "Ouvrir l'usine à contenu du Studio (nouvel onglet)",
    Icone: Factory,
  },
  {
    cle: "calendrier",
    libelle: "Calendrier éditorial",
    titre: "Ouvrir le calendrier éditorial du Studio (nouvel onglet)",
    Icone: CalendarRange,
  },
] as const;

interface AdminSidebarNavProps {
  items: ReadonlyArray<AdminNavItem>;
  /** Permet l'override server-side du collapse initial (SSR). */
  defaultCollapsed?: boolean;
  className?: string;
  /** Compteur de jobs en échec pour le badge rouge. */
  failedJobsCount?: number;
  /** Compteur d'alertes ops (Sentry + UptimeRobot + Coolify) pour badge sur /alerts. */
  alertsCount?: number;
  /** Compteur anomalies Site Explorer high severity non résolues. */
  siteExplorerAnomaliesHighCount?: number;
  /** Compteur contacts sans réponse (needsAttention=true ET non archivé). */
  unreadContactsCount?: number;
  /**
   * Compteurs « à traiter » de la boîte de réception, par canal (2026-07-29).
   * Décision Will : le badge compte ce qu'il RESTE À FAIRE — il descend donc à
   * zéro, contrairement à un compteur de volume qu'on finit par ignorer.
   */
  inboxCounts?: { appel: number; message: number; candidature: number; podcast: number };
  /**
   * Compteurs « à traiter » de la console Qualiopi (refonte phase 1,
   * 2026-08-01) — signatures en attente, e-mails à valider, alertes non lues.
   * Même philosophie que `inboxCounts` : le badge compte ce qu'il RESTE À
   * FAIRE, il descend à zéro. Source : `compterQualiopiNav()` (SSOT partagé
   * avec la page « À traiter » — deux calculs divergeraient un jour).
   */
  qualiopiCounts?: {
    signatures: number;
    emails: number;
    alertes: number;
    relances: number;
    total: number;
  };
  /**
   * Compteur « offres d'emploi à republier » (fraîcheur Google for Jobs,
   * 2026-08-13) : offres publiées dont la date de publication effective dépasse
   * le seuil (45 j). Même philosophie « reste à faire » : descend à zéro après
   * republication (bouton « Republier » sur la fiche offre).
   */
  staleJobOffersCount?: number;
  /**
   * Rendez-vous dont le point n'est pas fait (2026-09-27) — pastille du lien
   * épinglé « Rendez-vous ». Même philosophie « reste à faire » : descend à
   * zéro. Zéro aussi pour un rôle qui ne voit pas les appels.
   */
  rendezVousAFaireCount?: number;
  /** Le rôle connecté n'ouvre pas « Rendez-vous » : le lien épinglé n'est pas proposé. */
  rendezVousFerme?: boolean;
  /** Contenus « à relire » (pastille de l'entrée « Générateur de contenus ») : rien si 0. */
  contenusARelireCount?: number;
  /**
   * Pastilles du groupe « Apporteurs d'affaires » (2026-10-05) : présentations à traiter, pièces de
   * vigilance déposées, relevés du mois à émettre. « Reste à faire », descend à zéro.
   */
  apporteursCounts?: ApporteursNavCountsProp;
  /** Pastilles du groupe « Formateurs freelance » (lot F) : « reste à faire », descend à zéro. */
  formateursCounts?: FormateursNavCountsProp;
  /** Avis « à valider » (clients, collaborateurs) : descend à zéro. */
  avisCounts?: AvisNavCountsProp;
  collaborateursCounts?: CollaborateursCountsProp;
  demandesCounts?: DemandesCountsProp;
  /** « E-mails non rangés » à traiter, déjà compté pour le rôle connecté. */
  emailsNonRangesCount?: number;
  /** Email de l'utilisateur connecté (footer profil). */
  userEmail?: string | null;
  /** Rôle de la personne connectée, écrit sous son adresse. Absent : « Administrateur ». */
  roleLibelle?: string;
  /** Href base admin (ex. /fr/<adminPrefix>) — lien profil/paramètres. */
  accountHref?: string;
  /** Server Action de déconnexion (form action, POST — évite le GET → 405). */
  logoutAction?: () => void | Promise<void>;
}

/**
 * Encre d'un badge de compteur, selon son ton.
 *
 * 🔴 2026-08-21. Les trois badges du rail portaient `text-white` en dur, quel
 * que soit leur fond. Mesuré par axe-core sur la console :
 *
 *   blanc sur « e5484d » (danger) = 3,91  < 4,5   → violation `serious`, chaque page
 *   blanc sur « f5a623 » (warn)   = 2,03  < 4,5   → latente : aucune alerte ops en base ce jour-là
 *
 * 🔑 La seconde n'était pas rouge parce qu'il n'y avait rien à afficher. Un
 * gate qui passe faute de données ne prouve rien — on corrige les deux.
 *
 * Le rouge a été assombri (« d13438 ») pour garder l'idiome « badge rouge, chiffre
 * blanc », que tout opérateur reconnaît. L'ambre, lui, ne peut PAS porter du
 * blanc : aucune nuance encore ambre ne tient 4,5:1 sous du blanc. Il prend donc
 * l'encre sombre du rail — 8,1:1.
 */
function encreDeBadge(tone: "danger" | "warn"): string {
  return tone === "danger" ? "text-white" : "text-[color:var(--color-admin-rail-on-bright)]";
}

export function AdminSidebarNav({
  items,
  defaultCollapsed = false,
  className,
  failedJobsCount = 0,
  alertsCount = 0,
  siteExplorerAnomaliesHighCount = 0,
  unreadContactsCount = 0,
  inboxCounts,
  qualiopiCounts,
  staleJobOffersCount = 0,
  rendezVousAFaireCount = 0,
  rendezVousFerme = false,
  contenusARelireCount = 0,
  apporteursCounts,
  formateursCounts,
  avisCounts,
  collaborateursCounts,
  demandesCounts,
  emailsNonRangesCount = 0,
  userEmail,
  roleLibelle = "Administrateur",
  accountHref,
  logoutAction,
}: AdminSidebarNavProps): React.ReactElement {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  // Lot L0h — le groupe « Formateurs freelance » n'existe qu'allumé.
  const avecFormateursFreelance = items.some((it) => it.group === "formateurs-freelance");
  // Accordéon : tous les groupes FERMÉS par défaut (un groupe présent dans le
  // Set = fermé), SAUF celui contenant la page courante (ouvert d'emblée — évite
  // un flash SSR→client). Se déploie/replie ensuite au clic sur l'onglet.
  const [collapsedGroups, setCollapsedGroups] = useState<Set<AdminNavGroup>>(() => {
    const s = new Set<AdminNavGroup>(ordreDesGroupesNav(items));
    const activeHref = findActiveNavHref(items, pathname);
    const hit = items.find((it) => it.href === activeHref);
    if (hit) s.delete(hit.group);
    return s;
  });
  // Sous-accordéon des pôles content_gen : tous fermés par défaut SAUF le pôle
  // contenant la page courante (évite un flash + ne masque jamais le lien actif).
  const [collapsedPoles, setCollapsedPoles] = useState<Set<string>>(() => {
    const s = new Set<string>(ALL_POLE_KEYS);
    const activeHref = findActiveNavHref(items, pathname);
    const hit = items.find((it) => it.href === activeHref);
    if (hit?.subGroup) s.delete(hit.subGroup);
    return s;
  });
  const [search, setSearch] = useState("");
  // Mobile : sidebar masquée par défaut (translate-x-full), ouverte via hamburger.
  const [mobileOpen, setMobileOpen] = useState(false);

  // Restore depuis localStorage (microtask defer pour set-state-in-effect)
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const c = window.localStorage.getItem(COLLAPSE_LS_KEY);
        if (c === "1") setCollapsed(true);
        const g = window.localStorage.getItem(GROUPS_COLLAPSED_LS_KEY);
        if (g) setCollapsedGroups(new Set(JSON.parse(g) as AdminNavGroup[]));
        const p = window.localStorage.getItem(CONTENT_GEN_POLES_COLLAPSED_LS_KEY);
        if (p) setCollapsedPoles(new Set(JSON.parse(p) as string[]));
      } catch {
        // localStorage non disponible : ignore.
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Ferme automatiquement la sidebar mobile après navigation.
  // Pattern microtask pour éviter le lint set-state-in-effect (render cascade).
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setMobileOpen(false);
    });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  // Raccourci Cmd+B / Ctrl+B
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "b") {
        e.preventDefault();
        setCollapsed((c) => {
          const next = !c;
          try {
            window.localStorage.setItem(COLLAPSE_LS_KEY, next ? "1" : "0");
          } catch {
            /* ignore */
          }
          return next;
        });
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      const next = !c;
      try {
        window.localStorage.setItem(COLLAPSE_LS_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  // Accordéon « une seule section ouverte à la fois » : ouvrir un onglet ferme
  // tous les autres ; recliquer l'onglet déjà ouvert referme tout.
  const toggleGroup = (g: AdminNavGroup) => {
    setCollapsedGroups((prev) => {
      const wasOpen = !prev.has(g);
      const next = new Set<AdminNavGroup>(ordreDesGroupesNav(items)); // tout fermé
      if (!wasOpen) next.delete(g); // était fermé → ouvre g exclusivement
      try {
        window.localStorage.setItem(GROUPS_COLLAPSED_LS_KEY, JSON.stringify(Array.from(next)));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  // Pliage d'un pôle content_gen — indépendant (plusieurs pôles peuvent rester
  // ouverts en même temps, contrairement à l'accordéon mono-section des groupes).
  const togglePole = (pole: string) => {
    setCollapsedPoles((prev) => {
      const next = new Set(prev);
      if (next.has(pole)) next.delete(pole);
      else next.add(pole);
      try {
        window.localStorage.setItem(
          CONTENT_GEN_POLES_COLLAPSED_LS_KEY,
          JSON.stringify(Array.from(next)),
        );
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const filtered = useMemo(() => {
    if (!search.trim()) return items;
    const q = search.trim().toLowerCase();
    return items.filter((it) => it.label.toLowerCase().includes(q));
  }, [items, search]);

  // Groupe contenant la route active → toujours déplié (le lien actif ne doit
  // jamais être masqué par un groupe que l'utilisateur a replié).
  // Href actif par matching de préfixe (cf. findActiveHref) — pilote à la fois
  // le surlignage de l'item et l'ouverture du groupe parent.
  const activeHref = useMemo<string | null>(
    () => findActiveNavHref(items, pathname),
    [items, pathname],
  );
  const activeGroup = useMemo<AdminNavGroup | null>(() => {
    const hit = items.find((it) => it.href === activeHref);
    return hit ? hit.group : null;
  }, [items, activeHref]);
  // Pôle (content_gen OU qualiopi) contenant la page courante (null si l'item
  // actif n'appartient à aucun pôle).
  const activePole = useMemo<string | null>(() => {
    const hit = items.find((it) => it.href === activeHref);
    return hit?.subGroup ?? null;
  }, [items, activeHref]);

  // Auto-ouvre le pôle contenant la page courante (au montage + à chaque
  // navigation), tout en laissant l'utilisateur le replier librement ensuite.
  useEffect(() => {
    if (!activePole) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setCollapsedPoles((prev) => {
        if (!prev.has(activePole)) return prev; // déjà ouvert → no-op
        const next = new Set(prev);
        next.delete(activePole);
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [activePole]);

  // Auto-ouvre le groupe contenant la page courante (au montage + à chaque
  // navigation), MAIS laisse l'utilisateur le replier librement ensuite (l'effet
  // ne se redéclenche qu'au changement de groupe actif). Sans cela, forcer
  // l'ouverture en rendu rendait le toggle de l'onglet actif inopérant.
  // Microtask defer pour éviter le lint set-state-in-effect.
  useEffect(() => {
    if (!activeGroup) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setCollapsedGroups((prev) => {
        // Mono-section : ouvre le groupe actif et ferme tous les autres.
        // No-op si déjà dans cet état exact (évite un render inutile).
        const ordre = ordreDesGroupesNav(
          avecFormateursFreelance ? [{ group: "formateurs-freelance" }] : [],
        );
        if (prev.size === ordre.length - 1 && !prev.has(activeGroup)) {
          return prev;
        }
        const next = new Set<AdminNavGroup>(ordre);
        next.delete(activeGroup);
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [activeGroup, avecFormateursFreelance]);

  // Badge éventuel pour un item donné (tone + count), sinon null.
  //
  // 🔴 `rollup` — 2026-09-06. Deux items de cette barre ne comptent pas ce
  // qu'ils portent, mais ce que leurs FRÈRES portent. « À traiter » affiche
  // `qualiopiCounts.total`, c'est-à-dire `signatures + emails + alertes +
  // relances + sessions` ; « Tout » (boîte de réception) affiche la somme des
  // quatre catégories. Les additionner à leurs frères dans la bulle d'un
  // en-tête replié comptait donc les mêmes choses deux fois (cf. `badgeRollup`).
  //
  // Le savoir ne peut PAS se déduire du `href` au moment de la somme : c'est
  // ici, là où le chiffre est construit, qu'on sait s'il agrège. D'où
  // l'étiquette portée par le badge — `role: "total"` pour l'agrégat,
  // `role: "part"` pour chaque frère qu'il englobe, partageant la même `key`.
  //
  // ⚠️ Un badge SANS `rollup` s'additionne toujours. Le drapeau n'éteint que ce
  // qui est démontré redondant : sans cette réserve, on éteindrait des badges
  // légitimes qui ressemblent à des parties sans en être.
  const badgeFor = (
    href: string,
  ): {
    count: number;
    tone: BadgeTone;
    label: string;
    rollup?: { key: string; role: "total" | "part" };
  } | null => {
    if (failedJobsCount > 0 && href.includes("/content-gen/jobs")) {
      return { count: failedJobsCount, tone: "danger", label: "jobs en échec" };
    }
    if (alertsCount > 0 && href.includes("/alerts")) {
      return { count: alertsCount, tone: "warn", label: "alertes ops" };
    }
    if (siteExplorerAnomaliesHighCount > 0 && href.includes("/site-explorer")) {
      return {
        count: siteExplorerAnomaliesHighCount,
        tone: "danger",
        label: "anomalies critiques",
      };
    }
    // ── Boîte de réception (2026-07-29) ──────────────────────────────────
    // Ordre important : les tests d'égalité EXACTE passent avant le
    // `includes("/contacts/messages")` historique, sinon « Tout » (/contacts)
    // capterait aussi les sous-routes.
    if (inboxCounts) {
      const base = accountHref ?? "";
      const exact = (suffix: string): boolean => href === `${base}${suffix}`;
      const total =
        inboxCounts.appel + inboxCounts.message + inboxCounts.candidature + inboxCounts.podcast;
      if (exact("/contacts") && total > 0) {
        return {
          count: total,
          tone: "danger",
          label: "entrées à traiter",
          rollup: { key: "inbox", role: "total" },
        };
      }
      if (exact("/contacts/appels") && inboxCounts.appel > 0) {
        return {
          count: inboxCounts.appel,
          tone: "danger",
          label: "appels à compléter",
          rollup: { key: "inbox", role: "part" },
        };
      }
      if (exact("/contacts/messages") && inboxCounts.message > 0) {
        return {
          count: inboxCounts.message,
          tone: "danger",
          label: "messages sans réponse",
          rollup: { key: "inbox", role: "part" },
        };
      }
      if (exact("/contacts/candidatures") && inboxCounts.candidature > 0) {
        return {
          count: inboxCounts.candidature,
          tone: "danger",
          label: "candidatures à traiter",
          rollup: { key: "inbox", role: "part" },
        };
      }
      if (exact("/podcast") && inboxCounts.podcast > 0) {
        return {
          count: inboxCounts.podcast,
          tone: "warn",
          label: "demandes de podcast",
          rollup: { key: "inbox", role: "part" },
        };
      }
    }
    if (unreadContactsCount > 0 && href.includes("/contacts/messages")) {
      return { count: unreadContactsCount, tone: "danger", label: "contacts sans réponse" };
    }
    // ── Offres d'emploi à republier (fraîcheur Google for Jobs, 2026-08-13) ──
    // Égalité EXACTE : la pastille vit sur l'onglet « Offres d'emploi », pas
    // sur ses sous-routes (/new, /[id]).
    if (staleJobOffersCount > 0 && href === `${accountHref ?? ""}/offres-emploi`) {
      return { count: staleJobOffersCount, tone: "warn", label: "offres à republier" };
    }
    // ── Apporteurs d'affaires (2026-10-05) ───────────────────────────────
    const apporteurs = badgeApporteurs(href, accountHref ?? "", apporteursCounts);
    if (apporteurs) return apporteurs;
    // ── Formateurs freelance (lot F) ─────────────────────────────────────
    const formateurs = badgeFormateurs(href, accountHref ?? "", formateursCounts);
    if (formateurs) return formateurs;
    // ── Avis à valider ───────────────────────────────────────────────────
    const avis = badgeAvis(href, accountHref ?? "", avisCounts);
    if (avis) return avis;
    const collaborateurs = badgeCollaborateurs(href, accountHref ?? "", collaborateursCounts);
    if (collaborateurs) return collaborateurs;
    const demandes = badgeDemandes(href, accountHref ?? "", demandesCounts);
    if (demandes) return demandes;
    const nonRanges = badgeEmailsNonRanges(href, accountHref ?? "", emailsNonRangesCount);
    if (nonRanges) return nonRanges;
    // ── Console Qualiopi (refonte phase 1, 2026-08-01) ───────────────────
    // Égalité EXACTE (même précaution que la boîte de réception) : sans elle,
    // « À traiter » capterait /qualiopi/a-traiter/* et « Alertes » capterait
    // les sous-routes.
    if (qualiopiCounts) {
      const base = accountHref ?? "";
      if (href === `${base}/qualiopi/a-traiter` && qualiopiCounts.total > 0) {
        return {
          count: qualiopiCounts.total,
          tone: "danger",
          label: "actions en attente",
          rollup: { key: "qualiopi", role: "total" },
        };
      }
      if (href === `${base}/qualiopi/emails` && qualiopiCounts.emails > 0) {
        return {
          count: qualiopiCounts.emails,
          tone: "danger",
          label: "e-mails à valider",
          rollup: { key: "qualiopi", role: "part" },
        };
      }
      if (href === `${base}/qualiopi/alertes` && qualiopiCounts.alertes > 0) {
        return {
          count: qualiopiCounts.alertes,
          tone: "warn",
          label: "alertes non lues",
          rollup: { key: "qualiopi", role: "part" },
        };
      }
      // Recouvrement : une facture échue attend un clic. Ton « danger » comme
      // les e-mails à valider — c'est de la trésorerie qui ne rentre pas.
      if (href === `${base}/qualiopi/facturation` && qualiopiCounts.relances > 0) {
        return {
          count: qualiopiCounts.relances,
          tone: "danger",
          label: "relances à envoyer",
          rollup: { key: "qualiopi", role: "part" },
        };
      }
    }
    return null;
  };

  // Niveau hiérarchique d'un item dérivé de la profondeur d'URL relative au
  // base admin : `/base` ou `/base/x` → 0 (sous-onglet), `/base/x/y` → 1
  // (sous-sous-onglet), `/base/x/y/z` → 2. Pilote l'indentation à droite.
  const adminBase = accountHref ?? "";
  const itemLevel = (href: string): number => {
    const rel = adminBase && href.startsWith(adminBase) ? href.slice(adminBase.length) : href;
    const segs = rel.split("/").filter(Boolean).length;
    return Math.min(Math.max(segs - 1, 0), 2);
  };

  const searchActive = search.trim().length > 0;

  // Somme des compteurs d'une liste d'items — la « bulle » d'un en-tête REPLIÉ.
  //
  // Demande Will 2026-08-01 : « lorsqu'un onglet n'est pas déployé, on puisse
  // voir aussi le nombre de nouvelles choses ». Un en-tête fermé ne doit pas
  // CACHER le travail en attente : le total remonte, comme une boîte mail dont
  // le dossier replié affiche son nombre de non-lus. Remplace l'ancien point
  // de 7 px (qui disait « il y a quelque chose » sans dire combien).
  // Tonalité : danger dès qu'UN item est danger, warn sinon.
  // 🔴 2026-09-06 — ce n'est PLUS une somme. « À traiter » et « Tout » agrègent
  // déjà leurs frères ; les additionner comptait les alertes deux fois (bulle
  // observée à 71 pour 36 + 35, soit `2 × alertes + le reste`). La règle et sa
  // réserve vivent dans `badge-rollup.ts`, éprouvables sans rendre la barre.
  const badgeRollup = (
    list: ReadonlyArray<AdminNavItem>,
  ): { count: number; tone: BadgeTone } | null => {
    const badges = [];
    for (const it of list) {
      const b = badgeFor(it.href);
      if (b) badges.push(b);
    }
    return agregerBadges(badges);
  };

  const initials = initialsFromEmail(userEmail ?? undefined);

  // Rendu d'un onglet (niveaux 2 & 3) — factorisé pour servir au rendu à plat
  // (groupes standard) ET sous les pôles content_gen.
  const renderItem = (item: AdminNavItem): React.ReactElement => {
    const Icon = navIcon(item.icon);
    const active = item.href === activeHref;
    const badge = badgeFor(item.href);
    // `navLevel` prime sur la déduction par URL : une catégorie de Messages
    // vit sur une route sœur (`/contacts/presse`, `/podcast`) dont la
    // profondeur ne dit pas qu'elle est une fille.
    // Un lien EXTERNE porte une URL absolue : `itemLevel()` y compterait les
    // segments de l'URL (`https:`, le domaine, le chemin) et le décalerait de
    // deux crans, comme s'il était imbriqué. Il vit au ras de son pôle.
    const level = collapsed || item.external === true ? 0 : (item.navLevel ?? itemLevel(item.href));
    // Outil externe : nouvel onglet, et `rel="noopener"` — sans lui, la page
    // ouverte peut réécrire l'onglet d'origine via `window.opener`.
    const iconSize = level >= 1 ? 14 : 16;
    return (
      <li key={item.href}>
        <HoverPrefetchLink
          href={item.href}
          {...(item.external === true ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          {...(active ? { "aria-current": "page" } : {})}
          title={
            item.external === true
              ? `${item.label} — s'ouvre dans un nouvel onglet`
              : collapsed
                ? item.label
                : undefined
          }
          style={
            !collapsed && level > 0
              ? { paddingLeft: `calc(var(--space-admin-3) + ${level * 13}px)` }
              : undefined
          }
          className={cn(
            "group relative flex items-center",
            "rounded-[var(--radius-admin-md)]",
            "transition-[background-color,color] duration-[var(--duration-admin-fast)] ease-[var(--easing-admin)]",
            collapsed
              ? "justify-center px-0 py-[var(--space-admin-3)]"
              : "gap-[var(--space-admin-4)] px-[var(--space-admin-3)] py-[var(--space-admin-2)]",
            "min-h-[30px] font-medium",
            level >= 2
              ? "text-[length:var(--text-admin-sm)]"
              : "text-[length:var(--text-admin-md)]",
            active
              ? "bg-[color:var(--color-admin-rail-active-bg)] font-medium text-[color:var(--color-admin-rail-active-fg)]"
              : level >= 1
                ? "text-[color:var(--color-admin-rail-fg-muted)] hover:bg-[color:var(--color-admin-rail-hover)] hover:text-[color:var(--color-admin-rail-fg)]"
                : "text-[color:var(--color-admin-rail-fg-soft)] hover:bg-[color:var(--color-admin-rail-hover)] hover:text-[color:var(--color-admin-rail-fg)]",
          )}
        >
          {/* Barre d'accent à gauche (lien actif) — recouvre la ligne-guide */}
          {active ? (
            <span
              aria-hidden="true"
              className="absolute top-1/2 left-[-1px] h-[16px] w-[2px] -translate-y-1/2 rounded-full bg-[color:var(--color-admin-rail-accent)]"
            />
          ) : null}
          <span className="relative shrink-0">
            <Icon
              size={iconSize}
              aria-hidden="true"
              className={cn(
                "transition-colors",
                active
                  ? "text-[color:var(--color-admin-rail-accent)]"
                  : "text-[color:var(--color-admin-rail-fg-muted)] group-hover:text-[color:var(--color-admin-rail-fg)]",
              )}
            />
            {/* Mode réduit : point d'alerte sur l'icône (pas de badge plein) */}
            {collapsed && badge ? (
              <span
                aria-hidden="true"
                className="absolute -top-[2px] -right-[2px] h-[7px] w-[7px] rounded-full ring-2 ring-[color:var(--color-admin-rail-bg)]"
                style={{
                  backgroundColor:
                    badge.tone === "danger"
                      ? "var(--color-admin-rail-badge-danger)"
                      : "var(--color-admin-rail-badge-warn)",
                }}
              />
            ) : null}
          </span>
          {!collapsed ? (
            <>
              <span className="truncate">{item.label}</span>
              {badge ? (
                <span
                  className={cn(
                    "ml-auto rounded-full px-[6px] py-[1px]",
                    "text-[10px] font-bold tabular-nums",
                    encreDeBadge(badge.tone),
                  )}
                  style={{
                    backgroundColor:
                      badge.tone === "danger"
                        ? "var(--color-admin-rail-badge-danger)"
                        : "var(--color-admin-rail-badge-warn)",
                  }}
                  aria-label={`${badge.count} ${badge.label}`}
                >
                  {badge.count > 99 ? "99+" : badge.count}
                </span>
              ) : null}
            </>
          ) : null}
        </HoverPrefetchLink>
      </li>
    );
  };

  return (
    <>
      {/* Bouton hamburger — visible uniquement mobile (< lg) */}
      <button
        type="button"
        onClick={() => setMobileOpen((o) => !o)}
        aria-label={mobileOpen ? "Fermer la navigation" : "Ouvrir la navigation"}
        aria-expanded={mobileOpen}
        aria-controls="admin-sidebar-mobile"
        className={cn(
          "fixed top-[var(--space-admin-4)] left-[var(--space-admin-4)] z-[var(--z-admin-sticky)]",
          "flex items-center justify-center",
          "rounded-[var(--radius-admin-md)] p-[var(--space-admin-2)]",
          "border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)]",
          "text-[color:var(--color-admin-fg-muted)] shadow-[var(--shadow-admin-2)]",
          "hover:bg-[color:var(--color-admin-surface-hover)]",
          "min-h-[var(--target-admin-min-mobile)] min-w-[var(--target-admin-min-mobile)]",
          "lg:hidden",
        )}
      >
        {mobileOpen ? <X size={18} /> : <Menu size={18} />}
      </button>

      {/* Overlay mobile (backdrop) */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-[calc(var(--z-admin-sticky)-1)] bg-black/50 backdrop-blur-[1px] lg:hidden"
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        id="admin-sidebar-mobile"
        aria-label="Navigation admin"
        className={cn(
          "admin-rail flex flex-col",
          "border-r border-[color:var(--color-admin-rail-border)]",
          "bg-[color:var(--color-admin-rail-bg)] text-[color:var(--color-admin-rail-fg)]",
          // Desktop : épinglé sous la topbar, hauteur = viewport − topbar.
          "sticky top-[var(--admin-topbar-h)] h-[calc(100svh-var(--admin-topbar-h))]",
          "transition-[width,transform,visibility] duration-[var(--duration-admin-base)] ease-[var(--easing-admin)]",
          // Largeur alignée style SOS Expat 2026-07-08 : 320px ouverte / 80px repliée.
          collapsed ? "w-[80px]" : "w-[320px]",
          // Mobile : overlay plein écran via translate-x (CLS=0, pas de reflow).
          "max-lg:fixed max-lg:top-0 max-lg:left-0 max-lg:z-[var(--z-admin-sticky)] max-lg:h-svh max-lg:w-[320px]",
          // Fermé sur mobile : invisible, donc hors du parcours clavier et des lecteurs d'écran.
          mobileOpen ? "max-lg:translate-x-0" : "max-lg:invisible max-lg:-translate-x-full",
          className,
        )}
      >
        {/* ── Header de marque ─────────────────────────────────────────── */}
        <div
          className={cn(
            "flex shrink-0 items-center gap-[var(--space-admin-4)]",
            "border-b border-[color:var(--color-admin-rail-border)]",
            "px-[var(--space-admin-5)] py-[var(--space-admin-5)]",
            collapsed && "justify-center px-0",
          )}
        >
          <Link
            href={accountHref ?? "#"}
            aria-label="Tableau de bord Axion-IA.com"
            className={cn(
              "flex items-center gap-[var(--space-admin-4)] rounded-[var(--radius-admin-md)]",
              "transition-opacity hover:opacity-90",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex h-[30px] w-[30px] shrink-0 items-center justify-center",
                "rounded-[var(--radius-admin-md)] bg-[color:var(--color-admin-rail-accent)]",
                "text-[length:var(--text-admin-base)] font-bold",
                "text-[color:var(--color-admin-rail-on-bright)]",
                "shadow-[var(--shadow-admin-2)]",
              )}
            >
              A
            </span>
            {!collapsed ? (
              <span className="flex flex-col leading-none">
                {/* 14 px (`--text-admin-md`), comme la marque « Axion CRM Pro »
                    de l'autre console — alignement demandé par Will le
                    2026-08-26. Elle pesait 16 px ici. */}
                <span className="text-[length:var(--text-admin-md)] font-bold tracking-tight text-[color:var(--color-admin-rail-fg)]">
                  Axion-IA.com
                </span>
                <span className="mt-[3px] text-[length:var(--text-admin-xs)] font-medium tracking-wide text-[color:var(--color-admin-rail-fg-muted)] uppercase">
                  Console admin
                </span>
              </span>
            ) : null}
          </Link>
          {!collapsed ? (
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label="Réduire la sidebar"
              aria-pressed={collapsed}
              title="Réduire (Cmd/Ctrl+B)"
              className={cn(
                "ml-auto flex shrink-0 items-center justify-center",
                "rounded-[var(--radius-admin-md)] p-[var(--space-admin-2)]",
                "text-[color:var(--color-admin-rail-fg-muted)]",
                "transition-colors hover:bg-[color:var(--color-admin-rail-hover)] hover:text-[color:var(--color-admin-rail-fg)]",
                "min-h-[var(--target-admin-min-desktop)] min-w-[var(--target-admin-min-desktop)] pointer-coarse:min-h-11 pointer-coarse:min-w-11",
              )}
            >
              <PanelLeftClose size={16} />
            </button>
          ) : null}
        </div>

        {/* ── Recherche / bouton étendre (mode réduit) ─────────────────── */}
        <div
          className={cn(
            "shrink-0 px-[var(--space-admin-5)] pt-[var(--space-admin-5)] pb-[var(--space-admin-3)]",
            collapsed && "flex justify-center px-0",
          )}
        >
          {!collapsed ? (
            <div className="relative">
              <Search
                size={14}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-[var(--space-admin-4)] -translate-y-1/2 text-[color:var(--color-admin-rail-fg-muted)]"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrer la navigation…"
                aria-label="Filtrer la navigation admin"
                className={cn(
                  "w-full rounded-[var(--radius-admin-md)]",
                  "border border-[color:var(--color-admin-rail-border)] bg-[color:var(--color-admin-rail-bg-elevated)]",
                  "py-[var(--space-admin-3)] pr-[var(--space-admin-4)] pl-[calc(var(--space-admin-4)+18px)]",
                  "text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-rail-fg)]",
                  "placeholder:text-[color:var(--color-admin-rail-fg-muted)]",
                  "transition-colors focus:border-[color:var(--color-admin-rail-accent)] focus:outline-none",
                )}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label="Étendre la sidebar"
              aria-pressed={collapsed}
              title="Étendre (Cmd/Ctrl+B)"
              className={cn(
                "flex items-center justify-center",
                "rounded-[var(--radius-admin-md)] p-[var(--space-admin-3)]",
                "text-[color:var(--color-admin-rail-fg-muted)]",
                "transition-colors hover:bg-[color:var(--color-admin-rail-hover)] hover:text-[color:var(--color-admin-rail-fg)]",
                "min-h-[var(--target-admin-min-desktop)] min-w-[var(--target-admin-min-desktop)] pointer-coarse:min-h-11 pointer-coarse:min-w-11",
              )}
            >
              <PanelLeft size={16} />
            </button>
          )}
        </div>

        {/* ── Navigation (zone scrollable) ─────────────────────────────── */}
        <nav
          aria-label="Sections admin"
          className="flex-1 overflow-x-hidden overflow-y-auto px-[var(--space-admin-4)] pb-[var(--space-admin-4)]"
        >
          {/* Générateur de contenus : épinglé TOUT EN HAUT, hors groupes, toujours visible
              (groupes repliés compris). Fond terracotta de la charte, texte blanc (≥ 5:1). */}
          <Link
            href={`${accountHref ?? ""}${ADMIN_ENTREE_GENERATEUR.href}`}
            title="Ouvrir le générateur de contenus"
            aria-label={collapsed ? ADMIN_ENTREE_GENERATEUR.label : undefined}
            {...(activeHref === `${accountHref ?? ""}${ADMIN_ENTREE_GENERATEUR.href}`
              ? { "aria-current": "page" as const }
              : {})}
            className={cn(
              "mb-[var(--space-admin-3)] flex items-center gap-[var(--space-admin-4)]",
              "rounded-[var(--radius-admin-md)] px-[var(--space-admin-3)] py-[var(--space-admin-3)]",
              "bg-[color:var(--color-terracotta)] text-white",
              "ring-1 ring-[color:var(--color-terracotta-deep)]",
              "transition-colors hover:bg-[color:var(--color-terracotta-deep)]",
              activeHref === `${accountHref ?? ""}${ADMIN_ENTREE_GENERATEUR.href}` &&
                "ring-2 ring-white",
              collapsed && "justify-center",
            )}
          >
            <Rocket className="h-[18px] w-[18px] shrink-0" aria-hidden />
            {!collapsed && (
              <span className="flex-1 text-sm font-semibold">{ADMIN_ENTREE_GENERATEUR.label}</span>
            )}
            {contenusARelireCount > 0 ? (
              <span
                className="rounded-full bg-white px-[6px] py-[1px] text-[10px] font-bold text-[color:var(--color-terracotta-deep)] tabular-nums"
                aria-label={`${contenusARelireCount} contenus à relire`}
              >
                {contenusARelireCount > 99 ? "99+" : contenusARelireCount}
              </span>
            ) : null}
          </Link>

          {/* ── « Aujourd'hui » : les postes de travail quotidiens ──────────
              Ordre du 2026-09-28 (menu rangé par fréquence d'usage, demande
              Will) : qui j'appelle (Rendez-vous), où je suis libre (Agenda), à
              qui je dois répondre (À traiter), ce que je publie (Console
              éditoriale), puis la prospection, qui ouvre une autre application.
              Les rubriques, elles, suivent en dessous. */}
          {!collapsed ? (
            <p
              className={cn(
                "px-[var(--space-admin-3)] pb-[var(--space-admin-2)]",
                "text-[10px] font-semibold tracking-wider uppercase",
                "text-[color:var(--color-admin-rail-fg-muted)]",
              )}
            >
              Aujourd&apos;hui
            </p>
          ) : null}
          {/* Studio (AX-1, 2026-12) : trois liens sortants, nouvel onglet, en tête. */}
          {!collapsed ? (
            <p
              className={cn(
                "px-[var(--space-admin-3)] pb-[var(--space-admin-2)]",
                "text-[10px] font-semibold tracking-wider uppercase",
                "text-[color:var(--color-admin-rail-fg-muted)]",
              )}
            >
              Studio
            </p>
          ) : null}
          {LIENS_STUDIO_BARRE.map(({ cle, libelle, titre, Icone }) => (
            <a
              key={cle}
              href={ADMIN_LIENS_STUDIO[cle]}
              target="_blank"
              rel="noopener noreferrer"
              title={titre}
              aria-label={collapsed ? `${libelle} (nouvel onglet)` : undefined}
              className={cn(
                "mb-[var(--space-admin-3)] flex items-center gap-[var(--space-admin-4)]",
                "rounded-[var(--radius-admin-md)] px-[var(--space-admin-3)] py-[var(--space-admin-3)]",
                "text-[color:var(--color-admin-rail-text)] ring-1 ring-[color:var(--color-admin-rail-border)]",
                "transition-opacity hover:opacity-80",
                collapsed && "justify-center",
              )}
            >
              <Icone className="h-[18px] w-[18px] shrink-0 opacity-80" aria-hidden />
              {!collapsed && (
                <>
                  <span className="flex-1 text-sm font-medium">{libelle}</span>
                  <span aria-hidden className="text-sm opacity-60">
                    ↗
                  </span>
                </>
              )}
            </a>
          ))}

          {/* Commandes (2026-12-14) : outil de travail rangé avec les liens Studio, mais
              page INTERNE (même onglet) : elle se surligne quand elle est la page active. */}
          <Link
            href={`${accountHref ?? ""}${ADMIN_LIENS_EPINGLES.commandes}`}
            title="Ouvrir la liste des commandes Claude Code"
            aria-label={collapsed ? "Commandes" : undefined}
            {...(activeHref === `${accountHref ?? ""}${ADMIN_LIENS_EPINGLES.commandes}`
              ? { "aria-current": "page" as const }
              : {})}
            className={cn(
              "mb-[var(--space-admin-3)] flex items-center gap-[var(--space-admin-4)]",
              "rounded-[var(--radius-admin-md)] px-[var(--space-admin-3)] py-[var(--space-admin-3)]",
              "text-[color:var(--color-admin-rail-text)] ring-1 ring-[color:var(--color-admin-rail-border)]",
              "transition-opacity hover:opacity-80",
              activeHref === `${accountHref ?? ""}${ADMIN_LIENS_EPINGLES.commandes}` &&
                "bg-[color:var(--color-admin-rail-active-bg)]",
              collapsed && "justify-center",
            )}
          >
            <WandSparkles className="h-[18px] w-[18px] shrink-0 opacity-80" aria-hidden />
            {!collapsed && <span className="flex-1 text-sm font-medium">Commandes</span>}
          </Link>

          {/* Backlinks (2026-12-25) : sorti du groupe « Visibilité » pour rester à vue. */}
          <Link
            href={`${accountHref ?? ""}${ADMIN_LIENS_EPINGLES.backlinks}`}
            title="Ouvrir les backlinks"
            aria-label={collapsed ? "Backlinks" : undefined}
            {...(activeHref === `${accountHref ?? ""}${ADMIN_LIENS_EPINGLES.backlinks}`
              ? { "aria-current": "page" as const }
              : {})}
            className={cn(
              "mb-[var(--space-admin-3)] flex items-center gap-[var(--space-admin-4)]",
              "rounded-[var(--radius-admin-md)] px-[var(--space-admin-3)] py-[var(--space-admin-3)]",
              "text-[color:var(--color-admin-rail-text)] ring-1 ring-[color:var(--color-admin-rail-border)]",
              "transition-opacity hover:opacity-80",
              activeHref === `${accountHref ?? ""}${ADMIN_LIENS_EPINGLES.backlinks}` &&
                "bg-[color:var(--color-admin-rail-active-bg)]",
              collapsed && "justify-center",
            )}
          >
            <Link2 className="h-[18px] w-[18px] shrink-0 opacity-80" aria-hidden />
            {!collapsed && <span className="flex-1 text-sm font-medium">Backlinks</span>}
          </Link>

          {/* Rendez-vous — épinglé le 2026-09-27, en TÊTE depuis le 2026-09-28.
              L'Agenda dit « où suis-je libre ? » ; cet écran dit « qui
              j'appelle, et comment je le rejoins ? » : une carte par appel à
              venir, avec le bouton de visio. */}
          {rendezVousFerme ? null : (
            <Link
              href={`${accountHref ?? ""}${ADMIN_LIENS_EPINGLES.rendezVous}`}
              title="Ouvrir les rendez-vous à venir"
              className={cn(
                "mb-[var(--space-admin-3)] flex items-center gap-[var(--space-admin-4)]",
                "rounded-[var(--radius-admin-md)] px-[var(--space-admin-3)] py-[var(--space-admin-3)]",
                "text-[color:var(--color-admin-rail-text)] ring-1 ring-[color:var(--color-admin-rail-border)]",
                "transition-opacity hover:opacity-80",
                collapsed && "justify-center",
              )}
            >
              <CalendarClock className="h-[18px] w-[18px] shrink-0 opacity-80" aria-hidden />
              {!collapsed && <span className="flex-1 text-sm font-medium">Rendez-vous</span>}
              {rendezVousAFaireCount > 0 ? (
                <span
                  className={cn(
                    "rounded-full px-[6px] py-[1px] text-[10px] font-bold tabular-nums",
                    encreDeBadge("warn"),
                  )}
                  style={{ backgroundColor: "var(--color-admin-rail-badge-warn)" }}
                  aria-label={`${rendezVousAFaireCount} rendez-vous attendent leur point`}
                >
                  {rendezVousAFaireCount > 99 ? "99+" : rendezVousAFaireCount}
                </span>
              ) : null}
            </Link>
          )}

          {/* Agenda — épinglé le 2026-08-26 (sous la console éditoriale à l'époque ; demande Will du
              2026-08-26), et pour la même raison que les deux liens au-dessus :
              c'est un écran qu'on consulte avant de répondre à quelqu'un, pas
              une rubrique qu'on visite.

              Il ne fait doublon avec aucun onglet existant. « Appels réservés »
              répond à « qui a réservé ? » — une liste de réservations Calendly
              lues en base. L'Agenda répond à « où suis-je libre ? », en
              fusionnant ces réservations avec l'agenda Google : les rendez-vous
              personnels et ceux de l'iPhone, que la base ne connaît pas. */}
          <Link
            href={`${accountHref ?? ""}${ADMIN_LIENS_EPINGLES.agenda}`}
            title="Ouvrir l'agenda"
            className={cn(
              "mb-[var(--space-admin-3)] flex items-center gap-[var(--space-admin-4)]",
              "rounded-[var(--radius-admin-md)] px-[var(--space-admin-3)] py-[var(--space-admin-3)]",
              "text-[color:var(--color-admin-rail-text)] ring-1 ring-[color:var(--color-admin-rail-border)]",
              "transition-opacity hover:opacity-80",
              collapsed && "justify-center",
            )}
          >
            <CalendarDays className="h-[18px] w-[18px] shrink-0 opacity-80" aria-hidden />
            {!collapsed && <span className="flex-1 text-sm font-medium">Agenda</span>}
          </Link>

          {/* À traiter (contacts) — épinglé le 2026-09-28 : les messages sans
              réponse, le plus ancien en tête. C'est la question du matin ; son
              entrée de menu porte `epingle` et n'est donc plus répétée dans
              « Contacts & demandes ». */}
          <Link
            href={`${accountHref ?? ""}${ADMIN_LIENS_EPINGLES.aTraiter}`}
            title="Ouvrir les messages à traiter"
            className={cn(
              "mb-[var(--space-admin-3)] flex items-center gap-[var(--space-admin-4)]",
              "rounded-[var(--radius-admin-md)] px-[var(--space-admin-3)] py-[var(--space-admin-3)]",
              "text-[color:var(--color-admin-rail-text)] ring-1 ring-[color:var(--color-admin-rail-border)]",
              "transition-opacity hover:opacity-80",
              collapsed && "justify-center",
            )}
          >
            <ListOrdered className="h-[18px] w-[18px] shrink-0 opacity-80" aria-hidden />
            {!collapsed && <span className="flex-1 text-sm font-medium">À traiter</span>}
          </Link>

          {/* Accès direct à Axion CRM Pro — outil de prospection dédié (appli séparée,
              ouverte dans un nouvel onglet). La prospection se pilote là-bas. */}
          <a
            href="https://app.axion-crm-pro.com"
            target="_blank"
            rel="noopener noreferrer"
            title="Ouvrir Axion CRM Pro (outil de prospection)"
            className={cn(
              "mb-[var(--space-admin-3)] flex items-center gap-[var(--space-admin-4)]",
              "rounded-[var(--radius-admin-md)] px-[var(--space-admin-3)] py-[var(--space-admin-3)]",
              "text-[color:var(--color-admin-rail-text)] ring-1 ring-[color:var(--color-admin-rail-border)]",
              "transition-opacity hover:opacity-80",
              collapsed && "justify-center",
            )}
          >
            <ScanSearch className="h-[18px] w-[18px] shrink-0 opacity-80" aria-hidden />
            {!collapsed && (
              <>
                <span className="flex-1 text-sm font-medium">Prospection</span>
                <span aria-hidden className="text-sm opacity-60">
                  ↗
                </span>
              </>
            )}
          </a>

          {ordreDesGroupesNav(filtered).map((g, gi) => {
            // Exclut les items `parent != null` : atteignables par URL/palette
            // mais volontairement masqués de la sidebar (placeholders non livrés).
            // Exclut aussi les entrées ÉPINGLÉES (`epingle`) : elles sont déjà
            // rendues dans le bloc « Aujourd'hui » au-dessus.
            const groupItems = filtered.filter(
              (it) => it.group === g && it.parent == null && it.epingle !== true,
            );
            if (groupItems.length === 0) return null;
            // Les groupes déclarés dans GROUP_POLE_ORDER (« Génération de
            // contenu », « Formation / Qualiopi ») sont rendus en sous-pôles
            // (accordéon) — hors mode réduit et hors recherche.
            const poleOrder = GROUP_POLE_ORDER[g];
            const poleLabels = GROUP_POLE_LABELS[g];
            const renderAsPoles = poleOrder != null && !collapsed && !searchActive;
            const GroupIcon = GROUP_ICON_MAP[g] ?? FolderOpen;
            // Accordéon : fermé par défaut. N'agit qu'en mode étendu et hors
            // recherche. Le groupe actif est auto-ouvert par effet (cf. plus
            // haut) mais reste librement repliable — d'où PAS d'override ici.
            const groupClosed = !collapsed && !searchActive && collapsedGroups.has(g);
            const containsActive = activeGroup === g;
            // Bulle-somme du groupe FERMÉ (Will 2026-08-01) : l'ancien point de
            // 7 px disait « il y a quelque chose » sans dire COMBIEN.
            const closedBadge = groupClosed ? badgeRollup(groupItems) : null;
            return (
              <div
                key={g}
                className={cn(
                  "pb-[var(--space-admin-2)]",
                  // En mode réduit, divider fin entre groupes (pas de label).
                  collapsed &&
                    gi > 0 &&
                    "mt-[var(--space-admin-3)] border-t border-[color:var(--color-admin-rail-border)] pt-[var(--space-admin-3)]",
                )}
              >
                {/* ── Onglet principal (niveau 1) — toggle accordéon ── */}
                {!collapsed ? (
                  <button
                    type="button"
                    onClick={() => toggleGroup(g)}
                    aria-expanded={!groupClosed}
                    className={cn(
                      "group/main flex w-full items-center gap-[var(--space-admin-4)]",
                      "rounded-[var(--radius-admin-md)] px-[var(--space-admin-3)] py-[var(--space-admin-3)]",
                      // Typographie alignée sur la barre latérale d'Axion CRM Pro
                      // (demande Will du 2026-08-26) : 10 px, demi-gras, majuscules,
                      // interlettrage élargi. Les deux consoles partagent déjà Inter
                      // et la même taille de lien de nav (14 px / 500) ; l'en-tête de
                      // groupe était le principal écart — il pesait 16 px ici contre
                      // 10 px là-bas, et se lisait comme un titre plutôt que comme un
                      // intercalaire. `min-h-[36px]` est conservé : la cible tactile
                      // ne suit pas la taille du texte (WCAG 2.2 §2.5.8).
                      "min-h-[36px] text-[10px] font-semibold tracking-wider uppercase",
                      // Onglet principal en TERRACOTTA (demande Will) — distingue
                      // nettement les onglets principaux des sous-onglets ivoire.
                      "text-[color:var(--color-admin-rail-accent)]",
                      "transition-colors hover:bg-[color:var(--color-admin-rail-hover)]",
                      // Section ouverte / contenant la page active : fond teinté.
                      containsActive && "bg-[color:var(--color-admin-rail-active-bg)]",
                    )}
                  >
                    {/* 14 px et non 18 : à côté d'un libellé passé de 16 à 10 px,
                        une icône de 18 px écraserait le texte au lieu de
                        l'accompagner. Le CRM Pro, lui, n'a qu'un chevron de 12 px
                        sur ses en-têtes de section. */}
                    <GroupIcon
                      size={14}
                      aria-hidden="true"
                      className="shrink-0 text-[color:var(--color-admin-rail-accent)]"
                    />
                    <span className="truncate text-left">{ADMIN_NAV_GROUP_LABELS[g]}</span>
                    <span className="ml-auto flex shrink-0 items-center gap-[var(--space-admin-2)]">
                      {/* Bulle-somme si onglet fermé contenant des badges */}
                      {closedBadge ? (
                        <span
                          className={cn(
                            "rounded-full px-[6px] py-[1px] text-[10px] font-bold tabular-nums",
                            encreDeBadge(closedBadge.tone),
                          )}
                          style={{
                            backgroundColor:
                              closedBadge.tone === "danger"
                                ? "var(--color-admin-rail-badge-danger)"
                                : "var(--color-admin-rail-badge-warn)",
                          }}
                          aria-label={`${libelleElementsATraiter(closedBadge.count)} dans cet onglet`}
                        >
                          {closedBadge.count > 99 ? "99+" : closedBadge.count}
                        </span>
                      ) : null}
                      <ChevronRight
                        size={15}
                        aria-hidden="true"
                        className={cn(
                          "text-[color:var(--color-admin-rail-fg-muted)]",
                          "transition-transform duration-[var(--duration-admin-fast)]",
                          !groupClosed && "rotate-90",
                        )}
                      />
                    </span>
                  </button>
                ) : null}

                {/* ── Sous-onglets — pôles (content_gen) ou liste plate ── */}
                {!groupClosed ? (
                  renderAsPoles ? (
                    // Génération de contenu : sous-accordéon par pôle. Chaque
                    // pôle (Lancer/Suivre/…) est un en-tête repliable au-dessus
                    // de ses onglets. La page courante ouvre son pôle d'office.
                    <div className="mt-[2px] ml-[calc(var(--space-admin-3)+9px)] flex flex-col gap-[var(--space-admin-2)] border-l border-[color:var(--color-admin-rail-border)] pl-[var(--space-admin-2)]">
                      {(poleOrder ?? []).map((pole) => {
                        const poleItems = groupItems.filter((it) => it.subGroup === pole);
                        if (poleItems.length === 0) return null;
                        // 🔴 Bug signalé par Will (2026-08-01) : « certains
                        // onglets, une fois déployés, ne se referment plus ».
                        // Cause : `&& activePole !== pole` forçait ouvert le
                        // pôle de la page courante — le clic de fermeture était
                        // ENREGISTRÉ dans collapsedPoles mais ignoré au rendu.
                        // L'auto-ouverture à la navigation est déjà assurée par
                        // l'effet sur [activePole] plus haut : cette condition
                        // était une ceinture redondante qui cassait le toggle.
                        const poleClosed = collapsedPoles.has(pole);
                        return (
                          <div key={pole}>
                            <button
                              type="button"
                              onClick={() => togglePole(pole)}
                              aria-expanded={!poleClosed}
                              className={cn(
                                "flex w-full items-center gap-[var(--space-admin-3)]",
                                "rounded-[var(--radius-admin-md)] px-[var(--space-admin-3)] py-[var(--space-admin-2)]",
                                "min-h-[28px] text-[length:var(--text-admin-xs)] font-bold tracking-wide uppercase",
                                "text-[color:var(--color-admin-rail-fg-soft)]",
                                "transition-colors hover:bg-[color:var(--color-admin-rail-hover)] hover:text-[color:var(--color-admin-rail-fg)]",
                              )}
                            >
                              {(() => {
                                const PoleIcon = POLE_ICON_MAP[pole];
                                return PoleIcon ? (
                                  <PoleIcon
                                    size={13}
                                    aria-hidden="true"
                                    className="shrink-0 opacity-80"
                                  />
                                ) : null;
                              })()}
                              <span className="truncate">{poleLabels?.[pole] ?? pole}</span>
                              <span className="ml-auto flex shrink-0 items-center gap-[var(--space-admin-2)]">
                                {/* Bulle-somme sur pôle REPLIÉ (Will 2026-08-01) :
                                    fermé, il ne doit pas cacher son en-attente. */}
                                {(() => {
                                  const b = poleClosed ? badgeRollup(poleItems) : null;
                                  return b ? (
                                    <span
                                      className={cn(
                                        "rounded-full px-[6px] py-[1px] text-[10px] font-bold tabular-nums",
                                        encreDeBadge(b.tone),
                                      )}
                                      style={{
                                        backgroundColor:
                                          b.tone === "danger"
                                            ? "var(--color-admin-rail-badge-danger)"
                                            : "var(--color-admin-rail-badge-warn)",
                                      }}
                                      aria-label={`${libelleElementsATraiter(b.count)} dans cette section`}
                                    >
                                      {b.count > 99 ? "99+" : b.count}
                                    </span>
                                  ) : null;
                                })()}
                                <ChevronRight
                                  size={14}
                                  aria-hidden="true"
                                  className={cn(
                                    "shrink-0 text-[color:var(--color-admin-rail-fg-muted)]",
                                    "transition-transform duration-[var(--duration-admin-fast)]",
                                    !poleClosed && "rotate-90",
                                  )}
                                />
                              </span>
                            </button>
                            {!poleClosed ? (
                              <ul className="mt-[2px] flex flex-col gap-[2px]">
                                {poleItems.map(renderItem)}
                              </ul>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <ul
                      className={cn(
                        "flex flex-col gap-[2px]",
                        !collapsed &&
                          "mt-[2px] ml-[calc(var(--space-admin-3)+9px)] border-l border-[color:var(--color-admin-rail-border)] pl-[var(--space-admin-3)]",
                      )}
                    >
                      {groupItems.map(renderItem)}
                    </ul>
                  )
                ) : null}
              </div>
            );
          })}
          {/* Aucun résultat de recherche */}
          {!collapsed && filtered.length === 0 ? (
            <p className="px-[var(--space-admin-3)] py-[var(--space-admin-4)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-rail-fg-muted)]">
              Aucune section pour « {search} ».
            </p>
          ) : null}
        </nav>

        {/* ── Footer profil ────────────────────────────────────────────── */}
        {userEmail ? (
          <div
            className={cn(
              "shrink-0 border-t border-[color:var(--color-admin-rail-border)]",
              "bg-[color:var(--color-admin-rail-bg-elevated)]",
              "px-[var(--space-admin-4)] py-[var(--space-admin-4)]",
            )}
          >
            <div
              className={cn(
                "flex items-center gap-[var(--space-admin-4)]",
                collapsed && "justify-center",
              )}
            >
              <Link
                href={accountHref ?? "#"}
                title={collapsed ? userEmail : "Mon compte"}
                aria-label={`Mon compte — ${userEmail}`}
                className={cn(
                  "flex min-w-0 items-center gap-[var(--space-admin-4)] rounded-[var(--radius-admin-md)]",
                  "transition-colors hover:bg-[color:var(--color-admin-rail-hover)]",
                  collapsed ? "p-[2px]" : "flex-1 p-[var(--space-admin-2)]",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-full",
                    "bg-[color:var(--color-admin-rail-avatar-bg)]",
                    "text-[10px] font-bold",
                    "text-[color:var(--color-admin-rail-on-bright)]",
                  )}
                >
                  {initials}
                </span>
                {!collapsed ? (
                  <span className="flex min-w-0 flex-col leading-tight">
                    <span className="truncate text-[length:var(--text-admin-sm)] font-medium text-[color:var(--color-admin-rail-fg)]">
                      {userEmail}
                    </span>
                    <span className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-rail-fg-muted)]">
                      {roleLibelle}
                    </span>
                  </span>
                ) : null}
              </Link>
              {!collapsed && logoutAction ? (
                <form
                  action={logoutAction}
                  onSubmit={effacerTousLesBrouillons}
                  className="shrink-0"
                >
                  <button
                    type="submit"
                    aria-label="Se déconnecter"
                    title="Se déconnecter"
                    className={cn(
                      "flex items-center justify-center",
                      "rounded-[var(--radius-admin-md)] p-[var(--space-admin-2)]",
                      "text-[color:var(--color-admin-rail-fg-muted)]",
                      "transition-colors hover:bg-[color:var(--color-admin-rail-hover)] hover:text-[color:var(--color-admin-rail-badge-danger)]",
                      "min-h-[var(--target-admin-min-desktop)] min-w-[var(--target-admin-min-desktop)] pointer-coarse:min-h-11 pointer-coarse:min-w-11",
                    )}
                  >
                    <LogOut size={16} />
                  </button>
                </form>
              ) : null}
            </div>
          </div>
        ) : null}
      </aside>
    </>
  );
}
