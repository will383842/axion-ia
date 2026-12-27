/**
 * Admin — Qualiopi · CRM Clients (T2).
 *
 * Liste les clients/prospects CRM avec statut et OPCO inféré.
 * Server Component force-dynamic. Authentification admin/super_admin.
 */

import type { Metadata } from "next";
import Link from "next/link";

import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { AdminBloc } from "@/components/admin/ui/AdminBloc";
import { AdminButton } from "@/components/admin/ui/AdminButton";
import { AdminStatCard } from "@/components/admin/ui/AdminStatCard";
import { ClientBrancheForm } from "@/components/admin/qualiopi/ClientBrancheForm";
import { listClients } from "@/server/qualiopi/crm/clients";
import { suggererOpco } from "@/server/qualiopi/financements/opco-suggestion";
import {
  nomOpcoDuClient,
  referenceOpcoDuClient,
} from "@/server/qualiopi/financements/opco-referentiel";
import { Hash, Users, FileText, CheckCircle2 } from "lucide-react";
import { AdminEmptyState } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardePage } from "@/server/auth/garde-page";
import { prisma } from "@/lib/prisma";
import { env } from "@/env";
import { peutEngager } from "@/server/auth/habilitations";
import { FormulaireAdresseLibre } from "@/components/admin/email-manuel/FormulaireAdresseLibre";
import { separerLesArchivees } from "@/features/dossier-client/fiche/archivage-liste";
import { TEXTE_LECTURE_IMPOSSIBLE } from "@/features/dossier-client/bandeau-ou-en-est";
import {
  adresseListe,
  appliquerFiltreStatut,
  compterParFiltre,
  FILTRES_STATUT,
  LIBELLE_FILTRE,
  lireFiltreStatut,
} from "@/features/dossier-client/filtre-statut-liste";
// Alias : un nom en « lire… » est compté comme une lecture du dossier par la garde « rôle avant lecture ».
import { lireMessageDeRetour as messageScelle } from "@/features/dossier-client/message-de-retour";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Qualiopi — Clients | Axion-IA Admin",
  robots: { index: false, follow: false },
};

const STATUT_LABELS: Record<string, string> = {
  prospect: "Prospect",
  devis_envoye: "Devis envoyé",
  client_actif: "Client actif",
  client_inactif: "Client inactif",
  perdu: "Perdu",
};

const TON_STATUT: Record<string, "neutral" | "warning" | "success"> = {
  prospect: "neutral",
  devis_envoye: "warning",
  client_actif: "success",
  client_inactif: "neutral",
  perdu: "neutral",
};

// Le OPCO_LABELS local (5 entrées) a été supprimé : c'était un duplicat
// appauvri de `opco-referentiel.ts` (11 entrées). Il aurait affiché le slug
// brut — « opco_ep », « uniformation » — dès que l'inférence ou la saisie
// manuelle sortirait des 5 OPCO qu'il connaissait. Utiliser `nomOpcoDuClient()`.
// ⚠️ Effet visible : « Opcommerce » devient « OPCOMMERCE » (libellé du
// référentiel, aligné sur la marque).

const TAILLE_LABELS: Record<string, string> = {
  TPE: "TPE",
  PME: "PME",
  ETI: "ETI",
  GRANDE_ENTREPRISE: "Grande entreprise",
};

interface PageProps {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string }>;
  searchParams: Promise<{
    q?: string;
    archives?: string;
    statut?: string;
    message?: string;
    sceau?: string;
  }>;
}

export default async function QualiopiClientsPage({ params, searchParams }: PageProps) {
  const { locale, adminPrefix } = await params;
  const { q, archives, statut, message, sceau } = await searchParams;
  const acces = await gardePage("consultation", `/${locale}/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }

  const recherche = (q ?? "").trim();
  // R3 : les fiches d'essai du pilote visio n'apparaissent que sur recherche.
  const tous = await listClients(recherche === "" ? { horsFichesDEssai: true } : { recherche });

  // Lot B6 : les fiches archivées sont masquées par défaut (`?archives=1` les montre seules).
  const partage = await separerLesArchivees(prisma, tous);
  const voirArchives = archives === "1";
  // `vue` = ce que `archives` et `q` donnent ; `clients` = la vue réduite par `?statut=`.
  const vue = voirArchives ? partage.archivees : partage.actives;
  const filtre = lireFiltreStatut(statut);
  const clients = appliquerFiltreStatut(vue, filtre);
  const parFiltre = compterParFiltre(vue);
  // Archivées que le filtre courant laisserait voir : c'est CE nombre que les liens annoncent.
  const archiveesDuFiltre = appliquerFiltreStatut(partage.archivees, filtre).length;
  // Confirmation laissée par la suppression (`?message=`) : seul un message SCELLÉ par nos actions
  // s'affiche (un lien forgé ne montre rien), en texte brut (React échappe), 300 caractères au plus.
  const messageRetour = messageScelle({ message, sceau }, "message");
  const hrefListe = `/${locale}/${adminPrefix}/qualiopi/clients`;
  // Le rôle vient de la session lue ICI, côté serveur : jamais d'un paramètre d'adresse.
  const estSuperAdmin = acces.role === "super_admin";

  // 🔴 Les compteurs portent sur le RÉSULTAT AFFICHÉ, et le libellé le dit.
  // Avec `?statut=`, les cartes suivent le filtre (suffixe « · Perdus ») : « Total 6 » au-dessus
  // d'une ligne serait faux. La carte « Prospects sans devis » dit ce qu'elle compte (`prospect`
  // seul) pour ne pas se confondre avec le filtre « Prospects » (prospect + devis envoyé).
  //
  // Laisser « Total 3 » au-dessus d'une liste filtrée à 1 ligne fait douter de
  // l'écran : on ne sait plus si la recherche a filtré ou si des fiches ont
  // disparu. Un compteur qui ne décrit pas ce qu'on voit est pire que pas de
  // compteur.
  const compte = appliquerFiltreStatut(partage.actives, filtre);
  const suffixeFiltre = filtre === "tous" ? "" : ` · ${LIBELLE_FILTRE[filtre]}`;
  const prospects = compte.filter((c) => c.statut === "prospect").length;
  const actifs = compte.filter((c) => c.statut === "client_actif").length;
  const devisEnvoyes = compte.filter((c) => c.statut === "devis_envoye").length;

  const cellCls = "px-[var(--space-admin-4)] py-[var(--space-admin-3)] align-top";
  const headCls =
    "px-[var(--space-admin-4)] py-[var(--space-admin-3)] text-left text-[length:var(--text-admin-xs)] font-semibold uppercase tracking-wide text-[color:var(--color-admin-fg-muted)]";

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Clients / Prospects"
        description="CRM organisme de formation — entreprises (B2B) et particuliers (B2C). OPCO déduit de l'IDCC (source légale), à défaut du code NAF ; corrigeable par ligne."
      />

      <div className="mb-[var(--space-admin-6)]">
        <AdminButton href={`/${locale}/${adminPrefix}/qualiopi/clients/new`} size="lg">
          + Nouveau client
        </AdminButton>
      </div>

      {env.EMAIL_MANUEL_ACTIF === "true" && peutEngager(acces.role, "ecrire_email_manuel") ? (
        <div className="mb-[var(--space-admin-6)]">
          <FormulaireAdresseLibre base={hrefListe} />
        </div>
      ) : null}

      {/*
        Recherche en <form method="get"> : aucun JavaScript client.
        Le terme vit dans l'URL, donc il se partage, se met en favori et
        survit à un rechargement — trois choses qu'un filtre en état local
        ne sait pas faire. C'est le serveur qui filtre, pas le navigateur :
        avec 4 millions d'établissements collectés côté prospection, filtrer
        après chargement ne tiendrait de toute façon pas.
      */}
      <AdminBloc teinte="violet" titre="Chercher un client">
        <form method="get" className="flex flex-wrap gap-[var(--space-admin-2)]">
          <input
            type="search"
            name="q"
            defaultValue={recherche}
            placeholder="Raison sociale, SIRET, SIREN, n° de fiche, contact…"
            aria-label="Rechercher un client par raison sociale, SIRET, SIREN, numéro de fiche ou contact"
            className="admin-input min-w-[16rem] flex-1"
          />
          {voirArchives ? <input type="hidden" name="archives" value="1" /> : null}
          {filtre !== "tous" ? <input type="hidden" name="statut" value={filtre} /> : null}
          <AdminButton type="submit" variant="secondary">
            Rechercher
          </AdminButton>
          {recherche !== "" ? (
            <Link
              href={adresseListe(hrefListe, { statut: filtre })}
              className="self-center text-[length:var(--text-admin-sm)] underline"
            >
              Effacer
            </Link>
          ) : null}
        </form>
      </AdminBloc>

      {/* Filtre par statut : de simples liens (composant serveur), combinés à `q` et `archives`.
          Les compteurs portent sur la vue courante, donc chaque lien donne exactement son nombre. */}
      <nav
        aria-label="Filtrer par statut"
        className="mb-[var(--space-admin-4)] flex flex-wrap gap-[var(--space-admin-2)]"
      >
        {FILTRES_STATUT.map((f) => (
          <Link
            key={f}
            href={adresseListe(hrefListe, { q: recherche, archives: voirArchives, statut: f })}
            aria-current={f === filtre ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] px-[var(--space-admin-4)] text-[length:var(--text-admin-sm)] ${
              f === filtre
                ? "bg-[color:var(--color-admin-fg)] font-semibold text-[color:var(--color-admin-paper)]"
                : "underline"
            }`}
          >
            {`${LIBELLE_FILTRE[f]} (${parFiltre[f]})`}
          </Link>
        ))}
      </nav>

      {messageRetour !== null ? (
        <p role="status" data-message-retour className="mb-[var(--space-admin-4)] font-semibold">
          {messageRetour}
        </p>
      ) : null}

      {recherche !== "" &&
      !(voirArchives && partage.lectureImpossible) &&
      (vue.length === 0 || clients.length > 0) ? (
        <p className="mb-[var(--space-admin-4)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          {vue.length === 0
            ? `${voirArchives ? "Aucune fiche archivée" : "Aucune fiche active"} ne correspond à « ${recherche} »${
                !voirArchives && archiveesDuFiltre > 0
                  ? ` ; ${archiveesDuFiltre} fiche${archiveesDuFiltre > 1 ? "s archivées correspondent" : " archivée correspond"}`
                  : ""
              }. Vérifiez l'orthographe avant d'en créer un nouveau : un doublon coûte plus cher qu'une recherche ratée.`
            : `${clients.length} résultat${clients.length > 1 ? "s" : ""} pour « ${recherche} ».`}
          {vue.length === 0 && !voirArchives && archiveesDuFiltre > 0 ? (
            <>
              {" "}
              <Link
                href={adresseListe(hrefListe, { q: recherche, archives: true, statut: filtre })}
                className="inline-flex min-h-11 items-center underline"
              >
                Voir les archivées
              </Link>
            </>
          ) : null}
        </p>
      ) : null}

      {partage.lectureImpossible ? (
        <p className="mb-[var(--space-admin-4)] text-[length:var(--text-admin-sm)]">
          {`Archives : ${TEXTE_LECTURE_IMPOSSIBLE} pour le moment. `}
          {voirArchives ? (
            <Link
              href={adresseListe(hrefListe, { q: recherche, statut: filtre })}
              className="inline-flex min-h-11 items-center underline"
            >
              Revenir aux clients
            </Link>
          ) : null}
        </p>
      ) : voirArchives ? (
        <p className="mb-[var(--space-admin-4)] text-[length:var(--text-admin-sm)]">
          {`Fiches archivées (${clients.length}). `}
          <Link
            href={adresseListe(hrefListe, { q: recherche, statut: filtre })}
            className="inline-flex min-h-11 items-center underline"
          >
            Revenir aux clients
          </Link>
        </p>
      ) : partage.archivees.length > 0 ? (
        <p className="mb-[var(--space-admin-4)] text-[length:var(--text-admin-sm)]">
          <Link
            href={adresseListe(hrefListe, { q: recherche, archives: true, statut: filtre })}
            className="inline-flex min-h-11 items-center underline"
          >
            {`Voir les archivées (${archiveesDuFiltre})`}
          </Link>
        </p>
      ) : null}

      <div className="mb-[var(--space-admin-6)] grid grid-cols-1 gap-[var(--space-admin-5)] sm:grid-cols-4">
        <AdminStatCard
          label={
            voirArchives
              ? recherche === ""
                ? `Total (hors archivées)${suffixeFiltre}`
                : `Résultats (hors archivées)${suffixeFiltre}`
              : recherche === ""
                ? `Total${suffixeFiltre}`
                : `Résultats${suffixeFiltre}`
          }
          value={compte.length}
          icon={Hash}
        />
        <AdminStatCard
          label={voirArchives ? "Prospects sans devis (hors archivées)" : "Prospects sans devis"}
          value={prospects}
          icon={Users}
        />
        <AdminStatCard
          label={voirArchives ? "Devis envoyés (hors archivées)" : "Devis envoyés"}
          value={devisEnvoyes}
          tone="warning"
          icon={FileText}
        />
        <AdminStatCard
          label={voirArchives ? "Clients actifs (hors archivées)" : "Clients actifs"}
          value={actifs}
          tone="success"
          icon={CheckCircle2}
        />
      </div>

      {/* Note : création d'un client via createClientAction (src/server/actions/qualiopi/clients.ts).
          L'IDCC (déclencheur du barème OPCO par dossier) et la taille sont éditables par ligne
          via ClientBrancheForm → updateClientAction ; la saisie complète (enveloppe, adhérent,
          offre Mobilités, versement volontaire) est dans le bloc « Branche et OPCO » de la fiche. */}
      {voirArchives && vue.length === 0 && !partage.lectureImpossible ? (
        <AdminEmptyState
          title={recherche === "" ? "Aucune fiche archivée" : "Aucune fiche archivée ne correspond"}
        />
      ) : vue.length > 0 && clients.length === 0 ? (
        <p className="text-[length:var(--text-admin-sm)]">
          {`Aucune fiche dans cette vue (${LIBELLE_FILTRE[filtre]}). Choisissez un autre filtre ci-dessus.`}
        </p>
      ) : vue.length === 0 && tous.length > 0 ? null : vue.length === 0 ? (
        <AdminEmptyState
          title="Aucun client enregistré"
          description="Un client est nécessaire avant de créer une session ou d'émettre un devis."
          primaryAction={
            <AdminButton href={`/${locale}/${adminPrefix}/qualiopi/clients/new`}>
              + Nouveau client
            </AdminButton>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)]">
          <table className="w-full border-collapse bg-[color:var(--color-admin-paper)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]">
            <thead className="border-b border-[color:var(--color-admin-border)]">
              <tr>
                <th className={headCls}>Client</th>
                <th className={headCls}>Type</th>
                <th className={headCls}>Identifiants</th>
                <th className={headCls}>Taille</th>
                <th className={headCls}>OPCO inféré</th>
                <th className={headCls}>Statut</th>
                <th className={headCls}>Branche</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((client) => (
                <tr
                  key={client.id}
                  className="border-b border-[color:var(--color-admin-border)] last:border-0"
                >
                  <td className={cellCls}>
                    <span className="font-mono text-[length:var(--text-admin-xs)]">
                      {client.numero}
                    </span>{" "}
                    {/* Le nom ouvre la fiche 360° (vue d'ensemble : sessions,
                        devis, factures, encours). L'édition garde son accès
                        PROPRE juste à côté — la retirer referait de
                        `[id]/edit` du code que rien n'appelle. */}
                    <Link
                      href={`/${locale}/${adminPrefix}/qualiopi/clients/${client.id}`}
                      className="font-medium text-[color:var(--color-admin-accent)] underline-offset-2 hover:underline"
                    >
                      {client.raisonSociale}
                    </Link>{" "}
                    <Link
                      href={`/${locale}/${adminPrefix}/qualiopi/clients/${client.id}/edit`}
                      className="admin-button-ghost"
                      aria-label={`Modifier ${client.raisonSociale}`}
                    >
                      Éditer
                    </Link>
                    {estSuperAdmin ? (
                      <>
                        {" "}
                        {/* Même adresse que le lien d'ouverture de la fiche (SuppressionManuelle) :
                            l'écran de confirmation à double validation reste celui de la fiche. */}
                        <Link
                          href={`/${locale}/${adminPrefix}/qualiopi/clients/${client.id}?supprimer=client#suppression-client`}
                          className="admin-button-ghost"
                          aria-label={`Supprimer ${client.raisonSociale} (écran de confirmation)`}
                        >
                          Supprimer
                        </Link>
                      </>
                    ) : null}
                    {client.contactEmail ? (
                      <div className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                        {client.contactEmail}
                      </div>
                    ) : (
                      // ⚠️ Dit ici, où l'admin peut agir : sans adresse de
                      // contact, le devis part sans lien de signature.
                      <div className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-warning)]">
                        Aucun e-mail de contact
                      </div>
                    )}
                  </td>
                  <td className={cellCls}>
                    {client.type === "particulier" ? "Particulier" : "Entreprise"}
                  </td>
                  <td className={cellCls}>
                    <dl className="space-y-1 text-[length:var(--text-admin-xs)]">
                      <div>
                        <dt className="inline text-[color:var(--color-admin-fg-muted)]">SIRET </dt>
                        <dd className="inline font-mono">{client.siret ?? "—"}</dd>
                      </div>
                      <div>
                        <dt className="inline text-[color:var(--color-admin-fg-muted)]">NAF </dt>
                        <dd className="inline">{client.nafCode ?? "—"}</dd>
                      </div>
                      <div>
                        <dt className="inline text-[color:var(--color-admin-fg-muted)]">IDCC </dt>
                        <dd className="inline font-mono">{client.idcc ?? "—"}</dd>
                      </div>
                    </dl>
                  </td>
                  <td className={cellCls}>
                    {client.taille ? (
                      (TAILLE_LABELS[client.taille] ?? client.taille)
                    ) : (
                      <em className="text-[color:var(--color-admin-fg-muted)] not-italic">—</em>
                    )}
                  </td>
                  <td className={cellCls}>
                    {referenceOpcoDuClient(client) !== null ? (
                      nomOpcoDuClient(client)
                    ) : (
                      <em className="text-[color:var(--color-admin-fg-muted)] not-italic">
                        À déterminer
                      </em>
                    )}
                  </td>
                  <td className={cellCls}>
                    <AdminBadge plein tone={TON_STATUT[client.statut] ?? "neutral"}>
                      {STATUT_LABELS[client.statut] ?? client.statut}
                    </AdminBadge>
                  </td>
                  <td className={cellCls}>
                    <ClientBrancheForm
                      id={client.id}
                      idcc={client.idcc}
                      taille={client.taille}
                      suggestion={suggererOpco(client)}
                      opco={client.opco}
                      effectif={client.effectif}
                      estParticulier={client.type === "particulier"}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminPageShell>
  );
}
