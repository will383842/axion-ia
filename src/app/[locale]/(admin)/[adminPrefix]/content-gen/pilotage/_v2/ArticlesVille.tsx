/** P-dc-5 : relevé des articles « mot-clé + ville ». Composant serveur, lecture seule, aucun JavaScript. */
import type { ReleveArticlesVille, Etat } from "@/server/seo-pilotage/articles-ville/releve";
import { AdminTable } from "@/components/admin/ui";

const ETATS: Readonly<Record<Etat, string>> = {
  publie_indexable: "Publié, indexable",
  publie_noindex: "Publié, non indexable",
  brouillon: "Non publié",
  archive: "Archivé",
};
const LIGNES_AFFICHEES = 200;

const pourcent = (v: number | null): string =>
  v === null ? "non mesurée" : `${Math.round(v * 100)} %`;

export function ArticlesVille({
  releve,
  lienCalcul,
}: {
  /** `"a-calculer"` : le calcul attend un clic ; `null` : lecture impossible. */
  readonly releve: ReleveArticlesVille | "a-calculer" | null;
  readonly lienCalcul: string;
}) {
  if (releve === "a-calculer") {
    return (
      <p className="text-sm">
        <a className="underline" href={lienCalcul}>
          Calculer le relevé
        </a>{" "}
        (lecture seule, quelques secondes).
      </p>
    );
  }
  if (releve === null) {
    return (
      <p className="text-sm">Relevé impossible pour l&apos;instant. Ce n&apos;est pas un zéro.</p>
    );
  }
  const s = releve.similitude;
  return (
    <div className="space-y-4 text-sm">
      <p>
        {releve.total} article(s) dont l&apos;adresse finit par le nom d&apos;une commune (à
        vérifier dans la liste).{releve.tronque ? " Relevé tronqué : il y en a davantage." : ""}{" "}
        Rien n&apos;est modifié.
      </p>
      <ul className="list-disc pl-5">
        {(Object.keys(ETATS) as Etat[]).map((e) => (
          <li key={e}>
            {ETATS[e]} : {releve.parEtat[e]}
          </li>
        ))}
      </ul>
      <p>
        Texte commun avec l&apos;article « ville » le plus proche : 30 % ou plus, {s.forte} ; de 15
        à 30 %, {s.moyenne} ; moins de 15 %, {s.faible} ; non mesurée, {s.nonMesuree}.
      </p>
      <AdminTable
        columns={[
          { key: "r", header: "Région", cell: (l) => l.region },
          { key: "n", header: "Articles", cell: (l) => l.articles },
        ]}
        rows={[...releve.parRegion]}
        getRowId={(l) => l.region}
        caption="Articles « ville » par région"
      />
      <AdminTable
        columns={[
          { key: "a", header: "Article", cell: (l) => l.slug },
          { key: "v", header: "Ville", cell: (l) => l.ville },
          { key: "e", header: "État", cell: (l) => ETATS[l.etat] },
          { key: "p", header: "Texte commun", cell: (l) => pourcent(l.partCommune) },
          { key: "q", header: "Le plus proche", cell: (l) => l.proche ?? "aucun" },
        ]}
        rows={releve.articles.slice(0, LIGNES_AFFICHEES)}
        getRowId={(l) => l.slug}
        caption={`Articles « ville », les plus proches d'abord (${LIGNES_AFFICHEES} au plus)`}
      />
    </div>
  );
}
