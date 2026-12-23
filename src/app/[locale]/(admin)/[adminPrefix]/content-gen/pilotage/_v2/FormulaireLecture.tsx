"use client";
// use-client: useActionState garde la saisie à l'écran après un refus.
// Formulaire de la lecture mensuelle. Refus ou stockage muet : l'action rend la saisie, qui revient
// dans les champs (avant, la redirection perdait les dix réponses). Succès : redirection.
import { useActionState, useEffect, useRef } from "react";
import {
  deposerLectureMensuelleSeo,
  type EtatDepotLecture,
} from "@/server/actions/content-gen/pilotage-lecture-mensuelle";

const CHAMP = "rounded border border-[color:var(--color-admin-border)] px-2 py-1 text-sm w-full";
const REFUS = {
  lecture_refusee:
    "Lecture refusée, rien n'a été écrit : vérifier la date ; une note est obligatoire pour « À signaler » et les 10 réponses Copilot sont exigées.",
  lecture_indisponible: "Lecture non déposée : le stockage est indisponible, réessayer.",
  session_expiree:
    "Session expirée, rien n'a été écrit : se reconnecter dans un autre onglet, puis renvoyer ce formulaire.",
  trop_d_envois: "Trop d'envois en une minute, rien n'a été écrit : patienter, puis renvoyer.",
} as const;

// Les libellés arrivent du serveur : les importer ici les mettrait dans le bundle de la console.
export function FormulaireLecture({
  aujourdhui,
  lignes,
  questions,
}: {
  readonly aujourdhui: string;
  readonly lignes: ReadonlyArray<{ readonly cle: string; readonly libelle: string }>;
  readonly questions: ReadonlyArray<string>;
}) {
  const [etat, envoyer, enCours] = useActionState<EtatDepotLecture | null, FormData>(
    deposerLectureMensuelleSeo,
    null,
  );
  const message = useRef<HTMLDivElement>(null);
  useEffect(() => {
    message.current?.focus();
  }, [etat]);
  const saisie = (nom: string, defaut = ""): string => etat?.saisie[nom] ?? defaut;
  return (
    // `key` : React remet le formulaire à zéro après l'action ; on le remonte avec la saisie rendue.
    <form key={etat?.essai ?? 0} action={envoyer} className="space-y-3">
      {etat ? (
        <div ref={message} tabIndex={-1} role="alert" className="text-sm font-semibold">
          <p>{REFUS[etat.refus]}</p>
          {etat.erreurs?.length ? (
            <ul className="list-disc pl-5 font-normal">
              {etat.erreurs.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <label className="block text-sm">
        Date de la lecture
        <input
          name="lueLe"
          type="date"
          required
          max={aujourdhui}
          defaultValue={saisie("lueLe", aujourdhui)}
          className={CHAMP}
        />
      </label>
      {lignes.map(({ cle, libelle }) => (
        <fieldset key={cle} className="space-y-1">
          <legend className="text-sm font-medium">{libelle}</legend>
          <select
            name={`statut_${cle}`}
            aria-label={`Statut : ${libelle}`}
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
            aria-label={`Note : ${libelle}`}
            defaultValue={saisie(`note_${cle}`)}
            className={CHAMP}
          />
        </fieldset>
      ))}
      {questions.map((q, i) => (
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
