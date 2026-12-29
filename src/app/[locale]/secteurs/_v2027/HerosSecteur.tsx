/**
 * Premier écran de la fiche secteur (passe qualité du 22/12/2026). Idée visuelle propre à la page : LE TABLEAU DE
 * BORD DU MÉTIER. Plus de photo Unsplash : un écran de bureau, dessiné aux jetons de la charte, liste les vraies
 * tâches du secteur (lues de la fiche), avec le pictogramme du métier en cachet.
 * « En bref » passe sous le premier écran, toujours visible. Composants SERVEUR, aucun JavaScript client.
 */
import Link from "next/link";

import { BoutonPlein, FilAriane, Micro } from "./blocs";
import type { Secteur2027 } from "./contenu-2027";
import { Icone } from "./icones";
import { T } from "./typo";

/** Écran de bureau : barre de titre, tâches préparées, pied. Décor (les tâches sont détaillées plus bas). */
export function TableauSecteur({
  s,
  titre = s.label,
  pic = s.pic,
  depuis = 0,
}: {
  s: Secteur2027;
  /** Titre de la barre (page d'activité : le nom de l'activité). */
  titre?: string;
  /** Pictogramme du cachet (page d'activité : celui de l'activité). */
  pic?: string;
  /** Première tâche affichée (la page d'activité commence à la deuxième, comme sa liste). */
  depuis?: number;
}) {
  return (
    <div className="sf-tb" aria-hidden="true">
      <div className="sf-ecran">
        <div className="sf-barre">
          <i />
          <i />
          <i />
          <span>{titre}</span>
        </div>
        <ul className="sf-lignes">
          {s.taches.slice(depuis, depuis + 4).map((t) => (
            <li key={t.titre}>
              <span className="sf-ic">
                <Icone id={t.icone} />
              </span>
              <b>{t.titre}</b>
              <em>préparé</em>
            </li>
          ))}
        </ul>
        <div className="sf-pied">
          <span className="sf-graph">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
          <span>Vous gardez la main sur chaque décision</span>
        </div>
      </div>
      <span className="sf-socle" />
      <span className="sf-cachet">
        <Icone id={pic} />
      </span>
    </div>
  );
}

/**
 * Un seul mot en accent (charte § 7) : le dernier mot de la fin du titre ; quand ce mot est « l’IA » (un moyen, jamais
 * l'accent), le plus long des autres mots. L'article élidé (« d’ », « l’ ») reste hors de l'italique.
 */
export function motAccent(fin: string): { tete: string; mot: string; queue: string } {
  const mots = fin.split(" ");
  let choisi = mots[mots.length - 1] ?? fin;
  if (/IA$/.test(choisi))
    choisi = mots.slice(0, -1).reduce((a, b) => (b.length > a.length ? b : a), "");
  const mot = choisi.replace(/^[a-zà-ÿ]’/i, "");
  const debut = fin.lastIndexOf(mot);
  return { tete: fin.slice(0, debut), mot, queue: fin.slice(debut + mot.length) };
}

export function HerosSecteur({ s }: { s: Secteur2027 }) {
  // Le titre de la fiche porte une espace insécable avant les deux-points : on coupe sur toute espace.
  const coupe = /^(.+?)\s:\s(.+)$/.exec(s.h1);
  const avant = coupe?.[1] ?? s.h1;
  const apres = coupe?.[2] ?? "";
  // Seul le dernier mot reste collé aux deux-points (jamais de « : » en début de ligne, jamais de débordement).
  const blanc = avant.lastIndexOf(" ") + 1;
  const debut = avant.slice(0, blanc);
  const dernier = avant.slice(blanc);
  const { tete, mot, queue } = motAccent(apres);
  return (
    <>
      <section className="sf-hero" aria-labelledby="hero-heading">
        <div className="p27-in sf-g">
          <div className="sf-t">
            <FilAriane
              items={[
                { href: "/fr", nom: "Accueil" },
                { href: "/fr/secteurs", nom: "Secteurs" },
                { nom: s.label },
              ]}
            />
            <Link className="sf-retour" href="/fr/secteurs" prefetch={false}>
              ‹ Secteurs
            </Link>
            <span className="sc-pastille">
              <span className="pp">
                <Icone id={s.pic} />
              </span>
              Secteur · <T>{s.label}</T>
            </span>
            <h1 className="sc-h1 long" id="hero-heading">
              {apres ? (
                <>
                  {debut ? <T>{debut}</T> : null}
                  <span className="sf-nb">
                    <T>{dernier}</T>
                    {"\u00a0:"}
                  </span>{" "}
                  {tete ? <T>{tete}</T> : null}
                  <em className="acc">
                    <T>{mot}</T>
                  </em>
                  {queue ? <T>{queue}</T> : null}
                </>
              ) : (
                <T>{s.h1}</T>
              )}
            </h1>
            <p className="sf-appui">
              {"Les tâches de votre métier, préparées pour vous\u00a0: vous gardez la main."}
            </p>
            <div className="sc-act">
              <BoutonPlein depuis={`secteur-${s.slug}`} />
              <a className="lien-fl" href="#taches">
                Voir les tâches ↓
              </a>
            </div>
            <Micro />
          </div>
          <TableauSecteur s={s} />
        </div>
      </section>
      <div className="sf-bande">
        <div className="p27-in">
          <b>En bref</b>
          <p data-en-bref>
            <T>{s.reponse}</T>
          </p>
        </div>
      </div>
    </>
  );
}
