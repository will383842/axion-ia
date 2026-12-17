/**
 * Fiche secteur v2027 (`/fr/secteurs/<slug>`) : composant SERVEUR, aucun JavaScript client. Source : maquette
 * maquette-secteur.html (exemple BTP) et fiches/*.html. Le texte « En bref » est VISIBLE partout (norme N12) :
 * plus de repliable au téléphone. Aucun chiffre de la matrice ; cinq tâches variées, jamais le trio.
 */
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import {
  ActionsHeros,
  AppelFinal,
  AutresSecteurs,
  AvantApres,
  BrasDroit,
  CarteTache,
  Credits,
  Feuille,
  Lexique,
  LienFleche,
  MiseAJour,
  OffreJournee,
  Photo,
} from "./commun";
import { SECTEURS_2027, type Secteur2027 } from "./contenu-2027";
import { Icone } from "./icones";
import { jsonLdSecteur } from "./jsonld-2027";

/** Texte citable de la fiche : la phrase d'ancrage du secteur, puis la réponse directe (≤ 40 mots, norme N10). */
export const enBrefSecteur = (s: Secteur2027): string => s.reponse;

export function CorpsSecteur2027({ slug }: { slug: string }) {
  const s = SECTEURS_2027.find((x) => x.slug === slug);
  if (!s) return null;
  const autres = SECTEURS_2027.filter((x) => x.slug !== s.slug);
  const fil = [
    { nom: "Accueil", href: "/" },
    { nom: "Secteurs", href: "/secteurs" },
    { nom: s.label, href: `/secteurs/${s.slug}` },
  ];
  return (
    <CadrePage2027 cle="secteur">
      <Feuille />
      <div className="sc-pg">
        <Section fond="mocha" etiquette="hero-heading">
          <div className="sc-hero sombre">
            <div>
              <FilAriane items={fil} />
              <span className="sc-pastille">
                <span className="pp">
                  <Icone id={s.pic} />
                </span>
                Secteur · {s.label}
              </span>
              <Titre niveau={1} id="hero-heading" texte={s.h1} />
              <p className="sc-bref" data-en-bref>
                {enBrefSecteur(s)}
              </p>
              <ActionsHeros
                depuis={`secteur-${s.slug}`}
                lien={{ href: "#taches", texte: "Voir les tâches ↓" }}
                ancre
              />
            </div>
            <figure className="sc-ph">
              <Photo slug={s.slug} taille={1200} alt={s.alt} priorite />
              <figcaption>
                Photo d’illustration :{" "}
                <a href={s.credit.href} rel="nofollow noopener" target="_blank">
                  {s.credit.nom}, Unsplash
                </a>
              </figcaption>
            </figure>
          </div>
        </Section>

        <Section id="taches" etiquette="t-t">
          <Titre
            niveau={2}
            id="t-t"
            texte={{ avant: "Ce que l’IA prépare chez ", accent: "vous" }}
          />
          <p className="sc-nul">Et tout ce que vous voulez automatiser ou confier à l’IA.</p>
          <ul
            tabIndex={0}
            className="sc-tk q5 sc-car"
            aria-label="Tâches préparées par l’IA pour ce secteur"
          >
            {s.taches.map((t, i) => (
              <CarteTache
                key={t.titre}
                icone={t.icone}
                surtitre="Tâche"
                numero={i + 1}
                titre={t.titre}
                avant={t.avant}
                apres={t.apres}
              />
            ))}
          </ul>
          <div className="m-v" aria-hidden="true">
            Faites défiler →
          </div>
        </Section>

        <Section fond="sable" id="vos-mots" etiquette="t-l">
          <Titre niveau={2} id="t-l" texte={{ avant: "Vos mots, ", accent: "pas du jargon" }} />
          <Lexique mots={s.lexique} />
        </Section>

        <Section id="avant-apres" etiquette="t-ap">
          <Titre
            niveau={2}
            id="t-ap"
            texte={{ avant: "Ce qui change, ", accent: "en un coup d’œil" }}
          />
          <AvantApres avant={s.avant} apres={s.apres} />
        </Section>

        <OffreJournee avecEquipe />
        <BrasDroit />

        <Section fond="mocha" id="faq" etiquette="t-f">
          <Titre niveau={2} id="t-f" texte={{ avant: "Vos ", accent: "questions" }} />
          <div className="sc-faq">
            <Faq id={`faq-${s.slug}`} questions={s.faq.map((x) => ({ q: x.q, r: x.r }))} />
          </div>
        </Section>

        <Section fond="sable" id="autres" etiquette="t-a">
          <Titre niveau={2} id="t-a" texte={{ avant: "Les autres ", accent: "secteurs" }} />
          <AutresSecteurs secteurs={autres} />
          <p className="sc-nul">
            <LienFleche href="/secteurs">Voir les {SECTEURS_2027.length} secteurs</LienFleche>
          </p>
          <MiseAJour />
        </Section>

        <AppelFinal depuis={`secteur-${s.slug}-final`} />
        <Credits secteurs={[s]} />
      </div>
      <JsonLd graphe={jsonLdSecteur(s)} />
    </CadrePage2027>
  );
}
