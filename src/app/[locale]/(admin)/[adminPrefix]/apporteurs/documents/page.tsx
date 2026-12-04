// Documents envoyés aux apporteurs : l'état des quatre documents joints aux e-mails (fiche des
// commissions, livret, guide de démarrage, fiche Loi IA), leur version en cours, de quoi les voir
// et les remplacer. L'écriture est revérifiée dans l'action serveur : cette garde ne fait
// qu'éviter un écran inutile.

import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { AdminBloc } from "@/components/admin/ui/AdminBloc";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { remplacerDocumentFormulaireAction } from "@/features/apporteurs-reseau/actions-documents-annexes";
import { tailleLisible } from "@/features/apporteurs-reseau/taille-lisible";
import { lireDocumentsAnnexes } from "@/features/apporteurs-reseau/documents-annexes-console";
import { gardePage } from "@/server/auth/garde-page";
import { peutEngager } from "@/server/auth/habilitations";

export const dynamic = "force-dynamic";

const DATE = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});

export default async function DocumentsApporteursPage({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<{ ok?: string; m?: string }>;
}) {
  const { adminPrefix } = await params;
  const retour = await searchParams;
  const acces = await gardePage("ecriture", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!peutEngager(acces.role, "contresigner")) {
    return <AccesRefuse motif="Réservé aux administrateurs." retourHref={`/fr/${adminPrefix}`} />;
  }
  const documents = await lireDocumentsAnnexes();
  const base = `/fr/${adminPrefix}/apporteurs/documents`;
  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Documents envoyés aux apporteurs"
        description="Ces quatre documents partent en pièce jointe avec les e-mails aux apporteurs. Un document absent du stockage ne part pas : l'e-mail part sans lui. Remplacer un document crée une nouvelle version ; les e-mails suivants joignent la nouvelle."
      />
      {retour.m ? (
        <p role={retour.ok === "1" ? "status" : "alert"} className="font-semibold">
          {retour.m.slice(0, 300)}
        </p>
      ) : null}
      <div className="flex flex-col gap-[var(--space-admin-4)]">
        {documents.map((d) => (
          <AdminBloc key={d.id} teinte="terracotta" titre={d.nom}>
            <div className="flex flex-col gap-[var(--space-admin-3)]">
              <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
                {d.stockageIndisponible ? (
                  <AdminBadge tone="warning">Stockage injoignable : état inconnu</AdminBadge>
                ) : d.present ? (
                  <AdminBadge tone="success">Présent sur le stockage</AdminBadge>
                ) : (
                  <AdminBadge tone="destructive">Absent du stockage : ne partira pas</AdminBadge>
                )}
                {d.taille !== null ? <span>{tailleLisible(d.taille)}</span> : null}
                {d.deposeLe ? <span>Déposé le {DATE.format(d.deposeLe)}</span> : null}
                {d.versionCourante !== null ? (
                  <span>Version en cours : {d.versionCourante}</span>
                ) : d.versionne ? (
                  <span>Aucune version enregistrée</span>
                ) : (
                  <span>Fichier unique, sans historique de versions</span>
                )}
              </div>
              <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
                Nom du fichier reçu par l&apos;apporteur : {d.nomFichier}
              </p>
              <div className="flex flex-wrap items-start gap-[var(--space-admin-3)]">
                {d.present ? (
                  <a
                    className="admin-button-secondary"
                    href={`${base}/${d.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Voir / télécharger
                  </a>
                ) : null}
                <form
                  action={remplacerDocumentFormulaireAction}
                  className="flex flex-wrap items-center gap-[var(--space-admin-2)]"
                >
                  <input type="hidden" name="documentId" value={d.id} />
                  <input type="hidden" name="retour" value={base} />
                  <input
                    type="file"
                    name="fichier"
                    accept="application/pdf,.pdf"
                    required
                    aria-label={`Choisir le nouveau PDF pour ${d.nom}`}
                  />
                  <button type="submit" className="admin-button-secondary">
                    Remplacer
                  </button>
                </form>
              </div>
              {d.historique.length > 0 ? (
                <details>
                  <summary className="cursor-pointer font-semibold">
                    Historique des versions ({d.historique.length})
                  </summary>
                  <ul className="mt-[var(--space-admin-2)] flex flex-col gap-[var(--space-admin-1)]">
                    {d.historique.map((v) => (
                      <li key={v.sha256} className="flex flex-wrap gap-x-[var(--space-admin-3)]">
                        <span className="font-semibold">Version {v.numero}</span>
                        <span>{DATE.format(v.deposeLe)}</span>
                        <span>{tailleLisible(v.taille)}</span>
                        {v.courante ? <AdminBadge tone="success">En cours</AdminBadge> : null}
                        {v.retiree ? <AdminBadge tone="neutral">Retirée</AdminBadge> : null}
                        <a
                          className="underline"
                          href={`${base}/${d.id}?version=${v.sha256}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Voir
                        </a>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </div>
          </AdminBloc>
        ))}
      </div>
    </AdminPageShell>
  );
}
