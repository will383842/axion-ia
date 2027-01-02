// Carte « L'état de ma page web » : trois étapes, l'étape courante en gras et cochée, un lien vers la page
// selon l'état ; refusée ou retirée : pas d'étapes. SERVEUR. Un lien `null` (vue administrateur) devient un texte inerte.
import { LienInerte } from "../../_vues/LienInerte";
import {
  ETAPES_PAGE_WEB,
  TEXTES_ETAT_PAGE_WEB as T,
  etapeDePage,
  phraseDePage,
} from "./etat-page-web";
import type { EtatPageEquipeV2 } from "@/features/apporteurs-reseau/page-equipe-lecture";

const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

export function EtatPageWeb({
  etat,
  href,
  provisoireEnLigne = false,
}: {
  etat: EtatPageEquipeV2;
  /** Adresse de « Ma page web » (apporteur ou console) ; `null` : lien inerte. */
  href: string | null;
  /** Une première page (provisoire) est déjà publique. */
  provisoireEnLigne?: boolean;
}) {
  const courante = etapeDePage(etat);
  const rang = courante === null ? -1 : ETAPES_PAGE_WEB.indexOf(courante);
  const texteLien = T.liens[etat];
  // En ligne : plus aucun geste attendu, une ligne suffit.
  if (etat === "en_ligne")
    return (
      <section className="mt-3.5" data-etat-page-web={courante} data-etat-page={etat}>
        <p className="flex flex-wrap items-center gap-x-4 text-[18px]" data-page-en-ligne="">
          <span>{phraseDePage(etat, false)}</span>
          {href ? (
            <a href={href} className={LIEN}>
              {texteLien} →
            </a>
          ) : (
            <span className="inline-flex min-h-[48px] items-center font-bold">
              <LienInerte texte={texteLien!} />
            </span>
          )}
        </p>
      </section>
    );
  return (
    <section className="mt-3.5" data-etat-page-web={courante ?? "aucune"} data-etat-page={etat}>
      <div className="sb-bloc" data-fond="blanc">
        <h2 className="font-extrabold">{T.titre}</h2>
        {courante === null ? null : (
          <ol className="grid gap-2 sm:grid-cols-3 sm:gap-3">
            {ETAPES_PAGE_WEB.map((e, i) => {
              const active = e === courante;
              return (
                <li
                  key={e}
                  {...(active ? { "aria-current": "step" as const } : {})}
                  data-etat-etape={e}
                  className={`min-h-[48px] rounded-xl border px-4 py-3 text-[18px] leading-snug ${
                    active
                      ? "border-terracotta bg-sand font-bold"
                      : i < rang
                        ? "border-border font-semibold"
                        : "border-border text-fg-soft"
                  }`}
                >
                  <span className="block">{T.numeroEtape(i + 1)}</span>
                  <span className="block">
                    {i < rang ? "✓ " : ""}
                    {T.etapes[e]}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        <p
          className={
            courante === null ? "text-[18px] leading-relaxed" : "mt-4 text-[18px] leading-relaxed"
          }
        >
          {phraseDePage(etat, provisoireEnLigne)}
        </p>
        {texteLien === null ? null : (
          <p className="mt-2">
            {href ? (
              <a href={href} className={LIEN}>
                {texteLien} →
              </a>
            ) : (
              <span className="inline-flex min-h-[48px] items-center text-[18px] font-bold">
                <LienInerte texte={texteLien} />
              </span>
            )}
          </p>
        )}
      </div>
    </section>
  );
}
