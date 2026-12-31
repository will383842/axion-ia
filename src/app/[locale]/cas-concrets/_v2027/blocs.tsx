/**
 * Blocs communs des pages de cas concrets (refonte 2027). Composants SERVEUR, aucun JavaScript client.
 * Le texte d'un cas est affiché TEL QUEL. Les cinq gabarits (`gabarits/`) assemblent ces blocs dans un ordre et une
 * composition qui leur sont propres ; l'ordre du message reste : le gain, puis la tâche, puis le moyen.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027, FeuillePages2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { Section, type FondSection } from "@/components/pages-2027/socle/Section";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { EncartSystemeIo } from "@/components/partenaires/EncartSystemeIo";
import { FinParrainage } from "@/components/partenaires/EncartsParrainage";
import { articleLie } from "@/lib/cas-concrets/articles-lies";
import { cheminSituation } from "@/lib/cas-concrets/situations-seo";
import { altScene, sceneDuDecor, type Scene } from "@/lib/cas-concrets/decors";
import { AUTEUR_CAS, cheminImageExemple } from "@/lib/cas-concrets/enrichi";
import { FACETTES_GAIN, NOM_GAIN } from "@/lib/cas-concrets/facettes";
import type { Gabarit } from "@/lib/cas-concrets/gabarits";
import { adresseListe, type CarteCas } from "@/lib/cas-concrets/liste";
import { MENTION_EXEMPLE, cheminCas, titrePage } from "@/lib/cas-concrets/seo";
import type { CasConcret, CasEnrichi, ChiffrePublic, Gain } from "@/lib/cas-concrets/types";
import { parrainageActif } from "@/lib/partenaires/offres-visibles";
import { ECART_MIN_SYSTEME_PX, hauteurEstimee } from "@/lib/partenaires/placement";

import { SceneDecor } from "./scenes";
import {
  APPEL,
  APPEL_FINAL,
  CLE_FEUILLE_CAS,
  HUB,
  LIBELLES,
  MICRO_APPEL,
  NOM_FORME,
  NOM_TAILLE,
  OFFRES,
  PIED,
  SECTIONS,
  SUITE_EN_BREF,
  dateLisible,
} from "./textes";

export interface DonneesPageCas {
  cas: CasConcret;
  /** Cas proches PUBLIÉS, déjà rangés (jamais deux voisins côte à côte) ; `null` = intercalaire. */
  proches: ReadonlyArray<CarteCas | null>;
  dates: { publication: string; modification: string };
  /**
   * Contenu enrichi du cas (spécification GEO), ou `null`. Quand il existe, la page suit le modèle GEO : la question
   * en H1, la réponse directe et la définition, la démonstration, les conditions, cinq questions, la signature.
   * `cas` porte alors déjà ses textes réécrits (`avecTextesReecrits`).
   */
  enrichi?: CasEnrichi | null | undefined;
  /** Situation OUVERTE qui cite ce cas (adresse et titre seulement), ou rien. */
  situation?: LienSituation | null | undefined;
}

/** Ce qu'une page reçoit d'une situation : jamais son contenu. */
export interface LienSituation {
  slug: string;
  titre: string;
}

type Enrichi = CasEnrichi | null | undefined;

/**
 * « Axion-IA.com » d'un seul tenant à l'écran (le trait d'union offrait une coupure). Le mot entier, élision et
 * ponctuation comprises, passe dans un `<span>` insécable : aucun caractère n'est ajouté, ni ici ni dans les données.
 */
function marque(texte: string): ReactNode {
  const morceaux = texte.split(/(\S*Axion-IA\.com\S*)/);
  if (morceaux.length === 1) return texte;
  return morceaux.map((m, i) =>
    i % 2 === 1 ? (
      <span key={i} className="cc-marque">
        {m}
      </span>
    ) : (
      m
    ),
  );
}

/** Un mot : « aujourd'hui » (apostrophe droite ou courbe) n'en fait qu'un, comme un mot à trait d'union. */
const MOT = String.raw`(?:[Aa]ujourd['’]hui|[A-Za-zÀ-ÿŒœ]+(?:-[A-Za-zÀ-ÿŒœ]+)*)`;
const DERNIER_MOT = new RegExp(String.raw`^([\s\S]*?)(${MOT})([\s\u00a0\u202f]*[?!.:…]?)$`);
const MOT_AVANT = new RegExp(String.raw`^([\s\S]*?)(${MOT})([\s\u00a0\u202f]+)$`);

/**
 * Intertitre venu des données du cas, sans mot d'accent : son dernier mot passe en italique (charte § 7, un seul mot).
 * « pas » ne porte jamais l'accent seul : le mot qui le précède vient avec lui. La phrase ne change pas. « IA » n'est
 * jamais l'accent (un moyen), et l'accent ne couvre jamais tout le titre.
 */
export function motAccent(texte: TexteAccent): TexteAccent {
  if (typeof texte !== "string") return texte;
  const m = DERNIER_MOT.exec(texte);
  if (!m) return texte;
  let avant = m[1]!;
  let accent = m[2]!;
  const apres = m[3]!;
  if (accent.toLowerCase() === "pas") {
    const p = MOT_AVANT.exec(avant);
    if (!p) return texte;
    avant = p[1]!;
    accent = `${p[2]!}${p[3]!}${accent}`;
  }
  if (!avant.trim() || /\bIA\b/.test(accent)) return texte;
  return { avant, accent, apres };
}

/** « avec l'IA », « grâce à l'IA », « par l'IA » en fin de titre : le moyen, jamais accentué. */
const FIN_PAR_LE_MOYEN = /\s(?:avec|grâce\sà|par)\sl['’]IA[\s?!.:…]*$/i;

/** Petits mots qui ne portent jamais l'accent d'un H1. */
const PETITS_MOTS = new Set(
  (
    "a à au aux avec ce ces chez comme d dans de des du elle en entre est et fois grâce il ils l la le les leur " +
    "leurs lui mais moins ne ni on ou où par pas peu plus pour qu que qui sa sans se ses si son sous sur tout " +
    "toute tous toutes très un une vers y"
  ).split(" "),
);

/** Mots composés sans trait d'union : l'accent les prend entiers (« food truck »). */
const DEBUT_COMPOSE = /food\s$/i;

/**
 * Mot d'accent du H1 d'une fiche (charte § 7) : la règle de `motAccent`, appliquée AVANT « avec l'IA » quand le titre
 * finit ainsi. Un petit mot (« en plus », « à la fois ») est sauté : l'accent va au mot plein qui le précède. Sans mot
 * qui convienne, le titre reste tel quel. Le texte ne change pas d'un caractère.
 */
export function accentH1(titre: string): TexteAccent {
  const fin = FIN_PAR_LE_MOYEN.exec(titre);
  let tete = fin ? titre.slice(0, fin.index) : titre;
  for (;;) {
    const r = motAccent(tete);
    if (typeof r === "string") return titre;
    const avant = r.avant ?? "";
    // « suffit pas » : le premier mot du groupe décide.
    if (!PETITS_MOTS.has(r.accent.split(/\s/)[0]!.toLowerCase())) {
      const debut = avant.length - (DEBUT_COMPOSE.exec(avant)?.[0].length ?? 0);
      const fini = avant.length + r.accent.length;
      return {
        avant: titre.slice(0, debut),
        accent: titre.slice(debut, fini),
        apres: titre.slice(fini),
      };
    }
    tete = avant;
  }
}

/**
 * Titre d'une bande. Avec un contenu enrichi, les liens et l'appel ne sont pas des H2 (modèle § 1) : même dessin,
 * balise `<p>` ; la bande reste nommée par `aria-labelledby`.
 */
function TitreBande({
  libelle,
  id,
  texte,
  large,
}: {
  libelle: boolean;
  id: string;
  texte: TexteAccent;
  large?: boolean;
}) {
  if (!libelle) return <Titre niveau={2} id={id} texte={texte} {...(large ? { large } : {})} />;
  return (
    <p id={id} className={large ? "p27-h p27-h--2 p27-h--large" : "p27-h p27-h--2"}>
      {typeof texte === "string" ? (
        texte
      ) : (
        <>
          {texte.avant}
          <em className="p27-acc">{texte.accent}</em>
          {texte.apres}
        </>
      )}
    </p>
  );
}

/** Racine d'une page de cas : classe `.p27`, feuilles du socle et de la page, gabarit en attribut. */
export function CadreCas({ gabarit, children }: { gabarit: Gabarit; children: ReactNode }) {
  return (
    <div
      className={`p27 cc cc--${gabarit}`}
      data-refonte="2027"
      data-page="cas-concrets"
      data-gabarit={gabarit}
    >
      <FeuillePages2027 />
      <FeuillePage2027 cle={CLE_FEUILLE_CAS} />
      {children}
    </div>
  );
}

export function Fil({ cas }: { cas: CasConcret }) {
  return (
    <FilAriane
      items={[
        { nom: "Accueil", href: "/" },
        { nom: HUB.fil, href: "/cas-concrets" },
        { nom: cas.titre, href: cheminCas(cas.slug) },
      ]}
    />
  );
}

/** Pictogrammes des gains (trait 2 px, grille 24, charte § 11). Décor : le libellé dit le gain. */
const TRACES: Readonly<Record<Gain, string>> = {
  marges: "M4 18h16M6 15l4-5 3 3 5-7M15 6h3v3",
  charges_de_personnel:
    "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-3 2-5 5-5s5 2 5 5M17 8v6M14 11l3 3 3-3",
  chiffre_d_affaires: "M4 19V9M10 19V5M16 19v-7M3 19h18M19 4l2 2-2 2",
  productivite: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l3 2M9 2h6",
  rentabilite: "M18 6a7.5 7.5 0 1 0 0 12M4 10h10M4 14h10",
};

export function PictoGain({ gain }: { gain: Gain }) {
  return (
    <svg className="cc-picto" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path d={TRACES[gain]} />
    </svg>
  );
}

/** Étiquette du gain : lien vers les cas du même gain. */
export function EtiquetteGain({ gain }: { gain: Gain }) {
  return (
    <Link className="cc-gain" href={`/fr${adresseListe({ gain })}`} prefetch={false}>
      <PictoGain gain={gain} />
      {NOM_GAIN[gain]}
    </Link>
  );
}

/** La mention obligatoire, mot pour mot, bien visible. */
export function MentionExemple({ pied = false }: { pied?: boolean | undefined }) {
  return <p className={pied ? "cc-exemple cc-exemple--pied" : "cc-exemple"}>{MENTION_EXEMPLE}.</p>;
}

/** Texte du premier écran : étiquette du gain, mention, titre (le gain), UNE ligne d'appui (la tâche), bouton. */
export function TexteHero({ cas, enrichi }: { cas: CasConcret; enrichi?: Enrichi }) {
  return (
    <div className="cc-hero-t">
      <div className="cc-hero-haut">
        <EtiquetteGain gain={cas.gain_principal} />
        <MentionExemple />
      </div>
      <Titre niveau={1} id="hero-heading" texte={accentH1(titrePage(cas, enrichi))} />
      {/* Contenu enrichi : la question en H1, le titre du cas (le gain) en ligne d'appui. */}
      <p className="cc-appui">{enrichi ? cas.titre : cas.tache}</p>
      <div className="cc-actions">
        <Link className="p27-btn" href={APPEL.href} prefetch={false}>
          {APPEL.libelle}
        </Link>
      </div>
    </div>
  );
}

export function Scene({ cas, classe }: { cas: CasConcret; classe?: string }) {
  return <SceneDecor scene={sceneDuDecor(cas.decor)} alt={altScene(cas.decor)} classe={classe} />;
}

function Pastilles({ valeurs, classe = "" }: { valeurs: ReadonlyArray<string>; classe?: string }) {
  return (
    <ul className={`cc-pastilles${classe ? ` ${classe}` : ""}`}>
      {valeurs.map((v) => (
        <li key={v}>{v}</li>
      ))}
    </ul>
  );
}

/** « Pour qui », en une ligne sans titre (tailles et activités, dans les mots du catalogue). */
function pourQui(cas: CasConcret): string[] {
  const toutes = cas.secteurs.length === 1 && cas.secteurs[0] === "toutes";
  return [
    ...cas.tailles.map((t) => NOM_TAILLE[t]),
    ...(toutes ? ["Toutes les activités"] : cas.secteurs),
  ];
}

/**
 * Réponse courte en tête, pour les moteurs de réponse.
 * Sans contenu enrichi : le résumé du cas, puis qui et où.
 * Avec : la réponse directe (citable seule), la DÉFINITION juste dessous, puis « pour qui » en une ligne.
 */
export function EnBref({ cas, enrichi }: { cas: CasConcret; enrichi?: Enrichi }) {
  return (
    <section className="cc-bref" aria-label={LIBELLES.enBref}>
      <div className="p27-in">
        <p className="cc-bref-e" aria-hidden="true">
          {LIBELLES.enBref}
        </p>
        {enrichi ? (
          <>
            <p className="cc-bref-t" data-en-bref>
              {/* Texte nu : un test existant refuse toute balise ici, la marque y reste donc sécable. */}
              {enrichi.reponse_directe}
            </p>
            <p className="cc-def" data-definition>
              {enrichi.definition}
            </p>
            <Pastilles valeurs={pourQui(cas)} classe="cc-pastilles--qui" />
          </>
        ) : (
          <p className="cc-bref-t" data-en-bref>
            {marque(cas.resume_court)} {marque(SUITE_EN_BREF)}
          </p>
        )}
      </div>
    </section>
  );
}

/** Le résultat du catalogue (« Marge + Charges ») devient des pastilles, sans rien changer aux mots. */
const pastillesResultat = (resultat: string): string[] =>
  resultat
    .split("+")
    .map((x) => x.trim())
    .filter(Boolean);

/** 1. LE GAIN : ce que ça change, la ligne des comptes, le résultat. `decor` : le visuel propre au gabarit. */
export function BlocGain({
  cas,
  enrichi,
  fond,
  decor,
}: {
  cas: CasConcret;
  enrichi?: Enrichi;
  fond?: FondSection | undefined;
  decor?: ReactNode | undefined;
}) {
  return (
    <Section fond={fond ?? "ivoire"} id="gain" etiquette="cc-t-gain">
      <div className="cc-gain-g">
        <div className="cc-gain-t">
          <Titre
            niveau={2}
            id="cc-t-gain"
            texte={motAccent(enrichi?.intertitres.gain ?? SECTIONS.gain)}
          />
          <p className="cc-fort">{marque(cas.ce_que_ca_change)}</p>
          {enrichi ? null : (
            <Pastilles valeurs={pastillesResultat(cas.resultat)} classe="cc-pastilles--res" />
          )}
        </div>
        <div className="cc-gain-v">
          {decor}
          {cas.ligne_des_comptes ? (
            <dl className="cc-ligne">
              <dt>{LIBELLES.ligne}</dt>
              <dd>{cas.ligne_des_comptes}</dd>
            </dl>
          ) : null}
        </div>
      </div>
    </Section>
  );
}

/**
 * Chiffre public sourcé. N'existe que si le cas en a un : `chiffre_public: null` ne rend RIEN (ni bloc vide, ni zéro).
 * La phrase nomme sa source ; le lien ouvre le document d'origine.
 */
function Chiffre({ chiffre }: { chiffre: ChiffrePublic }) {
  return (
    <figure className="cc-chiffre" data-chiffre-public>
      <p className="cc-chiffre-v" aria-hidden="true">
        {chiffre.valeur}
      </p>
      <p className="cc-chiffre-p">{chiffre.phrase}</p>
      <figcaption>
        {LIBELLES.source}{" "}
        <a href={chiffre.url} rel="noopener noreferrer" target="_blank">
          {chiffre.source}
        </a>
        , {chiffre.publie_le.length === 10 ? LIBELLES.publieLe : LIBELLES.publieEn}{" "}
        {dateLisible(chiffre.publie_le)} ({LIBELLES.consulteLe} {dateLisible(chiffre.consulte_le)}).
      </figcaption>
    </figure>
  );
}

/**
 * 2. LA TÂCHE, dans sa situation de départ.
 * Avec un contenu enrichi : le problème vécu, puis le chiffre public S'IL EXISTE (sinon la scène, jamais un bloc
 * vide) ; la tâche du catalogue (un fragment sans verbe) ne s'affiche plus.
 */
export function BlocSituation({
  cas,
  enrichi,
  fond,
  scene = false,
}: {
  cas: CasConcret;
  enrichi?: Enrichi;
  fond?: FondSection | undefined;
  scene?: boolean | undefined;
}) {
  const chiffre = enrichi?.chiffre_public ?? null;
  return (
    <Section fond={fond ?? "ivoire"} id="situation" etiquette="cc-t-situation">
      <div className={scene || enrichi ? "cc-sit cc-sit--scene" : "cc-sit"}>
        <div className="cc-sit-t">
          <Titre
            niveau={2}
            id="cc-t-situation"
            texte={motAccent(enrichi?.intertitres.situation ?? SECTIONS.situation)}
          />
          <p className="cc-vecu">
            <span className="cc-vecu-e">{LIBELLES.avant}</span>
            {marque(cas.situation_depart)}
          </p>
        </div>
        {enrichi ? (
          chiffre ? (
            <Chiffre chiffre={chiffre} />
          ) : (
            <div className="cc-tache cc-tache--scene">
              <SceneDecor scene={sceneDuDecor(cas.decor)} classe="cc-scene--petite" />
            </div>
          )
        ) : (
          <div className="cc-tache">
            {scene ? (
              <SceneDecor scene={sceneDuDecor(cas.decor)} classe="cc-scene--petite" />
            ) : null}
            <h3>{LIBELLES.tache}</h3>
            <p>{cas.tache}</p>
          </div>
        )}
      </div>
    </Section>
  );
}

/**
 * LA PREUVE PAR L'EXEMPLE (contenu enrichi seulement) : l'image de l'exemple d'abord, puis ce qu'on a au départ, la
 * règle, le tableau (son `<caption>` est `demonstration.sortie.titre`), la lecture et le rôle de l'IA.
 * L'étiquette « Données fictives » est toujours visible. Sur téléphone, chaque ligne du tableau devient une fiche
 * (`data-col` porte le nom de la colonne) ; les rôles ARIA gardent le tableau lisible par un lecteur d'écran.
 */
export function BlocDemonstration({
  cas,
  enrichi,
  fond,
}: {
  cas: CasConcret;
  enrichi?: Enrichi;
  fond?: FondSection | undefined;
}) {
  if (!enrichi) return null;
  const d = enrichi.demonstration;
  return (
    <Section fond={fond ?? "ivoire"} id="demonstration" etiquette="cc-t-demo">
      <div className="cc-demo">
        <div className="cc-demo-tete">
          <p className="cc-fictif">{LIBELLES.fictif}</p>
          <Titre
            niveau={2}
            id="cc-t-demo"
            texte={motAccent(enrichi.intertitres.demonstration)}
            large
          />
        </div>
        <figure className="cc-demo-img">
          {/* eslint-disable-next-line @next/next/no-img-element -- PNG statique 1 200 × 630, dimensions posées (CLS 0) */}
          <img
            src={cheminImageExemple(cas.slug)}
            width={1200}
            height={630}
            alt={enrichi.image.alt}
            loading="lazy"
            decoding="async"
          />
          <figcaption>{enrichi.image.legende}</figcaption>
        </figure>
        <div className="cc-demo-ent">
          <h3>{LIBELLES.demoEntree}</h3>
          <ul>
            {d.entree.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          <h3>{LIBELLES.demoRegle}</h3>
          <ul className="cc-demo-regles">
            {d.traitement.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
        <div className="cc-demo-tab">
          <table id="cc-demo-tableau" className="cc-tab" role="table">
            <caption>{d.sortie.titre}</caption>
            <thead role="rowgroup">
              <tr role="row">
                {d.sortie.colonnes.map((c) => (
                  <th key={c} scope="col" role="columnheader">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {d.sortie.lignes.map((ligne, i) => (
                <tr key={`${i}-${ligne[0]}`} role="row">
                  {ligne.map((v, j) =>
                    j === 0 ? (
                      <th key={j} scope="row" role="rowheader">
                        {v}
                      </th>
                    ) : (
                      <td key={j} role="cell" data-col={d.sortie.colonnes[j]}>
                        {v}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="cc-demo-lecture">{d.lecture}</p>
        </div>
        <p className="cc-demo-role">
          <span>{LIBELLES.demoRole}</span>
          {enrichi.role_ia}
        </p>
      </div>
    </Section>
  );
}

/** Formes « échange » et « contrôle » : le problème vécu passe AVANT la démonstration (modèle § 4). */
export const demonstrationApresSituation = (enrichi: Enrichi): boolean =>
  enrichi?.forme === "echange" || enrichi?.forme === "controle";

/** CONDITIONS (contenu enrichi seulement) : ce qu'il faut au départ, et quand cela ne marche pas. */
export function BlocConditions({
  enrichi,
  fond,
}: {
  enrichi?: Enrichi;
  fond?: FondSection | undefined;
}) {
  if (!enrichi) return null;
  return (
    <Section fond={fond ?? "ivoire"} id="conditions" etiquette="cc-t-conditions">
      <Titre
        niveau={2}
        id="cc-t-conditions"
        texte={motAccent(enrichi.intertitres.conditions)}
        large
      />
      <div className="cc-cond">
        <div className="cc-cond-c cc-cond-c--pre">
          <h3>{LIBELLES.prerequis}</h3>
          <ul>
            {enrichi.prerequis.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
        <div className="cc-cond-c cc-cond-c--lim">
          <h3>{LIBELLES.limites}</h3>
          <ul>
            {enrichi.limites.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      </div>
    </Section>
  );
}

export type FormeEtapes = "frise" | "fil" | "bento" | "chaine" | "colonnes";

/** 3. LE MOYEN : ce qu'on met en place, puis les étapes (forme propre au gabarit). */
export function BlocMoyen({
  cas,
  enrichi,
  fond,
  forme,
}: {
  cas: CasConcret;
  enrichi?: Enrichi;
  fond?: FondSection | undefined;
  forme: FormeEtapes;
}) {
  return (
    <Section fond={fond ?? "ivoire"} id="moyen" etiquette="cc-t-moyen">
      <div className={`cc-moyen cc-moyen--${forme}`}>
        <div className="cc-moyen-t">
          <Titre
            niveau={2}
            id="cc-t-moyen"
            texte={motAccent(enrichi?.intertitres.moyen ?? SECTIONS.moyen)}
            large
          />
          <p className="cc-texte">{marque(cas.moyen)}</p>
        </div>
        <div className="cc-etapes-b">
          <h3 className="cc-etapes-h">{LIBELLES.etapes}</h3>
          <ol className={`cc-etapes cc-etapes--${forme}`}>
            {cas.etapes.map((e, i) => (
              <li key={e}>
                <span className="cc-num" aria-hidden="true">
                  {i + 1}
                </span>
                <p>{marque(e)}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Section>
  );
}

function CarteMain({ cas, enrichi }: { cas: CasConcret; enrichi?: Enrichi }) {
  return (
    <div className="cc-main">
      <Titre
        niveau={2}
        id="cc-t-main"
        texte={motAccent(enrichi?.intertitres.validation ?? SECTIONS.main)}
      />
      <p className="cc-texte">{marque(cas.validation_humaine)}</p>
    </div>
  );
}

/** Avec un contenu enrichi, la formation est une sous-partie de « la personne décide » (H3, modèle § 1, ligne 8). */
function CarteFormation({ cas, enrichi }: { cas: CasConcret; enrichi?: Enrichi }) {
  if (!cas.formation_associee) return null;
  return (
    <div className="cc-forma">
      <Titre niveau={enrichi ? 3 : 2} id="cc-t-formation" texte={SECTIONS.formation} />
      <p className="cc-texte">{marque(cas.formation_associee)}</p>
      <Link className="cc-lien" href={OFFRES.formation.href} prefetch={false}>
        {OFFRES.formation.nom}
      </Link>
    </div>
  );
}

interface PropsBande {
  cas: CasConcret;
  enrichi?: Enrichi;
  fond?: FondSection;
}

/** Ce qui reste validé par une personne. */
export function BlocMain({ cas, enrichi, fond }: PropsBande) {
  return (
    <Section fond={fond ?? "ivoire"} id="validation" etiquette="cc-t-main">
      <CarteMain cas={cas} enrichi={enrichi} />
    </Section>
  );
}

/** Ce que l'équipe apprend. Rien si le catalogue ne le dit pas. */
export function BlocFormation({ cas, enrichi, fond }: PropsBande) {
  if (!cas.formation_associee) return null;
  return (
    <Section fond={fond ?? "ivoire"} id="formation" etiquette="cc-t-formation">
      <CarteFormation cas={cas} enrichi={enrichi} />
    </Section>
  );
}

/** Les deux côte à côte, en tuiles de tailles inégales. */
export function BlocMainEtFormation({ cas, enrichi, fond }: PropsBande) {
  return (
    <Section fond={fond ?? "ivoire"} id="validation">
      <div className={cas.formation_associee ? "cc-duo" : "cc-duo cc-duo--seul"}>
        <CarteMain cas={cas} enrichi={enrichi} />
        <CarteFormation cas={cas} enrichi={enrichi} />
      </div>
    </Section>
  );
}

/** Pour qui (sans contenu enrichi) : tailles, formes d'organisation, activités, dans les mots du catalogue. */
export function BlocPourQui({ cas, enrichi, fond }: PropsBande) {
  // Contenu enrichi : « pour qui » tient en une ligne sous la réponse directe (`EnBref`), sans bande à part.
  if (enrichi) return null;
  const toutes = cas.secteurs.length === 1 && cas.secteurs[0] === "toutes";
  return (
    <Section fond={fond ?? "ivoire"} id="pour-qui" etiquette="cc-t-pour-qui">
      <div className="cc-qui">
        <h2 className="cc-qui-h" id="cc-t-pour-qui">
          {LIBELLES.pourQui}
        </h2>
        <dl className="cc-qui-l">
          <div>
            <dt>{LIBELLES.tailles}</dt>
            <dd>
              <Pastilles valeurs={cas.tailles.map((t) => NOM_TAILLE[t])} />
            </dd>
          </div>
          <div>
            <dt>{LIBELLES.formes}</dt>
            <dd>
              <Pastilles valeurs={cas.formes_organisation.map((f) => NOM_FORME[f])} />
            </dd>
          </div>
          {cas.secteurs.length > 0 ? (
            <div>
              <dt>{LIBELLES.secteurs}</dt>
              <dd>
                <Pastilles valeurs={toutes ? ["Toutes les activités"] : cas.secteurs} />
              </dd>
            </div>
          ) : null}
        </dl>
      </div>
    </Section>
  );
}

/** Les questions du cas : affichées telles quelles ; le FAQPage (même liste) est dans le graphe de la page. */
export function BlocQuestions({ cas, enrichi, fond }: PropsBande) {
  if (cas.questions.length === 0) return null;
  return (
    <Section fond={fond ?? "ivoire"} id="questions" etiquette="cc-t-questions">
      <div className="cc-faq">
        <Titre
          niveau={2}
          id="cc-t-questions"
          texte={motAccent(enrichi?.intertitres.questions ?? SECTIONS.questions)}
        />
        <Faq
          id="faq"
          jsonLd={false}
          premiereOuverte
          questions={cas.questions.map((q) => ({ q: q.question, r: q.reponse }))}
        />
      </div>
    </Section>
  );
}

/** Une carte de cas (liste, cas proches). Seuls les champs de `CarteCas`. */
export function Carte({ carte, niveau = 3 }: { carte: CarteCas; niveau?: 2 | 3 | undefined }) {
  const H = `h${niveau}` as "h2" | "h3";
  return (
    <article className={`cc-carte cc-carte--${carte.gain}`}>
      <SceneDecor scene={carte.scene} classe="cc-carte-s" />
      <div className="cc-carte-t">
        <p className="cc-carte-g">
          <PictoGain gain={carte.gain} />
          {carte.nomGain}
        </p>
        <H className="cc-carte-h">
          <Link href={`/fr${cheminCas(carte.slug)}`} prefetch={false}>
            {carte.titre}
          </Link>
        </H>
        <p className="cc-carte-r">{carte.resume}</p>
      </div>
    </article>
  );
}

/** Carte qui n'est pas un cas : elle sépare deux cas voisins quand aucun rangement ne le permet. */
export function Intercalaire() {
  return (
    <aside className="cc-carte cc-carte--appel">
      <p className="cc-carte-h">{HUB.intercalaire.titre}</p>
      <p className="cc-carte-r">{HUB.intercalaire.texte}</p>
      <Link className="cc-lien" href={APPEL.href} prefetch={false}>
        {APPEL.libelle}
      </Link>
    </aside>
  );
}

export function GrilleCartes({
  cartes,
  niveau,
}: {
  cartes: ReadonlyArray<CarteCas | null>;
  niveau?: 2 | 3;
}) {
  return (
    <ul className="cc-grille">
      {cartes.map((c, i) => (
        <li key={c?.slug ?? `intercalaire-${i}`}>
          {c ? <Carte carte={c} niveau={niveau} /> : <Intercalaire />}
        </li>
      ))}
    </ul>
  );
}

/** Carte d'un cas proche : le dessin du métier, le gain, le titre. Sans résumé (budget de mots communs, modèle § 3). */
/** Lieux neutres, présents dans toute entreprise : ils remplacent un dessin déjà montré dans le même bloc. */
const SCENES_NEUTRES: readonly Scene[] = ["bureau", "reunion", "accueil"];

/** Jamais deux fois le même dessin côte à côte. */
export function scenesDifferentes(cartes: readonly CarteCas[]): Scene[] {
  const prises: Scene[] = [];
  const voulues = cartes.map((c) => c.scene);
  for (const [i, scene] of voulues.entries()) {
    const libre = SCENES_NEUTRES.find((n) => !prises.includes(n) && !voulues.includes(n));
    prises.push(voulues.indexOf(scene) === i ? scene : (libre ?? scene));
  }
  return prises;
}

function CarteProche({ carte, scene }: { carte: CarteCas; scene: Scene }) {
  return (
    <article className={`cc-carte cc-carte--${carte.gain}`}>
      <SceneDecor scene={scene} classe="cc-carte-s" />
      <div className="cc-carte-t">
        <p className="cc-carte-g">
          <PictoGain gain={carte.gain} />
          {carte.nomGain}
        </p>
        <p className="cc-carte-h">
          <Link href={`/fr${cheminCas(carte.slug)}`} prefetch={false}>
            {carte.titre}
          </Link>
        </p>
      </div>
    </article>
  );
}

function Fleche() {
  return (
    <svg className="cc-porte-f" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/** Maillage : des cas proches (publiés) en cartes, puis trois portes : la situation, le même gain, tous les cas. */
export function BlocProches({
  cas,
  enrichi,
  proches,
  situation,
  fond,
}: {
  cas: CasConcret;
  enrichi?: Enrichi;
  proches: DonneesPageCas["proches"];
  situation?: DonneesPageCas["situation"];
  fond?: FondSection | undefined;
}) {
  const gain = FACETTES_GAIN.find((g) => g.cle === cas.gain_principal);
  const cartes = proches.flatMap((c) => (c ? [c] : []));
  const scenes = scenesDifferentes(cartes);
  const article = articleLie(enrichi?.liens.article);
  return (
    <Section fond={fond ?? "ivoire"} id="cas-proches" etiquette="cc-t-proches">
      <TitreBande libelle={Boolean(enrichi)} id="cc-t-proches" texte={SECTIONS.proches} large />
      {proches.length === 0 ? null : enrichi ? (
        <ul className="cc-grille cc-grille--proches">
          {cartes.map((c, i) => (
            <li key={c.slug}>
              <CarteProche carte={c} scene={scenes[i] ?? c.scene} />
            </li>
          ))}
        </ul>
      ) : (
        <GrilleCartes cartes={proches} />
      )}
      <ul className="cc-portes">
        {situation ? (
          <li>
            <Link
              className="cc-porte cc-porte--situation"
              href={`/fr${cheminSituation(situation.slug)}`}
              prefetch={false}
            >
              <span className="cc-porte-l">{`${HUB.situations.titre}\u00a0: `}</span>
              <span className="cc-porte-t">{situation.titre}</span>
              <Fleche />
            </Link>
          </li>
        ) : null}
        <li>
          <Link
            className="cc-porte cc-porte--gain"
            href={`/fr${adresseListe({ gain: cas.gain_principal })}`}
            prefetch={false}
          >
            <PictoGain gain={cas.gain_principal} />
            <span className="cc-porte-t">
              Les cas concrets « {gain?.nom ?? NOM_GAIN[cas.gain_principal]} »
            </span>
            <Fleche />
          </Link>
        </li>
        <li>
          <Link className="cc-porte cc-porte--tous" href={PIED.tous.href} prefetch={false}>
            <span className="cc-porte-t">{PIED.tous.libelle}</span>
            <Fleche />
          </Link>
        </li>
      </ul>
      {article ? (
        <p className="cc-texte" data-article-lie>
          {`${LIBELLES.aLireAussi}\u00a0: `}
          <Link className="cc-lien" href={article.href} prefetch={false}>
            {article.titre}
          </Link>
        </p>
      ) : null}
    </Section>
  );
}

/**
 * Appel final : le bandeau de nuit commun (`BandeauNuit`). Avec un contenu enrichi, l'appel n'est pas un H2 (modèle
 * § 1) : mêmes classes et même scène, le titre en `<p>`.
 */
function NuitCas({
  id,
  libelle,
  titre,
  appui,
  children,
}: {
  id: string;
  libelle: boolean;
  titre: TexteAccent;
  appui: ReactNode;
  children: ReactNode;
}) {
  if (!libelle)
    return (
      <BandeauNuit id="echange" etiquette={id} titre={titre} appui={appui}>
        {children}
      </BandeauNuit>
    );
  return (
    <section id="echange" aria-labelledby={id} className="p27-nuit">
      <div className="p27-in p27-nuit-in">
        <div className="p27-nuit-t">
          <TitreBande libelle id={id} texte={titre} large />
          <p className="p27-nuit-st">{appui}</p>
          <div className="p27-nuit-act">{children}</div>
        </div>
      </div>
      <picture>
        <source
          media="(max-width:767px)"
          srcSet="/refonte/pages/accueil/visuels/dir-a/nuit-m.svg"
          width="390"
          height="200"
        />
        <img
          className="p27-nuit-fen"
          src="/refonte/pages/accueil/visuels/dir-a/nuit-d.svg"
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

/**
 * Appel final : un échange, les offres liées du cas. Puis la ligne de date et la mention.
 * Avec un contenu enrichi (budget de mots communs, modèle § 3) : le bouton, « sur devis, après un échange », deux
 * offres au plus (le nom seul, en lien), puis la SIGNATURE de l'auteur et la date. Jamais de ligne « Relu par ».
 */
export function BlocAppel({
  cas,
  enrichi,
  dates,
}: {
  cas: CasConcret;
  enrichi?: Enrichi;
  dates: DonneesPageCas["dates"];
}) {
  const offres = enrichi ? cas.offres_liees.slice(0, 2) : cas.offres_liees;
  return (
    <>
      {offres.length > 0 ? (
        <Section>
          <div className="cc-offres">
            {enrichi ? (
              <p className="cc-offres-h">{LIBELLES.offres}</p>
            ) : (
              <h3>{LIBELLES.offres}</h3>
            )}
            <ul>
              {offres.map((o) => (
                <li key={o}>
                  <Link href={OFFRES[o].href} prefetch={false}>
                    {OFFRES[o].nom}
                  </Link>
                  {enrichi ? null : <span>{OFFRES[o].ligne}</span>}
                </li>
              ))}
            </ul>
          </div>
        </Section>
      ) : null}
      <NuitCas
        id="cc-t-appel"
        libelle={Boolean(enrichi)}
        titre={SECTIONS.appel}
        appui={marque(enrichi ? APPEL_FINAL.devis : APPEL_FINAL.texte)}
      >
        <Link className="p27-btn cc-btn-clair" href={APPEL.href} prefetch={false}>
          {APPEL.libelle}
        </Link>
        {enrichi ? null : <p className="cc-micro">{MICRO_APPEL}</p>}
      </NuitCas>
      <div className="cc-pied">
        <div className="p27-in">
          {enrichi ? (
            <p className="cc-signature" data-auteur>
              <Link href={AUTEUR_CAS.href} prefetch={false}>
                {/* Un seul enfant : le lien est en `inline-flex`, qui mangerait l'espace avant la marque. */}
                <span>{marque(AUTEUR_CAS.ligne)}</span>
              </Link>
            </p>
          ) : (
            <>
              <MentionExemple pied />
              <p>
                {marque(APPEL_FINAL.lieu)}{" "}
                <Link href={PIED.qui.href} prefetch={false}>
                  <span>{marque(PIED.qui.libelle)}</span>
                </Link>
              </p>
            </>
          )}
          <p>
            {PIED.maj} <time dateTime={dates.modification}>{dateLisible(dates.modification)}</time>
          </p>
        </div>
      </div>
    </>
  );
}

/** Titre et marges d'une bande, en px : valeur basse (les bandes mesurées au navigateur sont plus hautes). */
const BANDE_PX = 200;

/**
 * Hauteur estimée de ce qui suit Systeme.io et précède la carte de fin : le moyen et ses étapes, les conditions,
 * ce que la personne valide, les questions (une seule réponse ouverte). La formation et « pour qui », placés
 * différemment selon le gabarit, ne comptent pas : l'estimation reste prudente.
 */
export function hauteurApresSysteme(cas: CasConcret, enrichi?: Enrichi): number {
  const puces = [...cas.etapes, ...(enrichi ? [...enrichi.prerequis, ...enrichi.limites] : [])];
  const textes = [
    cas.moyen,
    cas.validation_humaine,
    ...cas.questions.map((q) => q.question),
    cas.questions[0]?.reponse ?? "",
  ];
  // Le moyen et la validation toujours ; les conditions et les questions selon le cas.
  const bandes = 2 + (enrichi ? 1 : 0) + (cas.questions.length > 0 ? 1 : 0);
  return (
    bandes * BANDE_PX +
    hauteurEstimee(
      textes.map((t) => `<p>${t}</p>`).join("") + puces.map((t) => `<li>${t}</li>`).join(""),
    )
  );
}

/** Systeme.io : après la situation (et la démonstration), avant le moyen ; seulement sur une page assez longue. */
export function BlocSystemeIo({ cas, enrichi }: { cas: CasConcret; enrichi?: Enrichi }) {
  if (!parrainageActif() || hauteurApresSysteme(cas, enrichi) < ECART_MIN_SYSTEME_PX) return null;
  return (
    <div className="p27-sec pa-bande">
      <div className="p27-in">
        <EncartSystemeIo maintenant={new Date()} feuille={false} />
      </div>
    </div>
  );
}

/** Carte de fin du parrainage : après le contenu, avant les cas proches. La feuille est écrite par `PageCas`. */
export function BlocFinParrainage() {
  if (!parrainageActif()) return null;
  return (
    <div className="p27-sec pa-bande">
      <div className="p27-in">
        <FinParrainage maintenant={new Date()} cible feuille={false} sansMontant />
      </div>
    </div>
  );
}
