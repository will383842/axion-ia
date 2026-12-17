import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import {
  BRIQUES,
  CHEMIN_FONCTION,
  CHEMIN_HUB,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  FONCTIONS,
  HUB,
  deductionHub,
  faqHub,
} from "./contenu-2027";
import { grapheHub } from "./jsonld-2027";
import { Picto } from "./pictos";

/** Hub « Mise en place de l'IA » (v2027). Serveur seulement, sans JavaScript client. */
export function CorpsHub2027() {
  const ded = deductionHub();
  return (
    <CadrePage2027 cle="mise-en-place">
      <FeuillePage2027 cle="mise-en-place" />
      <JsonLd graphe={grapheHub()} />
      <section className="mp-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <div>
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: HUB.nomFil, href: CHEMIN_HUB },
              ]}
            />
            <Titre niveau={1} id="hero-heading" texte={HUB.h1} />
            <p className="mp-appui">{HUB.appui}</p>
            <div className="mp-act">
              <BoutonAppel depuis="mise-en-place-hero" micro />
            </div>
            <p className="mp-bref" data-en-bref>
              {HUB.enBref}
            </p>
          </div>
          <div className="mp-flux" role="img" aria-label={HUB.fluxLabel}>
            <div className="mp-outils">
              {HUB.flux.outils.map(([icone, nom]) => (
                <span key={nom} className="mp-outil">
                  <Picto nom={icone} />
                  {nom}
                </span>
              ))}
            </div>
            <span className="mp-fl">
              <Picto nom="i-arrow" />
            </span>
            <div className="mp-ia">
              <Picto nom="t-spark" />
              <span>
                L’IA
                <br />
                prépare
              </span>
            </div>
            <span className="mp-fl">
              <Picto nom="i-arrow" />
            </span>
            <div className="mp-ok">
              <Picto nom="t-shield" />
              Vous
              <br />
              relisez
            </div>
          </div>
        </div>
      </section>

      <Section fond="peche" id="chemin" etiquette="t-chemin">
        <Titre niveau={2} large id="t-chemin" texte={HUB.h2Chemin} />
        <ol className="mp-chemin">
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
      </Section>

      <Section id="fonctions" etiquette="t-fn">
        <Titre niveau={2} large id="t-fn" texte={HUB.h2Fonctions} />
        <div className="mp-fns">
          {FONCTIONS.map((f) => (
            <Link
              key={f.slug}
              className={`mp-fn ${f.teinte}`}
              href={`/fr${CHEMIN_FONCTION}/${f.slug}`}
              prefetch={false}
            >
              <span className="pic">
                <Picto nom={f.icone} />
              </span>
              <span className="c">{f.tuiles.length} tâches</span>
              <span className="n">{f.nom}</span>
              <span className="b">{f.carte}</span>
            </Link>
          ))}
        </div>
      </Section>

      <Section fond="mocha" id="briques" etiquette="t-br">
        <Titre niveau={2} large id="t-br" texte={HUB.h2Briques} />
        <nav className="mp-briques" aria-label="Les neuf briques de mise en place">
          {BRIQUES.map((b) => (
            <Link
              key={b.slug}
              className="mp-br"
              href={`/fr${CHEMIN_HUB}/${b.slug}`}
              prefetch={false}
            >
              <span className="pic">
                <Picto nom={b.icone} />
              </span>
              <span>{b.nom}</span>
              <span className="ap">{b.apercu}</span>
            </Link>
          ))}
        </nav>
      </Section>

      <Section fond="safran" id="main" etiquette="t-main">
        <div className="mp-main-g">
          <div>
            <h2 className="mp-sr" id="t-main">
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
          </div>
        </div>
      </Section>

      <Section id="deduction" etiquette="t-ded">
        <div className="mp-ded">
          <div className="mp-disque" aria-hidden="true">
            <span>
              <b>{ded.jours}</b>
              <small>{ded.sousJours}</small>
            </span>
          </div>
          <div>
            <h2 className="mp-sr" id="t-ded">
              {ded.titre}
            </h2>
            <p className="l">{ded.phrase}</p>
            <details className="mp-cond">
              <summary>Conditions</summary>
              <p>
                {ded.conditions}{" "}
                <Link href={ded.lienCgv.href} prefetch={false}>
                  {ded.lienCgv.libelle}
                </Link>
                .
              </p>
            </details>
            <p className="mp-mt5">
              <Link className="mp-lien" href={ded.lienJournee.href} prefetch={false}>
                {ded.lienJournee.libelle}
              </Link>
            </p>
          </div>
        </div>
      </Section>

      <Section fond="sable" id="questions" etiquette="t-faq">
        <div className="mp-faq-g">
          <div className="t">
            <Titre niveau={2} large id="t-faq" texte={HUB.h2Questions} />
          </div>
          <Faq id="faq-mise-en-place" questions={faqHub()} />
        </div>
      </Section>

      <p className="mp-maj">
        Page mise à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time> ·{" "}
        <Link href="/fr/equipe/williams" prefetch={false}>
          Williams Jullin, fondateur
        </Link>
      </p>
      <section className="mp-fin" aria-labelledby="t-fin">
        <div className="p27-in">
          <div className="mp-coches" aria-hidden="true">
            {HUB.coches.map((c) => (
              <span key={c}>{c}</span>
            ))}
          </div>
          <Titre niveau={2} id="t-fin" texte={HUB.h2Fin} />
          <BoutonAppel depuis="mise-en-place-fin" micro />
          <nav className="liens" aria-label="Pour aller plus loin">
            {HUB.liensFin.map((l) => (
              <Link key={l.href} href={l.href} prefetch={false}>
                {l.libelle}
              </Link>
            ))}
          </nav>
        </div>
      </section>
    </CadrePage2027>
  );
}
