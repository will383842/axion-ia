// Corps de « Factures et relevés » dans le nouveau design (V10, lot IMP-14), LECTURE SEULE.
//
// Composant SERVEUR, sans état ni JavaScript client : les pièces arrivent déjà lues par
// `lireEspaceCommissions` et `relevesDeLEspace` (mêmes fonctions que la page actuelle). Il ne
// calcule aucun montant et ne retire jamais la TVA : il affiche le régime de la fiche et la
// date d'encaissement retenue par `autofacture-donnees.ts`.
//
// ⚠️ NON BRANCHÉ : la page `factures/page.tsx` est dans la PR #3537 (zone interdite à ce lot).
// Le branchement (cadre `CadreV10`, onglets, interrupteur) reste à faire après sa fusion.
// Mode console : aucun jeton, les PDF deviennent du texte non cliquable.

import { dateEncaissementRetenue } from "@/features/apporteurs-reseau/autofacture-donnees";
import type { RegimeTvaAffiche } from "@/features/apporteurs-reseau/design-v10/regles-affichees";
import type {
  EspaceCommissionsVue,
  PieceVue,
} from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import type { ReleveDeLEspace } from "@/features/apporteurs-reseau/releve-mensuel/espace";

import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { LienInerte } from "../../_vues/LienInerte";
import { SectionRelevesVue } from "../../_vues/SectionRelevesVue";
import { Carte } from "../blocs/Carte";
import { EtatVide } from "../blocs/EtatVide";
import { phraseTva, TEXTES_FACTURES_V10 as T } from "./textes";

const LIEN =
  "text-terracotta-deep inline-flex min-h-[44px] items-center gap-2 text-[17px] font-bold underline underline-offset-4";

const PASTILLE = "inline-flex shrink-0 items-center rounded-full px-3 py-1 text-[14px] font-bold";

const dateLongue = (d: Date) =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

/** Date d'encaissement retenue (`autofacture-donnees.ts`) d'une facture datée ; `null` pour un avoir. */
function encaissementAffiche(piece: PieceVue): string | null {
  if (piece.genre !== "facture" || !piece.le) return null;
  return dateLongue(dateEncaissementRetenue(piece.le));
}

export function CorpsFacturesV10({
  contexte,
  vue,
  releves,
  regimeTva,
}: {
  contexte: ContexteEspace;
  vue: Pick<EspaceCommissionsVue, "pieces" | "tronque">;
  releves: readonly ReleveDeLEspace[];
  /** Régime de TVA de la fiche. `null` : inconnu, la page n'en dit rien. */
  regimeTva: RegimeTvaAffiche | null;
}): React.JSX.Element {
  return (
    <div data-v10="factures">
      <p className="text-fg-soft mt-2 text-[16px] leading-relaxed">
        {T.intro} {T.numeroSerie} {T.dateEncaissement}
      </p>
      <p className="text-fg-soft mt-2 text-[16px] leading-relaxed">
        {T.commissionDue} {T.versement}
      </p>
      <p className="text-fg-soft mt-2 text-[16px] leading-relaxed">
        {phraseTva(regimeTva)} {T.regimeFige}
      </p>

      <section className="mt-5" aria-labelledby="pieces-v10">
        <h2 id="pieces-v10" className="font-serif text-[22px] font-medium">
          {T.piecesTitre}
        </h2>
        {vue.pieces.length === 0 ? (
          <EtatVide icone="fiche" phrase={T.aucunePiece} />
        ) : (
          <ul className="mt-2 grid gap-3">
            {vue.pieces.map((p) => {
              const lien = lienDocument(contexte, `/factures/${p.numero}`);
              const encaisse = encaissementAffiche(p);
              return (
                <li key={p.numero}>
                  <Carte className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span
                        className={`${PASTILLE} ${
                          p.genre === "facture"
                            ? "bg-terracotta-soft text-terracotta-deep"
                            : "bg-sand text-fg"
                        }`}
                      >
                        {p.genre === "facture" ? T.facture : T.avoir}
                      </span>
                      <p className="mt-1 truncate text-[17px] font-bold">
                        {p.genre === "facture"
                          ? T.factureNumero(p.numero)
                          : T.avoirNumero(p.numero)}
                      </p>
                      {/* Un avoir peut ne pas porter de date : on n'affiche alors que son numéro. */}
                      {p.genre === "facture" && p.le ? (
                        <p className="text-fg-soft text-[16px]">{T.emiseLe(dateLongue(p.le))}</p>
                      ) : null}
                      {encaisse ? (
                        <p className="text-fg-soft text-[16px]">{T.encaissementLe(encaisse)}</p>
                      ) : null}
                    </div>
                    {lien === null ? (
                      <LienInerte texte={T.telechargerPdf} />
                    ) : (
                      <a href={lien} target="_blank" rel="noopener" className={LIEN}>
                        {T.telechargerPdf}
                      </a>
                    )}
                  </Carte>
                </li>
              );
            })}
          </ul>
        )}
        {vue.tronque ? <p className="text-fg-soft mt-2 text-[16px]">{T.borne}</p> : null}
      </section>

      <SectionRelevesVue contexte={contexte} releves={releves} />
    </div>
  );
}
