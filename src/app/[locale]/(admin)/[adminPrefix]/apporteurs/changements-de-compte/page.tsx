// Lot 6 : les demandes de changement de compte bancaire des apporteurs (liste).
// Lecture : tous les rôles admin. Décision : super_admin seul (page de détail). Aucun IBAN entier.

import type { Metadata } from "next";
import Link from "next/link";

import {
  AdminBadge,
  AdminButton,
  AdminCard,
  AdminPageHeader,
  AdminPageShell,
} from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { jourParis } from "@/features/apporteurs-reseau/autofacture-donnees";
import {
  etatConsole,
  listerDemandesConsole,
} from "@/features/apporteurs-reseau/requetes-changements-iban";
import { lireNomsDesDemandes } from "@/features/apporteurs-reseau/noms-des-demandes";
import { gardePage } from "@/server/auth/garde-page";
import { peutOuvrirDossierApporteur } from "@/server/auth/habilitations";
import { ComptesBancairesV10 } from "@/components/admin/apporteurs/v10/argent/ComptesBancairesV10";
import { ComptesDessin } from "./_dessin/ComptesDessin";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";

export const metadata: Metadata = { title: "Changements de compte bancaire | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

const LIBELLE: Record<string, string> = {
  a_confirmer: "À confirmer par l'apporteur",
  confirmee: "Confirmée",
  validee: "Validée",
  refusee: "Refusée",
  opposee: "Contestée par l'apporteur",
  annulee: "Annulée",
  expiree: "Expirée",
};

export default async function ChangementsDeComptePage({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  const etat = etatConsole();
  const lignes = await listerDemandesConsole();
  const dessin = consoleDessinActif();
  if (dessin || consoleV10Active()) {
    // Le nom de la personne, pour les seuls rôles qui ouvrent son dossier : deux demandes du même
    // jour se distinguent. Aucun numéro de compte en plus.
    const noms = peutOuvrirDossierApporteur(acces.role)
      ? await lireNomsDesDemandes(lignes.map((d) => d.apporteurId))
      : new Map<string, string>();
    const Vue = dessin ? ComptesDessin : ComptesBancairesV10;
    return <Vue adminPrefix={adminPrefix} lignes={lignes} etat={etat} noms={noms} />;
  }
  const base = `/fr/${adminPrefix}/apporteurs/changements-de-compte`;
  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Changements de compte bancaire"
        description="Les demandes des apporteurs. Seul le super administrateur décide."
        actions={
          <AdminButton
            href={`/fr/${adminPrefix}/apporteurs/reprise-empreintes-iban`}
            variant="secondary"
          >
            Reprise des empreintes IBAN
          </AdminButton>
        }
      />
      {etat.secretAbsent ? (
        <p role="alert" className="admin-alert admin-alert-error">
          Le secret d&apos;empreinte n&apos;est pas posé sur l&apos;application : aucune demande ne
          peut s&apos;enregistrer ni se valider.
        </p>
      ) : null}
      {!etat.interrupteurAllume ? (
        <p role="status" className="admin-alert admin-alert-error">
          Le service est éteint : les demandes déjà reçues restent visibles, aucune ne se valide.
        </p>
      ) : null}
      <AdminCard as="section">
        {lignes.length === 0 ? <p>Aucune demande.</p> : null}
        <ul className="flex flex-col gap-[var(--space-admin-3)]">
          {lignes.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
              <Link href={`${base}/${d.id}`} className="underline">
                Demande du {jourParis(d.demandeeAt)}
              </Link>
              <span>compte se terminant par {d.fin4}</span>
              <AdminBadge>{LIBELLE[d.statut] ?? d.statut}</AdminBadge>
              {d.decidable ? <AdminBadge>À décider</AdminBadge> : null}
            </li>
          ))}
        </ul>
      </AdminCard>
    </AdminPageShell>
  );
}
