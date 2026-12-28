// Documents envoyés aux apporteurs : l'état des quatre documents joints aux e-mails (fiche des
// commissions, livret, guide de démarrage, fiche Loi IA), leur version en cours, de quoi les voir
// et les remplacer. L'écriture est revérifiée dans l'action serveur : cette garde ne fait
// qu'éviter un écran inutile.

import { messageScelle } from "@/features/apporteurs-reseau/message-scelle";
import type { Metadata } from "next";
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

export const metadata: Metadata = {
  title: "Documents envoyés aux apporteurs | Axion-IA.com Admin",
};

export const dynamic = "force-dynamic";

const ORIGINE = {
  console: "Déposée depuis cette page",
  script: "Déposée par l'équipe technique",
  reprise: "Ancien fichier, repris comme première version",
} as const;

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
  searchParams: Promise<{ retour?: string; erreur?: string; sceau?: string }>;
}) {
  const { adminPrefix } = await params;
  const sp = await searchParams;
  // Seul un message scellé par l'action est affiché (jamais une phrase venue d'un lien fabriqué).
  const reussite = messageScelle("retour", sp.retour, sp.sceau);
  const retour = reussite ?? messageScelle("erreur", sp.erreur, sp.sceau);
  const acces = await gardePage("apporteurs_ecriture", `/fr/${adminPrefix}/login`);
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
        description="Ces quatre documents partent en pièce jointe avec les e-mails aux apporteurs. Un document absent du stockage ne part pas : l'e-mail part sans lui. Remplacer un document crée une nouvelle version : les e-mails suivants joignent la nouvelle, et les anciennes versions restent consultables. Pour chaque version, vous voyez quels apporteurs l'ont reçue."
      />
      {retour ? (
        <p role={reussite ? "status" : "alert"} className="font-semibold">
          {retour}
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
                  <span>Pas encore de version numérotée</span>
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
                  <ul className="mt-[var(--space-admin-2)] flex flex-col gap-[var(--space-admin-3)]">
                    {d.historique.map((v) => (
                      <li key={v.sha256} className="flex flex-col gap-[var(--space-admin-1)]">
                        <div className="flex flex-wrap gap-x-[var(--space-admin-3)]">
                          <span className="font-semibold">Version {v.numero}</span>
                          <span>{DATE.format(v.deposeLe)}</span>
                          <span>{tailleLisible(v.taille)}</span>
                          <span className="text-[color:var(--color-admin-fg-muted)]">
                            {ORIGINE[v.origine]}
                          </span>
                          {v.courante ? <AdminBadge tone="success">En cours</AdminBadge> : null}
                          {v.retiree ? <AdminBadge tone="neutral">Retirée</AdminBadge> : null}
                          <a
                            className="underline"
                            href={`${base}/${d.id}?version=${v.sha256}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Télécharger cette version
                          </a>
                        </div>
                        {v.recus.length === 0 ? (
                          <span className="text-[color:var(--color-admin-fg-muted)]">
                            Aucun apporteur ne l&apos;a encore reçue.
                          </span>
                        ) : (
                          <details>
                            <summary className="cursor-pointer">
                              Reçue par {v.recus.length} apporteur{v.recus.length > 1 ? "s" : ""}
                            </summary>
                            <ul className="ml-[var(--space-admin-4)] list-disc">
                              {v.recus.map((r) => (
                                <li key={r.apporteurId}>
                                  <a
                                    className="underline"
                                    href={`/fr/${adminPrefix}/apporteurs/${r.apporteurId}`}
                                  >
                                    {r.nom}
                                  </a>{" "}
                                  : {r.quand}, le {DATE.format(r.dernierEnvoi)}
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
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
