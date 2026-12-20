/**
 * Fiche secteur v2027 (`/fr/secteurs/<slug>`) : composant SERVEUR, aucun composant client. Source : maquette
 * maquette-secteur.html (exemple BTP) et fiches/*.html. Le texte « En bref » est VISIBLE partout (norme N12).
 * Aucun chiffre de la matrice ; cinq tâches variées, jamais le trio.
 */
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";

import {
  AppelFinal,
  AutresSecteurs,
  AvantApres,
  Bande,
  BarreCollee,
  BoutonAppel,
  BrasDroit,
  CarteTache,
  Credits,
  FaqSc,
  Feuille,
  Fil,
  H2,
  Lexique,
  LienFl,
  MiseAJour,
  Micro,
  OffreJournee,
  Photo,
  ScriptSecteurs,
  TEINTES_CARTES,
  Typo,
} from "./commun";
import { SECTEURS_2027, type Secteur2027 } from "./contenu-2027";
import { Fleche, Icone } from "./icones";
import { jsonLdSecteur } from "./jsonld-2027";

/** Titre « Le vocabulaire du BTP, tel quel » (maquette-secteur.html) : article et nom court de chaque métier. */
const VOCABULAIRE: Readonly<Record<string, readonly [string, string]>> = {
  comptabilite_finance: ["de la ", "comptabilité"],
  btp_immobilier: ["du ", "BTP"],
  restauration_hotellerie: ["de la ", "restauration"],
  sante_medecine: ["de la ", "santé"],
  juridique: ["du ", "droit"],
  commerce_retail: ["du ", "commerce"],
  industrie_logistique: ["de l’", "industrie"],
  artisanat_services: ["de l’", "artisanat"],
  rh_recrutement: ["des ", "RH"],
  collectivites_public: ["des ", "collectivités"],
};

/** Texte citable de la fiche : « En bref » du secteur (30 à 45 mots, cite la marque). */
export const enBrefSecteur = (s: Secteur2027): string => s.bref;

export function CorpsSecteur2027({ slug }: { slug: string }) {
  const s = SECTEURS_2027.find((x) => x.slug === slug);
  if (!s) return null;
  const autres = SECTEURS_2027.filter((x) => x.slug !== s.slug);
  const fil = [
    { nom: "Accueil", href: "/" },
    { nom: "Secteurs", href: "/secteurs" },
    { nom: s.label, href: `/secteurs/${s.slug}` },
  ];
  const vocab = VOCABULAIRE[s.slug] ?? ["de votre ", "métier"];
  return (
    <CadrePage2027 cle="secteur">
      <Feuille />
      <div className="sc-pg">
        <Bande fond="mocha" extra="sc-hero sombre" etiquette="hero-heading">
          <div>
            <Fil items={fil} />
            <span className="sc-pastille">
              <span className="pp">
                <Icone id={s.pic} />
              </span>
              Secteur · <Typo t={s.label} />
            </span>
            <h1 className="sc-h1 long" id="hero-heading">
              <Typo t={s.h1} />
            </h1>
            <div className="sc-bref">
              <p data-en-bref>
                <Typo t={enBrefSecteur(s)} />
              </p>
            </div>
            <div className="sc-act">
              <BoutonAppel depuis={`secteur-${s.slug}`} />
              <LienFl href="#taches" ancre>
                Voir les tâches ↓
              </LienFl>
            </div>
            <Micro />
          </div>
          <figure className="sc-ph">
            <Photo
              slug={s.slug}
              taille={1200}
              alt={s.alt}
              sizes="(max-width:899px) 100vw, 560px"
              priorite
            />
            <figcaption>
              Photo d’illustration :{" "}
              <a href={s.credit.url} rel="nofollow noopener" target="_blank">
                {s.credit.nom}, Unsplash
              </a>
            </figcaption>
          </figure>
        </Bande>

        <Bande id="taches" etiquette="t-t">
          <H2
            id="t-t"
            titre={{ avant: "Ce que vous ne refaites plus ", accent: "de zéro", apres: "" }}
          />
          <ul className="sc-tk q5 sc-car" aria-label="Tâches préparées par l’IA pour ce secteur">
            {s.taches.map((t, i) => (
              <CarteTache
                key={t.titre}
                icone={t.icone}
                titre={t.titre}
                avant={t.avant}
                apres={t.apres}
                numero={i + 1}
                teinte={TEINTES_CARTES[i % 5]!}
              />
            ))}
          </ul>
          <div className="m-v" aria-hidden="true">
            Faites défiler →
          </div>
        </Bande>

        <Bande fond="sable" id="avant-apres" etiquette="t-ap">
          <H2 id="t-ap" titre={s.titreAvantApres} />
          <AvantApres avant={s.avant} apres={s.apres} />
        </Bande>

        <Bande extra="sc-2c" id="vos-mots" etiquette="t-l">
          <H2
            id="t-l"
            titre={{ avant: `Le vocabulaire ${vocab[0]}`, accent: vocab[1], apres: ", tel quel" }}
          />
          <Lexique mots={s.lexique} />
        </Bande>

        <OffreJournee />
        <BrasDroit />

        <Bande fond="mocha" extra="sc-2c" id="faq" etiquette="t-f">
          <H2 id="t-f" titre={s.titreFaq} />
          <FaqSc questions={s.faq} />
        </Bande>

        <Bande fond="sable" extra="serre sc-2c" id="autres" etiquette="t-a">
          <H2 id="t-a" titre={{ avant: "L’IA dans les autres ", accent: "secteurs", apres: "" }} />
          <div className="sc-r">
            <AutresSecteurs secteurs={autres} />
            <p className="sc-nul">
              <LienFl href="/secteurs">
                Voir les {SECTEURS_2027.length} secteurs <Fleche />
              </LienFl>
            </p>
            <MiseAJour />
            <Credits secteurs={[s]} />
          </div>
        </Bande>

        <AppelFinal depuis={`secteur-${s.slug}-final`} />
        <BarreCollee depuis={`secteur-${s.slug}-collee`} />
      </div>
      <JsonLd graphe={jsonLdSecteur(s)} />
      <ScriptSecteurs />
    </CadrePage2027>
  );
}
