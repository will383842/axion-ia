"use client";
// use-client: useRouter + form submit pour navigation filtres URL params.

import { useRouter, usePathname } from "next/navigation";
import { useState } from "react";
import { UNIFIED_TYPE_LABELS } from "@/features/admin-submissions/type-labels";

// Refonte « Boîte de réception » 2026-07-29 — filtre « Catégorie ».
//
// Il expose `details.unifiedType`, le type fin réel (13 valeurs, cf.
// UNIFIED_TYPE_LABELS).
//
// 🔴 Le sélecteur « Type » qui le précédait a été RETIRÉ le 2026-09-19. Il
//    portait l'enum de la TABLE (`SubmissionType`, 5 valeurs), où partenariat,
//    presse, recrutement, speaker, investisseur, support et « autre » sont tous
//    écrasés en « contact » : deux filtres côte à côte pour la même question,
//    dont l'un répondait faux — « Contact générique » mélangeait sept
//    catégories que « Catégorie » distingue. Le paramètre `?type=` reste
//    compris par le serveur : un lien ancien qui le porte filtre encore.
//
// Les deux groupes reprennent la structure du formulaire public : projet IA
// d'un côté, autres demandes de l'autre.
const CLIENT_UNIFIED_TYPES = [
  "journee_ia",
  "audit",
  "implementation",
  "formation",
  "un_a_un",
  "devis",
  // Tunnel publicitaire (2026-08-12) : ces leads arrivent avec un gain estimé
  // et un diagnostic complet. Sans entrée de filtre, ils restaient noyés
  // parmi les messages de contact ordinaires.
  "simulateur_roi",
  "support_client",
  "rappel",
] as const;
const AUTRE_UNIFIED_TYPES = [
  "partenariat",
  "presse",
  "recrutement",
  "speaker",
  "investisseur",
  "autre",
] as const;

/**
 * Statuts retirés des choix, encore portés par d'anciens liens (`?status=new`). La liste reste
 * filtrée : le menu le dit, sans les proposer, au lieu d'afficher « Tous » à tort.
 */
const ANCIENS_STATUTS: Readonly<Record<string, string>> = {
  new: "Nouveau (ancien lien)",
  in_progress: "En cours (ancien lien)",
};

interface FiltersProps {
  initial: Record<string, string | undefined>;
  /**
   * Masque le sélecteur « Catégorie » sur les vues déjà verrouillées sur un
   * sous-ensemble de types (onglets Clients / Presse / …) : le filtre y serait
   * inopérant, `forcedTypes` étant prioritaire côté serveur. Afficher un
   * contrôle sans effet est pire que ne pas l'afficher.
   */
  hideCategory?: boolean;
  /** Même règle pour « Statut » : masqué sur la vue « À traiter », qui l'impose. */
  hideStatut?: boolean;
  /** « Plus de filtres » déplié d'office : calculé par le serveur (un filtre replié agit). */
  plusOuvert?: boolean;
}

export function SubmissionFilters({
  initial,
  hideCategory = false,
  hideStatut = false,
  plusOuvert = false,
}: FiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState({
    unifiedType: initial.unifiedType ?? "all",
    status: initial.status ?? "all",
    locale: initial.locale ?? "all",
    search: initial.search ?? "",
    dateFrom: initial.dateFrom ?? "",
    dateTo: initial.dateTo ?? "",
    includeArchived: initial.includeArchived ?? "false",
    // Corbeille (2026-07-10) — passthrough caché : conserve l'onglet Corbeille
    // (deleted=true) quand on applique un filtre depuis cette vue.
    deleted: initial.deleted ?? "false",
    // Liste apporteurs : conserve l'onglet « Étape » quand on applique un filtre.
    etape: initial.etape ?? "",
  });

  const ancienStatut = ANCIENS_STATUTS[initial.status ?? ""];

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(state)) {
      // `unifiedType` n'a aucun effet sur les vues à types forcés : ne pas le
      // pousser dans l'URL évite un paramètre trompeur dans la barre d'adresse.
      if (k === "unifiedType" && hideCategory) continue;
      if (v && v !== "all" && v !== "false" && v !== "") params.set(k, v);
    }
    router.push(`${pathname}?${params.toString()}`);
  }

  function handleReset() {
    router.push(pathname);
  }

  return (
    <form onSubmit={handleSubmit} className="admin-card admin-filters">
      <div className="admin-filters-grid">
        <div className="admin-field">
          <label htmlFor="search" className="admin-label">
            Recherche (email, nom, société)
          </label>
          <input
            id="search"
            type="text"
            value={state.search}
            onChange={(e) => setState({ ...state, search: e.target.value })}
            className="admin-input"
            placeholder="Min 2 caractères"
            minLength={2}
          />
        </div>

        {hideStatut ? null : (
          <div className="admin-field">
            <label htmlFor="status" className="admin-label">
              Statut
            </label>
            {/* Valeurs lues par `lireFiltreStatut` (serveur), qui les traduit. */}
            <select
              id="status"
              value={state.status}
              onChange={(e) => setState({ ...state, status: e.target.value })}
              className="admin-input"
            >
              <option value="all">Tous</option>
              <option value="unanswered">À traiter</option>
              <option value="answered">Répondu</option>
              <option value="failed">Échec d&apos;envoi</option>
              <option value="processed">Traité</option>
              <option value="archived">Archivé</option>
              {ancienStatut ? (
                <option value={initial.status} hidden>
                  {ancienStatut}
                </option>
              ) : null}
            </select>
          </div>
        )}
      </div>
      <details open={plusOuvert}>
        <summary className="admin-label cursor-pointer">Plus de filtres</summary>
        <div className="admin-filters-grid">
          {hideCategory ? null : (
            <div className="admin-field">
              <label htmlFor="unifiedType" className="admin-label">
                Catégorie
              </label>
              <select
                id="unifiedType"
                value={state.unifiedType}
                onChange={(e) => setState({ ...state, unifiedType: e.target.value })}
                className="admin-input"
              >
                <option value="all">Toutes</option>
                <optgroup label="Projet IA">
                  {CLIENT_UNIFIED_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {UNIFIED_TYPE_LABELS[t]}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Autres demandes">
                  {AUTRE_UNIFIED_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {UNIFIED_TYPE_LABELS[t]}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
          )}

          <div className="admin-field">
            <label htmlFor="locale" className="admin-label">
              Langue
            </label>
            <select
              id="locale"
              value={state.locale}
              onChange={(e) => setState({ ...state, locale: e.target.value })}
              className="admin-input"
            >
              <option value="all">Toutes</option>
              <option value="fr">FR</option>
              <option value="en">EN</option>
            </select>
          </div>

          <div className="admin-field">
            <label htmlFor="dateFrom" className="admin-label">
              Date début
            </label>
            <input
              id="dateFrom"
              type="date"
              value={state.dateFrom}
              onChange={(e) => setState({ ...state, dateFrom: e.target.value })}
              className="admin-input"
            />
          </div>

          <div className="admin-field">
            <label htmlFor="dateTo" className="admin-label">
              Date fin
            </label>
            <input
              id="dateTo"
              type="date"
              value={state.dateTo}
              onChange={(e) => setState({ ...state, dateTo: e.target.value })}
              className="admin-input"
            />
          </div>

          {/* Toggle archivés retiré 2026-07-10 : remplacé par les onglets
            Actifs / Archivés / Corbeille de SubmissionsV2. `includeArchived`
            reste en state comme passthrough caché (préserve l'onglet Archivés
            quand on applique un filtre). */}
        </div>
      </details>
      <div className="admin-filters-actions">
        <button type="submit" className="admin-button-ghost">
          Appliquer
        </button>
        <button type="button" onClick={handleReset} className="admin-button-secondary">
          Réinitialiser
        </button>
      </div>
    </form>
  );
}
