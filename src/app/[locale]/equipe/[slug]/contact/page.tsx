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
import { CadreLiens2027 } from "@/components/equipe/CadreLiens2027";
import { AvatarInitiales } from "@/components/equipe/AvatarInitiales";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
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
import { nomDepartementSansArticle } from "@/lib/equipe/departements";
import { altPortrait, libellePastille, titreFiche } from "@/lib/equipe/reponse-courte";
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
  // Canonical et og:url vers /contact elle-même, image de partage = celle de la fiche publiée (cf. `metaContactEquipe`).
  return {
    ...metaContactEquipe(meta, {
      slug,
      photoSrc: c.fiche.photo?.src,
      alt: altPortrait(c.fiche),
      imageDediee: !c.provisoire,
    }),
    title: { absolute: titreDe(c) },
    robots: { index: false, follow: true },
  };
}

/** Bascule en deux colonnes de `equipe-contact.css` : le grand portrait ne se charge qu'à partir de là. */
const ORDINATEUR = "(min-width: 1024px)";
/** Largeur affichée du grand portrait (arche de `equipe-contact.css`). */
const TAILLE_PORTRAIT = "264px";

/**
 * Portrait en arche : grand (4:5) à l'ordinateur, carré de 256 px au téléphone, où il reste petit pour que le
 * formulaire vienne vite. `<picture>` sur les variantes à adresse lisible, sans `next/image` (ce composant client
 * ajouterait plusieurs Ko à la route) ; sans photo consentie : avatar à initiales.
 */
function PortraitArche({ fiche }: { fiche: FichePublique }) {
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
      <source media={ORDINATEUR} type="image/avif" srcSet={v.avif} sizes={TAILLE_PORTRAIT} />
      <source media={ORDINATEUR} type="image/webp" srcSet={v.webp} sizes={TAILLE_PORTRAIT} />
      <source type="image/avif" srcSet={v.carre256Avif} />
      <source type="image/webp" srcSet={v.carre256} />
      <img
        src={v.carre256}
        width={256}
        height={256}
        alt={altPortrait(fiche)}
        decoding="async"
        fetchPriority="high"
      />
    </picture>
  );
}

/** « Titre. Précision » : le titre de l'étape en gras, le texte au mot près. */
function TexteEtape({ texte }: { texte: string }) {
  const fin = texte.indexOf(". ");
  if (fin < 0) return <strong>{texte}</strong>;
  return (
    <>
      <strong>{texte.slice(0, fin + 1)}</strong>
      {texte.slice(fin + 1)}
    </>
  );
}

export default async function SousPageContactCollaborateur({ params }: Props) {
  const { locale, slug } = await params;
  const lecture = await lireContexte(locale, slug);
  if (!lecture) notFound(); // adresse jamais en ligne, ou locale ≠ fr
  if (!("servir" in lecture)) redirect(lecture.vers);
  const c = lecture.servir;
  setRequestLocale(locale as Locale);
  // Ville masquée ou absente : le département, comme sur la fiche ; jamais deviné.
  const lieu = c.fiche.ville ?? nomDepartementSansArticle(c.fiche.departement);

  return (
    <CadreLiens2027 page="equipe-contact">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ContactPage",
          name: titreDe(c),
          url: `${SITE_URL}/fr/equipe/${slug}/contact`,
        }}
      />
      <FeuillePage2027 cle="equipe-contact" />
      <div className="eql eqc">
        <div className="eqc-fil">
          <Breadcrumbs
            emitJsonLd={false}
            items={[
              { href: "/equipe", label: "Équipe" },
              { href: `/equipe/${slug}`, label: c.prenom },
              { href: `/equipe/${slug}/contact`, label: `Écrire à ${c.prenom}` },
            ]}
          />
        </div>
        <div className="eqc-grille">
          <div className="eqc-tete">
            <div className="eqc-portrait">
              <div className="eqc-arche">
                <PortraitArche fiche={c.fiche} />
              </div>
            </div>
            <div className="eqc-titre">
              <h1>Écrire à {c.prenom}</h1>
              <p className="eqc-role">{libellePastille(c.accord)}</p>
              {lieu ? <p className="eqc-lieu">{lieu}</p> : null}
            </div>
            <div className="eqc-accroche">
              {c.provisoire ? null : (
                <p className="eql-intro">
                  {sousTitreEcrireA(c.prenom, c.accord, c.promesse, c.provisoire)}
                </p>
              )}
              <Link href={`/equipe/${slug}` as never} className="eql-retour">
                Revenir à la page de {c.prenom}
              </Link>
            </div>
          </div>
          <div className="eqc-form">
            {c.provisoire ? (
              // Page provisoire : le sous-titre est posé juste au-dessus des champs, en taille normale (texte validé le 16/12/2026).
              <p className="eqc-avant">
                {sousTitreEcrireA(c.prenom, c.accord, c.promesse, c.provisoire)}
              </p>
            ) : null}
            <div className="eql-ecrire">
              <FormulaireEcrireA
                action={submitContactEquipeAction.bind(null, slug)}
                prenom={c.prenom}
                accord={c.accord}
                promesse={c.promesse}
                depuisAppel={depuisDeLaFiche(slug, true)}
                provisoire={c.provisoire}
              />
            </div>
          </div>
          <div className="eqc-suite">
            <ol aria-label="Mise en relation" className="eqc-reperes">
              <li>Vous</li>
              <li className="whitespace-nowrap">Axion-IA.com</li>
              <li>{c.prenom}</li>
            </ol>
            <section aria-labelledby="ensuite" className="eqc-ensuite">
              <h2 id="ensuite">Ce qui se passe ensuite</h2>
              <ol className="text-fg-soft eqc-frise">
                {etapesApres(c.prenom, c.accord, c.promesse, c.provisoire).map((e) => (
                  <li key={e}>
                    <TexteEtape texte={e} />
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </div>
        <p className="eql-statut">{LIGNE_STATUT}</p>
      </div>
    </CadreLiens2027>
  );
}
