/**
 * Blocs communs des pages de cas concrets (refonte 2027). Composants SERVEUR, aucun JavaScript client.
 * Le texte d'un cas est affiché TEL QUEL. Les cinq gabarits (`gabarits/`) assemblent ces blocs dans un ordre et une
 * composition qui leur sont propres ; l'ordre du message reste : le gain, puis la tâche, puis le moyen.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027, FeuillePages2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { Section, type FondSection } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { altScene, sceneDuDecor } from "@/lib/cas-concrets/decors";
import { FACETTES_GAIN, NOM_GAIN } from "@/lib/cas-concrets/facettes";
import type { Gabarit } from "@/lib/cas-concrets/gabarits";
import { adresseListe, type CarteCas } from "@/lib/cas-concrets/liste";
import { MENTION_EXEMPLE, cheminCas } from "@/lib/cas-concrets/seo";
import type { CasConcret, Gain } from "@/lib/cas-concrets/types";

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
  rentabilite: "M12 3v18M16 7.5c0-1.7-1.8-3-4-3s-4 1.3-4 3 1.8 3 4 3 4 1.3 4 3-1.8 3-4 3-4-1.3-4-3",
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
export function TexteHero({ cas }: { cas: CasConcret }) {
  return (
    <div className="cc-hero-t">
      <div className="cc-hero-haut">
        <EtiquetteGain gain={cas.gain_principal} />
        <MentionExemple />
      </div>
      <Titre niveau={1} id="hero-heading" texte={cas.titre} />
      <p className="cc-appui">{cas.tache}</p>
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

/** Réponse courte en tête, pour les moteurs de réponse : le résumé du cas, puis qui et où. */
export function EnBref({ cas }: { cas: CasConcret }) {
  return (
    <section className="cc-bref" aria-label={LIBELLES.enBref}>
      <div className="p27-in">
        <p className="cc-bref-e" aria-hidden="true">
          {LIBELLES.enBref}
        </p>
        <p className="cc-bref-t" data-en-bref>
          {cas.resume_court} {SUITE_EN_BREF}
        </p>
      </div>
    </section>
  );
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

/** Le résultat du catalogue (« Marge + Charges ») devient des pastilles, sans rien changer aux mots. */
const pastillesResultat = (resultat: string): string[] =>
  resultat
    .split("+")
    .map((x) => x.trim())
    .filter(Boolean);

/** 1. LE GAIN : ce que ça change, la ligne des comptes, le résultat. `decor` : le visuel propre au gabarit. */
export function BlocGain({
  cas,
  fond,
  decor,
}: {
  cas: CasConcret;
  fond?: FondSection | undefined;
  decor?: ReactNode | undefined;
}) {
  return (
    <Section fond={fond ?? "ivoire"} id="gain" etiquette="cc-t-gain">
      <div className="cc-gain-g">
        <div className="cc-gain-t">
          <Titre niveau={2} id="cc-t-gain" texte={SECTIONS.gain} />
          <p className="cc-fort">{cas.ce_que_ca_change}</p>
          <Pastilles valeurs={pastillesResultat(cas.resultat)} classe="cc-pastilles--res" />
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

/** 2. LA TÂCHE, dans sa situation de départ. */
export function BlocSituation({
  cas,
  fond,
  scene = false,
}: {
  cas: CasConcret;
  fond?: FondSection | undefined;
  scene?: boolean | undefined;
}) {
  return (
    <Section fond={fond ?? "ivoire"} id="situation" etiquette="cc-t-situation">
      <div className={scene ? "cc-sit cc-sit--scene" : "cc-sit"}>
        <div className="cc-sit-t">
          <Titre niveau={2} id="cc-t-situation" texte={SECTIONS.situation} />
          <p className="cc-vecu">
            <span className="cc-vecu-e">{LIBELLES.avant}</span>
            {cas.situation_depart}
          </p>
        </div>
        <div className="cc-tache">
          {scene ? <SceneDecor scene={sceneDuDecor(cas.decor)} classe="cc-scene--petite" /> : null}
          <h3>{LIBELLES.tache}</h3>
          <p>{cas.tache}</p>
        </div>
      </div>
    </Section>
  );
}

export type FormeEtapes = "frise" | "fil" | "bento" | "chaine" | "colonnes";

/** 3. LE MOYEN : ce qu'on met en place, puis les étapes (forme propre au gabarit). */
export function BlocMoyen({
  cas,
  fond,
  forme,
}: {
  cas: CasConcret;
  fond?: FondSection | undefined;
  forme: FormeEtapes;
}) {
  return (
    <Section fond={fond ?? "ivoire"} id="moyen" etiquette="cc-t-moyen">
      <div className={`cc-moyen cc-moyen--${forme}`}>
        <div className="cc-moyen-t">
          <Titre niveau={2} id="cc-t-moyen" texte={SECTIONS.moyen} large />
          <p className="cc-texte">{cas.moyen}</p>
        </div>
        <div className="cc-etapes-b">
          <h3 className="cc-etapes-h">{LIBELLES.etapes}</h3>
          <ol className={`cc-etapes cc-etapes--${forme}`}>
            {cas.etapes.map((e, i) => (
              <li key={e}>
                <span className="cc-num" aria-hidden="true">
                  {i + 1}
                </span>
                <p>{e}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Section>
  );
}

function CarteMain({ cas }: { cas: CasConcret }) {
  return (
    <div className="cc-main">
      <Titre niveau={2} id="cc-t-main" texte={SECTIONS.main} />
      <p className="cc-texte">{cas.validation_humaine}</p>
    </div>
  );
}

function CarteFormation({ cas }: { cas: CasConcret }) {
  if (!cas.formation_associee) return null;
  return (
    <div className="cc-forma">
      <Titre niveau={2} id="cc-t-formation" texte={SECTIONS.formation} />
      <p className="cc-texte">{cas.formation_associee}</p>
      <Link className="cc-lien" href={OFFRES.formation.href} prefetch={false}>
        {OFFRES.formation.nom}
      </Link>
    </div>
  );
}

/** Ce qui reste validé par une personne. */
export function BlocMain({ cas, fond }: { cas: CasConcret; fond?: FondSection }) {
  return (
    <Section fond={fond ?? "ivoire"} id="validation" etiquette="cc-t-main">
      <CarteMain cas={cas} />
    </Section>
  );
}

/** Ce que l'équipe apprend. Rien si le catalogue ne le dit pas. */
export function BlocFormation({ cas, fond }: { cas: CasConcret; fond?: FondSection }) {
  if (!cas.formation_associee) return null;
  return (
    <Section fond={fond ?? "ivoire"} id="formation" etiquette="cc-t-formation">
      <CarteFormation cas={cas} />
    </Section>
  );
}

/** Les deux côte à côte, en tuiles de tailles inégales. */
export function BlocMainEtFormation({ cas, fond }: { cas: CasConcret; fond?: FondSection }) {
  return (
    <Section fond={fond ?? "ivoire"} id="validation">
      <div className={cas.formation_associee ? "cc-duo" : "cc-duo cc-duo--seul"}>
        <CarteMain cas={cas} />
        <CarteFormation cas={cas} />
      </div>
    </Section>
  );
}

/** Pour qui : tailles, formes d'organisation, activités, dans les mots du catalogue. */
export function BlocPourQui({ cas, fond }: { cas: CasConcret; fond?: FondSection }) {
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
export function BlocQuestions({ cas, fond }: { cas: CasConcret; fond?: FondSection }) {
  if (cas.questions.length === 0) return null;
  return (
    <Section fond={fond ?? "ivoire"} id="questions" etiquette="cc-t-questions">
      <div className="cc-faq">
        <Titre niveau={2} id="cc-t-questions" texte={SECTIONS.questions} />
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

/** Maillage : des cas proches (publiés), puis le lien vers tous les cas du même gain. */
export function BlocProches({
  cas,
  proches,
  fond,
}: {
  cas: CasConcret;
  proches: DonneesPageCas["proches"];
  fond?: FondSection | undefined;
}) {
  const gain = FACETTES_GAIN.find((g) => g.cle === cas.gain_principal);
  return (
    <Section fond={fond ?? "ivoire"} id="cas-proches" etiquette="cc-t-proches">
      <Titre niveau={2} id="cc-t-proches" texte={SECTIONS.proches} large />
      {proches.length > 0 ? <GrilleCartes cartes={proches} /> : null}
      <p className="cc-suite">
        <Link
          className="cc-lien"
          href={`/fr${adresseListe({ gain: cas.gain_principal })}`}
          prefetch={false}
        >
          Les cas concrets « {gain?.nom ?? NOM_GAIN[cas.gain_principal]} »
        </Link>
        <Link className="cc-lien" href={PIED.tous.href} prefetch={false}>
          {PIED.tous.libelle}
        </Link>
      </p>
    </Section>
  );
}

/** Appel final : un échange, les offres liées du cas, le lieu. Puis la ligne de date et la mention. */
export function BlocAppel({
  cas,
  dates,
  fond = "mocha",
}: {
  cas: CasConcret;
  dates: DonneesPageCas["dates"];
  fond?: FondSection | undefined;
}) {
  return (
    <>
      <Section fond={fond ?? "ivoire"} id="echange" etiquette="cc-t-appel">
        <div className="cc-appel">
          <div className="cc-appel-t">
            <Titre niveau={2} id="cc-t-appel" texte={SECTIONS.appel} />
            <p className="cc-texte">{APPEL_FINAL.texte}</p>
            <Link className="p27-btn cc-btn-clair" href={APPEL.href} prefetch={false}>
              {APPEL.libelle}
            </Link>
            <p className="cc-micro">{MICRO_APPEL}</p>
          </div>
          {cas.offres_liees.length > 0 ? (
            <div className="cc-offres">
              <h3>{LIBELLES.offres}</h3>
              <ul>
                {cas.offres_liees.map((o) => (
                  <li key={o}>
                    <Link href={OFFRES[o].href} prefetch={false}>
                      {OFFRES[o].nom}
                    </Link>
                    <span>{OFFRES[o].ligne}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </Section>
      <div className="cc-pied">
        <div className="p27-in">
          <MentionExemple pied />
          <p>
            {APPEL_FINAL.lieu}{" "}
            <Link href={PIED.qui.href} prefetch={false}>
              {PIED.qui.libelle}
            </Link>
          </p>
          <p>
            {PIED.maj} <time dateTime={dates.modification}>{dateLisible(dates.modification)}</time>
          </p>
        </div>
      </div>
    </>
  );
}
