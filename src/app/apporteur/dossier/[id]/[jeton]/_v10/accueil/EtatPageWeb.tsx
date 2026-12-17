// Carte « L'état de ma page web » : trois étapes, l'étape courante en gras et cochée, un lien vers la page
// quand elle est en ligne. SERVEUR. Un lien `null` (vue administrateur) devient un texte inerte.
import { LienInerte } from "../../_vues/LienInerte";
import { Carte } from "../blocs/Carte";
import { EnTeteSection } from "../blocs/EnTeteSection";
import { ETAPES_PAGE_WEB, TEXTES_ETAT_PAGE_WEB as T, etapeDePage } from "./etat-page-web";
import type { EtatPageEquipe } from "@/features/apporteurs-reseau/page-equipe-lecture";

const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

export function EtatPageWeb({
  etat,
  href,
}: {
  etat: EtatPageEquipe;
  /** Adresse de « Ma page web » (apporteur ou console) ; `null` : lien inerte. */
  href: string | null;
}) {
  const courante = etapeDePage(etat);
  const rang = ETAPES_PAGE_WEB.indexOf(courante);
  // « À valider » : la page est déjà envoyée, aucun lien. « En préparation » : préparer ; « En ligne » : voir.
  const texteLien =
    courante === "en_ligne" ? T.lienEnLigne : courante === "preparation" ? T.lienPreparation : null;
  return (
    <section className="mt-8" data-etat-page-web={courante}>
      <EnTeteSection titre={T.titre} />
      <Carte className="mt-3">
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
        <p className="mt-4 text-[18px] leading-relaxed">{T.phrases[courante]}</p>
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
      </Carte>
    </section>
  );
}
