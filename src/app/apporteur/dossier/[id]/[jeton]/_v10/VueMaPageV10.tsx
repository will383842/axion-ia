// « MA PAGE » V10 : l'écran de la page publique de l'apporteur. SERVEUR, zéro JavaScript client. Il montre
// l'état de la page, ses actions (liens vers les écrans existants) et mène à « Mon avenant ». Vue
// administrateur : lecture seule, aucun lien à jeton.
import { estConsole, type ContexteEspace } from "../_vues/contexte";
import { LienInerte } from "../_vues/LienInerte";
import { BoutonPrincipal } from "./blocs/BoutonPrincipal";
import { Carte } from "./blocs/Carte";
import { EnTeteSection } from "./blocs/EnTeteSection";
import { LIEN } from "./compte/CartesCompte";
import { TEXTES_MA_PAGE_V10 as T } from "./textes-v10/ma-page";

export type EtatMaPageV10 = "en_ligne" | "en_preparation" | "a_commencer";

export interface PropsVueMaPageV10 {
  readonly ctx: ContexteEspace;
  readonly etat: EtatMaPageV10;
  /** Adresse publique de la page, quand elle est en ligne. */
  readonly lienPublic?: string | null;
}

const PHRASE_ETAT: Record<EtatMaPageV10, string> = {
  en_ligne: T.etat.enLigne,
  en_preparation: T.etat.enPreparation,
  a_commencer: T.etat.aCommencer,
};

export function VueMaPageV10({
  ctx,
  etat,
  lienPublic = null,
}: PropsVueMaPageV10): React.JSX.Element {
  const enConsole = estConsole(ctx);
  const hrefModifier = `${ctx.base}/ma-page`;
  const hrefAvenant = `${ctx.base}/avenant-page`;
  return (
    <div data-v10="ma-page" className="mt-4 grid gap-5">
      <p className="text-fg-soft text-[18px] leading-relaxed">{T.intro}</p>

      <Carte>
        <EnTeteSection titre={T.etat.titre} />
        <p className="mt-3 text-[18px] leading-relaxed">{PHRASE_ETAT[etat]}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          {enConsole ? (
            <LienInerte texte={etat === "a_commencer" ? T.actions.commencer : T.actions.modifier} />
          ) : (
            <BoutonPrincipal href={hrefModifier}>
              {etat === "a_commencer" ? T.actions.commencer : T.actions.modifier}
            </BoutonPrincipal>
          )}
          {etat === "en_ligne" && lienPublic ? (
            enConsole ? (
              <LienInerte texte={T.actions.ouvrir} />
            ) : (
              <a href={lienPublic} className={LIEN} target="_blank" rel="noopener">
                {T.actions.ouvrir}
              </a>
            )
          ) : null}
        </div>
      </Carte>

      <Carte>
        <EnTeteSection titre={T.demandes.titre} phrase={T.demandes.phrase} />
        <div className="mt-3">
          {enConsole ? (
            <LienInerte texte={T.demandes.lien} />
          ) : (
            <a href={hrefAvenant} className={LIEN}>
              {T.demandes.lien}
            </a>
          )}
        </div>
      </Carte>

      {enConsole ? null : (
        <a href={ctx.base} className={LIEN}>
          {T.retour}
        </a>
      )}
    </div>
  );
}
