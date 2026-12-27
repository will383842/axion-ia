// « Pour démarrer » (lot DS-26) : trois étapes numérotées, un gros bouton chacune. Composant SERVEUR
// (aucun JavaScript client). Les phrases viennent de `pour-demarrer/textes.ts` (reprises par l'e-mail).
// Quand les trois étapes sont faites, le bloc disparaît. Les étapes 2 et 3 n'ont aucun signal enregistré
// (cf. `etat.ts`) : tant qu'elles ne sont pas faites, le bloc reste affiché. C'est voulu : on n'invente
// pas un « fait » qu'on ne peut pas prouver.

import { toutEstFait, type EtapeEtat } from "@/features/apporteurs-reseau/pour-demarrer/etat";
import {
  ETAPES_POUR_DEMARRER,
  TEXTES_POUR_DEMARRER as T,
} from "@/features/apporteurs-reseau/pour-demarrer/textes";

function Coche() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

export function BlocPourDemarrer({
  etapes,
  v10 = false,
}: {
  etapes: readonly EtapeEtat[];
  /** Nouvel espace : une étape en attente se voit à son fond, sans pâlir son texte ; titre en Manrope. */
  v10?: boolean;
}) {
  if (etapes.length === 0 || toutEstFait(etapes)) return null;
  const pageFaite = etapes.find((e) => e.cle === "page")?.fait === true;
  return (
    <section
      aria-labelledby="pour-demarrer"
      data-pour-demarrer=""
      className="bg-paper border-border mt-5 rounded-2xl border p-5 text-[18px]"
    >
      <h2
        id="pour-demarrer"
        className={v10 ? "text-[24px] font-extrabold" : "font-serif text-[24px] font-medium"}
      >
        {T.titre}
      </h2>
      <ol className="mt-3 grid gap-4 min-[900px]:grid-cols-3">
        {ETAPES_POUR_DEMARRER.map((texte, i) => {
          const etat = etapes.find((e) => e.cle === texte.cle);
          if (!etat) return null;
          const grisee = !etat.fait && texte.cle !== "page" && !pageFaite;
          return (
            <li
              key={texte.cle}
              data-etape={texte.cle}
              data-fait={etat.fait ? "oui" : "non"}
              data-grisee={grisee ? "oui" : "non"}
              className={
                v10 && grisee
                  ? "bg-sand border-border grid content-between gap-3 rounded-2xl border p-4"
                  : `bg-bg border-border grid content-between gap-3 rounded-2xl border p-4 ${grisee ? "opacity-60" : ""}`
              }
            >
              <div className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="bg-sand text-mocha flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[24px] font-bold"
                >
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[20px] leading-snug font-semibold">{texte.phrase}</p>
                  {grisee ? (
                    <p className="text-fg-soft mt-1 text-[18px]">
                      <span className="font-bold">{T.apresLaPage}</span> · {T.dAbord}
                    </p>
                  ) : null}
                </div>
                {etat.fait ? (
                  <span className="text-mocha inline-flex shrink-0 items-center gap-1 text-[18px] font-bold">
                    <Coche />
                    {T.fait}
                  </span>
                ) : null}
              </div>
              {grisee ? (
                <span
                  aria-disabled="true"
                  className="border-border text-fg-soft flex min-h-[56px] items-center justify-center rounded-xl border px-5 py-2 text-center text-[18px] leading-snug font-bold"
                >
                  {texte.bouton}
                </span>
              ) : etat.fait ? (
                <a
                  href={etat.href}
                  className="text-terracotta-deep inline-flex min-h-[56px] items-center text-[18px] font-bold underline underline-offset-4"
                >
                  {T.revoir}
                </a>
              ) : (
                <a
                  href={etat.href}
                  className="bg-terracotta border-terracotta flex min-h-[56px] items-center justify-center rounded-xl border px-5 py-2 text-center text-[18px] leading-snug font-bold text-white"
                >
                  {texte.bouton}
                </a>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
