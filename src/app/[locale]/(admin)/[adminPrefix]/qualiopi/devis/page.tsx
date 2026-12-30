/**
 * Admin — Qualiopi · CRM Devis (T2).
 *
 * Liste tous les devis avec montant HT, financement, statut et validité.
 * Server Component force-dynamic. Authentification admin/super_admin.
 */

import type { Metadata } from "next";
import Link from "next/link";

import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminStatCard } from "@/components/admin/ui/AdminStatCard";
import { AdminButton } from "@/components/admin/ui/AdminButton";
import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { BadgeEmailDevis } from "@/components/admin/qualiopi/BadgeEmailDevis";
import { prisma } from "@/lib/prisma";
import {
  devisAvecRelanceRecente,
  devisRemisEnMainPropreParmi,
  estCandidatARelance,
  estDevisARelancer,
} from "@/server/qualiopi/devis/devis-a-relancer";
import { delaisClientActifs } from "@/server/qualiopi/devis/delai-client";
import { devisAvecEmailEnAttente } from "@/server/qualiopi/devis/email-devis-en-attente";
import { Hash, FileText, Send, CheckCircle2, ArrowRight, PenLine } from "lucide-react";
import { listDevis } from "@/server/qualiopi/crm/devis";
import { listClients } from "@/server/qualiopi/crm/clients";
import { libelleReglementDevis } from "@/server/qualiopi/devis/libelles-reglement";
import { isQualiopiCertificationObtenue } from "@/server/qualiopi/config/flag";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardePage } from "@/server/auth/garde-page";
import { idsPiecesDevisAContresigner } from "@/server/qualiopi/documents/signature/pieces-en-attente";
import {
  FILTRES_ETAT_DEVIS,
  compterAContresigner,
  etatListeDevis,
  filtrerDevisParEtat,
  lireFiltreEtatDevis,
} from "@/server/qualiopi/devis/a-contresigner";
import { devisDansSaValidite } from "@/server/qualiopi/devis/date-validite";

export const dynamic = "force-dynamic";
// B6b-1 : avant la certification, le titre n'emploie pas le mot « Qualiopi ».
export function generateMetadata(): Metadata {
  return {
    title: isQualiopiCertificationObtenue()
      ? "Qualiopi — Devis | Axion-IA Admin"
      : "Devis | Axion-IA Admin",
    robots: { index: false, follow: false },
  };
}

const STATUT_LABELS: Record<string, string> = {
  brouillon: "Brouillon",
  envoye: "Envoyé",
  accepte: "Accepté",
  refuse: "Refusé",
  expire: "Expiré",
  transforme_convention: "→ Convention",
};

const STATUT_TONES: Record<string, "neutral" | "info" | "success" | "warning"> = {
  brouillon: "neutral",
  envoye: "warning",
  accepte: "success",
  refuse: "neutral",
  expire: "neutral",
  transforme_convention: "info",
};

/** Formate un montant en centimes vers "1 234,56 €" (FR). */
function formatEur(cents: number): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
  }).format(cents / 100);
}

/** Formate une date en "JJ/MM/AAAA" (FR). */
function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

interface PageProps {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string }>;
  searchParams: Promise<{ etat?: string | string[] }>;
}

export default async function QualiopiDevisPage({ params, searchParams }: PageProps) {
  const { locale, adminPrefix } = await params;
  const filtre = lireFiltreEtatDevis((await searchParams).etat);
  const acces = await gardePage("consultation", `/${locale}/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }

  // B6b-1 : lu une fois, côté serveur ; sans certification, aucun mot de tiers payeur.
  const certifie = isQualiopiCertificationObtenue();

  const devisBase = `/${locale}/${adminPrefix}/qualiopi/devis`;
  const [devisList, clients, piecesAContresigner] = await Promise.all([
    listDevis(),
    listClients(),
    idsPiecesDevisAContresigner(),
  ]);

  // Badge « E-mail à valider » : UNE lecture groupée pour toute la liste (brouillons et envoyés).
  const emailsEnAttente = await devisAvecEmailEnAttente(
    prisma,
    devisList.filter((d) => d.statut === "brouillon" || d.statut === "envoye").map((d) => d.id),
  ).catch(() => new Set<string>());

  // Pastille « À relancer » : UNE lecture groupée des relances déjà garées ou envoyées.
  const maintenant = new Date();
  const idsCandidats = devisList
    .filter((d) => estCandidatARelance(d, etatListeDevis(d, piecesAContresigner), maintenant))
    .map((d) => d.id);
  const [relancesRecentes, remisMainPropre, enDelai] = await Promise.all([
    devisAvecRelanceRecente(prisma, idsCandidats, maintenant).catch(() => new Set<string>()),
    devisRemisEnMainPropreParmi(prisma, idsCandidats).catch(() => new Set<string>()),
    // Délai demandé par le client : lecture en erreur = aucun délai (on montre, comme avant).
    delaisClientActifs(prisma, maintenant, idsCandidats).catch(() => new Map<string, Date>()),
  ]);

  // Index clients par id pour affichage rapide
  const clientIndex = new Map(clients.map((c) => [c.id, c.raisonSociale]));

  const brouillons = devisList.filter((d) => d.statut === "brouillon").length;
  const envoyes = devisList.filter((d) => d.statut === "envoye").length;
  const acceptes = devisList.filter((d) => d.statut === "accepte").length;
  // Même prédicat que le filtre « À contresigner » : compteur = lignes filtrées.
  const aContresigner = compterAContresigner(devisList, piecesAContresigner);
  const devisAffiches = filtrerDevisParEtat(devisList, filtre, piecesAContresigner);

  const cellCls = "px-[var(--space-admin-4)] py-[var(--space-admin-3)] align-top";
  const headCls =
    "px-[var(--space-admin-4)] py-[var(--space-admin-3)] text-left text-[length:var(--text-admin-xs)] font-semibold uppercase tracking-wide text-[color:var(--color-admin-fg-muted)]";

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Devis"
        description={
          certifie
            ? "Devis commerciaux formation — montants HT, financement OPCO estimé, statut."
            : "Devis commerciaux formation — montants HT, statut et validité."
        }
        actions={<AdminButton href={`${devisBase}/new`}>Nouveau devis</AdminButton>}
      />

      <div className="mb-[var(--space-admin-6)] grid grid-cols-1 gap-[var(--space-admin-5)] sm:grid-cols-5">
        <AdminStatCard label="Total" value={devisList.length} icon={Hash} />
        <AdminStatCard label="Brouillons" value={brouillons} icon={FileText} />
        <AdminStatCard label="Envoyés" value={envoyes} tone="warning" icon={Send} />
        <AdminStatCard label="À contresigner" value={aContresigner} tone="warning" icon={PenLine} />
        <AdminStatCard label="Acceptés" value={acceptes} tone="success" icon={CheckCircle2} />
      </div>

      <nav
        aria-label="Filtrer par état"
        className="mb-[var(--space-admin-4)] flex flex-wrap gap-[var(--space-admin-2)]"
      >
        {[{ id: null, label: "Tous" }, ...FILTRES_ETAT_DEVIS].map((f) => {
          const actif = f.id === filtre;
          return (
            <Link
              key={f.id ?? "tous"}
              href={f.id ? `${devisBase}?etat=${f.id}` : devisBase}
              aria-current={actif ? "page" : undefined}
              className={
                actif
                  ? "rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-fg)] px-[var(--space-admin-3)] py-[var(--space-admin-1)] text-[length:var(--text-admin-sm)] font-semibold text-[color:var(--color-admin-fg)]"
                  : "rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] px-[var(--space-admin-3)] py-[var(--space-admin-1)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-soft)]"
              }
            >
              {f.label}
            </Link>
          );
        })}
      </nav>

      {devisList.length === 0 ? (
        <p className="text-[length:var(--text-admin-base)] text-[color:var(--color-admin-fg-soft)]">
          Aucun devis. Créez votre premier devis avec &laquo;&nbsp;Nouveau devis&nbsp;&raquo;.
        </p>
      ) : devisAffiches.length === 0 ? (
        <p className="text-[length:var(--text-admin-base)] text-[color:var(--color-admin-fg-soft)]">
          Aucun devis dans cet état.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)]">
          <table className="w-full border-collapse bg-[color:var(--color-admin-paper)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]">
            <thead className="border-b border-[color:var(--color-admin-border)]">
              <tr>
                <th className={headCls}>Numéro</th>
                <th className={headCls}>Client</th>
                <th className={headCls}>Montant HT</th>
                <th className={headCls}>{certifie ? "Financement" : "Règlement"}</th>
                <th className={headCls}>Statut</th>
                <th className={headCls}>Validité</th>
                <th className={headCls}>Action</th>
              </tr>
            </thead>
            <tbody>
              {devisAffiches.map((devis) => {
                const isExpired =
                  devis.statut === "brouillon" || devis.statut === "envoye"
                    ? !devisDansSaValidite(devis.dateValidite, new Date())
                    : false;

                return (
                  <tr
                    key={devis.id}
                    className="border-b border-[color:var(--color-admin-border)] last:border-0"
                  >
                    <td className={cellCls}>
                      <span className="font-mono text-[length:var(--text-admin-xs)]">
                        {devis.numero}
                      </span>
                    </td>
                    <td className={cellCls}>
                      {clientIndex.get(devis.clientId) ?? (
                        <em className="text-[color:var(--color-admin-fg-muted)] not-italic">
                          Client introuvable
                        </em>
                      )}
                    </td>
                    <td className={cellCls}>
                      <span className="tabular-nums">{formatEur(devis.montantTotalHtCents)}</span>
                      {devis.montantOpcoEstimeCents !== null &&
                        devis.montantOpcoEstimeCents !== undefined && (
                          <div className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                            {certifie ? "OPCO" : "Tiers"} :{" "}
                            {formatEur(devis.montantOpcoEstimeCents)}
                            {/* Lot A4 — chiffre non adossé à un barème relevé. */}
                            {devis.opcoEstimationAvertissement && (
                              <span
                                className="ml-[var(--space-admin-1)] text-[color:var(--color-admin-warning)]"
                                title={
                                  certifie
                                    ? devis.opcoEstimationAvertissement
                                    : "Note d'estimation enregistrée (non affichée avant certification)"
                                }
                              >
                                {certifie && devis.opcoEstimationOrigine === "hors_fonds_legaux"
                                  ? "(hors fonds légaux)"
                                  : "(indicatif)"}
                              </span>
                            )}
                          </div>
                        )}
                    </td>
                    <td className={cellCls}>
                      {devis.financementSuggere ? (
                        libelleReglementDevis(devis.financementSuggere, certifie, "liste")
                      ) : (
                        <em className="text-[color:var(--color-admin-fg-muted)] not-italic">—</em>
                      )}
                    </td>
                    <td className={cellCls}>
                      {etatListeDevis(devis, piecesAContresigner) === "a_contresigner" ? (
                        <AdminBadge tone="warning" dot>
                          À contresigner
                        </AdminBadge>
                      ) : (
                        <span className="inline-flex flex-wrap items-center gap-[var(--space-admin-2)]">
                          <AdminBadge tone={STATUT_TONES[devis.statut] ?? "neutral"} dot>
                            {STATUT_LABELS[devis.statut] ?? devis.statut}
                          </AdminBadge>
                          {estDevisARelancer(
                            devis,
                            etatListeDevis(devis, piecesAContresigner),
                            relancesRecentes.has(devis.id) ||
                              remisMainPropre.has(devis.id) ||
                              enDelai.has(devis.id),
                            maintenant,
                          ) && (
                            <AdminBadge tone="warning" dot>
                              À relancer
                            </AdminBadge>
                          )}
                          <BadgeEmailDevis
                            statut={devis.statut}
                            enAttente={emailsEnAttente.has(devis.id)}
                            href={`/${locale}/${adminPrefix}/qualiopi/emails`}
                          />
                        </span>
                      )}
                    </td>
                    <td className={cellCls}>
                      <span
                        className={
                          isExpired
                            ? "text-[color:var(--color-admin-warning)]"
                            : "text-[color:var(--color-admin-fg-soft)]"
                        }
                      >
                        {formatDate(devis.dateValidite)}
                        {isExpired && (
                          <span className="ml-[var(--space-admin-1)] text-[length:var(--text-admin-xs)]">
                            (expiré)
                          </span>
                        )}
                      </span>
                    </td>
                    <td className={cellCls}>
                      <AdminButton
                        href={`${devisBase}/${devis.id}`}
                        variant="ghost"
                        size="sm"
                        iconAfter={ArrowRight}
                      >
                        Ouvrir
                      </AdminButton>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </AdminPageShell>
  );
}
