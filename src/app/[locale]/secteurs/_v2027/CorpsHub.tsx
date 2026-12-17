/**
 * Hub « L'IA par secteur » v2027 (`/fr/secteurs`) : composant SERVEUR, aucun JavaScript client, aucune lecture en base.
 * Source : maquette 27-secteurs/maquette-secteurs.html. Texte replié au téléphone : clip 1 px, jamais `display:none`.
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { RDV } from "@/components/nav/v2027/nav-registre";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";

import {
  AppelFinal,
  CarteTache,
  Credits,
  Feuille,
  LienFleche,
  MiseAJour,
  Photo,
  adresse,
} from "./commun";
import { HUB, SECTEURS_2027, secteurParSlug } from "./contenu-2027";
import { Fleche, Icone } from "./icones";
import { jsonLdHub } from "./jsonld-2027";

const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Secteurs", href: "/secteurs" },
] as const;

const TEINTES: Readonly<Record<string, string>> = {
  safran2: "tt-safran2",
  safran: "tt-safran",
  peche: "tt-peche",
  mocha: "tt-mocha",
  brique: "tt-brique",
  sable: "tt-sable",
  encre: "tt-encre",
  prune: "tt-prune",
};

export const teinte = (t: string): string => TEINTES[t] ?? "tt-sable";

export function CorpsHub2027() {
  const collage = ["btp_immobilier", "sante_medecine", "commerce_retail"] as const;
  return (
    <CadrePage2027 cle="secteurs">
      <Feuille />
      <div className="sc-pg">
        <Section fond="peche" etiquette="hero-heading">
          <div className="sc-hero">
            <div>
              <FilAriane items={FIL} />
              <Titre niveau={1} id="hero-heading" texte={HUB.h1} />
              <p className="sc-st">{HUB.appui}</p>
              <div className="sc-act">
                <a className="sc-btn-p" href="#secteurs">
                  Voir les {SECTEURS_2027.length} secteurs
                  <Fleche />
                </a>
                <Link
                  href={`/fr${RDV.href}?depuis=secteurs-hub`}
                  prefetch={false}
                  className="sc-lien"
                >
                  {RDV.fr}
                </Link>
              </div>
            </div>
            <div className="sc-collage" aria-hidden="true">
              {collage.map((slug, i) => (
                <figure key={slug} className={`c${i + 1}`}>
                  <Photo slug={slug} taille={640} sizes={i === 1 ? "24vw" : "30vw"} lazy />
                </figure>
              ))}
              <div className="sc-sticker">
                <span>
                  <b>{SECTEURS_2027.length}</b>secteurs
                </span>
              </div>
            </div>
          </div>
        </Section>

        <Section id="secteurs" etiquette="t-sec">
          <Titre
            niveau={2}
            id="t-sec"
            texte={{ avant: "Quel est votre ", accent: "métier", apres: " ?" }}
          />
          <ul className="sc-tiles">
            {SECTEURS_2027.map((s) => (
              <li key={s.slug}>
                <Link
                  className={`sc-t ${teinte(s.teinte)}`}
                  href={adresse(`/secteurs/${s.slug}`)}
                  prefetch={false}
                  aria-label={`L’IA pour ${s.label}`}
                >
                  <span className="ph">
                    <Photo slug={s.slug} taille={640} sizes="(max-width:899px) 50vw, 20vw" lazy />
                  </span>
                  <span className="tx">
                    <span className="pi">
                      <Icone id={s.pic} />
                    </span>
                    <b>{s.label}</b>
                    <span className="ex pc">{s.exemple}</span>
                    <span className="go">
                      <span className="pc">Voir le secteur</span>
                      <Fleche />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="sc-nul" data-en-bref>
            {HUB.enBref}
          </p>
        </Section>

        <Section fond="brique" id="journee" etiquette="t-j">
          <Titre
            niveau={2}
            id="t-j"
            texte={{ avant: "La même journée, ", accent: "votre métier" }}
          />
          <ol className="sc-3">
            {HUB.moments.map((m) => (
              <li key={m.moment}>
                <span className="pp">
                  <Icone id={m.icone} />
                </span>
                <div>
                  <em>{m.moment}</em>
                  <b>{m.titre}</b>
                  <p className="pc">{m.texte}</p>
                </div>
              </li>
            ))}
          </ol>
          <LienFleche href="/journee-ia">Voir la Journée IA</LienFleche>
        </Section>

        <Section fond="sable" id="taches" etiquette="t-t">
          <Titre niveau={2} id="t-t" texte={{ avant: "L’IA prépare, ", accent: "vous validez" }} />
          <ul tabIndex={0} className="sc-tk q4 sc-car" aria-label="Exemples de tâches par secteur">
            {HUB.exemples.map((e) => {
              const s = secteurParSlug(e.slug);
              const t = s?.taches[e.index];
              if (!s || !t) return null;
              return (
                <CarteTache
                  key={s.slug}
                  icone={t.icone}
                  surtitre={s.label}
                  titre={t.titre}
                  avant={t.avant}
                  apres={t.apres}
                  lien={{
                    href: `/secteurs/${s.slug}`,
                    etiquette: `${t.titre} : voir le secteur ${s.label}`,
                  }}
                />
              );
            })}
          </ul>
          <div className="m-v" aria-hidden="true">
            Faites défiler →
          </div>
        </Section>

        <Section fond="mocha" id="faq" etiquette="t-f">
          <Titre niveau={2} id="t-f" texte={{ avant: "Vos ", accent: "questions" }} />
          <div className="sc-faq">
            <Faq id="faq-secteurs" questions={HUB.faq} />
          </div>
          <p className="sc-nul">
            <LienFleche href="/tarifs">Voir les tarifs</LienFleche>
            {" · "}
            <LienFleche href="/faq/secteurs-ia">
              Toutes les questions sur l’IA par secteur
            </LienFleche>
          </p>
          <MiseAJour />
        </Section>

        <AppelFinal depuis="secteurs-hub-final" />
        <Credits secteurs={SECTEURS_2027} />
      </div>
      <JsonLd graphe={jsonLdHub()} />
    </CadrePage2027>
  );
}
