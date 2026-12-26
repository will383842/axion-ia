/**
 * Admin — Qualiopi · Fiche stagiaire (R10).
 * Édition identité + handicap (write-only chiffré) + consentements, puis le
 * parcours de la personne (inscriptions et pièces nominatives, lecture seule).
 * Le détail handicap chiffré n'est jamais déchiffré ni affiché ici (RGPD).
 */

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { BesoinAdaptationReveal } from "@/components/admin/qualiopi/BesoinAdaptationReveal";
import { lireBesoinAdaptationAction } from "@/server/actions/qualiopi/portail";
import { TraineeForm } from "@/components/admin/qualiopi/TraineeForm";
import { getTrainee } from "@/server/qualiopi/trainees/trainees";
import { getParcoursStagiaire } from "@/server/qualiopi/trainees/parcours-stagiaire";
import { ParcoursStagiaireSection } from "@/components/admin/qualiopi/ParcoursStagiaire";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { listClients } from "@/server/qualiopi/crm/clients";
import { SectionEmailsManuels } from "@/components/admin/email-manuel/SectionEmailsManuels";
import { gardePage } from "@/server/auth/garde-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Qualiopi — Fiche stagiaire | Axion-IA Admin",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string; id: string }>;
}

export default async function FicheStagiairePage({ params }: PageProps) {
  const { locale, adminPrefix, id } = await params;
  const acces = await gardePage("consultation", `/${locale}/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }

  const base = `/${locale}/${adminPrefix}/qualiopi/stagiaires`;
  const trainee = await getTrainee(id);
  if (!trainee) notFound();
  const parcours = await getParcoursStagiaire(trainee.id);

  // 🔴 F1 — mêmes clients qu'à la création. Une fiche déjà enregistrée dont
  // l'entreprise DÉSIGNE un client existant se rouvre sur ce client : c'est
  // ainsi que les variantes déjà écrites en base convergent au prochain
  // enregistrement, au lieu de rester côte à côte pour toujours.
  const clients = (await listClients()).map((c) => ({
    id: c.id,
    numero: c.numero,
    raisonSociale: c.raisonSociale,
  }));

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader title={`${trainee.prenom} ${trainee.nom}`} description={trainee.email} />

      <div className="mb-[var(--space-admin-5)]">
        <Link href={base} className="text-[color:var(--color-admin-accent)] underline">
          ← Retour aux stagiaires
        </Link>
      </div>

      <TraineeForm
        mode="edit"
        baseHref={base}
        traineeId={trainee.id}
        clients={clients}
        initial={{
          nom: trainee.nom,
          prenom: trainee.prenom,
          email: trainee.email,
          telephone: trainee.telephone,
          entreprise: trainee.entreprise,
          fonction: trainee.fonction,
          situationHandicap: trainee.situationHandicap,
          consentementFormation: trainee.consentementFormation,
          consentementEmail: trainee.consentementEmail,
          handicapDetailsPresent: trainee.handicapDetailsChiffre != null,
        }}
      />

      {/*
        🔴 Le besoin déclaré n'était lisible NULLE PART (corrigé le 2026-08-04).
        La fiche n'exposait que deux booléens, et le formulaire annonçait une
        « lecture réservée au référent handicap » qu'aucun écran ne permettait.
        Le bloc n'apparaît que s'il y a quelque chose à lire — proposer de
        révéler un vide serait une fausse piste.
      */}
      {trainee.handicapDetailsChiffre != null ? (
        <section className="mt-[var(--space-admin-5)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] p-[var(--space-admin-4)]">
          <h2 className="text-[length:var(--text-admin-base)] font-semibold text-[color:var(--color-admin-fg)]">
            Besoin d’adaptation déclaré
          </h2>
          <p className="mt-[var(--space-admin-1)] mb-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
            Donnée de santé (RGPD art. 9) — lecture réservée au super-administrateur et journalisée.
          </p>
          <BesoinAdaptationReveal traineeId={trainee.id} lireAction={lireBesoinAdaptationAction} />
        </section>
      ) : null}

      <ParcoursStagiaireSection
        parcours={parcours}
        sessionsHref={`/${locale}/${adminPrefix}/qualiopi/sessions`}
      />

      {await SectionEmailsManuels({
        role: acces.role,
        entiteType: "Trainee",
        entiteId: trainee.id,
      })}
    </AdminPageShell>
  );
}
