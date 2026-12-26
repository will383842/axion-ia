// Ce qu'un résilié retrouve sur « Mes commissions » (lot 3-B) : retour à l'accueil, factures et avoirs,
// relevés envoyés, grille. Mêmes textes et mêmes liens que l'espace actuel ; les routes PDF revérifient
// l'accès. Composant SERVEUR, sans lecture : tout arrive de la vue.

import { libelleMois } from "@/features/apporteurs-reseau/autofacture-donnees";
import type { EspaceCommissionsVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import type { ReleveDeLEspace } from "@/features/apporteurs-reseau/releve-mensuel/espace";

import { lienDocument, lienOnglet, type ContexteEspace } from "../../_vues/contexte";
import { LienInerte } from "../../_vues/LienInerte";
import { dateLongue, TEXTES_ANCIENS as A } from "../textes-v10/commissions";

const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";
const TITRE = "text-fg text-[24px] leading-tight font-extrabold md:text-[28px]";
const CARTE = "bg-paper border-border rounded-2xl border p-4 text-[18px]";

function Pdf({
  contexte,
  chemin,
  texte,
}: {
  contexte: ContexteEspace;
  chemin: string;
  texte: string;
}) {
  const href = lienDocument(contexte, chemin);
  if (href === null) return <LienInerte texte={`↓ ${texte}`} />;
  return (
    <a href={href} target="_blank" rel="noopener" className={LIEN}>
      ↓ {texte}
    </a>
  );
}

export function RetourAccueil({ contexte }: { contexte: ContexteEspace }) {
  return (
    <a href={lienOnglet(contexte, "")} className={LIEN}>
      {A.retour}
    </a>
  );
}

export function LienGrille({ contexte }: { contexte: ContexteEspace }) {
  const href = lienDocument(contexte, "/commissions");
  if (href === null) return <LienInerte texte={`${A.grille} →`} />;
  return (
    <a href={href} className={`${LIEN} mt-2`}>
      {A.grille} →
    </a>
  );
}

export function PiecesDuResilie({
  contexte,
  vue,
  releves,
}: {
  contexte: ContexteEspace;
  vue: Pick<EspaceCommissionsVue, "pieces" | "tronque">;
  releves: readonly ReleveDeLEspace[];
}) {
  return (
    <>
      <section className="mt-8" aria-labelledby="pieces">
        <h2 id="pieces" className={TITRE}>
          {A.piecesTitre}
        </h2>
        {vue.pieces.length === 0 ? (
          <p className="text-fg-soft mt-2 text-[18px]">{A.aucuneFacture}</p>
        ) : (
          <ul className="mt-3 grid gap-3">
            {vue.pieces.map((p) => (
              <li key={p.numero} className={CARTE}>
                <p className="font-bold break-words">
                  {p.genre === "facture" && p.le
                    ? A.factureDu(p.numero, dateLongue(p.le))
                    : p.genre === "facture"
                      ? p.numero
                      : A.avoirDu(p.numero)}
                </p>
                <Pdf
                  contexte={contexte}
                  chemin={`/factures/${p.numero}`}
                  texte={
                    p.genre === "facture"
                      ? A.telechargerFacture(p.numero)
                      : A.telechargerAvoir(p.numero)
                  }
                />
              </li>
            ))}
          </ul>
        )}
        {vue.tronque ? <p className="text-fg-soft mt-3 text-[18px]">{A.borne}</p> : null}
      </section>

      {releves.length > 0 ? (
        <section className="mt-8" aria-labelledby="releves">
          <h2 id="releves" className={TITRE}>
            {A.relevesTitre}
          </h2>
          <p className="text-fg-soft mt-2 text-[18px]">{A.relevePasUneFacture}</p>
          <ul className="mt-3 grid gap-3">
            {releves.map((r) => (
              <li key={r.numero} className={CARTE}>
                <p className="font-bold">
                  {r.rang > 0
                    ? A.releveRectificatif(libelleMois(r.periode), r.rang)
                    : A.releveDu(libelleMois(r.periode))}
                </p>
                <Pdf
                  contexte={contexte}
                  chemin={`/releves/${r.numero}`}
                  texte={A.telechargerReleve(r.numero)}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
