// Onglet « Santé » : les 30 derniers contrôles après mise en ligne (P-obs-2). Composant serveur,
// +0 Ko de JavaScript client. Comptes par famille de pages seulement.

import { AdminBadge, AdminCard } from "@/components/admin/ui";
import type { ReleveControle } from "@/server/seo-pilotage/controles-mise-en-ligne/lecture";
import { dateParis } from "./SanteFeux";

const MESURES = { non200: "réponses en erreur", noindex: "pages en noindex" } as const;

function Constats({ releve }: { readonly releve: ReleveControle }) {
  const { ecarts, favicon } = releve;
  if (ecarts.length === 0 && favicon.ecarts.length === 0) {
    return <p className="text-sm">Aucun écart</p>;
  }
  return (
    <ul className="space-y-1 text-sm">
      {ecarts.map((e) => (
        <li key={`${e.gabarit}-${e.mesure}`}>
          <code>{e.gabarit}</code>
          {e.nouveau ? " (nouveau)" : ""} : {MESURES[e.mesure]} {e.avant} → {e.apres} % de {e.total}{" "}
          pages
        </li>
      ))}
      {favicon.ecarts.map((d) => (
        <li key={d}>Favicon : {d}</li>
      ))}
    </ul>
  );
}

export function JournalMisesEnLigne({
  journal,
}: {
  /** `undefined` = non chargé (rien affiché), `null` = illisible. */
  readonly journal: ReadonlyArray<ReleveControle> | null | undefined;
}) {
  if (journal === undefined) return null;
  return (
    <AdminCard variant="compact" as="section">
      <div className="space-y-2">
        <h2 className="text-base font-semibold">Contrôles après mise en ligne</h2>
        {journal === null ? (
          <p className="text-sm">
            Le journal est illisible : ce n&apos;est pas un « tout va bien ».
          </p>
        ) : journal.length === 0 ? (
          <p className="text-sm">Pas encore de contrôle.</p>
        ) : (
          <ul className="space-y-3">
            {journal.map((r) => {
              const enEcart = r.ecarts.length + r.favicon.ecarts.length > 0;
              return (
                <li key={r.sha} className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <AdminBadge tone={enEcart ? "warning" : "success"}>
                      {enEcart ? "Écart" : "En règle"}
                    </AdminBadge>
                    <strong>
                      Version <code>{r.sha.slice(0, 7)}</code>
                    </strong>
                  </div>
                  <p className="admin-meta-block">
                    Le {dateParis(r.le)}
                    {r.shaPrecedent !== null ? ` · après ${r.shaPrecedent.slice(0, 7)}` : ""}
                  </p>
                  <Constats releve={r} />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </AdminCard>
  );
}
