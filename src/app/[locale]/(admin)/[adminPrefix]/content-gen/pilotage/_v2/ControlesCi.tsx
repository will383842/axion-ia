// R12 : contrôles de la CI et accessibilité (Lighthouse sur la prod, axe-core nocturne, liens
// cassés, erreurs Sentry nouvelles sur la release). Composant serveur, +0 Ko de JavaScript client.
// Statuts et compteurs seulement : aucun contenu de rapport, d'annotation ou d'erreur n'est recopié.

import { AdminCard } from "@/components/admin/ui";
import { AdminFeu } from "@/components/admin/ui/AdminFeu";
import type { EtatControle, LigneControle } from "@/server/seo-pilotage/ci-releve/lecture";
import { dateParis } from "./SanteFeux";

const FEU: Readonly<Record<EtatControle, "ok" | "alerte" | "indisponible">> = {
  ok: "ok",
  echec: "alerte",
  indisponible: "indisponible",
};

export function ControlesCi({
  lignes,
}: {
  /** `undefined` = non chargé (rien affiché), `null` = illisible. */
  readonly lignes: ReadonlyArray<LigneControle> | null | undefined;
}) {
  if (lignes === undefined) return null;
  return (
    <AdminCard variant="compact" as="section">
      <div className="space-y-2">
        <h2 className="text-base font-semibold">Contrôles de la CI et accessibilité</h2>
        {lignes === null ? (
          <p className="text-sm">
            Les contrôles n&apos;ont pas pu être lus : ce n&apos;est pas un « tout va bien ».
          </p>
        ) : lignes.length === 0 ? (
          <p className="text-sm">
            Non branché : cette lecture n&apos;est pas activée sur ce serveur (réglage{" "}
            <code>SEO_CONTROLES_CI</code>).
          </p>
        ) : (
          <ul className="space-y-3">
            {lignes.map((l) => (
              <li key={l.cle} data-controle={l.cle} className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <AdminFeu etat={FEU[l.etat]} />
                  <strong>{l.titre}</strong>
                </div>
                <p className="text-sm">{l.constat}</p>
                <p className="admin-meta-block">
                  {l.date !== null ? `Le ${dateParis(l.date)}` : "Pas de passage lu"}
                  {l.sha !== null ? ` · commit ${l.sha}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </AdminCard>
  );
}
