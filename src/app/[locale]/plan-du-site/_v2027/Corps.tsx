/**
 * Le Plan du site, corps v2027 : composant SERVEUR, aucun JavaScript client. La recherche est un formulaire GET vers
 * `/fr/recherche` (la maquette filtrait en direct avec un script : non repris, 0 Ko de JS ajouté).
 * Rendu seulement si `pageNouvelle("plan-du-site", locale)` (aperçu admin, ou clé à « nouvelle »).
 * CSS : `public/refonte/pages/plan-du-site.css`, fichier statique sous `.p27`.
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import {
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  EN_BREF,
  FIL,
  FIN,
  H1,
  HUBS,
  MACHINE,
  NB_LIENS,
  NB_RUBRIQUES,
  RECHERCHE,
  RUBRIQUES,
  TITRE_PLAN,
} from "./contenu-2027";
import { jsonLdPlan2027 } from "./jsonld-2027";
import { Pic, VisuelArbre } from "./visuels";

/** Rubriques qui ouvrent une nouvelle colonne à l'ordinateur (colonnes équilibrées). */
const RUPTURES = new Set(["Ressources", "Nous joindre"]);

export function CorpsPlan2027() {
  return (
    <CadrePage2027 cle="plan-du-site">
      <FeuillePage2027 cle="plan-du-site" />
      <JsonLd graphe={jsonLdPlan2027()} />

      {/* 1. Héros : titre, phrase citable, recherche, pastilles de rubriques, visuel */}
      <section className="pd-hero" aria-labelledby="hero-heading">
        <div className="p27-in pd-hero-in">
          <div className="pd-tx">
            <FilAriane items={FIL} />
            <Titre niveau={1} id="hero-heading" texte={H1} />
            <p className="pd-intro" data-en-bref>
              {EN_BREF}
            </p>
            <form className="pd-cherche" action={RECHERCHE.action} method="get" role="search">
              <label htmlFor="pd-q">{RECHERCHE.libelle}</label>
              <div className="pd-champ">
                <Pic nom="search" />
                <input
                  id="pd-q"
                  name="q"
                  type="search"
                  placeholder={RECHERCHE.exemple}
                  autoComplete="off"
                  enterKeyHint="search"
                />
                <button type="submit" className="pd-ok">
                  {RECHERCHE.bouton}
                </button>
              </div>
            </form>
            <nav className="pd-sauts" aria-label="Aller à une rubrique">
              {RUBRIQUES.map((r, i) => (
                <a key={r.nom} href={`#rub${i}`}>
                  <Pic nom={r.icone} />
                  {r.nom} <b>{r.liens.length}</b>
                </a>
              ))}
            </nav>
            <p className="pd-chip">
              {NB_RUBRIQUES} rubriques <i>·</i> {NB_LIENS} pages principales
            </p>
          </div>
          <figure className="pd-vis">
            <VisuelArbre />
            <p className="pd-cachet" aria-hidden="true">
              <span>{NB_RUBRIQUES} rubriques</span>
              <small>{NB_LIENS} liens</small>
            </p>
          </figure>
        </div>
      </section>

      {/* 2. Les rubriques : un bloc par rubrique, tous ouverts (<details open>, 0 JavaScript) */}
      <Section id="plan" etiquette="t-plan">
        <Titre niveau={2} id="t-plan" texte={TITRE_PLAN} />
        <div className="pd-plan">
          {RUBRIQUES.map((r, i) => (
            <details
              key={r.nom}
              className={["pd-gr", `pd-g${i}`, RUPTURES.has(r.nom) ? "pd-brk" : ""]
                .join(" ")
                .trim()}
              id={`rub${i}`}
              open
            >
              <summary>
                <Pic nom={r.icone} />
                <h3>{r.nom}</h3>
                <span className="pd-n">
                  {r.liens.length}
                  <span className="pd-sr"> pages</span>
                </span>
              </summary>
              <ul>
                {r.liens.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} prefetch={false}>
                      <span>
                        {l.nom}
                        {l.sous ? <small>{l.sous}</small> : null}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </Section>

      {/* 3. Deux entrées pour les milliers de pages par secteur et par ville */}
      <Section fond="sable" id="hubs" etiquette="t-hubs">
        <div className="pd-hubsg">
          <div className="pd-tete">
            <Titre niveau={2} id="t-hubs" large texte={HUBS.titre} />
            <p className="pd-sous">{HUBS.sous}</p>
          </div>
          <div className="pd-hubs">
            {HUBS.cartes.map((c) => (
              <Link key={c.href} className="pd-hub" href={c.href} prefetch={false}>
                <Pic nom={c.icone} />
                <b>{c.nom}</b>
                <span>{c.texte}</span>
              </Link>
            ))}
          </div>
        </div>
      </Section>

      {/* 4. Pour les machines : le plan XML */}
      <Section fond="peche" id="machines" etiquette="t-mach">
        <div className="pd-machine">
          <Pic nom="list" />
          <div>
            <Titre niveau={2} id="t-mach" texte={MACHINE.titre} />
            <p>{MACHINE.texte}</p>
          </div>
          <a className="pd-ext" href={MACHINE.href}>
            {MACHINE.libelle}
            <Pic nom="ext" />
          </a>
        </div>
      </Section>

      {/* 5. Dernier écran */}
      <Section fond="mocha" id="contact-final" etiquette="t-fin">
        <div className="pd-fin">
          <Titre niveau={2} id="t-fin" large texte={FIN.titre} />
          <p>{FIN.texte}</p>
          <a className="p27-btn" href={FIN.href}>
            {FIN.bouton}
          </a>
          <p className="p27-micro">{FIN.micro}</p>
          <p className="pd-fin-q">
            Une question{"\u202f"}?{" "}
            <Link className="pd-lien" href={FIN.contact.href} prefetch={false}>
              {FIN.contact.libelle}
            </Link>
            .
          </p>
        </div>
      </Section>

      <section className="pd-prod" aria-label="Production de la page">
        <div className="p27-in">
          <p>
            Rédigé par l’équipe Axion-IA.com avec l’aide d’une IA, sous la responsabilité de
            Williams Jullin, fondateur. Mis à jour le{" "}
            <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>.{" "}
            <Link className="pd-lien" href="/fr/equipe/williams" prefetch={false}>
              Qui est derrière
            </Link>
          </p>
        </div>
      </section>
    </CadrePage2027>
  );
}
