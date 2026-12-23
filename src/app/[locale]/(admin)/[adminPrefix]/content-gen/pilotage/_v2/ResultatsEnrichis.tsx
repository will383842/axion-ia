// Onglet « Google », section « Résultats enrichis » (P-mesure-2) : affichages et clics par type
// d'apparence, jour par jour. Composant serveur, SVG côté serveur, +0 Ko de JavaScript.
// `null` = indisponible, jamais « 0 ».
import { AdminCard, AdminEmptyState, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { AdminCourbe } from "@/components/admin/ui/charts";
import type { TypeEnrichi, VueApparences } from "@/server/seo-pilotage/lecture-unique/apparences";

const nombre = (n: number | null): string =>
  n === null ? "—" : new Intl.NumberFormat("fr-FR").format(n);
const jourFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Jours définitifs en ligne pleine ; jours provisoires à part, raccordés au dernier définitif. */
function seriesCourbe(jours: TypeEnrichi["jours"]) {
  const definitifs = {
    nom: "Affichages",
    valeurs: jours.map((j) => (j.provisoire ? Number.NaN : j.impressions)),
  };
  if (!jours.some((j) => j.provisoire)) return [definitifs];
  const provisoires = {
    nom: "Provisoire",
    valeurs: jours.map((j, i) =>
      j.provisoire || jours[i + 1]?.provisoire ? j.impressions : Number.NaN,
    ),
  };
  return [definitifs, provisoires];
}

/** Codes `searchAppearance` de la Search Console, en clair. */
const APPARENCES: Readonly<Record<string, string>> = {
  AMP_BLUE_LINK: "Résultat AMP",
  AMP_TOP_STORIES: "Actualités à la une (AMP)",
  EDU_Q_AND_A: "Questions et réponses éducatives",
  EVENT: "Événements",
  FAQ_RICH_RESULT: "Questions fréquentes",
  JOB_DETAILS: "Détail d'offre d'emploi",
  JOB_LISTING: "Liste d'offres d'emploi",
  LEARNING_VIDEOS: "Vidéos éducatives",
  MATH_SOLVERS: "Résolveurs de maths",
  MERCHANT_LISTINGS: "Fiches marchandes",
  ORGANIC_SHOPPING: "Achats (résultats naturels)",
  PAGE_EXPERIENCE: "Bonne expérience sur la page",
  PRACTICE_PROBLEMS: "Exercices",
  PRODUCT_SNIPPETS: "Extraits de produit",
  RECIPE_FEATURE: "Recettes (galerie)",
  RECIPE_RICH_SNIPPET: "Recettes (extrait)",
  REVIEW_SNIPPET: "Avis et étoiles",
  SEARCH_APPEARANCE_ANDROID_APP: "Application Android",
  SITE_NAVIGATION: "Liens de navigation du site",
  SUBSCRIBED_CONTENT: "Contenu réservé aux abonnés",
  TPF_FAQ: "Questions fréquentes (format enrichi)",
  TPF_HOWTO: "Marche à suivre (format enrichi)",
  TPF_QA: "Questions et réponses (format enrichi)",
  TRANSLATED_RESULT: "Résultat traduit par Google",
  VIDEO: "Vidéo",
  WEBLITE: "Version allégée",
};

export const libelleApparence = (code: string): string =>
  APPARENCES[code] ?? `Autre affichage (${code.toLowerCase().replaceAll("_", " ")})`;

/** Nombre de types tracés en courbe (les plus affichés). */
const COURBES_MAX = 4;

export function ResultatsEnrichis({ donnees }: { readonly donnees: VueApparences | null }) {
  if (donnees === null) {
    return (
      <AdminCard>
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          <strong>Indisponible</strong> pour l&apos;instant : l&apos;historique n&apos;a pas pu être
          lu (ce n&apos;est pas un zéro).
        </p>
      </AdminCard>
    );
  }
  const colonnes: AdminTableColumn<TypeEnrichi>[] = [
    {
      key: "t",
      header: "Type",
      cell: (l) => <span className="break-words">{libelleApparence(l.type)}</span>,
    },
    { key: "i", header: "Affichages (28 j)", align: "right", cell: (l) => nombre(l.impressions28) },
    { key: "c", header: "Clics (28 j)", align: "right", cell: (l) => nombre(l.clics28) },
    {
      key: "r",
      header: "Par jour (28 j avant)",
      align: "right",
      cell: (l) => nombre(l.reference28),
    },
    {
      key: "m",
      header: "Par jour (3 derniers j)",
      align: "right",
      cell: (l) => nombre(l.moyenne3),
    },
  ];
  return (
    <AdminCard>
      <div className="space-y-4">
        <p className="admin-meta-block">
          Types d&apos;affichage que Google déclare pour la recherche web. Dernier jour définitif :{" "}
          {donnees.dernierJour ? jourFr(donnees.dernierJour) : "aucun"}. Les jours plus récents sont
          provisoires.
        </p>
        <AdminTable
          columns={colonnes}
          rows={[...donnees.types]}
          getRowId={(l) => l.type}
          emptyState={
            <AdminEmptyState
              title="Pas encore d'historique"
              description="Le premier relevé quotidien n'a encore rien archivé."
            />
          }
        />
        {donnees.types.slice(0, COURBES_MAX).map((t) => (
          <AdminCourbe
            key={t.type}
            titre={`${libelleApparence(t.type)} : affichages par jour`}
            series={seriesCourbe(t.jours)}
            etiquettes={t.jours.map((j) => jourFr(j.jour).slice(0, 5))}
            vide="Aucune donnée par jour."
          />
        ))}
      </div>
    </AdminCard>
  );
}
