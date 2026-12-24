// Refonte admin mai 2026 — PR 7 (ADR 0028 IMPLEMENTATION-PLAN.md § PR 7).
//
// Settings index V2 — AdminPageShell + AdminPageHeader + AdminCard.

import Link from "next/link";
import { AdminPageShell, AdminPageHeader, AdminCard } from "@/components/admin/ui";

const SECTIONS: ReadonlyArray<{ href: string; label: string; description: string }> = [
  {
    href: "providers",
    label: "Fournisseurs d'IA",
    description: "Activation, modèles, plafonds de dépense, limites d'appels",
  },
  {
    href: "batches",
    label: "Lots quotidiens",
    description: "Taille des lots quotidiens, parallélisme, nouvelles tentatives",
  },
  {
    href: "policies",
    label: "Règles de publication",
    description:
      "Articles déjà écrits, plagiat, conservation des articles secondaires, actualités publiées seules",
  },
  {
    href: "banned-phrases",
    label: "Phrases interdites",
    description: "Ajouter ou retirer les phrases à signaler ou à bloquer",
  },
  {
    href: "llms-txt",
    label: "llms.txt",
    description: "Édition manuelle du fichier servi à la racine",
  },
  {
    href: "coverage-distribution",
    label: "Distribution 5 types",
    description: "Créer et modifier les profils, somme 100 %",
  },
  {
    href: "audience-mix",
    label: "Répartition des publics",
    description: "Matrice taille INSEE × organisation, somme 100 %",
  },
  {
    href: "search-intent-distribution",
    label: "Intentions de recherche",
    description: "5 intentions, somme 100 %",
  },
  {
    href: "quality-loop",
    label: "Boucle qualité",
    description: "Marche ou arrêt, seuils et budget mensuel",
  },
  {
    href: "benefit-gate",
    label: "Contrôle du bénéfice et profils (v2)",
    description: "Un gain concret exigé, relecture par une IA et profils de qualité",
  },
  {
    href: "qa-policies",
    label: "Questions et réponses",
    description: "Pages créées automatiquement, nombre de mots minimal, seuil de clics",
  },
  {
    href: "kill-switch",
    label: "Arrêt d'urgence",
    description: "Arrêter toutes les générations en un clic",
  },
  {
    href: "seed-initial",
    label: "Amorçage (références et modèles)",
    // 🔴 CES DEUX ÉCRANS ANNONÇAIENT DES CHIFFRES DIFFÉRENTS pour le même bouton :
    // « 130 facts et 6 presets » ici, « 290 facts et 8 presets » sur la page.
    // Aucun des deux n'était calculé — le seed retourne le vrai compte APRÈS
    // exécution, et c'est le seul chiffre qu'on puisse écrire sans mentir.
    description: "Charge les informations de référence et les modèles de campagne (1 clic)",
  },
  {
    href: "kb-ingest",
    label: "Ingestion base de connaissances",
    description: "Importer du contenu externe (URL ou sitemap) dans la base de connaissances",
  },
];

interface Props {
  adminPrefix: string;
}

export function SettingsIndexV2({ adminPrefix }: Props): React.ReactElement {
  const base = `/fr/${adminPrefix}/content-gen/settings`;
  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Réglages de la génération de contenu"
        description="Tous les réglages sont modifiables ici et enregistrés en base."
      />
      <AdminCard>
        <ul className="admin-quick-actions">
          {SECTIONS.map((s) => (
            <li key={s.href}>
              <Link href={`${base}/${s.href}`}>
                <strong>{s.label}</strong>
                <span className="admin-meta"> — {s.description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </AdminCard>
    </AdminPageShell>
  );
}
