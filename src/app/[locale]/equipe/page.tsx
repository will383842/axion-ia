/**
 * Hub `/fr/equipe` — « L'équipe d'Axion-IA.com ».
 *
 * Liste les personnes par catégorie (une catégorie vide n'a pas de section) : Williams
 * (statique, toujours en tête de Direction) puis les collaborateurs publiés en base. La carte
 * de France reçoit les points `listMapPoints()` ; sur la base stub : Williams seul, sans carte.
 *
 * FR uniquement, comme les fiches qu'il liste. Server Component, aucun JS client.
 */

import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { JsonLdGraph } from "@/components/marketing/JsonLdGraph";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { HubShell } from "@/components/equipe/hub-maquette/HubShell";
import { CarteHub } from "@/components/equipe/hub-maquette/CarteHub";
import {
  HeroHub,
  SectionCarte,
  SectionDirection,
  SectionFaq,
  SectionPersonnes,
  SectionPrestations,
  SectionRejoindre,
  Transparence,
  type GroupePersonnes,
} from "@/components/equipe/hub-maquette/SectionsHub";
import { buildProductMetadata } from "@/lib/seo";
import { buildEquipeHubJsonLd } from "@/lib/seo/equipe-hub-jsonld";
import { FOUNDER } from "@/lib/brand";
import { preparerCarte } from "@/components/equipe/carte-donnees";
import { lireCarteCollaborateurs } from "@/lib/equipe/carte-source";
import type { Categorie } from "@/lib/equipe/types";
import { construireHubEquipe } from "@/lib/equipe/hub";
import { dateMajHub } from "@/lib/equipe/date-maj-hub";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { pastilleHub } from "@/lib/equipe/accords-hub";
import { listPublishedMembers } from "@/lib/equipe/collaborateurs";
import { generiquesIndexables, listFichesProvisoires } from "@/lib/equipe/provisoire-lecture";
import { lireHubsIndexables } from "@/lib/equipe/hubs-type-lecture";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import {
  HUB_APPORTEURS_LIEN,
  HUB_STATUT_LIGNE,
  HUB_DATE_MAJ,
  HUB_FAQ,
  HUB_META_DESCRIPTION,
  HUB_META_TITRE,
  HUB_REJOINDRE_TEXTE,
  HUB_REJOINDRE_TITRE,
  HUB_REPONSE,
  HUB_TITRE,
  HUB_TRANSPARENCE_TEXTE,
} from "@/content/equipe/hub";

export const revalidate = 3600;

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale) || locale !== "fr") return {};
  // Refonte 2027 : métadonnées de la nouvelle version si la clé vaut « nouvelle » ou en aperçu admin (noindex).
  if (await pageNouvelle("equipe-hub", locale)) {
    const { metaEquipe2027 } = await import("./_v2027/meta-2027");
    return avecApercu("equipe-hub", await metaEquipe2027());
  }
  return buildProductMetadata({
    locale,
    path: "/equipe",
    // Le titre porte la marque : pas de second « · Axion-IA.com » apposé.
    title: HUB_META_TITRE,
    description: HUB_META_DESCRIPTION,
    alternates: { fr: "/equipe" },
  });
}

export default async function HubEquipePage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale) || locale !== "fr") notFound();
  setRequestLocale(locale as Locale);

  // Lectures stub-aware : sur la base stub, `[]` sans appeler Prisma (Williams reste présent).
  const [membres, laCarte, miniFiches, hubsType, provisoires] = await Promise.all([
    listPublishedMembers(),
    // G7 : la carte vient de la source unique (cache `carte-collaborateurs`, expiré à chaque publication).
    lireCarteCollaborateurs(),
    // Petite fiche de la carte : éteinte par défaut (`equipe.mini_fiche_carte`), visible au plus tard 1 h après (ISR).
    interrupteurEquipeActif(CLES_EQUIPE.miniFicheCarte),
    // F2 : hubs par type INDEXABLES (N ≥ 2) ; interrupteur `equipe.hubs_par_type` éteint → `[]`, page inchangée.
    lireHubsIndexables(),
    // Pages génériques (sous `equipe.page_provisoire`) : dans la liste « Les collaborateurs », sans toucher à la carte.
    listFichesProvisoires().catch(() => []),
  ]);
  const logoPhoto = await interrupteurEquipeActif(CLES_EQUIPE.logoPhoto).catch(() => false);
  // Section → hub de son type, seulement quand le type de la base correspond exactement à la catégorie.
  const hubDeSection = (id: string): string | null =>
    hubsType.find((h) => h.type.slug.replaceAll("_", "-") === id)?.hubSlug ?? null;
  // L'interrupteur « Pages génériques dans Google » ne touche que l'ItemList JSON-LD, jamais la liste visible.
  const genIndexables = await generiquesIndexables();
  const hub = construireHubEquipe(membres, [], logoPhoto, undefined, provisoires, genIndexables);
  const { sections, indexables } = hub;
  // Une seule date, visible ET JSON-LD : la plus récente des fiches listées (repli fixe si aucune).
  // Jamais avant HUB_DATE_MAJ (dernière retouche des textes du hub) : les dates AAAA-MM-JJ se trient en texte.
  const dateMaj = [
    dateMajHub(
      membres.filter((m) => sections.some((s) => s.fiches.some((f) => f.slug === m.slug))),
      HUB_DATE_MAJ,
    ),
    HUB_DATE_MAJ,
  ].sort()[1]!;
  const fichesCarte = laCarte.fiches;
  // Le titre de la carte n'est rendu que si au moins un point est réellement placé.
  const carte = preparerCarte(fichesCarte, [], { avecDirigeant: false });
  const pointsCarte = carte.total;
  const nbVilles = carte.regions.reduce((n, r) => n + r.villes.length, 0);
  // Williams est présenté dans « Qui dirige » : il ne compte pas parmi les collaborateurs de la grille.
  const fichesCompteur = sections.flatMap((s) => s.fiches).filter((f) => !f.estDirigeantPrincipal);
  // Pastille : les personnes PLACÉES sur la carte (pas les fiches listées), et les lieux où elles sont.
  // Le nombre et l'accord viennent des mêmes personnes ; sans point placé, la pastille reprend la liste.
  const { nombre: nbCollaborateurs, accords: accordsPastille } = pastilleHub(
    carte.amas.flatMap((a) => a.personnes).map((f) => f.accord),
    fichesCompteur.map((f) => f.accord),
  );
  const groupes: GroupePersonnes[] = sections.map(({ categorie, fiches: groupe }) => {
    const hubSection = hubDeSection(categorie.id);
    return {
      categorie: { id: categorie.id as Categorie, libellePluriel: categorie.libellePluriel },
      fiches: groupe,
      lienHub: hubSection ? `/${locale}/equipe/${hubSection}` : null,
    };
  });

  // Refonte 2027 : nouveau corps (serveur seulement) derrière la clé « equipe-hub », mêmes lectures que l'ancien.
  // L'ancien code suit, inchangé. Clé « ancienne » et hors aperçu admin = page actuelle.
  if (await pageNouvelle("equipe-hub", locale)) {
    const { CorpsEquipe2027 } = await import("./_v2027/Corps");
    return (
      <CorpsEquipe2027
        donnees={{
          // Le dirigeant a son bloc « Qui dirige » : il n'est pas répété dans la grille.
          groupes: groupes
            .map((g) => ({
              id: g.categorie.id,
              libellePluriel: g.categorie.libellePluriel,
              fiches: g.fiches.filter((f) => !f.estDirigeantPrincipal),
            }))
            .filter((g) => g.fiches.length > 0),
          nbCollaborateurs,
          nbVilles,
          carte:
            pointsCarte > 0 ? (
              <CarteHub
                fiches={fichesCarte}
                miniFiches={miniFiches}
                hrefFiche={(slug) => `/${locale}/equipe/${slug}`}
                taille="grande"
                avecListe
                // Le hub émet déjà son ItemList (indexables seulement) : jamais deux sur la même page.
                jsonLd={false}
              />
            ) : null,
          indexables,
          dateMaj,
        }}
      />
    );
  }

  return (
    <HubShell>
      <JsonLdGraph schemas={buildEquipeHubJsonLd(indexables, dateMaj)} />
      <HeroHub
        ariane={
          // Le BreadcrumbList est déjà dans le `@graph` unique ci-dessus.
          <Breadcrumbs emitJsonLd={false} items={[{ href: "/equipe", label: "Équipe" }]} />
        }
        titre={HUB_TITRE}
        motAccent="équipe"
        reponse={HUB_REPONSE}
        majIso={dateMaj}
        nbCollaborateurs={nbCollaborateurs}
        accordsCollaborateurs={accordsPastille}
        nbVilles={nbVilles}
        carteDispo={pointsCarte > 0}
        appelHref="/appel"
        appelPlausible="plausible-event-name=Appel+clic plausible-event-depuis=equipe-hub"
        libelleAppel="Réserver un appel avec Axion-IA.com"
      />

      {pointsCarte > 0 ? (
        <SectionCarte
          idTitre="equipe-carte-titre"
          titre="Où sont les collaborateurs d'Axion-IA.com"
          motAccent="collaborateurs"
        >
          <CarteHub
            fiches={fichesCarte}
            miniFiches={miniFiches}
            hrefFiche={(slug) => `/${locale}/equipe/${slug}`}
            taille="grande"
            avecListe
            // Cette page émet déjà son propre ItemList : jamais deux sur la même page.
            jsonLd={false}
          />
        </SectionCarte>
      ) : null}

      <SectionPersonnes
        groupes={groupes}
        locale={locale}
        appelHref="/fr/appel"
        lienJoindre={{ href: "/devenir-commercial-ia", libelle: HUB_APPORTEURS_LIEN }}
      />

      <SectionDirection avecSiege />

      <SectionPrestations />

      <SectionRejoindre
        titre={HUB_REJOINDRE_TITRE}
        motAccent="équipe"
        texte={HUB_REJOINDRE_TEXTE}
        lien={HUB_APPORTEURS_LIEN}
        href="/devenir-commercial-ia"
        lienSecondaire={{ href: "/carrieres", libelle: "Voir les offres de la page Carrières" }}
      />

      <div id="axion-faq">
        {/* FAQPage déjà émis dans le `@graph` du hub. */}
        <SectionFaq items={HUB_FAQ} />
      </div>

      <Transparence texte={HUB_TRANSPARENCE_TEXTE} statut={HUB_STATUT_LIGNE}>
        {" "}
        <Link
          href={{ pathname: "/equipe/[slug]", params: { slug: FOUNDER.slug } }}
          className="text-terracotta underline"
        >
          Voir la fiche de Williams Jullin
        </Link>
        .
      </Transparence>
    </HubShell>
  );
}
