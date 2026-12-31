// Sonde de livraison quotidienne (lot L4e) : le dernier verdict, lisible sans SSH.
//
// Une fois par jour, le worker envoie un message de contrôle à la boîte de la sonde et lit ses
// en-têtes (voir `src/server/email/sonde-livraison.ts`). Aucune donnée personnelle ici.
// Jamais fait (interrupteur éteint ou sonde pas encore passée) : on le dit, sans alarme.

import { AdminCard } from "@/components/admin/ui";
import type { DerniereSonde, ResultatAuth } from "@/server/email/sonde-livraison-etat";

interface Props {
  dernier: DerniereSonde | null;
}

function dateFr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "date illisible";
  return d.toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "long",
    timeStyle: "short",
  });
}

function auth(v: ResultatAuth): string {
  return v === "pass"
    ? "réussi"
    : v === "fail"
      ? "échec"
      : v === "autre"
        ? "inattendu"
        : "illisible";
}

export function EtatSondeLivraison({ dernier }: Props): React.ReactElement {
  const ok = dernier?.etat === "recu" && dernier.verdict?.ok === true;
  const couleur = !dernier
    ? "var(--color-admin-fg-muted)"
    : ok
      ? "var(--color-admin-success)"
      : "var(--color-admin-warning)";
  const titre = !dernier
    ? "Aucune sonde n'a encore tourné."
    : dernier.etat === "non-recu"
      ? "Le message de contrôle n'est pas arrivé dans les 30 minutes."
      : dernier.etat === "envoi-echec"
        ? "Le message de contrôle n'a pas pu partir."
        : ok
          ? "Les e-mails arrivent, correctement signés."
          : "Les e-mails arrivent, mais un contrôle est à corriger.";
  const v = dernier?.verdict ?? null;

  return (
    <AdminCard className="mb-[var(--space-admin-6)]">
      <h2 className="admin-h2">Sonde de livraison</h2>
      <p className="admin-meta mb-[var(--space-admin-5)]">
        Une fois par jour, un message de contrôle part par notre chaîne d’envoi vers une boîte
        interne ; ses en-têtes disent si la signature (SPF, DKIM, DMARC) passe et si le message
        arrive vite et sans être réécrit.
      </p>

      {dernier ? (
        <dl className="admin-dl mb-[var(--space-admin-5)] !grid-cols-[minmax(0,1fr)]">
          <div className="flex flex-wrap items-baseline gap-[var(--space-admin-4)]">
            <dt className="admin-dt">Dernière sonde</dt>
            <dd className="admin-dd min-w-0 break-words">{dateFr(dernier.finLe)}</dd>
          </div>
          {v ? (
            <>
              <div className="flex flex-wrap items-baseline gap-[var(--space-admin-4)]">
                <dt className="admin-dt">SPF · DKIM · DMARC</dt>
                <dd className="admin-dd min-w-0 break-words">
                  {auth(v.spf)} · {auth(v.dkim)} · {auth(v.dmarc)}
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline gap-[var(--space-admin-4)]">
                <dt className="admin-dt">Identifiant du message</dt>
                <dd className="admin-dd min-w-0 break-words">
                  {v.messageIdIntact === null
                    ? "non vérifiable"
                    : v.messageIdIntact
                      ? "conservé tel quel"
                      : "réécrit par le relais"}
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline gap-[var(--space-admin-4)]">
                <dt className="admin-dt">Chaîne des réponses (References)</dt>
                <dd className="admin-dd min-w-0 break-words">
                  {v.referencesGardees === undefined || v.referencesGardees === null
                    ? "non vérifiable"
                    : v.referencesGardees
                      ? "gardée par le relais"
                      : "retirée par le relais"}
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline gap-[var(--space-admin-4)]">
                <dt className="admin-dt">Délai d’acheminement</dt>
                <dd className="admin-dd min-w-0 break-words">
                  {v.delaiMs === null ? "non mesuré" : `${Math.round(v.delaiMs / 1000)} s`}
                </dd>
              </div>
            </>
          ) : null}
        </dl>
      ) : null}

      <p className="text-[length:var(--text-admin-sm)] font-semibold" style={{ color: couleur }}>
        {titre}
      </p>
      {v && v.problemes.length > 0 ? (
        <ul className="admin-meta-small list-disc pl-[var(--space-admin-5)]">
          {v.problemes.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : null}
      {v?.informations && v.informations.length > 0 ? (
        <ul className="admin-meta-small list-disc pl-[var(--space-admin-5)]">
          {v.informations.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : null}
      {!dernier ? (
        <p className="admin-meta-small">
          La sonde est éteinte tant que l’interrupteur n’est pas allumé : voir la documentation des
          interrupteurs.
        </p>
      ) : null}
    </AdminCard>
  );
}
