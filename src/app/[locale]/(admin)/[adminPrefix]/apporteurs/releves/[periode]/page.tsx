// Relevé mensuel : vérification d'une période, puis envoi.
// Tableau par apporteur, anomalies bloquantes, aperçu du PDF STOCKÉ.
// Préparer, recalculer, écarter, rétablir n'envoient rien ; « Envoyer à tout le monde »,
// « Renvoyer les échecs » et « Envoyer ce rectificatif » font partir des e-mails (confirmation saisie).

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AdminCard, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { BandeauAnomalies } from "@/components/admin/apporteurs/releves/BandeauAnomalies";
import { BoutonPreparer } from "@/components/admin/apporteurs/releves/ActionsPreparation";
import { BoutonEnvoyerATous } from "@/components/admin/apporteurs/releves/BoutonEnvoyerATous";
import { dateHeureParis, moisLisible } from "@/components/admin/apporteurs/releves/format";
import { TableauReleves } from "@/components/admin/apporteurs/releves/TableauReleves";
import { PeriodeDessin } from "@/components/admin/apporteurs/releves/dessin/PeriodeDessin";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import {
  periodeEstClose,
  periodeValide,
} from "@/features/apporteurs-reseau/releve-mensuel/periode";
import {
  anomaliesDePeriode,
  lireVuePeriode,
} from "@/features/apporteurs-reseau/releve-mensuel/statistiques";
import { gardePage } from "@/server/auth/garde-page";
import { peutEngager, peutOuvrirDossierApporteur } from "@/server/auth/habilitations";

export const metadata: Metadata = { title: "Relevés du mois | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string; periode: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function VerificationRelevesPage({ params }: PageProps) {
  const { adminPrefix, periode } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!periodeValide(periode)) notFound();
  const base = `/fr/${adminPrefix}`;
  // Un compte de consultation (`reader`) ne lit pas l'identité des apporteurs ; le PDF est une
  // pièce financière : droit de facturation.
  const voitIdentite = peutOuvrirDossierApporteur(acces.role);
  const peutVoirPdf = peutEngager(acces.role, "facturer");
  const peutAgir = peutEngager(acces.role, "facturer") && periodeEstClose(periode, new Date());
  const vue = await lireVuePeriode(periode, voitIdentite);
  const anomalies = anomaliesDePeriode(vue);
  // Relevés d'ORIGINE seulement : le bouton global ne vise jamais un rectificatif.
  const origines = vue.releves.filter((r) => r.rang === 0 && r.statut !== "ecarte");
  const toutEnvoyeLe =
    origines.length > 0 &&
    origines.every((r) => r.statut === "envoye") &&
    !anomalies.some((a) => a.code === "completude")
      ? dateHeureParis(
          new Date(Math.max(...origines.map((r) => (r.envoyeAt ? r.envoyeAt.getTime() : 0)))),
        )
      : null;
  const envoi = {
    aEnvoyer: origines.filter((r) => r.statut === "prepare").length,
    dejaEnvoyes: origines.filter((r) => r.statut === "envoye").length,
    echecs: origines.filter((r) => r.statut === "echec").length,
    bloque: anomalies.some((a) => a.code === "completude"),
    toutEnvoyeLe,
  };
  if (consoleDessinActif()) {
    return (
      <PeriodeDessin
        base={base}
        periode={periode}
        releves={vue.releves}
        anomalies={anomalies}
        envoi={envoi}
        peutVoirPdf={peutVoirPdf}
        peutAgir={peutAgir}
      />
    );
  }

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Link
        href={`${base}/apporteurs/releves`}
        className="text-[length:var(--text-admin-sm)] underline"
      >
        ← Relevés mensuels
      </Link>
      <AdminPageHeader
        title={`Relevés de ${moisLisible(periode)}`}
        titreSurPlusieursLignes
        description="Vérification avant envoi : le PDF affiché est celui qui sera envoyé. Préparer, recalculer ou écarter n'envoie rien."
        actions={
          peutAgir ? <BoutonPreparer periode={periode} libelleMois={moisLisible(periode)} /> : null
        }
      />
      <BandeauAnomalies anomalies={anomalies} />
      {peutAgir ? (
        <AdminCard as="section">
          <BoutonEnvoyerATous periode={periode} libelleMois={moisLisible(periode)} {...envoi} />
        </AdminCard>
      ) : null}
      <AdminCard as="section">
        <TableauReleves
          base={base}
          periode={periode}
          releves={vue.releves}
          peutVoirPdf={peutVoirPdf}
          peutAgir={peutAgir}
        />
      </AdminCard>
    </div>
  );
}
