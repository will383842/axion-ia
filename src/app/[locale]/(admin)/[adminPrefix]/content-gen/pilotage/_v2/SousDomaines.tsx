/** R17 : sous-domaines relevés chaque mois. Composant serveur ; console d'administration seulement. */
import type { ReleveSousDomaines, Protection } from "@/server/seo-pilotage/hote/sous-domaines";
import { AdminTable } from "@/components/admin/ui";

const PROTECTIONS: Readonly<Record<Protection, string>> = {
  noindex: "Non indexable (noindex)",
  disallow: "Exploration interdite (Disallow)",
  acces_restreint: "Accès restreint",
  redirige: "Redirigé",
  expose: "Exposé : à protéger",
  sans_adresse: "Sans adresse DNS",
  adresse_privee: "Adresse privée ou locale : non interrogé",
  indisponible: "Indisponible",
};

export function SousDomaines({ releve }: { readonly releve: ReleveSousDomaines | null }) {
  return (
    <section aria-labelledby="expl-sous-domaines" className="space-y-2">
      <h2 id="expl-sous-domaines" className="text-base font-semibold">
        Sous-domaines exposés
      </h2>
      {releve === null ? (
        <p className="text-sm">Aucun relevé pour l&apos;instant. Ce n&apos;est pas un zéro.</p>
      ) : (
        <>
          <p className="text-sm">
            Dernier relevé réussi : {releve.releveLe ?? "jamais"}.
            {releve.etat === "indisponible" ? " Aujourd'hui les sources sont indisponibles." : ""}
          </p>
          {releve.total !== undefined && releve.total > releve.noms.length ? (
            <p className="text-sm">
              {releve.total} noms vus : liste coupée à {releve.noms.length}.
            </p>
          ) : null}
          <AdminTable
            columns={[
              { key: "n", header: "Sous-domaine", cell: (l) => l.nom },
              {
                key: "v",
                header: "Voulu",
                cell: (l) => (l.voulu === null ? "non classé" : l.voulu ? "oui" : "non"),
              },
              { key: "p", header: "Protection", cell: (l) => PROTECTIONS[l.protection] },
            ]}
            rows={[...releve.noms]}
            getRowId={(l) => l.nom}
            caption="Sous-domaines vus dans les certificats publics, avec leur protection"
          />
        </>
      )}
    </section>
  );
}
