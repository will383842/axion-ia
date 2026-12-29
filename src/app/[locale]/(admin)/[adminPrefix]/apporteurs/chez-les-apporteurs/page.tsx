// Console — « Chez les apporteurs » (console V10, éteinte sans `APPORTEUR_CONSOLE_V10_ENABLED`).
//
// LECTURE SEULE : une ligne par apporteur signé. Aucune image, aucun rendu de support. Des noms y
// figurent : rôle `peutVoirEspaceApporteur` exigé ; le nom complet exige `peutOuvrirDossierApporteur`.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AdminCard, AdminPageHeader, AdminPageShell } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { gardePage } from "@/server/auth/garde-page";
import { peutOuvrirDossierApporteur, peutVoirEspaceApporteur } from "@/server/auth/habilitations";

import { LIBELLE_PHOTO, lireChezLesApporteurs, pageDemandee } from "./lecture";
import { ListeChezDessin } from "./ListeDessin";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Chez les apporteurs | Axion-IA.com Admin",
  robots: { index: false, follow: false, nocache: true },
};

const date = (d: Date | null): string =>
  d
    ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeZone: "Europe/Paris" }).format(d)
    : "—";

/** Prénom + initiale du nom ; nom complet seulement avec `voitPii`. */
function nomAffiche(prenom: string, nom: string, voitPii: boolean): string {
  const n = nom.trim();
  const initiale = n ? `${Array.from(n)[0]?.toUpperCase() ?? ""}.` : "";
  return `${prenom} ${voitPii ? n : initiale}`.trim() || "Nom illisible";
}

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams?: Promise<{ page?: string | string[] }>;
}

export default async function ChezLesApporteursPage({
  params,
  searchParams,
}: PageProps): Promise<React.ReactElement> {
  if (!consoleV10Active()) notFound();
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!peutVoirEspaceApporteur(acces.role)) {
    return (
      <AccesRefuse
        motif="Cette page est nominative : elle est réservée aux administrateurs."
        retourHref={`/fr/${adminPrefix}`}
      />
    );
  }
  const voitPii = peutOuvrirDossierApporteur(acces.role);
  const lecture = await lireChezLesApporteurs(pageDemandee((await searchParams)?.page));
  const base = `/fr/${adminPrefix}/apporteurs/chez-les-apporteurs`;

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Chez les apporteurs"
        description="Ce que chaque apporteur signé a chez lui : code du QR, photo, dernière visite de son espace."
      />
      <AdminCard
        as="section"
        {...(consoleDessinActif()
          ? { className: "border-0! bg-transparent! p-0! shadow-none!" }
          : {})}
      >
        <p>On ne suit pas encore quelle fiche a été téléchargée.</p>
        {lecture.etat === "indisponible" ? (
          <p className="admin-alert admin-alert-warning" role="status">
            La liste des apporteurs n&apos;est pas disponible pour le moment.
          </p>
        ) : lecture.lignes.length === 0 ? (
          lecture.page > 1 ? (
            <p>
              Cette page est vide.{" "}
              <Link href={`${base}?page=1`} className="underline">
                Revenir à la première page
              </Link>
            </p>
          ) : (
            <p>Aucun apporteur signé pour le moment.</p>
          )
        ) : (
          <>
            {lecture.absents.length > 0 ? (
              <p className="admin-alert admin-alert-warning" role="status">
                Certaines informations ne sont pas encore disponibles (colonnes marquées « — »).
              </p>
            ) : null}
            {consoleDessinActif() ? (
              <ListeChezDessin
                adminPrefix={adminPrefix}
                lignes={lecture.lignes}
                absents={lecture.absents}
                nomDe={(l) => nomAffiche(l.prenom, l.nom, voitPii)}
                date={date}
              />
            ) : (
              <div
                className="admin-table-cartes relative mt-[var(--space-admin-4)] overflow-x-auto"
                tabIndex={0}
                role="region"
                aria-label="Apporteurs signés"
              >
                <table className="admin-table">
                  <caption className="sr-only">Apporteurs signés, lecture seule</caption>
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
                        <td data-libelle="Code du QR créé le">
                          {lecture.absents.includes("qr") ? "—" : date(l.premierQrLe)}
                        </td>
                        <td data-libelle="QR désactivé le">
                          {lecture.absents.includes("qr") ? "—" : date(l.qrDesactiveLe)}
                        </td>
                        <td data-libelle="Photo de profil">
                          {lecture.absents.includes("photo") ? "—" : LIBELLE_PHOTO[l.photo]}
                        </td>
                        <td data-libelle="Dernière visite de l'espace">
                          {lecture.absents.includes("visite") ? "—" : date(l.derniereVisite)}
                        </td>
                        <td>
                          <Link
                            href={`/fr/${adminPrefix}/apporteurs/${l.id}/espace`}
                            className="admin-button admin-button-secondary"
                          >
                            Voir son espace
                            <span className="sr-only">
                              {" "}
                              de {nomAffiche(l.prenom, l.nom, voitPii)}
                            </span>
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <nav
              aria-label="Pagination"
              className="mt-[var(--space-admin-4)] flex gap-[var(--space-admin-3)]"
            >
              {lecture.page > 1 ? (
                <Link href={`${base}?page=${lecture.page - 1}`} className="underline">
                  Page précédente
                </Link>
              ) : null}
              {lecture.pageSuivante ? (
                <Link href={`${base}?page=${lecture.page + 1}`} className="underline">
                  Page suivante
                </Link>
              ) : null}
            </nav>
          </>
        )}
      </AdminCard>
    </AdminPageShell>
  );
}
