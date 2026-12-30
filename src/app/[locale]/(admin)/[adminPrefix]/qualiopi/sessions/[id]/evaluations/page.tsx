/**
 * Admin — Qualiopi · Évaluations des acquis d'une session (T9).
 *
 * Charge session + formation (objectifsPédagogiques) + enrollments +
 * évaluations existantes côté serveur. Affiche par stagiaire :
 *   - ses évaluations passées (type / score / niveau / réussite) ;
 *   - un formulaire d'ajout d'évaluation (EvaluationForm) ;
 *   - un bloc attestation avec bouton générer + lien de vérification.
 *
 * Server Component. Force-dynamic. Robots noindex.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { inscriptionsActives } from "@/server/qualiopi/inscriptions/inscriptions-actives";
import Link from "next/link";

import { prisma } from "@/lib/prisma";
import { EvaluationForm } from "@/components/admin/qualiopi/EvaluationForm";
import { GenererAttestationButton } from "@/components/admin/qualiopi/GenererAttestationButton";
import { normaliserObjectifsPedagogiques } from "@/server/qualiopi/formations/objectifs";
import {
  createEvaluationAcquisAction,
  genererAttestationAction,
} from "@/server/actions/qualiopi/evaluations";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardePage } from "@/server/auth/garde-page";
import { CLASSE_ANCRE_SECTION } from "@/features/admin-qualiopi/session-hub/ancres";
import { BilansFinFormationConsole } from "@/components/admin/qualiopi/BilansFinFormationConsole";
import { GrillesSuiviQualiteSession } from "@/components/admin/qualiopi/GrillesSuiviQualiteSession";
import { peutEngager } from "@/server/auth/habilitations";
import { lireGrillesDeLaSession } from "@/server/qualiopi/formateurs-independants/suivi-qualite/console";
import { suiviQualiteAllumeLe } from "@/server/qualiopi/formateurs-independants/suivi-qualite/lecture";
import { lireBilansConsole } from "@/server/qualiopi/formateurs-independants/bilan-fin-formation/console";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Qualiopi — Évaluations des acquis | Axion-IA Admin",
  robots: { index: false, follow: false },
};

// ─────────────────────────────────────────────────────────────────────────────
// Helpers de libellés
// ─────────────────────────────────────────────────────────────────────────────

const TYPE_LABELS: Record<string, string> = {
  initiale: "Initiale",
  intermediaire: "Intermédiaire",
  finale: "Finale",
};

const NIVEAU_LABELS: Record<string, string> = {
  non_acquis: "Non acquis",
  partiellement_acquis: "Partiellement acquis",
  acquis: "Acquis",
};

const ATTESTATION_LABELS: Record<string, string> = {
  complete: "Complète",
  partielle: "Partielle",
  aucune: "Aucune",
};

function niveauCouleur(niveau: string): string {
  if (niveau === "acquis") return "text-[color:var(--color-admin-success)]";
  if (niveau === "partiellement_acquis") return "text-[color:var(--color-admin-warning)]";
  return "text-[color:var(--color-admin-error)]";
}

function attestationCouleur(resultat: string | null): string {
  if (resultat === "complete") return "text-[color:var(--color-admin-success)]";
  if (resultat === "partielle") return "text-[color:var(--color-admin-warning)]";
  if (resultat === "aucune") return "text-[color:var(--color-admin-error)]";
  return "text-[color:var(--color-admin-fg-muted)]";
}

// ─────────────────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────────────────

interface PageProps {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string; id: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

export default async function EvaluationsPage({ params, searchParams }: PageProps) {
  const { locale, adminPrefix, id } = await params;
  const acces = await gardePage("consultation", `/${locale}/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }

  // ── Chargement session + formation + enrollments + évaluations ──────────────
  const session = await prisma.trainingSession.findUnique({
    where: { id },
    include: {
      formation: {
        select: {
          titre: true,
          dureeHeures: true,
          objectifsPedagogiques: true,
        },
      },
      enrollments: {
        where: { ...inscriptionsActives() },
        include: {
          trainee: { select: { nom: true, prenom: true, email: true } },
          evaluations: {
            orderBy: { dateEvaluation: "asc" },
          },
          attestationDocument: {
            select: { id: true, qrToken: true },
          },
        },
        orderBy: [{ trainee: { nom: "asc" } }, { trainee: { prenom: "asc" } }],
      },
    },
  });

  if (!session) notFound();

  // Lot G2 — le bilan de fin de formation des formateurs indépendants : `null` (rien
  // n'est montré) tant que `formateurs.bilan_fin_formation` est éteint.
  const bilans = await lireBilansConsole(id).catch(() => null);
  // Qualiopi ind. 21 — les grilles de suivi qualité rattachées à la session : `null` (rien
  // n'est montré) tant que `formateurs.suivi_qualite` est éteint ou hors de l'acte.
  const grillesSuivi =
    peutEngager(acces.role, "habiliter_formateur") && (await suiviQualiteAllumeLe()) !== null
      ? await lireGrillesDeLaSession(id).catch(() => null)
      : null;
  const sp = (await searchParams) ?? {};
  const message = (k: string): string | null =>
    typeof sp[k] === "string" ? (sp[k] as string) : null;

  // 🔴 Parcours à blanc 2026-07-27. Cette normalisation ne connaissait que
  // `libelle` et retombait sur `String(o)`. Or le catalogue écrit
  // `{ id, verbe, description }` : la grille de compétences s'ouvrait donc avec
  // cinq lignes préremplies « [object Object] », sur l'écran qui sert à évaluer
  // les acquis (indicateur 11). Normalisation partagée désormais.
  const objectifsPedagogiques = normaliserObjectifsPedagogiques(
    session.formation?.objectifsPedagogiques,
  );

  const sectionHeadCls =
    "text-[length:var(--text-admin-base)] font-semibold text-[color:var(--color-admin-fg)] mb-[var(--space-admin-3)]";
  const headCls =
    "px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-left text-[length:var(--text-admin-xs)] font-semibold uppercase tracking-wide text-[color:var(--color-admin-fg-muted)]";
  const cellCls = "px-[var(--space-admin-3)] py-[var(--space-admin-2)] align-top";

  return (
    <>
      {/* L2 — fil d'Ariane, retour à la fiche et en-tête : `sessions/[id]/layout.tsx`. */}
      <h2 className="mb-[var(--space-admin-1)] text-[length:var(--text-admin-lg)] font-semibold text-[color:var(--color-admin-fg)]">
        Évaluations des acquis
      </h2>
      <p className="mb-[var(--space-admin-5)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
        {`Formation : ${session.formation?.titre ?? "—"} · ${session.enrollments.length} stagiaire${session.enrollments.length > 1 ? "s" : ""}`}
      </p>

      {bilans !== null ? (
        <BilansFinFormationConsole
          sessionId={id}
          retour={`/${locale}/${adminPrefix}/qualiopi/sessions/${id}/evaluations`}
          lignes={bilans}
          ok={message("ok")}
          erreur={message("erreur")}
        />
      ) : null}

      {grillesSuivi !== null ? (
        <GrillesSuiviQualiteSession base={`/${locale}/${adminPrefix}`} grilles={grillesSuivi} />
      ) : null}

      {session.enrollments.length === 0 ? (
        <p className="text-[length:var(--text-admin-base)] text-[color:var(--color-admin-fg-soft)]">
          Aucun stagiaire actif inscrit à cette session.
        </p>
      ) : (
        // `id` stables : le fil conducteur mène au cadre du stagiaire visé
        // (`/evaluations#insc-{id}`) — évaluer, puis attester, en un clic.
        <div id="evaluations-stagiaires" className="space-y-[var(--space-admin-8)]">
          {session.enrollments.map((enrollment) => {
            const evalFinale = [...enrollment.evaluations]
              .filter((e) => e.type === "finale")
              .sort((a, b) => b.dateEvaluation.getTime() - a.dateEvaluation.getTime())[0];

            return (
              <section
                key={enrollment.id}
                id={`insc-${enrollment.id}`}
                className={`rounded-[var(--radius-admin-lg)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)] ${CLASSE_ANCRE_SECTION}`}
              >
                {/* En-tête stagiaire */}
                <div className="mb-[var(--space-admin-4)] flex flex-wrap items-start justify-between gap-[var(--space-admin-3)]">
                  <div>
                    <p className="text-[length:var(--text-admin-base)] font-semibold text-[color:var(--color-admin-fg)]">
                      {enrollment.trainee.prenom} {enrollment.trainee.nom}
                    </p>
                    <p className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                      {enrollment.trainee.email}
                    </p>
                  </div>

                  {/* Bloc attestation */}
                  <div className="flex flex-col items-end gap-[var(--space-admin-2)]">
                    {enrollment.attestationResultat !== null ? (
                      <span
                        className={`text-[length:var(--text-admin-sm)] font-medium ${attestationCouleur(enrollment.attestationResultat)}`}
                      >
                        Attestation :{" "}
                        {ATTESTATION_LABELS[enrollment.attestationResultat] ??
                          enrollment.attestationResultat}
                      </span>
                    ) : (
                      <span className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                        Attestation non générée
                      </span>
                    )}

                    {/* Lien vérification si attestation existante */}
                    {enrollment.attestationDocument?.qrToken && (
                      <Link
                        href={`/${locale}/verifier-attestation/${enrollment.attestationDocument.qrToken}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-accent)] underline-offset-2 hover:underline"
                      >
                        Vérifier l&apos;attestation →
                      </Link>
                    )}

                    <GenererAttestationButton
                      enrollmentId={enrollment.id}
                      genererAction={genererAttestationAction}
                      dejaGeneree={enrollment.attestationResultat !== null}
                    />
                  </div>
                </div>

                {/* Tableau des évaluations existantes */}
                {enrollment.evaluations.length > 0 ? (
                  <div className="mb-[var(--space-admin-5)] overflow-x-auto rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)]">
                    <table className="w-full border-collapse text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]">
                      <thead className="border-b border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface)]">
                        <tr>
                          <th className={headCls}>Type</th>
                          <th className={headCls}>Date</th>
                          <th className={headCls}>Score</th>
                          <th className={headCls}>Niveau</th>
                          <th className={headCls}>Réussite</th>
                        </tr>
                      </thead>
                      <tbody>
                        {enrollment.evaluations.map((ev) => (
                          <tr
                            key={ev.id}
                            className="border-b border-[color:var(--color-admin-border)] last:border-b-0"
                          >
                            <td className={cellCls}>
                              <span
                                className={
                                  ev.type === "finale"
                                    ? "font-semibold text-[color:var(--color-admin-fg)]"
                                    : "text-[color:var(--color-admin-fg-soft)]"
                                }
                              >
                                {TYPE_LABELS[ev.type] ?? ev.type}
                              </span>
                            </td>
                            <td className={cellCls}>
                              {new Date(ev.dateEvaluation).toLocaleDateString("fr-FR", {
                                timeZone: "Europe/Paris",
                              })}
                            </td>
                            <td className={cellCls}>
                              {ev.scorePct} % ({ev.scoreObtenu}/{ev.scoreMax})
                            </td>
                            <td className={cellCls}>
                              <span className={niveauCouleur(ev.niveauGlobal)}>
                                {NIVEAU_LABELS[ev.niveauGlobal] ?? ev.niveauGlobal}
                              </span>
                            </td>
                            <td className={cellCls}>
                              {ev.reussite ? (
                                <span className="text-[color:var(--color-admin-success)]">Oui</span>
                              ) : (
                                <span className="text-[color:var(--color-admin-error)]">Non</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {/* Résumé évaluation finale */}
                    {evalFinale &&
                      (() => {
                        // 🔴 UI 2026-07-27 — même faux échec que sur l'attestation,
                        // corrigé là-bas mais pas ici. Une évaluation dont AUCUNE
                        // compétence n'est notée affichait « score 0 % — Non
                        // acquis » : un oubli de saisie devenait un échec à
                        // l'écran, et c'est sur cet écran qu'on décide d'éditer
                        // l'attestation. `scorePct = 0` et `niveauGlobal` sont ici
                        // des artefacts d'une saisie vide, pas un résultat.
                        const notes = Array.isArray(evalFinale.competences)
                          ? (evalFinale.competences as unknown[])
                          : [];
                        const sansAucuneNote = notes.length === 0;
                        return (
                          <p className="border-t border-[color:var(--color-admin-border)] px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                            {sansAucuneNote ? (
                              <>
                                Évaluation finale enregistrée, mais{" "}
                                <strong>aucune compétence n&apos;est notée</strong> : le score de 0
                                % est un artefact de saisie, pas un résultat. L&apos;attestation
                                portera « Évaluation des acquis non réalisée » tant que les
                                compétences ne sont pas renseignées.
                              </>
                            ) : (
                              <>
                                Évaluation finale (la plus récente) : score {evalFinale.scorePct} %
                                —{" "}
                                {NIVEAU_LABELS[evalFinale.niveauGlobal] ?? evalFinale.niveauGlobal}
                                {evalFinale.recommandations
                                  ? ` — Recommandations : ${evalFinale.recommandations}`
                                  : ""}
                              </>
                            )}
                          </p>
                        );
                      })()}
                  </div>
                ) : (
                  <p className="mb-[var(--space-admin-4)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
                    Aucune évaluation enregistrée pour ce stagiaire.
                  </p>
                )}

                {/* Formulaire d'ajout d'évaluation */}
                <div>
                  <h3 className={sectionHeadCls}>Ajouter une évaluation</h3>
                  <EvaluationForm
                    enrollmentId={enrollment.id}
                    objectifsPedagogiques={objectifsPedagogiques}
                    createAction={createEvaluationAcquisAction}
                  />
                </div>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
