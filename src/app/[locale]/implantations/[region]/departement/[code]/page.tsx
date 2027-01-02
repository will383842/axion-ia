/**
 * Page département : « Collaborateurs Axion-IA.com dans l'Isère » (G5).
 *
 * Chaque département a TOUJOURS sa page (jamais 404) ; `noindex` seulement si elle n'a ni collaborateur publié ni
 * contenu propre et que le drapeau L10 est allumé (`departements-sans-contenu.ts`). Tous les collaborateurs
 * publiés du département, sans plafond ; s'il y en a moins de trois, les plus proches (départements
 * limitrophes, puis région) avec la phrase de la zone voisine. Rendu serveur, aucun JavaScript client.
 * Segment littéral `departement` : aucun conflit avec `[ville]`.
 */
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { CartesCollaborateurs } from "@/components/equipe/CartesCollaborateurs";
import { CarteDepartement, aUnContour } from "@/components/equipe/CarteDepartement";
import { Container } from "@/components/layout/Container";
import { JsonLdGraph } from "@/components/marketing/JsonLdGraph";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { getRegion } from "@/content/regions";
import {
  getRegionByDepartement,
  getVillesCoreByDepartement,
  isVilleIndexable,
} from "@/content/villes/core";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { FicheDepartement } from "@/components/equipe/fiche-departement/FicheDepartement";
import { lireFicheDepartementAffichee } from "@/lib/equipe/fiche-departement-lecture";
import {
  lireGeneriquesDuDepartement,
  lireProvisoiresDuDepartement,
} from "@/lib/equipe/carte-source";
import { listPublishedMembers } from "@/lib/equipe/collaborateurs";
import {
  codeDepartementNormal,
  departementsLimitrophes,
  tousLesCodesDepartement,
} from "@/lib/equipe/departements-limitrophes";
import { departementsHorsIndex } from "@/lib/equipe/departements-sans-contenu";
import type { MembrePublic } from "@/lib/equipe/depuis-membre";
import {
  collaborateursDuDepartement,
  descriptionDepartement,
  nomDepartementAffiche,
  phraseReponseDepartement,
  titreDepartement,
} from "@/lib/equipe/zone-departement";
import { avecApercuACreer, pageACreerNouvelle } from "@/lib/refonte/cles-a-creer";
import { SITE_URL, buildBreadcrumbJsonLd, buildProductMetadata } from "@/lib/seo";
import { APERCUS_LARGES } from "@/lib/seo/apercus-larges";

interface Props {
  params: Promise<{ locale: string; region: string; code: string }>;
}

export const revalidate = 3600;
export const dynamicParams = true;

export function generateStaticParams(): Array<{ region: string; code: string }> {
  const out: Array<{ region: string; code: string }> = [];
  for (const code of tousLesCodesDepartement()) {
    const region = getRegionByDepartement(code);
    if (region) out.push({ region: region.slug, code: code.toLowerCase() });
  }
  return out;
}

/** Département et région cohérents avec l'adresse, sinon `null` (404). */
function resoudre(regionSlug: string, codeBrut: string) {
  const code = codeDepartementNormal(codeBrut);
  const region = code ? getRegionByDepartement(code) : undefined;
  if (!code || !region || region.slug !== regionSlug || !getRegion(regionSlug)) return null;
  return { code, region };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, region: regionSlug, code: codeBrut } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const r = resoudre(regionSlug, codeBrut);
  if (!r) return {};
  const meta = await buildProductMetadata({
    locale,
    path: `/implantations/${r.region.slug}/departement/${r.code.toLowerCase()}`,
    title: titreDepartement(r.code),
    description: descriptionDepartement(r.code),
    alternates: {
      fr: `/implantations/${r.region.slug}/departement/${r.code.toLowerCase()}`,
      en: `/locations/${r.region.slug}/department/${r.code.toLowerCase()}`,
    },
  });
  const horsIndex = (await departementsHorsIndex()).has(r.code);
  const indexable: Metadata = {
    ...meta,
    robots: { index: !horsIndex, follow: true, ...(horsIndex ? {} : APERCUS_LARGES) },
  };
  // Refonte 2027 (clé « departement », à créer dans `pages.ts`) : mêmes balises ; en aperçu admin seulement, `noindex`.
  if (await pageACreerNouvelle("departement", locale)) {
    return avecApercuACreer("departement", indexable);
  }
  return indexable;
}

async function lireMembres(): Promise<MembrePublic[]> {
  // Une panne de base n'est jamais figée en cache comme « aucun collaborateur » : l'erreur
  // remonte, la page n'est pas régénérée et l'ancienne version reste servie.
  try {
    return await listPublishedMembers();
  } catch (e) {
    console.error("[departement] lecture des collaborateurs impossible", e);
    throw e;
  }
}

export default async function DepartementPage({ params }: Props) {
  const { locale, region: regionSlug, code: codeBrut } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const r = resoudre(regionSlug, codeBrut);
  if (!r) notFound();
  setRequestLocale(locale);

  const { code, region } = r;
  const [membres, arrives, ficheLocale, generiques] = await Promise.all([
    lireMembres(),
    // D3 : pages provisoires visibles (interrupteurs allumés seulement) pour la section « arrivés récemment ».
    lireProvisoiresDuDepartement(code),
    lireFicheDepartementAffichee(code),
    // LOCAL-4 : pages génériques visibles, listées dans l'ItemList (elles sont indexables dès qu'elles sont visibles).
    lireGeneriquesDuDepartement(code),
  ]);
  const zone = collaborateursDuDepartement(membres, code);
  // `resoudre` a déjà validé le code : `zone` ne peut pas être nul ici. Une rupture de cet
  // invariant est une erreur de programme (500), jamais un 404 qui masquerait la cause.
  if (!zone) throw new Error(`[departement] zone introuvable pour le code validé ${code}`);
  const nom = nomDepartementAffiche(code);
  const path = `/implantations/${region.slug}/departement/${code.toLowerCase()}`;
  const url = `${SITE_URL}/fr${path}`;
  const phrase = phraseReponseDepartement(code, zone.liste.length);

  const villes = getVillesCoreByDepartement(code)
    .filter((v) => isVilleIndexable(v.slug))
    // Pas de Grenoble hors ville propre : la ville n'est listée que si c'est celle d'un collaborateur.
    .filter((v) => !/grenobl/i.test(v.nameFr) || zone.liste.some((c) => c.lieu === v.nameFr))
    .sort((a, b) => b.population - a.population)
    .slice(0, 12);
  const limitrophes = departementsLimitrophes(code)
    .map((c) => ({ code: c, region: getRegionByDepartement(c) }))
    .filter((d): d is { code: string; region: NonNullable<typeof d.region> } => !!d.region);

  const filAriane = [
    { href: "/implantations", label: "Implantations" },
    { href: `/implantations/${region.slug}`, label: region.nameFr },
    { href: path, label: nom },
  ];
  // Une adresse = une ligne : une page générique déjà remplacée par la page finale n'est pas comptée deux fois.
  const dejaListes = new Set(zone.liste.map((c) => c.slug));
  const elements = [
    ...zone.liste.map((c) => ({ slug: c.slug, nom: c.fiche.nom })),
    ...generiques
      .filter((g) => !dejaListes.has(g.slug))
      .map((g) => ({ slug: g.slug, nom: g.prenom })),
  ];
  const jsonLd = [
    {
      "@type": "ItemList",
      "@id": `${url}#liste`,
      name: titreDepartement(code),
      numberOfItems: elements.length,
      itemListElement: elements.map((c, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: `${SITE_URL}/fr/equipe/${c.slug}`,
        name: c.nom,
      })),
    },
    buildBreadcrumbJsonLd({
      locale: "fr",
      items: [
        { name: "Accueil", href: "/" },
        ...filAriane.map((f) => ({ name: f.label, href: f.href })),
      ],
    }),
  ];

  // Refonte 2027 : seule la présentation change. Tout ce qui précède (collaborateurs, zone voisine, villes,
  // départements voisins, fil d'Ariane, JSON-LD) est transmis tel quel au nouveau corps ; l'ancien rendu suit, inchangé.
  if (await pageACreerNouvelle("departement", locale)) {
    const { CorpsDepartement2027 } = await import("./_v2027/Corps");
    return (
      <CorpsDepartement2027
        code={code}
        nom={nom}
        titre={titreDepartement(code)}
        phrase={phrase}
        region={{ slug: region.slug, nameFr: region.nameFr }}
        liste={zone.liste}
        proches={zone.proches}
        arrives={arrives}
        villes={villes.map((v) => ({ slug: v.slug, nameFr: v.nameFr, region: v.region }))}
        limitrophes={limitrophes.map((d) => ({
          code: d.code,
          nom: nomDepartementAffiche(d.code),
          regionSlug: d.region.slug,
        }))}
        filAriane={filAriane}
        jsonLd={jsonLd}
      />
    );
  }

  const sansPersonne = zone.liste.length === 0;
  return (
    <>
      <JsonLdGraph schemas={jsonLd} />
      <section aria-labelledby="dep-titre" className="bg-halo-warm py-12 sm:py-16">
        <Container>
          <div className="mb-6">
            <Breadcrumbs items={filAriane} emitJsonLd={false} />
          </div>
          <div className="grid items-center gap-8 md:grid-cols-[1fr_auto]">
            <div className="max-w-3xl">
              <h1
                id="dep-titre"
                className="text-fg text-[clamp(2rem,4vw,3.25rem)] leading-[1.08] font-semibold tracking-tight"
              >
                {titreDepartement(code)}
              </h1>
              <p data-reponse className="text-fg-soft mt-5 text-lg leading-relaxed">
                {phrase}
              </p>
            </div>
            {aUnContour(code) ? (
              <CarteDepartement
                departement={code}
                etiquettes={false}
                classe="relative mx-auto h-56 w-56 [&_.cdep-forme]:fill-[var(--color-sand)] [&_.cdep-forme]:stroke-[var(--color-terracotta)] [&_.cdep-svg]:h-full [&_.cdep-svg]:w-full"
              />
            ) : null}
          </div>
        </Container>
      </section>

      <section aria-labelledby="dep-liste" className="py-10 sm:py-12">
        <Container>
          <h2 id="dep-liste" className="text-fg text-2xl font-semibold">
            {sansPersonne ? "Les plus proches de vous" : "Les collaborateurs du département"}
          </h2>
          {zone.liste.length > 0 ? (
            <div className="mt-6">
              <CartesCollaborateurs liste={zone.liste} />
            </div>
          ) : null}
          {zone.proches.length > 0 ? (
            <div className="mt-8">
              <p className="text-fg-soft mb-4 text-base">
                Un collaborateur ou une collaboratrice Axion-IA.com de la zone voisine vous répond.
              </p>
              <CartesCollaborateurs liste={zone.proches} />
            </div>
          ) : null}
          {arrives.length > 0 ? (
            <div className="mt-8" data-provisoires>
              <h3 className="text-fg text-lg font-semibold">
                Ont rejoint l&rsquo;équipe récemment
              </h3>
              <ul className="mt-3 flex flex-wrap gap-2">
                {arrives.map((a) => (
                  <li key={a.slug}>
                    <Link
                      href={{ pathname: "/equipe/[slug]", params: { slug: a.slug } }}
                      className="bg-sand text-fg hover:text-terracotta inline-flex rounded-full px-4 py-2 text-sm font-semibold"
                    >
                      {a.ville ? `${a.prenom}, ${a.ville}` : a.prenom}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {sansPersonne && zone.proches.length === 0 ? (
            <p className="text-fg-soft mt-4 text-base">
              <Link href="/equipe" className="text-terracotta font-semibold underline">
                Voir tous les collaborateurs Axion-IA.com
              </Link>
            </p>
          ) : null}
        </Container>
      </section>

      {ficheLocale ? <FicheDepartement fiche={ficheLocale} /> : null}

      <nav aria-label="Autour de ce département" className="bg-sand py-10">
        <Container>
          <ul className="flex flex-wrap gap-2">
            <li>
              <Link
                href={{ pathname: "/implantations/[region]", params: { region: region.slug } }}
                className="bg-paper text-fg hover:text-terracotta inline-flex rounded-full px-4 py-2 text-sm font-semibold"
              >
                {`Région ${region.nameFr}`}
              </Link>
            </li>
            {limitrophes.map((d) => (
              <li key={d.code}>
                <Link
                  href={{
                    pathname: "/implantations/[region]/departement/[code]",
                    params: { region: d.region.slug, code: d.code.toLowerCase() },
                  }}
                  className="bg-paper text-fg hover:text-terracotta inline-flex rounded-full px-4 py-2 text-sm font-semibold"
                >
                  {nomDepartementAffiche(d.code)}
                </Link>
              </li>
            ))}
            {villes.map((v) => (
              <li key={v.slug}>
                <Link
                  href={{
                    pathname: "/implantations/[region]/[ville]",
                    params: { region: v.region, ville: v.slug },
                  }}
                  className="bg-paper text-fg hover:text-terracotta inline-flex rounded-full px-4 py-2 text-sm font-semibold"
                >
                  {v.nameFr}
                </Link>
              </li>
            ))}
          </ul>
        </Container>
      </nav>
    </>
  );
}
