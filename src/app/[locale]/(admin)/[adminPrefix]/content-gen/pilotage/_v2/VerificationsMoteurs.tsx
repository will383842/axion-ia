// Onglet « Santé » : le site est-il bien réclamé chez Google et Bing ? Composant serveur pur :
// l'état est lu une fois par la page et passé en données (aucun calcul ici).

import { AdminBadge, AdminCard } from "@/components/admin/ui";

export interface VerificationMoteur {
  readonly nom: string;
  readonly ok: boolean;
  /** Lecture impossible : affiché « Non lu », jamais en alerte. */
  readonly nonLu?: boolean;
  readonly detail: string;
  readonly lien: string;
}

export function VerificationsMoteurs({
  verifications,
}: {
  readonly verifications: ReadonlyArray<VerificationMoteur>;
}) {
  return (
    <section aria-labelledby="verif-moteurs" className="space-y-2">
      <h2 id="verif-moteurs" className="text-base font-semibold">
        Site réclamé chez les moteurs de recherche
      </h2>
      <p className="admin-meta-block">
        Sans cette vérification : pas de rapport de couverture, pas d&apos;inspection
        d&apos;adresse, pas d&apos;envoi de plan du site.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {verifications.map((v) => (
          <AdminCard key={v.nom} variant="compact">
            <div className="flex items-center justify-between gap-2">
              <strong>{v.nom}</strong>
              <AdminBadge tone={v.nonLu ? "neutral" : v.ok ? "success" : "warning"}>
                {v.nonLu ? "Non lu" : v.ok ? "En règle" : "À configurer"}
              </AdminBadge>
            </div>
            <p className="admin-meta-block">{v.detail}</p>
            <p className="admin-meta-block">
              <a href={v.lien} target="_blank" rel="noopener noreferrer" className="admin-link">
                Ouvrir ↗
              </a>
            </p>
          </AdminCard>
        ))}
      </div>
    </section>
  );
}
