// Coaching 1-to-1 — liste de toutes les séances (admin, tous formateurs).
//
// 🔴 REFONTE 2026-08-03. Cette page était restée sur les jetons du SITE PUBLIC
// — `text-mocha`, `border-sand`, `bg-cream`, `text-terracotta` — et n'employait
// aucune primitive admin : un `<h1>` nu, un `<table>` nu, pas d'`AdminPageShell`.
// Sur le fond admin, ces couleurs sont quasi invisibles : c'est exactement la
// cause du « rien ne s'encadre » corrigé sur `coaching/page.tsx`. Ses deux
// sœurs — celle-ci et `coaching/formateurs` — avaient été oubliées.

import {
  AdminPageShell,
  AdminPageHeader,
  AdminCard,
  AdminTable,
  AdminEmptyState,
  AdminBadge,
  AdminButton,
} from "@/components/admin/ui";
import type { Metadata } from "next";
import type { AdminTableColumn } from "@/components/admin/ui";
import { ArrowRight, CalendarX, Plus } from "lucide-react";
import { listAllSessions } from "@/server/coaching-admin/queries";
import { coachingInterventionLabel, sessionStatutLabel } from "@/server/formateur/coaching-options";
import { gardePage } from "@/server/auth/garde-page";

// 🔴 Onglet intitulé « Console admin | Axion-IA » faute de `metadata` : sur un
// navigateur chargé, la page était introuvable parmi les onglets ouverts.
export const metadata: Metadata = {
  title: "Coaching — Séances 1-to-1 | Axion-IA Admin",
  robots: { index: false, follow: false },
};

const dateFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short" });

type Seance = Awaited<ReturnType<typeof listAllSessions>>[number];

export default async function CoachingSeancesPage({
  params,
}: {
  params: Promise<{ locale: string; adminPrefix: string }>;
}): Promise<React.ReactElement> {
  const { locale, adminPrefix } = await params;
  // 🔑 On appelle la garde pour son EFFET : sans session, elle redirige vers la
  // connexion. C'est ce que cette page doit garantir par elle-même — le proxy
  // ne peut pas être la seule couche (contournement du 2026-09-05).
  //
  // ⚠️ Pas de `<AccesRefuse>` ici, et ce n'est pas un oubli : en consultation,
  //    le seul refus possible est « rôle non reconnu », que le layout admin
  //    intercepte DÉJÀ avant de rendre ses enfants. La branche serait morte, et
  //    elle coûtait 1,64 kB gz au cliquet de bundle sur les 29 pages de ce lot
  //    (mesuré par Gate B) — `AccesRefuse` tire `next/link` et une icône.
  await gardePage("consultation", `/${locale}/${adminPrefix}/login`);

  const base = `/${locale}/${adminPrefix}/coaching/seances`;
  const sessions = await listAllSessions();

  const colonnes: ReadonlyArray<AdminTableColumn<Seance>> = [
    { key: "date", header: "Date", cell: (s) => dateFmt.format(s.dateSeance) },
    {
      key: "prestation",
      header: "Prestation",
      cell: (s) => coachingInterventionLabel(s.interventionSlug),
    },
    { key: "formateur", header: "Formateur", cell: (s) => `${s.trainer.prenom} ${s.trainer.nom}` },
    {
      key: "beneficiaire",
      header: "Bénéficiaire",
      cell: (s) =>
        s.beneficiaireNom
          ? `${s.beneficiaireNom}${s.beneficiaireEntreprise ? ` (${s.beneficiaireEntreprise})` : ""}`
          : "—",
    },
    {
      // Rattachement CRM : la colonne rend visible le lien parcours → client
      // (les séances legacy sans rattachement affichent un tiret).
      key: "client",
      header: "Client",
      cell: (s) => s.client?.raisonSociale ?? "—",
    },
    {
      key: "statut",
      header: "Statut",
      cell: (s) => <AdminBadge tone="neutral">{sessionStatutLabel(s.statut)}</AdminBadge>,
    },
    {
      // 🔴 Cette colonne affichait « 3 opt · 1 CR · 2 jrn » — trois abréviations
      // que rien n'explicitait, sous un en-tête « Contenu » qui ne les annonçait
      // pas davantage.
      key: "contenu",
      header: "Éléments consignés",
      cell: (s) => (
        <span className="admin-meta-small">
          {s._count.optimisations} optimisation{s._count.optimisations > 1 ? "s" : ""} ·{" "}
          {s._count.comptesRendus} compte{s._count.comptesRendus > 1 ? "s" : ""}-rendu
          {s._count.comptesRendus > 1 ? "s" : ""} · {s._count.journaux} entrée
          {s._count.journaux > 1 ? "s" : ""} de journal
        </span>
      ),
    },
  ];

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Séances 1-to-1"
        // 🔴 « TOUTES les séances » : la requête est plafonnée à 500. Au-delà,
        // la liste tronquait en silence, pendant que la tuile « Séances » du
        // tableau de bord — elle, non plafonnée — affichait le vrai total. Deux
        // chiffres contradictoires à un clic l'un de l'autre.
        description={
          sessions.length === 500
            ? "Les 500 séances les plus récentes, tous formateurs confondus."
            : "Toutes les séances d'accompagnement individuel, tous formateurs confondus."
        }
        actions={
          // Point d'entrée UI de createCoachingParcoursAction : l'admin crée le
          // parcours et AFFECTE le formateur (principe verrouillé par Will).
          <AdminButton href={`/${locale}/${adminPrefix}/coaching/parcours/new`} icon={Plus}>
            Nouveau parcours
          </AdminButton>
        }
      />

      <AdminCard>
        <AdminTable
          columns={colonnes}
          rows={sessions}
          getRowId={(s) => s.id}
          caption="Liste des séances de coaching 1-to-1"
          emptyState={
            <AdminEmptyState
              icon={<CalendarX size={22} aria-hidden="true" />}
              title="Aucune séance enregistrée"
              // 🔴 Vu en production le 2026-08-05 : ce texte disait d'ATTENDRE
              // qu'un formateur déclare une séance — l'exact contraire du
              // principe posé le même jour (« les formateurs ne construisent
              // rien : Axion-IA construit et affecte »), et du bouton
              // « Nouveau parcours » placé juste au-dessus. Un état vide qui
              // contredit l'action offerte apprend à ne pas lire les états vides.
              description="Créez le parcours depuis « Nouveau parcours » : vous planifiez les séances et désignez le formateur. Celles qu'un formateur déclare depuis son espace apparaissent également ici."
            />
          }
          rowAction={(s) => (
            <AdminButton href={`${base}/${s.id}`} variant="ghost" size="sm" iconAfter={ArrowRight}>
              Ouvrir
            </AdminButton>
          )}
        />
      </AdminCard>
    </AdminPageShell>
  );
}
