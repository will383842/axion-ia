/**
 * Kit média et contact presse, corps v2027 : composant SERVEUR. Rendu seulement si `pageNouvelle("presse", locale)`.
 * Les fichiers à télécharger sont les VRAIS fichiers du site (`/images/...`). Pas de bouton « Copier » (aucun JS client) :
 * les textes sont sélectionnables d'un geste. Le formulaire est celui du site (`UnifiedContactForm`, provenance « presse » →
 * console, action serveur inchangée). La charte couleur en TXT n'est pas liée : le fichier actuel contient encore le bleu.
 */
import {
  ArrowRight,
  Download,
  Mail,
  Newspaper,
  Image as IconeImage,
  Ruler,
  Maximize,
  Frame,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { FOUNDER } from "@/lib/brand";
import { UnifiedContactForm } from "@/components/forms/UnifiedContactForm";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { MENTION_PHOTOS_PRESSE, PHOTOS_PRESSE_FONDATEUR } from "@/content/presse-photos-fondateur";

import {
  ACTIONS_HERO_KIT,
  APPEL_FINAL_KIT,
  AUTRES_FORMATS,
  AUTRES_FORMATS_TITRE,
  CHEMIN,
  CLE_PAGE,
  CONTACT_CONFIDENTIALITE,
  CONTACT_FORMULAIRE_TITRE,
  CONTACT_PUCES,
  EMAIL_PRESSE,
  EN_BREF_KIT,
  FIL_KIT,
  H1_KIT,
  LIENS_VISUELS,
  LOGOS,
  LOGO_HAUTEUR,
  LOGO_LARGEUR,
  NOTE_COULEURS,
  PORTE_PAROLE,
  PORTRAIT,
  REGLES_LOGO,
  RESUME_REPLI,
  SURTITRE_KIT,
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
import { jsonLdKit2027 } from "./jsonld-2027";

const BASE = "/refonte/pages/presse";
const ICONES_REGLES = [Ruler, Maximize, Frame];

function Fleche() {
  return <ArrowRight className="pr-chev" aria-hidden="true" focusable="false" />;
}

export function CorpsKitMedia2027() {
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle={CLE_PAGE} />
      <JsonLd graphe={[...jsonLdKit2027()]} />

      {/* 1. Héros : le vrai logo */}
      <Section etiquette="hero-heading">
        <div className="pr-hero">
          <div>
            <FilAriane items={[...FIL_KIT]} />
            <p className="pr-surtitre">{SURTITRE_KIT}</p>
            <Titre niveau={1} id="hero-heading" large texte={H1_KIT} />
            <p className="pr-lead" data-en-bref>
              {EN_BREF_KIT}
            </p>
            <div className="pr-act">
              <a className="p27-btn" href="#logos">
                {ACTIONS_HERO_KIT.voir} <Fleche />
              </a>
              <a className="pr-btn2" href="#contact">
                <Mail aria-hidden="true" focusable="false" />
                {ACTIONS_HERO_KIT.contact}
              </a>
            </div>
          </div>
          <figure className="pr-vis pr-vis--logo">
            <Image
              src={LOGOS[0]!.fichier}
              width={LOGO_LARGEUR}
              height={LOGO_HAUTEUR}
              alt={LOGOS[0]!.alt}
              priority
            />
          </figure>
        </div>
      </Section>

      {/* 2. Logos */}
      <Section fond="sable" id="logos" etiquette="t-logos">
        <span id="press-kit" />
        <Titre niveau={2} id="t-logos" texte={TITRE_LOGOS} />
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
                <a className="pr-dl" href={l.fichier} download>
                  <Download aria-hidden="true" focusable="false" />
                  Télécharger
                </a>
              </div>
            </div>
          ))}
        </div>
        <ul className="pr-regles">
          {REGLES_LOGO.map((r, i) => {
            const Icone = ICONES_REGLES[i] ?? Ruler;
            return (
              <li key={r.titre}>
                <Icone aria-hidden="true" focusable="false" />
                <div>
                  <b>{r.titre}</b>
                  <span>{r.texte}</span>
                </div>
              </li>
            );
          })}
        </ul>
        <details className="pr-pli">
          <summary>{AUTRES_FORMATS_TITRE}</summary>
          <ul>
            {AUTRES_FORMATS.map((f) => (
              <li key={f.fichier}>
                <span>
                  {f.nom}
                  <small>WebP</small>
                </span>
                <a className="pr-dl sec" href={f.fichier} download>
                  <Download aria-hidden="true" focusable="false" />
                  WebP
                </a>
              </li>
            ))}
          </ul>
        </details>
      </Section>

      {/* 3. Couleurs */}
      <Section id="couleurs" etiquette="t-coul">
        <Titre niveau={2} id="t-coul" texte={TITRE_COULEURS} />
        <ul className="pr-teintes">
          {TEINTES.map((t) => (
            <li key={t.nom} className="pr-teinte">
              <div className={`pastille ${t.classe}`} role="img" aria-label={`Pastille ${t.nom}`} />
              <div>
                <b>{t.nom}</b>
                <code>{t.hex}</code>
              </div>
            </li>
          ))}
        </ul>
        <p className="pr-cond">{NOTE_COULEURS}</p>
      </Section>

      {/* 4. Portrait */}
      <Section fond="sable" id="portrait" etiquette="t-por">
        <Titre niveau={2} id="t-por" texte={TITRE_PORTRAIT} />
        <div className="pr-port">
          <figure>
            <Image
              src={`${BASE}/williams-jullin-visage-600.webp`}
              width={600}
              height={760}
              sizes="(min-width: 900px) 340px, 80vw"
              alt={PORTE_PAROLE.alt}
              loading="lazy"
            />
          </figure>
          <div>
            <p className="pr-nom">{FOUNDER.fullName}</p>
            <p className="pr-role">{PORTE_PAROLE.role}</p>
            <div className="pr-act">
              <a className="p27-btn" href={PORTRAIT.fichier} download>
                {PORTRAIT.bouton} <Fleche />
              </a>
            </div>
            <p className="pr-cond">{PORTRAIT.note}</p>
          </div>
        </div>
      </Section>

      {/* 4 bis. Autres photos du fondateur : copies téléchargeables, indexables (voir presse-photos-fondateur.ts) */}
      <Section fond="sable" id="photos-fondateur" etiquette="t-pho">
        <Titre
          niveau={2}
          id="t-pho"
          texte={{ avant: "Autres ", accent: "photos", apres: " du fondateur" }}
        />
        <ul className="pr-photos">
          {PHOTOS_PRESSE_FONDATEUR.map((ph) => (
            <li key={ph.src}>
              <figure>
                <Image
                  src={ph.src}
                  width={ph.largeur}
                  height={ph.hauteur}
                  sizes="(min-width: 900px) 280px, 80vw"
                  alt={ph.alt}
                  loading="lazy"
                />
                <figcaption>{ph.legende}</figcaption>
              </figure>
              <a className="p27-btn" href={ph.telechargement} download>
                Télécharger la photo <Fleche />
              </a>
            </li>
          ))}
        </ul>
        <p className="pr-cond">{MENTION_PHOTOS_PRESSE}.</p>
      </Section>

      {/* 5. Textes à copier */}
      <Section id="textes" etiquette="t-txt">
        <Titre niveau={2} id="t-txt" texte={TITRE_TEXTES} />
        <div className="pr-textes">
          {TEXTES.map((t) => {
            const corps = (
              <>
                {t.paragraphes.map((p) => (
                  <p key={p}>{p}</p>
                ))}
                {t.citations?.map((c) => (
                  <blockquote key={c}>
                    <p>« {c} »</p>
                  </blockquote>
                ))}
                {t.note ? (
                  <p className="pr-cond">
                    {t.note.avant}
                    <Link href={`/fr${t.note.lien.href}`} prefetch={false}>
                      {t.note.lien.texte}
                    </Link>
                    {t.note.apres}
                  </p>
                ) : null}
              </>
            );
            return (
              <div key={t.titre} className="pr-txt">
                <h3>{t.titre}</h3>
                {t.replie ? (
                  <details className="pr-pli" open>
                    <summary>{RESUME_REPLI}</summary>
                    {corps}
                  </details>
                ) : (
                  corps
                )}
              </div>
            );
          })}
        </div>
      </Section>

      {/* 6. Banque d'images et retour à la salle de presse */}
      <Section fond="sable" id="banque-images" etiquette="t-img">
        <Titre niveau={2} id="t-img" texte={TITRE_VISUELS} />
        <div className="pr-croise">
          {LIENS_VISUELS.map((l, i) => (
            <Link key={l.href} className="pr-lien" href={`/fr${l.href}`} prefetch={false}>
              <span className="ic">
                {i === 0 ? (
                  <IconeImage aria-hidden="true" focusable="false" />
                ) : (
                  <Newspaper aria-hidden="true" focusable="false" />
                )}
              </span>
              <span>
                <b>{l.titre}</b>
                <span className="s">{l.texte}</span>
              </span>
            </Link>
          ))}
        </div>
      </Section>

      {/* 7. Contact : le formulaire du site (provenance « presse »), l'adresse en toutes lettres */}
      <Section fond="mocha" id="contact" etiquette="t-contact">
        <span id="presse-form" />
        <Titre niveau={2} id="t-contact" texte={TITRE_CONTACT} />
        <div className="pr-contact">
          <div>
            <a className="pr-mail" href={mailto("Demande presse — Axion-IA.com")}>
              <Mail aria-hidden="true" focusable="false" />
              {EMAIL_PRESSE}
            </a>
            <ul className="pr-puces">
              {CONTACT_PUCES.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
          <div className="pr-formulaire">
            <h3>{CONTACT_FORMULAIRE_TITRE}</h3>
            <UnifiedContactForm defaultType="presse" lockType source={CHEMIN} />
            <p className="pr-cond">
              {CONTACT_CONFIDENTIALITE.avant}
              <Link href={`/fr${CONTACT_CONFIDENTIALITE.lien.href}`} prefetch={false}>
                {CONTACT_CONFIDENTIALITE.lien.texte}
              </Link>
              {CONTACT_CONFIDENTIALITE.apres}
            </p>
          </div>
        </div>
      </Section>

      {/* 8. Appel final : la salle de presse (le lien « Ils parlent de nous » viendra à son ouverture) */}
      <Section id="appel-final" etiquette="t-final">
        <div className="pr-final">
          <Titre niveau={2} id="t-final" texte={APPEL_FINAL_KIT.titre} />
          <p>{APPEL_FINAL_KIT.appui}</p>
          <div className="pr-act">
            <Link className="p27-btn" href={`/fr${CHEMIN}`} prefetch={false}>
              Retour à la salle de presse <Fleche />
            </Link>
          </div>
        </div>
      </Section>
    </CadrePage2027>
  );
}
