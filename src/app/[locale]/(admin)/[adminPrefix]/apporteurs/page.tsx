// Réseau d'apporteurs (démarrage manuel, 2026-10-05) — la liste des apporteurs :
// à vérifier, dossiers en cours, signés. Chaque ligne ouvre la fiche.

import { messageScelle } from "@/features/apporteurs-reseau/message-scelle";
import type { Metadata } from "next";
import Link from "next/link";

import {
  AdminBadge,
  AdminButton,
  AdminEmptyState,
  AdminPageHeader,
  AdminPageShell,
  AdminStatCard,
} from "@/components/admin/ui";
import { AdminBlocRepliable } from "@/components/admin/ui/AdminBlocRepliable";
import { AdminFilterTabs } from "@/components/admin/ui/AdminFilterTabs";
import { AdminPagination } from "@/components/admin/ui/AdminPagination";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { NouvelApporteurForm } from "@/components/admin/apporteurs/fiche/BlocsFiche";
import { ProposerAvenantATous } from "@/components/admin/apporteurs/fiche/ProposerAvenantATous";
import { cookies } from "next/headers";
import { contrat2_11Actif } from "@/features/apporteurs-reseau/interrupteur-contrat-2-11";
import { contrat2_12Actif } from "@/features/apporteurs-reseau/interrupteur-contrat-2-12";
import { contrat2_13Actif } from "@/features/apporteurs-reseau/interrupteur-contrat-2-13";
import {
  LIBELLE_STATUT_APPORTEUR,
  PAR_PAGE,
  compterApporteurs,
  LIMITE_RECHERCHE,
  listerApporteurs,
  rechercherApporteurs,
} from "@/features/apporteurs-reseau/requetes-console";
import {
  peutAgirSurLesApporteurs,
  peutEngager,
  peutOuvrirDossierApporteur,
} from "@/server/auth/habilitations";
import { ListeContratsSansPreuve } from "@/components/admin/apporteurs/v10/ListeContratsSansPreuve";
import { FILE_CONTRATS_SANS_PREUVE } from "@/server/admin/apporteurs-contrats-sans-preuve";
import { lireLignesSansPreuve } from "./_listes/contrats-sans-preuve";
import { lireLignesAvenantsAEnregistrer } from "./_listes/avenants-a-enregistrer";
import { FILE_AVENANTS_A_ENREGISTRER } from "@/server/admin/apporteurs-files-oubliees";
import { lireAvenantsDesApporteurs } from "@/features/apporteurs-reseau/avenant/console";
import { lirePagesEquipeDesApporteurs } from "@/features/apporteurs-reseau/page-equipe-console";
import { envoyerInvitationsSelectionFormAction } from "@/server/actions/equipe/page-equipe-invitation-groupee";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { euros } from "@/features/apporteurs-reseau/regles";
import {
  LIBELLE_EN_PREAVIS,
  lirePreavisDesApporteurs,
} from "@/features/apporteurs-reseau/preavis-affichage";
import { gardePage } from "@/server/auth/garde-page";
import { ListeApporteursV10 } from "@/components/admin/apporteurs/v10/ListeApporteursV10";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { ListeApporteursDessin } from "@/components/admin/apporteurs/v10/ListeApporteursDessin";
import { lireCriteres } from "@/components/admin/apporteurs/v10/criteres-liste";
import { enregistrerVueListe, retirerVueListe } from "./_listes/actions";
import { executerActionGroupee } from "./_listes/actions-masse";
import { lireListeApporteurs } from "./_listes/lecture";
import { COOKIE_VUES, lireVues } from "./_listes/vues";

export const metadata: Metadata = { title: "Apporteurs | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

// Un apporteur signé est « Sous contrat » (onglet par défaut) ; « actif » = au moins 1 € de vente (`estActif`) ;
// « Dossier en cours » regroupe tout ce qui précède la contresignature. L'onglet « Retirés »
// arrive avec la PR 1353 (place réservée juste après « Dossier en cours »).
const ONGLETS = [
  { cle: "actifs", libelle: "Sous contrat", statuts: ["signe"] },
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

// Ton du badge par statut : jamais `info` (bleu). Actif = succès, à vérifier ou à compléter =
// avertissement, tout le reste (dossier en cours, refusé, terminé, retiré) = neutre.
const TON_STATUT: Record<string, "success" | "warning" | "neutral"> = {
  signe: "success",
  a_verifier: "warning",
  a_completer: "warning",
};

const cellule = "p-[var(--space-admin-3)]";
const enTete =
  "p-[var(--space-admin-3)] text-xs font-semibold text-[color:var(--color-admin-fg-muted)]";

const LIBELLE_AVENANT: Record<string, string> = {
  propose: "Proposé",
  accepte: "Accepté",
  enregistre: "Enregistré",
};

export default async function ApporteursPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  const sp = await searchParams;
  // Le message d'un retrait n'est affiché que s'il porte le sceau de l'action.
  const retrait = messageScelle("retrait", sp.retrait, sp.sceau);
  const base = `/fr/${adminPrefix}/apporteurs`;
  // Filtre de la file « À traiter » : administrateurs seulement (sinon le paramètre est ignoré).
  if (sp.file === FILE_CONTRATS_SANS_PREUVE && peutAgirSurLesApporteurs(acces.role))
    return <ListeContratsSansPreuve base={base} lignes={await lireLignesSansPreuve()} />;
  if (sp.file === FILE_AVENANTS_A_ENREGISTRER)
    return (
      <ListeContratsSansPreuve
        base={base}
        lignes={await lireLignesAvenantsAEnregistrer()}
        titre="Avenants à enregistrer"
        description="Acceptés par l'apporteur, sans effet tant que vous ne les avez pas enregistrés."
      />
    );
  const { parStatut, commissionsDuesCents, retires } = await compterApporteurs();
  const compteStatuts = (statuts: readonly string[]) =>
    statuts.reduce((s, st) => s + (parStatut[st as keyof typeof parStatut] ?? 0), 0);
  const compte = (statuts: readonly string[], cle?: string) =>
    cle === "retires" ? retires : compteStatuts(statuts);
  const ongletParDefaut = "actifs";
  const onglet =
    ONGLETS.find((o) => o.cle === sp.onglet) ?? ONGLETS.find((o) => o.cle === ongletParDefaut)!;
  // Recherche (lot L11) : le terme vit dans l'URL (`?q=`), le serveur filtre, aucun JavaScript.
  const q = (sp.q ?? "").trim().slice(0, 100);
  const perimetre = onglet.cle === "retires" ? { retires: true } : { statuts: onglet.statuts };
  // Un rôle qui n'ouvre pas le dossier ne cherche que dans ce que la liste lui montre.
  const identiteSeulement = !peutOuvrirDossierApporteur(acces.role);
  // Console V10 (interrupteur éteint par défaut) : liste complète, triée et filtrée par le serveur.
  const criteres = consoleV10Active() ? lireCriteres(sp, { identiteSeulement }) : null;
  const lecture = criteres
    ? await lireListeApporteurs({
        ...perimetre,
        criteres,
        identiteSeulement,
        page: Number.parseInt(sp.page ?? "1", 10) || 1,
      })
    : null;
  const trouves =
    q && !lecture
      ? await rechercherApporteurs({
          ...perimetre,
          q,
          ...(identiteSeulement ? { identiteSeulement } : {}),
        })
      : null;
  const total = lecture
    ? lecture.total
    : trouves
      ? trouves.ids.length
      : compte(onglet.statuts, onglet.cle);
  const pages = Math.max(1, Math.ceil(total / PAR_PAGE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1));
  const lignes = lecture
    ? lecture.lignes
    : await listerApporteurs({ ...perimetre, page, ...(trouves ? { ids: trouves.ids } : {}) });
  const lienOnglet = (cle: string) =>
    `${base}?onglet=${cle}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
  const avenants =
    onglet.cle === "actifs" ? await lireAvenantsDesApporteurs(lignes.map((l) => l.id)) : {};

  // IMP-24 : « En préavis » (11.1) sur les lignes actives. Lecture seule.
  const preavis =
    onglet.cle === "actifs" ? await lirePreavisDesApporteurs(lignes.map((l) => l.id)) : {};

  const pagesEquipe =
    onglet.cle === "actifs" ? await lirePagesEquipeDesApporteurs(lignes.map((l) => l.id)) : {};

  // [CON-2c] Envoi groupé : cases et bouton visibles seulement si l'interrupteur est allumé.
  const groupe =
    onglet.cle === "actifs" && (await interrupteurEquipeActif(CLES_EQUIPE.invitationGroupee));

  const enCours = ["dossier_en_cours", "a_verifier", "a_completer"] as const;
  // Nouveau dessin (lot 6-H4) : mêmes données et mêmes gestes, autre mise en page.
  const Liste = consoleDessinActif() ? ListeApporteursDessin : ListeApporteursV10;
  if (criteres)
    return (
      <Liste
        {...{
          base,
          adminPrefix,
          onglet,
          compte,
          criteres,
          total,
          page,
          pages,
          lignes,
          avenants,
          preavis,
          groupe,
          identiteSeulement,
        }}
        onglets={ONGLETS}
        commissionsDuesCents={commissionsDuesCents}
        pagesEquipe={pagesEquipe}
        vues={{
          liste: lireVues((await cookies()).get(COOKIE_VUES)?.value),
          enregistrer: enregistrerVueListe,
          retirer: retirerVueListe,
        }}
        masse={peutEngager(acces.role, "facturer") ? executerActionGroupee : undefined}
        peutCreer={peutEngager(acces.role, "contresigner")}
        retour={{ retrait, groupe: sp.groupe, message: sp.message, refus: sp.refus }}
      />
    );
  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Apporteurs"
        description="Les apporteurs du réseau : leur dossier, leur contrat, les entreprises qu'ils présentent et leurs commissions."
        actions={
          peutEngager(acces.role, "contresigner") ? <NouvelApporteurForm base={base} /> : null
        }
      />
      <div className="flex flex-col gap-[var(--space-admin-5)]">
        {/* Retour d'une suppression définitive (2026-10-07) : la fiche n'existe plus. */}
        {retrait ? (
          <p role="status" className="admin-alert admin-alert-success">
            {retrait.slice(0, 400)}
          </p>
        ) : null}
        {sp.groupe && sp.message ? (
          <p
            role={sp.groupe === "ok" ? "status" : "alert"}
            className={`admin-alert ${sp.groupe === "ok" ? "admin-alert-success" : "admin-alert-error"}`}
          >
            {sp.message.slice(0, 600)}
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-[var(--space-admin-3)] md:grid-cols-4">
          <AdminStatCard
            label="Sous contrat"
            value={compte(["signe"])}
            href={`${base}?onglet=actifs`}
          />
          <AdminStatCard
            label="À vérifier"
            value={compte(["a_verifier"])}
            tone="warning"
            href={`${base}?onglet=a_verifier`}
          />
          <AdminStatCard
            label="Dossier en cours"
            value={compte(enCours)}
            href={`${base}?onglet=en_cours`}
          />
          <AdminStatCard
            label="Commissions à verser"
            value={euros(commissionsDuesCents)}
            href={`${base}/commissions`}
          />
        </div>
        <p>
          <Link href={`${base}/documents`} className="admin-button-secondary">
            Documents envoyés aux apporteurs
          </Link>
        </p>
        <AdminFilterTabs
          label="Filtrer"
          current={onglet.cle}
          options={ONGLETS.map((o) => ({
            value: o.cle,
            label: o.libelle,
            href: lienOnglet(o.cle),
            count: compte(o.statuts, o.cle),
          }))}
        />
        {/* Recherche : un simple <form method="get">, comme « Chercher un client ». */}
        <form method="get" role="search" className="flex flex-wrap gap-[var(--space-admin-2)]">
          <input type="hidden" name="onglet" value={onglet.cle} />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder={identiteSeulement ? "Nom ou dénomination" : "Nom, e-mail, ville ou SIREN"}
            aria-label={
              identiteSeulement
                ? "Chercher un apporteur par nom ou dénomination"
                : "Chercher un apporteur par nom, e-mail, ville ou SIREN"
            }
            className="admin-input min-w-[16rem] flex-1"
          />
          <AdminButton type="submit" variant="secondary">
            Chercher
          </AdminButton>
          {q ? (
            <Link
              href={`${base}?onglet=${onglet.cle}`}
              className="self-center text-[length:var(--text-admin-sm)] underline"
            >
              Effacer la recherche
            </Link>
          ) : null}
        </form>
        {q ? (
          <p role="status" className="text-[length:var(--text-admin-sm)]">
            {total === 0
              ? `Aucun résultat pour « ${q} » dans l'onglet « ${onglet.libelle} ».`
              : `${total} résultat${total > 1 ? "s" : ""} pour « ${q} » dans l'onglet « ${onglet.libelle} ».`}{" "}
            Les autres onglets ne sont pas fouillés.
            {trouves?.partielle
              ? ` Pour le nom${identiteSeulement ? "" : " et l'e-mail"}, seules les ${LIMITE_RECHERCHE} fiches les plus récentes de l'onglet sont lues ; ${identiteSeulement ? "la dénomination est cherchée partout" : "le SIREN, l'e-mail complet, la ville et la dénomination sont cherchés partout"}.`
              : ""}
          </p>
        ) : null}
        {lignes.length === 0 ? (
          <AdminEmptyState
            title={q ? "Aucun apporteur ne correspond" : "Aucun apporteur ici pour l'instant"}
            description={
              q
                ? "Essayez un autre mot, ou un autre onglet."
                : peutEngager(acces.role, "contresigner")
                  ? "Changez d'onglet, ou ouvrez un dossier avec « Nouvel apporteur »."
                  : "Changez d'onglet."
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)]">
            <table className="w-full text-left text-[length:var(--text-admin-sm)]">
              <thead className="bg-[color:var(--color-admin-surface-sunken)]">
                <tr>
                  {groupe ? (
                    <th className={enTete}>
                      <span className="sr-only">Sélection pour l&apos;invitation</span>
                    </th>
                  ) : null}
                  <th className={enTete}>Apporteur</th>
                  <th className={enTete}>État</th>
                  <th className={`${enTete} text-right`}>Pièces à juger</th>
                  <th className={`${enTete} text-right`}>Entreprises</th>
                  <th className={`${enTete} text-right`}>À verser</th>
                  <th className={`${enTete} text-right`}>Versé</th>
                  <th className={enTete}>Entrée</th>
                  <th className={enTete}>Contrat depuis</th>
                  {onglet.cle === "actifs" ? <th className={enTete}>Page</th> : null}
                  {onglet.cle === "actifs" ? <th className={enTete}>Avenant</th> : null}
                </tr>
              </thead>
              <tbody>
                {lignes.map((a) => (
                  <tr key={a.id} className="border-t border-[color:var(--color-admin-border)]">
                    {groupe ? (
                      <td className={cellule}>
                        <input
                          type="checkbox"
                          name="ids"
                          value={a.id}
                          form="invitation-groupee"
                          aria-label={`Inviter ${a.nom}`}
                        />
                      </td>
                    ) : null}
                    <td className={cellule}>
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
                    <td className={cellule}>
                      <AdminBadge
                        plein
                        tone={
                          onglet.cle === "retires"
                            ? "neutral"
                            : preavis[a.id]
                              ? "warning"
                              : (TON_STATUT[a.statut] ?? "neutral")
                        }
                      >
                        {preavis[a.id] ? LIBELLE_EN_PREAVIS : LIBELLE_STATUT_APPORTEUR[a.statut]}
                      </AdminBadge>
                    </td>
                    <td className={`${cellule} text-right tabular-nums`}>{a.piecesAJuger}</td>
                    <td className={`${cellule} text-right tabular-nums`}>{a.entreprises}</td>
                    <td className={`${cellule} text-right tabular-nums`}>
                      {euros(a.commissionsDuesCents)}
                    </td>
                    <td className={`${cellule} text-right tabular-nums`}>
                      {euros(a.commissionsVerseesCents)}
                    </td>
                    <td className={cellule}>{fr(a.creeAt)}</td>
                    <td className={cellule}>{fr(a.signeParSocieteAt ?? a.creeAt)}</td>
                    {onglet.cle === "actifs" ? (
                      <td className={cellule}>{pagesEquipe[a.id]?.libelle ?? "—"}</td>
                    ) : null}
                    {onglet.cle === "actifs" ? (
                      <td className={cellule}>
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
        {groupe && lignes.length > 0 ? (
          <form
            id="invitation-groupee"
            action={envoyerInvitationsSelectionFormAction}
            className="flex flex-col gap-[var(--space-admin-2)]"
          >
            <input type="hidden" name="adminPrefix" value={adminPrefix} />
            <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
              50 personnes au plus par envoi ; les e-mails partent à raison de 10 par heure.
            </p>
            <div>
              <button type="submit" className="admin-button-secondary">
                Envoyer l&apos;invitation à la sélection
              </button>
            </div>
          </form>
        ) : null}
        <AdminPagination
          page={page}
          totalPages={pages}
          baseHref={base}
          preservedParams={q ? { onglet: onglet.cle, q } : { onglet: onglet.cle }}
        />
        {onglet.cle === "actifs" ? (
          contrat2_11Actif() ? (
            // Contrat 2.11 allumé : un bloc PAR avenant, jamais un envoi qui mêle le n° 1 et le n° 2.
            <>
              <AdminBlocRepliable titre="Avenant n° 1 (version 2.8)">
                <ProposerAvenantATous numero={1} />
              </AdminBlocRepliable>
              <AdminBlocRepliable titre="Avenant n° 2 (version 2.11)">
                <ProposerAvenantATous numero={2} />
              </AdminBlocRepliable>
              {contrat2_12Actif() ? (
                <AdminBlocRepliable titre="Avenant n° 3 (version 2.12)">
                  <ProposerAvenantATous numero={3} />
                </AdminBlocRepliable>
              ) : null}
              {contrat2_13Actif() ? (
                <AdminBlocRepliable titre="Avenant n° 4 (version 2.13)">
                  <ProposerAvenantATous numero={4} />
                </AdminBlocRepliable>
              ) : null}
            </>
          ) : (
            <AdminBlocRepliable titre="Avenant 2.8">
              <ProposerAvenantATous />
            </AdminBlocRepliable>
          )
        ) : null}
      </div>
    </AdminPageShell>
  );
}
