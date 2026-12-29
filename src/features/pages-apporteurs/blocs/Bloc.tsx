/** Rend n'importe quel bloc du catalogue (`types.ts`). Les gabarits ne font que mettre en page. */
import { PictoTrait, type NomPictoTrait } from "@/components/pages-2027/socle/PictoTrait";
import { avecEspacesInsecables } from "@/lib/cas-concrets/typographie";

import { avantagesVisibles } from "../avantages";
import type { ChiffresPages } from "../chiffres";
import { cheminPage } from "../liens";
import { Scene } from "../illustrations/Scenes";
import { SCENES, type NomScene } from "../illustrations/types";
import type { Bloc as BlocPage, PageApporteur, Taille } from "../types";
import { Coches } from "./Coches";
import { Formule } from "./Formule";
import type { Cible } from "./Liens";
import { Paliers } from "./Paliers";
import { Simulateur } from "./Simulateur";
import { TableauCommission, TableauCriteres } from "./Tableau";

export interface Contexte {
  page: PageApporteur;
  c: ChiffresPages;
  ouvertes: ReadonlyArray<Cible>;
  cas: ReadonlyArray<{ id: string; titre: string; href: string }>;
}

export const NOM_TAILLE: Readonly<Record<Taille, string>> = {
  petite: "Petite structure",
  pme: "PME",
  "association-collectivite": "Association ou collectivité",
};

function Paragraphes({
  textes,
  classe = "aa-notes",
}: {
  textes: ReadonlyArray<string>;
  classe?: string;
}) {
  if (textes.length === 0) return null;
  return (
    <div className={classe}>
      {textes.map((t) => (
        <p key={t}>{t}</p>
      ))}
    </div>
  );
}

/** Le dessin quand le contenu n'en choisit pas : il change d'une page et d'une section à l'autre. */
function dessinDe(slug: string, rang: number): NomScene {
  const depart = [...slug].reduce((n, x) => (n * 31 + x.charCodeAt(0)) % 9973, 7);
  return SCENES[(depart + rang * 4) % SCENES.length]!;
}

/** À côté d'un site officiel : un écran, une fiche ou une rencontre au guichet, jamais un camion ni une usine. */
const SCENES_OFFICIELLES = [
  "ecran",
  "fiche",
  "conversation",
] as const satisfies ReadonlyArray<NomScene>;

const PICTOS_DUO = ["boussole", "cible", "oeil", "coche", "equipe"] as const;

/** Des paragraphes à côté d'un grand dessin, chacun dans sa carte. */
function Duo({
  textes,
  dessin,
  rang,
  children,
}: {
  textes: ReadonlyArray<string>;
  dessin: NomScene;
  rang: number;
  children?: React.ReactNode;
}) {
  return (
    <div className={rang % 2 === 0 ? "aa-duo" : "aa-duo aa-duo--inverse"}>
      <div className="aa-duo-d">
        <Scene rang={rang} dessin={dessin} />
      </div>
      <ul className="aa-duo-t">
        {textes.map((t, i) => (
          <li key={t}>
            <PictoTrait nom={PICTOS_DUO[(rang + i) % PICTOS_DUO.length]!} classe="aa-duo-ic" />
            <p>{t}</p>
          </li>
        ))}
        {children ? <li className="aa-duo-suite">{children}</li> : null}
      </ul>
    </div>
  );
}

function Cartes({
  cartes,
  classe = "aa-g",
}: {
  cartes: ReadonlyArray<{
    titre: string;
    texte: string;
    etiquette?: string;
    href?: string | undefined;
    dessin?: NomScene | undefined;
    picto?: NomPictoTrait | undefined;
    phare?: boolean;
  }>;
  classe?: string;
}) {
  return (
    <ul className={classe}>
      {cartes.map((x) => (
        <li
          key={x.titre}
          className={["aa-carte", x.dessin && "aa-carte--dessin", x.phare && "aa-carte--phare"]
            .filter(Boolean)
            .join(" ")}
        >
          {x.picto ? <PictoTrait nom={x.picto} classe="aa-duo-ic" /> : null}
          {x.dessin ? <Scene rang={0} dessin={x.dessin} /> : null}
          {x.etiquette ? <p className="aa-etq">{x.etiquette}</p> : null}
          <h3 className="aa-h3">{x.href ? <a href={x.href}>{x.titre}</a> : x.titre}</h3>
          <p>{x.texte}</p>
        </li>
      ))}
    </ul>
  );
}

/** Un pictogramme par avantage, le même sur toutes les pages. */
const PICTOS_AVANTAGES: Readonly<Record<string, NomPictoTrait>> = {
  "deux-commissions": "courbe",
  challenges: "etincelle",
  "espace-personnel": "livre",
  "page-a-votre-nom": "stylo",
  "outils-prets": "porteVoix",
  liberte: "boussole",
  "pas-de-frais": "coche",
  "entreprise-reservee": "drapeau",
  paiement: "calendrier",
  "arret-libre": "boucle",
  "pas-technicien": "cible",
  "contrat-lisible": "oeil",
};

/** Cartes par rangée selon leur nombre : jamais une carte seule sur sa ligne quand on peut l'éviter. */
const COLONNES: Readonly<Record<number, number>> = { 2: 2, 4: 4 };

export function Bloc({ bloc, ctx }: { bloc: BlocPage; ctx: Contexte }) {
  const { c, page, ouvertes } = ctx;
  const hrefOuverte = (slug?: string) =>
    slug && ouvertes.some((o) => o.slug === slug) ? cheminPage(slug) : undefined;
  const rang = Math.max(
    0,
    page.sections.findIndex((s) => s.bloc === bloc),
  );
  const dessin = (i: number) => dessinDe(page.slug, rang + i);
  switch (bloc.type) {
    case "formule":
      return <Formule forme={bloc.forme} c={c} />;
    case "tableau-commission":
      return <TableauCommission legende={bloc.legende} notes={bloc.notes} c={c} />;
    case "simulateur":
      return <Simulateur etiquette={bloc.etiquette} notes={bloc.notes} c={c} />;
    case "paliers":
      return <Paliers paliers={bloc.paliers} c={c} />;
    case "exemple-contrat":
      return (
        <div className="aa-carte">
          <p className="aa-etq">{bloc.etiquette}</p>
          {bloc.sansCalcul ? null : (
            <p className="aa-equation" aria-hidden="true">
              <b>{c.exempleBase}&nbsp;HT</b> <span>×</span> <b>{c.taux}</b> <span>=</span>{" "}
              <b className="aa-acc-n">{c.exempleResultat}&nbsp;HT</b>
            </p>
          )}
          <Paragraphes textes={bloc.paragraphes} />
        </div>
      );
    case "frise":
      return (
        <ol className="aa-frise">
          {bloc.etapes.map((e) => (
            <li key={e.titre}>
              <h3 className="aa-h3">{e.titre}</h3>
              <p>{e.texte}</p>
            </li>
          ))}
        </ol>
      );
    case "paragraphes":
      return <Duo textes={bloc.paragraphes} dessin={bloc.dessin ?? dessin(0)} rang={rang} />;
    case "colonnes":
      return (
        <div className="aa-g aa-g--2 aa-cotes">
          {bloc.colonnes.map((col, i) => (
            <div key={col.titre} className="aa-carte">
              <PictoTrait nom={PICTOS_DUO[(rang + i) % PICTOS_DUO.length]!} classe="aa-duo-ic" />
              <h3 className="aa-h3">{col.titre}</h3>
              <Coches points={col.points} croixDes={col.croix ? 0 : undefined} />
            </div>
          ))}
        </div>
      );
    case "coches":
      return (
        <Coches
          classe="aa-coches aa-coches--tuiles"
          points={bloc.points}
          croixDes={bloc.croixDes}
        />
      );
    case "cartes":
      return (
        <Cartes
          classe={`aa-g aa-g--${COLONNES[bloc.cartes.length] ?? 3}`}
          cartes={bloc.cartes.map((x) => ({ ...x, href: hrefOuverte(x.lien) }))}
        />
      );
    case "tableau":
      return <TableauCriteres entetes={bloc.entetes} lignes={bloc.lignes} />;
    case "exemples":
      return (
        <Cartes
          classe={`aa-g aa-g--${bloc.exemples.length}`}
          cartes={bloc.exemples.map((x, i) => ({
            ...x,
            dessin: x.dessin ?? dessin(i),
            etiquette: `Exemple · ${NOM_TAILLE[x.taille]}`,
          }))}
        />
      );
    case "avantages":
      return (
        <>
          {bloc.intro ? <p className="aa-intro">{bloc.intro}</p> : null}
          <Cartes
            cartes={avecEspacesInsecables(avantagesVisibles(page.avantages, c)).map((a) => ({
              ...a,
              picto: PICTOS_AVANTAGES[a.id],
              phare: a.id === "challenges",
            }))}
            classe="aa-g aa-g--3"
          />
        </>
      );
    case "offre":
      return (
        <Duo textes={bloc.paragraphes} dessin={dessin(0)} rang={rang}>
          {/* Lien HTML simple, voulu : `next/link` est un module client (aucun sur ces pages). */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="aa-lien" href="/fr/journee-ia">
            Voir la page de La Journée IA
            <PictoTrait nom="fleche" classe="aa-ic" />
          </a>
        </Duo>
      );
    case "definition":
      return (
        <dl className="aa-carte aa-def">
          <dt className="aa-h3">{bloc.terme}</dt>
          <dd>{bloc.definition}</dd>
        </dl>
      );
    case "sites-officiels": {
      const cartes = (
        <Cartes
          cartes={bloc.sites.map((s) => ({
            titre: s.nom,
            texte: s.texte,
            href: s.adresse,
            picto: "livre",
          }))}
          classe={bloc.sites.length > 2 ? "aa-g" : "aa-duo-t aa-officiels"}
        />
      );
      if (bloc.sites.length > 2) return cartes;
      // Une ou deux fiches laisseraient un grand vide : un dessin prend la place.
      return (
        <div className={rang % 2 === 0 ? "aa-duo" : "aa-duo aa-duo--inverse"}>
          <div className="aa-duo-d">
            <Scene
              rang={rang}
              dessin={SCENES_OFFICIELLES[page.slug.length % SCENES_OFFICIELLES.length]!}
            />
          </div>
          {cartes}
        </div>
      );
    }
    case "cas-concrets":
      return (
        <>
          <p className="aa-intro">{bloc.intro}</p>
          <ul className="aa-g aa-g--3">
            {ctx.cas.map((x) => (
              <li key={x.id} className="aa-carte">
                <a href={x.href}>{x.titre}</a>
              </li>
            ))}
          </ul>
        </>
      );
    case "situations":
      return (
        <Cartes
          cartes={bloc.scenes.map((x, i) => ({ ...x, dessin: x.dessin ?? dessin(i) }))}
          classe="aa-g aa-g--3"
        />
      );
    case "bulles":
      return (
        <ul className="aa-g aa-g--2">
          {bloc.bulles.map((b) => (
            <li key={b.question} className="aa-bulle">
              {b.question}
            </li>
          ))}
        </ul>
      );
    case "sommaire":
      return (
        <>
          {bloc.themes.map((t) => {
            const cibles = ouvertes.filter((o) => t.slugs.includes(o.slug));
            if (cibles.length === 0) return null;
            return (
              <div key={t.titre}>
                <h3 className="aa-h3">{t.titre}</h3>
                <ul className="aa-g aa-g--3">
                  {cibles.map((o) => (
                    <li key={o.slug} className="aa-carte">
                      <a href={cheminPage(o.slug)}>{o.nom}</a>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </>
      );
  }
}
