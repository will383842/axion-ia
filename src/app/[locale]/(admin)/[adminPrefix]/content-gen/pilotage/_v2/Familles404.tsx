// Onglet « Google » : adresses introuvables (404) regroupées par famille (P-technique-6).
// Composant serveur, lecture seule : +0 Ko de JavaScript client.
import { AdminCard } from "@/components/admin/ui";
import type { Familles404 } from "@/server/seo-pilotage/familles-404";

const jourFr = (iso: string): string => {
  const d = new Date(iso);
  // `format` lève sur une date illisible : l'onglet entier tomberait.
  if (Number.isNaN(d.getTime())) return "jour inconnu";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" }).format(
    d,
  );
};

export function Familles404Vue({ donnees }: { readonly donnees: Familles404 }) {
  return (
    <AdminCard>
      <div className="space-y-3">
        <h3 className="text-base font-semibold">Pages introuvables (404) par famille</h3>
        {donnees.etat === "indisponible" ? (
          <p className="text-sm">
            Liste <strong>indisponible</strong> pour l&apos;instant (ce n&apos;est pas un zéro).
          </p>
        ) : donnees.exportLe === null ? (
          <p className="text-sm">
            Aucun export « Introuvable (404) » déposé. Dans la Search Console, ouvrez ce motif,
            bouton « Exporter », puis déposez le fichier ci-dessus.
          </p>
        ) : (
          <>
            <p className="text-sm">
              Export du {jourFr(donnees.exportLe)} : {donnees.total} adresse(s).
              {donnees.tronque ? " Liste coupée : les comptes sont partiels." : ""}
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    <th scope="col">Gabarit</th>
                    <th scope="col">Préfixe</th>
                    <th scope="col">Famille</th>
                    <th scope="col">Adresses</th>
                    <th scope="col">Exemples</th>
                  </tr>
                </thead>
                <tbody>
                  {donnees.groupes.map((g) => (
                    <tr key={`${g.famille}|${g.gabarit}`}>
                      <td>{g.gabarit}</td>
                      <td>{g.prefixe}</td>
                      <td>{g.famille}</td>
                      <td>{g.nombre}</td>
                      <td>
                        {g.exemples.map((e) => (
                          <span key={e} className="block break-all">
                            {e}
                          </span>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {donnees.etat === "ok" && donnees.googlebot ? (
          <div className="space-y-1">
            <p className="text-sm">
              404 servis à Googlebot vérifié (journaux Cloudflare, mesure du{" "}
              {jourFr(donnees.googlebot.mesureLe)}) :
              {donnees.googlebot.dossiers.length === 0 ? " aucun." : ""}
            </p>
            <ul className="text-sm">
              {donnees.googlebot.dossiers.map((d) => (
                <li key={d.dossier}>
                  {d.dossier} : {d.c404} sur {d.passages} passage(s)
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </AdminCard>
  );
}
