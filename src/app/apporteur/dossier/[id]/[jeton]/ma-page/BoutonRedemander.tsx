// « Redemander une mise en forme » (RED-3). Composant serveur, formulaire natif : zéro JavaScript
// client. Posé dans l'aperçu par l'écran « Ma page web ». Aucun compteur, aucun délai affiché.
import { redemanderAmeliorationAction } from "./actions-amelioration";
import { TEXTES_MA_PAGE_V2 as T } from "./textes-v2";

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
      <p className="mt-4 text-[16px]">
        Vous avez déjà demandé trois mises en forme ce mois-ci. Vous pouvez corriger le texte
        vous-même ou l&apos;envoyer tel quel.
      </p>
    );
  }
  return (
    <form action={redemanderAmeliorationAction} className="mt-4 space-y-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="jeton" value={jeton} />
      <button
        type="submit"
        className="text-terracotta-deep inline-flex min-h-[48px] items-center text-[17px] font-bold underline underline-offset-4"
      >
        {T.redemander}
      </button>
      <p className="text-fg-muted text-base">
        Facultatif. Vos réponses d&apos;origine sont toujours gardées.
      </p>
    </form>
  );
}
