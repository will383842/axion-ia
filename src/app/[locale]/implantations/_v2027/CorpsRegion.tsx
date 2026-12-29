/**
 * Page région v2027 (`/fr/implantations/[region]`) : composant SERVEUR. Source : maquette
 * maquette-implantations-region.html (Bretagne) ; harmonie avec le hub et la page département. Les textes locaux
 * viennent de `journee-ia-locale` (déjà testés). Aucun cas client inventé : seuls des exemples de tâches, présentés
 * comme tels. Région d'outre-mer : aucun prix. « Votre ville » : même règle que l'ancienne page
 * (`villesPrincipalesIndexees`), jamais une page non indexée ; la liste complète des communes reste entière (maillage).
 * Fonds : `.im-alt` alterne ivoire et sable sur les sections réellement rendues (feuille `implantations.css`).
 */
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { REGIONS, getRegion } from "@/content/regions";
import { getVillesByRegion } from "@/content/villes";
import { villesPrincipalesIndexees } from "@/content/villes/principales-region";
import { siegeJamaisEnTeteNiSeul } from "@/content/villes/villes-indexees";
import {
  aVille,
  codeDepartement,
  enRegion,
  estOutreMer,
  faqRegion,
  h1Region,
  libelleDepartement,
  paragrapheHeroRegion,
  paragrapheRegion,
} from "@/content/villes/journee-ia-locale";
import { nomDepartementAffiche } from "@/lib/equipe/zone-departement";
import { fmtPopulation } from "@/lib/intl";
import { CollaborateursProches } from "@/components/equipe/CollaborateursProches";
import { DonneesRegionOutreMer } from "@/components/local/DonneesRegionOutreMer";
import { SignaturePageLocale } from "@/components/local/SignaturePageLocale";
import { SourceChiffre } from "@/components/local/SourceChiffre";
import { sourcePopulationRegion } from "@/content/sources-locales";
import { avecEspacesInsecables } from "@/lib/cas-concrets/typographie";

import {
  AppelFinal,
  BandeauPrix,
  Feuille,
  Fil,
  LienFleche,
  LienJourneeIa,
  adresse,
} from "./commun";
import { NB_VILLES_REGION, TACHES_EXEMPLES } from "./contenu-2027";
import { jsonLdRegion } from "./jsonld-2027";
import { CarteLocale, HerosLocal, PlaqueDepartements, avecAccent } from "./PiecesLocales";

export function CorpsRegion2027({ slug }: { slug: string }) {
  const region = getRegion(slug);
  if (!region) return null;
  const outreMer = estOutreMer(region.slug);
  const villes = getVillesByRegion(region.slug);
  const parPopulation = [...villes].sort((a, b) => b.population - a.population);
  const principales = villesPrincipalesIndexees(villes, NB_VILLES_REGION);
  const departements = new Set(villes.map((v) => codeDepartement(v)));
  const parDepartement = new Map<string, typeof villes>();
  for (const v of parPopulation) {
    const code = codeDepartement(v);
    parDepartement.set(code, [...(parDepartement.get(code) ?? []), v]);
  }
  const groupes = [...parDepartement.entries()]
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([code, liste]) => [code, siegeJamaisEnTeteNiSeul(liste, (v) => v.slug)] as const);
  const faq = faqRegion(region).map((f) => ({ q: f.question, r: f.answer }));
  const en = enRegion(region);
  const fil = [
    { nom: "Accueil", href: "/" },
    { nom: "Implantations", href: "/implantations" },
    { nom: region.nameFr, href: `/implantations/${region.slug}` },
  ];
  const noms = parPopulation.slice(0, 3).map((v) => v.nameFr);
  return (
    <CadrePage2027 cle="region">
      <Feuille />
      <JsonLd graphe={jsonLdRegion(region)} />
      <div className="im-pg im-loc">
        <HerosLocal
          fil={<Fil items={fil} />}
          visuel={<PlaqueDepartements codes={region.departements} />}
        >
          <p className="im-chip">{`Implantations · ${region.nameFr}`}</p>
          <Titre niveau={1} id="hero-heading" texte={avecAccent(h1Region(region), en)} />
          <p className="im-appui">{paragrapheHeroRegion(region)}</p>
          <div className="im-actions">
            <BoutonAppel depuis={`region-${region.slug}-haut`} micro />
          </div>
        </HerosLocal>

        <div className="im-alt">
          <Section etiquette="chiffres-titre">
            <Titre
              niveau={2}
              large
              id="chiffres-titre"
              texte={{ avant: "La Journée IA ", accent: en }}
            />
            <div data-en-bref>
              <p className="im-appui">
                {paragrapheRegion(region, {
                  communes: villes.length,
                  departements: departements.size,
                  principales: noms,
                })}
              </p>
            </div>
            <ul className="im-chiffres">
              <li>
                <strong>{region.departements.length}</strong>
                <span>département{region.departements.length > 1 ? "s" : ""}</span>
              </li>
              <li>
                <strong>{fmtPopulation(region.population, "fr")}</strong>
                <span>habitants</span>
              </li>
              {villes.length > 0 ? (
                <li>
                  <strong>{fmtPopulation(villes.length, "fr")}</strong>
                  <span>communes de plus de 5 000 habitants</span>
                </li>
              ) : null}
            </ul>
            <SourceChiffre source={sourcePopulationRegion(region.slug)} className="p27-micro" />
            <LienJourneeIa slug={region.slug} rang={0} />
          </Section>

          {outreMer ? (
            <Section etiquette="local-titre">
              <Titre
                niveau={2}
                large
                id="local-titre"
                texte={{ avant: `Les entreprises ${en}, `, accent: "en chiffres" }}
              />
              <DonneesRegionOutreMer slug={region.slug} classeTexte="im-appui" />
            </Section>
          ) : null}
        </div>

        <CarteLocale
          lieu={en}
          nom={region.nameFr}
          geo={region.geo}
          regionSlug={region.slug}
          genre="region"
        />

        <div className="im-alt">
          {principales.length > 0 ? (
            <Section etiquette="villes-titre">
              <Titre niveau={2} id="villes-titre" texte={{ avant: "Votre ", accent: "ville" }} />
              <ul className="im-villes">
                {principales.map((v) => (
                  <li key={v.slug}>
                    <a
                      href={adresse(`/implantations/${region.slug}/${v.slug}`)}
                      data-cta-tracking="region_ville_principale"
                      data-source-ville={v.slug}
                    >
                      {`La Journée IA ${aVille(v.nameFr)}`}
                      <span>{libelleDepartement(v)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          {groupes.length > 0 ? (
            <Section etiquette="communes-titre">
              <Titre
                niveau={2}
                large
                id="communes-titre"
                texte={{
                  avant: "Toutes les ",
                  accent: "communes",
                  apres: " de plus de 5\u00a0000 habitants",
                }}
              />
              <div className="im-deps" {...(groupes.length === 1 ? { "data-seul": "" } : {})}>
                {groupes.map(([code, liste]) => (
                  <details key={code} className="im-dep">
                    <summary>
                      {libelleDepartement(liste[0]!)}{" "}
                      <span>{`${liste.length} commune${liste.length > 1 ? "s" : ""}`}</span>
                    </summary>
                    <ul className="im-communes">
                      {liste.map((v) => (
                        <li key={v.slug}>
                          <a href={adresse(`/implantations/${region.slug}/${v.slug}`)}>
                            {v.nameFr}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </details>
                ))}
              </div>
            </Section>
          ) : null}

          {/* Chaque département de la région a sa page de collaborateurs, toujours publique (comme l'ancienne page). */}
          <Section etiquette="departements-titre">
            <Titre
              niveau={2}
              large
              id="departements-titre"
              texte={{ avant: "Les collaborateurs, par ", accent: "département" }}
            />
            <ul className="im-plaques">
              {region.departements.map((c) => (
                <li key={c}>
                  <a
                    href={adresse(`/implantations/${region.slug}/departement/${c.toLowerCase()}`)}
                    data-cta-tracking="region_departement"
                  >
                    <i aria-hidden="true">{c}</i>
                    {nomDepartementAffiche(c)}
                  </a>
                </li>
              ))}
            </ul>
          </Section>

          <CollaborateursProches regionSlug={region.slug} />

          <Section etiquette="matin-titre">
            <Titre
              niveau={2}
              id="matin-titre"
              texte={{ avant: "Ce que nous regardons ", accent: "le matin" }}
            />
            <p className="im-appui">
              Quelques exemples. Nous partons de vos tâches, selon votre activité.
            </p>
            <ul className="im-taches">
              {TACHES_EXEMPLES.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </Section>

          <Section etiquette="prix-titre">
            <h2 id="prix-titre" className="im-sr">
              Le prix de la Journée IA {en}
            </h2>
            <BandeauPrix outreMer={outreMer} />
          </Section>

          <Section etiquette="faq-titre">
            <div className="im-faq-g">
              <Titre
                niveau={2}
                id="faq-titre"
                texte={{ avant: "Questions sur la Journée IA ", accent: en }}
              />
              <Faq id="faq-region" questions={avecEspacesInsecables(faq)} />
            </div>
            <LienJourneeIa slug={region.slug} rang={1} />
          </Section>

          <Section etiquette="regions-titre">
            <Titre
              niveau={2}
              id="regions-titre"
              texte={{ avant: "Les autres ", accent: "régions" }}
            />
            <ul className="im-villes" data-regions>
              {REGIONS.filter((x) => x.slug !== region.slug).map((x) => (
                <li key={x.slug}>
                  <a href={adresse(`/implantations/${x.slug}`)}>{x.nameFr}</a>
                </li>
              ))}
            </ul>
            <LienFleche href="/implantations">Toutes les régions</LienFleche>
          </Section>
        </div>

        <Section fond="mocha" etiquette="appel-titre" appelFinal>
          <AppelFinal
            titre={{
              avant: `Une journée chez vous, ${en}\u00a0: `,
              accent: "parlons-en",
              apres: "\u00a0?",
            }}
            depuis={`region-${region.slug}-bas`}
            titreId="appel-titre"
          />
        </Section>
        <SignaturePageLocale className="p27-micro im-signature" />
      </div>
    </CadrePage2027>
  );
}
