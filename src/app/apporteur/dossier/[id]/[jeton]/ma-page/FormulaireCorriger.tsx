// « Corriger un texte » (B2c2). Composant serveur, formulaire natif : zéro JavaScript client.
// Une zone par question corrigeable ayant un texte, groupées sous le titre de leur section.
import { titreDeSection } from "@/lib/equipe/sections-page";
import {
  QUESTIONS_APPORTEUR_V2,
  QUESTIONS_COMMUNES_APPORTEUR_V2,
} from "@/lib/equipe/donnees/questionnaires";

import { corrigerTextesAction } from "./actions-corriger";
import { sectionsCorrigeables, maxDeQuestion } from "./questions-corrigeables";
import { TEXTES_MA_PAGE_V2 as T } from "./textes-v2";

const BOUTON_PLEIN =
  "bg-terracotta hover:bg-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[52px] w-full items-center justify-center rounded-2xl px-6 text-[17px] font-bold text-white focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid sm:w-auto";
const LIEN =
  "text-terracotta-deep inline-flex min-h-[48px] items-center text-[17px] font-bold underline underline-offset-4";

export function FormulaireCorriger({
  id,
  jeton,
  prenom,
  accord,
  textes,
  trop_long = false,
  limite = false,
}: {
  id: string;
  jeton: string;
  prenom: string;
  accord: "f" | "m" | "n";
  /** Textes en vigueur par identifiant de question. */
  textes: Readonly<Record<string, string>>;
  trop_long?: boolean;
  limite?: boolean;
}) {
  const libelle = (q: string): string =>
    [...QUESTIONS_COMMUNES_APPORTEUR_V2, ...QUESTIONS_APPORTEUR_V2].find((x) => x.id === q)
      ?.libelle ?? q;
  const sections = sectionsCorrigeables().filter((s) =>
    s.questions.some((q) => textes[q] !== undefined),
  );
  const base = `/apporteur/dossier/${id}/${jeton}/ma-page`;
  return (
    <form action={corrigerTextesAction} className="space-y-8">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="jeton" value={jeton} />
      <p className="text-[17px]">{T.corrigerAide}</p>
      {trop_long ? (
        <p role="status" className="bg-sand rounded-xl p-3 font-bold">
          {T.corrigerTropLong}
        </p>
      ) : null}
      {limite ? (
        <p role="status" className="bg-sand rounded-xl p-3 font-bold">
          {T.corrigerLimite}
        </p>
      ) : null}
      {sections.map((s) => (
        <fieldset key={s.id} className="space-y-4">
          <legend className="text-[19px] font-bold">{titreDeSection(s.id, prenom, accord)}</legend>
          {s.questions
            .filter((q) => textes[q] !== undefined)
            .map((q) => (
              <div key={q} className="space-y-1">
                <label htmlFor={`q-${q}`} className="block text-[17px] font-bold">
                  {libelle(q)}
                </label>
                <textarea
                  id={`q-${q}`}
                  name={`q_${q}`}
                  defaultValue={textes[q]}
                  maxLength={maxDeQuestion(q) ?? undefined}
                  rows={5}
                  className="border-border w-full rounded-xl border p-3 text-[17px]"
                />
              </div>
            ))}
        </fieldset>
      ))}
      <div className="flex flex-col items-start gap-3">
        <button type="submit" className={BOUTON_PLEIN}>
          {T.corrigerEnregistrer}
        </button>
        <a href={`${base}/apercu`} className={LIEN}>
          {T.corrigerRevenir}
        </a>
      </div>
    </form>
  );
}
