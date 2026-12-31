import type { VirementAVenirVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import { lienTelechargement } from "@/lib/content-disposition";

import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { LienInerte } from "../../_vues/LienInerte";
import { Carte } from "../blocs/Carte";
import {
  dateAffichable,
  dateLongue,
  echeancePassee,
  euros,
  TEXTES_ANCIENS as A,
  TEXTES_COMMISSIONS_V10 as T,
  TEXTES_VERSEMENT_AU_DIX as D,
} from "../textes-v10/commissions";
import { Signe } from "./Repli";

/**
 * Le virement à venir, en chiffre clé : le montant hors taxes que la vue porte déjà, puis les phrases de
 * l'ancienne page (TVA, toutes taxes comprises, avoirs déduits, échéance), mot pour mot. Rien n'est
 * additionné ni recalculé ; plusieurs virements = plusieurs cartes, jamais un total. Serveur.
 */
export function ChiffreProchainVersement({
  v,
  contexte,
  principal = false,
  titre,
  sansMontant = false,
  detailReplie = false,
  auDix = false,
}: {
  /** Contrat 2.13 : « au plus tard le 10 du mois qui suit », au lieu de 30 jours. */
  auDix?: boolean;
  v: VirementAVenirVue;
  contexte: ContexteEspace;
  principal?: boolean;
  /** `null` : pièce listée sous le total du versement, sans titre ni grand montant. */
  titre?: null;
  /** Le montant est déjà écrit en grand dans la tête de page. */
  sansMontant?: boolean;
  /** Style B : la TVA, les avoirs et la règle passent dans un repli ; montant, facture et date restent. */
  detailReplie?: boolean;
}) {
  const m = v.montants;
  const dateMax = dateAffichable(v.echeanceLe, v.factureLe);
  const href = lienDocument(contexte, `/factures/${v.numero}`);
  const regime =
    m === null ? null : (
      <p className={detailReplie ? "" : "mt-3 text-[18px]"}>
        {v.regime === "assujetti" && m.tvaCents !== null
          ? A.assujetti(euros(m.htCents), euros(m.tvaCents), euros(m.ttcCents))
          : A.franchise(euros(m.htCents))}
      </p>
    );
  const regle = v.versement ? null : v.prime ? (
    <p className="text-[18px]">{T.virementPrime}</p>
  ) : dateMax && echeancePassee(dateMax) ? null : (
    <p className="text-[18px]">{auDix ? D.virementGroupe : T.virementGroupe}</p>
  );
  return (
    <Carte {...(principal ? { className: "bg-terracotta-soft" } : {})}>
      {titre === null ? null : (
        <p className="text-fg-soft text-[18px] font-bold">
          {principal ? T.prochainVersement : T.autreVersement}
        </p>
      )}
      {m === null ? (
        <p className="mt-1 text-[22px] font-extrabold">{A.montantEnVerification}</p>
      ) : (
        <>
          {sansMontant ? null : (
            <p
              className={`text-fg mt-1 leading-none font-extrabold ${principal ? "text-[clamp(2.25rem,1.6rem+2vw,3.5rem)]" : "text-[22px]"}`}
            >
              {euros(m.htCents)}{" "}
              <span className="text-fg-soft text-[18px] font-bold">{T.hors}</span>
            </p>
          )}
          {detailReplie ? null : regime}
        </>
      )}
      <p className="mt-1 text-[18px]">{A.factureDu(v.numero, dateLongue(v.factureLe))}</p>
      {detailReplie ? null : <p className="text-fg-soft text-[18px]">{A.netApresAvoirs}</p>}
      {detailReplie ? null : regle}
      {v.versement ? (
        <p className="text-[18px]">{v.versement}</p>
      ) : v.prime ? (
        <p className="text-[18px]">{A.echeance(dateLongue(v.echeanceLe))}</p>
      ) : dateMax && echeancePassee(dateMax) ? (
        <p className="text-[18px]">{T.sansDateDeVersement}</p>
      ) : dateMax ? (
        <p className="text-[18px]">{T.auPlusTardLe(dateLongue(dateMax))}</p>
      ) : null}
      {detailReplie ? (
        <details>
          <summary className="text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] cursor-pointer list-none items-center gap-2 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
            <span className="underline underline-offset-4">{T.detailVersement}</span>
            <Signe />
          </summary>
          <div className="grid gap-1 text-[18px]">
            {regime}
            <p>{A.netApresAvoirs}</p>
            {regle}
          </div>
        </details>
      ) : null}
      {v.factureRecue ? null : href === null ? (
        <LienInerte texte={`↓ ${A.telechargerFacture(v.numero)}`} />
      ) : (
        <a
          href={lienTelechargement(href)}
          target="_blank"
          rel="noopener"
          className="text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
        >
          ↓ {A.telechargerFacture(v.numero)}
        </a>
      )}
    </Carte>
  );
}
