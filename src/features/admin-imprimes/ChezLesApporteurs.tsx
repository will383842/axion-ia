// Vue B « Chez les apporteurs » : composant SERVEUR, lecture seule, AUCUNE image (la photo n'est
// jamais rendue, seulement son état en texte). Le nom complet n'apparaît que si `voitPii`. Avec les rôles actuels (super_admin, admin) il vaut toujours
// vrai : le masquage est une protection si les droits changent.

import Link from "next/link";

import {
  LIBELLE_PHOTO,
  type LectureChezLesApporteurs,
} from "@/features/admin-imprimes/chez-les-apporteurs";

const date = (d: Date | null): string =>
  d
    ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeZone: "Europe/Paris" }).format(d)
    : "—";

/** Prénom + initiale du nom ; nom complet seulement avec `voitPii`. */
export function nomAffiche(prenom: string, nom: string, voitPii: boolean): string {
  const n = nom.trim();
  if (voitPii) return `${prenom} ${n}`.trim();
  return `${prenom} ${n ? `${Array.from(n)[0]?.toUpperCase() ?? ""}.` : ""}`.trim();
}

export function ChezLesApporteurs({
  lecture,
  voitPii,
  adminPrefix,
}: {
  lecture: LectureChezLesApporteurs;
  voitPii: boolean;
  adminPrefix: string;
}): React.JSX.Element {
  const base = `/fr/${adminPrefix}/imprimes/supports-apporteurs`;
  return (
    <main className="admin-main">
      <Link href={base} className="admin-back">
        ← Retour aux supports des apporteurs
      </Link>
      <h1 className="admin-h1">Chez les apporteurs</h1>
      <p className="admin-alert admin-alert-info" role="note">
        On ne suit pas encore quelle fiche a été téléchargée.
      </p>

      {lecture.etat === "indisponible" ? (
        <p className="admin-alert admin-alert-warning" role="status">
          La liste des apporteurs n&apos;est pas disponible pour le moment.
        </p>
      ) : lecture.lignes.length === 0 ? (
        lecture.page > 1 ? (
          <p className="admin-muted">
            Cette page est vide. <Link href={`${base}/apporteurs?page=1`}>Revenir à la première page</Link>
          </p>
        ) : (
          <p className="admin-muted">Aucun apporteur signé pour le moment.</p>
        )
      ) : (
        <>
          {lecture.absents.length > 0 ? (
            <p className="admin-alert admin-alert-warning" role="status">
              Certaines informations ne sont pas encore disponibles (colonnes marquées « — »).
            </p>
          ) : null}
          <table className="admin-table">
            <caption className="admin-muted">Apporteurs signés, lecture seule</caption>
            <thead>
              <tr>
                <th scope="col">Apporteur</th>
                <th scope="col">Code du QR créé le</th>
                <th scope="col">QR désactivé le</th>
                <th scope="col">Photo de profil</th>
                <th scope="col">Dernière visite de l&apos;espace</th>
                <th scope="col">Espace</th>
              </tr>
            </thead>
            <tbody>
              {lecture.lignes.map((l) => (
                <tr key={l.id}>
                  <th scope="row">{nomAffiche(l.prenom, l.nom, voitPii)}</th>
                  <td>{lecture.absents.includes("qr") ? "—" : date(l.premierQrLe)}</td>
                  <td>{lecture.absents.includes("qr") ? "—" : date(l.qrDesactiveLe)}</td>
                  <td>{lecture.absents.includes("photo") ? "—" : LIBELLE_PHOTO[l.photo]}</td>
                  <td>{lecture.absents.includes("visite") ? "—" : date(l.derniereVisite)}</td>
                  <td>
                    <Link
                      href={`/fr/${adminPrefix}/apporteurs/${l.id}/espace`}
                      className="admin-button admin-button-secondary admin-button-sm"
                    >
                      Voir son espace
                      <span className="sr-only"> de {nomAffiche(l.prenom, l.nom, voitPii)}</span>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <nav aria-label="Pagination">
            {lecture.page > 1 ? (
              <Link href={`${base}/apporteurs?page=${lecture.page - 1}`}>Page précédente</Link>
            ) : null}{" "}
            {lecture.pageSuivante ? (
              <Link href={`${base}/apporteurs?page=${lecture.page + 1}`}>Page suivante</Link>
            ) : null}
          </nav>
        </>
      )}
    </main>
  );
}
