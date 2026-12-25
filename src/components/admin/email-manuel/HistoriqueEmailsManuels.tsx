// Historique des e-mails écrits à la main depuis une fiche (parcours E1). Composant serveur :
// aucune adresse n'est lue ni affichée (nom du destinataire, objet, statut et date seulement).

import { LIBELLE_STATUT_EMAIL, type EtatBrouillon } from "@/lib/email-manuel/composeur";
import { prisma } from "@/lib/prisma";

const dateParis = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});

export async function HistoriqueEmailsManuels({ clientId }: { clientId: string }) {
  const lignes = await prisma.emailManuel.findMany({
    where: { clientId, statut: { not: "brouillon" } },
    orderBy: { creeLe: "desc" },
    take: 50,
    select: {
      id: true,
      objet: true,
      statut: true,
      destinataireNom: true,
      ecritParNom: true,
      creeLe: true,
      envoyeLe: true,
      motif: true,
    },
  });
  return (
    <section aria-labelledby="historique-emails-manuels" className="admin-carte">
      <h2 id="historique-emails-manuels" className="admin-carte-titre">
        E-mails envoyés depuis la console
      </h2>
      {lignes.length === 0 ? (
        <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          Aucun e-mail écrit depuis cette fiche pour l&apos;instant.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {lignes.map((l) => (
            <li key={l.id} className="text-[length:var(--text-admin-sm)]">
              <span className="font-medium">{l.objet}</span> · à {l.destinataireNom ?? "—"} ·{" "}
              {LIBELLE_STATUT_EMAIL[l.statut as EtatBrouillon] ?? l.statut} ·{" "}
              {dateParis.format(l.envoyeLe ?? l.creeLe)} · par {l.ecritParNom}
              {l.statut === "echec" || l.statut === "retenu" ? (
                <span className="text-[color:var(--color-admin-fg-muted)]">
                  {" "}
                  ({l.motif ?? "motif inconnu"})
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
