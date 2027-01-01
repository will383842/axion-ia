/**
 * JSON-LD des fiches « équipe » — un seul `@graph` par page.
 *
 * Deux régimes :
 *  - le dirigeant principal (Williams) DÉLÈGUE à `williams-person.ts`. Son `@id`,
 *    son `sameAs`, son nom et son image y sont posés une fois pour toutes ; les
 *    redécrire ici ferait deux sources pour la même entité. `founderUrl()` et
 *    `FOUNDER_PERSON_ID` restent la source unique ;
 *  - tout autre collaborateur : nœud bâti depuis la fiche PUBLIQUE, jamais la
 *    brute. Le nom de famille n'y paraît nulle part (`name` = `givenName` = prénom, ni
 *    `familyName`).
 *
 * Aucun prix, aucune rue, aucun code postal.
 */

import { BRAND } from "@/lib/brand";
import { urlContactLicenceImages, urlLicenceDesImages } from "@/lib/licence-images";
import { SITE_URL, buildBreadcrumbJsonLd, buildFaqJsonLd } from "@/lib/seo";
import { buildSpeakableSpecification } from "@/lib/seo/speakable-universal";
import {
  buildPersonWilliamsJsonLd,
  buildProfilePageWilliamsJsonLd,
} from "@/lib/seo/williams-person";
import { SLUG_DIRIGEANT_PRINCIPAL } from "@/lib/equipe";
import { LIBELLE_PLUME_IA, idNoeudPlumeIa } from "@/lib/seo/plume-ia";
import { nomDepartementSansArticle, nomRegionDuDepartement } from "@/lib/equipe/departements";
import { getRegionByDepartement } from "@/content/villes/core";
import { codeDepartementNormal } from "@/lib/equipe/departements-limitrophes";
import { zoneIntervention } from "@/lib/equipe/zone-intervention";
import { codeDepartementConnu, regionsFrance, villeAffichable } from "@/lib/equipe/presence";
import type { ContenuFiche, FichePublique } from "@/lib/equipe";
import type { ContenuV2 } from "@/lib/equipe/contenu";
import { titreFiche } from "@/lib/equipe/reponse-courte";

type Noeud = Record<string, unknown>;

const ORGANISATION = { "@id": `${SITE_URL}/#organization` } as const;

function estWilliams(fiche: Pick<FichePublique, "slug" | "estDirigeantPrincipal">): boolean {
  return fiche.estDirigeantPrincipal && fiche.slug === SLUG_DIRIGEANT_PRINCIPAL;
}

/** URL absolue de la fiche (FR uniquement : la route 404 hors FR). */
export function urlFiche(slug: string): string {
  return `${BRAND.url}/fr/equipe/${slug}`;
}

export function idPersonne(slug: string): string {
  return `${urlFiche(slug)}#person`;
}

function nonVide(valeur: string | undefined | null): valeur is string {
  return typeof valeur === "string" && valeur.trim().length > 0;
}

/**
 * Zones d'intervention : la France entière puis les régions de France ;
 * pour un collaborateur, sa ville ou son département SEULEMENT s'ils sont connus. Le filtrage des villes écartées est fait
 * en amont par `fichePublique` ; jamais de code inventé.
 */
export function buildAreaServed(
  lieu: { ville?: string | null | undefined; departement?: string | null | undefined } = {},
): ReadonlyArray<Noeud> {
  const zones: Noeud[] = [
    { "@type": "Country", name: "France" },
    ...regionsFrance().map((name) => ({ "@type": "AdministrativeArea", name })),
  ];
  const ville = villeAffichable(lieu.ville);
  if (ville) zones.push({ "@type": "City", name: ville });
  const dep = codeDepartementConnu(lieu.departement);
  const nomDep = dep ? nomDepartementSansArticle(dep) : null;
  if (nomDep) zones.push({ "@type": "AdministrativeArea", name: nomDep });
  return zones;
}

/** Ce que le collaborateur fait connaître : les sujets d'un dirigeant, jamais un métier qu'il exercerait. */
export const SUJETS_COLLABORATEUR: ReadonlyArray<string> = [
  "IA en entreprise",
  "formation à l'IA",
  "automatisation",
];

/** Pages internes vers lesquelles la fiche de Williams pointe (toutes présentes dans le routage). */
const LIENS_SIGNIFICATIFS = ["/journee-ia", "/implementation", "/formations", "/equipe"] as const;

/** `jobTitle` avec « .com », sans le mot « réseau » (règle de Will, relecture L3 du 08/12/2026) ; remplace la décision n° 50. */
function jobTitleV2(accord: FichePublique["accord"]): string {
  return accord === "f"
    ? "Collaboratrice d'Axion-IA.com"
    : accord === "m"
      ? "Collaborateur d'Axion-IA.com"
      : "Collaborateur d'Axion-IA.com";
}

function departementSansArticle(code: string | undefined): string | null {
  return nomDepartementSansArticle(code);
}

/**
 * Lieu de la personne (fiche v2) : ville affichée, contenue dans son département, lui-même contenu dans sa
 * région ; ville masquée : le département seul. Jamais de `PostalAddress`. Département ou région inconnus :
 * le niveau est omis, jamais deviné.
 */
function workLocationV2(fiche: FichePublique): Noeud | null {
  const dep = departementSansArticle(fiche.departement);
  if (fiche.ville) {
    const region = nomRegionDuDepartement(fiche.departement);
    const regionNoeud: Noeud | null = region
      ? { "@type": "AdministrativeArea", name: region }
      : null;
    const depNoeud: Noeud | null = dep
      ? {
          "@type": "AdministrativeArea",
          name: dep,
          ...(regionNoeud ? { containedInPlace: regionNoeud } : {}),
        }
      : null;
    const parent = depNoeud ?? regionNoeud;
    return {
      "@type": "City",
      name: fiche.ville,
      ...(parent ? { containedInPlace: parent } : {}),
    };
  }
  return dep ? { "@type": "AdministrativeArea", name: dep } : null;
}

/**
 * Zone servie (fiche v2) : la ville si elle est affichée (`fiche.ville` est vide sinon : règle RGPD B1), le
 * département, la région, puis « France » (la personne intervient partout en France). Ville masquée :
 * département, région et ses grandes villes (G9), puis France. Jamais de `LocalBusiness` ni d'adresse.
 */
export function areaServedV2(fiche: FichePublique): Noeud[] {
  const zones: Noeud[] = [];
  const dep = departementSansArticle(fiche.departement);
  if (fiche.ville) zones.push({ "@type": "City", name: fiche.ville });
  // Ville = département (Paris) : une seule entrée, la ville.
  if (dep && dep.trim().toLowerCase() !== (fiche.ville ?? "").trim().toLowerCase()) {
    zones.push({ "@type": "AdministrativeArea", name: dep });
  }
  // G9 : toute la région, puis ses grandes villes (la ville masquée n'y figure jamais : `fiche.ville` est
  // vide, et les grandes villes sont des données publiques de la région).
  const zone = zoneIntervention({
    departement: fiche.departement,
    ville: fiche.ville,
    afficherVille: true,
  });
  if (zone) {
    zones.push({ "@type": "AdministrativeArea", name: zone.regionNom });
    for (const v of zone.villes) zones.push({ "@type": "City", name: v.nom });
  }
  zones.push({ "@type": "Country", name: "France" });
  const vus = new Set<string>();
  return zones.filter((n) => {
    const cle = `${String(n["@type"])}|${String(n["name"]).toLowerCase()}`;
    if (vus.has(cle)) return false;
    vus.add(cle);
    return true;
  });
}

/**
 * `ImageObject` complet du portrait (C3) : adresse 1024 WebP de la photo publique, toujours absolue.
 * Licence (décision de Will, 13/12/2026) : « © Axion-IA.com, réutilisation sur demande » ; `license` renvoie
 * aux mentions légales, `acquireLicensePage` au contact. Aucun `creator` : l'auteur de la photo n'est pas connu.
 */
function imagePortraitV2(
  fiche: FichePublique,
  photo: NonNullable<FichePublique["photo"]>,
  url: string,
  lieu: Noeud | null,
): Noeud {
  const adresse = `${SITE_URL}${photo.src}`;
  const legende = titreFiche(fiche);
  return {
    "@type": "ImageObject",
    "@id": `${url}#portrait`,
    url: adresse,
    contentUrl: adresse,
    width: photo.largeur,
    height: photo.hauteur,
    ...(photo.src.endsWith(".webp") ? { encodingFormat: "image/webp" } : {}),
    caption: photo.alt || legende,
    name: legende,
    creditText: "Axion-IA.com",
    copyrightNotice: "© Axion-IA.com, réutilisation sur demande",
    license: urlLicenceDesImages(),
    acquireLicensePage: urlContactLicenceImages(),
    representativeOfPage: true,
    ...(lieu ? { contentLocation: lieu } : {}),
  };
}

/**
 * Nœud Person d'une fiche v2 : prénom seul, rattachement par `affiliation`, aucune donnée de contact,
 * aucun `sameAs`, `worksFor`, `disambiguatingDescription`, `address`, `email`, `telephone`.
 */
function buildPersonV2(fiche: FichePublique, contenu: ContenuFiche, v2: ContenuV2): Noeud {
  const url = urlFiche(fiche.slug);
  const lieu = workLocationV2(fiche);
  const secteurs = [...v2.secteurs.map((s) => s.nom), ...(v2.autresSecteurs ?? [])].filter(nonVide);
  const langues = v2.langues.filter(nonVide);
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": idPersonne(fiche.slug),
    name: fiche.nom,
    givenName: fiche.nom,
    jobTitle: jobTitleV2(fiche.accord),
    ...(nonVide(fiche.reponseQui) ? { description: fiche.reponseQui } : {}),
    url,
    mainEntityOfPage: { "@id": `${url}#profilepage` },
    // L'`@id` `#portrait` est celui que cite `primaryImageOfPage` ; le nœud l'ajoute en place tant
    // qu'aucun autre nœud du graphe ne définit l'image (pas de référence orpheline).
    ...(fiche.photo
      ? {
          image: imagePortraitV2(fiche, fiche.photo, url, lieu),
        }
      : {}),
    knowsAbout: [...new Set([...SUJETS_COLLABORATEUR, ...secteurs])],
    ...(langues.length > 0 ? { knowsLanguage: langues } : {}),
    affiliation: ORGANISATION,
    // Rôle daté, invisible : la personne fait partie de l'équipe sans être employée (jamais `worksFor`,
    // `employee` ni `alumniOf`, ADR A11). `startDate` : le MOIS de la contresignature (AAAA-MM), jamais
    // le jour, et seulement si le contrat est contresigné.
    memberOf: {
      "@type": "OrganizationRole",
      memberOf: ORGANISATION,
      roleName: jobTitleV2(fiche.accord),
      ...(v2.arrivee ? { startDate: v2.arrivee.aaaaMm } : {}),
    },
    ...(lieu ? { workLocation: lieu } : {}),
    areaServed: areaServedV2(fiche),
  };
}

/** Nœud Person d'un collaborateur. */
export function buildPersonCollaborateurJsonLd(fiche: FichePublique, contenu: ContenuFiche): Noeud {
  // `@id`, `sameAs` et le reste viennent de `williams-person.ts` (non modifié) ; seul `areaServed`
  // est ajouté ici, faute de l'y trouver.
  if (estWilliams(fiche)) {
    const williams = buildPersonWilliamsJsonLd("fr") as Noeud;
    return "areaServed" in williams ? williams : { ...williams, areaServed: buildAreaServed() };
  }
  if (contenu.v2) return buildPersonV2(fiche, contenu, contenu.v2);
  const url = urlFiche(fiche.slug);
  const lieu = fiche.ville ?? undefined;
  const competences = (contenu.competences ?? []).filter(nonVide);
  // LinkedIn : `contenu.liens.linkedin` n'est posé par l'adaptateur qu'avec le consentement LinkedIn
  // daté de la personne. Sans consentement, aucun `sameAs`.
  const sameAs: string[] = nonVide(contenu.liens.linkedin) ? [contenu.liens.linkedin] : [];
  const noeud: Noeud = {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": idPersonne(fiche.slug),
    name: fiche.nom,
    // Prénom seul (jamais `familyName`).
    givenName: fiche.nom,
    ...(fiche.categorie === "apporteur"
      ? { jobTitle: jobTitleV2(fiche.accord) }
      : nonVide(fiche.fonction)
        ? { jobTitle: fiche.fonction }
        : {}),
    ...(nonVide(fiche.reponseQui) ? { description: fiche.reponseQui } : {}),
    url,
    mainEntityOfPage: { "@id": `${url}#profilepage` },
    ...(fiche.photo
      ? {
          image: {
            "@type": "ImageObject",
            "@id": `${url}#portrait`,
            url: `${SITE_URL}${fiche.photo.src}`,
            contentUrl: `${SITE_URL}${fiche.photo.src}`,
            width: fiche.photo.largeur,
            height: fiche.photo.hauteur,
            caption: fiche.photo.alt || titreFiche(fiche),
            creditText: "Axion-IA.com",
            copyrightNotice: "© Axion-IA.com, réutilisation sur demande",
            license: urlLicenceDesImages(),
            acquireLicensePage: urlContactLicenceImages(),
          },
        }
      : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    ...(fiche.categorie === "apporteur"
      ? { knowsAbout: [...new Set([...SUJETS_COLLABORATEUR, ...competences])] }
      : competences.length > 0
        ? { knowsAbout: competences }
        : {}),
    // Un collaborateur indépendant est affilié au réseau ; il ne « travaille pas pour » Axion-IA.com (contrat art. 1 et 2, ADR A11). Seul Williams porte worksFor.
    affiliation: ORGANISATION,
    memberOf: ORGANISATION,
    ...(lieu
      ? {
          workLocation: {
            "@type": "Place",
            name: lieu,
            address: { "@type": "PostalAddress", addressLocality: lieu, addressCountry: "FR" },
          },
        }
      : {}),
  };
  return noeud;
}

/** `ProfilePage` : « cette URL EST la page de cette personne ». */
export function buildProfilePageCollaborateurJsonLd(
  fiche: FichePublique,
  contenu: ContenuFiche,
): Noeud {
  if (estWilliams(fiche)) {
    return {
      ...buildProfilePageWilliamsJsonLd(),
      significantLink: LIENS_SIGNIFICATIFS.map((chemin) => `${SITE_URL}/fr${chemin}`),
    };
  }
  const url = urlFiche(fiche.slug);
  const id = { "@id": idPersonne(fiche.slug) };
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    "@id": `${url}#profilepage`,
    url,
    inLanguage: "fr",
    // Un collaborateur : jamais son intitulé libre, le titre de la fiche (« Gaëlle, collaboratrice Axion-IA.com à Nantes »).
    name:
      fiche.categorie === "apporteur"
        ? titreFiche(fiche)
        : `${fiche.nom}${fiche.fonction ? ` — ${fiche.fonction}` : ""}`,
    ...(nonVide(fiche.reponseQui) ? { description: fiche.reponseQui } : {}),
    ...(contenu.publishedAt ? { dateCreated: contenu.publishedAt } : {}),
    dateModified: contenu.dateMiseAJour,
    isPartOf: { "@type": "WebSite", "@id": `${SITE_URL}/#website` },
    about: id,
    mainEntity: id,
    ...(fiche.photo ? { primaryImageOfPage: { "@id": `${url}#portrait` } } : {}),
    breadcrumb: { "@id": `${url}#breadcrumb` },
    publisher: ORGANISATION,
    // Seulement des sélecteurs présents dans le DOM de la fiche : le `<h1>` et la réponse du héros (`.speakable`).
    speakable: buildSpeakableSpecification({ selectors: ["h1", ".speakable"] }),
  };
}

/**
 * `ProfilePage` d'une page « auteur » de la base (la plume IA) : même règle que pour toute page de
 * personne, `mainEntity` = le nœud déjà émis sur la page (`idNoeudPlumeIa`).
 */
export function buildProfilePageAuteurJsonLd(profil: {
  slug: string;
  displayName: string;
  updatedAt?: Date | null;
}): Noeud {
  const url = urlFiche(profil.slug);
  const id = { "@id": idNoeudPlumeIa(SITE_URL) };
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    "@id": `${url}#profilepage`,
    url,
    inLanguage: "fr",
    name: LIBELLE_PLUME_IA,
    ...(profil.updatedAt ? { dateModified: profil.updatedAt.toISOString() } : {}),
    isPartOf: { "@type": "WebSite", "@id": `${SITE_URL}/#website` },
    about: id,
    mainEntity: id,
    publisher: ORGANISATION,
  };
}

/** Hub du type de la personne, quand il est INDEXABLE (N ≥ 2) : un niveau de plus au fil d'Ariane. */
export interface HubParentFiche {
  /** Adresse du hub, sans la locale : `/equipe/<hubSlug>`. */
  readonly href: string;
  /** Libellé public du type (affiché tel quel). */
  readonly libelle: string;
}

/** Fil d'ariane : Accueil > Équipe > {nom}, ou Accueil > Équipe > {hub} > {nom} si le hub du type est indexable. */
export function buildBreadcrumbCollaborateurJsonLd(
  fiche: Pick<FichePublique, "slug" | "nom">,
  hub?: HubParentFiche | null,
) {
  return buildBreadcrumbJsonLd({
    locale: "fr",
    items: [
      { name: "Accueil", href: "/" },
      { name: "Équipe", href: "/equipe" },
      ...(hub ? [{ name: hub.libelle, href: hub.href }] : []),
      { name: fiche.nom, href: `/equipe/${fiche.slug}` },
    ],
  }) as unknown as Noeud;
}

/**
 * Second fil d'Ariane, GÉOGRAPHIQUE (G4) : Accueil > Implantations > Région > Département > Ville > Prénom.
 * Seules les pages qui existent sont citées : la région et le département (`/fr/implantations/<région>` et
 * `/fr/implantations/<région>/departement/<code>`), la ville seulement si sa page est indexée
 * (`contenu.v2.villeIndexee`, ville non masquée). Sans lieu connu : `null` (aucun nœud).
 *
 * En attente de décision G4 : NON ajouté au graphe de la fiche (le JSON-LD décrit ce qui est visible, et aucun
 * fil géographique n'est affiché ; un second `BreadcrumbList` pouvait remplacer le fil Équipe dans Google).
 */
export function buildBreadcrumbGeographiqueJsonLd(
  fiche: Pick<FichePublique, "slug" | "nom" | "departement" | "ville">,
  contenu: Pick<ContenuFiche, "v2">,
): Noeud | null {
  const code = codeDepartementNormal(fiche.departement);
  const region = code ? getRegionByDepartement(code) : undefined;
  if (!code || !region) return null;
  const nomDep = nomDepartementSansArticle(code);
  const ville = contenu.v2?.villeIndexee;
  const items = [
    { name: "Accueil", href: "/" },
    { name: "Implantations", href: "/implantations" },
    { name: region.nameFr, href: `/implantations/${region.slug}` },
    ...(nomDep
      ? [
          {
            name: nomDep,
            href: `/implantations/${region.slug}/departement/${code.toLowerCase()}`,
          },
        ]
      : []),
    ...(nomDep && ville && ville.regionSlug === region.slug && fiche.ville
      ? [{ name: fiche.ville, href: `/implantations/${region.slug}/${ville.slug}` }]
      : []),
    { name: fiche.nom, href: `/equipe/${fiche.slug}` },
  ];
  return {
    ...(buildBreadcrumbJsonLd({ locale: "fr", items }) as unknown as Noeud),
    "@id": `${urlFiche(fiche.slug)}#breadcrumb-geographique`,
  };
}

/**
 * Le `@graph` complet d'une fiche : Person, ProfilePage, BreadcrumbList et
 * FAQPage seulement s'il y a des réponses réelles (auteur = la personne de la fiche).
 */
export function buildGrapheCollaborateur(
  fiche: FichePublique,
  contenu: ContenuFiche,
  options?: {
    /** @deprecated Ignoré depuis le 13/12/2026 : la FAQ ne dépend plus de l'ancienne indexabilité. */
    readonly indexable?: boolean;
    /** Hub indexable du type de la personne : le fil d'Ariane passe à 4 niveaux. */
    readonly hub?: HubParentFiche | null;
  },
): ReadonlyArray<Noeud> {
  // Fiche v2 : seules les réponses de la personne sont balisées, et seulement s'il y en a au moins 3.
  // Les questions d'intention localisée (origine « locale ») sont balisées aussi : leur texte est visible tel quel.
  const personnes = contenu.v2 ? contenu.faq.filter((q) => q.origine === "personne") : contenu.faq;
  const vues = new Set<string>();
  const faq = (
    contenu.v2
      ? contenu.faq.filter(
          (q) => q.origine === "personne" || q.origine === "locale" || q.origine === "client",
        )
      : contenu.faq
  ).filter((q) => {
    const cle = q.question.trim().toLowerCase();
    if (vues.has(cle)) return false;
    vues.add(cle);
    return true;
  });
  const seuilFaq = contenu.v2 ? 3 : 1;
  // Les questions « client » (besoin + ville) suffisent à elles seules : elles sont toutes visibles telles quelles.
  const clients = contenu.faq.filter((q) => q.origine === "client").length;
  return [
    buildPersonCollaborateurJsonLd(fiche, contenu),
    buildProfilePageCollaborateurJsonLd(fiche, contenu),
    buildBreadcrumbCollaborateurJsonLd(fiche, options?.hub),
    ...(personnes.length >= seuilFaq || clients >= 2
      ? [
          {
            ...(buildFaqJsonLd({
              items: faq.map((q) => ({ question: q.question, answer: q.answer })),
              authorId: idPersonne(fiche.slug),
              dateModified: contenu.dateMiseAJour,
            }) as unknown as Noeud),
            "@id": `${urlFiche(fiche.slug)}#faq`,
            isPartOf: { "@id": `${urlFiche(fiche.slug)}#profilepage` },
          },
        ]
      : []),
  ];
}
