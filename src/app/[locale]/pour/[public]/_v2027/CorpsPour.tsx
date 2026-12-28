/**
 * Page « L'IA pour <public> » v2027 (`/fr/pour/<public>`) : composant SERVEUR, aucun JavaScript client. Source : les
 * maquettes `55-pages-publics` (texte et ordre des sections repris tels quels : héros, gains, tâches, enjeux,
 * journée pas à pas, Bras droit IA, offre, FAQ, autres publics, appel). Prix et règle de remboursement : lus de
 * `src/content`. Le texte « En bref » est visible partout (réponse citable) ; seuls quelques textes secondaires sont
 * repliés au téléphone (`pc-seul`, clip 1 px, jamais retirés de la page).
 */
import Link from "next/link";
import { preload } from "react-dom";

import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { REGLE_REMBOURSEMENT } from "@/content/journee-ia-commun";
import { PREMIER_CONTACT } from "@/content/offre";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";
import { BullesFaq } from "../../../secteurs/_v2027/blocs";
import { BrasDroit, Feuille } from "../../../secteurs/_v2027/commun";

import {
  CHEMIN_POUR,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  ETAPES_TITRES,
  PAGES_POUR,
  type PagePour,
} from "./contenu-2027";
import { Pic, SpritePour } from "./icones";
import { jsonLdPour } from "./jsonld-2027";
import { clePour } from "../cles";

const CLASSES_TACHES = ["k-a", "k-b", "k-c", "k-d", "k-e", "k-f"] as const;

/**
 * Fiches « Voir l'exemple » (`/fr/ce-que-l-ia-fait/<slug>`) déjà en ligne. Vide aujourd'hui : un lien vers une page
 * qui n'existe pas serait une erreur 404 ; l'ajout d'un slug ici suffit à rallumer son lien.
 */
export const FICHES_EXISTANTES: ReadonlySet<string> = new Set<string>();

const FLECHE = <Pic id="i-arrow" />;

/** Visuels des trois étapes de la journée (maquette) : décoratifs. */
const VISUELS_ETAPES = [
  <svg
    key="a"
    className="vis pc-seul"
    viewBox="0 0 220 110"
    aria-hidden="true"
    focusable="false"
    width="220"
    height="110"
  >
    <rect x="10" y="12" width="120" height="86" rx="12" fill="var(--color-paper)" />
    <rect x="24" y="30" width="80" height="9" rx="4.5" fill="var(--color-sand-deep)" />
    <rect x="24" y="50" width="62" height="9" rx="4.5" fill="var(--color-sand-deep)" />
    <rect x="24" y="70" width="72" height="9" rx="4.5" fill="var(--color-terracotta-on-mocha)" />
    <circle cx="150" cy="58" r="30" fill="none" stroke="var(--color-mocha)" strokeWidth="7" />
    <path d="M172 80l26 22" stroke="var(--color-mocha)" strokeWidth="9" strokeLinecap="round" />
    <circle cx="150" cy="58" r="12" fill="var(--color-pep-safran)" />
  </svg>,
  <svg
    key="b"
    className="vis pc-seul"
    viewBox="0 0 220 110"
    aria-hidden="true"
    focusable="false"
    width="220"
    height="110"
  >
    <rect x="56" y="8" width="108" height="56" rx="10" fill="var(--color-mocha)" />
    <rect x="70" y="22" width="52" height="8" rx="4" fill="var(--color-pep-safran)" />
    <rect x="70" y="38" width="80" height="8" rx="4" fill="var(--color-terracotta-soft)" />
    <circle cx="50" cy="80" r="13" fill="var(--color-terracotta-on-mocha)" />
    <path d="M28 110a22 18 0 0 1 44 0z" fill="var(--color-terracotta-on-mocha)" />
    <circle cx="110" cy="82" r="13" fill="var(--color-terracotta)" />
    <path d="M88 110a22 18 0 0 1 44 0z" fill="var(--color-terracotta)" />
    <circle cx="170" cy="80" r="13" fill="var(--color-pep-safran)" />
    <path d="M148 110a22 18 0 0 1 44 0z" fill="var(--color-pep-safran)" />
  </svg>,
  <svg
    key="c"
    className="vis pc-seul"
    viewBox="0 0 220 110"
    aria-hidden="true"
    focusable="false"
    width="220"
    height="110"
  >
    <rect x="18" y="6" width="84" height="100" rx="10" fill="var(--color-paper)" />
    <rect x="32" y="22" width="56" height="8" rx="4" fill="var(--color-terracotta)" />
    <rect x="32" y="40" width="44" height="7" rx="3.5" fill="var(--color-sand-deep)" />
    <rect x="32" y="56" width="50" height="7" rx="3.5" fill="var(--color-sand-deep)" />
    <path
      d="M34 88l10-10 10 6 16-18"
      fill="none"
      stroke="var(--color-terracotta-on-mocha)"
      strokeWidth="5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <rect x="118" y="24" width="88" height="64" rx="10" fill="var(--color-mocha)" />
    <rect x="130" y="62" width="14" height="16" rx="3" fill="var(--color-pep-safran)" />
    <rect x="152" y="50" width="14" height="28" rx="3" fill="var(--color-terracotta-on-mocha)" />
    <rect x="174" y="36" width="14" height="42" rx="3" fill="var(--color-terracotta-soft)" />
  </svg>,
] as const;

const adresse = (href: string): string => (href.startsWith("/fr") ? href : `/fr${href}`);
const nw = (t: string) =>
  t.split("Axion-IA.com").flatMap((x, i, a) =>
    i < a.length - 1
      ? [
          x,
          <span key={i} className="nw">
            Axion-IA.com
          </span>,
        ]
      : [x],
  );

export function CorpsPour2027({ slug }: { slug: string }) {
  const p = PAGES_POUR.find((x) => x.slug === slug);
  if (!p) return null;
  return <CorpsPage p={p} />;
}

function CorpsPage({ p }: { p: PagePour }) {
  const chemin = `${CHEMIN_POUR}/${p.slug}`;
  const image = `/refonte/pour/carte-pour-${p.slug}.svg`;
  // Image du héros (LCP) : annoncée dans <head>.
  preload(image, { as: "image", fetchPriority: "high" });
  const autres = PAGES_POUR.filter((x) => x.slug !== p.slug);
  const liens = [
    ...(p.slug === "administrations"
      ? [{ href: "/secteurs/collectivites_public", texte: "Collectivités locales" }]
      : []),
    ...(p.lienAudit ? [p.lienAudit] : []),
    { href: "/journee-ia", texte: "La Journée IA en détail" },
    { href: "/formations", texte: "Les formations IA" },
    { href: "/implementation", texte: "La mise en place de l’IA" },
    { href: "/secteurs", texte: "L’IA par secteur d’activité" },
  ];
  return (
    <CadrePage2027 cle={clePour(p.slug)}>
      <Feuille />
      <FeuillePage2027 cle="pour" />
      <SpritePour />
      <div className="sc-pg">
        <Section fond="mocha" etiquette="hero-heading">
          <div className="sc-hero sombre">
            <div>
              <FilAriane
                items={[
                  { nom: "Accueil", href: "/" },
                  { nom: p.fil, href: chemin },
                ]}
              />
              <span className="sc-pastille">
                <span className="pp">
                  <Pic id={p.picto} />
                </span>
                {p.pastille}
              </span>
              <Titre niveau={1} id="hero-heading" texte={p.h1} />
              <p className="sc-bref" data-en-bref>
                {nw(p.bref)}
              </p>
              <div className="sc-act">
                <BoutonAppel depuis={`pour-${p.slug}`} classe="sc-btn-p" fleche={FLECHE} />
                <a className="sc-lien" href="#taches">
                  Voir les exemples ↓
                </a>
              </div>
              <p className="sc-micro">
                {PREMIER_CONTACT[0]?.toUpperCase()}
                {PREMIER_CONTACT.slice(1)}.
              </p>
            </div>
            <figure className="pub-ill">
              {/* eslint-disable-next-line @next/next/no-img-element -- SVG statique de dimensions fixes (CLS 0) */}
              <img
                src={image}
                width="480"
                height="320"
                alt={p.illAlt}
                decoding="async"
                fetchPriority="high"
              />
            </figure>
          </div>
        </Section>

        <Section id="gains" etiquette="t-g">
          <Titre niveau={2} id="t-g" texte={{ avant: "Ce que vous y ", accent: "gagnez" }} />
          <ul className="pub-gains sc-car" tabIndex={0} aria-label="Les gains visés">
            {p.gains.map((g) => (
              <li key={g.titre}>
                <span className="ic">
                  <Pic id={g.icone} />
                </span>
                <h3>{g.titre}</h3>
                <p className="pc-seul">{g.texte}</p>
              </li>
            ))}
          </ul>
          <div className="m-v" aria-hidden="true">
            Faites défiler →
          </div>
        </Section>

        <Section fond="sable" id="taches" etiquette="t-t">
          <Titre
            niveau={2}
            id="t-t"
            texte={{ avant: "Ce que l’IA prépare ", accent: "pour vous" }}
          />
          <p className="pub-intro pc-seul">
            Six tâches choisies pour vous, chacune avec son garde-fou. L’IA prépare, une personne de
            votre équipe relit et décide.
          </p>
          <ul
            className="sc-tk q6 sc-car"
            tabIndex={0}
            aria-label="Exemples de tâches préparées par l’IA"
          >
            {p.taches.map((t, i) => (
              <li key={t.titre} className={`sc-k ${CLASSES_TACHES[i] ?? "k-a"}`}>
                <span className="t">
                  <i className="tt-mocha">
                    <Pic id={t.icone} />
                  </i>
                  <span>Tâche</span>
                  <span aria-hidden="true">{i + 1}</span>
                </span>
                <h3>{t.titre}</h3>
                <p className="av">
                  <b>Avant</b> <span>{t.avant}</span>
                </p>
                <p className="ap">
                  <b>Avec l’IA</b> <span>{t.apres}</span>
                </p>
                <p className="gf pc-seul">
                  <Pic id="t-shield" />
                  <span>{t.gardeFou}</span>
                </p>
                {FICHES_EXISTANTES.has(t.fiche) ? (
                  <Link href={`/fr/ce-que-l-ia-fait/${t.fiche}`} prefetch={false} className="go">
                    Voir l’exemple<span className="pc-seul"> : {t.titre}</span> {FLECHE}
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
          <div className="m-v" aria-hidden="true">
            Faites défiler →
          </div>
        </Section>

        <Section id="enjeux" etiquette="t-e">
          <Titre niveau={2} id="t-e" texte={p.enjeuxTitre} />
          <p className="pub-intro pc-seul">{p.enjeuxIntro}</p>
          <ul className="pub-enj">
            {p.enjeux.map((e, i) => (
              <li key={e.titre} className={i === 2 ? "pc-seul" : undefined}>
                <h3>{e.titre}</h3>
                <p>{e.texte}</p>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="journee" etiquette="t-j">
          <Titre
            niveau={2}
            id="t-j"
            texte={{ avant: "Votre Journée\u00a0IA, ", accent: "pas à pas" }}
          />
          <ol className="pub-jr">
            {p.etapes.map((e, i) => (
              <li key={ETAPES_TITRES[i]}>
                <span className="n" aria-hidden="true">
                  {i + 1}
                </span>
                <h3>{ETAPES_TITRES[i]}</h3>
                <p>{e}</p>
                {VISUELS_ETAPES[i]}
              </li>
            ))}
          </ol>
        </Section>

        <BrasDroit />

        <Section fond="peche" id="offre" etiquette="t-o">
          <Titre
            niveau={2}
            id="t-o"
            texte={{ avant: "La Journée\u00a0IA, ", accent: "chez vous" }}
          />
          <div className="sc-of">
            <div className="prix">
              <b>{formatTierPrice(JOURNEE_IA_TIER)}</b>
              <span>la journée, dans vos locaux, partout en France</span>
              <ul>
                <li>L’audit de vos tâches le matin</li>
                <li>4&nbsp;h de formation l’après-midi, jusqu’à 15 personnes</li>
                <li className="pc-seul">Une attestation pour chaque participant</li>
                <li>Le rapport et le plan sur 90 jours</li>
                <li className="pc-seul">Le Bras droit IA, dès la fin de votre Journée IA</li>
              </ul>
            </div>
            <div className="reg">
              {p.perimetre ? <p className="per">{p.perimetre}</p> : null}
              <p className="f">{REGLE_REMBOURSEMENT.phrase}</p>
              <p className="c">{REGLE_REMBOURSEMENT.condition}</p>
              <p>
                <Link href="/fr/conditions-generales#article-47" prefetch={false} className="cg">
                  Voir les conditions (CGV, article 47)
                </Link>
              </p>
              <p>
                <Link href="/fr/journee-ia" prefetch={false} className="sc-btn-p">
                  Voir la Journée IA {FLECHE}
                </Link>
              </p>
            </div>
          </div>
        </Section>

        <Section fond="mocha" id="faq" etiquette="t-f">
          {/* Deux colonnes dès 1 100 px (maquette) : titre et bulles à gauche, questions à droite. */}
          <div className="pub-faq">
            <div>
              <Titre niveau={2} id="t-f" texte={{ avant: "Vos ", accent: "questions" }} />
              <BullesFaq />
            </div>
            <div className="sc-faq">
              <Faq id={`faq-${p.slug}`} questions={p.faq} jsonLd={false} premiereOuverte />
            </div>
          </div>
        </Section>

        <Section fond="sable" id="autres" etiquette="t-a">
          <Titre
            niveau={2}
            id="t-a"
            texte={{ avant: "L’IA pour les autres ", accent: "publics" }}
          />
          <ul className="sc-pills pub-pills">
            {autres.map((x) => (
              <li key={x.slug}>
                <Link href={`/fr${CHEMIN_POUR}/${x.slug}`} prefetch={false}>
                  <span className="pp-i">
                    <Pic id={x.picto} />
                  </span>
                  <span>{x.court}</span>
                </Link>
              </li>
            ))}
          </ul>
          <ul className="pub-liens">
            {liens.map((l) => (
              <li key={l.href}>
                <Link href={adresse(l.href)} prefetch={false}>
                  {l.texte}
                </Link>
              </li>
            ))}
          </ul>
          <p className="sc-maj">
            Rédigé par l’équipe <span className="nw">Axion-IA.com</span> avec l’aide d’une IA, sous
            la responsabilité de Williams Jullin, fondateur. Mis à jour le{" "}
            <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>.{" "}
            <Link href="/fr/equipe/williams" prefetch={false} className="sc-lien">
              Qui est derrière
            </Link>
          </p>
        </Section>

        <section className="sc-nuit" id="appel-final" aria-labelledby="t-final">
          <div className="p27-in">
            <Titre
              niveau={2}
              id="t-final"
              texte={{
                avant: "Des heures rendues à votre ",
                accent: "équipe",
                apres: "\u00a0? Parlons-en.",
              }}
            />
            <p className="st">
              {PREMIER_CONTACT[0]?.toUpperCase()}
              {PREMIER_CONTACT.slice(1)}.
            </p>
            <div className="sc-act">
              <BoutonAppel depuis={`pour-${p.slug}-final`} />
              <Link href="/fr/contact" prefetch={false} className="sc-lien">
                Une question ? Nous écrire
              </Link>
            </div>
          </div>
          <picture>
            <source
              media="(max-width:767px)"
              srcSet="/refonte/secteurs/nuit-m.svg"
              width="390"
              height="180"
            />
            <img
              className="fen"
              src="/refonte/secteurs/nuit-d.svg"
              alt=""
              width="1440"
              height="300"
              loading="lazy"
              decoding="async"
            />
          </picture>
        </section>
      </div>
      <JsonLd graphe={jsonLdPour(p)} />
    </CadrePage2027>
  );
}
