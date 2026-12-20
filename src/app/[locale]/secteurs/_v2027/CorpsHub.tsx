/**
 * Hub « L'IA par secteur » v2027 (`/fr/secteurs`) : composant SERVEUR, aucun composant client, aucune lecture en
 * base. Source : maquette 27-secteurs/maquette-secteurs.html. Texte secondaire replié au téléphone par
 * `details[data-m]` (script de la famille), jamais masqué en CSS.
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";

import {
  AppelFinal,
  Bande,
  BarreCollee,
  BoutonAppel,
  CarteTache,
  Credits,
  FaqSc,
  Feuille,
  Fil,
  H2,
  LienFl,
  MiseAJour,
  Micro,
  Photo,
  ScriptSecteurs,
  TEINTES_CARTES,
  Typo,
  adresse,
} from "./commun";
import { HUB, SECTEURS_2027, secteurParSlug } from "./contenu-2027";
import { Fleche, Icone } from "./icones";
import { jsonLdHub } from "./jsonld-2027";

const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Secteurs", href: "/secteurs" },
] as const;

export const teinte = (t: string): string => `tt-${t}`;

export function CorpsHub2027() {
  const collage = ["btp_immobilier", "sante_medecine", "commerce_retail"] as const;
  return (
    <CadrePage2027 cle="secteurs">
      <Feuille />
      <div className="sc-pg">
        <Bande fond="peche" extra="sc-hero" etiquette="hero-heading">
          <div>
            <Fil items={FIL} />
            <h1 className="sc-h1" id="hero-heading">
              <Typo t={HUB.h1.avant} />
              <em className="acc">{HUB.h1.accent}</em>
            </h1>
            <p className="sc-bref sc-bh" data-en-bref>
              <Typo t={HUB.enBref} />
            </p>
            <div className="sc-act">
              <BoutonAppel depuis="secteurs-hub" />
              <LienFl href="#secteurs" ancre>
                Voir les {SECTEURS_2027.length} secteurs ↓
              </LienFl>
            </div>
            <Micro />
          </div>
          <div className="sc-collage" aria-hidden="true">
            {collage.map((slug, i) => (
              <figure key={slug} className={`c${i + 1}`}>
                <Photo
                  slug={slug}
                  taille={640}
                  sizes={i === 1 ? "24vw" : "30vw"}
                  priorite={i === 0}
                />
              </figure>
            ))}
            <div className="sc-sticker">
              <span>
                <b>{SECTEURS_2027.length}</b>secteurs
              </span>
            </div>
          </div>
        </Bande>

        <Bande id="secteurs" etiquette="t-sec">
          <H2 id="t-sec" titre={HUB.titreSecteurs} />
          <ul className="sc-tiles">
            {SECTEURS_2027.map((s) => (
              <li key={s.slug}>
                <Link
                  className={`sc-t ${teinte(s.teinte)}`}
                  href={adresse(`/secteurs/${s.slug}`)}
                  prefetch={false}
                  aria-label={`Secteur ${s.mid}`}
                >
                  <span className="ph">
                    <Photo
                      slug={s.slug}
                      taille={640}
                      sizes="(max-width:379px) 92vw, (max-width:899px) 50vw, 20vw"
                    />
                  </span>
                  <span className="tx">
                    <span className="pi">
                      <Icone id={s.pic} />
                    </span>
                    <b>
                      <Typo t={s.label} />
                    </b>
                    <span className="ex">
                      <Typo t={s.exemple} />
                    </span>
                    <span className="go" aria-hidden="true">
                      <span className="lab" data-l="Voir le secteur"></span> <Fleche />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Bande>

        <Bande fond="brique" id="journee" etiquette="t-j">
          <H2 id="t-j" titre={HUB.titreJournee} />
          <ol className="sc-3">
            {HUB.moments.map((m) => (
              <li key={m.moment}>
                <span className="pp">
                  <Icone id={m.icone} />
                </span>
                <div className="tx">
                  <em>
                    <Typo t={m.moment} />
                  </em>
                  <p>
                    <Typo t={m.texte} />
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <Link href={adresse("/journee-ia")} prefetch={false} className="sc-lien-b">
            Voir la Journée IA <Fleche />
          </Link>
        </Bande>

        <Bande fond="sable" id="taches" etiquette="t-t">
          <H2 id="t-t" titre={HUB.titreTaches} />
          <ul className="sc-tk q4 sc-car" aria-label="Exemples de tâches par secteur">
            {HUB.exemples.map((e, i) => {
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
                  teinte={TEINTES_CARTES[i % 5]!}
                />
              );
            })}
          </ul>
          <div className="m-v" aria-hidden="true">
            Faites défiler →
          </div>
        </Bande>

        <Bande fond="peche" extra="sc-2c" id="faq" etiquette="t-f">
          <H2 id="t-f" titre={HUB.titreFaq} />
          <FaqSc
            questions={HUB.faq}
            pied={
              <>
                <p className="sc-liens-faq">
                  <Link href={adresse("/faq/secteurs-ia")} prefetch={false}>
                    Toutes les questions sur l’IA par secteur <Fleche />
                  </Link>
                </p>
                <MiseAJour avecStatut />
                <Credits secteurs={SECTEURS_2027} />
              </>
            }
          />
        </Bande>

        <AppelFinal depuis="secteurs-hub-final" />
        <BarreCollee depuis="secteurs-hub-collee" />
      </div>
      <JsonLd graphe={jsonLdHub()} />
      <ScriptSecteurs />
    </CadrePage2027>
  );
}
