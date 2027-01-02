// « Pourquoi ce montant ? » (F-M3) : le détail d'une prime, lu par `expliquerPrime`. Lecture seule.

import { AdminCard } from "@/components/admin/ui";
import type { ExplicationPrime, MotifEcart } from "@/features/apporteurs-reseau/challenge-pourquoi";
import { montantEnLettres } from "@/features/apporteurs-reseau/challenge-regles";
import { LIBELLES_ORIGINE } from "@/features/apporteurs-reseau/origine-vente-types";
import { formatDateFrShort } from "@/lib/format-date-fr";

const MOTIFS: Readonly<Record<MotifEcart, string>> = {
  hors_periode: "hors de la période",
  pendant_premiers_pas: "facturée pendant ses premiers jours : elle compte pour Premiers pas",
  auto_achat: "achat de l'apporteur pour sa propre entreprise",
  trouvee_par_axion: "vente trouvée par Axion-IA.com",
  prix_sous_minimum: "prix sous le minimum du règlement",
  prix_illisible: "prix illisible",
  remboursee: "remboursée",
  remboursee_en_partie: "remboursée en partie",
  commission_annulee: "commission annulée",
  pas_payee: "pas entièrement payée",
  payee_trop_tard: "payée après la date limite",
  apres_suspension: "après la suspension du challenge",
  case_non_cochee: "case « Journée IA » non cochée sur le devis",
  sans_devis: "facture sans devis",
  ecartee_a_la_main: "écartée à la main",
  hors_contrat: "hors du contrat",
};

const jour = (d: Date | string | null): string => (d === null ? "" : formatDateFrShort(d));
const ht = (c: number) => `${montantEnLettres(c)} HT`;

export function PourquoiCeMontant({ nom, x }: { nom: string; x: ExplicationPrime }) {
  const cmp = x.comparaison;
  return (
    <div id="pourquoi">
      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-3)] font-semibold">Pourquoi ce montant ? {nom}</h2>
        <p>
          <strong>{ht(x.montantHtCents)}</strong>
          {x.palier ? ` : niveau ${x.palier.marche}, à partir de ${x.palier.seuil} Journée(s)` : ""}
          .{" "}
          {x.manuelle
            ? "Prime créée à la main : elle ne découle pas d'un compte automatique."
            : `${x.nbJournees} Journée(s) retenue(s), atteint le ${jour(x.atteintLe)}.`}
        </p>
        {x.correction ? (
          <p>
            Montant corrigé à la main : {ht(x.correction.montantHtCents)}
            {x.correction.motif ? ` (${x.correction.motif})` : ""}.
          </p>
        ) : null}
        <h3 className="mt-[var(--space-admin-3)] font-semibold">Ventes comptées</h3>
        {x.comptees.length === 0 ? (
          <p>Aucune.</p>
        ) : (
          <ul className="list-disc pl-5 break-words">
            {x.comptees.map((v) => (
              <li key={v.factureId}>
                {v.numero} du {jour(v.jourFacture)} : {v.journees} Journée(s), payée le{" "}
                {jour(v.payeeLe) || "(pas encore)"}. {LIBELLES_ORIGINE[v.origine.origine]}
                {v.origine.confirmeeParUnePersonne ? "" : " (à confirmer)"}.
              </li>
            ))}
          </ul>
        )}
        {cmp === null ? (
          x.manuelle ? null : (
            <p className="mt-[var(--space-admin-3)]">
              La relecture d&apos;aujourd&apos;hui n&apos;a pas pu se faire.
            </p>
          )
        ) : (
          <>
            <h3 className="mt-[var(--space-admin-3)] font-semibold">
              Ventes écartées, relues aujourd&apos;hui
            </h3>
            {cmp.ecartees.length === 0 ? (
              <p>Aucune.</p>
            ) : (
              <ul className="list-disc pl-5 break-words">
                {cmp.ecartees.map((v) => (
                  <li key={v.factureId}>
                    {v.numero ?? "Facture sans numéro"} du {jour(v.jourFacture)} : {MOTIFS[v.motif]}
                    {v.etaitComptee ? " (elle était comptée au constat)" : ""}.
                  </li>
                ))}
              </ul>
            )}
            {cmp.nouvelles.length > 0 ? (
              <p>
                Comptées depuis le constat : {cmp.nouvelles.map((v) => v.numero ?? "?").join(", ")}.
              </p>
            ) : null}
            {cmp.ecart ? <p>Aujourd&apos;hui : {cmp.nbJourneesAujourdhui} Journée(s).</p> : null}
          </>
        )}
        <p className="mt-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] break-all">
          Règlement version {x.regle.version}
          {x.regle.empreinte ? `, empreinte ${x.regle.empreinte}` : ""}.
        </p>
      </AdminCard>
    </div>
  );
}
