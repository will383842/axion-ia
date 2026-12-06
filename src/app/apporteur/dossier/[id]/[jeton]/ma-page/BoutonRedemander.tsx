// « Redemander une mise en forme » (RED-3). Composant serveur, formulaire natif : zéro JavaScript
// client. Posé dans l'aperçu par l'écran « Ma page ». Aucun compteur, aucun délai affiché.
import { redemanderAmeliorationAction } from "./actions-amelioration";

export function BoutonRedemander({
  id,
  jeton,
  actif,
  limiteAtteinte,
}: {
  id: string;
  jeton: string;
  /** Interrupteur de la mise en forme allumé ; sinon rien n'est affiché. */
  actif: boolean;
  limiteAtteinte: boolean;
}) {
  if (!actif) return null;
  if (limiteAtteinte) {
    return (
      <p>
        Vous avez déjà demandé trois mises en forme ce mois-ci. Vous pouvez corriger le texte
        vous-même ou l&apos;envoyer tel quel.
      </p>
    );
  }
  return (
    <form action={redemanderAmeliorationAction} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="jeton" value={jeton} />
      <button type="submit">Redemander une mise en forme</button>
      <p className="text-fg-muted text-base">
        Facultatif. Vos réponses d&apos;origine sont toujours gardées.
      </p>
    </form>
  );
}
