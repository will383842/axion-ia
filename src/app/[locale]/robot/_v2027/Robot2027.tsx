/** Page du robot de collecte, gabarit v2027 des pages « données ». Composant serveur, aucun formulaire. */
import {
  HeroDonnees2027,
  PageDonnees2027,
  VoirAussi2027,
} from "@/components/pages-2027/donnees/GabaritDonnees";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { Link } from "@/i18n/navigation";

import { LIENS, LU, MAIL, NOM_COMPLET, NON_LU, REFUS, USAGES } from "./contenu-2027";

export function Robot2027() {
  return (
    <PageDonnees2027 cle="robot">
      <HeroDonnees2027
        nomPage="Notre robot"
        chemin="/robot"
        chip="Robot de collecte"
        titre={{ avant: "Notre robot de ", accent: "collecte" }}
        intro="AxionCRM est le robot de collecte d’Axion-IA.com. Il visite des sites web et y relève des informations publiées. Vous pouvez lui refuser le passage."
        actions={
          <a className="p27-btn" href="#refuser">
            Refuser son passage
          </a>
        }
      />
      <section className="x-bloc" aria-labelledby="t-nom">
        <div className="p27-in">
          <div className="x-colonne">
            <Titre niveau={2} id="t-nom" texte={{ avant: "Son nom ", accent: "exact" }} />
            <p className="x-chapo">Quand il visite un site, il se présente ainsi :</p>
            <pre className="x-code">
              <code>{NOM_COMPLET}</code>
            </pre>
            <p className="x-chapo">Il ne se fait pas passer pour un navigateur.</p>
          </div>
        </div>
      </section>
      <section className="x-bloc sable" aria-labelledby="t-usage">
        <div className="p27-in">
          <Titre niveau={2} id="t-usage" texte={{ avant: "À quoi il ", accent: "sert" }} />
          <ol className="x-etapes">
            {USAGES.map(([b, t]) => (
              <li key={b}>
                <div>
                  <b>{b}</b>
                  <span>{t}</span>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="x-bloc" aria-labelledby="t-lit">
        <div className="p27-in">
          <Titre niveau={2} id="t-lit" texte={{ avant: "Ce qu’il ", accent: "lit" }} />
          <div className="x-deux">
            <div className="x-vide">
              <h3>Il lit, par exemple</h3>
              <ul>
                {LU.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
            <div className="x-vide">
              <h3>Il ne lit pas</h3>
              <ul>
                {NON_LU.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>
      <section className="x-bloc sable" id="refuser" aria-labelledby="t-refus">
        <div className="p27-in">
          <div className="x-colonne">
            <Titre niveau={2} id="t-refus" texte={{ avant: "Refuser son ", accent: "passage" }} />
            <p className="x-chapo">
              Ajoutez ces deux lignes au fichier robots.txt, à la racine de votre site :
            </p>
            <pre className="x-code">
              <code>{REFUS}</code>
            </pre>
            <p className="x-chapo">
              Le robot lit encore ce fichier, pour connaître votre choix. Sans règle à son nom, il
              suit celles écrites pour tous les robots (User-agent: *).
            </p>
            <div className="x-actions">
              <a className="l-bt" href={`mailto:${MAIL}`}>
                Écrire à {MAIL}
              </a>
              {/* Lien du site (next-intl) : sans lui, le build recopie un module commun dans le fichier de la page. */}
              <Link className="l-bt" href="/mes-donnees" prefetch={false}>
                Exercer vos droits
              </Link>
            </div>
          </div>
        </div>
      </section>
      <VoirAussi2027 liens={LIENS} />
    </PageDonnees2027>
  );
}
