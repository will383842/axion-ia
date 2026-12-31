/**
 * Sites web IA, corps v2027 (hub + gabarit des 13 pages) : composants SERVEUR, aucun JavaScript client.
 * Rendus seulement si `pageNouvelle("sites-web" | "sites-web-gabarit", locale)` (aperçu admin, ou clé à « nouvelle »).
 *
 * Carte « Partout en France » : la carte de référence, dans `CarteHubSites.tsx` (hub seulement).
 * Formulaires : aucun (le lien « Nous écrire » mène au formulaire de contact existant, inchangé).
 * CSS : `public/refonte/pages/sites-web.css` (fichier statique, sous `.p27`), lié par `FeuillePage2027`.
 */
import { inversionInsecable } from "@/components/typo/inversion-insecable";
import Image from "next/image";
import { preload } from "react-dom";
import Link from "next/link";
import {
  NOM_OFFRE,
  lienVille,
  villesIndexables,
} from "@/components/pages-2027/maillage/villes-par-ville";
import { VILLE_DU_SIEGE } from "@/content/villes/villes-indexees";
import type { ReactNode } from "react";

import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import type { SitesWebSlug } from "@/content/sites-web";

import {
  CHAT_ARIA,
  CHEMIN_HUB,
  CLE_FEUILLE,
  CLE_GABARIT,
  CLE_HUB,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  HUB_BRIQUES,
  HUB_BREF,
  HUB_CHAT,
  HUB_ETAPES,
  HUB_GARDE_FOUS,
  HUB_H1,
  HUB_LIENS_FIN,
  HUB_PAGE_BLANCHE,
  HUB_TRIO,
  MICRO_APPEL,
  PAGES,
  PLATEFORMES,
  faqHub,
  lettreDe,
  nomCourt,
  type PageSiteWeb,
  type QuestionSw,
} from "./contenu-2027";
import { jsonLdHub2027, jsonLdPage2027 } from "./jsonld-2027";

const BASE = "/refonte/pages/sites-web";

/** Pictogramme du sprite statique : traits en `currentColor`, aucune couleur écrite ici. */
function Pic({ id, className }: { id: string; className?: string }) {
  return (
    <svg className={className} aria-hidden="true" focusable="false">
      <use href={`${BASE}/sprite.svg#${id}`} />
    </svg>
  );
}

const Fleche = () => <Pic id="i-arrow" />;

/** Bande de page : classes de la maquette (`band`, `in`), la feuille de la famille les range sous `.p27`. */
function Bande({
  fond,
  id,
  etiquette,
  serre,
  children,
}: {
  fond?: "mocha" | "sable" | "safran" | "brique";
  id?: string;
  etiquette?: string;
  serre?: boolean;
  children: ReactNode;
}) {
  const classes = ["band", fond ?? "", serre ? "serre" : ""].filter(Boolean).join(" ");
  return (
    <section id={id} aria-labelledby={etiquette} className={classes}>
      <div className="in">{children}</div>
    </section>
  );
}

/** Titre : début, mot d'accent (Fraunces italique) et fin, comme la maquette. */
function TexteAccent({ texte }: { texte: { avant?: string; accent: string; apres?: string } }) {
  return (
    <>
      {texte.avant}
      <em className="acc">{texte.accent}</em>
      {texte.apres}
    </>
  );
}

function Tete({
  id,
  large = true,
  texte,
}: {
  id: string;
  large?: boolean;
  texte: { avant?: string; accent: string; apres?: string };
}) {
  return (
    <div className="tete">
      <h2 className={large ? "h2 large" : "h2"} id={id}>
        <TexteAccent texte={texte} />
      </h2>
    </div>
  );
}

function H1({ h1 }: { h1: { avant: string; accent: string; apres: string } }) {
  // La ponctuation qui suit le mot d'accent reste collée à lui : jamais seule en début de ligne.
  const ponctuation = /^[?!:;.,]/.exec(h1.apres)?.[0] ?? "";
  return (
    <h1 className="h1" id="hero-heading">
      {h1.avant}
      <span className="soul">
        <em className="acc">{h1.accent}</em>
        {ponctuation}
        <svg viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true">
          <path
            d="M3 9C30 3 60 12 100 6S170 4 197 8"
            fill="none"
            strokeWidth="3"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </span>
      {h1.apres.slice(ponctuation.length)}
    </h1>
  );
}

/** Fil d'Ariane de la maquette (`sw-fil`) ; `FilAriane` émet aussi le BreadcrumbList. */
function Fil({ items }: { items: ReadonlyArray<{ nom: string; href: string }> }) {
  return <FilAriane items={items} classe="sw-fil" />;
}

/** Bouton « Réserver un appel » de la maquette (flèche) et sa micro-ligne. */
function Appel({ depuis }: { depuis: string }) {
  return (
    <>
      <BoutonAppel depuis={depuis} classe="btn-p" fleche={<Fleche />} />
      <p className="micro">{MICRO_APPEL}</p>
    </>
  );
}

/** Fenêtre de chat : EXEMPLE d'échange (illustration), annoncée comme telle. Aucun vrai client, aucune vraie réponse. */
function FenetreChat({
  chat,
}: {
  chat: { q1: string; a1: string; src: string; q2: string; a2: string };
}) {
  return (
    <div className="sw-chat">
      <span className="sw-tag" aria-hidden="true">
        Sur votre site actuel
      </span>
      <div className="sw-phone" role="img" aria-label={CHAT_ARIA}>
        <div className="ecr">
          <div className="top">
            <Pic id="t-chat" />
            <div>
              Assistant automatique
              <small>Exemple d’échange</small>
            </div>
          </div>
          <div className="b v">{chat.q1}</div>
          <div className="b a">
            {chat.a1}
            <br />
            <span className="src">{chat.src}</span>
          </div>
          <div className="b v m-off">{chat.q2}</div>
          <div className="b a m-off">
            {chat.a2}
            <br />
            <span className="src h">Relais humain</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Réponse de FAQ : le texte brut (JSON-LD) dont le fragment `lien` devient un vrai lien. */
function Reponse({ q }: { q: QuestionSw }) {
  const l = q.lien;
  if (!l || !q.r.includes(l.texte)) return <p>{q.r}</p>;
  const [avant, ...reste] = q.r.split(l.texte);
  return (
    <p>
      {avant}
      <Link href={l.href} prefetch={false}>
        {l.texte}
      </Link>
      {reste.join(l.texte)}
    </p>
  );
}

/** Questions : les 3 premières ouvertes à la demande, le reste sous « Toutes les questions » (repli natif sur téléphone, déplié dès 768 px). */
function Questions({
  questions,
  apres,
}: {
  questions: ReadonlyArray<QuestionSw>;
  apres?: ReactNode;
}) {
  const ligne = (q: QuestionSw, i: number) => (
    <details key={q.q} name="faq-sites-web" data-ouvert-ordi={i === 0 ? "" : undefined}>
      <summary data-faq-q>{inversionInsecable(q.q)}</summary>
      <div data-faq-a>
        <Reponse q={q} />
      </div>
    </details>
  );
  return (
    <div className="sw-faq p27-faq">
      {questions.slice(0, 3).map(ligne)}
      {questions.length > 3 ? (
        <details className="p27-faq-autres sw-reste">
          <summary>Toutes les questions</summary>
          {questions.slice(3).map((q, i) => ligne(q, i + 3))}
        </details>
      ) : null}
      {apres}
    </div>
  );
}

function MiseAJour() {
  return (
    <p className="sw-maj">
      Page mise à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time> ·{" "}
      <Link href="/fr/equipe/williams" prefetch={false}>
        Williams Jullin
      </Link>
      , fondateur d’Axion-IA.com
    </p>
  );
}

function Plateformes({
  items,
  petit = false,
}: {
  items: ReadonlyArray<{ slug: SitesWebSlug; nom: string; lettre: string }>;
  petit?: boolean;
}) {
  return (
    <ul className={petit ? "sw-plat sw-plat-s" : "sw-plat"}>
      {items.map((p) => (
        <li key={p.slug}>
          <Link
            className="sw-p"
            href={`/fr${CHEMIN_HUB}/${p.slug}`}
            prefetch={false}
            aria-label={
              p.slug === "sans-refonte" ? "Ajouter l’IA à un autre site, sans refonte" : undefined
            }
          >
            <span className="m" aria-hidden="true">
              {p.lettre}
            </span>
            <span className="n">{p.nom}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function BandeauFin({
  titre,
  liens,
  depuis,
}: {
  titre: { avant?: string; accent: string; apres?: string };
  depuis: string;
  liens: ReadonlyArray<{ texte: string; href: string }>;
}) {
  return (
    <BandeauNuit etiquette="t-fin" titre={titre} appui={MICRO_APPEL}>
      <BoutonAppel depuis={depuis} />
      <nav className="sw-liens" aria-label="Pour aller plus loin">
        {liens.map((l) => (
          <Link key={l.href} href={l.href} prefetch={false}>
            {l.texte}
          </Link>
        ))}
      </nav>
    </BandeauNuit>
  );
}

/* ------------------------------------------------------------------------------------------- HUB */

/** `carte` : rendue par `CarteHubSites`, passée par la page (les pages filles partagent ce fichier sans la carte). */
export function CorpsHub2027({ carte }: { carte: ReactNode }) {
  // « Manrope 2027 » (`@font-face` de la feuille de la page) n'est découverte qu'avec la feuille : sans ce préchargement
  // elle arrive après le premier affichage et le haut de page glisse au changement de police (CLS mesuré en local).
  // Même fichier que celui du site : aucun octet de plus. Même modèle que la page contact.
  preload("/refonte/polices/manrope-latin-var.woff2", {
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  });
  const faq = faqHub();

  return (
    <CadrePage2027 cle={CLE_HUB}>
      <FeuillePage2027 cle={CLE_FEUILLE} />
      <JsonLd graphe={[...jsonLdHub2027()]} />

      {/* 1. Héros */}
      <section className="sw-hero" aria-labelledby="hero-heading">
        <div className="in">
          <div>
            <Fil
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Sites web IA", href: CHEMIN_HUB },
              ]}
            />
            <H1 h1={HUB_H1} />
            <p className="appui" data-en-bref>
              {HUB_BREF}
            </p>
            <div className="sw-act">
              <Appel depuis="sites-web-heros" />
            </div>
          </div>
          <FenetreChat chat={HUB_CHAT} />
        </div>
      </section>

      {/* 2. Votre site reste */}
      <Bande fond="mocha" id="sans-refonte" etiquette="t-ajout">
        <Tete
          id="t-ajout"
          texte={{ avant: "Votre site reste. L’IA ", accent: "s’ajoute", apres: "." }}
        />
        <div className="sw-add">
          {/* Les deux légendes sont du vrai texte (police de la charte) : un SVG servi en image n'a pas accès aux polices du site. */}
          <div className="sw-fig">
            <Image
              className="sw-fig-img"
              src={`${BASE}/site-et-assistant.svg`}
              width={560}
              height={380}
              alt="Votre site avec un assistant IA qui s’ajoute en bas à droite, sans rien changer au reste de la page"
              unoptimized
              loading="lazy"
            />
            <span className="sw-fig-l sw-fig-l--site" aria-hidden="true">
              Votre site
            </span>
            <span className="sw-fig-l sw-fig-l--plus" aria-hidden="true">
              + assistant
            </span>
          </div>
          <ul className="sw-trio">
            {HUB_TRIO.map((t) => (
              <li key={t.titre}>
                <span className="pic">
                  <Pic id={t.pic} />
                </span>
                <div>
                  <b>{t.titre}</b>
                  <span className="d">{t.texte}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </Bande>

      {/* 3. Quatre briques */}
      <Bande id="briques" etiquette="t-bri">
        <Tete
          id="t-bri"
          texte={{ avant: "Quatre façons de faire rapporter ", accent: "votre site" }}
        />
        <ul className="sw-briques">
          {HUB_BRIQUES.map((b) => (
            <li key={b.slug}>
              <div className={`sw-b sw-b--${b.teinte}`}>
                <div className="fig">
                  <Image
                    src={`${BASE}/brique-${b.slug}.svg`}
                    width={300}
                    height={200}
                    alt=""
                    unoptimized
                    loading="lazy"
                  />
                </div>
                <h3 className="n">
                  <Link className="cov" href={`/fr${CHEMIN_HUB}/${b.slug}`} prefetch={false}>
                    {b.titre}
                  </Link>
                </h3>
                <p className="d">{b.texte}</p>
                <span className="go" aria-hidden="true">
                  {b.voir} <Fleche />
                </span>
              </div>
            </li>
          ))}
        </ul>
      </Bande>

      {/* 4. Plateformes */}
      <Bande fond="safran" id="plateformes" etiquette="t-pla">
        <Tete
          id="t-pla"
          large={false}
          texte={{ avant: "Chatbot IA : quelle ", accent: "plateforme", apres: " ?" }}
        />
        <Plateformes items={PLATEFORMES} />
      </Bande>

      {/* 5. Page blanche */}
      <Bande fond="sable" id="sur-mesure" etiquette="t-zero">
        <Tete
          id="t-zero"
          large={false}
          texte={{ avant: "Ou partir d’une ", accent: "page blanche" }}
        />
        <ul className="sw-zero">
          {HUB_PAGE_BLANCHE.map((z) => (
            <li key={z.slug} className="sw-z">
              <span className="pic">
                <Pic id={z.pic} />
              </span>
              <h3 className="n">
                <Link className="cov" href={`/fr${CHEMIN_HUB}/${z.slug}`} prefetch={false}>
                  {z.titre}
                </Link>
              </h3>
              <p className="d">{z.texte}</p>
              <span className="go" aria-hidden="true">
                {z.voir} <Fleche />
              </span>
            </li>
          ))}
        </ul>
      </Bande>

      {/* 6. Comment ça se passe */}
      <Bande id="parcours" etiquette="t-par">
        <Tete id="t-par" texte={{ avant: "Comment ça ", accent: "se passe" }} />
        <ol className="sw-esc">
          {HUB_ETAPES.map((e) => (
            <li key={e.titre}>
              <div className="sw-e">
                <div className="t">
                  <h3 className="n">{e.titre}</h3>
                  <p className="d">{e.texte}</p>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </Bande>

      {/* 7. Garde-fous */}
      <Bande fond="mocha" id="garde-fous" etiquette="t-gf">
        <Tete id="t-gf" texte={{ avant: "Un assistant qui sait ", accent: "se taire" }} />
        <ul className="sw-gf sw-gf3">
          {HUB_GARDE_FOUS.map((g) => (
            <li key={g.titre} className="sw-g">
              <span className="pic">
                <Pic id={g.pic} />
              </span>
              <h3 className="n">{g.titre}</h3>
              <p className="d">{g.texte}</p>
            </li>
          ))}
        </ul>
      </Bande>

      {/* 8. Partout en France : la carte unique (composant existant), puis les villes */}
      <section className="band brique" id="partout" aria-labelledby="t-fr">
        <div className="in sw-fr">
          <div>
            <div className="tete sw-fr-tete">
              <h2 className="h2" id="t-fr">
                Partout en <em className="acc">France</em>
              </h2>
            </div>
            <p className="st sw-fr-st">
              Vous décrivez votre site, où que vous soyez. Retrouvez votre ville.
            </p>
            <details className="plie sw-detail">
              <summary className="s-bt">Les villes</summary>
              <div className="sw-villes">
                {villesIndexables()
                  // Le texte du hub ne nomme jamais la ville du siège (essai existant).
                  .filter((v) => v.slug !== VILLE_DU_SIEGE)
                  .map((v) => (
                    <Link
                      key={v.slug}
                      href={lienVille("sites-web-augmentes", v).href}
                      prefetch={false}
                    >
                      <span className="sr-only">{NOM_OFFRE["sites-web-augmentes"]}, </span>
                      {v.nameFr}
                    </Link>
                  ))}
                <Link href="/fr/implantations" prefetch={false}>
                  Toutes les implantations
                </Link>
              </div>
            </details>
          </div>
          <div className="sw-fr-carte">{carte}</div>
        </div>
      </section>

      {/* 9. Questions */}
      <Bande id="questions" etiquette="t-faq">
        <Tete id="t-faq" texte={{ avant: "Questions sur le ", accent: "chatbot IA" }} />
        <Questions questions={faq} />
        <MiseAJour />
      </Bande>

      <BandeauFin
        depuis="sites-web-fin"
        titre={{ avant: "Votre site répond, ", accent: "vos équipes avancent" }}
        liens={HUB_LIENS_FIN}
      />
    </CadrePage2027>
  );
}

/* --------------------------------------------------------------------------------------- GABARIT */

export function CorpsGabarit2027({ slug }: { slug: SitesWebSlug }) {
  const p: PageSiteWeb = PAGES[slug];
  const voisines = p.voisines.map((s) => ({ slug: s, nom: nomCourt(s), lettre: lettreDe(s) }));
  const plateformes = voisines.filter((v) => PLATEFORMES.some((x) => x.slug === v.slug));
  const autres = voisines.filter((v) => !PLATEFORMES.some((x) => x.slug === v.slug));

  return (
    <CadrePage2027 cle={CLE_GABARIT}>
      <FeuillePage2027 cle={CLE_FEUILLE} />
      <JsonLd graphe={[...jsonLdPage2027(p)]} />

      <section className="sw-hero" aria-labelledby="hero-heading">
        <div className="in">
          <div>
            <Fil
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Sites web IA", href: CHEMIN_HUB },
                { nom: p.nom, href: `${CHEMIN_HUB}/${p.slug}` },
              ]}
            />
            <H1 h1={p.h1} />
            <p className="appui" data-en-bref>
              {p.bref}
            </p>
            <div className="sw-act">
              <Appel depuis={`sites-web-${p.slug}-heros`} />
            </div>
          </div>
          <div className="sw-hero-fig">
            <FenetreChat chat={p.chat} />
          </div>
        </div>
      </section>

      <Bande serre id="ce-que-ca-change" etiquette="t-ben">
        <Tete id="t-ben" texte={{ avant: "Ce que vous y ", accent: "gagnez" }} />
        <ul className="sw-ben">
          {p.ben.map((b, i) => (
            <li key={b.titre} className={`sw-bn sw-bn--${i === 0 ? "a" : "b"}`}>
              <span className="pic">
                <Pic id={b.pic} />
              </span>
              <div>
                <h3 className="n">{b.titre}</h3>
                <p className="d">{b.texte}</p>
              </div>
            </li>
          ))}
        </ul>
      </Bande>

      <Bande fond="mocha" id="refaire-ou-ajouter" etiquette="t-vs">
        <Tete id="t-vs" texte={{ avant: "Refaire, ou ", accent: "ajouter", apres: " ?" }} />
        <div className="sw-vs">
          <div className="non">
            <Image
              className="dess"
              src={`${BASE}/refaire.svg`}
              width={160}
              height={100}
              alt=""
              unoptimized
            />
            <span className="k">{p.non.k}</span>
            <h3 className="t">{p.non.t}</h3>
            <p className="d">{p.non.d}</p>
          </div>
          <div className="oui">
            <Image
              className="dess"
              src={`${BASE}/ajouter.svg`}
              width={160}
              height={100}
              alt=""
              unoptimized
            />
            <span className="k">{p.oui.k}</span>
            <h3 className="t">{p.oui.t}</h3>
            <p className="d">{p.oui.d}</p>
          </div>
        </div>
      </Bande>

      <Bande fond="mocha" id="comment" etiquette="t-par">
        <Tete id="t-par" texte={{ avant: "Comment on ", accent: "s’y prend" }} />
        <ol className="sw-frise">
          {p.etapes.map((e) => (
            <li key={e.titre} className="sw-fr1">
              <span className="dq" aria-hidden="true" />
              <h3 className="n">{e.titre}</h3>
              <p className="d">{e.texte}</p>
            </li>
          ))}
        </ol>
      </Bande>

      <Bande id="questions" etiquette="t-faq">
        <Tete
          id="t-faq"
          texte={
            p.variante === "plateforme"
              ? {
                  avant: "Questions sur l’assistant pour ",
                  accent: p.slug === "sans-refonte" ? "tout autre site" : p.nom,
                }
              : { avant: "Questions sur ", accent: p.nom }
          }
        />
        <Questions
          questions={p.faq}
          apres={
            <p className="sw-renvoi">
              Prix, données, démarrage :{" "}
              <Link href={`/fr${CHEMIN_HUB}#questions`} prefetch={false}>
                les questions du hub Sites web IA
              </Link>
              .
            </p>
          }
        />
      </Bande>

      <Bande fond="sable" serre id="voisines" etiquette="t-v">
        <Tete
          id="t-v"
          texte={{ avant: "D’autres ", accent: plateformes.length > 0 ? "plateformes" : "pages" }}
        />
        {plateformes.length > 0 ? <Plateformes items={plateformes} petit /> : null}
        {autres.length > 0 ? (
          <p className="sw-renvoi">
            {autres.map((a, i) => (
              <span key={a.slug}>
                {i > 0 ? " · " : ""}
                <Link href={`/fr${CHEMIN_HUB}/${a.slug}`} prefetch={false}>
                  {a.nom}
                </Link>
              </span>
            ))}
          </p>
        ) : null}
        <MiseAJour />
      </Bande>

      <BandeauFin
        depuis={`sites-web-${p.slug}-fin`}
        titre={p.fin}
        liens={[
          { texte: "La Journée IA", href: "/fr/journee-ia" },
          { texte: "Nous écrire", href: `/fr/contact?type=sites-web&subType=${p.slug}` },
        ]}
      />
    </CadrePage2027>
  );
}
