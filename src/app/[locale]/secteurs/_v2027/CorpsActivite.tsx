/**
 * Secteur × activité v2027 (`/fr/secteurs/<slug>/<activité>`) : gabarit livré `noindex, follow`, contenu volontairement
 * différent de la fiche secteur (tâches 2 à 5). FICHE-SEO : recommandation = garder le 301 actuel (next.config.ts, zone
 * interdite) ; ce corps ne devient visible que le jour où la redirection est levée. Aucun JSON-LD de contenu :
 * le fil d'Ariane seulement. Mêmes blocs, même premier écran et même échelle de titres que la fiche (`blocs.tsx`).
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";

import {
  AppelNuit,
  AvantApres,
  BarreCollee,
  BoutonPlein,
  BullesFaq,
  CarteTache,
  FilAriane,
  H2,
  Micro,
  OffreJournee,
  Prod,
  QuestionsReponses,
  urlSecteur,
} from "./blocs";
import { Feuille } from "./commun";
import { ACTIVITES_2027, activiteParSlug, secteurParSlug, type Secteur2027 } from "./contenu-2027";
import { TableauSecteur } from "./HerosSecteur";
import { Fleche, Icone } from "./icones";
import { jsonLdActivite } from "./jsonld-2027";
import { T } from "./typo";

type Activite = (typeof ACTIVITES_2027)[number];

/** Réponse à « que fait cette activité pour mon métier ? » : une phrase par activité, le résultat d'abord. */
const REPONSE: Readonly<Record<Activite["slug"], string>> = {
  "interventions-formations":
    "Avec les Formations IA, vos équipes gagnent du temps sur leurs propres tâches.",
  "un-a-un":
    "Avec le Coaching IA, le dirigeant avance en tête-à-tête avec un expert, sur ses propres tâches.",
  audit: "Avec l’Audit IA, vous savez quelles tâches confier à l’IA et quel gain en attendre.",
  implementation:
    "Avec la Mise en place de l’IA, les outils choisis fonctionnent dans votre entreprise, branchés à votre façon de travailler.",
  "sites-web-augmentes":
    "Avec les Sites web IA, votre site répond aux visiteurs et vous transmet des demandes plus claires.",
};

/** Initiale en minuscule, sigles gardés (« charte d’usage de l’IA », « CV à trier »). */
const minuscule = (t: string): string =>
  /^\p{Lu}\p{Ll}/u.test(t) ? `${t.charAt(0).toLowerCase()}${t.slice(1)}` : t;

/** « En bref » : la réponse, des exemples lus des tâches affichées plus bas, puis le contrôle qui reste au dirigeant. */
export function enBrefActivite(s: Secteur2027, a: Activite): string {
  const exemples = s.taches.slice(1, 4).map((t) => minuscule(t.titre));
  return `${REPONSE[a.slug]} Exemples pour ${s.dans}\u00a0: ${exemples.join(", ")}. Axion-IA.com intervient partout en France, et vous gardez la main sur chaque décision.`;
}

export function CorpsActivite2027({ secteur, activite }: { secteur: string; activite: string }) {
  const s = secteurParSlug(secteur);
  const a = activiteParSlug(activite);
  if (!s || !a) return null;
  const autres = ACTIVITES_2027.filter((x) => x.slug !== a.slug);
  const depuis = `secteur-${s.slug}-${a.slug}`;
  return (
    <CadrePage2027 cle="secteur-activite">
      <Feuille />
      <FeuillePage2027 cle="secteur-fiche" />
      <div className="sc-pg">
        <section className="sf-hero" aria-labelledby="hero-heading">
          <div className="p27-in sf-g">
            <div className="sf-t">
              <FilAriane
                items={[
                  { href: "/fr", nom: "Accueil" },
                  { href: "/fr/secteurs", nom: "Secteurs" },
                  { href: urlSecteur(s.slug), nom: s.label },
                  { nom: a.nom },
                ]}
              />
              <Link className="sf-retour" href={urlSecteur(s.slug)} prefetch={false}>
                ‹ {s.label}
              </Link>
              <span className="sc-pastille">
                <span className="pp">
                  <Icone id={s.pic} />
                </span>
                Secteur · <T>{s.label}</T>
              </span>
              <h1 className="sc-h1 long" id="hero-heading">
                <T>{`${a.nom} pour `}</T>
                <em className="acc">
                  <T>{s.dans}</T>
                </em>
              </h1>
              <p className="sf-appui">
                <T>{a.appui}</T>
              </p>
              <div className="sc-act">
                <BoutonPlein depuis={depuis} />
                <Link className="lien-fl" href={`/fr${a.href}`} prefetch={false}>
                  {a.voir} <Fleche />
                </Link>
              </div>
              <Micro />
            </div>
            <TableauSecteur s={s} titre={a.nom} pic={a.pic} depuis={1} />
          </div>
        </section>
        <div className="sf-bande">
          <div className="p27-in">
            <b>En bref</b>
            <p data-en-bref>
              <T>{enBrefActivite(s, a)}</T>
            </p>
          </div>
        </div>

        <section className="band" id="taches" aria-labelledby="t-t">
          <div className="in">
            <H2 id="t-t" avant="Ce que l’on aborde dans votre " accent="métier" />
            <p className="sc-nul">Et tout ce que vous voulez automatiser ou confier à l’IA.</p>
            <ul className="sc-tk q4 sc-car" aria-label="Exemples de tâches">
              {s.taches.slice(1).map((t, i) => (
                <CarteTache
                  key={t.titre}
                  rang={i}
                  icone={t.icone}
                  numero={i + 1}
                  titre={t.titre}
                  avant={t.avant}
                  apres={t.apres}
                />
              ))}
            </ul>
            <div className="m-v" aria-hidden="true">
              Faites défiler →
            </div>
            <p className="sc-nul">
              <Link className="lien-fl" href={`/fr${a.href}`} prefetch={false}>
                {a.voir} <Fleche />
              </Link>
            </p>
          </div>
        </section>

        <section className="band sable" id="avant-apres" aria-labelledby="t-ap">
          <div className="in">
            <H2 id="t-ap" avant="Un exemple, avant et " accent="après" />
            <p className="sc-nul">Exemple type, pour illustrer : aucune donnée réelle.</p>
            <AvantApres avant={s.avant} apres={s.apres} />
          </div>
        </section>

        <section className="band" id="lexique" aria-labelledby="t-l">
          <div className="in">
            <H2 id="t-l" avant="Vos mots, pas du " accent="jargon" />
            <ul className="sc-lex">
              {s.lexique.map((m) => (
                <li key={m}>
                  <T>{m}</T>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <OffreJournee />

        <section className="band mocha sc-2c" id="faq" aria-labelledby="t-f">
          <div className="in">
            <H2 id="t-f" avant="Vos " accent="questions" />
            <BullesFaq />
            <div className="sc-r">
              <QuestionsReponses
                questions={[1, 2, 0].flatMap((i) => (s.faq[i] ? [s.faq[i]] : []))}
              />
            </div>
          </div>
        </section>

        <section className="band sable serre sc-2c" id="autres" aria-labelledby="t-a">
          <div className="in">
            <H2 id="t-a" avant="Les autres " accent="solutions" />
            <div className="sc-r">
              <ul className="sc-pills">
                {autres.map((x) => (
                  <li key={x.slug}>
                    <Link href={`/fr${x.href}`} prefetch={false}>
                      <span className="sf-vig" aria-hidden="true">
                        <Icone id={x.pic} />
                      </span>
                      <span>{x.nom}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="sc-nul">
                <Link className="lien-fl" href={urlSecteur(s.slug)} prefetch={false}>
                  Tout le secteur {s.label} <Fleche />
                </Link>
              </p>
              <Prod statut />
            </div>
          </div>
        </section>

        <AppelNuit depuis={`${depuis}-final`} />
        <BarreCollee depuis={`${depuis}-collee`} />
      </div>
      <JsonLd graphe={jsonLdActivite(s, a)} />
    </CadrePage2027>
  );
}
