/** Admin — modifier une fiche collaborateur, publier ou dépublier, lire le journal. */
import { libelleJournalCollaborateur } from "@/server/equipe/libelles-journal";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { CollaborateurForm } from "@/components/admin/collaborateurs/CollaborateurForm";
import { categoriesEquipeValides } from "@/server/equipe/types/categories-ouvertes";
import { chargerTextesConsole } from "@/components/admin/collaborateurs/textes-de-la-page-donnees";
import { lireSimilarites } from "@/server/equipe/textes/similarites";
import { ficheInitiale } from "@/components/admin/collaborateurs/fiche-initiale";
import { gardeLectureEchanges } from "@/features/dossier-client/acces";
import { ExamenPage } from "@/components/admin/collaborateurs/ExamenPage";
import { lireExamenConsole } from "@/components/admin/collaborateurs/examen-donnees";
import { VisibleParGoogle } from "@/components/admin/collaborateurs/VisibleParGoogle";
import { visibiliteDe } from "@/components/admin/collaborateurs/visibilite-de";
import { ChiffresPage } from "@/components/admin/collaborateurs/ChiffresPage";
import { prisma } from "@/lib/prisma";
import { photoBloquePublication } from "@/features/apporteurs-reseau/page-equipe-regles";
import { idSchema } from "@/lib/equipe/console/schemas";
import { InformationDemandes } from "@/components/admin/collaborateurs/InformationDemandes";
import { lireControle } from "@/lib/equipe/controle-publication-lecture";
import { PostsReseaux } from "@/components/admin/collaborateurs/PostsReseaux";
import { lirePostsDeLaFiche } from "@/server/equipe/posts/lecture";
import { lireInformation } from "@/server/equipe/demandes/reglages";
import { formatDateFr } from "@/lib/format-date-fr";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Fiche collaborateur | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

export default async function CollaborateurPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string; id: string }>;
  searchParams: Promise<{ information?: string; examen?: string }>;
}) {
  const { locale, adminPrefix, id } = await params;
  const { information: issueInformation, examen: resultatExamen } = await searchParams;
  const login = `/${locale}/${adminPrefix}/login`;
  const acces = await gardeLectureEchanges(
    login,
    () => "Les fiches collaborateurs sont réservées aux administrateurs.",
  );
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }
  if (!idSchema.safeParse(id).success) notFound();
  const m = await prisma.teamMember.findUnique({ where: { id } });
  if (!m) notFound();
  const journal = await prisma.teamMemberEvent.findMany({
    where: { memberId: m.id },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, action: true, actor: true, createdAt: true },
  });
  const information = await lireInformation(m.id);
  const controle = m.status === "publie" ? await lireControle(m.id) : null;
  const posts = await lirePostsDeLaFiche(m.id);
  const similarite = (await lireSimilarites([m.id])).get(m.id) ?? null;
  const initial = ficheInitiale(m, similarite);
  const examen = m.status !== "publie" ? await lireExamenConsole(m) : null;
  // Fiche v2 : textes section par section ; leur « Historique » remplace le « Journal » (CON-1b).
  const textes = m.questionnaireVersion === "v2" ? await chargerTextesConsole(m) : undefined;
  return (
    <AdminPageShell width="wide">
      <AdminPageHeader title={`Fiche : ${m.firstName}`} description={`Statut : ${m.status}`} />
      {examen ? (
        <ExamenPage
          memberId={m.id}
          retour={`/${locale}/${adminPrefix}/collaborateurs/${m.id}`}
          etat={examen.etat}
          examen={examen.examen}
          raisons={examen.raisons}
          resultat={resultatExamen}
          photo={
            photoBloquePublication(m) && (m.photoKind === "reelle" || m.photoEtat === "a_refaire")
              ? { aRefaire: m.photoEtat === "a_refaire", surAValider: false }
              : undefined
          }
        />
      ) : null}
      {m.status !== "publie" ? <VisibleParGoogle visibilite={visibiliteDe(m)} /> : null}
      {m.status === "publie" ? (
        <p className="mt-2 text-sm" data-testid="controle-page-publique">
          {controle}
        </p>
      ) : null}
      <CollaborateurForm
        key={initial.version}
        initial={initial}
        textes={textes}
        categories={await categoriesEquipeValides()}
      />
      <InformationDemandes
        memberId={m.id}
        locale={locale}
        adminPrefix={adminPrefix}
        etat={information}
        issue={issueInformation}
      />
      <PostsReseaux
        memberId={m.id}
        locale={locale}
        adminPrefix={adminPrefix}
        enLigne={m.status === "publie"}
        lignes={posts}
      />
      <ChiffresPage memberId={m.id} slug={m.slug} publiee={m.status === "publie"} />
      {textes ? null : (
        <section className="mt-8" aria-label="Journal">
          <h2 className="text-lg font-semibold">Journal</h2>
          <ul className="mt-2 space-y-1">
            {journal.map((e) => (
              <li key={e.id}>
                {formatDateFr(e.createdAt)} · {libelleJournalCollaborateur(e.action)} · {e.actor}
              </li>
            ))}
          </ul>
        </section>
      )}
    </AdminPageShell>
  );
}
