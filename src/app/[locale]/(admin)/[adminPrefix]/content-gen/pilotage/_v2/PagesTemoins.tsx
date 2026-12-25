// Onglet « Santé » : pages témoins comparées à chaque mise en ligne (G6). Composant serveur, +0 Ko
// de JavaScript.
import { AdminCard } from "@/components/admin/ui";
import type { VuePagesTemoins } from "@/server/seo-pilotage/lecture-unique/pages-temoins";

const quand = (iso: string): string => {
  const d = new Date(iso);
  // `format` lève sur une date illisible : l'onglet entier tomberait.
  if (Number.isNaN(d.getTime())) return "date inconnue";
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Paris",
  }).format(d);
};

const MOTIFS: Readonly<Record<string, string>> = {
  releve_fait: "relevé fait",
  meme_version: "même version du site, rien à comparer",
  bascule_en_cours: "mise en ligne pas finie, nouvel essai au prochain passage",
  sha_illisible: "version du site illisible",
  pages_illisibles_en_masse: "trop de pages sans réponse, nouvel essai au prochain passage",
};

/** Clés : `GENRES_ECART` de `pages-temoins/types`. */
const GENRES: Readonly<Record<string, string>> = {
  statut: "la page ne répond plus normalement",
  robots: "indexation interdite depuis la mise en ligne",
  canonique: "adresse de référence changée",
  jsonld: "données structurées disparues",
  titre_vide: "titre vide",
};

export function PagesTemoins({ vue }: { readonly vue: VuePagesTemoins | null }) {
  if (vue === null) {
    return (
      <AdminCard>
        <p className="text-sm">
          <strong>Indisponible</strong> pour l&apos;instant : le relevé n&apos;a pas pu être lu.
        </p>
      </AdminCard>
    );
  }
  return (
    <AdminCard>
      <div className="space-y-2 text-sm">
        <p>
          Dernier passage : {quand(vue.verifieLe)} ({MOTIFS[vue.motif] ?? vue.motif}).
        </p>
        {vue.releveLe === null || vue.comparees === null ? (
          <p>Pas encore de comparaison entre deux mises en ligne.</p>
        ) : (
          <p>
            Dernière mise en ligne comparée ({quand(vue.releveLe)}) : {vue.comparees} page(s)
            comparée(s), {vue.regressions} en régression, {vue.illisibles} sans réponse.
          </p>
        )}
        {vue.exemples.length > 0 ? (
          <ul className="list-disc pl-5">
            {vue.exemples.map((e) => (
              <li key={`${e.chemin}-${e.genre}`} className="break-all">
                {e.chemin} : {GENRES[e.genre] ?? e.genre}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </AdminCard>
  );
}
