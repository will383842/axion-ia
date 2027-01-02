import type {
  CommissionVue,
  EntrepriseVue,
} from "@/features/apporteurs-reseau/espace-commissions-assemblage";

import { lienTelechargement } from "@/lib/content-disposition";
import {
  texteEtatAvecResteV10 as texteEtatAvecReste,
  texteEtatV10 as texteEtatDeclaration,
} from "../textes-v10/etats";
import type { OrigineAffichee } from "@/features/apporteurs-reseau/origine-vente-types";
import { texteVerification } from "@/features/apporteurs-reseau/textes-verification";

import { lienDocument, lienOnglet, type ContexteEspace } from "../../_vues/contexte";
import { LienInerte } from "../../_vues/LienInerte";
import { Facade } from "../blocs/dessins";
import { initiales } from "../blocs/PastilleInitiales";
import { Icone } from "../icones";
import {
  dateAffichable,
  dateLongue,
  euros,
  texteEtat,
  TEXTES_ANCIENS,
  TEXTES_COMMISSIONS_V10 as T,
  TEXTES_SANS_DATE as S,
} from "../textes-v10/commissions";
import type { PrimeExpliquee } from "./lecture-challenges";
import { Signe } from "./Repli";
import { TiroirPourquoi } from "./TiroirPourquoi";
import { TEXTES_VERSEMENTS_V10 as V } from "../textes-v10/versements";
import { TEXTES_DECLARATION } from "../../textes-declaration";

const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

type EntrepriseLigne = Pick<
  EntrepriseVue,
  "denomination" | "presenteeLe" | "etat" | "jusquAu" | "valideeLe" | "rendezVousPris"
> &
  Partial<Pick<EntrepriseVue, "joursRestants" | "droitGarde">>;

/** L'état de l'entreprise et sa date, mêmes mots que « Vos déclarations » (jours restants compris, V-04). */
export function texteDeLEntreprise(e: Omit<EntrepriseLigne, "denomination">): string {
  if (e.droitGarde) return TEXTES_DECLARATION.droitGarde;
  const phrase =
    e.etat === "reservee" && e.rendezVousPris
      ? texteEtatAvecReste(e.etat, e.jusquAu, null, dateLongue, true)
      : e.etat === "reservee" || e.etat === "a_l_etude"
        ? texteEtatAvecReste(e.etat, e.jusquAu, e.joursRestants, dateLongue)
        : texteEtatDeclaration(e.etat, e.jusquAu, dateLongue, e.valideeLe);
  return e.valideeLe && e.etat !== "validee"
    ? `${T.protectionObtenue(dateLongue(e.valideeLe))} · ${phrase}`
    : phrase;
}

/** Annulée, retenue, sans commission : rien ne sera versé. */
export const sansVersement = (c: Pick<CommissionVue, "etat">): boolean =>
  c.etat === "annulee" || c.etat === "retenue" || c.etat === "sans_commission";

/** Le mot de la pastille et son icône : un état terminé n'est jamais dit « En cours ». */
function pastilleDe(c: CommissionVue): { mot: string; fini: boolean } {
  switch (c.etat) {
    case "versee":
      return { mot: T.pastille.versee, fini: true };
    case "reprise_deduite":
      return c.verseeLe
        ? { mot: T.pastille.deduite, fini: true }
        : { mot: T.pastille.aDeduire, fini: false };
    case "reprise_a_deduire":
      return { mot: T.pastille.aDeduire, fini: false };
    case "facturee":
      return { mot: T.pastille.facturee, fini: false };
    case "facture_a_envoyer":
    case "facture_a_controler":
      return { mot: T.pastille.primeValidee, fini: false };
    case "due":
      return { mot: c.prime ? T.pastille.primeDue : T.pastille.due, fini: false };
    case "suspendue":
    case "suspendue_recompte":
    case "suspendue_paiement":
      return { mot: T.pastille.suspendue, fini: false };
    case "annulee":
      return { mot: T.pastille.annulee, fini: false };
    case "retenue":
      return { mot: T.pastille.retenue, fini: false };
    case "sans_commission":
      return { mot: T.pastille.sansCommission, fini: false };
    default:
      return { mot: T.pastille.autre, fini: false };
  }
}

/** Le texte d'état d'une ligne : celui de l'ancienne page, mot pour mot. `null` : ligne masquée. */
export function texteDeLaLigne(c: CommissionVue, auDix = false): string | null {
  // Aucune date sur une ligne en examen ou sans date : la carte dit la même chose que son tiroir.
  // Une prime tient sa date du règlement du challenge : jamais celle de la facture à côté.
  // Facture reçue : l'échéance fixée au contrôle part de la réception, pas de la date écrite par la personne.
  const sansDate =
    (Boolean(c.prime) && !c.factureRecue) ||
    c.versementSansDate === true ||
    c.verification?.phase === "en_cours";
  const echeance = sansDate
    ? null
    : // Contrat au 10 du mois suivant : la date due dépasse souvent 30 jours, elle se dit.
      c.factureRecue || auDix
      ? c.echeanceLe
      : dateAffichable(c.echeanceLe, c.factureLe);
  return texteEtat(c.etat, {
    facture: c.numeroFacture,
    factureLe: c.factureLe ? dateLongue(c.factureLe) : null,
    echeanceLe: echeance ? dateLongue(echeance) : null,
    verseeLe: c.verseeLe ? dateLongue(c.verseeLe) : null,
    avoir: c.numeroAvoir,
    montant: c.montantCents !== null ? euros(c.montantCents) : null,
    piecesAttendues: c.piecesAttendues,
    sansDate: c.versementSansDate,
    auDix,
    accordPossible: c.accordPossible,
  });
}

/**
 * Pour une ligne sans date de versement promise : ce qui manque. `null` : la ligne le dit déjà, porte sa pièce
 * (et sa date), ou la raison ne se dit pas (virements gelés, examen).
 */
function ceQuiManque(c: CommissionVue, piecesRecues: boolean): string | null {
  if (c.versementSansDate || c.verification?.phase === "en_cours") return null;
  switch (c.etat) {
    case "due":
    case "a_preciser":
      return S.facture;
    case "en_attente_pieces":
      return piecesRecues ? null : S.piece;
    case "suspendue_paiement":
      return S.client;
    default:
      return null;
  }
}

/**
 * Une ligne de commission : une carte sur téléphone, trois colonnes au-dessus de 768 px. Montant lu de la
 * vue (jamais recalculé), état en mots avec icône, téléchargement de la facture, puis le tiroir. Serveur.
 */
export function LigneCommission({
  c,
  entreprise,
  contexte,
  auDix = false,
  piecesRecues = false,
  origine,
  prime,
  facade = true,
  hrefDepot,
}: {
  c: CommissionVue;
  entreprise: EntrepriseLigne | null;
  contexte: ContexteEspace;
  /** Versement mensuel, contrat 2.13. */
  auDix?: boolean;
  /** Les pièces du versement sont déposées, à nous de les vérifier : on ne les redemande pas. */
  piecesRecues?: boolean;
  /** Étiquette d'origine (lot 5-E8). Absente : rien de plus qu'avant. */
  origine?: OrigineAffichee | undefined;
  /** Explication d'une prime (lot 5-E8), transmise au tiroir. */
  prime?: PrimeExpliquee | null | undefined;
  /** Hors du cadre du nouvel espace (contrat terminé), le dessin n'est pas habillé : on ne le pose pas. */
  facade?: boolean;
  /** Où déposer une pièce ; absent : « Mes documents ». Un contrat terminé n'y a pas accès. */
  hrefDepot?: string;
}) {
  // Une prime n'est pas une commission : ni « Commission due » ni « facture en préparation de commission ».
  const phrase = texteDeLaLigne(c, auDix);
  if (!phrase) return null;
  const texteCommun = piecesRecues ? V.piecesEnVerification(phrase) : phrase;
  const texte = c.factureRefusee
    ? V.factureRefusee(c.factureRefusee.motif)
    : c.prime
      ? texteCommun
          .replace(/^Commission due/, "Prime due")
          .replace(/^Cette commission/, "Cette prime")
      : piecesRecues && c.etat === "en_attente_pieces"
        ? V.piecesRecues
        : texteCommun;
  // « Journée IA », conférence, site web : le produit dit par la règle quand la ligne n'en porte pas.
  const nature = c.nature ?? c.pourquoi?.produit ?? null;
  const payeeLe = entreprise ? c.pourquoi?.paiementIntegralLe : null;
  const attendPiece = c.piecesAttendues || c.etat === "en_attente_pieces";
  const reprise = c.etat === "reprise_a_deduire" || c.etat === "reprise_deduite";
  const pastille = pastilleDe(c);
  const manque = ceQuiManque(c, piecesRecues);
  const href =
    c.numeroFacture && (c.etat === "facturee" || c.etat === "versee")
      ? lienDocument(contexte, `/factures/${c.numeroFacture}`)
      : null;
  const libelleFacture = c.numeroFacture ? TEXTES_ANCIENS.telechargerFacture(c.numeroFacture) : "";
  return (
    <li
      data-fond="blanc"
      // Trois colonnes seulement avec la place : jamais après un contrat terminé (page étroite, sans pastille).
      className={`bg-paper border-border text-fg rounded-2xl border p-4 md:p-5 ${
        facade
          ? "min-[1200px]:grid min-[1200px]:grid-cols-[minmax(0,2fr)_max-content_minmax(0,2fr)] min-[1200px]:items-start min-[1200px]:gap-x-6"
          : ""
      }`}
    >
      <div className="min-w-0">
        <p className="text-fg flex items-center gap-3 text-[18px] font-bold">
          {entreprise && facade ? <Facade initiales={initiales(entreprise.denomination)} /> : null}
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {entreprise ? entreprise.denomination : (c.nature ?? "")}
          </span>
        </p>
        {entreprise && nature ? <p className="text-fg-soft text-[18px]">{nature}</p> : null}
        {entreprise ? (
          <>
            <p className="text-fg-soft text-[18px]">
              {TEXTES_ANCIENS.presentee(dateLongue(entreprise.presenteeLe))}
            </p>
            <p className="text-fg-soft text-[18px]">{texteDeLEntreprise(entreprise)}</p>
          </>
        ) : null}
      </div>
      <div className={`mt-2 ${facade ? "min-[1200px]:mt-0" : ""}`}>
        {c.montantCents !== null && !reprise ? (
          <p className="text-fg text-[20px] font-extrabold">
            <span className="whitespace-nowrap">{euros(c.montantCents)}</span>{" "}
            <span className="text-fg-soft text-[18px] font-bold">{T.hors}</span>
          </p>
        ) : null}
        <p
          data-etiquette=""
          className={`mt-1 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[18px] font-bold ${pastille.fini ? "bg-[var(--color-pep-vert-soft)] text-[var(--color-pep-vert)]" : sansVersement(c) ? "bg-sand text-fg" : "text-ink bg-[var(--color-pep-safran)]"}`}
        >
          {sansVersement(c) ? null : (
            <Icone nom={pastille.fini ? "coche" : "horloge"} taille={20} className="shrink-0" />
          )}
          {c.factureRefusee ? V.aRefaire : pastille.mot}
        </p>
        {payeeLe ? (
          <p className="text-fg-soft text-[18px]">{V.payeeLe(dateLongue(payeeLe))}</p>
        ) : null}
      </div>
      <div className={`mt-2 text-[18px] ${facade ? "min-[1200px]:mt-0" : ""}`}>
        {/* La phrase n'est pas rendue quand elle ne fait que répéter la pastille. */}
        {texte.replace(/\.$/, "") === pastille.mot ? null : <p>{texte}</p>}
        {manque ? (
          <p data-sans-date="" className="mt-1 font-bold">
            {manque}
          </p>
        ) : null}
        {origine ? <p className="mt-1">{T.etiquetteOrigine[origine]}</p> : null}
        {c.piecesAttendues ? (
          <p className="mt-1">{piecesRecues ? V.piecesRecues : TEXTES_ANCIENS.piecesAussi}</p>
        ) : null}
        {c.verification ? (
          <p className="mt-1">{texteVerification(c.verification, dateLongue)}</p>
        ) : null}
        {c.etat === "facture_a_envoyer" ? (
          <details className="mt-1">
            <summary className="text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] cursor-pointer list-none items-center gap-2 font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
              <span className="underline underline-offset-4">{V.contenuFactureTitre}</span>
              <Signe />
            </summary>
            <ul className="list-disc pl-5">
              {V.contenuFacture.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </details>
        ) : null}
        {attendPiece && !piecesRecues && contexte.mode === "apporteur" ? (
          <a href={hrefDepot ?? `${lienOnglet(contexte, "/documents")}#depot`} className={LIEN}>
            {V.deposerPieces} →
          </a>
        ) : null}
        {c.numeroFacture && !c.factureRecue && (c.etat === "facturee" || c.etat === "versee") ? (
          href === null ? (
            <LienInerte texte={`↓ ${libelleFacture}`} />
          ) : (
            <a href={lienTelechargement(href)} target="_blank" rel="noopener" className={LIEN}>
              ↓ {libelleFacture}
            </a>
          )
        ) : null}
      </div>
      <TiroirPourquoi
        c={c}
        entreprise={entreprise}
        auDix={auDix}
        piecesRecues={piecesRecues}
        origine={origine}
        prime={prime}
      />
    </li>
  );
}
