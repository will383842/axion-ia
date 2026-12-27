/**
 * Pages de recrutement d'apporteurs : `/fr/devenir-commercial-ia/guide/<sujet>` (deux segments, pour ne pas être
 * renvoyées par `proxy.ts`). Page fermée ou inconnue : 404, sauf aperçu administrateur (toujours `noindex`).
 * Tout est chargé à la demande ; aucun module client.
 */
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

export const dynamicParams = true;
export const revalidate = 3600;

export async function generateStaticParams() {
  const { pagesOuvertes } = await import("@/features/pages-apporteurs/publication");
  return (await pagesOuvertes()).map(({ entree }) => ({ locale: "fr", slug: entree.slug }));
}

async function resoudre(locale: string, slug: string) {
  if (locale !== "fr") return null;
  const [{ entreeParSlug }, publication] = await Promise.all([
    import("@/features/pages-apporteurs/registre"),
    import("@/features/pages-apporteurs/publication"),
  ]);
  const entree = entreeParSlug(slug);
  if (!entree) return null;
  const { etatPourSujet } = await import("@/features/pages-apporteurs/vagues/etat-effectif");
  const etat = await etatPourSujet(slug);
  const ouverte = await publication.pageOuverteParSlug(slug, etat);
  if (ouverte) return { ...ouverte, apercu: false, etat };
  const { lireApercu } = await import("@/lib/refonte/apercu");
  if (!(await lireApercu())) return null;
  const page = await publication.lireContenu(slug);
  if (!page || !(await publication.gabaritExiste(entree.famille))) return null;
  return { entree, page, apercu: true, etat };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const r = await resoudre(locale, slug);
  if (!r) return {};
  const [{ metadonnees }, { developper }, { chiffresPages }] = await Promise.all([
    import("@/features/pages-apporteurs/seo"),
    import("@/features/pages-apporteurs/jetons"),
    import("@/features/pages-apporteurs/chiffres"),
  ]);
  return metadonnees(developper(r.page, chiffresPages()), r.apercu);
}

export default async function PageGuideApporteur({ params }: Props) {
  const { locale, slug } = await params;
  const r = await resoudre(locale, slug);
  if (!r) notFound();
  setRequestLocale(locale);
  const [{ PageApporteurs }, { pagesOuvertes }] = await Promise.all([
    import("@/features/pages-apporteurs/gabarits/Page"),
    import("@/features/pages-apporteurs/publication"),
  ]);
  const ouvertes = (await pagesOuvertes(r.etat)).map((p) => ({
    slug: p.entree.slug,
    nom: p.page.fil,
  }));
  return <PageApporteurs page={r.page} entree={r.entree} ouvertes={ouvertes} />;
}
