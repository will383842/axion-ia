/**
 * Admin — fiches collaborateurs (pages publiques de l'équipe) : liste, filtres, interrupteur carte.
 * Réservé aux administrateurs. Server Component, force-dynamic, noindex.
 */
import { compterCollaborateursAValider } from "@/server/admin/collaborateurs-nav-counts";
import type { Metadata } from "next";
import Link from "next/link";

import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminButton } from "@/components/admin/ui/AdminButton";
import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { PointCarteSwitch } from "@/components/admin/collaborateurs/PointCarteSwitch";
import { EtatInterrupteursEquipe } from "@/components/admin/collaborateurs/EtatInterrupteursEquipe";
import { ReglagePagesExemple } from "@/components/admin/collaborateurs/ReglagePagesExemple";
import { compterPostsARetirer } from "@/server/equipe/posts/lecture";
import { CLES_EQUIPE } from "@/server/equipe/interrupteurs";
import {
  InvitationsQuestionnaire,
  type LigneInvitation,
} from "@/components/admin/collaborateurs/InvitationsQuestionnaire";
import { gardeLectureEchanges } from "@/features/dossier-client/acces";
import { prisma } from "@/lib/prisma";
import { lireSimilarites } from "@/server/equipe/textes/similarites";
import {
  TEAM_CATEGORIES,
  TEAM_STATUSES,
  estCategorieEquipe,
  estStatutEquipe,
  evaluerCompletude,
} from "@/lib/equipe/donnees";
import { formatJourIsoParis } from "@/lib/format-date-fr";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Collaborateurs | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string }>;
  searchParams: Promise<{
    categorie?: string;
    statut?: string;
    exemple?: string;
    exemple_erreur?: string;
  }>;
}

const LIBELLE_STATUT: Record<string, string> = {
  brouillon: "Brouillon",
  a_valider: "À valider",
  en_apercu: "Aperçu chez la personne",
  en_preparation: "Préparée par les agents",
  publie: "Publié",
  retire: "Retiré",
};

export default async function CollaborateursPage({ params, searchParams }: PageProps) {
  const { locale, adminPrefix } = await params;
  const login = `/${locale}/${adminPrefix}/login`;
  const acces = await gardeLectureEchanges(
    login,
    () => "Les fiches collaborateurs sont réservées aux administrateurs.",
  );
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }
  const sp = await searchParams;
  const categorie = estCategorieEquipe(sp.categorie) ? sp.categorie : undefined;
  const statut = estStatutEquipe(sp.statut) ? sp.statut : undefined;
  const base = `/${locale}/${adminPrefix}/collaborateurs`;

  let membres: Awaited<ReturnType<typeof lire>> | null = null;
  let aValider = 0;
  const postsARetirer = await compterPostsARetirer();
  let invitations: LigneInvitation[] = [];
  try {
    membres = await lire(categorie, statut);
    aValider = await compterCollaborateursAValider();
  } catch {
    membres = null; // table absente (migration en attente) : dit plus bas.
  }
  try {
    invitations = await lireInvitations();
  } catch {
    invitations = []; // colonnes d'invitation pas encore migrées : la liste des fiches reste lisible.
  }

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Collaborateurs"
        description="Fiches publiques de l'équipe. Une fiche ne se publie qu'avec l'accord de la personne."
        actions={
          <>
            <AdminButton href={`${base}/demandes`}>Demandes des pages</AdminButton>
            <AdminButton href={`${base}/fondateur`}>Page fondateur</AdminButton>
            <AdminButton href={`${base}/nouveau`}>Nouvelle fiche</AdminButton>
          </>
        }
      />
      <details data-encadre="etat-fonctions" className="mb-4">
        <summary className="cursor-pointer font-medium">
          État des fonctions des pages des collaborateurs
        </summary>
        <p className="my-2">
          Cet état est en lecture seule : rien ne se change depuis ici. Les fonctions
          s&apos;allument et s&apos;éteignent depuis l&apos;écran « Interrupteurs » de la console
          des apporteurs (super administrateur), ou par la commande du pilote.
        </p>
        <EtatInterrupteursEquipe cles={Object.values(CLES_EQUIPE)} />
      </details>
      <ReglagePagesExemple
        peutEcrire={acces.role === "super_admin"}
        retour={base}
        enregistre={sp.exemple === "ok"}
        erreur={sp.exemple_erreur}
      />
      <InvitationsQuestionnaire
        categories={TEAM_CATEGORIES.map((c) => ({ slug: c.slug, libelle: c.singulier }))}
        invitations={invitations}
      />
      <p className="mb-4">
        <Link className="underline" href={`${base}/a-valider`}>
          À valider : <strong>{aValider}</strong>
        </Link>
      </p>
      <p className="mb-4">
        <Link className="underline" href={`${base}/types`} data-lien-types>
          Types de collaborateur et leurs hubs
        </Link>
      </p>
      {postsARetirer > 0 ? (
        <p className="mb-4" data-pastille="posts-a-retirer">
          <AdminBadge tone="warning">Posts à retirer : {postsARetirer}</AdminBadge>
        </p>
      ) : null}
      <form method="get" className="mb-4 flex flex-wrap gap-3">
        <select name="categorie" defaultValue={categorie ?? ""} aria-label="Catégorie">
          <option value="">Toutes les catégories</option>
          {TEAM_CATEGORIES.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.pluriel}
            </option>
          ))}
        </select>
        <select name="statut" defaultValue={statut ?? ""} aria-label="Statut">
          <option value="">Tous les statuts</option>
          {TEAM_STATUSES.map((s) => (
            <option key={s} value={s}>
              {LIBELLE_STATUT[s]}
            </option>
          ))}
        </select>
        <AdminButton type="submit" variant="secondary">
          Filtrer
        </AdminButton>
      </form>
      {membres === null ? (
        <p>Indisponible (migration en attente ?).</p>
      ) : membres.length === 0 ? (
        <p>Aucune fiche pour ces filtres.</p>
      ) : (
        <table className="w-full text-left">
          <thead>
            <tr>
              <th>Prénom</th>
              <th>Catégorie</th>
              <th>Lieu</th>
              <th>Statut</th>
              <th>Indexation</th>
              <th>Carte</th>
              <th>Publiée le</th>
            </tr>
          </thead>
          <tbody>
            {membres.map((m) => {
              const idx = evaluerCompletude({
                ...m,
                photoConsentAt: m.photoConsentAt,
              });
              return (
                <tr key={m.id}>
                  <td>
                    <Link className="underline" href={`${base}/${m.id}`}>
                      {m.firstName}
                    </Link>
                  </td>
                  <td>
                    {TEAM_CATEGORIES.find((c) => c.slug === m.category)?.singulier ?? m.category}
                  </td>
                  <td>{m.locationLabel ?? "—"}</td>
                  <td>
                    <AdminBadge tone={m.status === "publie" ? "success" : "neutral"}>
                      {LIBELLE_STATUT[m.status] ?? m.status}
                    </AdminBadge>
                  </td>
                  <td>
                    <span title={idx.manque.join(" ; ")}>
                      <AdminBadge tone={idx.complete ? "success" : "warning"}>
                        {idx.complete ? "Complète" : "À compléter"}
                      </AdminBadge>
                    </span>
                  </td>
                  <td>
                    <PointCarteSwitch
                      id={m.id}
                      actif={m.showOnMap}
                      possible={m.latitude !== null}
                      version={m.updatedAt.toISOString()}
                    />
                  </td>
                  <td>{m.publishedAt ? formatJourIsoParis(m.publishedAt) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </AdminPageShell>
  );
}

async function lire(categorie: string | undefined, statut: string | undefined) {
  const lignes = await prisma.teamMember.findMany({
    where: { ...(categorie ? { category: categorie } : {}), ...(statut ? { status: statut } : {}) },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    take: 500,
    select: {
      id: true,
      firstName: true,
      category: true,
      status: true,
      locationLabel: true,
      showOnMap: true,
      latitude: true,
      publishedAt: true,
      updatedAt: true,
      questionnaireVersion: true,
      photoKind: true,
      photoConsentAt: true,
      photoUrl256: true,
      bioMd: true,
      skills: true,
      languages: true,
      categoryAnswers: true,
      linkedinUrl: true,
      linkedinConsentAt: true,
      websiteUrl: true,
    },
  });
  // [DUP-1b] Une requête de plus pour toute la liste ; carte vide si `equipe.anti_doublon` est éteint.
  const similarites = await lireSimilarites(lignes.map((l) => l.id));
  return lignes.map((l) => ({ ...l, similariteMax: similarites.get(l.id) ?? null }));
}

const JOUR = (d: Date) => formatJourIsoParis(d);

async function lireInvitations(): Promise<LigneInvitation[]> {
  const lignes = await prisma.teamQuestionnaireInvite.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      category: true,
      firstName: true,
      createdAt: true,
      expiresAt: true,
      firstOpenedAt: true,
      usedAt: true,
      revokedAt: true,
      contactEmailEnc: true,
    },
  });
  const maintenant = Date.now();
  return lignes.map((l) => {
    const statut: LigneInvitation["statut"] = l.usedAt
      ? "remplie"
      : l.revokedAt
        ? "revoquee"
        : l.expiresAt.getTime() <= maintenant
          ? "expiree"
          : l.firstOpenedAt
            ? "ouverte"
            : "envoyee";
    return {
      id: l.id,
      categorieLibelle: TEAM_CATEGORIES.find((c) => c.slug === l.category)?.singulier ?? l.category,
      prenom: l.firstName,
      statut,
      creeLe: JOUR(l.createdAt),
      expireLe: JOUR(l.expiresAt),
      active: statut === "envoyee" || statut === "ouverte",
      renvoyable: statut !== "remplie" && l.contactEmailEnc !== null,
    };
  });
}
