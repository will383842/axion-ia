// « Factures et relevés » (E-05b) du nouveau design : un seul écran, deux sections (« Mes factures », « Mes relevés
// mensuels »), une carte par pièce. Composant SERVEUR, sans lecture ni écriture : la vue arrive DÉJÀ assemblée par
// les mêmes fonctions que l'ancienne page. Aucun montant n'est calculé ici : il est recopié de la vue (virement à
// venir ou commission unique de la facture) ou absent, jamais un zéro par défaut.
// Interrupteur éteint, cette vue n'est jamais appelée (une ligne dans la page). Mode console : lecture seule,
// les PDF deviennent du texte non cliquable.

import { libelleMois } from "@/features/apporteurs-reseau/autofacture-donnees";
import type {
  EspaceCommissionsVue,
  PieceVue,
} from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import type { ReleveDeLEspace } from "@/features/apporteurs-reseau/releve-mensuel/espace";

import { lienDocument, type ContexteEspace } from "../_vues/contexte";
import { LienInerte } from "../_vues/LienInerte";
import { CadreV10 } from "./CadreV10";
import { Carte } from "./blocs/Carte";
import { EnTeteSection } from "./blocs/EnTeteSection";
import { EtatVide } from "./blocs/EtatVide";
import { SousOngletsCommissions } from "./commissions/SousOngletsCommissions";
import { Icone } from "./icones";
import {
  dateLongue,
  euros,
  TEXTES_ANCIENS as A,
  TEXTES_FACTURES_V10 as T,
} from "./textes-v10/commissions";

const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 text-[17px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";
const PASTILLE = "inline-flex shrink-0 items-center rounded-full px-3 py-1 text-[16px] font-bold";

/**
 * Le montant hors taxes que la vue porte DÉJÀ pour cette facture : celui de son virement à venir, sinon celui de
 * l'unique commission qui la porte. Rien n'est additionné : plusieurs commissions sous un même numéro, ou un
 * montant non lisible, ne donnent aucun chiffre.
 */
function montantDeLaPiece(vue: EspaceCommissionsVue, p: PieceVue): number | null {
  if (p.genre !== "facture") return null;
  const virement = vue.virements.find((v) => v.numero === p.numero);
  if (virement) return virement.montants?.htCents ?? null;
  const portees = [...vue.entreprises.flatMap((e) => e.commissions), ...vue.horsEntreprise].filter(
    (c) => c.numeroFacture === p.numero,
  );
  return portees.length === 1 ? (portees[0]?.montantCents ?? null) : null;
}

function Telecharger({ href, aria, texte }: { href: string | null; aria: string; texte: string }) {
  if (href === null) return <LienInerte texte={texte} />;
  return (
    <a href={href} target="_blank" rel="noopener" aria-label={aria} className={LIEN}>
      <Icone nom="telecharger" taille={22} />
      {texte}
    </a>
  );
}

function CartePiece({
  contexte,
  vue,
  p,
}: {
  contexte: ContexteEspace;
  vue: EspaceCommissionsVue;
  p: PieceVue;
}) {
  const montant = montantDeLaPiece(vue, p);
  return (
    <li>
      <Carte className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <span
            className={`${PASTILLE} ${p.genre === "facture" ? "bg-terracotta-soft text-terracotta-deep" : "bg-sand text-fg"}`}
          >
            {p.genre === "facture" ? T.facture : T.avoir}
          </span>
          <p className="mt-2 text-[20px] font-extrabold break-words">{p.numero}</p>
          {/* Un avoir peut ne pas porter de date : seul son numéro paraît alors. */}
          {p.le ? <p className="text-fg-soft text-[18px]">{dateLongue(p.le)}</p> : null}
          {montant !== null ? (
            <>
              <p className="text-fg mt-1 text-[22px] font-extrabold">
                {T.montantHt(euros(montant))}
              </p>
              <p className="text-fg-soft text-[16px]">{A.netApresAvoirs}</p>
            </>
          ) : null}
        </div>
        <Telecharger
          href={lienDocument(contexte, `/factures/${p.numero}`)}
          aria={T.telechargerPieceAria(p.genre, p.numero)}
          texte={T.telecharger}
        />
      </Carte>
    </li>
  );
}

function CarteReleve({ contexte, r }: { contexte: ContexteEspace; r: ReleveDeLEspace }) {
  const mois = libelleMois(r.periode);
  return (
    <li>
      <Carte className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="text-[20px] font-extrabold break-words">
            {r.rang > 0 ? A.releveRectificatif(mois, r.rang) : A.releveDu(mois)}
          </p>
          <p className="text-fg-soft text-[16px]">{r.numero}</p>
        </div>
        <Telecharger
          href={lienDocument(contexte, `/releves/${r.numero}`)}
          aria={T.telechargerReleveAria(r.numero)}
          texte={T.telecharger}
        />
      </Carte>
    </li>
  );
}

export function VueFacturesV10({
  dossier,
  contexte,
  vue,
  releves,
}: {
  dossier: { id: string; prenom: string };
  contexte: ContexteEspace;
  vue: EspaceCommissionsVue;
  releves: readonly ReleveDeLEspace[];
}): React.JSX.Element {
  const rien = vue.pieces.length === 0 && releves.length === 0;
  return (
    <CadreV10
      actif="factures"
      base={contexte.base}
      id={dossier.id}
      {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : {})}
      prenom={dossier.prenom}
      titre={T.titre}
      contexte={contexte}
      sousOngletsParLaVue
    >
      <SousOngletsCommissions contexte={contexte} actif="factures" />
      <p className="text-fg-soft mt-3 text-[18px]">{T.intro}</p>

      {rien ? (
        <section className="mt-6">
          <EtatVide icone="fiche" phrase={T.videPhrase} />
          <p className="text-fg-soft mt-3 text-center text-[18px]">{T.videAide}</p>
        </section>
      ) : null}

      {vue.pieces.length > 0 ? (
        <section className="mt-8" aria-label={T.facturesTitre}>
          <EnTeteSection titre={T.facturesTitre} />
          <ul className="mt-3 grid gap-3">
            {vue.pieces.map((p) => (
              <CartePiece key={p.numero} contexte={contexte} vue={vue} p={p} />
            ))}
          </ul>
          {vue.tronque ? <p className="text-fg-soft mt-3 text-[18px]">{A.borne}</p> : null}
        </section>
      ) : null}

      {releves.length > 0 ? (
        <section className="mt-8" aria-label={T.relevesTitre}>
          <EnTeteSection titre={T.relevesTitre} phrase={A.relevePasUneFacture} />
          <ul className="mt-3 grid gap-3">
            {releves.map((r) => (
              <CarteReleve key={r.numero} contexte={contexte} r={r} />
            ))}
          </ul>
          <p className="text-fg-soft mt-3 text-[18px]">{T.relevesPhrase}</p>
        </section>
      ) : null}
    </CadreV10>
  );
}
