/**
 * À propos, corps v2027 : composant SERVEUR, aucun JavaScript client (aucun « use client » ici ni en dessous).
 * Rendu seulement si `pageNouvelle("a-propos", locale)` (aperçu admin, ou clé à « nouvelle »).
 *
 * La carte de France est le composant existant du site (`CarteHub`), alimenté par la source unique
 * `lireCarteCollaborateurs()` : membres publiés seulement, jamais un prénom ni une ville écrits ici. Aucun témoignage,
 * logo, avis ni chiffre d'équipe. CSS : `public/refonte/pages/a-propos.css` (statique, sous `.p27`).
 */
import { ArrowRight, Code2, Compass, Handshake, Puzzle, Sparkles } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { CarteHub } from "@/components/equipe/hub-maquette/CarteHub";
import { HubShell } from "@/components/equipe/hub-maquette/HubShell";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { lireCarteCollaborateurs } from "@/lib/equipe/carte-source";

import {
  APPEL_FINAL,
  APPUI,
  CARTE,
  CLE_PAGE,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  DIRIGE,
  EN_BREF,
  EQUIPES,
  FAQ,
  FAQ_LIENS,
  FAQ_TITRE,
  FIL,
  H1,
  METHODE,
  OFFRES,
  REJOINDRE,
  TITRE_EQUIPES,
  TITRE_OFFRES,
  type IconeEquipe,
} from "./contenu-2027";
import { jsonLdAPropos2027 } from "./jsonld-2027";

const BASE = "/refonte/pages/a-propos";

const ICONES: Record<IconeEquipe, ReactNode> = {
  direction: <Compass aria-hidden="true" focusable="false" />,
  "specialiste-ia": <Sparkles aria-hidden="true" focusable="false" />,
  developpeur: <Code2 aria-hidden="true" focusable="false" />,
  collaborateur: <Handshake aria-hidden="true" focusable="false" />,
  partenaire: <Puzzle aria-hidden="true" focusable="false" />,
};

function Fleche() {
  return <ArrowRight className="apr-fl" aria-hidden="true" focusable="false" />;
}

export async function CorpsAPropos2027() {
  const { fiches } = await lireCarteCollaborateurs();
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle={CLE_PAGE} />
      <JsonLd graphe={[...jsonLdAPropos2027()]} />

      {/* 1. Héros : titre, appui, appel, « En bref » ; à droite la chaîne des cinq équipes */}
      <Section etiquette="hero-heading">
        <div className="apr-hero">
          <div className="apr-hero-t">
            <FilAriane items={[...FIL]} />
            <Titre niveau={1} id="hero-heading" large texte={H1} />
            <p className="apr-appui">{APPUI}</p>
            <div className="apr-act">
              <BoutonAppel depuis="a-propos-hero" micro />
            </div>
            <details className="apr-bref">
              <summary>En bref</summary>
              <p data-en-bref>{EN_BREF}</p>
            </details>
          </div>
          <ul className="apr-cinq" aria-hidden="true">
            {EQUIPES.map((e) => (
              <li key={e.icone}>
                <span className="apr-pic">{ICONES[e.icone]}</span>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      {/* 2. Des équipes qui se complètent */}
      <Section fond="mocha" id="equipes" etiquette="t-equipes">
        <Titre niveau={2} id="t-equipes" texte={TITRE_EQUIPES} />
        <ul className="apr-chaine">
          {EQUIPES.map((e) => (
            <li key={e.icone} className="apr-eq">
              <span className="apr-pic">{ICONES[e.icone]}</span>
              <div>
                <h3 className="apr-h3">{e.nom}</h3>
                <p>{e.role}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      {/* 3. La carte de France : le composant du site, les membres publiés seulement */}
      <Section fond="peche" id="carte" etiquette="t-carte">
        <div className="apr-carte-g">
          {fiches.length > 0 ? (
            <div className="apr-carte">
              <HubShell>
                <CarteHub
                  fiches={fiches}
                  taille="moyenne"
                  avecListe={false}
                  jsonLd={false}
                  idListe="carte-a-propos"
                  outreMer={false}
                  appelHref="/fr/appel?depuis=a-propos-carte"
                />
              </HubShell>
            </div>
          ) : null}
          <div className="apr-carte-t">
            <Titre niveau={2} id="t-carte" texte={CARTE.titre} />
            <p className="apr-liens">
              {CARTE.liens.map((l) => (
                <Link key={l.href} className="apr-lien" href={`/fr${l.href}`} prefetch={false}>
                  {l.libelle} <Fleche />
                </Link>
              ))}
            </p>
          </div>
        </div>
      </Section>

      {/* 4. Qui dirige */}
      <Section fond="sable" id="fondateur" etiquette="t-fond">
        <div className="apr-fond">
          <Image
            className="apr-photo"
            src={`${BASE}/williams-jullin-visage-600.webp`}
            width={600}
            height={600}
            sizes="(min-width: 900px) 320px, 78vw"
            alt={DIRIGE.alt}
            loading="lazy"
          />
          <div>
            <Titre niveau={2} id="t-fond" texte={DIRIGE.titre} />
            <p className="apr-nom">{DIRIGE.nom}</p>
            <p>{DIRIGE.role}</p>
            <p className="apr-liens">
              <Link className="apr-lien" href={`/fr${DIRIGE.lien.href}`} prefetch={false}>
                {DIRIGE.lien.libelle} <Fleche />
              </Link>
            </p>
          </div>
        </div>
      </Section>

      {/* 5. L'IA prépare, vous validez */}
      <Section id="methode" etiquette="t-meth">
        <Titre niveau={2} id="t-meth" texte={METHODE.titre} />
        <ol className="apr-schema" aria-label="De votre tâche à votre validation">
          {METHODE.schema.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ol>
        <p className="apr-valide">{METHODE.phrase}</p>
        <ul className="apr-pastilles">
          {METHODE.pastilles.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </Section>

      {/* 6. Ce que nous faisons : six offres, un seul prix (celui de la Journée IA) */}
      <Section fond="sable" id="offres" etiquette="t-off">
        <Titre niveau={2} id="t-off" texte={TITRE_OFFRES} />
        <ul className="apr-offres">
          {OFFRES.map((o) => (
            <li key={o.href}>
              <Link className="apr-of" href={`/fr${o.href}`} prefetch={false}>
                <span className="apr-nm">{o.nom}</span>
                <span className="apr-sh">{o.phrase}</span>
                {o.prix ? <span className="apr-px">{o.prix}</span> : null}
                <span className="apr-dt">{o.detail}</span>
                <span className="apr-go">
                  Découvrir <Fleche />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      {/* 7. Rejoindre */}
      <Section fond="brique" id="rejoindre" etiquette="t-rej">
        <div className="apr-rej">
          <div>
            <Titre niveau={2} id="t-rej" texte={REJOINDRE.titre} />
            <p>{REJOINDRE.appui}</p>
            <ul className="apr-portes">
              {REJOINDRE.portes.map((p) => (
                <li key={p.href}>
                  <Link className="apr-porte" href={`/fr${p.href}`} prefetch={false}>
                    <strong>{p.nom}</strong>
                    <span>{p.phrase}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p>{REJOINDRE.fin}</p>
          </div>
          <div>
            <p className="apr-pas-t">{REJOINDRE.titrePas}</p>
            <ol className="apr-pas">
              {REJOINDRE.pas.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ol>
          </div>
        </div>
      </Section>

      {/* 8. Questions sur Axion-IA.com : texte visible = FAQPage */}
      <Section id="faq" etiquette="t-faq">
        <div className="apr-faq">
          <div className="apr-faq-t">
            <Titre niveau={2} id="t-faq" large texte={FAQ_TITRE} />
            <p className="apr-maj">
              Par l’équipe d’Axion-IA.com. Mise à jour le{" "}
              <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>.
            </p>
          </div>
          <div>
            <Faq id="faq-a-propos" questions={FAQ} />
            <p className="apr-liens">
              {FAQ_LIENS.map((l) => (
                <Link key={l.href} className="apr-lien" href={`/fr${l.href}`} prefetch={false}>
                  {l.libelle}
                </Link>
              ))}
            </p>
          </div>
        </div>
      </Section>

      {/* 9. Appel final */}
      <Section fond="mocha" id="appel-final" etiquette="t-final">
        <Titre niveau={2} id="t-final" texte={APPEL_FINAL.titre} />
        <div className="apr-fin-act">
          <BoutonAppel depuis="a-propos-fin" />
          <Link className="apr-lien" href={`/fr${APPEL_FINAL.ecrire.href}`} prefetch={false}>
            {APPEL_FINAL.ecrire.libelle}
          </Link>
        </div>
        <ul className="apr-pastilles">
          {APPEL_FINAL.pastilles.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </Section>
    </CadrePage2027>
  );
}
