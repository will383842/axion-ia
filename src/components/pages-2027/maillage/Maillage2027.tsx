/**
 * Maillage repris des anciennes pages prestations (V3b) : mots du glossaire et liens par ville.
 * Composants SERVEUR, aucun JavaScript client. Les liens sont dans le HTML envoyé par le serveur ; la liste des villes
 * est dans un `<details>` fermé (le texte court reste voulu : la charte demande peu de texte, pas moins de maillage).
 * Feuille : `public/refonte/pages/maillage.css` (fichier statique, jamais importé).
 *
 * UNE SEULE FEUILLE PAR PAGE. La feuille de page n'est plus dédoublonnée par React (cf. feuille-en-ligne.tsx) : chaque
 * composant qui l'écrit l'écrit en entier. Une page qui pose `Actions2027` ET `Maillage2027` écrit donc
 * `<FeuilleMaillage2027 />` une fois, juste avant le premier des deux, et leur passe `feuille={false}`.
 * Par défaut (`feuille` absent), chaque composant écrit encore sa feuille : il reste habillé posé seul.
 */
import Link from "next/link";

import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Titre } from "@/components/pages-2027/socle/Titre";

export interface TermeGlossaire2027 {
  slug: string;
  term: string;
}
export interface VilleLien2027 {
  slug: string;
  nameFr: string;
}

/** La feuille `maillage.css`, à écrire UNE fois par page, avant le premier composant de ce fichier. */
export function FeuilleMaillage2027() {
  return <FeuillePage2027 cle="maillage" />;
}

interface Props {
  /** `false` : la page a déjà écrit `<FeuilleMaillage2027 />` plus haut. Défaut : le composant écrit sa feuille. */
  feuille?: boolean;
  /** Id du titre de la section (unique dans la page). */
  id?: string;
  termes?: readonly TermeGlossaire2027[];
  /** Pages voisines (liens visibles) sous le titre `titreLiens`. */
  liens?: readonly { href: string; nom: string }[];
  titreLiens?: string;
  /** Secteurs d'activité (`/secteurs/<slug>`), liens visibles. */
  secteurs?: readonly { slug: string; labelFr: string }[];
  /** Régions (`/implantations/<slug>`), repliées dans un `<details>` fermé avec « Toutes les implantations ». */
  regions?: readonly { slug: string; nameFr: string }[];
  /** Liens `/audit/par-ville/<slug>`, repliés dans un `<details>` fermé. */
  villes?: readonly VilleLien2027[];
  /** Préfixe du libellé de ville : « Audit IA » donne « Audit IA Lyon ». */
  prefixeVille?: string;
  /** Texte du résumé du `<details>` des villes. */
  resumeVilles?: string;
  /** Chemin des fiches par ville (sans la langue). */
  cheminVilles?: string;
}

export function Maillage2027({
  feuille = true,
  id = "t-maillage",
  termes = [],
  villes = [],
  liens = [],
  titreLiens = "Pages voisines",
  secteurs = [],
  regions = [],
  prefixeVille = "Audit IA",
  resumeVilles = "Cet audit, près de votre entreprise",
  cheminVilles = "/audit/par-ville",
}: Props) {
  if (
    termes.length === 0 &&
    villes.length === 0 &&
    secteurs.length === 0 &&
    regions.length === 0 &&
    liens.length === 0
  )
    return null;
  return (
    <>
      {feuille ? <FeuilleMaillage2027 /> : null}
      <section
        className="p27-sec p27-sec--sable p27-mail"
        aria-labelledby={id}
        data-maillage="2027"
      >
        <div className="p27-in">
          <Titre niveau={2} texte={{ avant: "Pour aller ", accent: "plus loin" }} id={id} />
          {termes.length > 0 ? (
            <nav
              className="p27-mail-mots"
              aria-label="Les mots clés de cette page, expliqués simplement"
            >
              <p className="p27-mail-k">Les mots clés de cette page, expliqués simplement</p>
              <ul>
                {termes.map((t) => (
                  <li key={t.slug}>
                    <Link href={`/fr/glossaire/${t.slug}`} prefetch={false}>
                      {t.term}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link className="p27-mail-tout" href="/fr/glossaire" prefetch={false}>
                    Voir tout le glossaire
                  </Link>
                </li>
              </ul>
            </nav>
          ) : null}
          {liens.length > 0 ? (
            <nav className="p27-mail-mots" aria-label={titreLiens}>
              <p className="p27-mail-k">{titreLiens}</p>
              <ul>
                {liens.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} prefetch={false}>
                      {l.nom}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
          {secteurs.length > 0 ? (
            <nav className="p27-mail-mots" aria-label="Adapté à votre secteur">
              <p className="p27-mail-k">Adapté à votre secteur</p>
              <ul>
                {secteurs.map((x) => (
                  <li key={x.slug}>
                    <Link href={`/fr/secteurs/${x.slug}`} prefetch={false}>
                      {x.labelFr}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
          {villes.length > 0 ? (
            <details className="p27-mail-villes" data-maillage="par-ville">
              <summary>{resumeVilles}</summary>
              <ul>
                {villes.map((v) => (
                  <li key={v.slug}>
                    <Link href={`/fr${cheminVilles}/${v.slug}`} prefetch={false}>
                      {prefixeVille} {v.nameFr}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          {regions.length > 0 ? (
            <details className="p27-mail-villes" data-maillage="regions">
              <summary>Partout en France</summary>
              <ul>
                {regions.map((r) => (
                  <li key={r.slug}>
                    <Link href={`/fr/implantations/${r.slug}`} prefetch={false}>
                      {r.nameFr}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link className="p27-mail-tout" href="/fr/implantations" prefetch={false}>
                    Toutes les implantations
                  </Link>
                </li>
              </ul>
            </details>
          ) : null}
        </div>
      </section>
    </>
  );
}

export interface ActionObjet2027 {
  nom: string;
  libelle: string;
  /** Adresse complète, objet compris (`/fr/audit/demande?objet=…`). */
  href: string;
}

/**
 * Boutons par format ou par objet (V3b) : chaque bouton garde l'adresse AVEC son objet, comme sur l'ancienne page.
 * Cible tactile de 44 px au moins (cf. `maillage.css`).
 */
export function Actions2027({
  feuille = true,
  id,
  titre,
  actions,
}: {
  /** `false` : la page a déjà écrit `<FeuilleMaillage2027 />` plus haut. Défaut : le composant écrit sa feuille. */
  feuille?: boolean;
  id: string;
  titre: { avant: string; accent: string; apres?: string };
  actions: readonly ActionObjet2027[];
}) {
  if (actions.length === 0) return null;
  return (
    <>
      {feuille ? <FeuilleMaillage2027 /> : null}
      <section className="p27-sec p27-mail" aria-labelledby={id} data-maillage="actions">
        <div className="p27-in">
          <Titre niveau={2} texte={titre} id={id} />
          <ul className="p27-mail-actions">
            {actions.map((a) => (
              <li key={a.href}>
                <span className="p27-mail-nom">{a.nom}</span>
                <Link
                  className="p27-btn"
                  href={a.href}
                  prefetch={false}
                  aria-label={`${a.libelle} : ${a.nom}`}
                >
                  {a.libelle}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
