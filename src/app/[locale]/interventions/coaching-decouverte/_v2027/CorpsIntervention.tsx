/**
 * Gabarit commun des pages d'interventions v2027 (découverte, individuel, dirigeants, vision stratégique).
 * Composant SERVEUR, aucun JavaScript client. CSS : `interventions.css` (fichier statique, sous `.p27`).
 * Maquettes : `51-pages-isolees-2/maquette-interventions-*.html`. Aucun prix de coaching : « sur devis » ;
 * le seul montant est celui de la Journée IA, lu dans pricing.ts.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { Maillage2027 } from "@/components/pages-2027/maillage/Maillage2027";
import { getIndexableRegions } from "@/content/regions";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { FaqPliee } from "@/components/pages-2027/offres/PliTel";
import type { ConfigIntervention } from "./config-intervention";
import {
  COMPARER,
  DATE_MAJ_INTERVENTIONS_ISO,
  DATE_MAJ_INTERVENTIONS_LISIBLE,
  FIN_INTERVENTION,
  PRIX_JOURNEE_IA,
} from "./comparer";
import { Fleche, Picto } from "./Pictos";
import { grapheIntervention2027 } from "./jsonld-intervention";

const IMAGES = {
  "carte-coaching-ia": "/refonte/pages/coaching/carte-coaching-ia.svg",
  "carte-audit": "/refonte/pages/audit/carte-audit.svg",
} as const;

/** Remplace `{prix}` par le prix public de la Journée IA (aucun montant écrit dans les textes). */
export const avecPrix = (t: string): string => t.replaceAll("{prix}", PRIX_JOURNEE_IA);

/** Pages d'intervention voisines (liens de l'ancienne page, gardés) ; l'audit en dernier. */
const VOISINES: ReadonlyArray<{ slug: ConfigIntervention["slug"]; href: string; nom: string }> = [
  {
    slug: "coaching-decouverte",
    href: "/fr/interventions/coaching-decouverte",
    nom: "Coaching découverte",
  },
  { slug: "individuel", href: "/fr/interventions/individuel", nom: "Coaching individuel" },
  { slug: "dirigeants", href: "/fr/interventions/dirigeants", nom: "Coaching pour dirigeants" },
  {
    slug: "dirigeant-vision-strategique",
    href: "/fr/interventions/dirigeant-vision-strategique",
    nom: "Vision IA stratégique",
  },
];

export function CorpsIntervention2027({ config: c }: { config: ConfigIntervention }): ReactNode {
  const faq = c.faq.map((x) => ({ q: x.q, r: avecPrix(x.r) }));
  return (
    <CadrePage2027 cle="interventions">
      <FeuillePage2027 cle="interventions" />
      <section className="iv-hero" aria-labelledby="hero-heading">
        <div className="p27-in iv-hero-in">
          <div>
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Coaching IA", href: "/un-a-un" },
                { nom: c.nomFil, href: c.chemin },
              ]}
            />
            <p className="iv-chip">{c.chip}</p>
            <Titre niveau={1} texte={c.h1} id="hero-heading" />
            <p className="iv-appui">{c.appui}</p>
            <details className="iv-bref">
              <summary>En bref</summary>
              <p data-en-bref>{c.enBref}</p>
            </details>
            <ul className="iv-puces">
              <li>{c.puce}</li>
              <li>Partout en France</li>
            </ul>
            <div className="iv-act">
              <BoutonAppel depuis={c.depuis} />
              <Link
                className="iv-btn-s"
                href={`/fr/interventions/demande?objet=${c.objet}`}
                prefetch={false}
              >
                Demander cette journée
              </Link>
            </div>
            <p className="p27-micro">
              Un échange, en visio ou par téléphone, gratuit et sans engagement.
            </p>
          </div>
          <figure className="iv-vis">
            {/* eslint-disable-next-line @next/next/no-img-element -- SVG statique de la maquette, décor */}
            <img
              src={IMAGES[c.image]}
              alt=""
              aria-hidden="true"
              width={480}
              height={320}
              decoding="async"
              fetchPriority="high"
            />
          </figure>
        </div>
      </section>

      <Section id="emporte" etiquette="t-emporte">
        <Titre niveau={2} texte={c.titreEmporte} large id="t-emporte" />
        <ul className="iv-pics">
          {c.emporte.map((e) => (
            <li key={e.titre}>
              <span className="iv-pic">
                <Picto nom={e.icone} />
              </span>
              <div>
                <b>{e.titre}</b>
                <span>{e.texte}</span>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      {c.bloc ? (
        <Section fond="sable" id={c.bloc.id} etiquette="t-bloc">
          <Titre niveau={2} texte={c.bloc.titre} large id="t-bloc" />
          {c.bloc.genre === "formats" ? (
            <ul className="iv-tuiles">
              {c.bloc.tuiles.map((t) => (
                <li key={t.href}>
                  <Link className="iv-tuile" href={t.href} prefetch={false}>
                    <span className="iv-pic">
                      <Picto nom={t.icone} />
                    </span>
                    <span className="iv-tt">
                      <b>{t.titre}</b>
                      <span>{t.texte}</span>
                    </span>
                    <span className="iv-go" aria-hidden="true">
                      <Fleche />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <ol className="iv-tl" aria-label={c.bloc.legende}>
              {c.bloc.etapes.map((e) => (
                <li key={`${e.repere}-${e.titre}`} className={e.pause ? "iv-pause" : undefined}>
                  <span className="iv-h">{e.repere}</span>
                  <b>{e.titre}</b>
                  {e.texte ? <span className="iv-s">{e.texte}</span> : null}
                </li>
              ))}
            </ol>
          )}
        </Section>
      ) : null}

      <Section id="comparer" etiquette="t-comparer">
        <Titre niveau={2} texte={COMPARER.titre} large id="t-comparer" />
        <div className="iv-vs">
          {COMPARER.cases.map((k) => (
            <div key={k.titre} className={k.ici ? "iv-case iv-ici" : "iv-case"}>
              <b>{k.titre}</b>
              <span className="iv-nb">{k.nombre}</span>
              <span className="iv-s">
                {k.texte}
                {"lien" in k ? (
                  <>
                    {" · "}
                    <Link href={k.lien.href} prefetch={false}>
                      {k.lien.libelle}
                    </Link>
                  </>
                ) : null}
              </span>
            </div>
          ))}
        </div>
      </Section>

      <Section fond="sable" id="questions" etiquette="t-faq">
        <Titre niveau={2} texte={{ avant: "Vos ", accent: "questions" }} large id="t-faq" />
        <FaqPliee id={`faq-${c.slug}`} questions={faq} />
        <p className="iv-maj">
          Mis à jour le{" "}
          <time dateTime={DATE_MAJ_INTERVENTIONS_ISO}>{DATE_MAJ_INTERVENTIONS_LISIBLE}</time>
        </p>
      </Section>

      <Maillage2027
        titreLiens="Les autres interventions"
        liens={[
          ...VOISINES.filter((v) => v.slug !== c.slug),
          { href: "/fr/audit", nom: "Commencer par un audit IA" },
        ]}
        regions={getIndexableRegions()}
      />

      <BandeauNuit titre={FIN_INTERVENTION.titre} appui={FIN_INTERVENTION.appui}>
        <BoutonAppel depuis={`${c.depuis}-fin`} />
        <Link href="/fr/contact" prefetch={false}>
          Nous écrire
        </Link>
      </BandeauNuit>
      <JsonLd graphe={grapheIntervention2027(c)} />
    </CadrePage2027>
  );
}
