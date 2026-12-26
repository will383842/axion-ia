import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { BRIQUES, CHEMIN_FONCTION, CHEMIN_HUB, FONCTIONS, HUB } from "./contenu-2027";
import {
  CHEMIN_TECHNO,
  FAQ_FONCTION,
  FAQ_TECHNO,
  H2_FAQ_FONCTION,
  INDEX_FONCTIONS,
  INDEX_TECHNO,
} from "./contenu-briques-2027";
import { grapheIndex } from "./jsonld-briques-2027";
import { Picto } from "./pictos";
import { AppelFinal, Bande, BoutonAppelMp, FaqMp, Maj, TitreMp, VisuelHero } from "./ui-2027";

/**
 * Pages d'index (v2027) : `par-fonction` (8 fonctions) et `par-techno` (9 briques). Elles reprennent la grille du
 * hub, sans le chemin ni la déduction (écrits une seule fois, sur le hub). Serveur seulement, sans JavaScript client.
 */
export function CorpsIndex2027({ quel }: { quel: "fonction" | "techno" }) {
  const fonction = quel === "fonction";
  const m = fonction ? INDEX_FONCTIONS : INDEX_TECHNO;
  const chemin = fonction ? CHEMIN_FONCTION : CHEMIN_TECHNO;
  const autre = fonction
    ? { href: `/fr${CHEMIN_TECHNO}`, libelle: "Par technologie" }
    : { href: `/fr${CHEMIN_FONCTION}`, libelle: "Par fonction" };
  return (
    <CadrePage2027 cle="mise-en-place-index">
      <FeuillePage2027 cle="mise-en-place" />
      <JsonLd graphe={grapheIndex(quel)} />
      <section className="mp-hero" aria-labelledby="hero-heading">
        <div className="in">
          <div>
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: HUB.nomFil, href: CHEMIN_HUB },
                { nom: m.nomFil, href: chemin },
              ]}
            />
            <TitreMp niveau={1} id="hero-heading" texte={m.h1} soul />
            <p className="appui">{m.appui}</p>
            <div className="mp-act">
              <BoutonAppelMp depuis={`mise-en-place-${quel}-hero`} micro />
            </div>
            <p className="mp-bref" data-en-bref>
              {m.enBref}
            </p>
          </div>
          <VisuelHero />
        </div>
      </section>

      {fonction ? (
        <Bande id="fonctions" etiquette="t-fn">
          <div className="tete">
            <TitreMp niveau={2} large id="t-fn" texte={m.h2Liste} />
          </div>
          <div className="mp-fns">
            {FONCTIONS.map((f) => (
              <Link
                key={f.slug}
                className={`mp-fn ${f.teinte}`}
                href={`/fr${CHEMIN_FONCTION}/${f.slug}`}
                prefetch={false}
                aria-label={`${f.nom}, ${f.tuiles.length} tâches`}
              >
                <span className="pic">
                  <Picto nom={f.icone} />
                </span>
                <span className="c">{f.tuiles.length} tâches</span>
                <span className="n">{f.nom}</span>
                <span className="b">{f.carte}</span>
                <span className="pts">
                  {f.coches.map((c) => (
                    <i key={c}>{c}</i>
                  ))}
                </span>
              </Link>
            ))}
          </div>
        </Bande>
      ) : (
        <Bande id="briques" etiquette="t-br" fond="mocha">
          <div className="tete">
            <TitreMp niveau={2} large id="t-br" texte={m.h2Liste} />
          </div>
          <nav className="tel-c tel-c2 mp-briques" aria-label="Les neuf briques de mise en place">
            {BRIQUES.map((b) => (
              <Link
                key={b.slug}
                className="mp-br"
                href={`/fr${CHEMIN_HUB}/${b.slug}`}
                prefetch={false}
                aria-label={b.nom}
              >
                <span className="pic">
                  <Picto nom={b.icone} />
                </span>
                <span className="nm">{b.nom}</span>
                <span className="mv" aria-hidden="true">
                  <span className="a">
                    <Picto nom={b.de[0]} />
                    {b.de[1]}
                  </span>
                  <span className="fl">
                    <Picto nom="i-arrow" />
                  </span>
                  <span className="b">
                    <Picto nom={b.vers[0]} />
                    {b.vers[1]}
                  </span>
                </span>
                <span className="sr">{b.apercu}</span>
              </Link>
            ))}
          </nav>
        </Bande>
      )}

      <Bande id="questions" etiquette="t-faq" classeIn="mp-faq-g">
        <div className="t">
          <TitreMp
            niveau={2}
            large
            id="t-faq"
            texte={
              fonction ? H2_FAQ_FONCTION : { avant: "Réponses ", accent: "directes", apres: "" }
            }
          />
        </div>
        <FaqMp id={`faq-par-${quel}`} questions={fonction ? FAQ_FONCTION : FAQ_TECHNO} />
      </Bande>

      <AppelFinal
        titre={m.fin}
        depuis={`mise-en-place-${quel}-fin`}
        liens={[{ href: `/fr${CHEMIN_HUB}`, libelle: HUB.nomFil }, autre]}
      />
      <Maj />
    </CadrePage2027>
  );
}
