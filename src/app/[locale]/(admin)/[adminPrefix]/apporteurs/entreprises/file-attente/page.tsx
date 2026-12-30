// Contrat 2.8, art. 3.5 — « File d'attente » : les déclarations conservées en attente, par entreprise.
// Deux rangs au plus, triés par date d'horodatage de la déclaration.

import type { Metadata } from "next";
import {
  FournisseurConfirmation,
  ZoneConfirmation,
} from "@/components/admin/apporteurs/entreprises/ConfirmationReponse";
import Link from "next/link";

import { AdminCard, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { PriseEnChargeSociete } from "@/components/admin/apporteurs/entreprises/PriseEnChargeSociete";
import { RendezVousPriseEnCharge } from "@/components/admin/apporteurs/entreprises/RendezVousPriseEnCharge";
import { lireFilesAttente } from "@/features/apporteurs-reseau/file-attente-console";
import { lirePrisesEnChargeEnCours } from "@/features/apporteurs-reseau/prise-en-charge-societe";
import { heureConsole } from "@/features/apporteurs-reseau/statut-rendez-vous";
import { toParisLocalInput } from "@/lib/calendar-grid";
import { gardePage } from "@/server/auth/garde-page";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { VueFileAttenteDessin } from "../_dessin/VueFileAttente";

export const metadata: Metadata = { title: "File d'attente | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
}

export default async function FileAttentePage({ params }: PageProps) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  const maintenant = new Date();
  // Comme la garde serveur des actions de prise en charge : administrateurs seulement.
  const estAdmin = acces.role === "admin" || acces.role === "super_admin";
  const [files, prises] = await Promise.all([
    lireFilesAttente(),
    lirePrisesEnChargeEnCours(maintenant),
  ]);
  if (consoleDessinActif()) {
    return (
      <VueFileAttenteDessin
        files={files}
        prises={prises}
        estAdmin={estAdmin}
        aujourdhuiLocal={toParisLocalInput(maintenant)}
      />
    );
  }
  return (
    <FournisseurConfirmation onglet="page" className="flex flex-col gap-[var(--space-admin-5)]">
      <Link
        href={`/fr/${adminPrefix}/apporteurs/entreprises`}
        className="text-[length:var(--text-admin-sm)] font-medium text-[color:var(--color-admin-accent)] underline"
      >
        ← Entreprises présentées
      </Link>
      <AdminPageHeader
        title="File d'attente (article 3.5)"
        description="Les déclarations conservées en attente, deux au plus par entreprise. Seul le premier rang reçoit un e-mail, puis dispose de quinze jours."
      />
      <ZoneConfirmation />
      {estAdmin ? (
        <AdminCard as="section">
          <PriseEnChargeSociete />
        </AdminCard>
      ) : null}
      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-lg)] font-semibold">
          Prises en charge par Axion-IA.com (en cours)
        </h2>
        {prises.length === 0 ? (
          <p>Aucune prise en charge en cours.</p>
        ) : (
          <ul className="flex flex-col gap-[var(--space-admin-2)]">
            {prises.map((p) => (
              <li key={p.id}>
                {p.siret ?? "Toute l'entreprise"} ({p.siren}) — prise en charge le{" "}
                {heureConsole(p.enregistreeAt)}
                {p.reposJusquAt
                  ? `, échue : repos jusqu'au ${heureConsole(p.reposJusquAt)}`
                  : p.protegeeJusquAt
                    ? `, protégée jusqu'au ${heureConsole(p.protegeeJusquAt)}${
                        p.prolongeeAt ? " (prolongée)" : ""
                      }`
                    : `, réservée jusqu'au ${heureConsole(p.reserveeJusquAt)}${
                        p.rendezVousPrisAt ? " (rendez-vous pris, à tenir)" : ""
                      }`}
                {p.motif ? ` — ${p.motif}` : ""}
                {estAdmin && !p.reposJusquAt && !p.protegeeJusquAt ? (
                  <>
                    {" "}
                    <RendezVousPriseEnCharge
                      id={p.id}
                      pris={p.rendezVousPrisAt !== null}
                      aujourdhuiLocal={toParisLocalInput(maintenant)}
                    />
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </AdminCard>
      {files.length === 0 ? (
        <AdminCard>
          <p>Aucune déclaration en attente.</p>
        </AdminCard>
      ) : null}
      {files.map((f) => (
        <AdminCard key={f.cleFile}>
          <h2 className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-lg)] font-semibold">
            {f.denomination} <small>({f.cleFile})</small>
          </h2>
          <ul className="flex flex-col gap-[var(--space-admin-2)]">
            {f.rangs.map((r) => (
              <li key={r.presentationId}>
                Rang {r.rang} — {r.apporteur}, déclarée le {heureConsole(r.recueAt)} —{" "}
                {r.statut === "informee"
                  ? `informée le ${r.informeeAt ? heureConsole(r.informeeAt) : "—"}, délai jusqu'au ${
                      r.fenetreFinAt ? heureConsole(r.fenetreFinAt) : "—"
                    }`
                  : "en attente"}
              </li>
            ))}
          </ul>
        </AdminCard>
      ))}
    </FournisseurConfirmation>
  );
}
