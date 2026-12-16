// Refonte admin mai 2026 — barrel export primitives admin (cloisonné).
//
// IMPORTANT (cloisonnement strict — gate isolation-check) :
//   Ce dossier `src/components/admin/ui/**` ne doit JAMAIS être importé
//   hors de :
//   - src/app/[locale]/(admin)/[adminPrefix]/**
//   - src/components/admin/**
//
//   Les primitives publiques restent dans `src/components/ui/**`
//   (extensibles uniquement, jamais modifiées).
//
// PR 1 — mitigations §3.6 + §3.7 :
//   - AdminSessionExpiryWarning, AdminConflictDialog
//
// PR 2 — primitives batch 1 (layout + présentation) :
//   - AdminPageShell, AdminPageHeader, AdminToolbar, AdminCard
//
// PR 3 — primitives batch 2 (données + états) :
//   - AdminTable + AdminTableColumn (types)
//   - AdminFormField, AdminFormSection
//   - AdminEmptyState, AdminLoadingState, AdminErrorState
//
// PR 4 — primitives batch 3 (interaction + UX) :
//   - AdminBadge + AdminStatusBadge
//   - AdminBreadcrumbs (+ AdminBreadcrumbItem)
//   - AdminTabs (+ AdminTabItem)
//   - AdminConfirmDialog (refait : 2-step destructive)
//   - AdminStatCard
//   - AdminPagination
//   - AdminSubmitButton (promu)
//   - AdminBulkActions

export { AdminSessionExpiryWarning } from "./AdminSessionExpiryWarning";
export { AdminConflictDialog } from "./AdminConflictDialog";
export { AdminPageShell } from "./AdminPageShell";
export { AdminPageHeader } from "./AdminPageHeader";
export { AdminToolbar } from "./AdminToolbar";
export { AdminCard } from "./AdminCard";
export { AdminTable } from "./AdminTable";
export type { AdminTableColumn } from "./AdminTable";
export { AdminFormField, AdminFormSection } from "./AdminFormField";
export { AdminEmptyState } from "./AdminEmptyState";
export { AdminLoadingState } from "./AdminLoadingState";
export { AdminErrorState } from "./AdminErrorState";
export { AdminBadge, AdminStatusBadge } from "./AdminBadge";
export { AdminFeu } from "./AdminFeu";
export type { AdminFeuEtat } from "./AdminFeu";
export { AdminEtatBooleen } from "./AdminEtatBooleen";
export { AdminBreadcrumbs } from "./AdminBreadcrumbs";
export type { AdminBreadcrumbItem } from "./AdminBreadcrumbs";
// 🔴 2026-08-25, cahier D7-2 — CE RÉ-EXPORT DÉSIGNAIT LA MAUVAISE JUMELLE.
//
// `AdminTabs.tsx` existait à DEUX emplacements. Celui d'ici (`ui/AdminTabs.tsx`)
// n'avait AUCUN appelant, n'était pas testé, et surtout ne portait AUCUN rôle
// ARIA — ni `role="tablist"`, ni `role="tab"`, ni `aria-selected`, ni
// `aria-controls`. L'autre (`admin/AdminTabs.tsx`) les porte tous les cinq, a
// deux appelants réels dont les layouts rendent bien le `tabpanel` annoncé, et
// porte son propre test.
//
// Le piège n'était pas la duplication : c'était que le chemin le plus NATUREL —
// ce barrel — menait à la moins bonne des deux. Un
// `import { AdminTabs } from "@/components/admin/ui"` aurait rendu des onglets
// qu'un lecteur d'écran ne peut pas annoncer, en silence.
//
// La jumelle muette est supprimée (0 appelant). ⚠️ Sa seule capacité propre —
// une prop `disabled` — n'est PAS reportée : elle n'avait aucun consommateur, et
// l'ajouter serait introduire une fonctionnalité que personne n'a demandée. Dit
// ici pour que ce soit une décision, pas un oubli.
export { AdminTabs } from "../AdminTabs";
export type { AdminTabItem } from "../AdminTabs";
export { AdminConfirmDialog } from "./AdminConfirmDialog";
export { AdminStatCard } from "./AdminStatCard";
export { AdminPagination } from "./AdminPagination";
export { AdminSubmitButton } from "./AdminSubmitButton";
// Refonte UI 2026-08-01 (couche 2) — bouton unifié. Compose les mêmes classes
// `.admin-*` que les 566 usages écrits à la main : les deux écritures rendent
// à l'identique, la migration des pages peut être progressive.
export { AdminButton } from "./AdminButton";
export type { AdminButtonProps } from "./AdminButton";
export { AdminBulkActions } from "./AdminBulkActions";

// PR 5 — sidebar v2 + topbar + user menu + notifications
export { AdminSidebarNav } from "./AdminSidebarNav";
export { AdminTopbar } from "./AdminTopbar";
export { AdminUserMenu } from "./AdminUserMenu";
export { AdminNotificationsDropdown } from "./AdminNotificationsDropdown";
export type { AdminNotificationItem } from "./AdminNotificationsDropdown";

// PR 6 — helper consumer migrations pages main
export { AdminFilterTabs } from "./AdminFilterTabs";
export type { AdminFilterTabOption } from "./AdminFilterTabs";

// PR 12 — polish UX (additive only, opt-in par les V2)
//
// 🔴 2026-09-09 — SIX PRIMITIVES SUPPRIMÉES, ÉCRITES POUR DES ÉCRANS QUI NE SONT
// JAMAIS VENUS. `AdminKeyboardHint`, `AdminFilterChip`, `AdminAutosaveIndicator`,
// `AdminInlineEdit`, `AdminShortcutListener`, `AdminUndoToast` : livrées en mai
// 2026, **zéro appelant** pendant quatre mois, et une seule portait un test.
// Elles restent dans l'historique git, récupérables en une commande — mais du
// code que personne n'appelle n'est pas gratuit : il se relit, il se migre, il
// se compte dans les cliquets, et il donne l'illusion d'une bibliothèque plus
// riche qu'elle ne l'est.
//
// ⚠️ `AdminConflictDialog` est GARDÉE, et ce n'est pas un oubli. Les six
// ci-dessus étaient des enjolivures ; celle-là protège d'une PERTE DE DONNÉES
// silencieuse (même fiche ouverte dans deux onglets, dernier write gagne). La
// supprimer se décide en sachant si le cas se produit — c'est une question à
// Will, pas une lecture de code.
export { AdminFormDirtyGuard } from "./AdminFormDirtyGuard";

// Sprint correctif SP-01 — error UI inline formulaires
export { AdminFormError } from "./AdminFormError";

// Socle « dossier » (D0, PLAN-DESIGN-CLIENTS) — blocs colorés et aperçu d'e-mail.
export { AdminBloc } from "./AdminBloc";
export type { AdminBlocTeinte } from "./AdminBloc";
export { AdminApercuEmail } from "./AdminApercuEmail";
