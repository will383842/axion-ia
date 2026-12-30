/**
 * Admin — Qualiopi · Détail / édition d&apos;une formation (T19 Cluster L1).
 *
 * Affiche :
 *   - Fiche de statut (statut, statutGeneration, ratioPratiquePct, score, validatedAt).
 *   - `FormationLifecycleButtons` (valider / publier / lancer génération / indicateurs).
 *   - `FormationForm` en mode édition (titre, méthodes, seuils).
 *   - Liens vers sous-pages supports et certification.
 *
 * Server Component — auth + redirect, force-dynamic, noindex.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";

import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { FormationForm } from "@/components/admin/qualiopi/FormationForm";
import { FormationLifecycleButtons } from "@/components/admin/qualiopi/FormationLifecycleButtons";
import { getFormationById } from "@/server/qualiopi/formations/formations";
import { normaliserObjectifsPedagogiques } from "@/server/qualiopi/formations/objectifs";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardePage } from "@/server/auth/garde-page";
import { SessionsLieesSection } from "@/components/admin/qualiopi/SessionsLiees";
import { listerSessionsLiees } from "@/server/qualiopi/sessions/sessions-liees";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Qualiopi — Formation | Axion-IA Admin",
  robots: { index: false, follow: false },
};

// ─────────────────────────────────────────────────────────────────────────────
// Libellés
// ─────────────────────────────────────────────────────────────────────────────

const GENERATION_LABELS: Record<string, string> = {
  intention: "Intention",
  structure_generee: "Structure générée",
  contenu_evalue: "Contenu évalué",
  structure_validee: "Structure validée",
  contenu_genere: "Contenu généré",
  contenu_valide: "Contenu validé",
  assemble: "Assemblé",
  publie: "Publié",
  archive: "Archivé",
};

const STATUT_LABELS: Record<string, string> = {
  actif: "Actif",
  publie: "Publié",
  archive: "Archivé",
};

const MODALITE_LABELS: Record<string, string> = {
  presentiel: "Présentiel",
  distanciel: "Distanciel",
  hybride: "Hybride",
};

// ─────────────────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────────────────

interface PageProps {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string; id: string }>;
}

export default async function QualiopiFormationDetailPage({ params }: PageProps) {
  const { locale, adminPrefix, id } = await params;
  const acces = await gardePage("consultation", `/${locale}/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }

  const formation = await getFormationById(id);
  if (!formation) notFound();

  const formationsBase = `/${locale}/${adminPrefix}/qualiopi/formations`;
  const formationBase = `${formationsBase}/${id}`;
  // Lot L4 — lien RETOUR vers les sessions de cette formation.
  const sessionsLiees = await listerSessionsLiees({ formationId: formation.id });

  const infoLabelCls =
    "text-[length:var(--text-admin-xs)] tracking-wide text-[color:var(--color-admin-fg-muted)] uppercase";
  const infoValueCls =
    "mt-0.5 text-[length:var(--text-admin-sm)] font-medium text-[color:var(--color-admin-fg)]";
  const sectionHeadCls =
    "text-[length:var(--text-admin-base)] font-semibold text-[color:var(--color-admin-fg)] mb-[var(--space-admin-3)]";

  return (
    <AdminPageShell width="wide">
      {/* Fil d&apos;Ariane */}
      <div className="mb-[var(--space-admin-4)] flex items-center gap-[var(--space-admin-3)]">
        <Link
          href={formationsBase}
          className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-accent)] underline-offset-2 hover:underline"
        >
          ← Formations
        </Link>
      </div>

      <AdminPageHeader
        title={formation.titre}
        description={`Formation ${formation.numero} · ${MODALITE_LABELS[formation.modalite] ?? formation.modalite} · ${formation.dureeHeures} h`}
      />

      {/* ── Fiche de statut ───────────────────────────────────────────────── */}
      <section className="mb-[var(--space-admin-8)]">
        <h2 className={sectionHeadCls}>État de la formation</h2>
        <div className="grid grid-cols-2 gap-[var(--space-admin-4)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)] sm:grid-cols-4">
          {/* Statut */}
          <div>
            <p className={infoLabelCls}>Statut</p>
            <p
              className={
                formation.statut === "publie"
                  ? `${infoValueCls} text-[color:var(--color-admin-success)]`
                  : formation.statut === "archive"
                    ? `${infoValueCls} text-[color:var(--color-admin-fg-muted)]`
                    : `${infoValueCls} text-[color:var(--color-admin-warning)]`
              }
            >
              {STATUT_LABELS[formation.statut] ?? formation.statut}
            </p>
          </div>

          {/* Statut génération */}
          <div>
            <p className={infoLabelCls}>Génération IA</p>
            <p
              className={
                formation.statutGeneration === "publie"
                  ? `${infoValueCls} text-[color:var(--color-admin-success)]`
                  : formation.statutGeneration === "archive"
                    ? `${infoValueCls} text-[color:var(--color-admin-fg-muted)]`
                    : `${infoValueCls} text-[color:var(--color-admin-warning)]`
              }
            >
              {GENERATION_LABELS[formation.statutGeneration] ?? formation.statutGeneration}
            </p>
          </div>

          {/* Ratio pratique */}
          <div>
            <p className={infoLabelCls}>Ratio pratique</p>
            <p className={infoValueCls}>
              {formation.ratioPratiquePct != null ? (
                `${formation.ratioPratiquePct} %`
              ) : (
                <span className="text-[color:var(--color-admin-fg-muted)]">Non défini</span>
              )}
            </p>
          </div>

          {/* Seuil de réussite */}
          <div>
            <p className={infoLabelCls}>Seuil de réussite</p>
            <p className={infoValueCls}>{formation.seuilReussitePct} %</p>
          </div>

          {/* Validation humaine */}
          <div>
            <p className={infoLabelCls}>Validée (AI Act art. 50)</p>
            <p className={infoValueCls}>
              {formation.validatedAt != null ? (
                <span className="text-[color:var(--color-admin-success)]">
                  Oui —{" "}
                  {new Date(formation.validatedAt).toLocaleDateString("fr-FR", {
                    timeZone: "Europe/Paris",
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                  })}
                </span>
              ) : (
                <span className="text-[color:var(--color-admin-error)]">Non validée</span>
              )}
            </p>
          </div>

          {/* Accessibilité handicap */}
          <div>
            <p className={infoLabelCls}>Accessible handicap</p>
            <p className={infoValueCls}>
              {formation.accessibleHandicap ? (
                <span className="text-[color:var(--color-admin-success)]">Oui</span>
              ) : (
                <span className="text-[color:var(--color-admin-fg-muted)]">Non</span>
              )}
            </p>
          </div>

          {/* Indicateurs publiés */}
          <div>
            <p className={infoLabelCls}>Indicateurs publiés</p>
            <p className={infoValueCls}>
              {formation.indicateursPubliesAt != null ? (
                <span className="text-[color:var(--color-admin-success)]">
                  Oui —{" "}
                  {new Date(formation.indicateursPubliesAt).toLocaleDateString("fr-FR", {
                    timeZone: "Europe/Paris",
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                  })}
                </span>
              ) : (
                <span className="text-[color:var(--color-admin-fg-muted)]">Non</span>
              )}
            </p>
          </div>

          {/* CPF éligible */}
          <div>
            <p className={infoLabelCls}>Éligible CPF</p>
            <p className={infoValueCls}>
              {formation.cpfEligible ? (
                <span className="text-[color:var(--color-admin-success)]">Oui</span>
              ) : (
                <span className="text-[color:var(--color-admin-fg-muted)]">Non</span>
              )}
            </p>
          </div>
        </div>
      </section>

      {/* ── Sessions (lot L4) : chacune mène à LA fiche session. ──────────── */}
      <SessionsLieesSection
        sessions={sessionsLiees}
        sessionsHref={`/${locale}/${adminPrefix}/qualiopi/sessions`}
        vide="Aucune session n'a encore été ouverte pour cette formation."
      />

      {/* ── Cycle de vie ─────────────────────────────────────────────────── */}
      <section className="mb-[var(--space-admin-8)]">
        <h2 className={sectionHeadCls}>Actions</h2>
        <FormationLifecycleButtons
          formationId={formation.id}
          statut={formation.statut}
          statutGeneration={formation.statutGeneration}
          validatedAt={formation.validatedAt ?? null}
          ratioPratiquePct={formation.ratioPratiquePct ?? null}
        />
      </section>

      {/* ── Formulaire d&apos;édition ─────────────────────────────────────── */}
      <section className="mb-[var(--space-admin-8)]">
        <h2 className={sectionHeadCls}>Modifier la formation</h2>
        <FormationForm
          id={formation.id}
          initial={{
            titre: formation.titre,
            methodesPedagogiques: formation.methodesPedagogiques || null,
            moyensTechniques: formation.moyensTechniques,
            seuilReussitePct: formation.seuilReussitePct ?? null,
            ratioPratiquePct: formation.ratioPratiquePct ?? null,
            accessibleHandicap: formation.accessibleHandicap,
            niveau: formation.niveau,
            prerequis: formation.prerequis,
            secteurCible: formation.secteurCible,
            outilsClient: formation.outilsClient,
            objectifsTexte: normaliserObjectifsPedagogiques(formation.objectifsPedagogiques).join(
              "\n",
            ),
          }}
        />
      </section>

      {/* ── Liens sous-pages ──────────────────────────────────────────────── */}
      <section>
        <h2 className={sectionHeadCls}>Sous-sections</h2>
        <div className="flex flex-wrap gap-[var(--space-admin-4)]">
          {/* En premier : c'est le contenu opposable, et il n'était visible
              nulle part dans la console avant le 2026-08-06. */}
          <Link
            href={`${formationBase}/programme`}
            className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] px-[var(--space-admin-4)] py-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-accent)] hover:bg-[color:var(--color-admin-surface)]"
          >
            Programme pédagogique →
          </Link>
          <Link
            href={`${formationBase}/animer`}
            className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] px-[var(--space-admin-4)] py-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-accent)] hover:bg-[color:var(--color-admin-surface)]"
          >
            Tout pour animer →
          </Link>
          <Link
            href={`${formationBase}/supports`}
            className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] px-[var(--space-admin-4)] py-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-accent)] hover:bg-[color:var(--color-admin-surface)]"
          >
            Supports pédagogiques →
          </Link>
          <Link
            href={`${formationBase}/certification`}
            className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] px-[var(--space-admin-4)] py-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-accent)] hover:bg-[color:var(--color-admin-surface)]"
          >
            Certification RS/RNCP →
          </Link>
        </div>
      </section>
    </AdminPageShell>
  );
}
