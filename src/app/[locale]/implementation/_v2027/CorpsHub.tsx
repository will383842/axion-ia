import Link from "next/link";
import { AffichesDeLaPage } from "@/components/affiches/AffichesDeLaPage";
import { ImageDeLaPage } from "@/components/images-de-page/ImageDeLaPage";
import { VillesOffre2027 } from "@/components/pages-2027/maillage/VillesOffre2027";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { FaqRetrouvee } from "@/components/pages-2027/socle/FaqRetrouvee";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import {
  BRIQUES,
  CHEMIN_FONCTION,
  CHEMIN_HUB,
  FONCTIONS,
  HUB,
  deductionHub,
  faqHub,
} from "./contenu-2027";
import { ImagesGalerieService } from "@/components/galerie/ImagesGalerieService";
import { fichesGaleriePourService } from "@/server/image-bank/liens-croises";
import { FAQ_RETROUVEE_HUB, SUJET_FAQ_RETROUVEE_HUB } from "./faq-retrouvee-2027";
import { grapheHub } from "./jsonld-2027";
import { Picto } from "./pictos";
import {
  AppelFinal,
  Bande,
  BoutonAppelMp,
  BulleQuestion,
  FaqMp,
  Maj,
  TitreMp,
  VisuelHero,
} from "./ui-2027";

/** Hub « Mise en place de l'IA » (v2027), ordre de la maquette du 19/12. Serveur seulement, sans JavaScript client. */
export async function CorpsHub2027() {
  const fichesGalerie = await fichesGaleriePourService(["implementations"]);
  const ded = deductionHub();
  return (
    <CadrePage2027 cle="mise-en-place">
      <FeuillePage2027 cle="mise-en-place" />
      <JsonLd graphe={grapheHub()} />
      <section className="mp-hero" aria-labelledby="hero-heading">
        <div className="in">
          <div>
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: HUB.nomFil, href: CHEMIN_HUB },
              ]}
            />
            <TitreMp niveau={1} id="hero-heading" texte={HUB.h1} soul />
            <p className="appui">{HUB.appui}</p>
            <div className="mp-act">
              <BoutonAppelMp depuis="mise-en-place-hero" micro />
            </div>
            <p className="mp-bref" data-en-bref>
              {HUB.enBref}
            </p>
          </div>
          <VisuelHero />
        </div>
      </section>

      <Bande id="chemin" etiquette="t-chemin" fond="peche">
        <div className="tete">
          <TitreMp niveau={2} large id="t-chemin" texte={HUB.h2Chemin} />
        </div>
        <ol className="tel-c mp-chemin">
          {HUB.chemin.map((e, i) => {
            const corps = (
              <>
                <span className="n">{i + 1}</span>
                <span>
                  <span className="t">{e.titre}</span>
                  <span className="d">{e.texte}</span>
                </span>
              </>
            );
            return (
              <li key={e.titre}>
                {e.href ? (
                  <Link className="mp-e" href={e.href} prefetch={false}>
                    {corps}
                  </Link>
                ) : (
                  <div className="mp-e">{corps}</div>
                )}
              </li>
            );
          })}
        </ol>
        <ImageDeLaPage chemin="/implementation" />
      </Bande>

      <Bande id="deduction" etiquette="t-ded" classeIn="mp-ded">
        <div className="mp-disque" aria-hidden="true">
          <span>
            <b>{ded.jours}</b>
          </span>
        </div>
        <div>
          <h2 className="mp-eyebrow" id="t-ded">
            {ded.titre}
          </h2>
          <p className="l">{ded.phrase}</p>
          <div className="mp-cond">
            <p>
              {ded.condition}{" "}
              <Link href={ded.lienCgv.href} prefetch={false}>
                {ded.lienCgv.libelle}
              </Link>
              .
            </p>
          </div>
          <details className="mp-cond">
            <summary>Exclusions</summary>
            <p>{ded.exclusions}</p>
          </details>
        </div>
      </Bande>

      <AffichesDeLaPage chemin="/implementation" />

      <Bande id="fonctions" etiquette="t-fn">
        <div className="tete">
          <TitreMp niveau={2} large id="t-fn" texte={HUB.h2Fonctions} />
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

      <Bande id="briques" etiquette="t-br" fond="mocha">
        <div className="tete">
          <TitreMp niveau={2} large id="t-br" texte={HUB.h2Briques} />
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

      <Bande id="main" etiquette="t-main" fond="safran" classeIn="mp-main-g">
        <div>
          <h2 className="sr" id="t-main">
            {HUB.main.titre}
          </h2>
          <div className="mp-main">
            {HUB.main.lignes.map((l) => (
              <p key={l.avant}>
                {l.avant}
                {l.accent ? <em>{l.accent}</em> : null}
                {"apres" in l ? l.apres : null}
              </p>
            ))}
          </div>
          <Link className="mp-lien" href={HUB.main.lien.href} prefetch={false}>
            {HUB.main.lien.libelle}
          </Link>
        </div>
        <div className="mp-journal" aria-hidden="true">
          {HUB.main.journal.map(([h, t]) => (
            <p key={t}>
              <b>{h}</b>
              {t}
            </p>
          ))}
          <p className="fict">{HUB.main.fictif}</p>
        </div>
      </Bande>

      <Bande id="questions" etiquette="t-faq" fond="sable" classeIn="mp-faq-g">
        <div className="t">
          <TitreMp niveau={2} large id="t-faq" texte={HUB.h2Questions} />
          <BulleQuestion />
        </div>
        <FaqMp id="faq-mise-en-place" questions={faqHub()} enPlus={FAQ_RETROUVEE_HUB} />
      </Bande>

      <ImagesGalerieService
        fiches={fichesGalerie}
        titre={{ avant: "La mise en place ", accent: "en images" }}
      />
      <VillesOffre2027 famille="implementation" />
      <AppelFinal titre={HUB.h2Fin} depuis="mise-en-place-fin" liens={HUB.liensFin} />
      <FaqRetrouvee sujet={SUJET_FAQ_RETROUVEE_HUB} questions={FAQ_RETROUVEE_HUB} />
      <Maj />
    </CadrePage2027>
  );
}
