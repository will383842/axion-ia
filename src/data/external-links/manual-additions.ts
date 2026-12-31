/**
 * EXTERNAL LINKS — Ajouts manuels (file-based)
 *
 * Ce fichier reçoit les liens ajoutés via l'admin console
 * `/content-gen/external-links → bouton "Ajouter un lien manuel"`.
 *
 * Versionné git : chaque ajout admin requiert un commit Will manuel post-ajout.
 *
 * Cf. _AUDIT/EXTERNAL-LINKS-2026-05-22/PHASE-0-RACCORDEMENT.md §2.3
 */

import type { ExternalLink } from "./types";

/**
 * Adresses officielles des repères de droit (`content-gen/chaine/roles/reperes-droit.ts`) : connues du
 * contrôle « lien hors catalogue ». `pending_verify` : jamais proposées d'office à un article.
 */
const repereOfficiel = (
  id: string,
  url: string,
  title: string,
  organization: string,
  category: "gov_eu" | "official_doc",
): ExternalLink => ({
  id,
  url,
  title,
  organization,
  category,
  scope: "international",
  verticales: [],
  topics: [],
  language: "fr",
  authority: 5,
  verifiedAt: "2026-12-31",
  lastCheckedAt: "2026-12-31",
  status: "pending_verify",
  isCompetitor: false,
  paywall: false,
  indexable: true,
  isHttps: true,
  usageCount: 0,
});

export const LINKS_MANUAL_ADDITIONS: ReadonlyArray<ExternalLink> = [
  repereOfficiel(
    "manuel-eurlex-2026-1744",
    "https://eur-lex.europa.eu/eli/reg/2026/1744/oj",
    "Règlement (UE) 2026/1744",
    "Journal officiel de l'Union européenne",
    "gov_eu",
  ),
  repereOfficiel(
    "manuel-eurlex-2024-1689",
    "https://eur-lex.europa.eu/eli/reg/2024/1689/oj",
    "Règlement (UE) 2024/1689",
    "Journal officiel de l'Union européenne",
    "gov_eu",
  ),
  repereOfficiel(
    "manuel-iso-9001",
    "https://www.iso.org/standard/9001",
    "ISO 9001",
    "Organisation internationale de normalisation",
    "official_doc",
  ),
];
