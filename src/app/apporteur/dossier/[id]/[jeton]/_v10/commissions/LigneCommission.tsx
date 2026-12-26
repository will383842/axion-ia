import type {
  CommissionVue,
  EntrepriseVue,
} from "@/features/apporteurs-reseau/espace-commissions-assemblage";

import { texteVerification } from "@/features/apporteurs-reseau/textes-verification";

import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { LienInerte } from "../../_vues/LienInerte";
import { Icone } from "../icones";
import {
  dateAffichable,
  dateLongue,
  euros,
  texteEtat,
  TEXTES_ANCIENS,
  TEXTES_COMMISSIONS_V10 as T,
} from "../textes-v10/commissions";
import { TiroirPourquoi } from "./TiroirPourquoi";

const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

/** Le texte d'état d'une ligne : celui de l'ancienne page, mot pour mot. `null` : ligne masquée. */
export function texteDeLaLigne(c: CommissionVue): string | null {
  // Aucune date sur une ligne en examen ou sans date : la carte dit la même chose que son tiroir.
  const sansDate = c.versementSansDate === true || c.verification?.phase === "en_cours";
  const echeance = sansDate ? null : dateAffichable(c.echeanceLe, c.factureLe);
  return texteEtat(c.etat, {
    facture: c.numeroFacture,
    factureLe: c.factureLe ? dateLongue(c.factureLe) : null,
    echeanceLe: echeance ? dateLongue(echeance) : null,
    verseeLe: c.verseeLe ? dateLongue(c.verseeLe) : null,
    avoir: c.numeroAvoir,
    montant: c.montantCents !== null ? euros(c.montantCents) : null,
  });
}

/**
 * Une ligne de commission : une carte sur téléphone, trois colonnes au-dessus de 768 px. Montant lu de la
 * vue (jamais recalculé), état en mots avec icône, téléchargement de la facture, puis le tiroir. Serveur.
 */
export function LigneCommission({
  c,
  entreprise,
  contexte,
}: {
  c: CommissionVue;
  entreprise: Pick<EntrepriseVue, "denomination" | "presenteeLe"> | null;
  contexte: ContexteEspace;
}) {
  // Une prime n'est pas une commission : ni « Commission due » ni « facture en préparation de commission ».
  const texteCommun = texteDeLaLigne(c);
  if (!texteCommun) return null;
  const texte = c.prime ? texteCommun.replace(/^Commission due/, "Prime due") : texteCommun;
  const reprise = c.etat === "reprise_a_deduire" || c.etat === "reprise_deduite";
  const verse = c.etat === "versee";
  const pastille = verse
    ? T.pastille.versee
    : c.etat === "reprise_deduite"
      ? T.pastille.deduite
      : c.etat === "facturee"
        ? T.pastille.facturee
        : c.etat === "due"
          ? c.prime
            ? T.pastille.primeDue
            : T.pastille.due
          : T.pastille.autre;
  const href =
    c.numeroFacture && (c.etat === "facturee" || c.etat === "versee")
      ? lienDocument(contexte, `/factures/${c.numeroFacture}`)
      : null;
  const libelleFacture = c.numeroFacture ? TEXTES_ANCIENS.telechargerFacture(c.numeroFacture) : "";
  return (
    <li className="bg-paper border-border rounded-2xl border p-4 shadow-[0_1px_2px_color-mix(in_srgb,var(--color-mocha)_6%,transparent)] md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,2fr)] md:items-start md:gap-x-6 md:p-5">
      <div className="min-w-0">
        <p className="text-fg text-[18px] font-bold">
          {entreprise ? entreprise.denomination : (c.nature ?? "")}
        </p>
        {entreprise && c.nature ? <p className="text-fg-soft text-[18px]">{c.nature}</p> : null}
      </div>
      <div className="mt-2 md:mt-0">
        {c.montantCents !== null && !reprise ? (
          <p className="text-fg text-[20px] font-extrabold">
            {euros(c.montantCents)}{" "}
            <span className="text-fg-soft text-[18px] font-bold">{T.hors}</span>
          </p>
        ) : null}
        <p className="text-fg mt-1 inline-flex items-center gap-2 text-[18px] font-bold">
          <span className="text-terracotta-deep">
            <Icone nom={verse || c.etat === "reprise_deduite" ? "coche" : "horloge"} taille={20} />
          </span>
          {pastille}
        </p>
      </div>
      <div className="mt-2 text-[18px] md:mt-0">
        <p>{texte}</p>
        {c.verification ? (
          <p className="mt-1">{texteVerification(c.verification, dateLongue)}</p>
        ) : null}
        {c.numeroFacture && (c.etat === "facturee" || c.etat === "versee") ? (
          href === null ? (
            <LienInerte texte={`↓ ${libelleFacture}`} />
          ) : (
            <a href={href} target="_blank" rel="noopener" className={LIEN}>
              ↓ {libelleFacture}
            </a>
          )
        ) : null}
      </div>
      <TiroirPourquoi c={c} entreprise={entreprise} />
    </li>
  );
}
