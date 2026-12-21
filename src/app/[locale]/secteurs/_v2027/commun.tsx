/**
 * Éléments communs aux trois corps Secteurs v2027 (hub, fiche, secteur × activité) : composants SERVEUR, aucun
 * JavaScript client. Les adresses sont écrites SANS préfixe de locale ; `adresse()` pose `/fr` (une seule locale).
 * Prix, règle de remboursement, Bras droit IA et premier contact sont LUS de leurs sources (`src/content`).
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { BRAS_DROIT_IA } from "@/content/bras-droit-ia";
import { REGLE_REMBOURSEMENT } from "@/content/journee-ia-commun";
import { PREMIER_CONTACT } from "@/content/offre";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";

import { DATE_MAJ_ISO, DATE_MAJ_LISIBLE, type Secteur2027 } from "./contenu-2027";
import { Fleche, Icone } from "./icones";

export const CLE_FEUILLE = "secteurs";
const IMG = "/refonte/secteurs";
const ILLU = "/illustrations/secteurs";

export const adresse = (href: string): string => `/fr${href === "/" ? "" : href}`;

export function Feuille() {
  return <FeuillePage2027 cle={CLE_FEUILLE} />;
}

export const majuscule = (t: string): string => `${t.charAt(0).toUpperCase()}${t.slice(1)}`;

/**
 * Illustration d'un secteur (SVG de public/illustrations/secteurs, ratio 16:10) : dimensions fixes, jamais déformée
 * (`object-fit`), CLS 0. `taille` 96 = vignette ; 640 et 1200 = scène (la 1200 a une version téléphone sous 900 px).
 */
export function Photo({
  slug,
  taille,
  alt = "",
  sizes,
  priorite = false,
  lazy = false,
}: {
  slug: string;
  taille: 96 | 640 | 1200;
  alt?: string;
  sizes?: string;
  priorite?: boolean;
  lazy?: boolean;
}) {
  const hauteur = taille === 96 ? 96 : Math.round(taille * 0.625);
  const commun = {
    width: taille,
    height: hauteur,
    decoding: "async" as const,
    ...(sizes ? { sizes } : {}),
    ...(priorite ? { fetchPriority: "high" as const } : {}),
    ...(lazy ? { loading: "lazy" as const } : {}),
  };
  if (taille === 96) {
    // eslint-disable-next-line @next/next/no-img-element -- fichiers statiques de public/, dimensions fixes
    return <img src={`${ILLU}/${slug}-vignette.svg`} alt={alt} {...commun} />;
  }
  return (
    <picture>
      <source media="(max-width:899px)" srcSet={`${ILLU}/${slug}-hero-mobile.svg`} />
      <img src={`${ILLU}/${slug}-hero.svg`} alt={alt} {...commun} />
    </picture>
  );
}

/** Lien fléché (texte souligné, cible ≥ 44 px). */
export function LienFleche({
  href,
  children,
  etiquette,
}: {
  href: string;
  children: ReactNode;
  etiquette?: string;
}) {
  return (
    <Link
      href={adresse(href)}
      prefetch={false}
      className="sc-lien"
      {...(etiquette ? { "aria-label": etiquette } : {})}
    >
      {children}
      <Fleche />
    </Link>
  );
}

/** Rangée du héros : bouton d'appel (registre) et un lien secondaire. */
export function ActionsHeros({
  depuis,
  lien,
  ancre,
}: {
  depuis: string;
  lien: { href: string; texte: string };
  ancre?: boolean;
}) {
  return (
    <div className="sc-act">
      <BoutonAppel depuis={depuis} />
      {ancre ? (
        <a className="sc-lien" href={lien.href}>
          {lien.texte}
        </a>
      ) : (
        <LienFleche href={lien.href}>{lien.texte}</LienFleche>
      )}
    </div>
  );
}

/** Carte de tâche : « Avant » / « Avec l'IA » (jamais de chiffre). `numero` : ordre dans la fiche secteur. */
export function CarteTache({
  icone,
  surtitre,
  titre,
  avant,
  apres,
  numero,
  lien,
}: {
  icone: string;
  surtitre: string;
  titre: string;
  avant: string;
  apres: string;
  numero?: number;
  lien?: { href: string; etiquette: string };
}) {
  return (
    <li className="sc-k">
      <span className="t">
        <i>
          <Icone id={icone} />
        </i>
        <span>{surtitre}</span>
        {numero ? <span aria-hidden="true">{numero}</span> : null}
      </span>
      <h3>{titre}</h3>
      <p className="av">
        <b>Avant</b>
        {" "}
        <span>{avant}</span>
      </p>
      <p className="ap">
        <b>Avec l’IA</b>
        {" "}
        <span>{apres}</span>
      </p>
      {lien ? (
        <Link href={adresse(lien.href)} prefetch={false} className="go" aria-label={lien.etiquette}>
          <span className="pc">Voir le secteur</span>
          <Fleche />
        </Link>
      ) : null}
    </li>
  );
}

/** Frise « Avant / Avec l'IA » de la fiche secteur : deux panneaux, tracés aux couleurs de la charte. */
export function AvantApres({ avant, apres }: { avant: string; apres: string }) {
  return (
    <div className="sc-ap">
      <div className="pn av">
        <em>Aujourd’hui</em>
        <p>{avant}</p>
        <svg className="v" viewBox="0 0 200 150" aria-hidden="true" focusable="false">
          <g transform="rotate(-8 60 50)">
            <rect x="14" y="20" width="76" height="62" rx="8" fill="var(--color-pep-jaune-clair)" />
            <rect
              x="26"
              y="38"
              width="46"
              height="7"
              rx="3.5"
              fill="var(--color-ink)"
              opacity=".5"
            />
            <rect
              x="26"
              y="52"
              width="32"
              height="7"
              rx="3.5"
              fill="var(--color-ink)"
              opacity=".3"
            />
          </g>
          <g transform="rotate(6 130 60)">
            <rect
              x="96"
              y="40"
              width="70"
              height="58"
              rx="8"
              fill="var(--color-terracotta-on-mocha)"
            />
            <rect
              x="108"
              y="58"
              width="44"
              height="7"
              rx="3.5"
              fill="var(--color-ink)"
              opacity=".5"
            />
          </g>
          <g transform="rotate(-3 90 110)">
            <rect x="40" y="86" width="84" height="48" rx="8" fill="var(--color-mocha-fg)" />
            <rect
              x="52"
              y="104"
              width="52"
              height="7"
              rx="3.5"
              fill="var(--color-ink)"
              opacity=".4"
            />
          </g>
        </svg>
      </div>
      <div className="fl" aria-hidden="true">
        <Fleche />
      </div>
      <div className="pn ap">
        <em>Avec l’IA</em>
        <p>{apres}</p>
        <svg className="v" viewBox="0 0 200 150" aria-hidden="true" focusable="false">
          <rect x="24" y="24" width="152" height="104" rx="14" fill="var(--color-mocha-fg)" />
          <rect x="40" y="44" width="120" height="12" rx="6" fill="var(--color-terracotta)" />
          <rect x="40" y="68" width="92" height="12" rx="6" fill="var(--color-hm-sable-clair)" />
          <rect x="40" y="92" width="104" height="12" rx="6" fill="var(--color-hm-sable-clair)" />
          <circle cx="160" cy="112" r="22" fill="var(--color-pep-vert-light)" />
          <path
            d="m150 112 7 7 13-15"
            fill="none"
            stroke="var(--color-ink)"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}

/** Pastilles « Vos mots, pas du jargon » : lexique métier du secteur. */
export function Lexique({ mots }: { mots: readonly string[] }) {
  return (
    <ul className="sc-lex">
      {mots.map((m) => (
        <li key={m}>{m}</li>
      ))}
    </ul>
  );
}

/** Bras droit IA : la ligne validée, rien d'autre (aucune fonction citée, registre du 16/12). */
export function BrasDroit() {
  return (
    <Section fond="mocha" id="bras-droit" etiquette="t-bras">
      <div className="sc-bd">
        <div>
          <Titre niveau={2} id="t-bras" texte={{ avant: "Le ", accent: "Bras droit IA" }} />
          <p data-bd>{BRAS_DROIT_IA.ligne}</p>
        </div>
        <div className="vis">
          <svg viewBox="0 0 320 300" aria-hidden="true" focusable="false">
            <rect x="30" y="224" width="260" height="46" rx="10" fill="var(--color-pep-safran)" />
            <rect
              x="48"
              y="238"
              width="90"
              height="10"
              rx="5"
              fill="var(--color-ink)"
              opacity=".5"
            />
            <rect x="52" y="160" width="100" height="56" rx="10" fill="var(--color-mocha-fg)" />
            <rect
              x="168"
              y="160"
              width="100"
              height="56"
              rx="10"
              fill="var(--color-terracotta-on-mocha)"
            />
            <rect
              x="100"
              y="96"
              width="100"
              height="56"
              rx="10"
              fill="var(--color-pep-vert-light)"
            />
            <g transform="rotate(8 236 56)">
              <rect
                x="196"
                y="28"
                width="90"
                height="52"
                rx="10"
                fill="none"
                stroke="var(--color-pep-jaune-clair)"
                strokeWidth="4"
                strokeDasharray="8 8"
              />
            </g>
            <path
              d="M236 20v16M228 28h16"
              stroke="var(--color-pep-jaune-clair)"
              strokeWidth="5"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>
    </Section>
  );
}

/** Offre : prix (pricing.ts), règle de remboursement et condition (journee-ia-commun.ts), lien CGV. */
export function OffreJournee({ avecEquipe = false }: { avecEquipe?: boolean }) {
  return (
    <Section fond="peche" id="offre" etiquette="t-offre">
      <Titre niveau={2} id="t-offre" texte={{ avant: "La Journée IA, ", accent: "chez vous" }} />
      <div className="sc-of">
        <div className="prix">
          <b>{formatTierPrice(JOURNEE_IA_TIER)}</b>
          <span>la journée, dans vos locaux</span>
        </div>
        <div className="reg">
          <p className="f">{REGLE_REMBOURSEMENT.phrase}</p>
          <p className="c">{REGLE_REMBOURSEMENT.condition}</p>
          {avecEquipe ? (
            <p className="c">Un spécialiste de l’équipe Axion-IA.com vient chez vous.</p>
          ) : null}
          <p>
            <Link href="/fr/conditions-generales#article-47" prefetch={false} className="cg">
              Voir les conditions (CGV, article 47)
            </Link>
          </p>
          <p>
            <Link href="/fr/journee-ia" prefetch={false} className="sc-btn-p">
              Voir la Journée IA
              <Fleche />
            </Link>
          </p>
        </div>
      </div>
    </Section>
  );
}

/** Dernier écran : appel (premier contact lu de `PREMIER_CONTACT`) et « Nous écrire ». */
export function AppelFinal({ depuis }: { depuis: string }) {
  return (
    <section className="sc-nuit" id="appel-final" aria-labelledby="t-final">
      <div className="p27-in">
        <Titre
          niveau={2}
          id="t-final"
          texte={{
            avant: "Des heures rendues dans votre ",
            accent: "métier",
            apres: " ? Parlons-en.",
          }}
        />
        <p className="st">{majuscule(PREMIER_CONTACT)}.</p>
        <div className="sc-act">
          <BoutonAppel depuis={depuis} />
          <Link href="/fr/contact" prefetch={false} className="sc-lien">
            Une question ? Nous écrire
          </Link>
        </div>
      </div>
      <picture>
        <source media="(max-width:767px)" srcSet={`${IMG}/nuit-m.svg`} width="390" height="180" />
        <img
          className="fen"
          src={`${IMG}/nuit-d.svg`}
          alt=""
          width="1440"
          height="300"
          loading="lazy"
          decoding="async"
        />
      </picture>
    </section>
  );
}

/** Signature de production (maquette) : rédaction, responsabilité, date, lien « Qui est derrière ». */
export function MiseAJour({ avecStatut = false }: { avecStatut?: boolean }) {
  return (
    <p className="sc-maj">
      Rédigé par l’équipe <span className="nw">Axion-IA.com</span> avec l’aide d’une IA, sous la
      responsabilité de Williams Jullin, fondateur. Mis à jour le{" "}
      <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>.{" "}
      <Link href="/fr/equipe/williams" prefetch={false} className="sc-lien">
        Qui est derrière
      </Link>
      {avecStatut ? (
        <>
          {" "}
          Les collaborateurs d’<span className="nw">Axion-IA.com</span> exercent sous leur propre
          statut professionnel.
        </>
      ) : null}
    </p>
  );
}

/** Pastilles des autres secteurs (défilent au téléphone). */
export function AutresSecteurs({ secteurs }: { secteurs: readonly Secteur2027[] }) {
  return (
    <ul className="sc-pills">
      {secteurs.map((s) => (
        <li key={s.slug}>
          <Link href={adresse(`/secteurs/${s.slug}`)} prefetch={false}>
            <Photo slug={s.slug} taille={96} lazy />
            <span>{s.label}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
