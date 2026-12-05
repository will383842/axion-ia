// Écran partagé « Demandes d'avis » (clients ou collaborateurs) : interrupteur + liste + révocation.
// Composant serveur, formulaires natifs (aucun JS ajouté).

import {
  AdminPageShell,
  AdminPageHeader,
  AdminCard,
  AdminEmptyState,
  AdminBadge,
} from "@/components/admin/ui";
import { LIBELLE_ETAT, type PublicDemandes, type ReglageDemandes } from "@/lib/reviews/demandes";
import { effetsDesMotifs, LIBELLE_MOTIF_REVOCATION } from "@/lib/reviews/motifs-sollicitation";
import { MOTIFS_REVOCATION_INVITATION } from "@/lib/reviews/config";
import { getOffre } from "@/lib/reviews/offres";
import type { LigneInvitation } from "@/server/reviews/invitations-liste";
import { AvisSousMenu } from "../../_composants/AvisSousMenu";
import { basculerDemandesForm, revoquerInvitationForm } from "../actions";

const DATE = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Europe/Paris" });
const jour = (d: Date | null) => (d ? DATE.format(d) : "—");

const MOTIFS_LIBELLE: Record<string, string> = LIBELLE_MOTIF_REVOCATION;

export function EcranDemandes({
  public: p,
  adminPrefix,
  role,
  reglage,
  lignes,
  peutModifier,
  erreur,
}: {
  public: PublicDemandes;
  adminPrefix: string;
  role: string;
  reglage: ReglageDemandes;
  lignes: LigneInvitation[];
  peutModifier: boolean;
  erreur?: string;
}) {
  const clients = p === "clients";
  const titre = clients ? "Demandes d'avis — clients" : "Demandes d'avis — collaborateurs";
  return (
    <AdminPageShell width="full">
      <AdminPageHeader
        title={titre}
        description={
          clients
            ? "Envoyées automatiquement 3 jours après la fin d'une prestation, avec une seule relance à J+10. Vous ne validez que la publication de l'avis."
            : "Envoyée automatiquement à la contresignature, avec une seule relance à J+60, facultative et sans effet sur le contrat."
        }
      />
      <AvisSousMenu adminPrefix={adminPrefix} role={role} />
      {erreur ? (
        <p role="alert" className="admin-meta-small mb-3 text-[color:var(--color-admin-error)]">
          {erreur}
        </p>
      ) : null}

      <AdminCard>
        <h2 className="mb-2 font-semibold">Envoi automatique</h2>
        <p className="mb-3">
          État :{" "}
          <AdminBadge tone={reglage.actif ? "success" : "neutral"}>
            {reglage.actif ? "Allumé" : "Éteint"}
          </AdminBadge>
          {reglage.actif && reglage.depuis ? (
            <span className="admin-meta-small ml-2">
              depuis le {DATE.format(reglage.depuis)} — rien d&apos;antérieur n&apos;est sollicité
            </span>
          ) : null}
        </p>
        {peutModifier ? (
          <form action={basculerDemandesForm}>
            <input type="hidden" name="public" value={p} />
            <input type="hidden" name="actif" value={(!reglage.actif).toString()} />
            <button type="submit" className="admin-button">
              {reglage.actif ? "Éteindre les demandes" : "Allumer les demandes"}
            </button>
          </form>
        ) : (
          <p className="admin-meta-small">Réservé au rôle super administrateur.</p>
        )}
      </AdminCard>

      <AdminCard className="mt-4">
        <h2 className="mb-2 font-semibold">Demandes ({lignes.length})</h2>
        {lignes.length === 0 ? (
          <AdminEmptyState
            title="Aucune demande"
            description={
              reglage.actif
                ? "Aucune demande n'a encore été créée depuis l'allumage."
                : "Les demandes sont éteintes : aucune n'est créée."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            {peutModifier ? (
              <details className="admin-meta-small mb-3">
                <summary>Que fait « Révoquer » selon le motif ?</summary>
                <ul className="mt-2 list-disc pl-5">
                  {effetsDesMotifs().map((e) => (
                    <li key={e.motif}>
                      <strong>{e.libelle}</strong> : {e.effet}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
            <table className="admin-table w-full">
              <thead>
                <tr>
                  <th scope="col">Adresse</th>
                  <th scope="col">{clients ? "Prestation" : "Rôle"}</th>
                  <th scope="col">État</th>
                  <th scope="col">Créée</th>
                  <th scope="col">Envoyée</th>
                  <th scope="col">Relancée</th>
                  <th scope="col">Expire</th>
                  {peutModifier ? <th scope="col">Action</th> : null}
                </tr>
              </thead>
              <tbody>
                {lignes.map((l) => (
                  <tr key={l.id}>
                    <td>{l.adresseMasquee}</td>
                    <td>
                      {clients ? (getOffre(l.offre)?.libelle ?? "À préciser") : (l.role ?? "—")}
                    </td>
                    <td>
                      {LIBELLE_ETAT[l.etat]}
                      {l.etat === "retenue" && l.raisonRetenue ? ` — ${l.raisonRetenue}` : ""}
                      {l.revocationMotif ? ` (${MOTIFS_LIBELLE[l.revocationMotif] ?? "—"})` : ""}
                    </td>
                    <td>{jour(l.creeAt)}</td>
                    <td>{jour(l.envoyeeAt)}</td>
                    <td>{jour(l.relanceAt)}</td>
                    <td>{jour(l.expireAt)}</td>
                    {peutModifier ? (
                      <td>
                        {l.etat === "repondue" || l.etat === "revoquee" ? (
                          "—"
                        ) : (
                          <form action={revoquerInvitationForm} className="flex gap-2">
                            <input type="hidden" name="public" value={p} />
                            <input type="hidden" name="id" value={l.id} />
                            <select
                              name="motif"
                              aria-label="Motif de la révocation"
                              className="admin-input"
                              defaultValue="autre"
                            >
                              {MOTIFS_REVOCATION_INVITATION.map((m) => (
                                <option key={m} value={m}>
                                  {MOTIFS_LIBELLE[m]}
                                </option>
                              ))}
                            </select>
                            <button type="submit" className="admin-button-ghost">
                              Révoquer
                            </button>
                          </form>
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>
    </AdminPageShell>
  );
}
