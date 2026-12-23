/**
 * Briques visuelles de la base de connaissances v2027 (liste, page N et fiche) : pictogramme de famille, rubriques,
 * tuile de fiche, groupes par famille, anneau de pourcentage. Composants SERVEUR, aucun JavaScript client.
 * Tout visuel vient des données de la fiche (famille, chiffre extrait, source) : rien n'est inventé.
 * Style : `public/refonte/pages/connaissances-visuel.css` (classes `kv-`).
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { extractKeyFact, type KeyFact } from "@/lib/knowledge/article-enrich";
import { titreAffichable } from "@/lib/knowledge/titre-affichable";
import {
  CLES_FAMILLE,
  extraitPropre,
  familleParCle,
  familleVisuelle,
  nomCourtSource,
  texteAffichable,
  type CleFamille,
  type FamilleVisuelle,
} from "@/lib/knowledge/visuel-fiche";
import { typoFr } from "../../actualites/_v2027/commun";
import { libelleType2027 } from "./contenu-2027";

/** Clé de la feuille : `public/refonte/pages/connaissances-visuel.css`. À rendre une fois, avant le contenu. */
export function FeuilleVisuel2027() {
  return <FeuillePage2027 cle="connaissances-visuel" />;
}

/** Texte venu de la base, prêt à l'affichage : nom de marque complet, espaces insécables françaises (« 7 % » compris). */
export const afficher = (t: string): string =>
  typoFr(texteAffichable(t)).replace(/(\d) %/g, "$1\u00a0%");

export interface FicheVisuelle {
  slug: string;
  title: string;
  excerpt: string | null;
  type: string;
  /** Nom de la source (liste) ; absent pour les fiches liées. */
  source?: string | null;
}

/** Pictogramme de famille : trait de 2 px, bouts ronds (charte § 11). Décor : le libellé dit déjà la famille. */
export function PictoFamille({
  famille,
  taille = 24,
}: {
  famille: FamilleVisuelle;
  taille?: number;
}) {
  return (
    <svg
      className="kv-picto"
      viewBox="0 0 24 24"
      width={taille}
      height={taille}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={famille.picto} />
    </svg>
  );
}

/** Vrai quand le résumé commence comme le titre (fiches importées) : un seul des deux textes est affiché. */
export function extraitRepeteLeTitre(titre: string, extrait: string | null): boolean {
  const ex = extrait?.trim();
  if (!ex) return false;
  const debut = titre
    .trim()
    .replace(/\s*(?:…|\.{3,})$/u, "")
    .slice(0, 24)
    .toLowerCase();
  return debut.length >= 8 && ex.toLowerCase().startsWith(debut);
}

/** Longueur la plus grande du texte d'une tuile (le téléphone le borne en plus à 3 lignes). */
const TEXTE_TUILE_MAX = 150;

export function chiffreDe(f: FicheVisuelle): KeyFact | null {
  return extractKeyFact({ type: f.type, title: f.title, excerpt: f.excerpt });
}

/**
 * Tuile d'une fiche : teinte et pictogramme de sa famille, grand chiffre quand la fiche en porte un, UN texte quand le
 * résumé répète le titre, nom de la source en pied. `variante` : « une » (grande tuile sombre) ou rien.
 */
export function TuileFiche({
  f,
  variante,
  avecChiffre = true,
  niveau = 3,
}: {
  f: FicheVisuelle;
  variante?: "une";
  avecChiffre?: boolean;
  /** Niveau du titre de la tuile : 4 sous un bandeau de famille (lui-même en h3). */
  niveau?: 3 | 4;
}) {
  const Titre = `h${niveau}` as "h3" | "h4";
  const famille = familleVisuelle(f.slug, f.type);
  const fait = avecChiffre ? chiffreDe(f) : null;
  const redite = extraitRepeteLeTitre(f.title, f.excerpt);
  const texte = redite
    ? extraitPropre(f.excerpt ?? "", TEXTE_TUILE_MAX) || titreAffichable(f.title)
    : titreAffichable(f.title);
  const chapo = !redite && f.excerpt ? extraitPropre(f.excerpt, TEXTE_TUILE_MAX) : "";
  // Classes assemblées hors du JSX : dans `className`, Prettier (extension Tailwind) retire l'espace devant la variante.
  const classe = [
    "kv-tuile",
    `kv-t--${famille.teinte}`,
    ...(fait ? ["kv-tuile--chiffre"] : []),
    ...(variante ? [`kv-tuile--${variante}`] : []),
  ].join(" ");
  return (
    <article className={classe}>
      <p className="kv-tete">
        <span className="kv-bulle">
          <PictoFamille famille={famille} taille={22} />
        </span>
        <span className="kv-fam">{libelleType2027(f.type, f.slug)}</span>
      </p>
      {fait ? <p className="kv-nb">{fait.value}</p> : null}
      {/* Grande tuile sans chiffre : le pictogramme de la famille en grand, décor. */}
      {variante === "une" && !fait ? (
        <span className="kv-deco">
          <PictoFamille famille={famille} taille={112} />
        </span>
      ) : null}
      <Titre className="kv-tt">
        <Link href={`/fr/connaissances/${f.slug}`} prefetch={false}>
          {afficher(texte)}
        </Link>
      </Titre>
      {chapo ? <p className="kv-chapo">{afficher(chapo)}</p> : null}
      {f.source ? (
        <p className="kv-pied">
          <span>Source</span> {afficher(nomCourtSource(f.source))}
        </p>
      ) : null}
    </article>
  );
}

export interface GroupeFamille<F extends FicheVisuelle> {
  famille: FamilleVisuelle;
  fiches: F[];
}

/** Fiches regroupées par famille, dans l'ordre fixe des familles ; l'ordre des fiches dans un groupe est gardé. */
export function grouperParFamille<F extends FicheVisuelle>(
  fiches: ReadonlyArray<F>,
): GroupeFamille<F>[] {
  const parCle = new Map<CleFamille, F[]>();
  for (const f of fiches) {
    const cle = familleVisuelle(f.slug, f.type).cle;
    parCle.set(cle, [...(parCle.get(cle) ?? []), f]);
  }
  return CLES_FAMILLE.filter((cle) => parCle.has(cle)).map((cle) => ({
    famille: familleParCle(cle),
    fiches: parCle.get(cle) ?? [],
  }));
}

/** Rangée de rubriques : une pastille par famille présente, ancre vers son groupe dans la même page. */
export function Rubriques<F extends FicheVisuelle>({
  groupes,
}: {
  groupes: ReadonlyArray<GroupeFamille<F>>;
}) {
  if (groupes.length === 0) return null;
  return (
    <nav className="kv-rub" aria-label="Rubriques de cette page">
      <ul>
        {groupes.map((g) => (
          <li key={g.famille.cle}>
            <a className={`kv-rub-a kv-t--${g.famille.teinte}`} href={`#${g.famille.ancre}`}>
              <span className="kv-bulle">
                <PictoFamille famille={g.famille} taille={20} />
              </span>
              {g.famille.pluriel}
              <b>
                {g.fiches.length}
                <span className="kv-sr"> {g.fiches.length > 1 ? "fiches" : "fiche"}</span>
              </b>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * Les groupes : un bandeau par famille (pictogramme, titre `<h3>`, nombre de fiches), puis les fiches rendues par
 * `rendre`, repliables au doigt (`<details open>` natif : le contenu est dans le HTML et visible d'emblée).
 * Le `<h3>` est AVANT le `<details>`, jamais dans le `<summary>` : un titre dans un bouton perd son rôle de titre.
 * Le `<summary>` porte un libellé simple (cible de 44 px au moins, texte de 16 px).
 */
export function GroupesFamille<F extends FicheVisuelle>({
  groupes,
  rendre,
  classeGrille = "kv-grille",
  classeLi,
}: {
  groupes: ReadonlyArray<GroupeFamille<F>>;
  rendre: (f: F) => ReactNode;
  classeGrille?: string;
  /** Classe d'un élément de la grille (page N : la fiche vedette prend deux colonnes). */
  classeLi?: (f: F) => string | undefined;
}) {
  return (
    <div className="kv-groupes">
      {groupes.map((g) => (
        <section
          key={g.famille.cle}
          id={g.famille.ancre}
          className={`kv-groupe kv-t--${g.famille.teinte}`}
          aria-labelledby={`t-${g.famille.ancre}`}
        >
          <div className="kv-bandeau">
            <span className="kv-bulle">
              <PictoFamille famille={g.famille} taille={24} />
            </span>
            <h3 id={`t-${g.famille.ancre}`}>{g.famille.pluriel}</h3>
            <span className="kv-compte">
              {g.fiches.length} {g.fiches.length > 1 ? "fiches" : "fiche"}
            </span>
          </div>
          <details open>
            <summary className="kv-plier">
              <span className="kv-plier-ouvert">Replier</span>
              <span className="kv-plier-ferme">Afficher</span>
              <span className="kv-sr"> les fiches : {g.famille.pluriel}</span>
            </summary>
            <ul className={classeGrille}>
              {g.fiches.map((f) => (
                <li key={f.slug} className={classeLi?.(f)}>
                  {rendre(f)}
                </li>
              ))}
            </ul>
          </details>
        </section>
      ))}
    </div>
  );
}

const RAYON = 52;
const TOUR = 2 * Math.PI * RAYON;

/** Anneau d'un pourcentage : valeur réelle, entre 0 et 100. Décor (le chiffre est écrit à côté). */
export function Anneau({ pourcent }: { pourcent: number }) {
  const part = Math.min(100, Math.max(0, pourcent));
  return (
    <svg
      className="kv-anneau"
      viewBox="0 0 120 120"
      width="120"
      height="120"
      aria-hidden="true"
      focusable="false"
    >
      <circle className="kv-anneau-fond" cx="60" cy="60" r={RAYON} fill="none" strokeWidth="12" />
      <circle
        className="kv-anneau-part"
        cx="60"
        cy="60"
        r={RAYON}
        fill="none"
        strokeWidth="12"
        strokeLinecap="round"
        strokeDasharray={`${((part / 100) * TOUR).toFixed(2)} ${TOUR.toFixed(2)}`}
        transform="rotate(-90 60 60)"
      />
    </svg>
  );
}
