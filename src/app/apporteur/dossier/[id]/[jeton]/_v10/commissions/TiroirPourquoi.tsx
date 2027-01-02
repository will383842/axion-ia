import type {
  CommissionVue,
  EntrepriseVue,
} from "@/features/apporteurs-reseau/espace-commissions-assemblage";

import {
  dateAffichable,
  dateLongue,
  euros,
  texteEtat,
  TEXTES_COMMISSIONS_V10 as T,
  TEXTES_VERSEMENT_AU_DIX as D,
} from "../textes-v10/commissions";
import { montantEnLettres } from "@/features/apporteurs-reseau/challenge-regles";
import type { OrigineAffichee } from "@/features/apporteurs-reseau/origine-vente-types";

import { TEXTES_VERSEMENTS_V10 } from "../textes-v10/versements";
import type { PrimeExpliquee } from "./lecture-challenges";
import { Signe } from "./Repli";

/** Un jour « AAAA-MM-JJ » en toutes lettres (midi UTC : le même jour à Paris). */
const jourLong = (j: string): string => dateLongue(new Date(`${j}T12:00:00Z`));

function Lignes({ lignes }: { lignes: Array<[string, React.ReactNode]> }) {
  return (
    <details className="border-border mt-3 border-t pt-1 md:col-span-3">
      <summary className="text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] cursor-pointer list-none items-center gap-2 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
        <span className="underline underline-offset-4">{T.pourquoi}</span>
        <Signe />
      </summary>
      <dl className="bg-sand mt-2 grid gap-3 rounded-xl p-4 text-[18px] md:grid-cols-[10rem_1fr]">
        {lignes.map(([titre, texte]) => (
          <div key={titre} className="contents">
            <dt className="text-fg-soft font-bold">{titre}</dt>
            <dd>{texte}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function lignesDeLaPrime(
  prime: PrimeExpliquee | null,
  ligneCents: number,
): Array<[string, React.ReactNode]> {
  if (!prime) return [[T.tiroir.prestation, T.prime.sansTitre]];
  const lignes: Array<[string, React.ReactNode]> = [[T.prime.challenge, prime.titre]];
  if (prime.niveau)
    lignes.push([
      T.prime.niveau,
      T.prime.niveauDe(prime.niveau.seuil, euros(prime.niveau.montantHtCents)),
    ]);
  if (prime.presentation) lignes.push([T.prime.regle, T.prime.presentation]);
  lignes.push([T.prime.total, T.prime.montant(euros(prime.montantHtCents))]);
  if (prime.primeComprise)
    lignes.push([
      T.prime.comprise(prime.primeComprise.mois),
      T.prime.montant(montantEnLettres(prime.primeComprise.montantHtCents)),
    ]);
  // Un complément, ou le premier versement d'une prime montée de niveau : la ligne n'est qu'une part.
  if (ligneCents !== prime.montantHtCents)
    lignes.push([T.prime.cetteLigne, T.prime.part(euros(ligneCents))]);
  const j = prime.journees;
  if (j)
    lignes.push([
      T.prime.comptees(j.total),
      <ul key="comptees">
        {j.comptees.map((l, i) => (
          <li key={i}>{T.prime.facture(jourLong(l.jour), l.nombre)}</li>
        ))}
      </ul>,
    ]);
  if (j && j.retirees.length > 0)
    lignes.push([
      T.prime.retirees,
      <ul key="retirees">
        {j.retirees.map((l, i) => (
          <li key={i}>{T.prime.ecartee(jourLong(l.jour), T.prime.motifs[l.motif])}</li>
        ))}
      </ul>,
    ]);
  if (j && j.ajoutees.length > 0)
    lignes.push([
      T.prime.ajoutees,
      <ul key="ajoutees">
        {j.ajoutees.map((l, i) => (
          <li key={i}>{T.prime.facture(jourLong(l.jour), l.nombre)}</li>
        ))}
      </ul>,
    ]);
  if (j && j.ecartees.length > 0)
    lignes.push([
      T.prime.ecartees,
      <ul key="ecartees">
        {j.ecartees.map((l, i) => (
          <li key={i}>{T.prime.ecartee(jourLong(l.jour), T.prime.motifs[l.motif])}</li>
        ))}
      </ul>,
    ]);
  return lignes;
}

/** États où la commission existe parce que le client a tout payé (la règle de l'ancienne page : « due quand le client a tout payé »). */
const CLIENT_A_PAYE = new Set<CommissionVue["etat"]>([
  "facturee",
  "due",
  "versee",
  "en_attente_pieces",
  "en_attente_fiche",
  "en_attente_fiche_solde_negatif",
]);

/** États où le versement attend quelque chose : aucun délai n'est alors promis. */
const VERSEMENT_BLOQUE = new Set<CommissionVue["etat"]>([
  "suspendue",
  "suspendue_recompte",
  "suspendue_paiement",
  "en_attente_pieces",
  "en_attente_fiche",
  "en_attente_fiche_solde_negatif",
]);

/** Une ligne a-t-elle un tiroir ? Un montant lu, hors reprise (une reprise n'est pas une commission gagnée). */
export function aUnTiroir(c: CommissionVue): boolean {
  return c.montantCents !== null && c.etat !== "reprise_a_deduire" && c.etat !== "reprise_deduite";
}

/**
 * « Pourquoi ce montant ? » : un `<details>` natif (clavier et toucher sans JavaScript). Il ne fait que
 * RELIRE ce que la vue porte déjà : la ligne figée et l'explication de la source commune
 * (`pourquoiMontantEspace`, sans prix du client). Aucun calcul, aucun identifiant. Le paiement du client
 * n'est dit que là où l'état le prouve. Une ligne qui attend ne promet aucune date. Serveur.
 */
export function TiroirPourquoi({
  c,
  entreprise,
  auDix = false,
  piecesRecues = false,
  origine,
  prime,
}: {
  c: CommissionVue;
  /** `null` : ligne hors entreprise (parrainage ou prime). */
  entreprise: Pick<EntrepriseVue, "denomination" | "presenteeLe"> | null;
  auDix?: boolean;
  piecesRecues?: boolean;
  /** Origine de la vente (lot 5-E8). Absente : la phrase d'avant. */
  origine?: OrigineAffichee | undefined;
  /** Lot 5-E8 : absent (réglages éteints) = le tiroir d'avant ; `null` = prime sans détail lisible. */
  prime?: PrimeExpliquee | null | undefined;
}) {
  if (!aUnTiroir(c)) return null;
  const estPrime = c.prime === true;
  const aVenir = auDix ? D.versementAVenir : T.versementAVenir;
  const parrainage = !estPrime && entreprise === null;
  const source = c.pourquoi;
  const nature = c.nature ?? source?.produit ?? null;
  const bloque =
    c.etat !== "versee" &&
    (VERSEMENT_BLOQUE.has(c.etat) ||
      c.versementSansDate === true ||
      c.verification?.phase === "en_cours");
  // Contrat au 10 du mois suivant : la date due dépasse souvent 30 jours, elle se dit.
  const echeance = auDix ? c.echeanceLe : dateAffichable(c.echeanceLe, c.factureLe);
  const versementDit =
    c.etat === "versee"
      ? `${c.verseeLe ? `Réglée le ${dateLongue(c.verseeLe)}` : "Réglée"}${c.numeroFacture ? `, facture n° ${c.numeroFacture}` : ""}.`
      : bloque
        ? T.sansDateDeVersement
        : c.factureRefusee
          ? TEXTES_VERSEMENTS_V10.factureRefusee(c.factureRefusee.motif)
          : c.etat === "facture_a_envoyer" || c.etat === "facture_a_controler"
            ? (texteEtat(c.etat, {
                facture: null,
                factureLe: null,
                echeanceLe: null,
                verseeLe: null,
                avoir: null,
                montant: null,
                piecesAttendues: c.piecesAttendues,
                auDix,
                accordPossible: c.accordPossible,
              }) ?? T.sansDateDeVersement)
            : estPrime
              ? T.primeAVenir(c.numeroFacture)
              : c.etat === "facturee" || c.etat === "due"
                ? (texteEtat(c.etat, {
                    facture: c.numeroFacture,
                    factureLe: c.factureLe ? dateLongue(c.factureLe) : null,
                    echeanceLe: echeance ? dateLongue(echeance) : null,
                    verseeLe: null,
                    avoir: c.numeroAvoir,
                    montant: null,
                  }) ?? aVenir)
                : aVenir;
  const versement = piecesRecues
    ? TEXTES_VERSEMENTS_V10.piecesEnVerification(versementDit)
    : versementDit;
  const montant = euros(c.montantCents!);
  if (prime !== undefined && estPrime)
    return (
      <Lignes
        lignes={[...lignesDeLaPrime(prime, c.montantCents!), [T.tiroir.versement, versement]]}
      />
    );
  const lignes: Array<[string, string]> = [
    [
      T.tiroir.prestation,
      estPrime
        ? (nature ?? "")
        : entreprise === null
          ? T.prestationParrainage
          : T.prestationDe(nature, entreprise.denomination),
    ],
    estPrime
      ? [T.tiroir.montant, T.montantHorsTaxes(montant)]
      : [T.tiroir.commission, T.commissionContrat(montant)],
  ];
  if (source) lignes.push([T.tiroir.detail, source.regle]);
  if (entreprise !== null && CLIENT_A_PAYE.has(c.etat))
    lignes.push([
      T.tiroir.paiement,
      source?.paiementIntegralLe
        ? T.paiementOuiLe(dateLongue(source.paiementIntegralLe))
        : T.paiementOui,
    ]);
  lignes.push([
    T.tiroir.origine,
    estPrime
      ? T.originePrime
      : parrainage || entreprise === null
        ? T.origineParrainage
        : `${T.origineVous(dateLongue(entreprise.presenteeLe))}${origine === "trouvee_par_axion" ? ` ${T.venteAxion}` : ""}`,
  ]);
  if (source?.motif) lignes.push([T.tiroir.aSavoir, source.motif]);
  lignes.push([T.tiroir.versement, versement]);

  return <Lignes lignes={lignes} />;
}
