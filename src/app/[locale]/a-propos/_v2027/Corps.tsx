/**
 * À propos, corps v2027 : composant SERVEUR, aucun JavaScript client (aucun « use client » ici ni en dessous).
 * Rendu seulement si `pageNouvelle("a-propos", locale)` (aperçu admin, ou clé à « nouvelle »).
 *
 * La carte de France est la carte partagée `CarteFranceUnique`, alimenté par la source unique
 * `lireCarteCollaborateurs()` : membres publiés seulement, jamais un prénom ni une ville écrits ici. Aucun témoignage,
 * logo, avis ni chiffre d'équipe. CSS : `public/refonte/pages/a-propos.css` (statique, sous `.p27`).
 */
import {
  AppWindow,
  ArrowRight,
  Briefcase,
  ChartColumn,
  Check,
  FileText,
  House,
  MapPin,
  MessagesSquare,
  Search,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  Workflow,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { CarteFranceUnique } from "@/components/carte-france/CarteFranceUnique";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FaqRetrouvee } from "@/components/pages-2027/socle/FaqRetrouvee";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { lireCarteCollaborateurs } from "@/lib/equipe/carte-source";
import { lireMiniFichesCarte } from "@/lib/equipe/mini-fiche-carte";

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
  VISUEL_HERO_ALT,
  type IconeEquipe,
} from "./contenu-2027";
import { FAQ_RETROUVEE_A_PROPOS, SUJET_FAQ_RETROUVEE_A_PROPOS } from "./faq-retrouvee-2027";
import { jsonLdAPropos2027 } from "./jsonld-2027";

const BASE = "/refonte/pages/a-propos";

/** Les cinq formes des équipes (maquette 23) : cercle, carré, triangle, losange, hexagone ; couleurs = jetons du site. */
function Forme({ children, nom }: { children: ReactNode; nom: string }) {
  return (
    <svg
      className={`apr-forme apr-forme--${nom}`}
      viewBox="0 0 12 12"
      aria-hidden="true"
      focusable="false"
      overflow="visible"
    >
      <g strokeWidth="1.2" strokeLinejoin="round">
        {children}
      </g>
    </svg>
  );
}

const ICONES: Record<IconeEquipe, ReactNode> = {
  direction: (
    <Forme nom="cercle">
      <circle cx="6" cy="6" r="5.4" />
    </Forme>
  ),
  "specialiste-ia": (
    <Forme nom="carre">
      <rect x="0.5" y="0.5" width="11" height="11" rx="1.5" />
    </Forme>
  ),
  developpeur: (
    <Forme nom="triangle">
      <polygon points="6,0.5 11.5,11 0.5,11" />
    </Forme>
  ),
  collaborateur: (
    <Forme nom="losange">
      <polygon points="6,0 12,6 6,12 0,6" />
    </Forme>
  ),
  partenaire: (
    <Forme nom="hexagone">
      <polygon points="3,0.8 9,0.8 12,6 9,11.2 3,11.2 0,6" />
    </Forme>
  ),
};

/* Pictogrammes décoratifs (maquette 23), dans l'ordre des listes de `contenu-2027.ts` ; rendus côté serveur. */
const ICONES_OFFRES = [House, Search, Users, Workflow, MessagesSquare, AppWindow] as const;
const ICONES_SCHEMA = [FileText, Sparkles, Check] as const;
const ICONES_PASTILLES = [MapPin, ChartColumn, ShieldCheck] as const;
const ICONES_PORTES = [UserPlus, Briefcase] as const;

function Fleche() {
  return <ArrowRight className="apr-fl" aria-hidden="true" focusable="false" />;
}

export async function CorpsAPropos2027() {
  const { fiches } = await lireCarteCollaborateurs();
  const miniFiches = await lireMiniFichesCarte();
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
          {/* Maquette 23 : Axion-IA.com au centre de ses cinq équipes (pastilles de formes, pas d'icônes). */}
          <img
            className="apr-vis"
            src={`${BASE}/visuels/hero-equipes.svg`}
            width={560}
            height={440}
            alt={VISUEL_HERO_ALT}
            decoding="async"
          />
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
          <div className="apr-carte">
            {fiches.length > 0 ? (
              <CarteFranceUnique usage="collaborateurs" fiches={fiches} miniFiches={miniFiches} />
            ) : (
              <CarteFranceUnique usage="reference" />
            )}
          </div>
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
            <p className="apr-role">{DIRIGE.role}</p>
            <p className="apr-liens">
              <Link className="apr-lien" href={`/fr${DIRIGE.lien.href}`} prefetch={false}>
                {DIRIGE.lien.libelle} <Fleche />
              </Link>
            </p>
          </div>
        </div>
      </Section>

      {/* 5. La méthode : l'IA prépare le travail, vous le validez */}
      <Section id="methode" etiquette="t-meth">
        <Titre niveau={2} id="t-meth" texte={METHODE.titre} />
        <ol className="apr-schema" aria-label="De votre tâche à votre validation">
          {METHODE.schema.map((e, i) => {
            const Icone = ICONES_SCHEMA[i] ?? Check;
            return (
              <li key={e}>
                <span className="apr-sc-ic">
                  <Icone aria-hidden="true" focusable="false" />
                </span>
                {e}
              </li>
            );
          })}
        </ol>
        <p className="apr-valide">{METHODE.phrase}</p>
        <ul className="apr-pastilles">
          {METHODE.pastilles.map((p, i) => {
            const Icone = ICONES_PASTILLES[i] ?? Check;
            return (
              <li key={p}>
                <Icone aria-hidden="true" focusable="false" />
                {p}
              </li>
            );
          })}
        </ul>
      </Section>

      {/* 6. Ce que nous faisons : six offres, un seul prix (celui de la Journée IA) */}
      <Section fond="sable" id="offres" etiquette="t-off">
        <Titre niveau={2} id="t-off" texte={TITRE_OFFRES} />
        <ul className="apr-offres">
          {OFFRES.map((o, i) => {
            const Icone = ICONES_OFFRES[i] ?? House;
            return (
              <li key={o.href}>
                <Link className="apr-of" href={`/fr${o.href}`} prefetch={false}>
                  <span className="apr-of-ic">
                    <Icone aria-hidden="true" focusable="false" />
                  </span>
                  <span className="apr-nm">{o.nom}</span>
                  <span className="apr-sh">{o.phrase}</span>
                  {o.prix ? <span className="apr-px">{o.prix}</span> : null}
                  <span className="apr-dt">{o.detail}</span>
                  <span className="apr-go">
                    Découvrir <Fleche />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Section>

      {/* 7. Rejoindre */}
      <Section fond="brique" id="rejoindre" etiquette="t-rej">
        <div className="apr-rej">
          <div>
            <Titre niveau={2} id="t-rej" texte={REJOINDRE.titre} />
            <p className="apr-rej-appui">{REJOINDRE.appui}</p>
            <ul className="apr-portes">
              {REJOINDRE.portes.map((p, i) => {
                const Icone = ICONES_PORTES[i] ?? UserPlus;
                return (
                  <li key={p.href}>
                    <Link className="apr-porte" href={`/fr${p.href}`} prefetch={false}>
                      <span className="apr-porte-ic">
                        <Icone aria-hidden="true" focusable="false" />
                      </span>
                      <span className="apr-porte-t">
                        <strong>{p.nom}</strong>
                        <span>{p.phrase}</span>
                      </span>
                      <Fleche />
                    </Link>
                  </li>
                );
              })}
            </ul>
            <p className="apr-rej-fin">{REJOINDRE.fin}</p>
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
            <Faq id="faq-a-propos" questions={FAQ} enPlus={FAQ_RETROUVEE_A_PROPOS} />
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

      {/* 9. Appel final : bandeau de nuit commun, copie de la maquette 23 */}
      <BandeauNuit titre={APPEL_FINAL.titre}>
        <BoutonAppel depuis="a-propos-fin" />
        <Link className="apr-lien" href={`/fr${APPEL_FINAL.ecrire.href}`} prefetch={false}>
          {APPEL_FINAL.ecrire.libelle}
        </Link>
        <ul className="apr-pastilles apr-pastilles--nuit">
          {APPEL_FINAL.pastilles.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </BandeauNuit>
      <FaqRetrouvee sujet={SUJET_FAQ_RETROUVEE_A_PROPOS} questions={FAQ_RETROUVEE_A_PROPOS} />
    </CadrePage2027>
  );
}
