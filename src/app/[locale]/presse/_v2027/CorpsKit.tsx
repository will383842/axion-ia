/**
 * Kit média et contact presse, corps v2027 : composant SERVEUR, aucun JavaScript client. Balisage et classes de la maquette
 * (`34-presse/maquette-kit-media.html`, feuille reprise sous `.p27`). Rendu seulement si `pageNouvelle("presse", locale)`.
 * Les fichiers à télécharger sont les VRAIS fichiers du site (`/images/...`). Écarts : pas de boutons « Copier » ni de barre fixe
 * (JavaScript client : les textes restent sélectionnables) ; le formulaire est celui du site (`UnifiedContactForm`, provenance
 * « presse » → console, action serveur inchangée), donc sans le champ « Bouclage » de la maquette.
 */
import Image from "next/image";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import { FOUNDER } from "@/lib/brand";
import { UnifiedContactForm } from "@/components/forms/UnifiedContactForm";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";

import {
  ACTIONS_HERO_KIT,
  AUTRES_FORMATS,
  AUTRES_FORMATS_TITRE,
  CHEMIN,
  CLE_PAGE,
  CONTACT_CONFIDENTIALITE,
  CONTACT_MICRO,
  CONTACT_QUESTION,
  CONTACT_REPONSE,
  CONTACT_STATUT,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  EMAIL_PRESSE,
  FIL_KIT,
  H1_KIT,
  LEAD_KIT_DEBUT,
  LEAD_KIT_SUITE,
  LIEN_GALERIE,
  LOGOS,
  LOGO_HAUTEUR,
  LOGO_LARGEUR,
  NOTE_COULEURS,
  PIED_PRODUCTION,
  PORTE_PAROLE,
  PORTRAIT,
  PREUVES_KIT,
  REGLES_LOGO,
  TEINTES,
  TEXTES,
  TITRE_CONTACT,
  TITRE_COULEURS,
  TITRE_LOGOS,
  TITRE_PORTRAIT,
  TITRE_TEXTES,
  TITRE_VISUELS,
  mailto,
} from "./contenu-2027";
import { Fleche, Ico } from "./Icones";
import { jsonLdKit2027 } from "./jsonld-2027";
import { Nw } from "./Nw";

const BASE = "/refonte/pages/presse";
const OBJET_PRESSE = "Demande presse — Axion-IA.com";

/** Titre à mot d'accent : « avant <em class="acc">accent</em> après » (la marque reste insécable). */
function Accent({ t }: { t: { avant: string; accent: string; apres?: string } }): ReactNode {
  return (
    <>
      <Nw>{t.avant}</Nw>
      <em className="acc">
        <Nw>{t.accent}</Nw>
      </em>
      {t.apres ? <Nw>{t.apres}</Nw> : null}
    </>
  );
}

export function CorpsKitMedia2027() {
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle={CLE_PAGE} />
      <JsonLd graphe={[...jsonLdKit2027()]} />

      <FilAriane items={[...FIL_KIT]} classe="pr-fil" />

      {/* 1. Héros : le portrait, les deux logos et la palette, en aperçu */}
      <section className="hero pr-hero" aria-labelledby="hero-heading">
        <div className="in">
          <div>
            <h1 className="pr-h1 pr-h1-kit" id="hero-heading">
              <Accent t={H1_KIT} />
            </h1>
            <p className="pr-lead reponse" data-en-bref>
              <Nw>{LEAD_KIT_DEBUT}</Nw>
              <span className="pc-seul">
                <Nw>{LEAD_KIT_SUITE}</Nw>
              </span>
            </p>
            <div className="pr-act">
              <a className="btn-p" href="#contact">
                <span className="bt">{ACTIONS_HERO_KIT.contact}</span>
                <Fleche />
              </a>
              <a className="pr-btn2" href="#logos">
                <span className="bt">{ACTIONS_HERO_KIT.voir}</span>
              </a>
            </div>
            <figure className="pr-preuves kit" aria-label={PREUVES_KIT.legende}>
              <a className="pv pv-portrait" href="#portrait">
                <Image
                  src={`${BASE}/williams-jullin-visage-600.webp`}
                  width={600}
                  height={760}
                  sizes="(min-width: 900px) 24vw, 92vw"
                  alt={PREUVES_KIT.portrait.alt}
                  priority
                />
                <figcaption>
                  <b>{PREUVES_KIT.portrait.titre}</b>
                  <span>{PREUVES_KIT.portrait.detail}</span>
                </figcaption>
              </a>
              <a className="pv pv-logo" href={LOGOS[0]!.fichier} download>
                <Image
                  src={LOGOS[0]!.fichier}
                  width={LOGO_LARGEUR}
                  height={LOGO_HAUTEUR}
                  alt={PREUVES_KIT.logoCouleur}
                />
              </a>
              <a className="pv pv-logo brique" href={LOGOS[1]!.fichier} download>
                <Image
                  src={LOGOS[1]!.fichier}
                  width={LOGO_LARGEUR}
                  height={LOGO_HAUTEUR}
                  alt={PREUVES_KIT.logoBlanc}
                />
              </a>
              <a className="pv pv-teintes" href="#couleurs" aria-label={PREUVES_KIT.teintes}>
                {TEINTES.slice(0, 4).map((t) => (
                  <i key={t.classe} className={t.classe} />
                ))}
              </a>
            </figure>
          </div>
        </div>
      </section>

      {/* 2. Logos */}
      <section className="band pr-sec sable" id="logos" aria-labelledby="t-logos">
        <div className="in">
          <span id="press-kit" />
          <h2 className="h2" id="t-logos">
            <Accent t={TITRE_LOGOS} />
          </h2>
          <div className="pr-logos">
            {LOGOS.map((l) => (
              <div key={l.fichier} className="pr-logo">
                <div className={`fond ${l.fond}`}>
                  <Image
                    src={l.fichier}
                    width={LOGO_LARGEUR}
                    height={LOGO_HAUTEUR}
                    alt={l.alt}
                    loading="lazy"
                  />
                </div>
                <div className="bas">
                  <span>
                    <b>{l.nom}</b>
                    <small>{l.detail}</small>
                  </span>
                  <a className="pr-dl sec" href={l.fichier} download>
                    <Ico n="down" />
                    {l.bouton}
                  </a>
                </div>
              </div>
            ))}
          </div>
          <div className="pr-regles" role="list">
            {REGLES_LOGO.map((r) => (
              <div key={r.titre} className="pr-regle" role="listitem">
                <Ico n={r.icone} />
                <div>
                  <b>{r.titre}</b>
                  <span>{r.texte}</span>
                </div>
              </div>
            ))}
          </div>
          <details className="pr-pli pr-autres">
            <summary>
              <span>{AUTRES_FORMATS_TITRE}</span>
            </summary>
            <ul role="list">
              {AUTRES_FORMATS.map((f) => (
                <li key={f.fichier}>
                  <span>
                    {f.nom}
                    <small>{f.detail}</small>
                  </span>
                  <a className="pr-dl sec" href={f.fichier} download>
                    <Ico n="down" />
                    {f.bouton}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        </div>
      </section>

      {/* 3. Couleurs */}
      <section className="band pr-sec" id="couleurs" aria-labelledby="t-coul">
        <div className="in">
          <h2 className="h2" id="t-coul">
            <Accent t={TITRE_COULEURS} />
          </h2>
          <ul className="pr-teintes" role="list">
            {TEINTES.map((t) => (
              <li key={t.nom} className="pr-teinte">
                <div
                  className={`pastille ${t.classe}`}
                  role="img"
                  aria-label={`Pastille ${t.nom}`}
                />
                <div className="t">
                  <b>{t.nom}</b>
                  <code>{t.hex}</code>
                </div>
              </li>
            ))}
          </ul>
          <p className="pr-cond pc-seul">
            {NOTE_COULEURS.avant}
            <a href={NOTE_COULEURS.lien.href}>
              <strong>{NOTE_COULEURS.lien.texte}</strong>
            </a>
            {NOTE_COULEURS.apres}
          </p>
        </div>
      </section>

      {/* 4. Portrait */}
      <section className="band pr-sec sable" id="portrait" aria-labelledby="t-por">
        <div className="in">
          <h2 className="h2" id="t-por">
            <Accent t={TITRE_PORTRAIT} />
          </h2>
          <div className="pr-port">
            <figure>
              <Image
                src={`${BASE}/williams-jullin-visage-600.webp`}
                width={600}
                height={760}
                sizes="(min-width: 900px) 340px, 80vw"
                alt={PORTRAIT.alt}
                loading="lazy"
              />
            </figure>
            <div>
              <p
                className="nom"
                style={{
                  font: "800 clamp(1.75rem,1.2rem + 2vw,2.5rem)/1.05 var(--font-sans)",
                  letterSpacing: "-.035em",
                }}
              >
                {FOUNDER.fullName}
              </p>
              <p
                style={{
                  marginTop: 6,
                  font: "700 1.125rem/1.3 var(--font-sans)",
                  color: "var(--color-fg-soft)",
                }}
              >
                <Nw>{PORTE_PAROLE.role}</Nw>
              </p>
              <div className="pr-act">
                <a className="pr-btn2" href={PORTRAIT.fichier} download>
                  <span className="bt">
                    <span className="l-long">{PORTRAIT.boutonLong}</span>
                    <span className="l-court">{PORTRAIT.boutonCourt}</span>
                  </span>
                </a>
                <Link className="pr-btn2" href="/fr/equipe/williams" prefetch={false}>
                  <span className="bt">{`Fiche de ${FOUNDER.fullName}`}</span>
                </Link>
              </div>
              <p className="pr-cond pc-seul">
                <Nw>{PORTRAIT.note}</Nw>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Textes à copier (les boutons « Copier » exigent du JavaScript : le texte se sélectionne d'un geste) */}
      <section className="band pr-sec pr-split" id="textes" aria-labelledby="t-txt">
        <div className="in">
          <h2 className="h2" id="t-txt">
            <Accent t={TITRE_TEXTES} />
          </h2>
          <div className="pr-textes">
            {TEXTES.map((t) => {
              const corps = (
                <>
                  {t.paragraphes.map((p) => (
                    <p key={p}>
                      <Nw>{p}</Nw>
                    </p>
                  ))}
                  {t.citations?.map((c) => (
                    <blockquote key={c}>« {c} »</blockquote>
                  ))}
                </>
              );
              return (
                <div key={t.titre} className={t.large ? "pr-txt large" : "pr-txt"}>
                  <h3>
                    <Nw>{t.titre}</Nw>
                  </h3>
                  {t.volet ? (
                    <details className="pr-pli tel" open={t.ouvert ? true : undefined}>
                      <summary>
                        <span>{t.volet}</span>
                      </summary>
                      {corps}
                    </details>
                  ) : (
                    corps
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. Galerie d'images */}
      <section className="band pr-sec sable" id="banque-images" aria-labelledby="t-img">
        <div className="in">
          <h2 className="h2" id="t-img">
            <Accent t={TITRE_VISUELS} />
          </h2>
          <div className="pr-croise un">
            <div className="pr-lien">
              <span className="ic">
                <Ico n="kit" />
              </span>
              <span>
                <b>
                  <Link href={`/fr${LIEN_GALERIE.href}`} prefetch={false}>
                    {LIEN_GALERIE.titre}
                  </Link>
                </b>
                <span className="s">
                  <Nw>{LIEN_GALERIE.texte}</Nw>
                </span>
              </span>
              <Fleche classe="f" />
            </div>
          </div>
        </div>
      </section>

      {/* 7. Contact : le formulaire du site (provenance « presse »), l'adresse en toutes lettres */}
      <section className="band pr-sec encre" id="contact" aria-labelledby="t-contact">
        <div className="in">
          <span id="presse-form" />
          <h2 className="h2" id="t-contact">
            <Accent t={TITRE_CONTACT} />
          </h2>
          <div className="pr-contact">
            <div>
              <a className="pr-mail" href={mailto(OBJET_PRESSE)}>
                <Ico n="mail" />
                <span className="nw">{EMAIL_PRESSE}</span>
              </a>
              <p className="pr-une-q">
                <Nw>{CONTACT_QUESTION.avant}</Nw>
                <a href={mailto(OBJET_PRESSE)}>{CONTACT_QUESTION.lien}</a>
                {CONTACT_QUESTION.apres}
              </p>
              <div className="pr-resp">
                <Image
                  src={`${BASE}/williams-jullin-visage-300.webp`}
                  width={300}
                  height={380}
                  alt=""
                  loading="lazy"
                />
                <p>
                  <b>{CONTACT_REPONSE.nom}</b>
                  <span>{CONTACT_REPONSE.texte}</span>
                </p>
              </div>
              <p className="pr-cond pr-prod">
                <Nw>{CONTACT_STATUT}</Nw>
              </p>
            </div>
            <div className="pr-form pr-form-site">
              <UnifiedContactForm defaultType="presse" lockType source={CHEMIN} />
              <p className="rgpd">
                {CONTACT_CONFIDENTIALITE.avant}
                <Link href={`/fr${CONTACT_CONFIDENTIALITE.lien.href}`} prefetch={false}>
                  {CONTACT_CONFIDENTIALITE.lien.texte}
                </Link>
                {CONTACT_CONFIDENTIALITE.apres}
              </p>
              <p className="pr-cond pr-micro">{CONTACT_MICRO}</p>
            </div>
          </div>
          <p className="pr-cond pr-prod">
            <Nw>{PIED_PRODUCTION.avant}</Nw>
            <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>.{" "}
            <Link href={`/fr${PIED_PRODUCTION.lien.href}`} prefetch={false}>
              {PIED_PRODUCTION.lien.texte}
            </Link>
          </p>
        </div>
      </section>
    </CadrePage2027>
  );
}
