/**
 * [E1b] Sous-page de contact d'un collaborateur : `/fr/equipe/<slug>/contact`.
 *
 * `noindex`, hors plan du site, lue à chaque visite (`force-dynamic`) : l'interrupteur
 * `equipe.contact_page` y prend effet sous 30 s. Éteint, ou fiche qui n'est plus servie : 307 vers Axion-IA.com.
 * Même règle que la fiche : une adresse jamais en ligne répond 404 (une locale ≠ fr aussi).
 * Le formulaire est celui du site ; l'action liée au slug décide seule du rattachement.
 */
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { CIBLE_REPLI, cibleContactActif } from "@/lib/equipe/repli-fiche-regles";
import {
  apporteurDeLaFiche,
  ficheApporteurSollicitable,
  ficheEnPause,
} from "@/lib/equipe/repli-fiche";
import { Container } from "@/components/layout/Container";
import { AvatarInitiales } from "@/components/equipe/AvatarInitiales";
import { paletteCarte } from "@/components/equipe/libelle-role";
import type { FichePublique } from "@/lib/equipe";
import { FormulaireEcrireA } from "@/components/forms/FormulaireEcrireA";
import { Link } from "@/i18n/navigation";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { routing, type Locale } from "@/i18n/routing";
import { buildProductMetadata, SITE_URL } from "@/lib/seo";
import { lireReperesFiche, resoudreFicheEquipe } from "@/lib/equipe/collaborateurs";
import { promesseInformation } from "@/server/equipe/demandes/promesse";
import { depuisDeLaFiche } from "@/lib/equipe/contact-fiche";
import { ficheDepuisMembre } from "@/lib/equipe/depuis-membre";
import { fichePublique } from "@/lib/equipe/regles";
import { altPortrait, titreFiche } from "@/lib/equipe/reponse-courte";
import { metaContactEquipe } from "@/lib/equipe/image-partage";
import { etapesApres, sousTitreEcrireA } from "@/lib/equipe/ecrire-a";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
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
  /** Page provisoire : le message reste chez Axion-IA.com (textes propres, aucune transmission). */
  provisoire: boolean;
  /** Information de la personne promise (interrupteurs allumés, personne non en pause) ; jamais sur une page provisoire. */
  promesse: boolean;
}

/** Information de la personne promise ? Faux au moindre doute (interrupteur éteint, pause, erreur). */
async function promesseDe(slug: string): Promise<boolean> {
  try {
    const reperes = await lireReperesFiche(slug);
    return await promesseInformation(reperes?.memberId);
  } catch {
    return false;
  }
}

type Lecture = { servir: Contexte } | { vers: string };

/**
 * La fiche publiée d'un collaborateur du réseau, ou la destination du renvoi (307) si l'adresse a été en ligne.
 * `null` : adresse jamais en ligne, ou locale invalide (404).
 */
async function lireContexte(locale: string, slug: string): Promise<Lecture | null> {
  if (!hasLocale(routing.locales, locale) || locale !== "fr") return null;
  const interrupteur = await interrupteurEquipeActif("equipe.contact_page");
  // Base en panne : renvoi, jamais 404 (une panne ne dit pas qu'une adresse n'a jamais existé).
  const resolu = await resoudreFicheEquipe(slug).catch(() => ({ type: "retire" }) as const);
  if (!resolu) return null;
  if (resolu.type === "deplace") return { vers: `/fr/equipe/${resolu.slug}/contact` };
  // Page provisoire : même formulaire, sans portrait ni fiche complète (avatar à initiales, prénom, département).
  if (resolu.type === "provisoire") {
    if (!interrupteur) return { vers: cibleContactActif(slug) };
    const f = fichePublique({
      slug,
      categorie: "apporteur",
      prenom: resolu.fiche.prenom,
      estDirigeantPrincipal: false,
      accord: "n",
      fonction: "",
      reponseQui: "",
      afficherSurCarte: true,
      ...(resolu.fiche.ville ? { ville: resolu.fiche.ville } : {}),
      departement: resolu.fiche.departementCode,
    });
    if (!f || f.slug !== slug) return { vers: CIBLE_REPLI };
    return {
      servir: {
        slug,
        prenom: f.nom,
        accord: "n",
        titreComplet: `Écrire à ${f.nom}`,
        fiche: f,
        provisoire: true,
        promesse: false,
      },
    };
  }
  if (resolu.type !== "membre") return { vers: CIBLE_REPLI };
  if (resolu.membre.category !== "apporteur") return { vers: CIBLE_REPLI };
  if (!(await ficheApporteurSollicitable(await apporteurDeLaFiche(slug)))) {
    return { vers: CIBLE_REPLI };
  }
  if (await ficheEnPause(slug)) return { vers: CIBLE_REPLI };
  if (!interrupteur) return { vers: cibleContactActif(slug) };
  const logoPhoto = await interrupteurEquipeActif(CLES_EQUIPE.logoPhoto).catch(() => false);
  try {
    const { fiche } = ficheDepuisMembre(resolu.membre, { logoPhoto });
    const publique = fichePublique(fiche);
    if (!publique || publique.slug !== slug) return { vers: CIBLE_REPLI };
    const promesse = await promesseDe(slug);
    return {
      servir: {
        slug,
        promesse,
        prenom: publique.nom,
        accord: publique.accord,
        titreComplet: `Écrire à ${titreFiche(publique)}`,
        fiche: publique,
        provisoire: false,
      },
    };
  } catch {
    return { vers: CIBLE_REPLI };
  }
}

/** « Écrire à Camille, collaboratrice Axion-IA.com à Lyon » ; au-delà de 60 caractères : « Écrire à Camille ». */
function titreDe(c: Contexte): string {
  return c.titreComplet.length > 60 ? `Écrire à ${c.prenom}` : c.titreComplet;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const lecture = await lireContexte(locale, slug);
  if (!lecture || !("servir" in lecture)) return { robots: { index: false, follow: false } };
  const c = lecture.servir;
  const meta = await buildProductMetadata({
    locale: "fr",
    path: `/equipe/${slug}`,
    title: titreDe(c),
    description: `Écrivez à ${c.prenom} : votre message arrive chez Axion-IA.com, qui vous répond.`,
    alternates: { fr: `/equipe/${slug}` },
  });
  // Canonical et og:url vers /contact elle-même, image de partage = celle de la fiche (cf. `metaContactEquipe`).
  return {
    ...metaContactEquipe(meta, {
      slug,
      photoSrc: c.fiche.photo?.src,
      alt: altPortrait(c.fiche),
    }),
    title: { absolute: titreDe(c) },
    robots: { index: false, follow: true },
  };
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
  const lecture = await lireContexte(locale, slug);
  if (!lecture) notFound(); // adresse jamais en ligne, ou locale ≠ fr
  if (!("servir" in lecture)) redirect(lecture.vers);
  const c = lecture.servir;
  setRequestLocale(locale as Locale);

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
            { href: `/equipe/${slug}/contact`, label: `Écrire à ${c.prenom}` },
          ]}
        />
      </Container>
      <Container className="max-w-2xl py-10 sm:py-14">
        <h1
          className={`text-fg text-3xl leading-tight font-medium tracking-tight [overflow-wrap:anywhere] sm:text-4xl ${c.provisoire ? "mb-8" : ""}`}
          style={{ fontFamily: "var(--font-serif)" }}
        >
          Écrire à {c.prenom}
        </h1>
        {c.provisoire ? null : (
          <p className="text-fg-soft mt-3 mb-8 text-base leading-relaxed">
            {sousTitreEcrireA(c.prenom, c.accord, c.promesse, c.provisoire)}
          </p>
        )}
        <ol
          aria-label="Mise en relation"
          data-palette={paletteCarte(c.fiche)}
          className="bg-sand mb-6 grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-2 rounded-3xl p-4 text-center text-sm leading-snug font-medium data-[palette=collaborateur]:bg-[var(--color-pep-mandarine-soft)] data-[palette=collaboratrice]:bg-[var(--color-pep-framboise-soft)]"
        >
          <li className="min-w-0">Vous</li>
          <li aria-hidden="true">→</li>
          <li className="whitespace-nowrap">Axion-IA.com</li>
          <li aria-hidden="true">→</li>
          <li className="flex min-w-0 flex-col items-center gap-1 [overflow-wrap:anywhere]">
            <span className="bg-paper block h-14 w-14 overflow-hidden rounded-t-[999px] rounded-b-xl">
              <PortraitRappel fiche={c.fiche} />
            </span>
            <span>{c.prenom}</span>
            {c.fiche.ville ? (
              <span className="text-fg-muted text-xs font-normal">{c.fiche.ville}</span>
            ) : null}
          </li>
        </ol>
        <p className="mb-8 text-sm">
          <Link
            href={`/equipe/${slug}` as never}
            className="text-terracotta-deep inline-flex min-h-11 items-center underline underline-offset-2"
          >
            Revenir à la page de {c.prenom}
          </Link>
        </p>
        {c.provisoire ? (
          // Page provisoire : le sous-titre est posé juste au-dessus des champs, en taille normale (texte validé le 16/12/2026).
          <p className="text-fg mb-4 text-base leading-relaxed">
            {sousTitreEcrireA(c.prenom, c.accord, c.promesse, c.provisoire)}
          </p>
        ) : null}
        <FormulaireEcrireA
          action={submitContactEquipeAction.bind(null, slug)}
          prenom={c.prenom}
          accord={c.accord}
          promesse={c.promesse}
          depuisAppel={depuisDeLaFiche(slug, true)}
          provisoire={c.provisoire}
        />
        <section aria-labelledby="ensuite" className="bg-sand mt-10 rounded-3xl p-5">
          <h2
            id="ensuite"
            className="text-fg text-xl font-medium"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            Ce qui se passe ensuite
          </h2>
          <ol className="text-fg-soft mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed">
            {etapesApres(c.prenom, c.accord, c.promesse, c.provisoire).map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ol>
        </section>
        <p className="text-fg-muted mt-10 text-center text-xs">{LIGNE_STATUT}</p>
      </Container>
    </>
  );
}
