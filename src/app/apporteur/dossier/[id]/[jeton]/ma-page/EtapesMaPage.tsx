// Les 4 ÉTAPES VISIBLES de « Ma page web » et l'état de la page : 1 photo, 2 prénom et quelques lignes, 3 aperçu,
// 4 envoyer ; état « En préparation », « Aperçu prêt », « En relecture » ou « En ligne ». Composant SERVEUR, sans
// JavaScript. Partagé par l'espace de l'apporteur et la vue console (lecture seule).

import { TEXTES_MA_PAGE_V2 as T } from "./textes-v2";

export type EtatMaPage = "a-faire" | "preparation" | "apercu" | "relecture" | "en-ligne";

/** L'étape en cours pour un état (1 à 4) ; 5 = tout est fait (en ligne). */
export function etapeCourante(etat: EtatMaPage): number {
  switch (etat) {
    case "a-faire":
      return 1;
    case "preparation":
    case "apercu":
      return 3;
    case "relecture":
      return 4;
    case "en-ligne":
      return 5;
  }
}

/** L'état de la vue v2 (`VuePageEquipeV2["etat"]`) ou « en ligne », ramené aux cinq états affichés. */
export function etatAffiche(etat: string, enLigne: boolean): EtatMaPage {
  if (enLigne || etat === "en_ligne") return "en-ligne";
  if (etat === "preparation") return "preparation";
  if (etat === "apercu_pret" || etat === "apercu_repli") return "apercu";
  if (etat === "en_relecture") return "relecture";
  return "a-faire";
}

export function EtapesMaPage({ etat }: { etat: EtatMaPage }): React.JSX.Element {
  const courante = etapeCourante(etat);
  return (
    <div className="mt-5" data-etapes-ma-page={etat}>
      <p className="text-[18px]">
        <span
          className={`inline-flex min-h-[36px] items-center rounded-full px-4 font-bold ${etat === "en-ligne" ? "bg-sage-soft" : "bg-sand"}`}
          data-etat-page=""
        >
          {T.etats[etat]}
        </span>
      </p>
      <ol className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {T.etapes.map((libelle, i) => {
          const n = i + 1;
          const fait = n < courante;
          const enCours = n === courante;
          return (
            <li
              key={libelle}
              aria-current={enCours ? "step" : undefined}
              data-etape={n}
              data-etape-etat={fait ? "fait" : enCours ? "en-cours" : "a-venir"}
              className={`flex min-h-[56px] items-center gap-3 rounded-xl border-2 px-3 py-2 text-[18px] font-semibold ${
                enCours
                  ? "border-terracotta bg-paper"
                  : fait
                    ? "border-sage bg-sage-soft"
                    : "border-border bg-paper text-fg-soft"
              }`}
            >
              <span
                aria-hidden="true"
                className={`grid size-8 shrink-0 place-items-center rounded-full font-bold ${
                  enCours ? "bg-terracotta text-white" : fait ? "bg-sage text-white" : "bg-sand"
                }`}
              >
                {fait ? "✓" : n}
              </span>
              <span className="min-w-0">{libelle}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
