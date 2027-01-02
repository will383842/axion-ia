/**
 * Route publique équipe — fiche auteur / fiche fondateur.
 *
 * Deux régimes derrière une seule route :
 *
 *  - `slug === "williams"` → fiche d'AUTORITÉ D'ENTITÉ du fondateur, servie
 *    depuis des définitions statiques (`content/equipe/williams.ts` +
 *    `lib/seo/williams-person.ts`), rendue par le gabarit unique
 *    `<ProfilCollaborateur>` (via `ficheDepuisWilliams()`). Elle ne
 *    dépend d'aucun seed : la page et l'entité `Person` fonctionnent dès le
 *    déploiement, y compris quand le build tourne sur la base stub.
 *  - F2 (interrupteur `equipe.hubs_par_type`, éteint par défaut) : adresse d'un HUB PAR TYPE
 *    (`team_member_types.hub_slug`, ≥ 1 fiche indexable) → `<PageHubType>` ; ancienne adresse d'un
 *    hub → 301 vers l'actuelle. Le hub passe AVANT les fiches : un `hub_slug` est réservé à la création
 *    d'une fiche et réciproquement (`console/types`). Éteint : rien ne change.
 *  - sinon, ordre de résolution (`resoudreFicheEquipe`) : `TeamMember` publié (gabarit
 *    `<ProfilCollaborateur>`, prénom seul, consentements respectés), puis `AuthorProfile`
 *    actif (ex. Manon, persona éditoriale IA, gabarit minimal historique). Sinon : adresse déjà en ligne un jour → 307 vers
 *    le formulaire ; jamais en ligne → 404.
 *
 * Anti-doorway HCU 2024 : la page n'agrège pas de listes — chaque slug = page
 * dédiée avec contenu unique.
 *
 * FR uniquement (doctrine content-gen v1.2). Si locale != fr → 404.
 */

import { PhotosFondateurDeLaFiche } from "@/components/equipe/PhotosFondateurIndexables";
import type { Metadata } from "next";
import Image from "next/image";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { CIBLE_REPLI } from "@/lib/equipe/repli-fiche-regles";
import {
  allerAuRepli,
  apporteurDeLaFiche,
  ficheApporteurSollicitable,
  ficheEnPause,
} from "@/lib/equipe/repli-fiche";
import {
  SectionEquipeWilliams,
  chargerSectionEquipe,
} from "@/components/equipe/SectionEquipeWilliams";
import { InfographiesDeLaPage } from "@/components/epingles/InfographiesDeLaPage";
import { routing, type Locale } from "@/i18n/routing";
import { Section } from "@/components/layout/Section";
import { Container } from "@/components/layout/Container";
import { JsonLd } from "@/components/marketing/JsonLd";
import { JsonLdGraph } from "@/components/marketing/JsonLdGraph";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { SITE_URL, buildProductMetadata } from "@/lib/seo";
import { FOUNDER } from "@/lib/brand";
import { WILLIAMS_FONCTION } from "@/content/equipe/williams";
import { buildPersonManonJsonLd } from "@/lib/seo-content-gen-factories";
import {
  buildGrapheCollaborateur,
  buildProfilePageAuteurJsonLd,
} from "@/lib/seo/collaborateur-jsonld";
import { ProfilCollaborateur } from "@/components/equipe/ProfilCollaborateur";
import { preparerCarte, type DonneesCarte } from "@/components/equipe/carte-donnees";
import { avecCarteDuHub, lireCarteCollaborateurs } from "@/lib/equipe/carte-source";
import { FicheAvecPalette } from "@/components/equipe/FicheAvecPalette";
import { generiquesIndexables } from "@/lib/equipe/provisoire-lecture";
import { ficheDepuisProvisoire } from "@/lib/equipe/depuis-provisoire";
import { paletteDe } from "@/lib/equipe/palette";
import { estIndexable, fichePublique, ficheDepuisWilliams } from "@/lib/equipe";
import { altPortrait } from "@/lib/equipe/reponse-courte";
import { urlImagePartageEquipe } from "@/lib/equipe/image-partage";
import { TransparenceIaAuteur } from "@/components/equipe/TransparenceIaAuteur";
import { LIBELLE_PLUME_IA, SLUG_PLUME_IA } from "@/lib/seo/plume-ia";
import { cache } from "react";
import {
  lireReperesFiche,
  lireNouveauxArrivants,
  resoudreFicheEquipe as resoudreSansCache,
} from "@/lib/equipe/collaborateurs";
import { construireContenuGeneriqueLocal } from "@/lib/equipe/contenu-generique-local";
import { lireFicheDepartementAffichee } from "@/lib/equipe/fiche-departement-lecture";
import { nomDepartementAffiche } from "@/lib/equipe/zone-departement";
import { accordDe, ficheDepuisMembre, type MembrePublic } from "@/lib/equipe/depuis-membre";
import { lireTextesEnVigueur } from "@/server/equipe/textes/lecture";
import {
  hubDuMembre as hubDuMembreSansCache,
  resoudreHubType as resoudreHubSansCache,
} from "@/lib/equipe/hubs-type-lecture";
import { PageHubType } from "@/components/equipe/hub-type/PageHubType";
import { buildHubTypeJsonLd } from "@/lib/seo/hub-type-jsonld";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { promesseInformation } from "@/server/equipe/demandes/promesse";
import { PageFondateur } from "@/components/equipe/fondateur/PageFondateur";
import { chargerPageFondateurV2 as chargerFondateurSansCache } from "@/lib/equipe/fondateur/page-v2";
import { buildGrapheFondateur } from "@/lib/seo/fondateur-jsonld";
import { FONDATEUR_V8 } from "@/content/equipe/fondateur-v8";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
// Doctrine financement : les Q/R OPCO / France Travail ne sont émises que si la
// certification Qualiopi est RÉELLEMENT obtenue. Le drapeau est la garde
// primaire — cf. `server/qualiopi/config/flag.ts`.
import {
  isQualiopiCertificationObtenue,
  isQualiopiPublicDisclosureEnabled,
} from "@/server/qualiopi/config/flag";
import { ROBOTS_INDEXABLE } from "@/lib/seo/apercus-larges";

// Une seule lecture par rendu (métadonnées + page).
const resoudreFicheEquipe = cache(resoudreSansCache);
const resoudreHubType = cache(resoudreHubSansCache);
const hubDuMembre = cache(hubDuMembreSansCache);

/** F1 : page fondateur, lue une fois par rendu ; `null` = interrupteur éteint = page actuelle. */
const chargerPageFondateurV2 = cache(() =>
  chargerFondateurSansCache({
    financementPublic: isQualiopiPublicDisclosureEnabled() && isQualiopiCertificationObtenue(),
  }),
);

/** L'information de la personne peut-elle être promise (mêmes conditions serveur que l'information : interrupteurs, pause, accord, opposition) ? Faux au moindre doute. */
const promesseDuMembre = cache(async (slug: string): Promise<boolean> => {
  try {
    const reperes = await lireReperesFiche(slug);
    return await promesseInformation(reperes?.memberId);
  } catch {
    return false;
  }
});

/**
 * Fiche d'un membre publié : textes en vigueur et date de contresignature lus une fois.
 *
 * Jamais de repli sur la réponse brute de la personne. Une LECTURE en échec (panne passagère) remonte : l'ISR garde
 * la page précédente, rien n'est mis en cache. Une fiche impossible à COMPOSER rend la version générique (prénom et
 * département seuls), ou `null` si elle n'existe pas : hors des moteurs, renvoi vers le formulaire.
 */
const ficheDuMembre = cache(async (slug: string, membre: MembrePublic) => {
  if (membre.category !== "apporteur") return ficheDepuisMembre(membre);
  // État du logo lu UNE fois : le héros et le JSON-LD portent la même adresse de photo.
  const logoPhoto = await interrupteurEquipeActif(CLES_EQUIPE.logoPhoto).catch(() => false);
  const promesse = await promesseDuMembre(slug);
  const v2 = membre.questionnaireVersion === "v2";
  let arriveeLe: Date | undefined;
  let textes: Record<string, string> | undefined;
  try {
    // La mention « depuis <mois année> » se lit pour tout apporteur contresigné (comme les llms et le dossier d'examen).
    const reperes = await lireReperesFiche(slug);
    arriveeLe = reperes?.arriveeLe ?? undefined;
    if (v2) {
      const enVigueur = reperes ? await lireTextesEnVigueur(reperes.memberId) : {};
      textes = Object.fromEntries(Object.entries(enVigueur).map(([id, t]) => [id, t.texte]));
    }
  } catch (e) {
    journaliserFicheIllisible("lecture", e);
    throw e;
  }
  try {
    return ficheDepuisMembre(membre, {
      promesse,
      logoPhoto,
      ...(textes ? { textes } : {}),
      ...(arriveeLe ? { arriveeLe } : {}),
    });
  } catch (e) {
    journaliserFicheIllisible("composition", e);
    const secours = ficheGeneriqueDeSecours(membre, arriveeLe);
    return secours && { ...secours, deSecours: true };
  }
});

/** Le type de l'erreur seulement : jamais un message (il peut reprendre un texte de la personne). */
function journaliserFicheIllisible(etape: "lecture" | "composition" | "generique", e: unknown) {
  console.error(`[equipe] fiche illisible (${etape})`, e instanceof Error ? e.name : "erreur");
}

/** Version générique sûre d'une fiche publiée : prénom, département, ville acceptée. Aucune réponse, aucune photo. */
function ficheGeneriqueDeSecours(membre: MembrePublic, arriveeLe: Date | undefined) {
  const depuis = arriveeLe ?? membre.publishedAt;
  if (!membre.departmentCode || !depuis) return null;
  try {
    return ficheDepuisProvisoire({
      slug: membre.slug,
      prenom: membre.firstName,
      departementCode: membre.departmentCode,
      ville: membre.afficherVille
        ? (membre.locationLabel ?? "").replace(/\s*\([^)]*\)\s*$/, "").trim() || null
        : null,
      accord: accordDe(membre),
      signeAt: depuis,
      provisoireEnLigneAt: membre.publishedAt ?? depuis,
    });
  } catch (e) {
    journaliserFicheIllisible("generique", e);
    return null;
  }
}

/**
 * Contrat contresigné depuis moins de 60 jours, ni résilié ni effacé (règle unique : `nouvel-arrivant.ts`).
 * Interrupteur `equipe.nouvel_arrivant` éteint ou erreur : faux.
 */
const membreNouvelArrivant = cache(async (slug: string): Promise<boolean> => {
  try {
    if (!(await interrupteurEquipeActif(CLES_EQUIPE.nouvelArrivant))) return false;
    return (await lireNouveauxArrivants([slug])).has(slug);
  } catch {
    return false;
  }
});

/** Points réels de la carte de France d'une fiche (même lecture que le hub) ; base stub ou erreur : `undefined`. */
const carteDesMembres = cache(async (): Promise<DonneesCarte | undefined> => {
  try {
    // G7 : source unique, expirée à chaque publication (étiquette `carte-collaborateurs`).
    const { fiches } = await lireCarteCollaborateurs();
    const carte = preparerCarte(fiches, [], { avecDirigeant: false });
    return carte.total > 0 ? carte : undefined;
  } catch {
    return undefined;
  }
});

// ISR 1 h (était 24 h) : la fiche calcule la promesse d'information au rendu. La pause d'une personne
// revalide la fiche aussitôt (`basculerInformationAction`) ; les interrupteurs, eux, ne s'écrivent que par la
// commande du pilote (hors requête, pas de `revalidatePath`) : ils se voient au plus tard 1 h plus tard.
// `force-dynamic` reste exclu (audit Web Vitals 2026-05-15 — annulait silencieusement le cache).
export const revalidate = 3600;
export const dynamicParams = true;

interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  if (locale !== "fr") return {};

  // Williams = fiche fondateur statique (vraie personne, pas une persona DB).
  if (slug === "williams") {
    const { contenu } = ficheDepuisWilliams();
    // F1 allumé : titre et description du fondateur ; éteint : ceux d'aujourd'hui.
    const v2 = await chargerPageFondateurV2();
    const titre = v2 ? FONDATEUR_V8.titreSeo : contenu.titreSeo;
    const meta = await buildProductMetadata({
      locale,
      path: `/equipe/williams`,
      title: titre,
      description: v2 ? FONDATEUR_V8.metaDescription : contenu.metaDescription,
      alternates: { fr: `/equipe/williams` },
      ogEyebrow: WILLIAMS_FONCTION,
    });
    // 🔑 Titre ABSOLU : le titre SEO est écrit tel quel, sans le suffixe « · Axion-IA.com » du
    // gabarit racine. Image de partage : le portrait (`/api/og/equipe-williams`), pour ce
    // slug seulement ; les autres fiches gardent la carte générique `/api/og`.
    const imageWilliams = {
      url: `${SITE_URL}/api/og/equipe-williams`,
      width: 1200,
      height: 630,
      alt: `Portrait de ${FOUNDER.fullName}, fondateur d'Axion-IA.com`,
    };
    const metaWilliams: Metadata = {
      ...meta,
      title: { absolute: titre },
      openGraph: { ...meta.openGraph, type: "profile", images: [imageWilliams] },
      twitter: { ...meta.twitter, images: [imageWilliams] } as Metadata["twitter"],
    };
    // Refonte 2027 : mêmes métadonnées ; noindex seulement en aperçu admin.
    return (await pageNouvelle("equipe-williams", locale))
      ? avecApercu("equipe-williams", metaWilliams)
      : metaWilliams;
  }

  // F2 : hub par type (interrupteur éteint → `null`, rien ne change).
  const hubResolu = await resoudreHubType(slug);
  if (hubResolu?.type === "ancien") return { robots: "noindex, nofollow" };
  if (hubResolu?.type === "hub") {
    const { hub } = hubResolu;
    // La marque n'est jamais doublée : le titre du hub la porte déjà en général.
    const titre = hub.type.titreHub.includes("Axion-IA.com")
      ? hub.type.titreHub
      : `${hub.type.titreHub} · Axion-IA.com`;
    const meta = await buildProductMetadata({
      locale,
      path: `/equipe/${hub.hubSlug}`,
      title: titre,
      description: hub.type.phraseHub || hub.type.titreHub,
      alternates: { fr: `/equipe/${hub.hubSlug}` },
    });
    // N = 1 : aperçu servi `noindex, follow` (hors plan du site, hors llms, aucun lien). N ≥ 2 : indexable.
    return {
      ...meta,
      title: { absolute: titre },
      robots: hub.etat === "indexable" ? meta.robots : { index: false, follow: true },
    };
  }

  const resolu = await resoudreFicheEquipe(slug);
  if (
    !resolu ||
    resolu.type === "williams" ||
    resolu.type === "deplace" ||
    resolu.type === "retire"
  )
    return { robots: "noindex, nofollow" };

  // Page générique (avant « Ma page » validée) : même gabarit que la page complète, indexable (`index, follow`),
  // canonique sur elle-même, titre et description par prénom et département. Aucune image de partage avec photo.
  if (resolu.type === "provisoire") {
    const { fiche, contenu } = ficheDepuisProvisoire(resolu.fiche);
    const publique = fichePublique(fiche);
    if (!publique) return { robots: "noindex, nofollow" };
    const meta = await buildProductMetadata({
      locale,
      path: `/equipe/${publique.slug}`,
      title: contenu.titreSeo,
      description: contenu.metaDescription,
      alternates: { fr: `/equipe/${publique.slug}` },
      ogType: "profile" as const,
      profil: { prenom: publique.nom },
      seulementFr: true,
    });
    return {
      ...meta,
      title: { absolute: contenu.titreSeo },
      // Coupe-circuit « Retirer les pages génériques de Google » allumé : visible sur le site, hors des moteurs.
      robots: (await generiquesIndexables()) ? ROBOTS_INDEXABLE : { index: false, follow: true },
    };
  }

  if (resolu.type === "membre") {
    const composee = await ficheDuMembre(slug, resolu.membre);
    if (!composee) return { robots: "noindex, nofollow" };
    const { fiche, contenu } = composee;
    const publique = fichePublique(fiche);
    if (!publique || publique.slug !== fiche.slug) return { robots: "noindex, nofollow" };
    const meta = await buildProductMetadata({
      locale,
      path: `/equipe/${publique.slug}`,
      title: contenu.titreSeo,
      description: contenu.metaDescription,
      alternates: { fr: `/equipe/${publique.slug}` },
      // Page de personne, FR seulement. Image de partage dédiée (`/api/og/equipe/<slug>`, 1200 × 630,
      // relue à chaque appel), versionnée par `?v=` pour que LinkedIn et Facebook la rafraîchissent
      // quand la photo change (voir `urlImagePartageEquipe`).
      ogType: "profile" as const,
      profil: { prenom: publique.nom },
      seulementFr: true,
      ogImageAlt: altPortrait(publique),
      ogImage: urlImagePartageEquipe(publique.slug, publique.photo?.src),
      ogImageWidth: 1200,
      ogImageHeight: 630,
    });
    // Next 16.3 remplace l'`openGraph` parent EN ENTIER : on le déclare complet, jamais partiel.
    const imagePartage = {
      url: urlImagePartageEquipe(publique.slug, publique.photo?.src),
      width: 1200,
      height: 630,
      alt: altPortrait(publique),
    };
    return {
      ...meta,
      // Titre ABSOLU (≤ 60 caractères, suffixe de marque déjà dans `titreSeo`).
      title: { absolute: contenu.titreSeo },
      openGraph: {
        type: "profile",
        firstName: publique.nom,
        title: contenu.titreSeo,
        description: meta.description ?? contenu.metaDescription,
        url: `${SITE_URL}/fr/equipe/${publique.slug}`,
        locale: "fr_FR",
        siteName: "Axion-IA.com",
        images: [imagePartage],
      },
      twitter: {
        card: "summary_large_image",
        title: contenu.titreSeo,
        description: meta.description ?? contenu.metaDescription,
        images: [imagePartage],
      } as Metadata["twitter"],
      // Décision de Will (13/12/2026) : une fiche publiée d'apporteur est toujours `index, follow`. La version de
      // secours est une page générique : elle suit le même coupe-circuit.
      robots:
        "deSecours" in composee && !(await generiquesIndexables())
          ? { index: false, follow: true }
          : (meta.robots ?? ROBOTS_INDEXABLE),
    };
  }

  const profile = resolu.profil;
  const libelleAuteur = profile.slug === SLUG_PLUME_IA ? LIBELLE_PLUME_IA : profile.jobTitle;
  // La plume IA ne signe plus aucun article (signature = Williams Jullin) : sa fiche reste
  // servie mais sort de l'index (déjà absente du sitemap).
  if (profile.slug === SLUG_PLUME_IA) {
    return {
      ...(await buildProductMetadata({
        locale,
        path: `/equipe/${slug}`,
        title: `${profile.displayName} · ${libelleAuteur} · Axion-IA.com`,
        description: `${profile.displayName}, ${libelleAuteur}. ${profile.displayName} est un personnage éditorial fictif d'Axion-IA.com.`,
        alternates: { fr: `/equipe/${slug}` },
      })),
      robots: { index: false, follow: true },
    };
  }
  return buildProductMetadata({
    locale,
    path: `/equipe/${slug}`,
    title: `${profile.displayName} · ${libelleAuteur} · Axion-IA.com`,
    description:
      profile.personaDisclaimer ??
      `${profile.displayName}, ${libelleAuteur}. ${profile.displayName} est un personnage éditorial fictif d'Axion-IA.com.`,
    alternates: { fr: `/equipe/${slug}` },
  });
}

function renderBioMd(md: string): string {
  // V1 minimal Markdown→HTML : paragraphes + gras + liens. Tiptap renderer V1.5+.
  // Cette page n'expose pas le bio à l'utilisateur final via HTML brut — on
  // découpe simplement en paragraphes pour préserver structure éditoriale.
  return md
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
    .map((p) => `<p>${p.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")}</p>`)
    .join("");
}

export default async function PublicAuthorPage({ params }: Props) {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  if (locale !== "fr") notFound();
  setRequestLocale(locale as Locale);

  // ── Fiche fondateur ────────────────────────────────────────────────────
  //
  // Séparée du chemin DB dès le début : elle n'a aucune requête à faire, et
  // mélanger les deux gabarits obligeait à le traiter comme un
  // `AuthorProfile` dégradé — c'est ce qui avait fini par lui donner la même
  // page pauvre qu'une persona.
  if (slug === "williams") {
    // Les deux drapeaux, pas un seul : la visibilité des pages OF **et** la
    // certification réelle conditionnent les Q/R de financement de la FAQ.
    const financementPublic =
      isQualiopiPublicDisclosureEnabled() && isQualiopiCertificationObtenue();

    // Infographies reçues pour cette page — après la bio. Branche williams SEULEMENT : jamais une
    // autre personne. Un seul élément, partagé par les deux gabarits (garde `infographies-pose-pages`).
    const infographies = <InfographiesDeLaPage chemin="/fr/equipe/williams" locale={locale} />;

    // F1 (`equipe.page_fondateur_v2`) : allumé, gabarit collaborateur (données de Williams) ; éteint, rien ne change.
    const v2 = await chargerPageFondateurV2();
    const equipe = await chargerSectionEquipe();
    // Refonte 2027 : même contenu, même JSON-LD, mêmes composants, dans le cadre du socle (voir `CadreWilliams`).
    const nouvelle = await pageNouvelle("equipe-williams", locale);
    const { CadreWilliams2027 } = nouvelle
      ? await import("./_v2027/CadreWilliams")
      : { CadreWilliams2027: null };
    if (v2) {
      const ficheV2 = (
        <>
          {/* Deux `<script>` JSON-LD : le `@graph` (Person, ProfilePage, Organization (référence), BreadcrumbList, FAQPage) et, dans la section de l'équipe, l'`ItemList`. */}
          <JsonLdGraph schemas={buildGrapheFondateur(v2)} />
          {/* Même fil d'Ariane qu'une fiche de collaborateur (le JSON-LD est dans le @graph ci-dessus). */}
          {CadreWilliams2027 ? null : (
            <Container className="border-border border-b py-3">
              <Breadcrumbs
                emitJsonLd={false}
                items={[
                  { href: "/equipe", label: "Équipe" },
                  { href: `/equipe/williams`, label: FOUNDER.fullName },
                ]}
              />
            </Container>
          )}
          <PageFondateur contenu={v2.contenu} faq={v2.faq} dateModified={v2.dateModified} />
          <SectionEquipeWilliams elements={equipe} />
          <TransparenceIaAuteur />
          {infographies}
          <PhotosFondateurDeLaFiche />
        </>
      );
      return CadreWilliams2027 ? (
        <CadreWilliams2027 nom={FOUNDER.fullName}>{ficheV2}</CadreWilliams2027>
      ) : (
        ficheV2
      );
    }
    const { fiche, contenu } = ficheDepuisWilliams({ financementPublic });
    const publique = fichePublique(fiche);
    if (!publique) redirect(CIBLE_REPLI);

    const ficheRendue = (
      <>
        {/*
          Deux `<script>` JSON-LD : le `@graph` (Person, déléguée à
          `williams-person.ts`, ProfilePage, BreadcrumbList (Accueil > Équipe >
          Williams Jullin) et FAQPage) puis l'`ItemList` de la section de
          l'équipe (`SectionEquipeWilliams`, absente si la liste est vide). `<Breadcrumbs>` reçoit donc
          `emitJsonLd={false}`. Rendu `inline` : les crawlers de LLM
          n'exécutent pas tous le JS, et c'est eux qu'on vise.
        */}
        <JsonLdGraph schemas={buildGrapheCollaborateur(publique, contenu)} />
        {CadreWilliams2027 ? null : (
          <Container className="border-border border-b py-3">
            <Breadcrumbs
              emitJsonLd={false}
              items={[
                { href: "/equipe", label: "Équipe" },
                { href: `/equipe/williams`, label: publique.nom },
              ]}
            />
          </Container>
        )}
        <ProfilCollaborateur fiche={publique} contenu={contenu} indexable={estIndexable(fiche)} />
        <SectionEquipeWilliams elements={equipe} />
        {/* AI Act art. 50 : la charte éditoriale promet cette divulgation sur la page de l'auteur. */}
        <TransparenceIaAuteur />
        {infographies}
        <PhotosFondateurDeLaFiche />
      </>
    );
    return CadreWilliams2027 ? (
      <CadreWilliams2027 nom={publique.nom}>{ficheRendue}</CadreWilliams2027>
    ) : (
      ficheRendue
    );
  }

  // ── F2 : hub par type (avant les fiches) ─────────────────────────────
  const hubResolu = await resoudreHubType(slug);
  if (hubResolu?.type === "ancien") permanentRedirect(`/fr/equipe/${hubResolu.vers}`);
  if (hubResolu?.type === "hub") {
    const miniFiches = await interrupteurEquipeActif(CLES_EQUIPE.miniFicheCarte);
    // G7 : la carte du hub vient de la source unique (étiquette `carte-collaborateurs`).
    const hubAvecCarte = await avecCarteDuHub(hubResolu.hub);
    return (
      <>
        <JsonLdGraph schemas={buildHubTypeJsonLd(hubAvecCarte)} />
        <PageHubType hub={hubAvecCarte} miniFiches={miniFiches} />
      </>
    );
  }

  const resolu = await resoudreFicheEquipe(slug);
  if (resolu?.type === "deplace") permanentRedirect(`/fr/equipe/${resolu.slug}`);
  // Adresse jamais en ligne (inconnue, faute de frappe, brouillon) : 404, sans quoi chaque nom inventé deviendrait une adresse redirigée.
  if (!resolu) notFound();
  // Adresse qui a été en ligne (fiche publiée ou page provisoire), retirée ou éteinte : 307 vers le formulaire d'Axion-IA.com, code unique quel que soit le motif.
  if (resolu.type === "retire") return allerAuRepli();

  // ── Collaborateur publié en base ───────────────────────────────────────
  if (resolu.type === "membre") {
    // Apporteur dont le contrat a pris fin (page encore publiée, retrait en cours) : 307, la page peut revenir.
    if (!(await ficheApporteurSollicitable(await apporteurDeLaFiche(slug)))) redirect(CIBLE_REPLI);
    // Apporteur en pause : même renvoi direct vers le formulaire d'Axion-IA.com.
    if (await ficheEnPause(slug)) redirect(CIBLE_REPLI);
    const composee = await ficheDuMembre(slug, resolu.membre);
    // Adresse qui a été en ligne : jamais 404, même renvoi 307 que les autres fiches non affichables.
    if (!composee) redirect(CIBLE_REPLI);
    const { fiche, contenu } = composee;
    const publique = fichePublique(fiche);
    if (!publique || publique.slug !== fiche.slug) redirect(CIBLE_REPLI);
    const carteFrance = await carteDesMembres();
    const nouvelArrivant = await membreNouvelArrivant(slug);
    const contactPage = await interrupteurEquipeActif(CLES_EQUIPE.contactPage);
    // Hub du type, seulement indexable (N ≥ 2) : fil d'Ariane à 4 niveaux. Sinon `undefined` : 3 niveaux, inchangé.
    const hubType = await hubDuMembre(resolu.membre.category);
    const ficheLocale = await lireFicheDepartementAffichee(resolu.membre.departmentCode);
    // Import paresseux : le bloc n'est chargé que si la fiche locale est affichée (interrupteur, fiche publiée).
    const FicheLocale = ficheLocale
      ? (await import("@/components/equipe/fiche-departement/FicheDepartement"))
          .FicheDepartementResume
      : null;
    // Le dirigeant principal n'est dans aucun hub par type : ni fil à 4 niveaux, ni lien, ni JSON-LD de hub.
    const hub =
      hubType && !publique.estDirigeantPrincipal
        ? { href: `/equipe/${hubType.hubSlug}`, libelle: hubType.type.libellePublic }
        : undefined;
    return (
      <>
        <JsonLdGraph schemas={buildGrapheCollaborateur(publique, contenu, { hub: hub ?? null })} />
        <FicheAvecPalette palette={paletteDe(resolu.membre.categoryAnswers)}>
          <ProfilCollaborateur
            filAriane
            contactPage={contactPage}
            promesse={await promesseDuMembre(slug)}
            fiche={nouvelArrivant ? { ...publique, nouvelArrivant: true } : publique}
            contenu={contenu}
            indexable
            {...(hub ? { hub } : {})}
            {...(carteFrance ? { carteFrance } : {})}
          />
        </FicheAvecPalette>
        {ficheLocale && FicheLocale ? (
          <FicheLocale
            fiche={ficheLocale}
            nomDepartement={nomDepartementAffiche(ficheLocale.code)}
          />
        ) : null}
      </>
    );
  }

  // ── Page générique : même gabarit que la page complète (prénom seul, avatar, rien d'inventé). ──────
  if (resolu.type === "provisoire") {
    const { fiche, contenu } = ficheDepuisProvisoire(resolu.fiche);
    const publique = fichePublique(fiche);
    if (!publique) redirect(CIBLE_REPLI);
    const carteFrance = await carteDesMembres();
    const contactPage = await interrupteurEquipeActif(CLES_EQUIPE.contactPage);
    // LOCAL-4 : contenu propre à la personne, seulement si la fiche du département est lisible (sinon rien).
    const ficheLocale = await lireFicheDepartementAffichee(resolu.fiche.departementCode);
    const contenuLocal = ficheLocale
      ? construireContenuGeneriqueLocal({
          slug: publique.slug,
          prenom: resolu.fiche.prenom,
          code: ficheLocale.code,
          clesSecteurs: ficheLocale.secteurs.map((x) => x.cle),
        })
      : null;
    const SectionLocale = contenuLocal
      ? (await import("@/components/equipe/fiche-departement/FicheDepartement"))
          .SectionGeneriqueLocale
      : null;
    return (
      <>
        <JsonLdGraph schemas={buildGrapheCollaborateur(publique, contenu, { hub: null })} />
        <FicheAvecPalette palette={paletteDe({})}>
          <ProfilCollaborateur
            filAriane
            contactPage={contactPage}
            promesse={false}
            fiche={publique}
            contenu={contenu}
            indexable
            {...(carteFrance ? { carteFrance } : {})}
          />
        </FicheAvecPalette>
        {contenuLocal && SectionLocale && ficheLocale ? (
          <SectionLocale contenu={contenuLocal} code={ficheLocale.code} />
        ) : null}
      </>
    );
  }

  // ── Fiches persona / auteurs en base ───────────────────────────────────
  if (resolu.type !== "auteur") redirect(CIBLE_REPLI);
  const profile = resolu.profil;

  const personJsonLd = profile.slug === "manon" ? buildPersonManonJsonLd(profile) : null;

  return (
    <>
      {personJsonLd ? <JsonLd data={personJsonLd} /> : null}
      {personJsonLd ? <JsonLd data={buildProfilePageAuteurJsonLd(profile)} /> : null}
      {/* VIS / E-E-A-T — fil d'ariane (+ BreadcrumbList JSON-LD) : la fiche
          auteur était la seule page détail sans breadcrumb. Accueil > Équipe >
          Auteur, comme les trois autres branches (l'index /equipe existe). */}
      <Container className="border-border border-b py-3">
        <Breadcrumbs
          items={[
            { href: "/equipe", label: "Équipe" },
            { href: `/equipe/${slug}`, label: profile.displayName },
          ]}
        />
      </Container>
      <Section>
        <Container>
          <header style={{ marginBottom: 32 }}>
            <h1>{profile.displayName}</h1>
            <p>
              <strong>
                {profile.slug === SLUG_PLUME_IA ? LIBELLE_PLUME_IA : profile.jobTitle}
              </strong>
            </p>
            {profile.isPersona && profile.aiGenerated ? (
              <p
                style={{
                  marginTop: 16,
                  padding: 12,
                  background: "var(--color-sand)",
                  borderLeft: "4px solid var(--color-terracotta)",
                  fontSize: 14,
                }}
              >
                <strong>Transparence IA</strong>
                {"\u00a0: "}
                {/* 🔴 Vérification E2E 2026-07-26 — ce repli promettait que les
                    contenus « sont supervisés par l'équipe », alors que le
                    worker publie automatiquement tous les types de contenu sans
                    relecture humaine. Même correction que sur le bandeau IA,
                    /fr/transparence et la charte éditoriale. */}
                {profile.personaDisclaimer ??
                  `${profile.displayName} est un personnage éditorial fictif d'Axion-IA.com. Les contenus signés sont rédigés avec l'aide de l'IA et contrôlés automatiquement avant publication.`}
              </p>
            ) : null}
          </header>

          <figure style={{ margin: "0 0 32px", maxWidth: 420 }}>
            {/* V-04 P2 (Sprint Correctif suite 2026-05-22) — portrait above-the-fold
                = LCP candidate, priority + fetchpriority=high obligatoires. */}
            <Image
              src={profile.photoUrl1024}
              alt={profile.photoAlt ?? `${profile.displayName} — portrait éditorial Axion-IA.com`}
              width={420}
              height={420}
              sizes="(max-width: 640px) 100vw, 420px"
              priority
              style={{ width: "100%", height: "auto", borderRadius: 8 }}
            />
          </figure>

          <article dangerouslySetInnerHTML={{ __html: renderBioMd(profile.bioMd) }} />

          {profile.knowsAbout.length > 0 ? (
            <section style={{ marginTop: 32 }}>
              <h2>Domaines d&apos;expertise</h2>
              <ul>
                {profile.knowsAbout.map((domain) => (
                  <li key={domain}>{domain}</li>
                ))}
              </ul>
            </section>
          ) : null}
        </Container>
      </Section>
    </>
  );
}
