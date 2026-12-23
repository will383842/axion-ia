/**
 * `/fr/presse/[slug]` v2027 : un communiqué de presse. Composant SERVEUR, aucun JavaScript client (le bouton « Copier le
 * texte » de la maquette n'est pas repris : le texte est sélectionnable d'un geste). Rendu seulement si
 * `pageNouvelle("presse-communique", locale)`. Le texte du communiqué (titre, chapô, corps, date) est celui de la
 * source de données, jamais réécrit ; un communiqué PDF garde son lecteur intégré et son téléchargement.
 * Idée visuelle (22/12) : le communiqué qui part. Au premier écran, la feuille à en-tête penchée, le porte-voix et le
 * tampon rond de la date ; dessous, la fiche à gauche et la feuille complète à droite.
 * Aucun « autres communiqués » : un seul communiqué est conservé (décision du 16/12). Feuille : `presse-communique.css`.
 */
import { Download, FileText, FolderCheck, Mail, Megaphone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { fmtDate } from "@/lib/intl";
import { SITE_URL, buildWebPageJsonLd, urlCarteParDefaut } from "@/lib/seo";
import type { PressReleaseFull } from "@/server/press/queries";

import {
  APROPOS_TITRE,
  BOUTON_CONTACT,
  CHEMIN_SALLE,
  COURRIEL_PRESSE,
  ETIQUETTE_TYPE,
  FICHE,
  LIBELLE_FEUILLE,
  LIEN_LIRE,
  MICRO_VISUELS,
  NOM_FIL,
  PDF,
  PHRASE_ENTITE,
  POUR_DIFFUSION,
  TITRE_SALLE,
  TUILES_SALLE,
  descriptionMeta,
  enBref,
  paragraphesDuCommunique,
} from "./communique-2027";
import { LOGOS, LOGO_HAUTEUR, LOGO_LARGEUR } from "./contenu-2027";
import { typo } from "./Morceaux";
import { VisuelCommunique } from "./visuel-communique";

const ICONES = [Megaphone, FolderCheck, Mail] as const;

export function jsonLdCommunique2027(release: PressReleaseFull, corps: string) {
  const chemin = `/presse/${release.slug}`;
  const url = `${SITE_URL}/fr${chemin}`;
  const page = buildWebPageJsonLd({
    locale: "fr",
    path: chemin,
    name: release.title,
    description: descriptionMeta(release.dek),
    datePublished: release.publishedAt,
    dateModified: release.publishedAt,
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    breadcrumb: { "@id": `${url}#breadcrumb` },
  });
  const article = {
    "@type": "NewsArticle",
    "@id": `${url}#article`,
    headline: release.title,
    description: release.dek,
    articleBody: corps || release.dek,
    datePublished: release.publishedAt,
    dateModified: release.publishedAt,
    inLanguage: "fr",
    author: { "@id": `${SITE_URL}/#organization` },
    publisher: { "@id": `${SITE_URL}/#organization` },
    mainEntityOfPage: { "@id": `${url}#webpage` },
    image: [urlCarteParDefaut(chemin)],
  };
  return [page, article];
}

export function CorpsCommunique2027({ release }: { release: PressReleaseFull }) {
  const type = ETIQUETTE_TYPE[release.tag];
  const paragraphes = paragraphesDuCommunique(release.body);
  const date = fmtDate(release.publishedAt, "fr");
  const sujet = encodeURIComponent(`Demande presse — ${release.title}`);
  const logo = LOGOS[0]!;
  return (
    <CadrePage2027 cle="presse-communique">
      <FeuillePage2027 cle="presse-communique" />
      <JsonLd graphe={jsonLdCommunique2027(release, paragraphes.join("\n\n"))} />
      <section className="cm-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <FilAriane
            items={[
              { nom: "Accueil", href: "/" },
              { nom: "Salle de presse", href: CHEMIN_SALLE },
              { nom: NOM_FIL, href: `/presse/${release.slug}` },
            ]}
          />
          <div className="cm-hero-g">
            <p className="cm-chip">
              {NOM_FIL} · {type}
            </p>
            <Titre id="hero-heading" niveau={1} texte={typo(release.title)} />
            <p className="cm-appui">{release.dek}</p>
            <div className="cm-actions">
              <a
                className="p27-btn btn-p cm-btn"
                href={`mailto:${COURRIEL_PRESSE}?subject=${sujet}`}
              >
                <Mail aria-hidden="true" focusable="false" />
                {BOUTON_CONTACT}
              </a>
              <a
                className="cm-lien"
                href={release.pdfUrl ? "#pdf-communique" : "#texte-communique"}
              >
                {LIEN_LIRE}
              </a>
            </div>
            <figure className="cm-une" aria-hidden="true">
              <VisuelCommunique />
              <span className="cm-tampon">
                <b>{date}</b>
                {POUR_DIFFUSION}
              </span>
            </figure>
          </div>
        </div>
      </section>

      <section className="p27-sec cm-corps" aria-label={LIBELLE_FEUILLE}>
        <div className="p27-in">
          <div className="cm-g">
            <aside className="cm-fiche" aria-label="Fiche du communiqué">
              <dl>
                <div>
                  <dt>{FICHE.date}</dt>
                  <dd>
                    <time dateTime={release.publishedAt}>{date}</time>
                  </dd>
                </div>
                <div>
                  <dt>{FICHE.type}</dt>
                  <dd>{type}</dd>
                </div>
                <div>
                  <dt>{FICHE.contact}</dt>
                  <dd>
                    <a href={`mailto:${COURRIEL_PRESSE}`}>{COURRIEL_PRESSE}</a>
                  </dd>
                </div>
              </dl>
              <p className="cm-bref" data-en-bref>
                {enBref(date)}
              </p>
            </aside>

            <article className="cm-feuille" aria-labelledby="t-feuille">
              <div className="cm-feuille-h">
                <Image
                  src={logo.fichier}
                  width={LOGO_LARGEUR}
                  height={LOGO_HAUTEUR}
                  alt="Axion-IA.com"
                />
                <span className="lbl">{LIBELLE_FEUILLE}</span>
              </div>
              <div className="cm-feuille-c" id="texte-communique">
                <p className="date">
                  <time dateTime={release.publishedAt}>{date}</time> · {POUR_DIFFUSION}
                </p>
                <h2 id="t-feuille">{typo(release.title)}</h2>
                <p className="dek">{release.dek}</p>
                {release.pdfUrl ? null : paragraphes.map((p, i) => <p key={i}>{p}</p>)}
                <div className="cm-apropos">
                  <h3>{APROPOS_TITRE}</h3>
                  <p>{PHRASE_ENTITE}</p>
                </div>
              </div>
              {release.pdfUrl ? (
                <div className="cm-pdf" id="pdf-communique">
                  <object
                    data={`${release.pdfUrl}#view=FitH&toolbar=1`}
                    type="application/pdf"
                    aria-label={PDF.libelleObjet(release.title)}
                  >
                    <div className="cm-a4" aria-hidden="true" />
                    <p className="st">{PDF.titre}</p>
                  </object>
                  <a
                    className="p27-btn btn-p cm-btn"
                    href={release.pdfUrl}
                    target="_blank"
                    rel="noopener"
                  >
                    <Download aria-hidden="true" focusable="false" />
                    {PDF.bouton}
                  </a>
                </div>
              ) : null}
            </article>
          </div>
        </div>
      </section>

      <Section fond="sable" id="salle" etiquette="t-salle">
        <Titre id="t-salle" niveau={2} texte={TITRE_SALLE} />
        <ul className="cm-tuiles">
          {TUILES_SALLE.map((t, i) => {
            const Icone = ICONES[i] ?? FileText;
            return (
              <li key={t.href}>
                <Link className="cm-tuile" href={`/fr${t.href}`} prefetch={false}>
                  <span className="pic">
                    <Icone aria-hidden="true" focusable="false" />
                  </span>
                  <span className="xtt">
                    <b>{t.titre}</b>
                    <span className="s">{t.detail}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="cm-micro">
          {MICRO_VISUELS.avant}
          <Link href={`/fr${MICRO_VISUELS.lien.href}`} prefetch={false}>
            {MICRO_VISUELS.lien.texte}
          </Link>
          .
        </p>
      </Section>
    </CadrePage2027>
  );
}
