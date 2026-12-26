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
import { localiserDansDepartement } from "@/lib/equipe/departements";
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

/** Photo consentie ET servie à une adresse lisible ; sinon `null` (avatar à initiales). */
function photoServie(fiche: FichePublique) {
  const photo =
    fiche.photo?.src && !Number.isNaN(Date.parse(fiche.photo.consentementLe ?? ""))
      ? fiche.photo
      : null;
  return photo?.variantes ? { ...photo, variantes: photo.variantes } : null;
}

/** Portrait de l'en-tête (4:5, dans l'arche de la charte, D5) : premier visuel de la page, donc jamais différé. */
function GrandPortrait({ fiche }: { fiche: FichePublique }) {
  const photo = photoServie(fiche);
  if (!photo) {
    return (
      <AvatarInitiales
        initiales={fiche.initiales}
        nom={fiche.nom}
        categorie={fiche.categorie}
        decoratif
      />
    );
  }
  const sizes = "(min-width: 1024px) 260px, (min-width: 768px) 200px, 124px";
  return (
    <picture>
      <source type="image/avif" srcSet={photo.variantes.avif} sizes={sizes} />
      <source type="image/webp" srcSet={photo.variantes.webp} sizes={sizes} />
      <img
        src={photo.src}
        width={photo.largeur}
        height={photo.hauteur}
        alt={altPortrait(fiche)}
        decoding="async"
        fetchPriority="high"
      />
    </picture>
  );
}

/**
 * Photo carrée du rappel : `<picture>` sur les variantes à adresse lisible, sans `next/image` (ce composant
 * client ajouterait plusieurs Ko à la route) ; sans photo consentie : avatar à initiales.
 */
function PortraitRappel({ fiche }: { fiche: FichePublique }) {
  const v = photoServie(fiche)?.variantes;
  if (!v) {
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

/** Pictogrammes au trait de 2 px (charte § 11), toujours à côté de leur libellé. */
function Picto({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="eqc-picto" aria-hidden="true" focusable="false">
      <path d={d} />
    </svg>
  );
}
const TRACE_LIEU =
  "M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z";
const TRACE_VOUS = "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5c.6-4 3.6-6 7.5-6s6.9 2 7.5 6";
const TRACE_MESSAGE = "M4 6h16v12H4zM4.5 7l7.5 6 7.5-6";

export default async function SousPageContactCollaborateur({ params }: Props) {
  const { locale, slug } = await params;
  const lecture = await lireContexte(locale, slug);
  if (!lecture) notFound(); // adresse jamais en ligne, ou locale ≠ fr
  if (!("servir" in lecture)) redirect(lecture.vers);
  const c = lecture.servir;
  setRequestLocale(locale as Locale);
  // Ville masquée (choix de la personne) ou absente : le département, comme dans le titre de la page.
  const lieu = c.fiche.ville ?? localiserDansDepartement(c.fiche.departement);

  return (
    <CadreLiens2027 page="equipe-contact">
      <FeuillePage2027 cle="equipe-contact" />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ContactPage",
          name: titreDe(c),
          url: `${SITE_URL}/fr/equipe/${slug}/contact`,
        }}
      />
      <div className="eql-fil">
        <Breadcrumbs
          emitJsonLd={false}
          items={[
            { href: "/equipe", label: "Équipe" },
            { href: `/equipe/${slug}`, label: c.prenom },
            { href: `/equipe/${slug}/contact`, label: `Écrire à ${c.prenom}` },
          ]}
        />
      </div>
      {/*
        Une seule grille : en-tête (aplat brique, B1 en réduction), formulaire, puis repères (B4) et suite (B7).
        L'ordre du HTML est celui du téléphone ; dès 1 024 px, le formulaire passe à droite sans changer cet ordre.
      */}
      <div className="eql eqc">
        <div className="eqc-tete">
          <div className="eqc-arche">
            <GrandPortrait fiche={c.fiche} />
          </div>
          <div className="eqc-qui">
            <p className="eqc-fonction">{libellePastille(c.accord)}</p>
            <h1>Écrire à {c.prenom}</h1>
            {lieu ? (
              <p className="eqc-lieu">
                <Picto d={TRACE_LIEU} />
                <span>{lieu}</span>
              </p>
            ) : null}
          </div>
        </div>
        <div className="eqc-form">
          {/* Texte validé, posé juste au-dessus des champs (page provisoire : décision du 16/12/2026). */}
          <p className="eqc-chapo">
            {sousTitreEcrireA(c.prenom, c.accord, c.promesse, c.provisoire)}
          </p>
          <p className="eqc-note">Les champs marqués d&apos;une étoile sont obligatoires.</p>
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
          <section aria-labelledby="relation" className="eqc-relation">
            <h2 id="relation">Mise en relation</h2>
            <ol className="eqc-reperes">
              <li>
                <span className="eqc-tuile">
                  <Picto d={TRACE_VOUS} />
                  <b aria-hidden="true">1</b>
                </span>
                <span className="eqc-nom">Vous</span>
              </li>
              <li>
                <span className="eqc-tuile">
                  <Picto d={TRACE_MESSAGE} />
                  <b aria-hidden="true">2</b>
                </span>
                <span className="eqc-nom eqc-nw">Axion-IA.com</span>
              </li>
              <li>
                <span className="eqc-tuile">
                  <span className="eqc-vignette">
                    <PortraitRappel fiche={c.fiche} />
                  </span>
                  <b aria-hidden="true">3</b>
                </span>
                <span className="eqc-nom">{c.prenom}</span>
              </li>
            </ol>
          </section>
          <section aria-labelledby="ensuite" className="eqc-apres">
            <h2 id="ensuite">Ce qui se passe ensuite</h2>
            <ol className="text-fg-soft eqc-frise">
              {etapesApres(c.prenom, c.accord, c.promesse, c.provisoire).map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ol>
          </section>
        </div>
        <div className="eqc-pied">
          <Link href={`/equipe/${slug}` as never} className="eql-retour">
            Revenir à la page de {c.prenom}
          </Link>
          <p className="eql-statut">{LIGNE_STATUT}</p>
        </div>
      </div>
    </CadreLiens2027>
  );
}
