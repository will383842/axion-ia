// Carte « Qui est dans votre région ? » (Server Component, zéro JavaScript client).
// Contour = fond de France existant ; un repère par région au chef-lieu ; plein = déjà présent,
// anneau = place libre. Les comptes viennent des fiches réelles (voir `presence-par-region.ts`).
import { FOND_FRANCE_PATH } from "@/components/equipe/fond-france";
import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe/geo";
import type { PresenceRegion } from "@/lib/equipe/presence-par-region";
import { T_PETIT } from "./echelle";
import { regionsPresentes } from "@/lib/equipe/presence-par-region";

function libelleRegion(r: PresenceRegion): string {
  return r.presents > 0 ? `${r.nom} : déjà présent` : `${r.nom} : place libre`;
}

export function CarteRegions({ presence }: { presence: ReadonlyArray<PresenceRegion> }) {
  const presentes = regionsPresentes(presence);
  const avecPersonnes = presence.filter((r) => r.personnes.length > 0);
  return (
    <div className="grid items-center gap-6 md:grid-cols-[minmax(0,22rem)_1fr]" data-carte-regions>
      <svg
        viewBox={`0 0 ${LARGEUR_CARTE} ${HAUTEUR_CARTE}`}
        role="img"
        aria-label={`Carte de France : ${presentes} région${presentes > 1 ? "s" : ""} avec un collaborateur déjà présent`}
        className="mx-auto h-auto w-full max-w-[22rem]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d={FOND_FRANCE_PATH}
          fill="var(--color-pep-creme-abricot)"
          stroke="var(--color-border)"
          strokeWidth="1.5"
        />
        {presence.map((r) =>
          r.x === null || r.y === null ? null : (
            <circle
              key={r.slug}
              cx={r.x}
              cy={r.y}
              r={r.presents > 0 ? 17 : 13}
              fill={r.presents > 0 ? "var(--color-terracotta)" : "var(--color-bg)"}
              stroke="var(--color-mocha)"
              strokeWidth="3"
            >
              <title>{libelleRegion(r)}</title>
            </circle>
          ),
        )}
      </svg>
      <div>
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label="Régions">
          {presence.map((r) => (
            <li
              key={r.slug}
              data-region={r.slug}
              data-etat={r.presents > 0 ? "present" : "libre"}
              className={
                r.presents > 0
                  ? `bg-terracotta text-paper inline-flex items-center gap-2 rounded-full px-3 py-1 ${T_PETIT} font-semibold`
                  : `border-border text-fg bg-paper inline-flex items-center gap-2 rounded-full border border-dashed px-3 py-1 ${T_PETIT} font-semibold`
              }
            >
              <span aria-hidden="true">{r.presents > 0 ? "●" : "○"}</span>
              {r.nom}
              <span className="sr-only">
                {r.presents > 0 ? " : déjà présent" : " : place libre"}
              </span>
            </li>
          ))}
        </ul>
        <p className={`text-fg-muted mt-3 ${T_PETIT}`}>
          <span aria-hidden="true">●</span> Déjà présent · <span aria-hidden="true">○</span> Place
          libre
        </p>
        {avecPersonnes.length > 0 ? (
          <ul
            className="mt-4 flex list-none flex-wrap gap-2 p-0"
            aria-label="Collaborateurs présents"
          >
            {avecPersonnes.flatMap((r) =>
              r.personnes.map((p) => (
                <li
                  key={p.slug}
                  className={`bg-paper border-border text-fg rounded-full border px-3 py-1 ${T_PETIT} font-semibold`}
                >
                  <a href={`/fr/equipe/${p.slug}`} className="no-underline">
                    {p.prenom}
                    {p.ville ? ` · ${p.ville}` : ""}
                  </a>
                </li>
              )),
            )}
          </ul>
        ) : (
          <p className={`text-fg-muted mt-4 ${T_PETIT}`}>
            Aucun collaborateur n’est encore présenté dans cette zone : toutes les régions sont
            ouvertes.
          </p>
        )}
      </div>
    </div>
  );
}
