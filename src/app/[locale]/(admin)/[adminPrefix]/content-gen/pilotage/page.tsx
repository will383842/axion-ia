/**
 * Console — « Visibilité » (ex-« Pilotage SEO & IA », P8). 7 onglets ; lecture seule, sauf l'onglet « Équipe »
 * (actions réservées aux admins). Cible aussi des anciennes adresses `analytics`, `keyword-tracking` et
 * `keyword-strategy` (redirections 308). Server Component, force-dynamic, noindex.
 * Éteint sauf `CONTENT_PILOTAGE_SEO=true`.
 */

import { lireQuotaGoogle, QUOTA_GOOGLE_PAR_JOUR } from "@/server/content-gen/indexing/quota-google";
import {
  articlesVilleActif,
  chargerArticlesVille,
} from "@/server/seo-pilotage/articles-ville/releve";
import { majArticlesActive } from "@/server/content-gen/quality/file-maj-articles";
import { communesDuSite } from "@/server/seo-pilotage/explorees/communes";
import { chargerEssai } from "@/server/seo-pilotage/explorees/lecture";
import { chargerExplorees, exploreesActif } from "@/server/seo-pilotage/explorees/releve";
import { redirectionsSeoActives } from "@/lib/seo/redirections-regles";
import type { Metadata } from "next";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import {
  chargerAujourdhui,
  chargerCalendrierGoogle,
  chargerPagesTemoins,
  chargerResultatsEnrichis,
  chargerEnrichisInspection,
  chargerDecisionsSeo,
  chargerIaBing,
  chargerClarity,
  chargerProspectsObjectifs,
  chargerRequeteProspect,
  chargerOpportunitesValeur,
  chargerObjectifs,
  chargerMajArticlesAValider,
  chargerIndexationSeo,
  chargerAmeliorationsSeo,
  chargerMotifsSeo,
  chargerCorrectionsIndexation,
  chargerPilotageSeo,
  chargerSitemapsSeo,
} from "@/server/actions/content-gen/pilotage";
import { chargerProspects } from "@/server/actions/content-gen/prospects";
import { env } from "@/env";
import { bingWmtGetUserSites, etatVerificationBing } from "@/lib/seo/bing-verification";
import { gardePage } from "@/server/auth/garde-page";
import { prisma } from "@/lib/prisma";
import { CLE_ETATS_ALERTES, lireEtatsSur } from "@/server/seo-pilotage/alertes/etat";
import {
  CLE_ETALONNAGE_MARQUE_LECTURE,
  libelleMarque,
} from "@/server/seo-pilotage/opportunites/marque-affichage";
import { lireDepenses, lireJournalEquipe } from "@/server/seo-pilotage/lecture-unique/depenses";
import { lirePsiBureau, lireReleveSondes } from "@/server/seo-pilotage/lecture-unique/sondes";
import { lireInventaire } from "@/server/seo-pilotage/lecture-unique/inventaire";
import {
  CLE_CONFIG_SOUS_DOMAINES,
  lireReleveSousDomaines,
} from "@/server/seo-pilotage/hote/sous-domaines";
import { compterActualitesAnciennes } from "@/server/seo-pilotage/lecture-unique/actualites-anciennes";
import { chargerEnvoisBing } from "@/server/seo-pilotage/lecture-unique/envois-bing";
import { lireVueRobots } from "@/server/seo-pilotage/lecture-unique/exploration-robots";
import { lireVueRobots404 } from "@/server/seo-pilotage/lecture-unique/robots-404";
import { lireNotesParPage } from "@/server/seo-pilotage/citabilite/tache";
import { lireSortiesPlan } from "@/server/seo-pilotage/lecture-unique/sorties-plan";
import { lireControlesCi } from "@/server/seo-pilotage/ci-releve/lecture";
import { lireAnalytiqueHoraire } from "@/server/seo-pilotage/lecture-unique/analytique-horaire";
import { lirePlansDuSite } from "@/server/seo-pilotage/lecture-unique/plans-du-site";
import { resoudreOnglet } from "./_v2/onglets";
import { lireImagesVideos } from "@/server/seo-pilotage/images-videos/lecture";
import { lireJournalControles } from "@/server/seo-pilotage/controles-mise-en-ligne/lecture";
import { chargerInterrupteurs } from "@/server/seo-pilotage/interrupteurs/releve";
import { controleImagesAffiche } from "./_v2/ControleImages";
import { lireInstantane } from "@/server/seo-pilotage/images/tache";
import { lireInstantanePlans } from "@/server/seo-pilotage/images/plans-images";
import { PilotageV2 } from "./_v2/PilotageV2";
import type { VerificationMoteur } from "./_v2/VerificationsMoteurs";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Visibilité | Axion-IA.com",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string }>;
  searchParams: Promise<{ onglet?: string; type?: string; resultat?: string; releve?: string }>;
}

/** Google : balise posée (réglage). Bing : vérification lue par l'API (`GetUserSites`). */
async function lireVerifications(): Promise<ReadonlyArray<VerificationMoteur>> {
  const bing = etatVerificationBing(await bingWmtGetUserSites(), env.NEXT_PUBLIC_SITE_URL);
  return [
    {
      nom: "Google",
      ok: Boolean(env.GOOGLE_SITE_VERIFICATION),
      detail: env.GOOGLE_SITE_VERIFICATION
        ? "Balise de vérification posée : à confirmer dans la Search Console."
        : "Balise de vérification absente (variable GOOGLE_SITE_VERIFICATION).",
      lien: "https://search.google.com/search-console?resource_id=sc-domain%3Aaxion-ia.com",
    },
    {
      nom: "Bing",
      ...bing,
      lien: "https://www.bing.com/webmasters/home",
    },
    {
      nom: "Pinterest",
      ok: true,
      detail: "Balise de vérification posée en dur dans le site (aucune variable).",
      lien: "https://www.pinterest.com/axion_ia/",
    },
  ];
}

/** Alertes envoyées et leur état ; `null` = illisible (jamais un faux « aucune »). */
async function lireAlertesSeo() {
  try {
    const ligne = await prisma.contentGenConfig.findUnique({ where: { key: CLE_ETATS_ALERTES } });
    const etats = lireEtatsSur(ligne?.value ?? null);
    if (!etats) return null;
    return (
      Object.entries(etats.alertes)
        .map(([cle, e]) => ({
          cle,
          titre: e.titre ?? cle,
          etat: e.etat,
          renvois: e.renvois,
          derniereLe: e.derniereLe,
          ...(e.quoi ? { quoi: e.quoi } : {}),
          ...(e.action ? { action: e.action } : {}),
          ...(e.closeeLe ? { closeeLe: e.closeeLe } : {}),
        }))
        // Les alertes encore ouvertes d'abord, puis les closes ; dans chaque groupe, les plus récentes.
        .sort(
          (a, b) =>
            Number(Boolean(a.closeeLe)) - Number(Boolean(b.closeeLe)) ||
            b.derniereLe.localeCompare(a.derniereLe),
        )
        .slice(0, 30)
    );
  } catch {
    return null;
  }
}

export default async function PilotageSeoPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const sp = await searchParams;
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}/content-gen`} />;
  }
  // La garde d'écran ouvre aussi à d'autres rôles d'écriture : l'action, elle, est réservée à
  // super_admin, admin et editor. On refuse proprement au lieu de laisser planter la page.
  if (!["super_admin", "admin", "editor"].includes(acces.role)) {
    return (
      <AccesRefuse
        motif="Cet écran est réservé aux administrateurs et aux éditeurs."
        retourHref={`/fr/${adminPrefix}/content-gen`}
      />
    );
  }
  // Ancien ou nouvel onglet : un seul onglet à ouvrir (cf. `ANCIENS_ONGLETS`).
  const ouvert = resoudreOnglet(sp.onglet);
  const modele = await chargerPilotageSeo({ type: ouvert === "google" ? sp.type : undefined });
  const decisions =
    ouvert === "equipe" && modele.etat === "actif" ? await chargerDecisionsSeo() : null;
  const majArticles =
    ouvert === "equipe" && modele.etat === "actif" ? await chargerMajArticlesAValider() : null;
  const indexation =
    ouvert === "google" && modele.etat === "actif" ? await chargerIndexationSeo() : null;
  const ameliorations =
    ouvert === "google" && modele.etat === "actif"
      ? await chargerAmeliorationsSeo().catch(() => null)
      : undefined;
  const quotaOffres =
    ouvert === "google" && modele.etat === "actif"
      ? {
          envoyees: await lireQuotaGoogle(),
          quota: QUOTA_GOOGLE_PAR_JOUR,
          allume: process.env.GOOGLE_INDEXING_API_ENABLED === "true",
        }
      : null;
  const calendrier =
    ouvert === "google" && modele.etat === "actif"
      ? await chargerCalendrierGoogle().catch(() => null)
      : null;
  // P-mesure-2 : bloc éteint (`undefined`) sans l'interrupteur d'archive.
  const apparences =
    ouvert === "google" &&
    modele.etat === "actif" &&
    process.env["GSC_APPARENCES_ARCHIVE_ENABLED"] === "true"
      ? await chargerResultatsEnrichis().catch(() => null)
      : undefined;
  // P-images-2 : bloc éteint (`undefined`) sans `SEO_ECRAN_IMAGES_ENABLED`.
  const controleImages =
    ouvert === "google" && modele.etat === "actif" && controleImagesAffiche()
      ? {
          pages: await lireInstantane(prisma).catch(() => null),
          plans: await lireInstantanePlans(prisma).catch(() => null),
        }
      : undefined;
  // G6 : absent tant que la tâche n'est jamais passée.
  const pagesTemoins =
    ouvert === "sante" && modele.etat === "actif"
      ? await chargerPagesTemoins().catch(() => null)
      : undefined;
  // P-mesure-3 : bloc éteint (`undefined`) sans l'interrupteur d'archive.
  const enrichisInspection =
    ouvert === "google" &&
    modele.etat === "actif" &&
    process.env["SEO_ENRICHIS_ARCHIVE_ENABLED"] === "true"
      ? await chargerEnrichisInspection().catch(() => null)
      : undefined;
  const motifs =
    ouvert === "google" && modele.etat === "actif"
      ? await chargerMotifsSeo().catch(() => null)
      : null;
  const corrections =
    ouvert === "equipe" && modele.etat === "actif"
      ? await chargerCorrectionsIndexation().catch(() => null)
      : null;
  // P-images-1 : `undefined` tant que `SEO_IMAGES_VIDEOS_ENABLED` est éteint (bloc absent).
  const imagesVideos =
    ouvert === "google" && modele.etat === "actif" ? await lireImagesVideos(prisma) : undefined;
  // P-dc-5 : `undefined` tant que `SEO_ARTICLES_VILLE_ENABLED` est éteint ; calculé au clic seulement.
  let articlesVille: React.ComponentProps<typeof PilotageV2>["articlesVille"];
  if (ouvert === "google" && modele.etat === "actif" && articlesVilleActif()) {
    articlesVille = "a-calculer";
    if (sp.releve === "villes") {
      articlesVille =
        (await chargerArticlesVille(prisma, process.env, await communesDuSite())) ?? null;
    }
  }
  // O8 : `undefined` tant que `SEO_EXPLOREES_ENABLED` est éteint ; le relevé se calcule au clic seulement.
  let explorees: React.ComponentProps<typeof PilotageV2>["explorees"];
  if (ouvert === "equipe" && modele.etat === "actif" && exploreesActif()) {
    const quand = new Date();
    explorees = {
      essai: (await chargerEssai(prisma, process.env, quand)) ?? null,
      releve:
        sp.releve === "explorees"
          ? ((await chargerExplorees(prisma, process.env, await communesDuSite(), quand)) ?? null)
          : "a-calculer",
      redirectionsActives: redirectionsSeoActives(),
      iaActive: majArticlesActive(),
    };
  }
  // Données de personnes (demandes de contact) : administrateurs seulement, comme l'onglet Prospects.
  const requeteProspect =
    ouvert === "google" &&
    modele.etat === "actif" &&
    (acces.role === "super_admin" || acces.role === "admin")
      ? await chargerRequeteProspect().catch(() => null)
      : null;
  const marqueLibelle =
    ouvert === "google" && modele.etat === "actif"
      ? await prisma.contentGenConfig
          .findUnique({ where: { key: CLE_ETALONNAGE_MARQUE_LECTURE } })
          .then((l) => libelleMarque(l?.value))
          .catch(() => libelleMarque(null))
      : undefined;
  const sitemaps = ouvert === "sante" ? await chargerSitemapsSeo() : null;
  const aujourdhui =
    ouvert === "sante" && modele.etat === "actif"
      ? await chargerAujourdhui(modele.source).catch(() => null)
      : null;
  const opportunitesValeur =
    ouvert === "sante" && modele.etat === "actif"
      ? await chargerOpportunitesValeur().catch(() => null)
      : undefined;
  const alertesSeo =
    ouvert === "sante" && modele.etat === "actif" ? await lireAlertesSeo() : undefined;
  const objectifs =
    ouvert === "sante" && modele.etat === "actif"
      ? await chargerObjectifs().catch(() => null)
      : undefined;
  // K6 : l'inventaire sert l'onglet Exploration et le feu « Écarts » de la Santé.
  const inventaire =
    ouvert === "exploration" || (ouvert === "sante" && modele.etat === "actif")
      ? await lireInventaire(prisma)
      : undefined;
  // Après la garde de rôle de l'écran (plus haut) : même public que l'onglet.
  const sortiesPlan = ouvert === "exploration" ? await lireSortiesPlan(prisma) : undefined;
  // R12 : statuts et compteurs de la CI (lecture GitHub et Sentry, gardée 30 min en mémoire).
  const controlesCi =
    ouvert === "exploration" || (ouvert === "sante" && modele.etat === "actif")
      ? await lireControlesCi().catch(() => null)
      : undefined;
  const horaire = ouvert === "exploration" ? await lireAnalytiqueHoraire(prisma) : undefined;
  const releveSondes = ouvert === "exploration" ? await lireReleveSondes(prisma) : undefined;
  const psiBureau =
    ouvert === "sante" && modele.etat === "actif" ? await lirePsiBureau(prisma) : undefined;
  const plansDuSite = ouvert === "exploration" ? await lirePlansDuSite(prisma) : undefined;
  // R17 : sous-domaines, réservés aux administrateurs ; `null` = illisible ou jamais relevé.
  const sousDomaines =
    ouvert === "exploration" && (acces.role === "super_admin" || acces.role === "admin")
      ? await prisma.contentGenConfig
          .findUnique({ where: { key: CLE_CONFIG_SOUS_DOMAINES } })
          .then((l) => lireReleveSousDomaines(l?.value))
          .catch(() => null)
      : undefined;
  // Passages des robots : administrateurs seulement ; `null` = pas encore de relevé.
  const [passagesRobots, robots404] =
    ouvert === "exploration" && (acces.role === "super_admin" || acces.role === "admin")
      ? await Promise.all([lireVueRobots(prisma, new Date()), lireVueRobots404(prisma, new Date())])
      : [undefined, undefined];
  // Une seule lecture pour toute la liste des pages.
  const notesIa =
    ouvert === "google" && modele.etat === "actif" ? await lireNotesParPage(prisma) : null;
  const iaBing = ouvert === "ia-bing" ? await chargerIaBing().catch(() => null) : null;
  // Qui consomme le quota Bing, et le retard d'archivage : administrateurs seulement ; `null` = illisible.
  const [envoisBing, actualitesAnciennes] =
    ouvert === "ia-bing" && (acces.role === "super_admin" || acces.role === "admin")
      ? await Promise.all([chargerEnvoisBing(), compterActualitesAnciennes(prisma)])
      : [undefined, undefined];
  const prospectsObjectifs =
    ouvert === "prospects" ? await chargerProspectsObjectifs().catch(() => null) : undefined;
  const verifications = ouvert === "sante" ? await lireVerifications() : undefined;
  const journalControles = ouvert === "sante" ? await lireJournalControles(prisma) : undefined;
  const audience =
    ouvert === "prospects"
      ? {
          lienPartage: env.PLAUSIBLE_SHARED_LINK,
          domaine: env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN ?? "axion-ia.com",
          adresseOutil: env.NEXT_PUBLIC_PLAUSIBLE_API_URL ?? "https://plausible.axion-ia.com",
        }
      : undefined;
  const clarity = ouvert === "prospects" ? await chargerClarity().catch(() => null) : undefined;
  // C7c : les demandes de contact sont des données de personnes : administrateurs seulement.
  const prospectsAutorise = acces.role === "super_admin" || acces.role === "admin";
  const prospects =
    ouvert === "prospects" && prospectsAutorise ? await chargerProspects().catch(() => null) : null;
  // Argent : lu seulement pour super_admin et admin ; un éditeur reçoit « réservé ».
  const voitLArgent = acces.role === "super_admin" || acces.role === "admin";
  const maintenant = new Date();
  const depenses =
    ouvert === "depenses"
      ? voitLArgent
        ? await lireDepenses(prisma, maintenant)
        : ("reserve" as const)
      : undefined;
  // Administrateurs seulement : `undefined` = rôle sans accès, autre onglet ou suivi éteint (carte absente).
  const interrupteurs =
    ouvert === "sante" && modele.etat === "actif" && voitLArgent
      ? await chargerInterrupteurs()
      : undefined;
  // Feu Santé « Dépenses de l'équipe » : argent, donc administrateurs seulement ; `null` = illisible.
  const depensesEquipeSante =
    ouvert === "sante" && voitLArgent ? await lireJournalEquipe(prisma, maintenant) : undefined;
  return (
    <PilotageV2
      depenses={depenses}
      depensesEquipeSante={depensesEquipeSante}
      interrupteurs={interrupteurs}
      depensesLueLe={maintenant.toISOString()}
      modele={modele}
      aujourdhui={aujourdhui}
      indexation={indexation}
      ameliorations={ameliorations}
      motifs={motifs}
      corrections={corrections}
      quotaOffres={quotaOffres}
      sitemaps={sitemaps}
      decisions={decisions}
      majArticles={majArticles}
      verifications={verifications}
      journalControles={journalControles}
      audience={audience}
      clarity={clarity}
      prospects={prospects}
      prospectsAutorise={prospectsAutorise}
      indexNowConfigure={Boolean(env.INDEXNOW_KEY)}
      iaBing={iaBing}
      envoisBing={envoisBing}
      actualitesAnciennes={actualitesAnciennes}
      prospectsObjectifs={prospectsObjectifs}
      calendrier={calendrier}
      apparences={apparences}
      controleImages={controleImages}
      pagesTemoins={pagesTemoins}
      enrichisInspection={enrichisInspection}
      requeteProspect={requeteProspect}
      marqueLibelle={marqueLibelle}
      opportunitesValeur={opportunitesValeur}
      objectifs={objectifs}
      inventaire={inventaire}
      sortiesPlan={sortiesPlan}
      controlesCi={controlesCi}
      horaire={horaire}
      releveSondes={releveSondes}
      psiBureau={psiBureau}
      plansDuSite={plansDuSite}
      imagesVideos={imagesVideos}
      sousDomaines={sousDomaines}
      passagesRobots={passagesRobots}
      robots404={robots404}
      notesIa={notesIa}
      voitLArgent={voitLArgent}
      alertesSeo={alertesSeo}
      articlesVille={articlesVille}
      explorees={explorees}
      resultat={sp.resultat}
      adminPrefix={adminPrefix}
      onglet={sp.onglet}
      type={sp.type}
    />
  );
}
