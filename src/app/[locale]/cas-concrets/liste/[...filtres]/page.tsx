import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { casConcretsAllumes } from "@/lib/cas-concrets/cle";
import { lireSegments } from "@/lib/cas-concrets/liste";

/**
 * Vues filtrées et pages suivantes du hub des cas concrets (refonte 2027) :
 * `/fr/cas-concrets/liste/gain-…/secteur-…/fonction-…/taille-…/page-N`, segments dans cet ordre, tous facultatifs.
 * De VRAIS liens, donc utilisable sans JavaScript ; pages statiques (les combinaisons sont construites à la demande,
 * puis gardées). ROUTE FERMÉE : clé « cas-concrets » éteinte = 404. Français seulement.
 */
interface Props {
  params: Promise<{ locale: string; filtres: string[] }>;
}

export const revalidate = 3600;
export const dynamicParams = true;

export async function generateStaticParams() {
  if (!casConcretsAllumes()) return [];
  const { vuesStatiques } = await import("../../_v2027/donnees");
  return vuesStatiques().map((filtres) => ({ locale: "fr", filtres }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, filtres } = await params;
  const lu = lireSegments(filtres);
  if (locale !== "fr" || !casConcretsAllumes() || !lu)
    return { robots: { index: false, follow: false } };
  const [{ metaListe }, { nomsDesFiltres }] = await Promise.all([
    import("../../_v2027/meta"),
    import("../../_v2027/donnees"),
  ]);
  return metaListe({ ...lu, noms: nomsDesFiltres(lu.filtres) });
}

export default async function ListeCasConcretsPage({ params }: Props) {
  const { locale, filtres } = await params;
  if (locale !== "fr" || !casConcretsAllumes()) notFound();
  setRequestLocale(locale);
  const lu = lireSegments(filtres);
  if (!lu) notFound();
  const [{ donneesHub }, { HubCasConcrets }, { etatEffectif }] = await Promise.all([
    import("../../_v2027/donnees"),
    import("../../_v2027/Hub"),
    import("@/lib/cas-concrets/etat-effectif"),
  ]);
  const donnees = donneesHub(lu.filtres, lu.page, await etatEffectif());
  if (!donnees) notFound();
  return <HubCasConcrets {...donnees} />;
}
