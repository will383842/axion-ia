/**
 * Hub « La Journée IA partout en France » v2027 (`/fr/implantations`) : composant SERVEUR, aucun JavaScript client.
 * Source : maquette 37-implantations/maquette-implantations-hub.html. Une seule carte de France : `CarteHub`
 * (composant existant, non modifié), sans liste ni JSON-LD propres. Régions d'outre-mer : pages inchangées, non
 * citées sur le hub (décision proposée au pilote, voir PR). Grenoble : jamais citée (hors maillage).
 */
import Link from "next/link";

import { CarteHub } from "@/components/equipe/hub-maquette/CarteHub";
import { HubShell } from "@/components/equipe/hub-maquette/HubShell";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { REGIONS } from "@/content/regions";
import { getIndexableVillesCore } from "@/content/villes/core";
import { estCitableDansLeMaillage } from "@/content/villes/villes-indexees";
import { aVille, estOutreMer } from "@/content/villes/journee-ia-locale";
import { lireCarteCollaborateurs } from "@/lib/equipe/carte-source";
import { fmtPopulation } from "@/lib/intl";

import { AppelFinal, BandeauPrix, Feuille, Fil, LienFleche, Moments, adresse } from "./commun";
import { ENSUITE, FAQ_HUB, HUB, MOMENTS, NB_VILLES_HUB } from "./contenu-2027";
import { jsonLdHub } from "./jsonld-2027";

const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Implantations", href: "/implantations" },
] as const;

export async function CorpsHub2027() {
  const { fiches } = await lireCarteCollaborateurs();
  const regions = REGIONS.filter((r) => !estOutreMer(r.slug));
  const villes = [...getIndexableVillesCore()]
    .filter((v) => estCitableDansLeMaillage(v.slug))
    .sort((a, b) => b.population - a.population)
    .slice(0, NB_VILLES_HUB);
  return (
    <CadrePage2027 cle="implantations">
      <Feuille />
      <JsonLd graphe={jsonLdHub(regions)} />
      <div className="im-pg">
        <Section fond="peche" etiquette="hero-heading">
          <Fil items={FIL} />
          <p className="im-chip">{HUB.entree}</p>
          <Titre niveau={1} id="hero-heading" texte={HUB.h1} />
          <p className="im-appui">{HUB.appui}</p>
          <div className="im-actions">
            <BoutonAppel depuis="implantations-haut" micro />
            <a className="im-lien" href="#regions">
              Choisir ma région
            </a>
          </div>
        </Section>

        {fiches.length > 0 ? (
          <Section etiquette="carte-titre">
            <h2 id="carte-titre" className="im-sr">
              La carte de France
            </h2>
            <div className="im-carte">
              <HubShell>
                <CarteHub
                  fiches={fiches}
                  taille="moyenne"
                  avecListe={false}
                  jsonLd={false}
                  idListe="carte-implantations"
                  outreMer={false}
                  appelHref="/fr/appel?depuis=implantations-carte"
                />
              </HubShell>
            </div>
          </Section>
        ) : null}

        <Section fond="sable" etiquette="journee-titre">
          <Titre niveau={2} id="journee-titre" texte={HUB.h2Journee} />
          <div data-en-bref>
            <p className="im-appui">{HUB.enBref}</p>
          </div>
          <Moments moments={MOMENTS} />
          <p className="im-appui">{ENSUITE}</p>
          <LienFleche href="/journee-ia">Voir le déroulé complet</LienFleche>
        </Section>

        <Section id="regions" etiquette="regions-titre">
          <Titre niveau={2} id="regions-titre" texte={HUB.h2Region} />
          <p className="im-appui">{HUB.appuiRegion}</p>
          <ul className="im-regions">
            {regions.map((r) => (
              <li key={r.slug}>
                <Link href={adresse(`/implantations/${r.slug}`)} prefetch={false}>
                  <strong>{r.nameFr}</strong>
                  <span>
                    {r.departements.length} département{r.departements.length > 1 ? "s" : ""} ·{" "}
                    {fmtPopulation(r.population, "fr")} hab.
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>

        {villes.length > 0 ? (
          <Section fond="sable" etiquette="villes-titre">
            <Titre niveau={2} id="villes-titre" texte={HUB.h2Ville} />
            <ul className="im-villes">
              {villes.map((v) => (
                <li key={v.slug}>
                  <Link
                    href={adresse(`/implantations/${v.region}/${v.slug}`)}
                    prefetch={false}
                    aria-label={`La Journée IA ${aVille(v.nameFr)}`}
                  >
                    {v.nameFr}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="im-appui">
              {HUB.communeAbsente} <a href="#regions">{HUB.lienRegions}</a>
            </p>
          </Section>
        ) : null}

        <Section etiquette="prix-titre">
          <h2 id="prix-titre" className="im-sr">
            Le prix de la Journée IA
          </h2>
          <BandeauPrix outreMer={false} />
        </Section>

        <Section fond="sable" etiquette="faq-titre">
          <Titre niveau={2} id="faq-titre" texte={HUB.h2Faq} />
          <Faq id="faq-hub" questions={FAQ_HUB} />
        </Section>

        <Section fond="mocha" etiquette="appel-titre">
          <AppelFinal titre={HUB.appelTitre} depuis="implantations-bas" titreId="appel-titre" />
        </Section>
      </div>
    </CadrePage2027>
  );
}
