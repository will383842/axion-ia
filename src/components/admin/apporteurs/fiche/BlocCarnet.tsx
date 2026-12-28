// Fiche d'un apporteur : ce que la console peut faire sur son carnet, sans le lire. Rien ne paraît tant
// qu'il n'y a rien à faire (contrat en cours et aucun envoi en échec, ou tables absentes).

import { AdminCard } from "@/components/admin/ui";
import { etatDuCarnetPourLaConsole } from "@/features/apporteurs-reseau/carnet/console";

import { GestesCarnetTermine, RelancerEnvoiCarnet } from "./GestesCarnet";

const jour = (d: Date) => d.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });

export async function BlocCarnet({ apporteurId }: { apporteurId: string }) {
  const etat = await etatDuCarnetPourLaConsole(apporteurId).catch(() => null);
  if (!etat) return null;
  const termine = etat.contratTermine && etat.aDesDonnees;
  if (!termine && etat.envoisEnEchec.length === 0) return null;
  return (
    <AdminCard>
      <h2 className="text-[length:var(--text-admin-sm)] font-semibold">
        Carnet de l&apos;apporteur
      </h2>
      {termine ? (
        <>
          <p className="admin-help">
            Contrat résilié : une copie ou l&apos;effacement, au choix de l&apos;apporteur.
          </p>
          <GestesCarnetTermine apporteurId={apporteurId} />
        </>
      ) : null}
      {etat.envoisEnEchec.length > 0 ? (
        <ul className="flex flex-col gap-[var(--space-admin-3)]">
          {etat.envoisEnEchec.map((e) => (
            <li key={e.id} className="flex flex-col items-start gap-[var(--space-admin-2)]">
              <span>
                Envoi d&apos;un contact du {jour(e.creeLe)} refusé (code {e.code}). À relancer une
                fois la cause corrigée.
              </span>
              <RelancerEnvoiCarnet apporteurId={apporteurId} transmissionId={e.id} />
            </li>
          ))}
        </ul>
      ) : null}
    </AdminCard>
  );
}
