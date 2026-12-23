// Rapports « Améliorations » de la Search Console (O9-r). Composant serveur, LECTURE SEULE.
// Drapeau éteint : rien ne s'affiche. Un rapport jamais vu n'est pas un zéro.

import { AdminBadge, AdminCard, AdminTable } from "@/components/admin/ui";
import type {
  AmeliorationsEcran,
  LigneRapport,
} from "@/server/seo-pilotage/ameliorations/rapports";

const n = (v: number): string => new Intl.NumberFormat("fr-FR").format(v);

export function Ameliorations({ donnees }: { readonly donnees: AmeliorationsEcran | null }) {
  if (donnees?.etat === "eteint") return null;
  if (donnees === null || donnees.etat === "indisponible") {
    return (
      <AdminCard>
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          Rapports « Améliorations » : <strong>indisponible</strong> pour l&apos;instant. Ce
          n&apos;est pas un zéro : aucune page contrôlée n&apos;a pu être lue.
        </p>
      </AdminCard>
    );
  }
  return (
    <section aria-labelledby="idx-amel" className="space-y-2">
      <h2 id="idx-amel" className="text-base font-semibold">
        Rapports « Améliorations » (vue partielle)
      </h2>
      <p className="admin-meta-block">
        Google ne transmet pas ces rapports. Ce tableau ne compte que les pages contrôlées une par
        une : {n(donnees.pagesInspectees)} pages, dont {n(donnees.pagesAvecResultat)} avec un
        résultat spécial. Les totaux complets se lisent dans la Search Console.
        {donnees.pagesTronquees > 0
          ? ` ${n(donnees.pagesTronquees)} relevé(s) coupé(s) : des erreurs peuvent manquer.`
          : ""}
      </p>
      <AdminTable<LigneRapport>
        columns={[
          { key: "r", header: "Rapport", cell: (l) => <strong>{l.libelle}</strong> },
          { key: "a", header: "Attendu", cell: (l) => l.attendu },
          {
            key: "p",
            header: "Pages vues",
            align: "right",
            cell: (l) => (l.pages === 0 ? "non vu : à lire dans la Search Console" : n(l.pages)),
          },
          {
            key: "e",
            header: "Problèmes",
            cell: (l) => (
              <>
                {l.pagesEnErreur > 0 ? (
                  <AdminBadge tone="destructive">{n(l.pagesEnErreur)} en erreur</AdminBadge>
                ) : null}
                {l.pagesAvecAvertissement > 0 ? (
                  <AdminBadge tone="warning">{n(l.pagesAvecAvertissement)} avec alerte</AdminBadge>
                ) : null}
                {l.messages.map((m) => (
                  <span key={m} className="block text-xs">
                    {m}
                  </span>
                ))}
              </>
            ),
          },
        ]}
        rows={donnees.rapports}
        getRowId={(l) => l.id}
      />
      {donnees.autresTypes.length > 0 ? (
        <p className="admin-meta-block">
          Autres types vus :{" "}
          {donnees.autresTypes.map((t) => `${t.type} (${n(t.pages)})`).join(", ")}.
        </p>
      ) : null}
    </section>
  );
}
