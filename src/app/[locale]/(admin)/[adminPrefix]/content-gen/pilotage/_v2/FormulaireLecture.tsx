"use client";
// use-client: useActionState garde la saisie à l'écran après un refus.
// Formulaire de la lecture mensuelle. Refus ou stockage muet : l'action rend la saisie, qui revient
// dans les champs (avant, la redirection perdait les dix réponses). Succès : redirection.
import { useActionState, useEffect, useRef } from "react";
import {
  deposerLectureMensuelleSeo,
  type EtatDepotLecture,
} from "@/server/actions/content-gen/pilotage-lecture-mensuelle";
import {
  CLES_LIGNES,
  LIBELLES_LIGNES,
  QUESTIONS_COPILOT,
} from "@/server/seo-pilotage/ecran/lecture-manuelle";

const CHAMP = "rounded border border-[color:var(--color-admin-border)] px-2 py-1 text-sm w-full";
const REFUS = {
  lecture_refusee:
    "Lecture refusée, rien n'a été écrit : vérifier la date ; une note est obligatoire pour « À signaler » et les 10 réponses Copilot sont exigées.",
  lecture_indisponible: "Lecture non déposée : le stockage est indisponible, réessayer.",
} as const;

export function FormulaireLecture({ aujourdhui }: { readonly aujourdhui: string }) {
  const [etat, envoyer, enCours] = useActionState<EtatDepotLecture | null, FormData>(
    deposerLectureMensuelleSeo,
    null,
  );
  const message = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    message.current?.focus();
  }, [etat]);
  const saisie = (nom: string, defaut = ""): string => etat?.saisie[nom] ?? defaut;
  return (
    // `key` : React remet le formulaire à zéro après l'action ; on le remonte avec la saisie rendue.
    <form key={etat?.essai ?? 0} action={envoyer} className="space-y-3">
      {etat ? (
        <p ref={message} tabIndex={-1} role="alert" className="text-sm font-semibold">
          {REFUS[etat.refus]}
        </p>
      ) : null}
      <label className="block text-sm">
        Date de la lecture
        <input
          name="lueLe"
          type="date"
          required
          defaultValue={saisie("lueLe", aujourdhui)}
          className={CHAMP}
        />
      </label>
      {CLES_LIGNES.map((cle) => (
        <fieldset key={cle} className="space-y-1">
          <legend className="text-sm font-medium">{LIBELLES_LIGNES[cle]}</legend>
          <select
            name={`statut_${cle}`}
            aria-label={`Statut : ${LIBELLES_LIGNES[cle]}`}
            defaultValue={saisie(`statut_${cle}`, "non_lue")}
            className={CHAMP}
          >
            <option value="non_lue">Non lue</option>
            <option value="rien_a_signaler">Rien à signaler</option>
            <option value="a_signaler">À signaler (note obligatoire)</option>
          </select>
          <input
            name={`note_${cle}`}
            maxLength={1000}
            placeholder="Note"
            aria-label={`Note : ${LIBELLES_LIGNES[cle]}`}
            defaultValue={saisie(`note_${cle}`)}
            className={CHAMP}
          />
        </fieldset>
      ))}
      {QUESTIONS_COPILOT.map((q, i) => (
        <label key={q} className="block text-sm">
          {q}
          <input
            name={`copilot_${i}`}
            required
            maxLength={1000}
            defaultValue={saisie(`copilot_${i}`)}
            className={CHAMP}
          />
        </label>
      ))}
      <button
        type="submit"
        disabled={enCours}
        className="rounded bg-[color:var(--color-admin-accent)] px-3 py-1 text-sm font-semibold text-white"
      >
        Déposer la lecture
      </button>
    </form>
  );
}
