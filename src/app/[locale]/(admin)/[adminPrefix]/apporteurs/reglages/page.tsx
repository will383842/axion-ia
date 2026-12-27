// Réglages de la console apporteurs : LECTURE SEULE (IMP-21). Aucune action, aucun bouton qui écrit.
// Console V10 allumée : un seul écran de réglages, celui des interrupteurs, qui dit tout ce qu'on lit ici.
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AdminBadge, AdminCard, AdminPageHeader, AdminPageShell } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { lireReglages } from "@/features/apporteurs-reseau/console/reglages-lecture";
import { dateFr } from "@/features/apporteurs-reseau/autofacture-donnees";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { gardePage } from "@/server/auth/garde-page";

export const metadata: Metadata = { title: "Réglages des apporteurs | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

export default async function ReglagesApporteursPage({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (consoleV10Active()) redirect(`/fr/${adminPrefix}/apporteurs/interrupteurs`);
  const vue = await lireReglages();

  return (
    <AdminPageShell width="wide">
      <Link
        href={`/fr/${adminPrefix}/apporteurs`}
        className="text-[length:var(--text-admin-sm)] underline"
      >
        ← Apporteurs
      </Link>
      <AdminPageHeader
        title="Réglages"
        description="État des interrupteurs et des variables de l'espace apporteurs. Écran de lecture : rien ne se modifie ici, et aucun interrupteur ne s'allume depuis cette page."
      />

      <p>
        <Link href={`/fr/${adminPrefix}/apporteurs/interrupteurs`} className="underline">
          Tous les interrupteurs du réseau (bascule pour le super administrateur)
        </Link>
      </p>

      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-3)] font-semibold">
          Interrupteurs de la garde des demandes et de la page provisoire
        </h2>
        <ul className="flex flex-col gap-[var(--space-admin-3)]">
          {vue.interrupteurs.map((i) => (
            <li key={i.cle} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
                <code>{i.cle}</code>
                <AdminBadge tone={i.actif ? "success" : "neutral"} dot>
                  {i.actif ? "Allumé" : "Éteint"}
                </AdminBadge>
                {i.actif && i.depuis ? <span>depuis le {dateFr(i.depuis)}</span> : null}
              </div>
              <span>
                <strong>{i.libelle}</strong> : {i.effet}
              </span>
            </li>
          ))}
        </ul>
      </AdminCard>

      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-3)] font-semibold">Espace apporteur V10</h2>
        <p>
          Interrupteur général :{" "}
          <AdminBadge tone={vue.espaceV10.allume ? "success" : "neutral"} dot>
            {vue.espaceV10.allume ? "Allumé pour tous" : "Éteint"}
          </AdminBadge>
        </p>
        <p>
          Dossiers pilotes : {vue.espaceV10.nombrePilotes} (les identifiants ne sont pas affichés).
        </p>
      </AdminCard>

      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-3)] font-semibold">Virement groupé</h2>
        <p>Rythme : {vue.rythmeVirementGroupe} (valeur par défaut).</p>
      </AdminCard>
    </AdminPageShell>
  );
}
