// Réseau d'apporteurs (démarrage manuel, 2026-10-05) — la liste des apporteurs :
// à vérifier, dossiers en cours, signés. Chaque ligne ouvre la fiche.

import Link from "next/link";

import { AdminPageHeader, AdminStatCard } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { NouvelApporteurForm } from "@/components/admin/apporteurs/fiche/BlocsFiche";
import { ProposerAvenantATous } from "@/components/admin/apporteurs/fiche/ProposerAvenantATous";
import {
  LIBELLE_STATUT_APPORTEUR,
  PAR_PAGE,
  compterApporteurs,
  listerApporteurs,
} from "@/features/apporteurs-reseau/requetes-console";
import { lireAvenantsDesApporteurs } from "@/features/apporteurs-reseau/avenant/console";
import { euros } from "@/features/apporteurs-reseau/regles";
import { gardePage } from "@/server/auth/garde-page";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

// Décision de Will (07/10) : un apporteur signé est un apporteur ACTIF (onglet par défaut) ;
// « Dossier en cours » regroupe tout ce qui précède la contresignature. L'onglet « Retirés »
// arrive avec la PR 1353 (place réservée juste après « Dossier en cours »).
const ONGLETS = [
  { cle: "actifs", libelle: "Actifs", statuts: ["signe"] },
  { cle: "a_verifier", libelle: "À vérifier", statuts: ["a_verifier"] },
  {
    cle: "en_cours",
    libelle: "Dossier en cours",
    statuts: ["dossier_en_cours", "a_verifier", "a_completer"],
  },
  // Retirés du réseau (2026-10-07) : tous statuts, et seulement eux.
  { cle: "retires", libelle: "Retirés", statuts: [] },
  { cle: "fermes", libelle: "Refusés ou terminés", statuts: ["refuse", "resilie"] },
] as const;

const fr = (d: Date) =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

const LIBELLE_AVENANT: Record<string, string> = {
  propose: "Proposé",
  accepte: "Accepté",
  enregistre: "Enregistré",
};

export default async function ApporteursPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  const sp = await searchParams;
  const base = `/fr/${adminPrefix}/apporteurs`;
  const { parStatut, commissionsDuesCents, retires } = await compterApporteurs();
  const compteStatuts = (statuts: readonly string[]) =>
    statuts.reduce((s, st) => s + (parStatut[st as keyof typeof parStatut] ?? 0), 0);
  const compte = (statuts: readonly string[], cle?: string) =>
    cle === "retires" ? retires : compteStatuts(statuts);
  const ongletParDefaut = "actifs";
  const onglet =
    ONGLETS.find((o) => o.cle === sp.onglet) ?? ONGLETS.find((o) => o.cle === ongletParDefaut)!;
  const total = compte(onglet.statuts, onglet.cle);
  const pages = Math.max(1, Math.ceil(total / PAR_PAGE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1));
  const lignes =
    onglet.cle === "retires"
      ? await listerApporteurs({ retires: true, page })
      : await listerApporteurs({ statuts: onglet.statuts, page });
  const avenants =
    onglet.cle === "actifs" ? await lireAvenantsDesApporteurs(lignes.map((l) => l.id)) : {};

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <AdminPageHeader
        title="Apporteurs"
        description="Les apporteurs du réseau : leur dossier, leur contrat, les entreprises qu'ils présentent et leurs commissions."
        actions={<NouvelApporteurForm base={base} />}
      />
      <p>
        <Link href={`${base}/changements-de-compte`} className="underline">
          Changements de compte bancaire
        </Link>
      </p>
      {/* Retour d'une suppression définitive (2026-10-07) : la fiche n'existe plus. */}
      {sp.retrait ? (
        <p role="status" className="admin-alert admin-alert-success">
          {sp.retrait.slice(0, 400)}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-[var(--space-admin-3)] md:grid-cols-4">
        <AdminStatCard label="Actifs" value={compte(["signe"])} href={`${base}?onglet=actifs`} />
        <AdminStatCard
          label="À vérifier"
          value={compte(["a_verifier"])}
          href={`${base}?onglet=a_verifier`}
        />
        <AdminStatCard
          label="Dossier en cours"
          value={compte(["dossier_en_cours", "a_verifier", "a_completer"])}
          href={`${base}?onglet=en_cours`}
        />
        <AdminStatCard
          label="Commissions à verser"
          value={euros(commissionsDuesCents)}
          href={`${base}/commissions`}
        />
      </div>
      <nav aria-label="Filtrer" className="flex flex-wrap gap-[var(--space-admin-2)]">
        {ONGLETS.map((o) => (
          <Link
            key={o.cle}
            href={`${base}?onglet=${o.cle}`}
            aria-current={o.cle === onglet.cle ? "page" : undefined}
            className={o.cle === onglet.cle ? "admin-button" : "admin-button-secondary"}
          >
            {o.libelle} ({compte(o.statuts, o.cle)})
          </Link>
        ))}
        <Link href={`${base}/entreprises`} className="admin-button-secondary">
          Entreprises présentées
        </Link>
        <Link href={`${base}/documents`} className="admin-button-secondary">
          Documents envoyés aux apporteurs
        </Link>
      </nav>
      {onglet.cle === "actifs" ? (
        <div className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] p-[var(--space-admin-3)]">
          <h2 className="mb-[var(--space-admin-2)] font-semibold">Avenant 2.8</h2>
          <ProposerAvenantATous />
        </div>
      ) : null}
      {lignes.length === 0 ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">
          Aucun apporteur ici pour l&apos;instant.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)]">
          <table className="w-full text-left text-[length:var(--text-admin-sm)]">
            <thead className="bg-[color:var(--color-admin-surface-sunken)]">
              <tr>
                <th className="p-[var(--space-admin-3)]">Apporteur</th>
                <th className="p-[var(--space-admin-3)]">État</th>
                <th className="p-[var(--space-admin-3)]">Pièces à juger</th>
                <th className="p-[var(--space-admin-3)]">Entreprises</th>
                <th className="p-[var(--space-admin-3)]">À verser</th>
                <th className="p-[var(--space-admin-3)]">Versé</th>
                <th className="p-[var(--space-admin-3)]">Entrée</th>
                <th className="p-[var(--space-admin-3)]">Contrat depuis</th>
                {onglet.cle === "actifs" ? (
                  <th className="p-[var(--space-admin-3)]">Avenant</th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {lignes.map((a) => (
                <tr key={a.id} className="border-t border-[color:var(--color-admin-border)]">
                  <td className="p-[var(--space-admin-3)]">
                    <Link
                      href={`${base}/${a.id}`}
                      className="font-semibold underline-offset-2 hover:underline"
                    >
                      {a.nom}
                    </Link>
                    {a.denomination ? (
                      <div className="text-[color:var(--color-admin-fg-muted)]">
                        {a.denomination}
                      </div>
                    ) : null}
                  </td>
                  <td className="p-[var(--space-admin-3)]">{LIBELLE_STATUT_APPORTEUR[a.statut]}</td>
                  <td className="p-[var(--space-admin-3)]">{a.piecesAJuger}</td>
                  <td className="p-[var(--space-admin-3)]">{a.entreprises}</td>
                  <td className="p-[var(--space-admin-3)]">{euros(a.commissionsDuesCents)}</td>
                  <td className="p-[var(--space-admin-3)]">{euros(a.commissionsVerseesCents)}</td>
                  <td className="p-[var(--space-admin-3)]">{fr(a.creeAt)}</td>
                  <td className="p-[var(--space-admin-3)]">
                    {fr(a.signeParSocieteAt ?? a.creeAt)}
                  </td>
                  {onglet.cle === "actifs" ? (
                    <td className="p-[var(--space-admin-3)]">
                      {avenants[a.id]
                        ? avenants[a.id]!.relancePossible
                          ? "À relancer"
                          : (LIBELLE_AVENANT[avenants[a.id]!.statut] ?? avenants[a.id]!.statut)
                        : "—"}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 ? (
        <nav aria-label="Pages" className="flex items-center gap-[var(--space-admin-3)]">
          {page > 1 ? (
            <Link
              href={`${base}?onglet=${onglet.cle}&page=${page - 1}`}
              className="admin-button-secondary"
            >
              Précédent
            </Link>
          ) : null}
          <span className="text-[color:var(--color-admin-fg-muted)]">
            Page {page} sur {pages}
          </span>
          {page < pages ? (
            <Link
              href={`${base}?onglet=${onglet.cle}&page=${page + 1}`}
              className="admin-button-secondary"
            >
              Suivant
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
