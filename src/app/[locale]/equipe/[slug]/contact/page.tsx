/**
 * [E1b] Sous-page de contact d'un collaborateur : `/fr/equipe/<slug>/contact`.
 *
 * `noindex`, hors plan du site, lue à chaque visite (`force-dynamic`) : l'interrupteur
 * `equipe.contact_page` y prend effet sous 30 s. Éteint, ou fiche non publiée, ou locale ≠ fr : 404.
 * Le formulaire est celui du site ; l'action liée au slug décide seule du rattachement.
 */
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Container } from "@/components/layout/Container";
import { AvatarInitiales } from "@/components/equipe/AvatarInitiales";
import { paletteCarte } from "@/components/equipe/libelle-role";
import type { FichePublique } from "@/lib/equipe";
import { UnifiedContactForm } from "@/components/forms/UnifiedContactForm";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { routing, type Locale } from "@/i18n/routing";
import { buildProductMetadata, SITE_URL } from "@/lib/seo";
import { resoudreFicheEquipe } from "@/lib/equipe/collaborateurs";
import { depuisDeLaFiche } from "@/lib/equipe/contact-fiche";
import { ficheDepuisMembre } from "@/lib/equipe/depuis-membre";
import { fichePublique } from "@/lib/equipe/regles";
import { titreFiche } from "@/lib/equipe/reponse-courte";
import { interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { submitContactEquipeAction } from "@/features/unified-contact/actions-equipe";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

const LIGNE_STATUT =
  "Les collaborateurs d'Axion-IA.com exercent sous leur propre statut professionnel.";

interface Contexte {
  slug: string;
  prenom: string;
  accord: "f" | "m" | "n";
  titreComplet: string;
  fiche: FichePublique;
}

/** La fiche publiée d'un collaborateur du réseau, ou `null` (interrupteur éteint compris). */
async function lireContexte(locale: string, slug: string): Promise<Contexte | null> {
  if (!hasLocale(routing.locales, locale) || locale !== "fr") return null;
  if (!(await interrupteurEquipeActif("equipe.contact_page"))) return null;
  const resolu = await resoudreFicheEquipe(slug).catch(() => null);
  if (!resolu || resolu.type !== "membre") return null;
  if (resolu.membre.category !== "apporteur") return null;
  try {
    const { fiche } = ficheDepuisMembre(resolu.membre);
    const publique = fichePublique(fiche);
    if (!publique || publique.slug !== slug) return null;
    return {
      slug,
      prenom: publique.nom,
      accord: publique.accord,
      titreComplet: `Écrire à ${titreFiche(publique)}`,
      fiche: publique,
    };
  } catch {
    return null;
  }
}

/** « Écrire à Camille, collaboratrice Axion-IA.com à Lyon » ; au-delà de 60 caractères : « Écrire à Camille ». */
function titreDe(c: Contexte): string {
  return c.titreComplet.length > 60 ? `Écrire à ${c.prenom}` : c.titreComplet;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const c = await lireContexte(locale, slug);
  if (!c) return { robots: { index: false, follow: false } };
  const meta = await buildProductMetadata({
    locale: "fr",
    path: `/equipe/${slug}`,
    title: titreDe(c),
    description: `Écrivez à ${c.prenom} : votre message arrive chez Axion-IA.com, qui vous répond.`,
    alternates: { fr: `/equipe/${slug}` },
  });
  return { ...meta, title: { absolute: titreDe(c) }, robots: { index: false, follow: true } };
}

/**
 * Photo carrée du rappel : `<picture>` sur les variantes à adresse lisible, sans `next/image` (ce composant
 * client ajouterait plusieurs Ko à la route) ; sans photo consentie : avatar à initiales.
 */
function PortraitRappel({ fiche }: { fiche: FichePublique }) {
  const photo =
    fiche.photo?.src && !Number.isNaN(Date.parse(fiche.photo.consentementLe ?? ""))
      ? fiche.photo
      : null;
  const v = photo?.variantes;
  if (!photo || !v) {
    return (
      <AvatarInitiales
        initiales={fiche.initiales}
        nom={fiche.nom}
        categorie={fiche.categorie}
        decoratif
      />
    );
  }
  return (
    <picture>
      <source type="image/avif" srcSet={v.carre256Avif} />
      <source type="image/webp" srcSet={v.carre256} />
      <img
        src={v.carre256}
        width={256}
        height={256}
        alt=""
        decoding="async"
        loading="lazy"
        className="h-full w-full object-cover"
      />
    </picture>
  );
}

export default async function SousPageContactCollaborateur({ params }: Props) {
  const { locale, slug } = await params;
  const c = await lireContexte(locale, slug);
  if (!c) notFound();
  setRequestLocale(locale as Locale);

  const informe =
    c.accord === "f"
      ? `${c.prenom}, collaboratrice du réseau Axion-IA.com, peut en être informée.`
      : c.accord === "m"
        ? `${c.prenom}, collaborateur du réseau Axion-IA.com, peut en être informé.`
        : `${c.prenom}, du réseau des collaborateurs d'Axion-IA.com, peut en être informé(e).`;

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ContactPage",
          name: titreDe(c),
          url: `${SITE_URL}/fr/equipe/${slug}/contact`,
        }}
      />
      <Container className="border-border border-b py-3">
        <Breadcrumbs
          emitJsonLd={false}
          items={[
            { href: "/equipe", label: "Équipe" },
            { href: `/equipe/${slug}`, label: c.prenom },
            { href: `/equipe/${slug}/contact`, label: "Écrire" },
          ]}
        />
      </Container>
      <Container className="max-w-2xl py-10 sm:py-14">
        <div
          data-palette={paletteCarte(c.fiche)}
          className="bg-sand mb-8 flex items-center gap-4 rounded-3xl p-4 data-[palette=collaborateur]:bg-[var(--color-pep-mandarine-soft)] data-[palette=collaboratrice]:bg-[var(--color-pep-framboise-soft)]"
        >
          <div className="bg-paper h-20 w-20 shrink-0 overflow-hidden rounded-t-[999px] rounded-b-2xl">
            <PortraitRappel fiche={c.fiche} />
          </div>
          <p className="text-fg text-base leading-snug font-medium">{titreFiche(c.fiche)}</p>
        </div>
        <h1
          className="text-fg text-3xl leading-tight font-medium tracking-tight sm:text-4xl"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          Écrire à {c.prenom}
        </h1>
        <p className="text-fg-soft mt-3 mb-8 text-base leading-relaxed">
          Votre message arrive chez Axion-IA.com, qui vous répond et vous rappelle. {informe}
        </p>
        <UnifiedContactForm
          action={submitContactEquipeAction.bind(null, slug)}
          champsEquipe={{ prenom: c.prenom, depuisAppel: depuisDeLaFiche(slug, true) }}
        />
        <p className="text-fg-muted mt-10 text-center text-xs">{LIGNE_STATUT}</p>
      </Container>
    </>
  );
}
