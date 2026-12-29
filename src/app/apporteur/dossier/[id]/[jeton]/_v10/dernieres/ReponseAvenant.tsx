// Les deux écrans montrés juste après la réponse à un avenant, rendus par le SERVEUR (les mots de l'écran
// d'avant), puis affichés par la boîte de réponse.
import { Bandeau } from "./Bandeau";
import { RetourBoutons } from "./RetourBoutons";

export function reponsesAvenant(id: string, jeton: string, version: string) {
  return {
    accepte: (
      <>
        <Bandeau fond="vert" titre="Votre acceptation est bien reçue">
          <p>
            Merci. La version {version} s&apos;appliquera à partir de la date d&apos;effet
            qu&apos;Axion-IA.com vous indiquera par e-mail.
          </p>
        </Bandeau>
        <RetourBoutons id={id} jeton={jeton} />
      </>
    ),
    decline: (
      <>
        <Bandeau fond="sable" titre="Vous gardez votre version actuelle">
          <p>
            C&apos;est noté : votre contrat continue de s&apos;appliquer sans changement
            {version === "2.13"
              ? ". La seule conséquence : les challenges publiés après votre refus ne s'appliquent pas à vous."
              : ", et cela n'a aucune conséquence pour vous."}{" "}
            Si vous changez d&apos;avis, répondez simplement à notre e-mail : nous vous proposerons
            à nouveau la mise à jour.
          </p>
        </Bandeau>
        <RetourBoutons id={id} jeton={jeton} />
      </>
    ),
  };
}
