// Aperçu RÉEL de la page d'un collaborateur, dans la console (CON-1c) : la fiche telle qu'elle sera publiée, avec
// ses textes en vigueur. Route admin protégée, jamais indexable ; ouverte dans un nouvel onglet (le site refuse
// l'affichage en cadre). Les boutons d'amélioration sont ceux de RED-3 (`EtatAmelioration`), pas une copie.
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { EtatAmelioration } from "@/components/admin/collaborateurs/EtatAmelioration";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { FicheAvecPalette } from "@/components/equipe/FicheAvecPalette";
import { ProfilCollaborateur } from "@/components/equipe/ProfilCollaborateur";
import { ficheApercuDepuisMembre } from "@/features/apporteurs-reseau/page-equipe-apercu";
import { gardeLectureEchanges } from "@/features/dossier-client/acces";
import { idSchema } from "@/lib/equipe/console/schemas";
import type { MembrePublic } from "@/lib/equipe/depuis-membre";
import { paletteDe } from "@/lib/equipe/palette";
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { lireEtatAmelioration } from "@/server/equipe/textes/demander";
import { lireTextesEnVigueur, lireToutesVersions } from "@/server/equipe/textes/lecture";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Aperçu de la page | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

const CHAMPS = {
  id: true,
  slug: true,
  category: true,
  firstName: true,
  organizationName: true,
  jobTitle: true,
  headline: true,
  bioMd: true,
  skills: true,
  languages: true,
  categoryAnswers: true,
  questionnaireVersion: true,
  linkedinUrl: true,
  websiteUrl: true,
  citySlug: true,
  afficherVille: true,
  departmentCode: true,
  locationLabel: true,
  latitude: true,
  longitude: true,
  showOnMap: true,
  photoKind: true,
  photoUrl256: true,
  photoUrl1024: true,
  photoAlt: true,
  photoConsentAt: true,
  linkedinConsentAt: true,
  publishedAt: true,
  updatedAt: true,
} as const;

export default async function ApercuConsolePage({
  params,
}: {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string; id: string }>;
}) {
  const { locale, adminPrefix, id } = await params;
  const acces = await gardeLectureEchanges(
    `/${locale}/${adminPrefix}/login`,
    () => "Les fiches collaborateurs sont réservées aux administrateurs.",
  );
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }
  if (!idSchema.safeParse(id).success) notFound();
  const m = await prisma.teamMember.findUnique({ where: { id }, select: CHAMPS });
  if (!m) notFound();

  const [enVigueur, versions, etat, ameliorerEncoreActif] = await Promise.all([
    lireTextesEnVigueur(m.id).catch(() => ({})),
    lireToutesVersions(m.id).catch(() => ({})),
    lireEtatAmelioration(m.id).catch((): Awaited<ReturnType<typeof lireEtatAmelioration>> => ({
      etat: "aucune",
      motif: null,
      demandeLe: null,
    })),
    interrupteurEquipeActif(CLES_EQUIPE.redactionAuto).catch(() => false),
  ]);
  const textes = Object.fromEntries(
    Object.entries(enVigueur).map(([q, t]) => [q, (t as { texte: string }).texte]),
  );
  // Une proposition par question : la plus récente (les versions arrivent du plus récent au plus ancien).
  const propositions = Object.entries(versions).flatMap(([section, lignes]) => {
    const l = lignes.find((x) => x.version === "amelioree" && x.statut === "proposition");
    return l ? [{ id: l.id, section, texte: l.texte }] : [];
  });
  const apercu = ficheApercuDepuisMembre(
    m as unknown as MembrePublic,
    textes,
    `/api/admin/equipe/photo/${m.id}`,
  );

  return (
    <div className="mx-auto w-full max-w-[1100px] space-y-4 px-4 py-4">
      <p role="status" className="bg-sand rounded-xl p-3 text-center font-bold">
        {"Aperçu de la page, tel qu'il sera publié. Cette page n'est pas publique."}
      </p>
      <EtatAmelioration
        memberId={m.id}
        retour={`/${locale}/${adminPrefix}/collaborateurs/${m.id}/apercu`}
        etat={etat.etat}
        motif={etat.motif}
        termineLe={etat.termineLe ?? etat.demandeLe}
        sectionsGardees={etat.sectionsGardees ?? 0}
        ameliorerEncoreActif={ameliorerEncoreActif}
        propositions={propositions}
      />
      {apercu ? (
        <div inert data-apercu-inert>
          <FicheAvecPalette palette={paletteDe(m.categoryAnswers)}>
            <ProfilCollaborateur fiche={apercu.fiche} contenu={apercu.contenu} indexable={false} />
          </FicheAvecPalette>
        </div>
      ) : (
        <p>{"La fiche n'est pas encore assez complète pour être affichée."}</p>
      )}
    </div>
  );
}
