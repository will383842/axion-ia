// Listing admin des candidatures EMPLOI, uniquement.
//
// 🔴 2026-09-23 — REFONTE (mesure prod) : cet écran fusionnait 164
// candidatures emploi (34 offres) avec les 12 candidatures « Apporteurs
// d'affaires », qui ont pourtant DÉJÀ leur propre onglet
// (`/contacts/commercial`, table `Submission`) — deux portes vers les mêmes
// lignes, avec deux vocabulaires de statut mélangés dans la vue « Toutes ».
// La fusion (`listCandidaturesUnifieesAction`) est retirée de CET écran ;
// elle reste utilisable ailleurs (voir son propre test). L'onglet « Monteur
// vidéo » — une offre sur 34 promue au rang d'onglet — est remplacé par un
// sélecteur qui liste TOUTES les offres ayant au moins une candidature.
//
// Les deux anciens paramètres `?view=memo` et `?view=monteur` restent
// compris : ils redirigent vers l'équivalent actuel plutôt que de casser un
// lien déjà partagé (favori, message Telegram, etc.).

import { ajouterCandidatFormateurAction } from "@/features/admin-job-applications/candidat-formateur-actions";
import { lireEtatsEntree } from "@/server/qualiopi/formateurs-independants/etats-entree";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardeRole } from "@/server/auth/garde-page";
import { peutOuvrirDossierCandidat } from "@/server/auth/habilitations";
import { prisma } from "@/lib/prisma";
import { listApplicationsAction } from "@/features/admin-job-applications/actions";
import { getOffresAvecCandidatures } from "@/features/admin-job-applications/reads";
import { VIDEO_EDITOR_OFFER_SLUG } from "@/lib/careers/video-editor-offer";
// 🔑 Résolution du rebase (2026-09-23) : `listCandidaturesUnifieesAction`,
//    `CandidatureUnifieeItem` et `getSourcesCandidatures` NE reviennent PAS.
//    Ils servaient la vue « Apporteurs d'affaires », retirée de cet écran parce
//    qu'elle montrait une seconde fois les 12 lignes de `/contacts/commercial`
//    et mêlait deux vocabulaires de statut. Le bandeau du dossier le plus
//    ancien, lui, s'ajoute.
import {
  listerDossiersEnSommeil,
  plusAncienJamaisRepondu,
} from "@/server/careers/dossiers-en-sommeil";
import {
  AGE_MIN_JOURS,
  critereEligibleActuel,
  estActive as reponseAutoActive,
} from "@/server/careers/reponse-poste-pourvu";
import { basculerReponsePostePourvuAction } from "@/features/admin-job-applications/reponse-poste-pourvu-actions";
import { marquerFavoriAction } from "@/features/admin-job-applications/favori-actions";
import { ApplicationsV2 } from "./_v2/ApplicationsV2";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function ApplicationsListPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const sp = await searchParams;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);
  // Même règle que `requireAdminRead()`, vérifiée AVANT tout appel de données.
  const acces = await gardeRole(`/fr/${adminPrefix}/login`, peutOuvrirDossierCandidat);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  }

  // Bookmark historique « Apporteurs d'affaires » (retiré 2026-09-23) : ses
  // lignes vivent dans `/contacts/commercial`, jamais ici.
  if (sp.view === "memo") {
    redirect(`/fr/${adminPrefix}/contacts/commercial`);
  }
  // Bookmark historique « Monteur vidéo » (retiré 2026-09-23, remplacé par le
  // sélecteur d'offre) : converti en filtre `offerId`, pour ne pas perdre un
  // lien déjà partagé. Offre introuvable (dépubliée depuis) → liste complète.
  if (sp.view === "monteur" && !sp.offerId) {
    const offre = await prisma.jobOffer.findUnique({
      where: { slug: VIDEO_EDITOR_OFFER_SLUG },
      select: { id: true },
    });
    redirect(
      offre
        ? `/fr/${adminPrefix}/contacts/candidatures?offerId=${offre.id}`
        : `/fr/${adminPrefix}/contacts/candidatures`,
    );
  }

  // Lot L0h — la vue du groupe « Formateurs freelance ». Interrupteur
  // `formateurs.menu_freelance` coupé : le paramètre est ignoré, comme avant.
  const entree = await lireEtatsEntree();
  const vueFormateurs = sp.view === "formateurs-freelance" && entree.menu_freelance;
  // Lot L0c-3 — « Ajouter un candidat formateur » : direction seulement.
  const roleSession = (session.user as { role?: string }).role ?? "";
  const ajoutCandidatFormateur =
    entree.ajout_console && (roleSession === "super_admin" || roleSession === "admin");
  const page = sp.page ? parseInt(sp.page, 10) : 1;
  const onlyAttention = sp.attention === "1";
  const recherche = sp.q?.trim() || undefined;

  const [r, offres] = await Promise.all([
    listApplicationsAction({
      offerId: sp.offerId,
      status: sp.status as never,
      // Toutes les offres, monteur vidéo comprise : l'ancienne exclusion
      // n'avait de sens que face à un onglet dédié, qui n'existe plus. Le
      // filtre par offre (sélecteur) remplace la distinction d'onglet.
      view: vueFormateurs ? "formateurs-freelance" : "all",
      onlyAttention,
      ...(sp.favoris === "1" ? { favorisSeulement: true } : {}),
      ...(recherche ? { search: recherche } : {}),
      page,
    }),
    // Alimente le sélecteur — indépendant de la page/du filtre courants : la
    // liste des offres proposées ne doit pas rétrécir quand on en choisit une.
    getOffresAvecCandidatures(),
  ]);

  // ── LE PLUS ANCIEN DOSSIER JAMAIS RÉPONDU — visible LÀ OÙ ON TRAVAILLE ────
  //
  // 🔴 `/pilotage` porte déjà ce chiffre, et c'est un écran que personne
  // n'ouvre : un dossier oublié depuis deux mois s'y perd au milieu d'une
  // médiane et d'un tableau par statut. La liste, elle, se recharge à chaque
  // filtre — c'est ici qu'on regarde en travaillant.
  //
  // Calculé seulement sur l'atterrissage NORMAL (première page, aucun filtre
  // actif) : c'est l'écran que tout le monde voit d'abord, et la requête
  // (bornée à 500 lignes) n'a pas de raison de tourner sur chaque page filtrée
  // qu'on visite ensuite.
  //
  // 🔑 Le test `view === "all"` a disparu au rebase du 2026-09-23, et ce n'est
  //    pas une perte : depuis la PR 1148 cet écran n'a plus de vues du tout — les
  //    onglets « Monteur vidéo » et « Apporteurs d'affaires » ont cédé la place
  //    à un sélecteur d'offre. Il n'y a donc plus qu'un atterrissage possible,
  //    et c'est celui-ci.
  const alerteRepos =
    page === 1 && !sp.offerId && !recherche && !onlyAttention && sp.favoris !== "1";
  const plusAncien = alerteRepos
    ? plusAncienJamaisRepondu(
        (
          await listerDossiersEnSommeil(
            new Date(),
            (session.user as { role?: string }).role ?? null,
          )
        ).dossiers,
      )
    : null;

  // Réponse automatique « poste pourvu » (Will, 2026-09-28) : son état et ce
  // qu'elle a devant elle, affichés là où on regarde les candidatures.
  const [autoActive, autoEnAttente] = await Promise.all([
    reponseAutoActive(),
    critereEligibleActuel(new Date())
      .then((where) => prisma.jobApplication.count({ where }))
      .catch(() => 0),
  ]);

  return (
    <ApplicationsV2
      reponseAuto={{
        active: autoActive,
        enAttente: autoEnAttente,
        ageMinJours: AGE_MIN_JOURS,
        basculer: basculerReponsePostePourvuAction,
      }}
      adminPrefix={adminPrefix}
      marquerFavori={marquerFavoriAction}
      vueFormateursFreelance={vueFormateurs}
      ajoutCandidatFormateur={ajoutCandidatFormateur ? ajouterCandidatFormateurAction : null}
      searchParams={sp}
      offres={offres}
      items={r.items}
      total={r.total}
      page={r.page}
      totalPages={r.totalPages}
      balayageTronque={r.balayageTronque ?? false}
      plusAncienJamaisRepondu={
        plusAncien
          ? {
              id: plusAncien.id,
              offerTitleSnap: plusAncien.offerTitleSnap,
              jours: plusAncien.jours,
            }
          : null
      }
    />
  );
}
