import { envelopperTableaux } from "@/server/content-gen/blog/transformations";
import type { BlocCorps } from "./types";

interface CorpsArticleProps {
  /** HTML du corps (article en base), déjà sanitisé en amont : rendu tel quel. */
  readonly html: string | null;
  /** Corps d'un article en fichier, quand `html` est null. */
  readonly blocs: ReadonlyArray<BlocCorps> | null;
  /** Préfixe des `id` de légende générés ; distinct par corps quand une page en rend plusieurs. */
  readonly prefixeId?: string;
}

/**
 * Corps de l'article (`prose-axionia`, mesure 68ch). Composant serveur.
 * Chaque `<table>` du corps HTML est enveloppée ici (`.table-scroll`, cadre défilant focusable) :
 * sans cela, un tableau large fait défiler toute la page sur téléphone. Transformation sur la
 * chaîne, idempotente, côté serveur : aucun JS client.
 */
export function CorpsArticle({ html, blocs, prefixeId }: CorpsArticleProps) {
  if (html) {
    return (
      <div
        className="corps-html"
        dangerouslySetInnerHTML={{
          __html: envelopperTableaux(
            html,
            "Tableau de données",
            prefixeId === undefined ? {} : { prefixeId },
          ),
        }}
      />
    );
  }
  return (
    <div>
      {(blocs ?? []).map((bloc, idx) =>
        bloc.kind === "ol" ? (
          <ol key={`b-${idx}`} className="marker:text-terracotta list-decimal pl-6">
            {bloc.items.map((it, j) => (
              <li key={`i-${j}`}>{it}</li>
            ))}
          </ol>
        ) : (
          <p key={`b-${idx}`}>{bloc.text}</p>
        ),
      )}
    </div>
  );
}
