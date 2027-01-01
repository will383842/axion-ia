import Link from "next/link";
import { preload } from "react-dom";

import { CarteFranceUnique } from "@/components/carte-france/CarteFranceUnique";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { PictoTrait } from "@/components/pages-2027/socle/PictoTrait";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import * as C from "./contenu-2027";
import { grapheCatalogue2027 } from "./jsonld-2027";

function LienPdf({ classe }: { classe: string }) {
  return (
    <a className={classe} href={C.LIEN_PDF.href} type="application/pdf">
      {C.HERO.telecharger}
    </a>
  );
}

function Situation({ s }: { s: C.Situation }) {
  return (
    <details className="cat-sit">
      <summary>
        <img src={s.image} alt="" width={1000} height={s.hauteur} loading="lazy" decoding="async" />
        <h4 className="cat-sit-n">{s.nom}</h4>
        <span className="cat-cit">{s.citation}</span>
      </summary>
      <div className="cat-plie">
        <p>{s.intro}</p>
        {s.autres ? <p className="cat-cit">{s.autres}</p> : null}
        <p className="cat-k">{C.SITUATIONS.commencons}</p>
        <p>{s.commencons}</p>
        <p className="cat-k">{C.SITUATIONS.regarde}</p>
        <ul>
          {s.regarde.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p className="cat-k">{C.SITUATIONS.exemple}</p>
        <p>{s.exemple}</p>
        <p className="cat-note">{C.SITUATIONS.mention}</p>
        {s.rappel ? <p className="cat-rappel">{s.rappel}</p> : null}
        <p>
          {C.SITUATIONS.commencez}
          {"\u00a0: "}
          <Link className="cat-lien" href={s.lien.href} prefetch={false}>
            {s.lien.libelle}
          </Link>
          {s.apresLien ? ` ${s.apresLien}` : null}
        </p>
      </div>
    </details>
  );
}

/** /fr/catalogue v2027 : composant serveur, aucun JavaScript propre à la page. */
export function CorpsCatalogue2027() {
  preload(C.COUVERTURE.src, { as: "image", fetchPriority: "high" });
  const J = C.JOURNEE;
  return (
    <CadrePage2027 cle="catalogue">
      <FeuillePage2027 cle="catalogue" />

      <section className="cat-hero" aria-labelledby="hero-heading">
        <div className="p27-in cat-hero-in">
          <div>
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: C.HERO.fil, href: "/catalogue" },
              ]}
            />
            <Titre niveau={1} id="hero-heading" texte={C.HERO.h1} />
            <p className="cat-grand">{C.HERO.ligne}</p>
            <p>{C.HERO.court}</p>
            <div className="cat-act">
              <BoutonAppel depuis="catalogue" />
              <LienPdf classe="cat-btn2" />
            </div>
            <p className="cat-note">{C.HERO.pdf}</p>
          </div>
          <img
            className="cat-couv"
            src={C.COUVERTURE.src}
            alt=""
            width={C.COUVERTURE.largeur}
            height={C.COUVERTURE.hauteur}
            fetchPriority="high"
          />
        </div>
      </section>

      <Section fond="sable" etiquette="t-buts">
        <p className="cat-bref" data-en-bref="">
          {C.EN_BREF}
        </p>
        <Titre niveau={2} large id="t-buts" texte={C.BUTS.titre} />
        <p className="cat-intro">{C.BUTS.intro}</p>
        <ul className="cat-buts">
          {C.BUTS.liste.map((b) => (
            <li key={b.texte}>
              <PictoTrait nom={b.picto} classe="cat-pic" />
              <span>{b.texte}</span>
            </li>
          ))}
        </ul>
        <p>{C.BUTS.associations}</p>
      </Section>

      <Section id="offres" etiquette="t-off">
        <Titre niveau={2} large id="t-off" texte={C.OFFRES.titre} />
        <div className="cat-offres">
          {C.OFFRES.liste.map((o, i) => (
            <div className={i === 0 ? "cat-offre cat-offre--phare" : "cat-offre"} key={o.href}>
              <img src={o.image} alt="" width={480} height={320} loading="lazy" decoding="async" />
              {i === 0 ? <p className="cat-k">{C.OFFRES.phare}</p> : null}
              <h3>
                <Link href={o.href} prefetch={false}>
                  {o.nom}
                </Link>
              </h3>
              <p>{o.phrase}</p>
              <p className="cat-prix">{i === 0 ? C.OFFRES.prix : C.OFFRES.surDevis}</p>
            </div>
          ))}
        </div>
        <p className="cat-aussi">
          <span>{C.OFFRES.aussi}</span>
          {C.OFFRES.autres.map((a) => (
            <Link className="cat-lien" href={a.href} prefetch={false} key={a.href}>
              {a.nom}
            </Link>
          ))}
        </p>
      </Section>

      <Section fond="peche" id="situations" etiquette="t-sit">
        <Titre niveau={2} large id="t-sit" texte={C.SITUATIONS.titre} />
        <p className="cat-intro">{C.SITUATIONS.intro}</p>
        {C.SITUATIONS.groupes.map((g) => (
          <div key={g.nom}>
            <h3 className="cat-groupe">{g.nom}</h3>
            <div className="cat-sits">
              {g.liste.map((s) => (
                <Situation s={s} key={s.nom} />
              ))}
            </div>
          </div>
        ))}
      </Section>

      <Section id="journee-ia" etiquette="t-jia">
        <Titre niveau={2} large id="t-jia" texte={J.titre} />
        <p className="cat-intro">{J.intro}</p>
        <p className="cat-grand">{J.constat}</p>
        <div className="cat-duo">
          {J.moments.map((m) => (
            <div className="cat-carte" key={m.titre}>
              <img src={m.image} alt="" width={1200} height={420} loading="lazy" decoding="async" />
              <h3>{m.titre}</h3>
              <p>{m.texte}</p>
            </div>
          ))}
        </div>
        <p>{J.pourQui}</p>
        <h3>{J.recevez}</h3>
        <ul className="cat-recu">
          {J.liste.map((x) => (
            <li key={x}>
              <PictoTrait nom="coche" classe="cat-pic" />
              <span>{x}</span>
            </li>
          ))}
        </ul>
        <div className="cat-duo">
          <div className="cat-carte">
            <p className="cat-grand">{J.prix}</p>
            <p>{J.compris}</p>
          </div>
          <div className="cat-carte cat-carte--rembours">
            <p className="cat-grand">{J.garantie.seuil}</p>
            <p>{J.garantie.sinon}</p>
            <p>
              {J.garantie.condition} {J.garantie.demande}
            </p>
            <p className="cat-liens">
              {J.garantie.liens.map((l) => (
                <Link className="cat-lien" href={l.href} prefetch={false} key={l.href}>
                  {l.libelle}
                </Link>
              ))}
            </p>
          </div>
        </div>
        <h3>{J.avant}</h3>
        <ol className="cat-etapes">
          {J.etapes.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ol>
        <p>{J.preparer}</p>
        <p>{J.apres}</p>
        <p>
          <Link className="cat-btn2" href="/fr/journee-ia" prefetch={false}>
            {J.voir}
          </Link>
        </p>
      </Section>

      <Section fond="encre" id="cat-auto" etiquette="t-auto">
        <Titre niveau={2} large id="t-auto" texte={C.AUTOMATISATIONS.titre} />
        <p className="cat-intro">{C.AUTOMATISATIONS.intro}</p>
        <ul className="cat-fonctions">
          {C.AUTOMATISATIONS.fonctions.map(([nom, equipe, detail, picto]) => (
            <li key={nom}>
              <PictoTrait nom={picto} classe="cat-pic" />
              <h3>{nom}</h3>
              <p>{equipe}</p>
              <p>{detail}</p>
            </li>
          ))}
        </ul>
        {C.AUTOMATISATIONS.familles.map((f) => (
          <details className="cat-famille" key={f.nom}>
            <summary>
              <h3>{f.nom}</h3>
            </summary>
            <ol>
              {f.exemples.map((e) => (
                <li key={e.titre}>
                  <p className="cat-k">{e.titre}</p>
                  <p>
                    {C.AUTOMATISATIONS.decidez} {e.decidez}
                  </p>
                </li>
              ))}
            </ol>
          </details>
        ))}
        <p>{C.AUTOMATISATIONS.mention}</p>
        <p>
          <Link className="cat-lien" href={C.AUTOMATISATIONS.href} prefetch={false}>
            {C.AUTOMATISATIONS.lien}
          </Link>
        </p>
      </Section>

      <Section fond="sable" id="formations" etiquette="t-form">
        <Titre niveau={2} large id="t-form" texte={C.FORMATIONS.titre} />
        {C.GROUPES_FORMATIONS.map((g, i) => (
          <details className="cat-groupe-f" key={g.nom} open={i === 0 ? true : undefined}>
            <summary>
              <h3>{g.nom}</h3>
            </summary>
            <ul>
              {g.fiches.map((f) => (
                <li key={f.href}>
                  <Link className="cat-lien" href={f.href} prefetch={false}>
                    {f.nom}
                  </Link>
                  <p>{f.description}</p>
                </li>
              ))}
            </ul>
          </details>
        ))}
        <p>
          <Link className="cat-lien" href="/fr/formations" prefetch={false}>
            {C.FORMATIONS.lien}
          </Link>
        </p>
      </Section>

      <Section id="pour-qui" etiquette="t-qui">
        <Titre niveau={2} large id="t-qui" texte={C.PUBLICS.titre} />
        <ul className="cat-publics">
          {C.PUBLICS.liste.map((p) => (
            <li key={p.nom}>
              <h3>{p.nom}</h3>
              <p>{p.texte}</p>
            </li>
          ))}
        </ul>
        <p className="cat-intro">{C.PUBLICS.villes}</p>
        <CarteFranceUnique usage="reference" sansListes />
        <h3>{C.PUBLICS.quiTitre}</h3>
        <p>{C.PUBLICS.qui}</p>
      </Section>

      <Section fond="safran" id="pdf" etiquette="t-pdf">
        <div className="cat-pdf">
          <img
            src={C.COUVERTURE.src}
            alt=""
            width={C.COUVERTURE.largeur}
            height={C.COUVERTURE.hauteur}
            loading="lazy"
            decoding="async"
          />
          <div>
            <Titre niveau={2} large id="t-pdf" texte={C.PDF.titre} />
            <p>{C.PDF.detail}</p>
            <LienPdf classe="cat-btn2" />
          </div>
        </div>
      </Section>

      <Section id="questions" etiquette="t-faq">
        <Titre niveau={2} large id="t-faq" texte={C.QUESTIONS.titre} />
        <Faq id="faq-catalogue" questions={C.QUESTIONS.liste} jsonLd />
        <p className="cat-intro">{C.QUESTIONS.limites}</p>
      </Section>

      <BandeauNuit titre={C.FIN.titre} appui={`${C.FIN.appui} ${C.FIN.expert}`}>
        <BoutonAppel depuis="catalogue-fin" />
      </BandeauNuit>
      <JsonLd graphe={grapheCatalogue2027()} />
    </CadrePage2027>
  );
}
