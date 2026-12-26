/**
 * Console V10 — la liste des apporteurs (écran C-04). Composant SERVEUR, zéro JavaScript.
 *
 * Reçoit les lectures déjà faites par la page (aucune requête ici, aucun droit élargi) et les
 * mêmes formulaires : `NouvelApporteurForm`, `ProposerAvenantATous` et l'envoi groupé (même
 * `action`) sont réemployés tels quels. Tableau à 15 px au-dessus de 768 px, cartes en dessous
 * (un seul jeu de lignes, donc un seul jeu de cases à cocher).
 */
import Link from "next/link";

import { NouvelApporteurForm } from "@/components/admin/apporteurs/fiche/BlocsFiche";
import { ProposerAvenantATous } from "@/components/admin/apporteurs/fiche/ProposerAvenantATous";
import { contrat2_11Actif } from "@/features/apporteurs-reseau/interrupteur-contrat-2-11";
import { contrat2_12Actif } from "@/features/apporteurs-reseau/interrupteur-contrat-2-12";
import { AdminBadge, AdminButton, AdminEmptyState, AdminPageShell } from "@/components/admin/ui";
import { AdminFilterTabs } from "@/components/admin/ui/AdminFilterTabs";
import { AdminPagination } from "@/components/admin/ui/AdminPagination";
import type { lireAvenantsDesApporteurs } from "@/features/apporteurs-reseau/avenant/console";
import type { lirePagesEquipeDesApporteurs } from "@/features/apporteurs-reseau/page-equipe-console";
import { LIBELLE_EN_PREAVIS } from "@/features/apporteurs-reseau/preavis-affichage";
import {
  LIBELLE_STATUT_APPORTEUR,
  LIMITE_RECHERCHE,
  type listerApporteurs,
} from "@/features/apporteurs-reseau/requetes-console";
import { euros } from "@/features/apporteurs-reseau/regles";
import { DEFINITION_VERSE_CONSOLE } from "@/features/apporteurs-reseau/totaux-commissions";
import { envoyerInvitationsSelectionFormAction } from "@/server/actions/equipe/page-equipe-invitation-groupee";

import { TuilesATraiter } from "./TuilesATraiter";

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
const TON: Record<string, "success" | "warning" | "neutral"> = {
  signe: "success",
  a_verifier: "warning",
  a_completer: "warning",
};
const EN_COURS = ["dossier_en_cours", "a_verifier", "a_completer"] as const;
const CEL = "p-[var(--space-admin-3)] max-md:flex max-md:justify-between max-md:gap-3 max-md:py-1";
const ENTETE = "p-[var(--space-admin-3)] font-semibold text-[color:var(--color-admin-fg-muted)]";

function Cel({
  libelle,
  droite,
  children,
}: {
  libelle: string;
  droite?: boolean;
  children: React.ReactNode;
}) {
  return (
    <td className={`${CEL} ${droite ? "md:text-right md:tabular-nums" : ""}`}>
      <span className="font-medium text-[color:var(--color-admin-fg-muted)] md:hidden">
        {libelle}
      </span>
      <span>{children}</span>
    </td>
  );
}

export interface ListeApporteursV10Props {
  base: string;
  adminPrefix: string;
  onglet: { cle: string; libelle: string; statuts: ReadonlyArray<string> };
  onglets: ReadonlyArray<{ cle: string; libelle: string; statuts: ReadonlyArray<string> }>;
  compte: (statuts: readonly string[], cle?: string) => number;
  commissionsDuesCents: number;
  q: string;
  total: number;
  page: number;
  pages: number;
  lignes: Awaited<ReturnType<typeof listerApporteurs>>;
  avenants: Awaited<ReturnType<typeof lireAvenantsDesApporteurs>>;
  pagesEquipe: Awaited<ReturnType<typeof lirePagesEquipeDesApporteurs>>;
  /** IMP-24 : apporteurs en préavis (11.1), clé = id, valeur = dernier jour JJ/MM/AAAA. */
  preavis?: Record<string, string>;
  groupe: boolean;
  identiteSeulement: boolean;
  /** La recherche n'a lu que les fiches les plus récentes de l'onglet. */
  recherchePartielle: boolean;
  retour: {
    retrait?: string | undefined;
    groupe?: string | undefined;
    message?: string | undefined;
  };
}

export function ListeApporteursV10(p: ListeApporteursV10Props): React.ReactElement {
  const { base, onglet, compte, lignes, q } = p;
  const actifs = onglet.cle === "actifs";
  const aVerifier = compte(["a_verifier"]);
  const lien = (cle: string) => `${base}?onglet=${cle}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
  return (
    <AdminPageShell width="wide">
      <div className="flex flex-col gap-[var(--space-admin-5)]">
        <header className="flex flex-wrap items-start justify-between gap-[var(--space-admin-3)]">
          <div>
            <h1 className="text-2xl font-semibold">Apporteurs</h1>
            <p className="text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-muted)]">
              Le réseau, par statut. Chaque ligne ouvre la fiche.
            </p>
          </div>
          <NouvelApporteurForm base={base} />
        </header>
        {p.retour.retrait ? (
          <p role="status" className="admin-alert admin-alert-success">
            {p.retour.retrait.slice(0, 400)}
          </p>
        ) : null}
        {p.retour.groupe && p.retour.message ? (
          <p
            role={p.retour.groupe === "ok" ? "status" : "alert"}
            className={`admin-alert ${p.retour.groupe === "ok" ? "admin-alert-success" : "admin-alert-error"}`}
          >
            {p.retour.message.slice(0, 600)}
          </p>
        ) : null}
        <section aria-label="À traiter" className="flex flex-col gap-[var(--space-admin-3)]">
          <TuilesATraiter
            tuiles={[
              {
                cle: "actifs",
                libelle: "Actifs",
                valeur: compte(["signe"]),
                mot: "Dossiers signés",
                href: `${base}?onglet=actifs`,
              },
              {
                cle: "a_verifier",
                libelle: "À vérifier",
                valeur: aVerifier,
                mot: aVerifier > 0 ? "À examiner" : "Rien à examiner",
                href: `${base}?onglet=a_verifier`,
                attention: aVerifier > 0,
              },
              {
                cle: "en_cours",
                libelle: "Dossier en cours",
                valeur: compte(EN_COURS),
                mot: "En préparation",
                href: `${base}?onglet=en_cours`,
              },
              {
                cle: "commissions",
                libelle: "Commissions à verser",
                valeur: euros(p.commissionsDuesCents),
                mot: "À verser",
                href: `${base}/commissions`,
              },
            ]}
          />
          <p className="text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-muted)]">
            Actifs : dossier signé (à ne pas confondre avec les apporteurs actifs sur la période, au
            Pilotage)
          </p>
        </section>
        <AdminFilterTabs
          label="Filtrer"
          current={onglet.cle}
          options={p.onglets.map((o) => ({
            value: o.cle,
            label: o.libelle,
            href: lien(o.cle),
            count: compte(o.statuts, o.cle),
          }))}
        />
        <form method="get" role="search" className="flex flex-wrap gap-[var(--space-admin-2)]">
          <input type="hidden" name="onglet" value={onglet.cle} />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder={
              p.identiteSeulement ? "Nom ou dénomination" : "Nom, e-mail, ville ou SIREN"
            }
            aria-label={
              p.identiteSeulement
                ? "Chercher un apporteur par nom ou dénomination"
                : "Chercher un apporteur par nom, e-mail, ville ou SIREN"
            }
            className="admin-input min-w-[16rem] flex-1"
          />
          <AdminButton type="submit" variant="secondary">
            Chercher
          </AdminButton>
          {q ? (
            <Link href={`${base}?onglet=${onglet.cle}`} className="self-center underline">
              Effacer la recherche
            </Link>
          ) : null}
        </form>
        {q ? (
          <p role="status">
            {p.total === 0
              ? `Aucun résultat pour « ${q} » dans l'onglet « ${onglet.libelle} ».`
              : `${p.total} résultat${p.total > 1 ? "s" : ""} pour « ${q} » dans l'onglet « ${onglet.libelle} ».`}{" "}
            Les autres onglets ne sont pas fouillés.
            {p.recherchePartielle
              ? ` Seules les ${LIMITE_RECHERCHE} fiches les plus récentes de l'onglet sont lues pour le nom${p.identiteSeulement ? "" : " et l'e-mail"} ; le reste est cherché partout.`
              : ""}
          </p>
        ) : null}
        {lignes.length === 0 ? (
          <AdminEmptyState
            title={q ? "Aucun apporteur ne correspond" : "Aucun apporteur ici pour l'instant"}
            description={
              q
                ? "Essayez un autre mot, ou un autre onglet."
                : "Changez d'onglet, ou ouvrez un dossier avec « Nouvel apporteur »."
            }
          />
        ) : (
          <div className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] max-md:border-0 max-md:bg-transparent md:overflow-x-auto">
            <table className="w-full text-left text-[length:var(--text-admin-md)] max-md:block">
              <thead className="bg-[color:var(--color-admin-surface-sunken)] max-md:hidden">
                <tr>
                  {p.groupe ? (
                    <th className={ENTETE}>
                      <span className="sr-only">Sélection pour l&apos;invitation</span>
                    </th>
                  ) : null}
                  <th className={ENTETE}>Apporteur</th>
                  <th className={ENTETE}>État</th>
                  <th className={`${ENTETE} text-right`}>Pièces à juger</th>
                  <th className={`${ENTETE} text-right`}>Entreprises</th>
                  <th className={`${ENTETE} text-right`}>À verser</th>
                  <th className={`${ENTETE} text-right`}>Versé</th>
                  <th className={ENTETE}>Entrée</th>
                  <th className={ENTETE}>Contrat depuis</th>
                  {actifs ? <th className={ENTETE}>Page</th> : null}
                  {actifs ? <th className={ENTETE}>Avenant</th> : null}
                </tr>
              </thead>
              <tbody className="max-md:block">
                {lignes.map((a) => (
                  <tr
                    key={a.id}
                    className="border-t border-[color:var(--color-admin-border)] max-md:mb-3 max-md:block max-md:rounded-[var(--radius-admin-md)] max-md:border max-md:bg-[color:var(--color-admin-paper)] max-md:p-2"
                  >
                    {p.groupe ? (
                      <td className="p-[var(--space-admin-3)]">
                        <input
                          type="checkbox"
                          name="ids"
                          value={a.id}
                          form="invitation-groupee"
                          aria-label={`Inviter ${a.nom}`}
                          className="size-5"
                        />
                      </td>
                    ) : null}
                    <td className="p-[var(--space-admin-3)]">
                      <Link
                        href={`${base}/${a.id}`}
                        className="font-medium text-[color:var(--color-admin-accent)] underline-offset-2 hover:underline"
                      >
                        {a.nom}
                      </Link>
                      {a.denomination ? (
                        <div className="text-[color:var(--color-admin-fg-muted)]">
                          {a.denomination}
                        </div>
                      ) : null}
                    </td>
                    <Cel libelle="État">
                      <AdminBadge
                        plein
                        tone={
                          onglet.cle === "retires"
                            ? "neutral"
                            : p.preavis?.[a.id]
                              ? "warning"
                              : (TON[a.statut] ?? "neutral")
                        }
                      >
                        {p.preavis?.[a.id]
                          ? LIBELLE_EN_PREAVIS
                          : LIBELLE_STATUT_APPORTEUR[a.statut]}
                      </AdminBadge>
                    </Cel>
                    <Cel libelle="Pièces à juger" droite>
                      {a.piecesAJuger}
                    </Cel>
                    <Cel libelle="Entreprises" droite>
                      {a.entreprises}
                    </Cel>
                    <Cel libelle="À verser" droite>
                      {euros(a.commissionsDuesCents)}
                    </Cel>
                    <Cel libelle="Versé" droite>
                      {euros(a.commissionsVerseesCents)}
                    </Cel>
                    <Cel libelle="Entrée">{fr(a.creeAt)}</Cel>
                    <Cel libelle="Contrat depuis">{fr(a.signeParSocieteAt ?? a.creeAt)}</Cel>
                    {actifs ? (
                      <Cel libelle="Page">{p.pagesEquipe[a.id]?.libelle ?? "—"}</Cel>
                    ) : null}
                    {actifs ? (
                      <Cel libelle="Avenant">
                        {p.avenants[a.id]
                          ? p.avenants[a.id]!.relancePossible
                            ? "À relancer"
                            : (LIBELLE_AVENANT[p.avenants[a.id]!.statut] ??
                              p.avenants[a.id]!.statut)
                          : "—"}
                      </Cel>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {lignes.length > 0 ? (
          <p className="text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-muted)]">
            {DEFINITION_VERSE_CONSOLE}
          </p>
        ) : null}
        <AdminPagination
          page={p.page}
          totalPages={p.pages}
          baseHref={base}
          preservedParams={q ? { onglet: onglet.cle, q } : { onglet: onglet.cle }}
        />
        {actifs || (p.groupe && lignes.length > 0) ? (
          <details className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)]">
            <summary className="flex min-h-[44px] cursor-pointer items-center px-4 font-medium">
              Plus d&apos;actions
            </summary>
            <div className="flex flex-col gap-[var(--space-admin-4)] px-4 pb-4">
              {actifs ? (
                contrat2_11Actif() ? (
                  // Contrat 2.11 allumé : un bloc PAR avenant, jamais un envoi qui mêle le n° 1 et le n° 2.
                  <>
                    <div className="flex flex-col gap-[var(--space-admin-2)]">
                      <h2 className="font-semibold">Avenant n° 1 (version 2.8)</h2>
                      <ProposerAvenantATous numero={1} />
                    </div>
                    <div className="flex flex-col gap-[var(--space-admin-2)]">
                      <h2 className="font-semibold">Avenant n° 2 (version 2.11)</h2>
                      <ProposerAvenantATous numero={2} />
                    </div>
                    {contrat2_12Actif() ? (
                      <div className="flex flex-col gap-[var(--space-admin-2)]">
                        <h2 className="font-semibold">Avenant n° 3 (version 2.12)</h2>
                        <ProposerAvenantATous numero={3} />
                      </div>
                    ) : null}
                  </>
                ) : (
                  <div className="flex flex-col gap-[var(--space-admin-2)]">
                    <h2 className="font-semibold">Avenant 2.8</h2>
                    <ProposerAvenantATous />
                  </div>
                )
              ) : null}
              {p.groupe && lignes.length > 0 ? (
                <form
                  id="invitation-groupee"
                  action={envoyerInvitationsSelectionFormAction}
                  className="flex flex-col gap-[var(--space-admin-2)]"
                >
                  <input type="hidden" name="adminPrefix" value={p.adminPrefix} />
                  <p className="text-[color:var(--color-admin-fg-muted)]">
                    50 personnes au plus par envoi ; les e-mails partent à raison de 10 par heure.
                  </p>
                  <div>
                    <button type="submit" className="admin-button-secondary">
                      Envoyer l&apos;invitation à la sélection
                    </button>
                  </div>
                </form>
              ) : null}
            </div>
          </details>
        ) : null}
      </div>
    </AdminPageShell>
  );
}
