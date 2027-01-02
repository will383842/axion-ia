// « Factures et relevés » (E-05b) du nouveau design : un seul écran, deux sections (« Mes factures », « Mes relevés
// mensuels »), une carte par pièce. Composant SERVEUR, sans lecture ni écriture : la vue arrive DÉJÀ assemblée par
// les mêmes fonctions que l'ancienne page. Les montants arrivent des totaux FIGÉS de chaque pièce
// (`design-v10/montants-pieces.ts`) ; inconnus, ils sont absents, jamais un zéro par défaut.
// Interrupteur éteint, cette vue n'est jamais appelée (une ligne dans la page). Mode console : lecture seule,
// les PDF deviennent du texte non cliquable.

import { libelleMois } from "@/features/apporteurs-reseau/autofacture-donnees";
import type {
  EspaceCommissionsVue,
  PieceVue,
} from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import type { ReleveDeLEspace } from "@/features/apporteurs-reseau/releve-mensuel/espace";
import { moisDuPaiement, moisSuivant } from "@/features/apporteurs-reseau/versement-mensuel-regles";
import { lienTelechargement } from "@/lib/content-disposition";

import { lienDocument, type ContexteEspace } from "../_vues/contexte";
import { LienInerte } from "../_vues/LienInerte";
import { CadreV10 } from "./CadreV10";
import { Carte } from "./blocs/Carte";
import { DateCalendrier } from "./blocs/DateCalendrier";
import { Contrat } from "./blocs/dessins";
import { EtatVide } from "./blocs/EtatVide";
import { Repli } from "./commissions/Repli";
import { SousOngletsCommissions } from "./commissions/SousOngletsCommissions";
import { TEXTES_MONTANTS_PIECES as M } from "./factures/textes";
import { versementsParMois, type MoisVerse } from "./factures/versements-par-mois";
import { TEXTES_VERSEMENTS_V10 as V } from "./textes-v10/versements";
import type {
  EtatPiece,
  MontantPiece,
  MontantsPieces,
} from "@/features/apporteurs-reseau/design-v10/montants-pieces";
import { Icone } from "./icones";
import {
  dateLongue,
  euros,
  TEXTES_ANCIENS as A,
  TEXTES_COMMISSIONS_V10 as C,
  TEXTES_FACTURES_V10 as T,
} from "./textes-v10/commissions";

const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";
const PASTILLE = "inline-flex shrink-0 items-center rounded-full px-3 py-1 text-[18px] font-bold";

/**
 * Les montants d'une carte : ceux des totaux figés de la pièce (`design-v10/montants-pieces.ts`). Facture avec avoir : le
 * montant de la facture, l'avoir à part, puis le net. Aucun montant connu : rien.
 */
function Montants({ m }: { m: MontantPiece }) {
  const avecAvoir = m.genre === "facture" && m.avoirsHtCents > 0;
  return (
    <>
      <p className="text-fg mt-1 text-[22px] font-extrabold">{T.montantHt(euros(m.htCents))}</p>
      {m.genre === "facture" && avecAvoir ? (
        <>
          <p className="text-fg text-[18px]">{M.avoirsDeduits(euros(m.avoirsHtCents))}</p>
          <p className="text-fg text-[22px] font-extrabold">
            {M.netApresAvoirs(euros(m.netHtCents))}
          </p>
        </>
      ) : null}
    </>
  );
}

function Telecharger({ href, aria, texte }: { href: string | null; aria: string; texte: string }) {
  if (href === null) return <LienInerte texte={texte} />;
  return (
    <a
      href={lienTelechargement(href)}
      target="_blank"
      rel="noopener"
      aria-label={aria}
      className={LIEN}
    >
      <Icone nom="telecharger" taille={22} />
      {texte}
    </a>
  );
}

function CartePiece({
  contexte,
  etat,
  montant,
  p,
}: {
  contexte: ContexteEspace;
  etat: EtatPiece | undefined;
  montant: MontantPiece | undefined;
  p: PieceVue;
}) {
  return (
    <li>
      <Carte className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <span
            className={`${PASTILLE} ${p.genre === "facture" ? "bg-terracotta-soft text-terracotta-deep" : "bg-sand text-fg"}`}
          >
            {p.genre === "facture" ? T.facture : T.avoir}
          </span>
          {etat ? (
            <span
              data-etat-facture={p.numero}
              className={`${PASTILLE} ml-2 ${etat === "payee" ? "bg-[var(--color-pep-vert-soft)] text-[var(--color-pep-vert)]" : "text-ink bg-[var(--color-pep-safran)]"}`}
            >
              {etat === "payee" ? T.payee : T.aVenir}
            </span>
          ) : null}
          <p className="mt-2 text-[20px] font-extrabold break-words">{p.numero}</p>
          {/* Un avoir peut ne pas porter de date : seul son numéro paraît alors. */}
          {p.le ? <p className="text-fg-soft text-[18px]">{dateLongue(p.le)}</p> : null}
          {montant ? <Montants m={montant} /> : null}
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
          <p className="text-fg-soft text-[18px]">{r.numero}</p>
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

function CarteMoisVerse({
  contexte,
  m,
  moisEnCours,
}: {
  contexte: ContexteEspace;
  m: MoisVerse;
  /** « AAAA-MM », jour de Paris. */
  moisEnCours: string;
}) {
  // Le relevé n'est promis que pour le mois en cours et le précédent : au-delà, il ne viendra peut-être pas.
  const releveAttendu = m.mois === moisEnCours || moisSuivant(m.mois) === moisEnCours;
  // Le jour du virement, tel que lu : la feuille de calendrier ne montre que le premier, la phrase les dit tous.
  const [jour = "", ...reste] = m.dates[0] ? dateLongue(m.dates[0]).split(" ") : [];
  return (
    <li data-versement={m.mois}>
      <div className="sb-bloc h-full" data-fond="vertdoux">
        {jour ? (
          <DateCalendrier entete={T.verseLe} jour={jour} mois={reste.join(" ")} ton="vert" />
        ) : null}
        <p className="text-[20px] font-extrabold">{V.versementDe(libelleMois(m.mois))}</p>
        {m.dates.length > 0 ? (
          <p className="text-fg-soft text-[18px]">{V.versesLe(m.dates.map(dateLongue))}</p>
        ) : null}
        {m.releve || releveAttendu ? (
          <p className="text-fg mt-1 text-[22px] font-extrabold">
            {m.releve ? V.totalVire(euros(m.releve.viresTtcCents ?? 0)) : V.totalSurLeReleve}
          </p>
        ) : null}
        {m.factures.length > 0 ? (
          <Repli titre={`${V.facturesDedans} (${m.factures.length})`}>
            <ul className="bg-paper text-fg rounded-2xl px-5 py-3 text-[18px]">
              {m.factures.map((n) => (
                <li key={n} className="break-words">
                  {T.libelleFacture(n)}
                </li>
              ))}
            </ul>
          </Repli>
        ) : null}
        {m.releve ? (
          <div className="mt-2">
            <p className="text-fg-soft text-[18px]">{m.releve.numero}</p>
            <Telecharger
              href={lienDocument(contexte, `/releves/${m.releve.numero}`)}
              aria={T.telechargerReleveAria(m.releve.numero)}
              texte={T.telecharger}
            />
          </div>
        ) : null}
      </div>
    </li>
  );
}

export function VueFacturesV10({
  dossier,
  contexte,
  vue,
  releves,
  montants,
  etats,
  maintenant = new Date(),
}: {
  dossier: { id: string; prenom: string; signeParSocieteAt?: Date | null };
  contexte: ContexteEspace;
  vue: EspaceCommissionsVue;
  releves: readonly ReleveDeLEspace[];
  /** Montants par numéro de pièce, lus dans les totaux figés. Absent d'un numéro : rien. */
  montants: MontantsPieces;
  /** « Payée » ou « À venir » par numéro de facture, lu en base. Absent d'un numéro : rien. */
  etats?: ReadonlyMap<string, EtatPiece> | undefined;
  maintenant?: Date;
}): React.JSX.Element {
  const { mois, autresReleves } = versementsParMois(vue, releves);
  const rien = vue.pieces.length === 0 && releves.length === 0 && mois.length === 0;
  return (
    <CadreV10
      actif="factures"
      base={contexte.base}
      id={dossier.id}
      {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : {})}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={T.titre}
      contexte={contexte}
      bandeau={{ decor: <Contrat className="sb-decor sb-decor-bandeau" /> }}
      sousOngletsParLaVue
    >
      <SousOngletsCommissions contexte={contexte} actif="factures" />
      <Repli titre={C.commentTitre} className="mt-4">
        <div className="sb-bloc" data-fond="blanc">
          <p>{T.intro}</p>
        </div>
      </Repli>

      {rien ? (
        <section className="mt-6">
          <EtatVide icone="fiche" phrase={T.videPhrase} />
          <p className="text-fg-soft mt-3 text-center text-[18px]">{T.videAide}</p>
        </section>
      ) : null}

      {mois.length > 0 ? (
        <section className="mt-4" aria-label={V.versementsTitre}>
          <h2 className="font-extrabold">{V.versementsTitre}</h2>
          <ul className="mt-3 grid gap-3 min-[900px]:grid-cols-2">
            {mois.map((m) => (
              <CarteMoisVerse
                key={m.mois}
                contexte={contexte}
                m={m}
                moisEnCours={moisDuPaiement(maintenant)}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {vue.pieces.length > 0 ? (
        <section className="mt-6" aria-label={T.facturesTitre}>
          <h2 className="font-extrabold">{T.facturesTitre}</h2>
          <ul className="mt-3 grid gap-3">
            {vue.pieces.map((p) => (
              <CartePiece
                key={p.numero}
                contexte={contexte}
                etat={etats?.get(p.numero)}
                montant={montants.get(p.numero)}
                p={p}
              />
            ))}
          </ul>
          {vue.tronque ? <p className="text-fg-soft mt-3 text-[18px]">{A.borne}</p> : null}
        </section>
      ) : null}

      {autresReleves.length > 0 ? (
        <section className="mt-6" aria-label={T.relevesTitre}>
          <h2 className="font-extrabold">{T.relevesTitre}</h2>
          <p className="text-fg-soft text-[18px]">{A.relevePasUneFacture}</p>
          <ul className="mt-3 grid gap-3">
            {autresReleves.map((r) => (
              <CarteReleve key={r.numero} contexte={contexte} r={r} />
            ))}
          </ul>
          <p className="text-fg-soft mt-3 text-[18px]">{T.relevesPhrase}</p>
        </section>
      ) : null}
    </CadreV10>
  );
}
