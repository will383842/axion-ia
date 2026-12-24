"use client";
// use-client: état de l'envoi (useActionState) + jeton Turnstile ; la soumission reste un formulaire natif.

import { startTransition, useActionState, useCallback, useState } from "react";
import dynamic from "next/dynamic";
import type {
  EtatQuestionnaire,
  envoyerQuestionnaireAction,
} from "@/server/actions/equipe/questionnaire";

// Turnstile n'a pas à peser dans le JS initial de la page.
const TurnstileDiffere = dynamic(
  () => import("@/components/forms/TurnstileWidget").then((m) => m.TurnstileWidget),
  { ssr: false },
);

const ETAT_INITIAL: EtatQuestionnaire = { etat: "initial" };

/**
 * COR-AU11 : une action réussie consomme le jeton, puis Next redessine la page, qui lit alors un lien mort.
 * Ce composant porte la confirmation : la page le monte donc TOUJOURS à la même place, lien valable ou non,
 * et lui passe `lienMort` (le message neutre) au lieu de le remplacer. Au rechargement, l'état est vide :
 * seul le message neutre s'affiche, le jeton n'est jamais rouvert.
 */
export function FormulaireQuestionnaire({
  action,
  classeBouton,
  messageNeutre,
  titre,
  introduction,
  lienMort,
  children,
}: {
  action: typeof envoyerQuestionnaireAction;
  classeBouton: string;
  messageNeutre: string;
  titre: React.ReactNode;
  introduction: React.ReactNode;
  /** Message neutre quand le lien ne vaut plus ; `null` tant qu'il est valable. */
  lienMort: React.ReactNode | null;
  children: React.ReactNode;
}) {
  const [etat, soumettre, enCours] = useActionState(action, ETAT_INITIAL);
  const [token, setToken] = useState("");
  const effacerToken = useCallback(() => setToken(""), []);

  if (etat.etat === "recu") {
    return (
      <>
        {titre}
        <div role="status" className="eql-fin eql-succes">
          <p className="eql-fin-t">Merci, votre fiche sera relue avant sa mise en ligne.</p>
          {etat.photo === "echec" && (
            <p>Votre photo n&apos;a pas pu être enregistrée ; l&apos;équipe vous recontactera.</p>
          )}
          {etat.photo === "non-appliquee" && (
            <p>Votre page est déjà en ligne : votre nouvelle photo sera examinée avec le reste.</p>
          )}
        </div>
      </>
    );
  }
  if (lienMort !== null) {
    // Le nouveau rendu peut arriver avant la réponse de l'action : on ne dit pas « plus valable » entre-temps.
    return enCours ? (
      <p role="status" className="eql-msg eql-att">
        Envoi…
      </p>
    ) : (
      lienMort
    );
  }
  if (etat.etat === "neutre") {
    return (
      <>
        {titre}
        <p role="alert" className="eql-msg eql-att">
          {messageNeutre}
        </p>
      </>
    );
  }

  return (
    <>
      {titre}
      {introduction}
      {/* `onSubmit` plutôt que `action` : avec `action`, React vide le formulaire après chaque envoi, et une
          présentation de 300 caractères refusée serait perdue (la limite par jeton empêcherait de la réécrire). */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const donnees = new FormData(e.currentTarget);
          startTransition(() => soumettre(donnees));
        }}
        className="eql-carte"
      >
        <input type="hidden" name="cf-turnstile-response" value={token} />
        {children}
        {etat.etat === "erreur" && (
          <p role="alert" className="eql-msg eql-err">
            {etat.message}
          </p>
        )}
        <TurnstileDiffere
          action="equipe-questionnaire"
          onToken={setToken}
          onExpire={effacerToken}
        />
        <button type="submit" disabled={enCours} className={classeBouton}>
          {enCours ? "Envoi…" : "Envoyer mes réponses"}
        </button>
      </form>
    </>
  );
}
