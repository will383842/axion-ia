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

export function BlocPourDemarrer({ etapes }: { etapes: readonly EtapeEtat[] }) {
  if (etapes.length === 0 || toutEstFait(etapes)) return null;
  return (
    <section
      aria-labelledby="pour-demarrer"
      data-pour-demarrer=""
      className="bg-paper border-border mt-5 rounded-2xl border p-5 text-[18px]"
    >
      <h2 id="pour-demarrer" className="font-serif text-[24px] font-medium">
        {T.titre}
      </h2>
      <ol className="mt-3 grid gap-4">
        {ETAPES_POUR_DEMARRER.map((texte, i) => {
          const etat = etapes.find((e) => e.cle === texte.cle);
          if (!etat) return null;
          return (
            <li
              key={texte.cle}
              data-etape={texte.cle}
              data-fait={etat.fait ? "oui" : "non"}
              className="bg-bg border-border grid gap-3 rounded-2xl border p-4"
            >
              <div className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="bg-sand text-mocha flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[20px] font-bold"
                >
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[18px] leading-snug font-semibold">{texte.phrase}</p>
                  {texte.cle === "page" && !etat.fait ? (
                    <p className="text-fg-soft mt-1 text-[18px]">{T.aidePage}</p>
                  ) : null}
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 text-[18px] font-bold ${etat.fait ? "text-mocha" : "text-fg-soft"}`}
                >
                  {etat.fait ? <Coche /> : null}
                  {etat.fait ? T.fait : T.aFaire}
                </span>
              </div>
              {etat.fait ? (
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
