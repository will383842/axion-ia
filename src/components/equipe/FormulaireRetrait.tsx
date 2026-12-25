"use client";
// use-client: état de l'envoi (useActionState) + jeton Turnstile ; la soumission reste un formulaire natif.

import { startTransition, useActionState, useCallback, useState } from "react";
import dynamic from "next/dynamic";
import type { EtatRetrait, retirerParLienAction } from "@/server/actions/equipe/retrait";

const TurnstileDiffere = dynamic(
  () => import("@/components/forms/TurnstileWidget").then((m) => m.TurnstileWidget),
  { ssr: false },
);

const ETAT_INITIAL: EtatRetrait = { etat: "initial" };

const CONFIRMATIONS: Record<"total" | "photo" | "linkedin", string> = {
  total: "Votre page web est retirée du site. Elle n'est plus visible.",
  photo: "Votre photo est retirée : un avatar la remplace.",
  linkedin: "Votre lien LinkedIn est retiré de votre page.",
};

/**
 * COR-AU11 : une action réussie consomme le jeton, puis Next redessine la page, qui lit alors un lien mort.
 * Ce composant porte la confirmation : la page le monte donc TOUJOURS à la même place, lien valable ou non,
 * et lui passe `lienMort` (le message neutre) au lieu de le remplacer. Au rechargement, l'état est vide :
 * seul le message neutre s'affiche, le jeton n'est jamais rouvert.
 */
export function FormulaireRetrait({
  action,
  jeton,
  classeBouton,
  peutRetirerPhoto,
  peutRetirerLinkedin,
  titre,
  introduction,
  lienMort,
}: {
  action: typeof retirerParLienAction;
  jeton: string;
  classeBouton: string;
  peutRetirerPhoto: boolean;
  peutRetirerLinkedin: boolean;
  titre: React.ReactNode;
  introduction: React.ReactNode;
  /** Message neutre quand le lien ne vaut plus ; `null` tant qu'il est valable. */
  lienMort: React.ReactNode | null;
}) {
  const [etat, soumettre, enCours] = useActionState(action, ETAT_INITIAL);
  const [token, setToken] = useState("");
  // Le jeton Turnstile est à usage unique : on remonte le widget après chaque envoi.
  const [essai, setEssai] = useState(0);
  const effacerToken = useCallback(() => setToken(""), []);

  if (etat.etat === "fait") {
    return (
      <>
        {titre}
        <div role="status" className="eql-fin eql-succes">
          <p className="eql-fin-t">{CONFIRMATIONS[etat.portee]}</p>
          <p>
            Pour effacer aussi vos données, répondez simplement à notre dernier message : nous le
            ferons.
          </p>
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
          {etat.message}
        </p>
      </>
    );
  }

  return (
    <>
      {titre}
      {introduction}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const donnees = new FormData(e.currentTarget);
          startTransition(() => soumettre(donnees));
          setToken("");
          setEssai((n) => n + 1);
        }}
        className="eql-carte"
      >
        <input type="hidden" name="jeton" value={jeton} />
        <input type="hidden" name="cf-turnstile-response" value={token} />
        <fieldset>
          <legend>Que voulez-vous retirer ?</legend>
          <label className="eql-choix">
            <input type="radio" name="portee" value="total" defaultChecked />
            <span>Toute ma page web (elle disparaît du site tout de suite)</span>
          </label>
          {peutRetirerPhoto && (
            <label className="eql-choix">
              <input type="radio" name="portee" value="photo" />
              <span>Seulement ma photo (un avatar la remplace)</span>
            </label>
          )}
          {peutRetirerLinkedin && (
            <label className="eql-choix">
              <input type="radio" name="portee" value="linkedin" />
              <span>Seulement mon lien LinkedIn</span>
            </label>
          )}
        </fieldset>
        {etat.etat === "erreur" && (
          <p role="alert" className="eql-msg eql-err">
            {etat.message}
          </p>
        )}
        <TurnstileDiffere
          key={essai}
          action="equipe-retrait"
          onToken={setToken}
          onExpire={effacerToken}
        />
        <button type="submit" disabled={enCours} className={classeBouton}>
          {enCours ? "Envoi…" : "Retirer"}
        </button>
      </form>
    </>
  );
}
