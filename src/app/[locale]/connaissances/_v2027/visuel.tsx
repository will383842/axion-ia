import Link from "next/link";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { extractKeyFact } from "@/lib/knowledge/article-enrich";
import { titreAffichable } from "@/lib/knowledge/titre-affichable";
import {
  extraitPropre,
  extraitRepeteTitre,
  familleVisuelle,
  nomCourtSource,
  prefixeFamille,
  texteAffichable,
  type FamilleVisuelle,
} from "@/lib/knowledge/visuel-fiche";
import { typoFr } from "../../actualites/_v2027/commun";
import { libelleType2027 } from "./contenu-2027";

/**
 * Pièces visuelles communes à la liste et à la fiche de connaissance v2027 : pictogramme de famille, tuile de fiche,
 * rubriques et groupes par famille. Composants SERVEUR, aucun JavaScript client. Tout ce qui est montré vient de la
 * fiche (texte, chiffre, source, famille). Style : `public/refonte/pages/connaissances-visuel.css` (classes `kv-`).
 */
export const FEUILLE_VISUEL = "connaissances-visuel";

export function FeuilleVisuel2027() {
  return <FeuillePage2027 cle={FEUILLE_VISUEL} />;
}

export interface FicheTuile {
  slug: string;
  title: string;
  excerpt: string | null;
  type: string;
  source?: string | null;
}

/** Pictogramme de famille : trait de 2 px, bouts arrondis (charte § 11). Décor : le libellé est toujours écrit à côté. */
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
      {famille.picto.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** Libellé d'une fiche : sa famille si elle est importée, sinon son type (« Comparatif », « Définition »…). */
export function libelleFiche(type: string, slug: string): string {
  return type === "industry_use_case" && prefixeFamille(slug) !== null
    ? familleVisuelle(slug, type).libelle
    : libelleType2027(type, slug);
}

/**
 * Textes d'une tuile. Quand l'extrait commence comme le titre (fiches importées), un seul texte est montré :
 * l'extrait, arrêté à une phrase ou à un mot entier. Sinon le titre, puis un extrait court.
 */
export function textesDeTuile(
  f: FicheTuile,
  max: { seul: number; extrait: number } = { seul: 150, extrait: 130 },
): { titre: string; extrait: string | null } {
  if (f.excerpt && extraitRepeteTitre(f.title, f.excerpt)) {
    const seul = extraitPropre(texteAffichable(f.excerpt), max.seul);
    if (seul) return { titre: typoFr(seul), extrait: null };
  }
  return {
    titre: typoFr(texteAffichable(titreAffichable(f.title))),
    extrait: f.excerpt ? typoFr(extraitPropre(texteAffichable(f.excerpt), max.extrait)) : null,
  };
}

/** Tuile d'une fiche : famille (teinte et pictogramme), grand chiffre s'il existe, texte, source en pied. */
export function TuileFiche({
  f,
  niveau = 3,
  grande = false,
}: {
  f: FicheTuile;
  niveau?: 3 | 4;
  grande?: boolean;
}) {
  const famille = familleVisuelle(f.slug, f.type);
  const fait = extractKeyFact({ type: f.type, title: f.title, excerpt: f.excerpt });
  const { titre, extrait } = textesDeTuile(
    f,
    grande ? { seul: 220, extrait: 180 } : { seul: 150, extrait: 130 },
  );
  const Balise = `h${niveau}` as "h3" | "h4";
  // Classe assemblée hors du JSX : dans `className`, Prettier (extension Tailwind) retire l'espace devant la variante.
  const classe = [
    "kv-tuile",
    `kv-t--${famille.teinte}`,
    ...(grande ? ["kv-tuile--grande"] : []),
  ].join(" ");
  return (
    <article className={classe}>
      <p className="kv-fam">
        <span className="kv-ico">
          <PictoFamille famille={famille} taille={grande ? 28 : 22} />
        </span>
        {libelleFiche(f.type, f.slug)}
      </p>
      {fait ? <p className="kv-nb">{fait.value}</p> : null}
      <Balise className="kv-titre">
        <Link href={`/fr/connaissances/${f.slug}`} prefetch={false}>
          {titre}
        </Link>
      </Balise>
      {extrait ? <p className="kv-extrait">{extrait}</p> : null}
      {f.source ? (
        <p className="kv-source">
          <span>Source</span> {nomCourtSource(f.source)}
        </p>
      ) : null}
    </article>
  );
}

export interface GroupeFamille<T extends FicheTuile> {
  famille: FamilleVisuelle;
  fiches: T[];
}

/** Fiches regroupées par famille, dans l'ordre où chaque famille apparaît ; l'ordre des fiches est gardé. */
export function grouperParFamille<T extends FicheTuile>(
  fiches: ReadonlyArray<T>,
): GroupeFamille<T>[] {
  const groupes = new Map<string, GroupeFamille<T>>();
  for (const f of fiches) {
    const famille = familleVisuelle(f.slug, f.type);
    const g = groupes.get(famille.cle) ?? { famille, fiches: [] };
    g.fiches.push(f);
    groupes.set(famille.cle, g);
  }
  return [...groupes.values()];
}

/** Ancre d'un groupe de famille dans la page (`#famille-reglement`). */
export const ancreFamille = (famille: FamilleVisuelle): string => `famille-${famille.cle}`;

const compte = (n: number): string => `${n} fiche${n > 1 ? "s" : ""}`;

/** Rangée de rubriques : une pastille par famille présente, qui mène à son groupe plus bas dans la même page. */
export function Rubriques<T extends FicheTuile>({
  groupes,
}: {
  groupes: ReadonlyArray<GroupeFamille<T>>;
}) {
  if (groupes.length < 2) return null;
  return (
    <nav className="kv-rubriques" aria-label="Rubriques de cette page">
      <ul>
        {groupes.map((g) => (
          <li key={g.famille.cle}>
            <a
              className={`kv-rubrique kv-t--${g.famille.teinte}`}
              href={`#${ancreFamille(g.famille)}`}
            >
              <span className="kv-ico">
                <PictoFamille famille={g.famille} taille={22} />
              </span>
              {g.famille.pluriel}
              <span className="kv-rub-n">
                {g.fiches.length}
                <span className="kv-sr"> {g.fiches.length > 1 ? "fiches" : "fiche"}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Les fiches, groupe par groupe : bandeau de famille (pictogramme, libellé, nombre), puis les tuiles. */
export function GroupesFamilles<T extends FicheTuile>({
  groupes,
}: {
  groupes: ReadonlyArray<GroupeFamille<T>>;
}) {
  return (
    <div className="kv-groupes">
      {groupes.map((g) => {
        const id = ancreFamille(g.famille);
        return (
          <section
            key={g.famille.cle}
            id={id}
            className={`kv-groupe kv-t--${g.famille.teinte}`}
            aria-labelledby={`t-${id}`}
          >
            <header className="kv-bandeau">
              <span className="kv-ico kv-ico--grand">
                <PictoFamille famille={g.famille} taille={28} />
              </span>
              <h3 id={`t-${id}`}>{g.famille.pluriel}</h3>
              <p>{compte(g.fiches.length)}</p>
            </header>
            <ul className="kv-grille">
              {g.fiches.map((f) => (
                <li key={f.slug}>
                  <TuileFiche f={f} niveau={4} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
