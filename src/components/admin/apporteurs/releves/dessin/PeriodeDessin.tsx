/**
 * Lot 6-H9 — vérification d'une période au nouveau dessin. Mêmes données, mêmes gestes (les
 * composants d'action sont ceux de la page actuelle) et mêmes montants, ligne par ligne.
 */
import Link from "next/link";
import { FileText, TriangleAlert } from "lucide-react";

import { AdminBadge, AdminPageHeader } from "@/components/admin/ui";
import { Avatar } from "@/components/admin/ui/console/Avatar";
import { Bandeau } from "@/components/admin/ui/console/Bandeau";
import { Carte } from "@/components/admin/ui/console/Carte";
import { EtatVide } from "@/components/admin/ui/console/Etats";
import { Couples } from "@/components/admin/ui/console/Listes";
import {
  remiseEchouee,
  type AnomalieEcran,
  type ReleveEcran,
} from "@/features/apporteurs-reseau/releve-mensuel/statistiques";
import { ActionsLigneReleve, BoutonPreparer } from "../ActionsPreparation";
import { BoutonEnvoyerATous } from "../BoutonEnvoyerATous";
import { eur, moisLisible } from "../format";
import { LIBELLE, ordreAffichage, TON } from "../TableauReleves";
import { BoutonTiroir } from "./BoutonTiroir";

/** Les gestes qu'`ActionsLigneReleve` propose vraiment pour ce relevé. */
const aUnGeste = (r: ReleveEcran): boolean =>
  r.statut === "ecarte" ? r.jamaisPris === true : r.statut === "prepare" || r.statut === "echec";

export interface EnvoiDessin {
  aEnvoyer: number;
  dejaEnvoyes: number;
  echecs: number;
  bloque: boolean;
  toutEnvoyeLe: string | null;
}

function LigneReleve({
  base,
  periode,
  r,
  peutVoirPdf,
  peutAgir,
}: {
  base: string;
  periode: string;
  r: ReleveEcran;
  peutVoirPdf: boolean;
  peutAgir: boolean;
}): React.ReactElement {
  return (
    <li
      className={`px-4 py-3 sm:px-5 ${r.statut === "echec" || remiseEchouee(r) ? "border-l-[6px] border-l-[color:var(--cd-brique)]" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Avatar nom={r.apporteurNom} />
        <p className="flex-1 basis-[200px] [overflow-wrap:anywhere]">
          <Link
            href={`${base}/apporteurs/${r.apporteurId}`}
            className="inline-flex min-h-[44px] items-center text-[17px] font-bold underline"
          >
            {r.apporteurNom}
          </Link>
          <span className="doux block">
            {r.numero}
            {r.rang > 0 ? " (rectificatif)" : ""} · {r.nbLignes} ligne{r.nbLignes > 1 ? "s" : ""}
          </span>
        </p>
        <AdminBadge plein tone={TON[r.statut]}>
          {LIBELLE[r.statut]}
        </AdminBadge>
        <p className="text-right">
          <span className="doux block">Facturé HT</span>
          <span className="text-[18px] font-bold">{eur(r.facturesHtCents)}</span>
        </p>
      </div>
      {remiseEchouee(r) ? (
        <p className="text-[color:var(--cd-brique-fonce)]">E-mail non remis ({r.statutEmail})</p>
      ) : null}
      {r.erreur ? <p className="text-[color:var(--cd-brique-fonce)]">{r.erreur}</p> : null}
      {r.motifEcart ? <p className="doux">{r.motifEcart}</p> : null}
      <div className="mt-1 flex flex-wrap items-center gap-3 sm:pl-[56px]">
        <details className="open:basis-full">
          <summary className="inline-flex min-h-[44px] items-center font-semibold underline">
            Détail des montants
          </summary>
          <Couples
            couples={[
              ["Facturé HT", eur(r.facturesHtCents)],
              ["Avoirs HT", eur(r.avoirsHtCents)],
              ["TVA", r.tvaCents === null ? "—" : eur(r.tvaCents)],
              ["TTC", r.ttcCents === null ? "—" : eur(r.ttcCents)],
              ["Viré TTC", eur(r.viresTtcCents)],
              ["En attente HT", eur(r.enAttenteHtCents)],
              [
                "Code de contrôle",
                <span key="c" className="font-mono">
                  {r.empreinteCourte}
                </span>,
              ],
            ]}
          />
        </details>
        {r.pdfDisponible && peutVoirPdf ? (
          <a
            href={`${base}/apporteurs/releves/${periode}/pdf?numero=${r.numero}`}
            target="_blank"
            rel="noreferrer"
            aria-label={`PDF du relevé ${r.numero}`}
            className="admin-button-secondary"
          >
            <FileText size={16} aria-hidden="true" /> PDF
          </a>
        ) : null}
        {peutAgir && aUnGeste(r) ? (
          <BoutonTiroir
            libelle="Gestes…"
            nom={`Gestes sur le relevé ${r.numero}`}
            titre={`${r.apporteurNom} · ${r.numero}`}
          >
            <ActionsLigneReleve
              id={r.id}
              periode={periode}
              statut={r.statut}
              rang={r.rang}
              jamaisPris={r.jamaisPris === true}
            />
          </BoutonTiroir>
        ) : null}
      </div>
    </li>
  );
}

export function PeriodeDessin({
  base,
  periode,
  releves,
  anomalies,
  envoi,
  peutVoirPdf,
  peutAgir,
}: {
  base: string;
  periode: string;
  releves: readonly ReleveEcran[];
  anomalies: readonly AnomalieEcran[];
  envoi: EnvoiDessin;
  peutVoirPdf: boolean;
  peutAgir: boolean;
}): React.ReactElement {
  const mois = moisLisible(periode);
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Link
        href={`${base}/apporteurs/releves`}
        className="inline-flex min-h-[44px] items-center underline"
      >
        ← Relevés mensuels
      </Link>
      <AdminPageHeader
        title={`Relevés de ${mois}`}
        titreSurPlusieursLignes
        description="Vérification avant envoi : le PDF affiché est celui qui sera envoyé. Préparer, recalculer ou écarter n'envoie rien."
        actions={peutAgir ? <BoutonPreparer periode={periode} libelleMois={mois} /> : null}
      />
      {anomalies.length > 0 ? (
        <Bandeau
          ton="alerte"
          annonce="alert"
          icone={TriangleAlert}
          titre={`${anomalies.length} anomalie(s) à corriger avant tout envoi`}
        >
          <ul className="list-disc pl-[var(--space-admin-5)]">
            {anomalies.map((a, i) => (
              <li key={`${a.code}-${i}`}>{a.detail}</li>
            ))}
          </ul>
        </Bandeau>
      ) : null}
      {peutAgir ? (
        <Carte aria-label="Envoi des relevés">
          <BoutonEnvoyerATous periode={periode} libelleMois={mois} {...envoi} />
        </Carte>
      ) : null}
      {releves.length === 0 ? (
        <EtatVide icone={FileText} mot="Aucun relevé préparé pour cette période." />
      ) : (
        <ul
          aria-label="Relevés de la période"
          className="carte divide-y divide-[color:var(--cd-trait)] overflow-hidden"
        >
          {ordreAffichage(releves).map((r) => (
            <LigneReleve
              key={r.id}
              base={base}
              periode={periode}
              r={r}
              peutVoirPdf={peutVoirPdf}
              peutAgir={peutAgir}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
