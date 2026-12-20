/**
 * Éléments communs aux trois corps Secteurs v2027 (hub, fiche, secteur × activité) : composants SERVEUR, aucun
 * composant client ; un seul petit script en ligne (`ScriptSecteurs`) replie les détails au téléphone et pose la
 * barre « Réserver un appel » collée, comme la maquette. Les adresses sont écrites SANS préfixe de locale ;
 * `adresse()` pose `/fr` (une seule locale). Prix, règle de remboursement, Bras droit IA et premier contact sont
 * LUS de leurs sources (`src/content`).
 */
import Link from "next/link";
import Script from "next/script";
import type { ReactNode } from "react";

import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { BRAS_DROIT_IA } from "@/content/bras-droit-ia";
import { REGLE_REMBOURSEMENT } from "@/content/journee-ia-commun";
import { PREMIER_CONTACT } from "@/content/offre";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";
import { RDV } from "@/components/nav/v2027/nav-registre";
import { buildBreadcrumbJsonLd, buildFaqJsonLd } from "@/lib/seo";

import {
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  type Secteur2027,
  type TitreAccent2027,
} from "./contenu-2027";
import { Fleche, Icone } from "./icones";

export const CLE_FEUILLE = "secteurs";
const IMG = "/refonte/secteurs";

export const adresse = (href: string): string => `/fr${href === "/" ? "" : href}`;

export function Feuille() {
  return <FeuillePage2027 cle={CLE_FEUILLE} />;
}

export const majuscule = (t: string): string => `${t.charAt(0).toUpperCase()}${t.slice(1)}`;

/** Marque et mots à trait d'union insécables (jamais de retour à la ligne au trait d'union), comme la maquette. */
const MOTS_INSECABLES = /(Axion-IA\.com|(?<![\p{L}\d_-])\p{L}+(?:-[\p{L}’]+)+(?![\p{L}\d_-]))/gu;

export function Typo({ t }: { t: string }) {
  const morceaux = t.split(MOTS_INSECABLES);
  return (
    <>
      {morceaux.map((m, i) =>
        i % 2 === 1 ? (
          <span key={i} className="nw">
            {m}
          </span>
        ) : (
          m
        ),
      )}
    </>
  );
}

/** Titre de section : classe `h2`, mot d'accent en italique. */
export function H2({ id, titre }: { id: string; titre: TitreAccent2027 | string }) {
  return (
    <h2 className="h2" id={id}>
      {typeof titre === "string" ? (
        <Typo t={titre} />
      ) : (
        <>
          <Typo t={titre.avant} />
          <em className="acc">{titre.accent}</em>
          <Typo t={titre.apres} />
        </>
      )}
    </h2>
  );
}

type Fond = "peche" | "sable" | "mocha" | "brique" | null;

/** Bande de page (maquette : `section.band`) ; `extra` = classes de composition (`sc-2c`, `serre`…). */
export function Bande({
  id,
  etiquette,
  fond = null,
  extra,
  children,
}: {
  id?: string;
  etiquette?: string;
  fond?: Fond;
  extra?: string;
  children: ReactNode;
}) {
  const classe = ["band", fond, extra].filter(Boolean).join(" ");
  return (
    <section id={id} aria-labelledby={etiquette} className={classe}>
      <div className="in">{children}</div>
    </section>
  );
}

/**
 * Photo d'un secteur (WebP de public/refonte/secteurs : 96, 640 et 1200 px de large, ratio 8:5) : dimensions
 * fixes, jamais déformée (`aspect-ratio` + `object-fit`), CLS 0. `taille` 96 = pastille ; 640 = tuile ; 1200 = scène.
 */
export function Photo({
  slug,
  taille,
  alt = "",
  sizes,
  priorite = false,
}: {
  slug: string;
  taille: 96 | 640 | 1200;
  alt?: string;
  sizes?: string;
  priorite?: boolean;
}) {
  const largeur = taille === 96 ? 96 : taille;
  const hauteur = taille === 96 ? 96 : taille === 640 ? 400 : 750;
  const srcSet =
    taille === 96 ? undefined : `${IMG}/${slug}-640.webp 640w, ${IMG}/${slug}-1200.webp 1200w`;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- fichiers statiques de public/, dimensions fixes
    <img
      src={`${IMG}/${slug}-${taille}.webp`}
      {...(srcSet ? { srcSet } : {})}
      {...(sizes ? { sizes } : {})}
      width={largeur}
      height={hauteur}
      alt={alt}
      decoding="async"
      {...(priorite ? { fetchPriority: "high" as const } : { loading: "lazy" as const })}
    />
  );
}

/** Fil d'Ariane de la maquette (`ol.sc-fil`) + BreadcrumbList. `long` : quatre niveaux. */
export function Fil({ items }: { items: ReadonlyArray<{ nom: string; href: string }> }) {
  const dernier = items.length - 1;
  return (
    <>
      <nav aria-label="Fil d’Ariane">
        <ol className={`sc-fil${items.length > 3 ? "long" : ""}`}>
          {items.map((it, i) => (
            <li key={it.href}>
              {i === dernier ? (
                <span aria-current="page">{it.nom}</span>
              ) : (
                <Link href={adresse(it.href)} prefetch={false}>
                  {it.nom}
                </Link>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <JsonLd
        graphe={[
          buildBreadcrumbJsonLd({
            locale: "fr",
            items: items.map((i) => ({ name: i.nom, href: i.href })),
          }),
        ]}
      />
    </>
  );
}

/** Bouton plein « Réserver un appel » (registre) ; `clair` : sur fond sombre. */
export function BoutonAppel({ depuis, clair = false }: { depuis: string; clair?: boolean }) {
  return (
    <Link
      href={`/fr${RDV.href}?depuis=${encodeURIComponent(depuis)}`}
      prefetch={false}
      className={`btn-p${clair ? "clair" : ""}`}
    >
      {RDV.fr} <Fleche />
    </Link>
  );
}

/** Micro-ligne sous le bouton du héros : premier contact lu de `PREMIER_CONTACT`. */
export function Micro() {
  return <p className="sc-micro">{majuscule(PREMIER_CONTACT)}.</p>;
}

/** Lien secondaire fléché (`lien-fl`). */
export function LienFl({
  href,
  children,
  ancre = false,
}: {
  href: string;
  children: ReactNode;
  ancre?: boolean;
}) {
  return ancre ? (
    <a className="lien-fl" href={href}>
      {children}
    </a>
  ) : (
    <Link className="lien-fl" href={adresse(href)} prefetch={false}>
      {children}
    </Link>
  );
}

/** Carte de tâche : « Avant » (replié au téléphone) / « Avec l'IA » (jamais de chiffre). */
export function CarteTache({
  icone,
  surtitre,
  titre,
  avant,
  apres,
  numero,
  etiquetteNumero = "Tâche",
  teinte,
}: {
  icone: string;
  surtitre?: string;
  titre: string;
  avant: string;
  apres: string;
  numero?: number;
  etiquetteNumero?: string;
  teinte: string;
}) {
  return (
    <li className={`sc-k ${teinte}`}>
      <span className="t">
        <i className="tt-mocha">
          <Icone id={icone} />
        </i>
        {surtitre ? <Typo t={surtitre} /> : null}
        {numero ? (
          <span className="tn" data-l={etiquetteNumero} aria-hidden="true">
            {numero}
          </span>
        ) : null}
      </span>
      <h3>
        <Typo t={titre} />
      </h3>
      <details className="av sc-plus" data-m open>
        <summary>Avant</summary>
        <p>
          <Typo t={avant} />
        </p>
      </details>
      <p className="ap">
        <b>Avec l’IA</b>
        <span>
          <Typo t={apres} />
        </span>
      </p>
    </li>
  );
}

export const TEINTES_CARTES = ["k-a", "k-b", "k-c", "k-d", "k-e"] as const;

/** Frise « Aujourd'hui / Avec l'IA » : deux panneaux, tracés aux couleurs de la charte. */
export function AvantApres({ avant, apres }: { avant: string; apres: string }) {
  return (
    <div className="sc-ap">
      <div className="pn av">
        <em>Aujourd’hui</em>
        <p>
          <Typo t={avant} />
        </p>
        <svg className="v" viewBox="0 0 200 150" aria-hidden="true" focusable="false">
          <g transform="rotate(-8 60 50)">
            <rect x="14" y="20" width="76" height="62" rx="8" fill="var(--color-pep-safran)" />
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
        <p>
          <Typo t={apres} />
        </p>
        <svg className="v" viewBox="0 0 200 150" aria-hidden="true" focusable="false">
          <rect x="24" y="24" width="152" height="104" rx="14" fill="var(--color-mocha-fg)" />
          <rect x="40" y="44" width="120" height="12" rx="6" fill="var(--color-terracotta)" />
          <rect x="40" y="68" width="92" height="12" rx="6" fill="var(--color-sand-deep)" />
          <rect x="40" y="92" width="104" height="12" rx="6" fill="var(--color-sand-deep)" />
          <circle cx="160" cy="112" r="22" fill="var(--color-hm-corail-clair)" />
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
        <li key={m}>
          <Typo t={m} />
        </li>
      ))}
    </ul>
  );
}

/** Illustration de bulles sous le titre de la FAQ (deux colonnes dès 1 100 px). */
function BullesFaq() {
  return (
    <div className="sc-qv" aria-hidden="true">
      <svg viewBox="0 0 240 180" focusable="false">
        <rect x="14" y="14" width="150" height="86" rx="18" fill="var(--color-pep-safran)" />
        <path d="M44 100l-6 30 36-30z" fill="var(--color-pep-safran)" />
        <rect x="34" y="40" width="96" height="10" rx="5" fill="var(--color-ink)" opacity=".5" />
        <rect x="34" y="62" width="64" height="10" rx="5" fill="var(--color-ink)" opacity=".3" />
        <rect
          x="86"
          y="82"
          width="140"
          height="80"
          rx="18"
          fill="var(--color-terracotta-on-mocha)"
        />
        <path d="M196 162l8 12 4-12z" fill="var(--color-terracotta-on-mocha)" />
        <circle cx="156" cy="122" r="6" fill="var(--color-ink)" opacity=".55" />
        <circle cx="176" cy="122" r="6" fill="var(--color-ink)" opacity=".55" />
        <circle cx="196" cy="122" r="6" fill="var(--color-ink)" opacity=".55" />
      </svg>
    </div>
  );
}

/**
 * FAQ de la maquette (`details[name=faq]`, une seule ouverte à la fois ; la 1re ouverte à toutes les largeurs).
 * FAQPage = EXACTEMENT le texte affiché : construit depuis la même liste (`jsonLd={false}` : page sans FAQPage).
 */
export function FaqSc({
  questions,
  jsonLd = true,
  pied,
}: {
  questions: ReadonlyArray<{ q: string; r: string }>;
  jsonLd?: boolean;
  pied?: ReactNode;
}) {
  return (
    <>
      <BullesFaq />
      <div className="sc-r">
        <div className="sc-qr">
          {questions.map((x, i) => (
            <details key={x.q} name="faq" {...(i === 0 ? { open: true } : { "data-m": "" })}>
              <summary>
                <span data-faq-q>
                  <Typo t={x.q} />
                </span>
              </summary>
              <div className="rep">
                <p data-faq-a>
                  <Typo t={x.r} />
                </p>
              </div>
            </details>
          ))}
        </div>
        {pied}
      </div>
      {jsonLd ? (
        <JsonLd
          graphe={[
            buildFaqJsonLd({ items: questions.map((x) => ({ question: x.q, answer: x.r })) }),
          ]}
        />
      ) : null}
    </>
  );
}

/** Bras droit IA : la ligne validée, rien d'autre (aucune fonction citée, registre du 16/12). */
export function BrasDroit() {
  return (
    <Bande fond="mocha" id="bras-droit" etiquette="t-b">
      <div className="sc-bd">
        <div>
          <H2
            id="t-b"
            titre={{ avant: "Après la journée, le temps gagné ", accent: "continue", apres: "" }}
          />
          <details className="sc-plus sans-lib" data-m open>
            <summary>Le Bras droit IA</summary>
            <p data-bd>{BRAS_DROIT_IA.ligne}</p>
            <p>De nouveaux outils s’ajoutent au fil du temps.</p>
          </details>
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
              fill="var(--color-hm-corail-clair)"
            />
            <g transform="rotate(8 236 56)">
              <rect
                x="196"
                y="28"
                width="90"
                height="52"
                rx="10"
                fill="none"
                stroke="var(--color-pep-safran)"
                strokeWidth="4"
                strokeDasharray="8 8"
              />
            </g>
            <path
              d="M236 20v16M228 28h16"
              stroke="var(--color-pep-safran)"
              strokeWidth="5"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>
    </Bande>
  );
}

/** Offre : prix (pricing.ts), règle de remboursement et condition (journee-ia-commun.ts), lien CGV. */
export function OffreJournee() {
  return (
    <Bande fond="peche" id="offre" etiquette="t-o">
      <H2 id="t-o" titre={{ avant: "La Journée IA, chez ", accent: "vous", apres: "" }} />
      <div className="sc-of">
        <div className="prix">
          <b>{formatTierPrice(JOURNEE_IA_TIER).replace(/\u202f/g, "\u00a0")}</b>
          <span>la journée, dans vos locaux, partout en France</span>
        </div>
        <div className="reg">
          <p className="f">{REGLE_REMBOURSEMENT.phrase}</p>
          <div className="cond">
            <p className="c">{REGLE_REMBOURSEMENT.condition}</p>
            <p>
              <Link href="/fr/conditions-generales#article-47" prefetch={false} className="cg">
                Voir les conditions (CGV, article 47)
              </Link>
            </p>
          </div>
          <p>
            <Link href="/fr/journee-ia" prefetch={false} className="btn-p">
              Voir la Journée IA <Fleche />
            </Link>
          </p>
        </div>
      </div>
    </Bande>
  );
}

/** Dernier écran : appel (premier contact lu de `PREMIER_CONTACT`) et « Nous écrire ». */
export function AppelFinal({ depuis }: { depuis: string }) {
  return (
    <section className="nuit" id="appel-final" aria-labelledby="t-final">
      <div className="in">
        <h2 className="h2" id="t-final">
          Des heures rendues dans votre <em className="acc">métier</em>
          {"\u202f"}? <span className="nw">Parlons-en</span>.
        </h2>
        <p className="st">{majuscule(PREMIER_CONTACT)}.</p>
        <div className="actions">
          <BoutonAppel depuis={depuis} clair />
          <Link href="/fr/contact" prefetch={false} className="l lien-f">
            Une question ? Nous écrire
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
      <Link href="/fr/equipe/williams" prefetch={false}>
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

/** Crédits photos (CGU Unsplash : attribution visible, liens de crédit en cible ≥ 44 px). */
export function Credits({
  secteurs,
}: {
  secteurs: ReadonlyArray<Pick<Secteur2027, "label" | "credit">>;
}) {
  return (
    <details className="sc-cred">
      <summary>Crédits photos (Unsplash)</summary>
      <ul>
        {secteurs.map((s) => (
          <li key={s.credit.url}>
            <a href={s.credit.url} rel="nofollow noopener" target="_blank">
              {s.credit.nom}, {s.label}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Pastilles des autres secteurs (défilent au téléphone). */
export function AutresSecteurs({ secteurs }: { secteurs: readonly Secteur2027[] }) {
  return (
    <ul className="sc-pills">
      {secteurs.map((s) => (
        <li key={s.slug}>
          <Link href={adresse(`/secteurs/${s.slug}`)} prefetch={false}>
            <Photo slug={s.slug} taille={96} />
            <span>
              <Typo t={s.label} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Barre « Réserver un appel » collée au pouce (téléphone) : posée par `ScriptSecteurs`. */
export function BarreCollee({ depuis }: { depuis: string }) {
  return (
    <div className="sc-coll" id="sc-coll">
      <BoutonAppel depuis={depuis} />
    </div>
  );
}

/**
 * Script en ligne de la famille (comme la maquette) : au téléphone, les `details[data-m]` sont fermés (ouverts à
 * l'ordinateur), les carrousels reçoivent leurs points et la barre collée apparaît après 500 px de défilement, sauf
 * quand un bouton d'appel est déjà à l'écran (le bouton d'en-tête est alors masqué). Sans JavaScript : tout est
 * ouvert, le contenu est entier.
 */
const SCRIPT = `(function(d,w){var m=w.matchMedia('(max-width:767px)'),L=[].slice.call(d.querySelectorAll('.sc-pg details[data-m]')),C=[].slice.call(d.querySelectorAll('.sc-pg .sc-car'));
function pts(c){if(c._p||c.children.length<2)return;var n=c.children.length,e=d.createElement('div');e.className='m-pts';e.setAttribute('aria-hidden','true');for(var i=0;i<n;i++)e.appendChild(d.createElement('span'));c.insertAdjacentElement('afterend',e);c._p=e;
function u(){var k=c.scrollWidth-c.clientWidth,j=k>0?Math.round(c.scrollLeft/k*(n-1)):0;e.style.display=k>0?'':'none';[].forEach.call(e.children,function(s,x){s.className=x===j?'on':''})}
c.addEventListener('scroll',u,{passive:true});c._u=u;u()}
L.forEach(function(x){x._o=x.open});
function a(){L.forEach(function(x){x.open=m.matches?false:x._o});C.forEach(function(c){if(m.matches)c.setAttribute('tabindex','0');else c.removeAttribute('tabindex')});if(m.matches)C.forEach(function(c){pts(c);if(c._u)c._u()})}
a();if(m.addEventListener)m.addEventListener('change',a);
var c=d.getElementById('sc-coll');if(!c)return;
function v(e){if(!e)return false;var r=e.getBoundingClientRect();return r.width>0&&r.bottom>0&&r.top<w.innerHeight}
function u(){var h=[].slice.call(d.querySelectorAll('.nv-m-cta')),t=h.length>0&&w.getComputedStyle(h[0]).display!=='none';
if(!t){c.classList.remove('on');h.forEach(function(x){x.style.visibility=''});return}
var fin=v(d.querySelector('#appel-final .btn-p')),hero=v(d.querySelector('.sc-act .btn-p')),on=m.matches&&w.scrollY>500&&!fin&&!hero;
c.classList.toggle('on',on);h.forEach(function(x){x.style.visibility=(on||fin||hero)?'hidden':''})}
w.addEventListener('scroll',u,{passive:true});w.addEventListener('resize',u);u()})(document,window);`;

export function ScriptSecteurs() {
  return (
    <Script id="script-secteurs" strategy="afterInteractive">
      {SCRIPT}
    </Script>
  );
}
