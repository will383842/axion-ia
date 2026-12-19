/**
 * Salle de presse, corps v2027 : composant SERVEUR, aucun JavaScript client (le bouton « Copier » de la maquette n'est
 * pas repris : le texte à citer est sélectionnable d'un geste). Rendu seulement si `pageNouvelle("presse", locale)`.
 *
 * Preuves réelles seulement : un communiqué par ligne publiée en console (jamais d'exemple), la citation du fondateur,
 * le vrai portrait. Aucun client, avis, cas ni logo de média. Le lien « Ils parlent de nous » n'est PAS rendu tant que
 * la page n'existe pas (décision D5) : à la bascule, une petite PR de liens croisés l'ajoute.
 * CSS : `public/refonte/pages/presse.css` (statique, sous `.p27`).
 */
import {
  ArrowRight,
  Building2,
  Euro,
  FileText,
  LayoutGrid,
  Mail,
  Mic,
  Newspaper,
  PenLine,
  ShieldCheck,
  User,
  Video,
  Languages,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { fmtDate } from "@/lib/intl";
import { getPublishedPressReleases } from "@/server/press/queries";

import {
  ACTIONS_HERO_SALLE,
  ACTIONS_PORTE_PAROLE,
  APPEL_FINAL_SALLE,
  CHEMIN,
  CHEMIN_KIT,
  CLE_PAGE,
  COMMUNIQUES_SUITE,
  COMMUNIQUES_VIDE,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  EN_BREF,
  FAITS,
  FAQ,
  FIL,
  H1,
  LIRE_COMMUNIQUE,
  NOTE_PITCH_APRES,
  NOTE_PITCH_AVANT,
  PITCH,
  PORTE_PAROLE,
  SURTITRE,
  TITRE_COMMUNIQUES,
  TITRE_FAITS,
  TITRE_FAQ,
  TITRE_PITCH,
  TITRE_PORTE_PAROLE,
  mailto,
  type IconeFait,
} from "./contenu-2027";
import { jsonLdPresse2027 } from "./jsonld-2027";
import { Morceaux } from "./Morceaux";

const BASE = "/refonte/pages/presse";

const ICONES: Record<IconeFait, ReactNode> = {
  societe: <Building2 aria-hidden="true" focusable="false" />,
  personne: <User aria-hidden="true" focusable="false" />,
  prestations: <LayoutGrid aria-hidden="true" focusable="false" />,
  prix: <Euro aria-hidden="true" focusable="false" />,
  remboursement: <ShieldCheck aria-hidden="true" focusable="false" />,
  immatriculation: <FileText aria-hidden="true" focusable="false" />,
};

const FORMATS: ReactNode[] = [
  <Languages key="l" aria-hidden="true" focusable="false" />,
  <PenLine key="e" aria-hidden="true" focusable="false" />,
  <Mic key="m" aria-hidden="true" focusable="false" />,
  <Video key="v" aria-hidden="true" focusable="false" />,
];

function Fleche() {
  return <ArrowRight className="pr-chev" aria-hidden="true" focusable="false" />;
}

export async function CorpsPresse2027() {
  const communiques = await getPublishedPressReleases("fr");
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle={CLE_PAGE} />
      <JsonLd graphe={[jsonLdPresse2027(communiques)]} />

      {/* 1. Héros : titre, « En bref » citable, deux actions ; à droite le portrait du porte-parole */}
      <Section etiquette="hero-heading">
        <div className="pr-hero">
          <div>
            <FilAriane items={[...FIL]} />
            <p className="pr-surtitre">{SURTITRE}</p>
            <Titre niveau={1} id="hero-heading" large texte={H1} />
            <p className="pr-lead" data-en-bref>
              {EN_BREF}
            </p>
            <div className="pr-act">
              <Link className="p27-btn" href={`/fr${CHEMIN_KIT}`} prefetch={false}>
                {ACTIONS_HERO_SALLE.kit} <Fleche />
              </Link>
              <a className="pr-btn2" href={mailto("Demande presse — Axion-IA.com")}>
                <Mail aria-hidden="true" focusable="false" />
                {ACTIONS_HERO_SALLE.mail}
              </a>
            </div>
          </div>
          <figure className="pr-vis pr-vis--portrait">
            <Image
              src={`${BASE}/williams-jullin-visage-600.webp`}
              width={600}
              height={760}
              sizes="(min-width: 900px) 320px, 70vw"
              alt={PORTE_PAROLE.alt}
              priority
            />
          </figure>
        </div>
      </Section>

      {/* 2. Le pitch citable */}
      <Section fond="sable" id="pitch" etiquette="t-pitch">
        <Titre niveau={2} id="t-pitch" texte={TITRE_PITCH} />
        <div className="pr-pitch">
          <div className="pr-cit">
            <p id="press-pitch">{PITCH}</p>
          </div>
          <p className="pr-cond">
            {NOTE_PITCH_AVANT}
            <Link href="/fr/conditions-generales" prefetch={false}>
              conditions générales
            </Link>
            {NOTE_PITCH_APRES}
          </p>
        </div>
      </Section>

      {/* 3. Les faits */}
      <Section id="faits" etiquette="t-faits">
        <Titre niveau={2} id="t-faits" texte={TITRE_FAITS} />
        <ul className="pr-faits" aria-label="Faits clés">
          {FAITS.map((f) => (
            <li key={f.icone} className={f.fort ? "pr-fait fort" : "pr-fait"}>
              <span className="ic">{ICONES[f.icone]}</span>
              <b>{f.valeur}</b>
              <span className="t">
                {f.texte}
                {f.lien ? (
                  <>
                    <br />
                    <Link href={`/fr${f.lien.href}`} prefetch={false}>
                      {f.lien.libelle}
                    </Link>
                  </>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      {/* 4. Communiqués : ceux publiés en console, du plus récent au plus ancien */}
      <Section fond="sable" id="communiques" etiquette="t-com">
        <Titre niveau={2} id="t-com" texte={TITRE_COMMUNIQUES} />
        {[...communiques]
          .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
          .map((c) => {
            const d = new Date(`${c.publishedAt}T12:00:00Z`);
            return (
              <article key={c.slug} className="pr-com" aria-labelledby={`com-${c.slug}`}>
                <div className="date">
                  <span className="jour">{d.getUTCDate()}</span>
                  <span className="mois">{fmtDate(d, "fr").replace(/^\d+(?:er)?\s/, "")}</span>
                </div>
                <div className="corps">
                  <h3 id={`com-${c.slug}`}>{c.title}</h3>
                  {c.dek ? <p>{c.dek}</p> : null}
                  <Link className="p27-btn" href={`/fr${CHEMIN}/${c.slug}`} prefetch={false}>
                    {LIRE_COMMUNIQUE} <Fleche />
                  </Link>
                </div>
              </article>
            );
          })}
        <p className="pr-cond">
          Mis à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>.
        </p>
        <p className="pr-vide">
          <Newspaper aria-hidden="true" focusable="false" />
          <span>{communiques.length === 0 ? COMMUNIQUES_VIDE : COMMUNIQUES_SUITE}</span>
        </p>
      </Section>

      {/* 5. Porte-parole */}
      <Section fond="mocha" id="porte-parole" etiquette="t-pp">
        <Titre niveau={2} id="t-pp" texte={TITRE_PORTE_PAROLE} />
        <div className="pr-pp">
          <div className="pr-arche">
            <Image
              src={`${BASE}/williams-jullin-visage-600.webp`}
              width={600}
              height={760}
              sizes="(min-width: 900px) 280px, 70vw"
              alt={PORTE_PAROLE.alt}
              loading="lazy"
            />
          </div>
          <div>
            <p className="pr-nom">{PORTE_PAROLE.nom}</p>
            <p className="pr-role">{PORTE_PAROLE.role}</p>
            <blockquote>
              <p>« {PORTE_PAROLE.citation} »</p>
            </blockquote>
            <ul className="pr-puces">
              {PORTE_PAROLE.formats.map((f, i) => (
                <li key={f}>
                  {FORMATS[i]}
                  {f}
                </li>
              ))}
            </ul>
            <div className="pr-act">
              <a className="p27-btn" href={mailto("Demande d’interview")}>
                {ACTIONS_PORTE_PAROLE.interview} <Fleche />
              </a>
              <Link className="pr-btn2" href="/fr/equipe/williams" prefetch={false}>
                {ACTIONS_PORTE_PAROLE.fiche}
              </Link>
            </div>
          </div>
        </div>
      </Section>

      {/* 6. Questions des journalistes (texte visible ; pas de FAQPage, décision de la fiche SEO) */}
      <Section fond="sable" id="faq" etiquette="t-faq">
        <Titre niveau={2} id="t-faq" texte={TITRE_FAQ} />
        <div className="p27-faq pr-faq-w">
          {FAQ.map((x, i) => (
            <details key={x.q} name="faq-presse" open={i === 0}>
              <summary data-faq-q>{x.q}</summary>
              <p className="p27-rep" data-faq-a>
                <Morceaux liste={x.r} />
              </p>
            </details>
          ))}
        </div>
      </Section>

      {/* 7. Appel final */}
      <Section fond="mocha" id="appel-final" etiquette="t-final">
        <div className="pr-final">
          <Titre niveau={2} id="t-final" texte={APPEL_FINAL_SALLE.titre} />
          <p>{APPEL_FINAL_SALLE.appui}</p>
          <div className="pr-act">
            <Link className="p27-btn" href={`/fr${CHEMIN_KIT}#contact`} prefetch={false}>
              {APPEL_FINAL_SALLE.bouton} <Fleche />
            </Link>
            <Link className="pr-lienf" href={`/fr${CHEMIN_KIT}`} prefetch={false}>
              {APPEL_FINAL_SALLE.lien}
            </Link>
          </div>
        </div>
      </Section>
    </CadrePage2027>
  );
}
