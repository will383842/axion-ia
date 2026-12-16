// Les cinq e-mails du changement d'adresse e-mail, en LECTURE SEULE dans les modèles d'e-mails de la console
// (lot 4 du plan 2026-12-12). Composant SERVEUR : aucun champ, aucun bouton d'enregistrement. L'aperçu est
// rendu sur une charge d'exemple, liens inertes (le lecteur isole le corps dans un cadre sans script).

import { AdminBadge, AdminCard } from "@/components/admin/ui";
import { LecteurEmail } from "@/components/admin/ui/LecteurEmail";
import type { ApercuChangementAdresse } from "@/features/apporteurs-reseau/modeles-changement-adresse";

export function ModelesChangementAdresse({
  apercus,
}: {
  apercus: readonly ApercuChangementAdresse[];
}) {
  return (
    <section
      aria-labelledby="titre-modeles-changement-adresse"
      className="flex flex-col gap-[var(--space-admin-3)]"
    >
      <div className="flex flex-col gap-[var(--space-admin-1)]">
        <h2
          id="titre-modeles-changement-adresse"
          className="text-[length:var(--text-admin-lg)] font-semibold"
        >
          Changement d&apos;adresse e-mail d&apos;un apporteur (texte fixe)
        </h2>
        <p className="text-[length:var(--text-admin-sm)]">
          Ces cinq e-mails partent quand un apporteur change son adresse depuis son espace. Ils se
          lisent ici mais ne se modifient pas : ils portent des liens signés qui valent preuve. Les
          adresses et les liens de l&apos;aperçu sont des exemples.
        </p>
      </div>
      {apercus.map((a) => (
        <AdminCard
          key={`${a.gabarit}-${a.variante ?? ""}`}
          as="section"
          aria-label={a.variante ? `${a.libelle} (${a.variante})` : a.libelle}
        >
          <div className="flex flex-col gap-[var(--space-admin-3)]">
            <div className="flex flex-wrap items-center justify-between gap-[var(--space-admin-2)]">
              <h3 className="text-[length:var(--text-admin-lg)] font-semibold">
                {a.libelle}
                {a.variante ? ` — ${a.variante}` : ""}
              </h3>
              <AdminBadge>Non modifiable</AdminBadge>
            </div>
            {a.apercu ? (
              <LecteurEmail
                apercu={a.apercu}
                titre={`Aperçu : ${a.sujet ?? a.libelle}`}
                liensInertes
              />
            ) : (
              <p role="alert" className="admin-alert admin-alert-error">
                L&apos;aperçu de cet e-mail n&apos;a pas pu être préparé.
              </p>
            )}
          </div>
        </AdminCard>
      ))}
    </section>
  );
}
