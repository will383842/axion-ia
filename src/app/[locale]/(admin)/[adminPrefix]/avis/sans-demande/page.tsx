// Prestations terminées sans demande d'avis : la raison, l'envoi à la main, « Ne pas solliciter ».

import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardeRole } from "@/server/auth/garde-page";
import { peutOuvrirLesAvis } from "@/server/auth/habilitations";
import { AdminPageShell, AdminPageHeader, AdminCard, AdminEmptyState } from "@/components/admin/ui";
import { MOTIFS_REVOCATION_INVITATION } from "@/lib/reviews/config";
import { effetsDesMotifs, LIBELLE_MOTIF_REVOCATION } from "@/lib/reviews/motifs-sollicitation";
import { LIBELLE_RAISON, listerPrestationsSansDemande } from "@/server/reviews/sans-demande";
import { AvisSousMenu } from "../_composants/AvisSousMenu";
import { demanderAvisManuelForm, nePasSolliciterForm } from "./actions";

export const dynamic = "force-dynamic";

const DATE = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Europe/Paris" });
const MOTIFS = LIBELLE_MOTIF_REVOCATION;

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function Page({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const sp = await searchParams;
  const acces = await gardeRole(`/fr/${adminPrefix}/login`, peutOuvrirLesAvis);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  }
  const role = acces.role;
  const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const erreur = un(sp["erreur"]);
  const ok = un(sp["ok"]);
  const peut = role === "super_admin";
  const lignes = await listerPrestationsSansDemande();

  return (
    <AdminPageShell width="full">
      <AdminPageHeader
        title="Prestations sans demande d'avis"
        description="Prestations terminées (devis livré, session réalisée, fin prévue dépassée, facture finale payée, coaching) pour lesquelles aucune demande n'a été créée, avec la raison."
      />
      <AvisSousMenu adminPrefix={adminPrefix} role={role} />
      {erreur ? (
        <p role="alert" className="admin-alert admin-alert-error mb-3">
          {erreur}
        </p>
      ) : null}
      {ok ? (
        <p role="status" className="admin-alert admin-alert-success mb-3">
          {ok}
        </p>
      ) : null}
      <AdminCard>
        <details className="admin-meta-small mb-3">
          <summary>Que fait « Ne pas solliciter » selon le motif ?</summary>
          <ul className="mt-2 list-disc pl-5">
            {effetsDesMotifs().map((e) => (
              <li key={e.motif}>
                <strong>{e.libelle}</strong> : {e.effet}
              </li>
            ))}
          </ul>
        </details>
        {lignes.length === 0 ? (
          <AdminEmptyState
            title="Aucune prestation en attente"
            description="Toutes les prestations livrées ont une demande, ou aucune n'est livrée."
          />
        ) : (
          <ul className="divide-y divide-[color:var(--color-admin-border)]">
            {lignes.map((l) => (
              <li
                key={l.devisId || `${l.numero}-${l.client}-${l.livreAt.getTime()}`}
                className="space-y-2 py-3"
              >
                <p className="font-medium">
                  {l.client} <span className="admin-meta-small">— devis {l.numero}</span>
                </p>
                <p className="admin-meta-small">
                  Terminée le {DATE.format(l.livreAt)} · {LIBELLE_RAISON[l.raison]}
                </p>
                {peut ? (
                  <div className="flex flex-col gap-3 md:flex-row md:items-end">
                    <form
                      action={demanderAvisManuelForm}
                      className="flex flex-col gap-2 md:flex-row md:items-end"
                    >
                      <input type="hidden" name="devisId" value={l.devisId} />
                      <input type="hidden" name="entiteType" value={l.entiteType} />
                      <input type="hidden" name="entiteId" value={l.entiteId} />
                      {!l.aUneAdresse ? (
                        <label className="text-sm">
                          Adresse e-mail à utiliser
                          <input
                            type="email"
                            name="email"
                            required
                            className="admin-input mt-1 block"
                          />
                        </label>
                      ) : null}
                      <button type="submit" className="admin-button">
                        Demander un avis
                      </button>
                    </form>
                    {l.devisId || l.entiteId ? (
                      <form
                        action={nePasSolliciterForm}
                        className="flex flex-col gap-2 md:flex-row md:items-end"
                      >
                        <input type="hidden" name="devisId" value={l.devisId} />
                        <input type="hidden" name="entiteType" value={l.entiteType} />
                        <input type="hidden" name="entiteId" value={l.entiteId} />
                        <label className="text-sm">
                          Motif
                          <select
                            name="motif"
                            defaultValue="autre"
                            className="admin-input mt-1 block"
                          >
                            {MOTIFS_REVOCATION_INVITATION.map((m) => (
                              <option key={m} value={m}>
                                {MOTIFS[m]}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button type="submit" className="admin-button-ghost">
                          Ne pas solliciter
                        </button>
                      </form>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {!peut ? (
          <p className="admin-meta-small mt-3">Réservé au rôle super administrateur.</p>
        ) : null}
      </AdminCard>
    </AdminPageShell>
  );
}
