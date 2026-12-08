// Onglet « Santé » : les 200 pages témoins relevées à chaque mise en ligne (G6). Pour chaque nouvelle
// version du site, 200 pages choisies dans les plans sont relevées (code, titre, adresse canonique,
// blocage des moteurs, données structurées) puis comparées à la version précédente. Composant serveur.
// Rien relevé = « pas encore de relevé » ; relevé qui ne se renouvelle plus = « périmé » ; illisible =
// « indisponible » : jamais un zéro, jamais un faux vert.

import { AdminCard } from "@/components/admin/ui";
import { AdminFeu } from "@/components/admin/ui/AdminFeu";
import type { PagesTemoinsLues } from "@/server/seo-pilotage/lecture-unique/pages-temoins";
import { SEUIL_ALERTE, type GenreEcart } from "@/server/seo-pilotage/pages-temoins/types";

const LIBELLES: Readonly<Record<GenreEcart, string>> = {
  statut: "la page ne répond plus normalement",
  robots: "la page est maintenant bloquée pour les moteurs",
  canonique: "l'adresse canonique a changé ou disparu",
  jsonld: "des données structurées ont disparu",
  titre_vide: "le titre a disparu",
  titre_change: "le titre a changé",
};
const dateHeureFr = (iso: string): string =>
  new Date(iso).toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export function PagesTemoinsBloc({ donnees }: { readonly donnees: PagesTemoinsLues | null }) {
  const titre = "Pages témoins après chaque mise en ligne";
  if (donnees === null) {
    return (
      <AdminCard>
        <h3 className="text-base font-semibold">{titre}</h3>
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          <AdminFeu etat="indisponible" /> La donnée n&apos;a pas pu être lue pour l&apos;instant.
          Ce n&apos;est pas un zéro.
        </p>
      </AdminCard>
    );
  }
  if (donnees.etat === "vide") {
    return (
      <AdminCard>
        <div className="space-y-2">
          <h3 className="text-base font-semibold">{titre}</h3>
          <AdminFeu etat="indisponible" libelle="Pas encore de relevé" />
          <p className="admin-meta-block">
            À chaque nouvelle version du site, 200 pages sont relevées et comparées à la version
            précédente. Le relevé n&apos;a pas encore eu lieu.
          </p>
        </div>
      </AdminCard>
    );
  }
  const c = donnees.comparaison;
  return (
    <AdminCard>
      <div className="space-y-3">
        <h3 className="text-base font-semibold">{titre}</h3>
        <p className="admin-meta-block">
          Mis à jour le {dateHeureFr(donnees.releveLe)} · version{" "}
          <code>{donnees.sha.slice(0, 8)}</code> · {donnees.pagesLues} pages relevées.
        </p>
        {donnees.perime ? (
          <AdminFeu etat="perime" libelle="Périmé : le relevé ne se renouvelle plus, à vérifier" />
        ) : c === null ? (
          <AdminFeu etat="indisponible" libelle="Premier relevé : rien à comparer" />
        ) : c.regressions === 0 ? (
          <AdminFeu etat="ok" />
        ) : c.alerte ? (
          <AdminFeu etat="alerte" libelle={`${c.regressions} pages en régression`} />
        ) : (
          <AdminFeu
            etat="attention"
            libelle={`${c.regressions} page(s) en régression (sous le seuil d'alerte)`}
          />
        )}
        {c ? (
          <>
            <p className="text-sm">
              Comparées à la version <code>{c.precedentSha.slice(0, 8)}</code> : {c.comparees} pages
              communes, <strong>{c.regressions}</strong> en régression
              {c.titresChanges > 0
                ? `, ${c.titresChanges} titre(s) modifié(s) (normal après une retouche)`
                : ""}
              . Une alerte part à partir de {SEUIL_ALERTE} pages.
            </p>
            {(c.illisibles ?? 0) > 0 ? (
              <p className="text-sm">
                {c.illisibles} page(s) n'ont pas répondu (délai ou réseau) : comptées à part, ni
                régression ni validées. À partir de {SEUIL_ALERTE}, la version est relue au passage
                suivant et une alerte « pages illisibles en masse » part.
              </p>
            ) : null}
            {c.exemples.length > 0 ? (
              <ul className="text-sm">
                {c.exemples.map((e) => (
                  <li key={`${e.chemin}|${e.genre}`}>
                    <span className="break-all">{e.chemin}</span> : {LIBELLES[e.genre]}
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : null}
      </div>
    </AdminCard>
  );
}
