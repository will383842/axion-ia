/**
 * Admin — Qualiopi · Registre des sous-traitants OF (T12 / off.27).
 *
 * Liste les sous-traitants et expose le formulaire de création + vérification data.gouv.fr.
 * Server Component — auth + lecture DB. Composants clients pour les mutations.
 */

import type { Metadata } from "next";
import { Hash, CheckCircle2, ShieldCheck, FileText } from "lucide-react";

import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminStatCard } from "@/components/admin/ui/AdminStatCard";
import { listSousTraitants } from "@/server/qualiopi/registres/sous-traitants-service";
import {
  creerSousTraitantAction,
  updateSousTraitantAction,
  verifierSousTraitantOfAction,
  updateSousTraitantPiecesAction,
} from "@/server/actions/qualiopi/sous-traitants";
import {
  SousTraitantForm,
  SousTraitantVerifButton,
  SousTraitantContratButton,
  ProcedureSousTraitanceButton,
  RemplacerProcedureSousTraitance,
} from "@/components/admin/qualiopi/SousTraitantForm";
import { SousTraitantPiecesEditor } from "@/components/admin/qualiopi/SousTraitantPiecesEditor";
import { SousTraitantRowActions } from "@/components/admin/qualiopi/SousTraitantRowActions";
import { genererRegistrePdfAction } from "@/server/actions/qualiopi/exports-pdf";
import {
  genererContratSousTraitanceAction,
  genererProcedureSousTraitanceAction,
  remplacerProcedureSousTraitanceAction,
} from "@/server/actions/qualiopi/documents";
import { PdfExportButton } from "@/components/admin/qualiopi/PdfExportButton";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardePage } from "@/server/auth/garde-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Qualiopi — Sous-traitants | Axion-IA Admin",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string }>;
}

export default async function QualiopiSousTraitantsPage({ params }: PageProps) {
  const { locale, adminPrefix } = await params;
  const acces = await gardePage("consultation", `/${locale}/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }

  const sousTraitants = await listSousTraitants({ take: 100 });
  const actifs = sousTraitants.filter((s) => s.actif).length;
  const verifiesDataGouv = sousTraitants.filter((s) => s.verifieDataGouvAt != null).length;
  const avecContrat = sousTraitants.filter((s) => s.contratSigneAt != null).length;

  const cellCls =
    "px-[var(--space-admin-4)] py-[var(--space-admin-3)] align-top text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]";
  const headCls =
    "px-[var(--space-admin-4)] py-[var(--space-admin-3)] text-left text-[length:var(--text-admin-xs)] font-semibold uppercase tracking-wide text-[color:var(--color-admin-fg-muted)]";

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Sous-traitants"
        description="Registre des sous-traitants de l'organisme (indicateur 27) : les prestataires auxquels l'organisme confie tout ou partie d'une formation. La consultation de data.gouv.fr est à attester par l’administrateur : le système ne la vérifie pas automatiquement."
        actions={
          <div className="flex flex-wrap items-start gap-[var(--space-admin-3)]">
            {/*
              La PROCÉDURE avant le registre : l'indicateur 27 attend une règle
              écrite ET la preuve qu'on l'applique. Le registre porte la seconde,
              cette pièce la première — et c'est elle que l'auditeur demande
              d'abord. Elle ne dépend d'aucun sous-traitant : elle vaut avant le
              premier recours.
            */}
            <ProcedureSousTraitanceButton genererAction={genererProcedureSousTraitanceAction} />
            <RemplacerProcedureSousTraitance
              remplacerAction={remplacerProcedureSousTraitanceAction}
            />
            <PdfExportButton
              label="Exporter le registre (PDF)"
              input={{ type: "sous_traitants" as const }}
              action={genererRegistrePdfAction}
            />
          </div>
        }
      />

      {/* KPIs */}
      <div className="mb-[var(--space-admin-6)] grid grid-cols-1 gap-[var(--space-admin-5)] sm:grid-cols-4">
        {/* 🔴 Cette tuile comptait les lignes CHARGÉES, pas celles en base : la
            requête est plafonnée. Au-delà du plafond, elle annonçait le plafond
            comme s'il s'agissait du total. */}
        <AdminStatCard
          label="Total"
          value={sousTraitants.length}
          {...(sousTraitants.length === 100 ? { meta: "100 plus récents affichés" } : {})}
          icon={Hash}
        />
        <AdminStatCard
          label="Actifs"
          value={actifs}
          tone={actifs > 0 ? "success" : "default"}
          icon={CheckCircle2}
        />
        <AdminStatCard
          label="Consultation attestée"
          value={verifiesDataGouv}
          tone={
            actifs > 0 && verifiesDataGouv < actifs
              ? "warning"
              : verifiesDataGouv > 0
                ? "success"
                : "default"
          }
          icon={ShieldCheck}
        />
        <AdminStatCard label="Contrat signé" value={avecContrat} icon={FileText} />
      </div>

      {/* Formulaire création */}
      <div className="mb-[var(--space-admin-8)]">
        <SousTraitantForm creerAction={creerSousTraitantAction} />
      </div>

      {/* Liste */}
      {sousTraitants.length === 0 ? (
        <p className="text-[length:var(--text-admin-base)] text-[color:var(--color-admin-fg-soft)]">
          Aucun sous-traitant enregistré. Créez le premier via le formulaire ci-dessus.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)]">
          <table className="w-full border-collapse bg-[color:var(--color-admin-paper)] text-[length:var(--text-admin-sm)]">
            <thead className="border-b border-[color:var(--color-admin-border)]">
              <tr>
                <th className={headCls}>Nom</th>
                <th className={headCls}>SIRET</th>
                <th className={headCls}>NDA</th>
                <th className={headCls}>Prestation</th>
                <th className={headCls}>Contrat</th>
                <th className={headCls}>Consult. data.gouv attestée</th>
                <th className={headCls}>Statut</th>
                <th className={headCls}>Action</th>
              </tr>
            </thead>
            <tbody>
              {sousTraitants.map((s) => (
                <tr
                  key={s.id}
                  className="border-b border-[color:var(--color-admin-border)] last:border-b-0"
                >
                  <td className={cellCls}>
                    <div className="font-medium">{s.nom}</div>
                  </td>
                  <td className={cellCls}>
                    {s.siret != null ? (
                      <span className="font-mono text-[length:var(--text-admin-xs)]">
                        {s.siret}
                      </span>
                    ) : (
                      <span className="text-[color:var(--color-admin-fg-muted)]">—</span>
                    )}
                  </td>
                  <td className={cellCls}>
                    {s.nda != null ? (
                      <span className="font-mono text-[length:var(--text-admin-xs)]">{s.nda}</span>
                    ) : (
                      <span className="text-[color:var(--color-admin-warning)]">Manquant</span>
                    )}
                  </td>
                  <td className={cellCls}>
                    <div
                      className="line-clamp-2 max-w-xs text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]"
                      title={s.objetPrestation ?? ""}
                    >
                      {s.objetPrestation}
                    </div>
                  </td>
                  <td className={cellCls}>
                    {s.contratSigneAt != null ? (
                      <span className="text-[color:var(--color-admin-success)]">
                        {s.contratSigneAt.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}
                      </span>
                    ) : (
                      <span className="text-[color:var(--color-admin-warning)]">À signer</span>
                    )}
                  </td>
                  <td className={cellCls}>
                    {s.verifieDataGouvAt != null ? (
                      <span className="text-[color:var(--color-admin-success)]">
                        {s.verifieDataGouvAt.toLocaleDateString("fr-FR", {
                          timeZone: "Europe/Paris",
                        })}
                      </span>
                    ) : (
                      <span className="text-[color:var(--color-admin-warning)]">Non vérifié</span>
                    )}
                  </td>
                  <td className={cellCls}>
                    {s.actif ? (
                      <span className="text-[color:var(--color-admin-success)]">Actif</span>
                    ) : (
                      <span className="text-[color:var(--color-admin-fg-muted)]">Inactif</span>
                    )}
                  </td>
                  <td className={cellCls}>
                    <div className="flex flex-col gap-[var(--space-admin-2)]">
                      {/*
                        🔴 HORS du garde `s.actif` — à dessein. Les boutons
                        ci-dessous n'ont de sens que sur une ligne active, mais
                        « Modifier » est la SEULE voie de réactivation : le
                        réserver aux lignes actives rendrait tout archivage
                        irréversible, et rejouerait le défaut qu'on répare.
                      */}
                      <SousTraitantRowActions
                        sousTraitant={{
                          id: s.id,
                          nom: s.nom,
                          siret: s.siret,
                          nda: s.nda,
                          objetPrestation: s.objetPrestation,
                          contactNom: s.contactNom,
                          contactEmail: s.contactEmail,
                          contactFonction: s.contactFonction,
                          contratSigneAt: s.contratSigneAt,
                          actif: s.actif,
                        }}
                        updateAction={updateSousTraitantAction}
                      />
                      {s.actif && (
                        <>
                          <SousTraitantVerifButton
                            sousTraitantId={s.id}
                            verifierAction={verifierSousTraitantOfAction}
                          />
                          <SousTraitantContratButton
                            sousTraitantId={s.id}
                            genererAction={genererContratSousTraitanceAction}
                          />
                          {/*
                            Pièces art. 4 et 8 — repliées : elles se saisissent
                            une fois par an, les déplier noierait les colonnes
                            lues à chaque visite.
                          */}
                          <SousTraitantPiecesEditor
                            sousTraitantId={s.id}
                            action={updateSousTraitantPiecesAction}
                            prochaineVerifAt={s.prochaineVerifAt}
                            rcProAttestationUrl={s.rcProAttestationUrl}
                            rcProEcheanceAt={s.rcProEcheanceAt}
                            cvUrl={s.cvUrl}
                          />
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminPageShell>
  );
}
