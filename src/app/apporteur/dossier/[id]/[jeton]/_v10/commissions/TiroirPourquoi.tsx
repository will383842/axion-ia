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
} from "../textes-v10/commissions";

/** États où la commission existe parce que le client a tout payé (la règle de l'ancienne page : « due quand le client a tout payé »). */
const CLIENT_A_PAYE = new Set<CommissionVue["etat"]>([
  "facturee",
  "due",
  "versee",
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
 * RELIRE ce que la vue porte déjà (la ligne figée) : aucun calcul, aucun taux, aucun identifiant, aucune
 * règle. Le paiement du client n'est dit que là où l'état le prouve ; sa date n'est pas portée par la
 * vue et n'est donc pas inventée. Serveur.
 */
export function TiroirPourquoi({
  c,
  entreprise,
}: {
  c: CommissionVue;
  /** `null` : ligne hors entreprise (parrainage). */
  entreprise: Pick<EntrepriseVue, "denomination" | "presenteeLe"> | null;
}) {
  if (!aUnTiroir(c)) return null;
  const parrainage = entreprise === null;
  const echeance = dateAffichable(c.echeanceLe, c.factureLe);
  const versement =
    c.etat === "versee"
      ? `${c.verseeLe ? `Réglée le ${dateLongue(c.verseeLe)}` : "Réglée"}${c.numeroFacture ? `, facture n° ${c.numeroFacture}` : ""}.`
      : c.etat === "facturee" || c.etat === "due"
        ? (texteEtat(c.etat, {
            facture: c.numeroFacture,
            factureLe: c.factureLe ? dateLongue(c.factureLe) : null,
            echeanceLe: echeance ? dateLongue(echeance) : null,
            verseeLe: null,
            avoir: c.numeroAvoir,
            montant: null,
          }) ?? T.versementAVenir)
        : T.versementAVenir;
  const lignes: Array<[string, string]> = [
    [
      T.tiroir.prestation,
      parrainage ? T.prestationParrainage : T.prestationDe(c.nature, entreprise.denomination),
    ],
    [T.tiroir.commission, T.commissionContrat(euros(c.montantCents!))],
  ];
  if (!parrainage && CLIENT_A_PAYE.has(c.etat)) lignes.push([T.tiroir.paiement, T.paiementOui]);
  lignes.push([
    T.tiroir.origine,
    parrainage ? T.origineParrainage : T.origineVous(dateLongue(entreprise.presenteeLe)),
  ]);
  lignes.push([T.tiroir.versement, versement]);

  return (
    <details className="border-border mt-3 border-t pt-1 md:col-span-3">
      <summary className="text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] cursor-pointer list-none items-center text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
        {T.pourquoi}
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
