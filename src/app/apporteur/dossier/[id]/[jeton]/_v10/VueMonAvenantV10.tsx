// « MON AVENANT » V10 : l'offre de priorité sur les demandes gardées. SERVEUR, zéro JavaScript client.
// L'écran n'AFFICHE que le texte : aucun envoi, aucun formulaire. Le bouton de signature est désactivé tant
// que `signatureOuverte` est faux (interrupteur éteint, son état par défaut).
import { estConsole, type ContexteEspace } from "../_vues/contexte";
import { Carte } from "./blocs/Carte";
import { EnTeteSection } from "./blocs/EnTeteSection";
import { LIEN } from "./compte/CartesCompte";
import { TEXTES_AVENANT_V10 as T } from "./textes-v10/avenant";

export interface PropsVueMonAvenantV10 {
  readonly ctx: ContexteEspace;
  /** Vrai seulement quand l'interrupteur de signature est allumé ; éteint par défaut. */
  readonly signatureOuverte?: boolean;
}

export function VueMonAvenantV10({
  ctx,
  signatureOuverte = false,
}: PropsVueMonAvenantV10): React.JSX.Element {
  const enConsole = estConsole(ctx);
  return (
    <div data-v10="avenant" className="mt-4 grid gap-5">
      <p className="text-fg-soft text-[18px] leading-relaxed">{T.intro}</p>

      <Carte>
        <EnTeteSection titre={T.offre.titre} phrase={T.offre.phrase} />
      </Carte>

      <Carte>
        <EnTeteSection titre={T.regle.titre} />
        <ul className="mt-3 grid list-disc gap-2 pl-6 text-[18px] leading-relaxed">
          {T.regle.lignes.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </Carte>

      <Carte>
        <EnTeteSection titre={T.sansReponse.titre} phrase={T.sansReponse.phrase} />
      </Carte>

      <p className="text-[18px] leading-relaxed">{T.facultatif}</p>

      <Carte>
        {/* Bouton TOUJOURS désactivé, même interrupteur allumé : l'action de signature et le texte contractuel
            complet n'existent pas encore (lot suivant). `signatureOuverte` ne change que la phrase d'état. */}
        <button
          type="button"
          disabled
          aria-disabled
          className="bg-terracotta inline-flex min-h-[56px] items-center justify-center rounded-xl px-6 text-[19px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {T.signature.action}
        </button>
        {signatureOuverte ? null : (
          <p className="text-fg-soft mt-3 text-[18px] leading-relaxed">{T.signature.fermee}</p>
        )}
      </Carte>

      {enConsole ? null : (
        <a href={`${ctx.base}/ma-page`} className={LIEN}>
          {T.retour}
        </a>
      )}
    </div>
  );
}
