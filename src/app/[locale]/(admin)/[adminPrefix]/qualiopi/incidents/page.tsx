/**
 * Admin — Qualiopi · Registre des incidents (LOT 4 — pilotage réel).
 *
 * Liste des incidents (pédagogiques/administratifs/techniques) + déclaration,
 * suivi (compléter, décider, noter — jamais réécrire ni supprimer, L09) et
 * export PDF (6e registre). Les incidents et
 * leurs actions correctives alimentent M7/M9 du pilotage.
 * Server Component — auth + lecture DB. Composants clients pour les mutations.
 */

import type { Metadata } from "next";
import { AlertTriangle, CircleDot, CheckCircle2, Hash } from "lucide-react";

import { prisma } from "@/lib/prisma";
import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminStatCard } from "@/components/admin/ui/AdminStatCard";
import { listIncidents } from "@/server/qualiopi/registres/incidents-service";
import {
  creerIncidentAction,
  updateIncidentAction,
  ajouterNoteIncidentAction,
} from "@/server/actions/qualiopi/incidents";
import {
  LIBELLE_DECLARANT,
  LIBELLE_NATURE,
  LIBELLE_ORIGINE,
  type DeclarantIncident,
  type NatureIncident,
  type OrigineIncident,
} from "@/server/qualiopi/registres/incident-complement";
import { genererRegistrePdfAction } from "@/server/actions/qualiopi/exports-pdf";
import { IncidentForm } from "@/components/admin/qualiopi/IncidentForm";
import { IncidentRowActions } from "@/components/admin/qualiopi/IncidentRowActions";
import { PdfExportButton } from "@/components/admin/qualiopi/PdfExportButton";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardePage } from "@/server/auth/garde-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Qualiopi — Registre des incidents | Axion-IA Admin",
  robots: { index: false, follow: false },
};

const TYPE_LABELS: Record<string, string> = {
  pedagogique: "Pédagogique",
  administratif: "Administratif",
  technique: "Technique",
  autre: "Autre",
};

const GRAVITE_LABELS: Record<string, string> = {
  mineur: "Mineur",
  majeur: "Majeur",
  critique: "Critique",
};

const STATUT_LABELS: Record<string, string> = {
  ouvert: "Ouvert",
  en_cours: "En cours",
  resolu: "Résolu",
};

/** Date et heure du serveur, lues à l'heure de Paris. */
const DATE_HEURE_PARIS = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  dateStyle: "short",
  timeStyle: "short",
});

interface PageProps {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string }>;
}

export default async function QualiopiIncidentsPage({ params }: PageProps) {
  const { locale, adminPrefix } = await params;
  const acces = await gardePage("consultation", `/${locale}/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }

  const [incidents, sessionsRecentes, formateurs, organismes] = await Promise.all([
    listIncidents({ take: 500 }),
    // Sessions récentes proposées pour rattacher un incident (12 mois glissants).
    prisma.trainingSession.findMany({
      where: {
        // Date.now() est OK ici : Server Component re-render à chaque requête HTTP.
        // eslint-disable-next-line react-hooks/purity
        dateDebut: { gte: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000) },
      },
      select: { id: true, numero: true, titreSession: true },
      orderBy: { dateDebut: "desc" },
      take: 100,
    }),
    // Intervenants actifs, pour la mise en cause. Les deux natures sont chargées
    // séparément puis fusionnées en une seule liste : Will se demande « qui ? »,
    // pas « personne physique ou organisme ? ».
    //
    // 🔴 Recette du 2026-09-03 — ce `findMany` filtrait `statut: "sous_traitant"`,
    // et la liste ne proposait donc QUE Yann. Deux choses le contredisaient déjà
    // dans le produit :
    //   · « Déclarer une absence », sur la fiche de session, ouvre un incident
    //     avec `trainerId` pour N'IMPORTE QUEL formateur — l'incident de Camille
    //     Deroy, salariée, est en base, mais le registre ne sait pas la nommer ;
    //   · la fiche formateur affiche « 1 absence consignée » pour tous les
    //     statuts (décision du 2026-09-03 : « un salarié qui ne vient pas est un
    //     fait à piloter »), et elle renvoie explicitement vers ce registre.
    // Un incident constaté HORS session — un désistement appris après coup —
    // était donc inattribuable à une salariée, et n'atteignait jamais sa fiche.
    // Le champ reste facultatif, et l'art. 7 ne concerne toujours que les
    // externes : c'est la LISTE qui était trop étroite, pas la règle.
    prisma.trainer.findMany({
      where: { actif: true },
      select: { id: true, nom: true, prenom: true, statut: true },
      orderBy: [{ nom: "asc" }, { prenom: "asc" }],
    }),
    prisma.sousTraitant.findMany({
      where: { actif: true },
      select: { id: true, nom: true },
      orderBy: { nom: "asc" },
    }),
  ]);

  // Le statut est RENDU dans le libellé : « qui ? » se répond mieux quand on
  // voit d'un coup d'œil qu'on met en cause un salarié plutôt qu'un externe —
  // les suites ne sont pas les mêmes (art. 8 pour l'un, RH pour l'autre).
  const LIBELLE_STATUT: Record<string, string> = {
    salarie: "salarié",
    dirigeant: "dirigeant-formateur",
    sous_traitant: "sous-traitant",
  };
  /**
   * 🔴 La NATURE voyage À CÔTÉ du libellé, jamais dedans.
   *
   * Le libellé porte déjà « (salarié) » ou « (sous-traitant) », et l'écran a
   * besoin de la même information pour dire ce qui va se passer. La tentation
   * est de la relire dans cette chaîne ; ce serait laisser un texte d'affichage
   * décider du sens d'un champ, et n'importe quelle retouche de vocabulaire le
   * casserait en silence. Elle se DÉRIVE donc du `statut` en base, et le type
   * la rend obligatoire côté composant.
   *
   * `dirigeant` est un INTERNE : le dirigeant-formateur n'est pas un
   * prestataire, sa reconduction ne se pose pas.
   */
  const NATURE_PAR_STATUT: Record<string, "interne" | "externe"> = {
    salarie: "interne",
    dirigeant: "interne",
    sous_traitant: "externe",
  };
  const intervenants = [
    ...formateurs.map((t) => ({
      valeur: `Trainer:${t.id}`,
      libelle:
        `${t.prenom} ${t.nom}`.trim() +
        (LIBELLE_STATUT[t.statut] !== undefined ? ` (${LIBELLE_STATUT[t.statut]})` : ""),
      // Un statut inconnu retombe sur « externe » : c'est la mention la plus
      // prudente à afficher, puisqu'annoncer à tort un dossier RH serait une
      // allégation sur une personne.
      nature: NATURE_PAR_STATUT[t.statut] ?? ("externe" as const),
    })),
    // Un organisme sous-traitant est externe par nature : il n'a pas de statut
    // à lire, la question ne se pose pas.
    ...organismes.map((o) => ({
      valeur: `SousTraitant:${o.id}`,
      libelle: `${o.nom} (organisme)`,
      nature: "externe" as const,
    })),
  ];

  const ouverts = incidents.filter((i) => i.statut !== "resolu").length;
  const critiques = incidents.filter((i) => i.gravite === "critique").length;
  const avecAction = incidents.filter((i) => i.actionCorrective.trim().length > 0).length;

  const cellCls =
    "px-[var(--space-admin-4)] py-[var(--space-admin-3)] align-top text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]";
  const headCls =
    "px-[var(--space-admin-4)] py-[var(--space-admin-3)] text-left text-[length:var(--text-admin-xs)] font-semibold uppercase tracking-wide text-[color:var(--color-admin-fg-muted)]";

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Registre des incidents"
        description="Incidents pédagogiques, administratifs et techniques, et actions correctives (amélioration continue). Ces incidents et leurs actions correctives sont repris dans le tableau de pilotage."
        actions={
          <PdfExportButton
            label="Exporter le registre (PDF)"
            input={{ type: "incidents" as const }}
            action={genererRegistrePdfAction}
          />
        }
      />

      {/* KPIs */}
      <div className="mb-[var(--space-admin-6)] grid grid-cols-1 gap-[var(--space-admin-5)] sm:grid-cols-4">
        {/* 🔴 Cette tuile comptait les lignes CHARGÉES, pas celles en base : la
            requête est plafonnée. Au-delà du plafond, elle annonçait le plafond
            comme s'il s'agissait du total. */}
        <AdminStatCard
          label="Total incidents"
          value={incidents.length}
          {...(incidents.length === 500 ? { meta: "500 plus récents affichés" } : {})}
          icon={Hash}
        />
        <AdminStatCard
          label="Ouverts / en cours"
          value={ouverts}
          tone={ouverts > 0 ? "warning" : "success"}
          icon={CircleDot}
        />
        <AdminStatCard
          label="Critiques"
          value={critiques}
          tone={critiques > 0 ? "destructive" : "success"}
          icon={AlertTriangle}
        />
        <AdminStatCard
          label="Avec action corrective"
          value={avecAction}
          tone={avecAction < incidents.length ? "warning" : "success"}
          icon={CheckCircle2}
        />
      </div>

      {/* Formulaire déclaration */}
      <div className="mb-[var(--space-admin-8)]">
        <IncidentForm
          creerAction={creerIncidentAction}
          sessions={sessionsRecentes}
          intervenants={intervenants}
        />
      </div>

      {/* Liste */}
      {incidents.length === 0 ? (
        <p className="text-[length:var(--text-admin-base)] text-[color:var(--color-admin-fg-soft)]">
          Aucun incident enregistré. Déclarez le premier via le formulaire ci-dessus.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)]">
          <table className="w-full border-collapse bg-[color:var(--color-admin-paper)] text-[length:var(--text-admin-sm)]">
            <thead className="border-b border-[color:var(--color-admin-border)]">
              <tr>
                <th className={headCls}>Date</th>
                <th className={headCls}>Type</th>
                <th className={headCls}>Gravité</th>
                <th className={headCls}>Titre</th>
                <th className={headCls}>Session</th>
                <th className={headCls}>Action corrective</th>
                <th className={headCls}>Statut</th>
                <th className={headCls}>Suivi (notes signées)</th>
                <th className={headCls}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {incidents.map((i) => (
                <tr
                  key={i.id}
                  className="border-b border-[color:var(--color-admin-border)] last:border-b-0"
                >
                  <td className={cellCls}>
                    {i.dateIncident.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}
                  </td>
                  <td className={cellCls}>{TYPE_LABELS[i.type] ?? i.type}</td>
                  <td className={cellCls}>
                    <span
                      className={
                        i.gravite === "critique"
                          ? "font-semibold text-[color:var(--color-admin-error)]"
                          : i.gravite === "majeur"
                            ? "text-[color:var(--color-admin-warning)]"
                            : "text-[color:var(--color-admin-fg-soft)]"
                      }
                    >
                      {GRAVITE_LABELS[i.gravite] ?? i.gravite}
                    </span>
                  </td>
                  <td className={cellCls}>
                    <span className="font-medium">{i.titre}</span>
                    <span className="mt-1 block text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                      {i.nature
                        ? LIBELLE_NATURE[i.nature as NatureIncident]
                        : "Nature non qualifiée"}
                      {" · signalé par "}
                      {i.declarant
                        ? LIBELLE_DECLARANT[i.declarant as DeclarantIncident].toLowerCase()
                        : "non tracé"}
                      {" · "}
                      {i.origine
                        ? LIBELLE_ORIGINE[i.origine as OrigineIncident]
                        : "origine non tracée"}
                    </span>
                    {i.description ? (
                      <span
                        className="mt-1 line-clamp-2 block max-w-sm text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]"
                        title={i.description ?? ""}
                      >
                        {i.description}
                      </span>
                    ) : null}
                  </td>
                  <td className={cellCls}>
                    {i.session ? (
                      <span className="text-[length:var(--text-admin-xs)]">{i.session.numero}</span>
                    ) : (
                      <span className="text-[color:var(--color-admin-fg-muted)]">—</span>
                    )}
                  </td>
                  <td className={cellCls}>
                    {i.actionCorrective.trim() ? (
                      <span
                        className="line-clamp-2 max-w-xs text-[length:var(--text-admin-xs)]"
                        title={i.actionCorrective ?? ""}
                      >
                        {i.actionCorrective}
                      </span>
                    ) : (
                      <span className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-warning)]">
                        À définir
                      </span>
                    )}
                  </td>
                  <td className={cellCls}>
                    <span
                      className={
                        i.statut === "resolu"
                          ? "text-[color:var(--color-admin-success)]"
                          : i.statut === "en_cours"
                            ? "text-[color:var(--color-admin-warning)]"
                            : "text-[color:var(--color-admin-error)]"
                      }
                    >
                      {STATUT_LABELS[i.statut] ?? i.statut}
                    </span>
                    {i.resoluAt ? (
                      <span className="block text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                        le {i.resoluAt.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}
                      </span>
                    ) : null}
                  </td>
                  <td className={cellCls}>
                    {i.notes.length === 0 ? (
                      <span className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                        Aucune note
                      </span>
                    ) : (
                      <ol className="flex max-w-sm flex-col gap-[var(--space-admin-2)]">
                        {i.notes.map((n) => (
                          <li key={n.id} className="text-[length:var(--text-admin-xs)]">
                            <span className="block text-[color:var(--color-admin-fg-muted)]">
                              {DATE_HEURE_PARIS.format(n.creeLe)} — {n.auteurNom}
                            </span>
                            <span className="whitespace-pre-line">{n.texte}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </td>
                  <td className={cellCls}>
                    <IncidentRowActions
                      incident={{
                        id: i.id,
                        statut: i.statut,
                        nature: i.nature,
                        declarant: i.declarant,
                        origine: i.origine,
                        actionCorrective: i.actionCorrective,
                      }}
                      updateAction={updateIncidentAction}
                      noteAction={ajouterNoteIncidentAction}
                    />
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
