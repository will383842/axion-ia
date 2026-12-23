/**
 * Page région v2027 (`/fr/implantations/[region]`) : composant SERVEUR, aucun JavaScript client, aucune carte
 * (la carte unique est celle du hub). Source : maquette maquette-implantations-region.html (Bretagne). Les textes
 * locaux viennent de `journee-ia-locale` (déjà testés). Aucun cas client inventé : seuls des exemples de tâches,
 * présentés comme tels. Région d'outre-mer : aucun prix. Aucune ville non citable (Grenoble) dans les listes
 * principales ; la liste complète des communes de la région reste entière (maillage).
 */
import Link from "next/link";

import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { getRegion } from "@/content/regions";
import { getVillesByRegion } from "@/content/villes";
import { estCitableDansLeMaillage } from "@/content/villes/villes-indexees";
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
import { fmtPopulation } from "@/lib/intl";
import { DonneesRegionOutreMer } from "@/components/local/DonneesRegionOutreMer";
import { SignaturePageLocale } from "@/components/local/SignaturePageLocale";
import { SourceChiffre } from "@/components/local/SourceChiffre";
import { sourcePopulationRegion } from "@/content/sources-locales";

import { AppelFinal, BandeauPrix, Feuille, Fil, LienFleche, adresse } from "./commun";
import { NB_VILLES_REGION, TACHES_EXEMPLES } from "./contenu-2027";
import { jsonLdRegion } from "./jsonld-2027";

export function CorpsRegion2027({ slug }: { slug: string }) {
  const region = getRegion(slug);
  if (!region) return null;
  const outreMer = estOutreMer(region.slug);
  const villes = getVillesByRegion(region.slug);
  const parPopulation = [...villes].sort((a, b) => b.population - a.population);
  const principales = parPopulation
    .filter((v) => estCitableDansLeMaillage(v.slug))
    .slice(0, NB_VILLES_REGION);
  const departements = new Set(villes.map((v) => codeDepartement(v)));
  const parDepartement = new Map<string, typeof villes>();
  for (const v of parPopulation) {
    const code = codeDepartement(v);
    parDepartement.set(code, [...(parDepartement.get(code) ?? []), v]);
  }
  const groupes = [...parDepartement.entries()].sort(([a], [b]) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );
  const faq = faqRegion(region).map((f) => ({ q: f.question, r: f.answer }));
  const en = enRegion(region);
  const fil = [
    { nom: "Accueil", href: "/" },
    { nom: "Implantations", href: "/implantations" },
    { nom: region.nameFr, href: `/implantations/${region.slug}` },
  ];
  const noms = principales.slice(0, 3).map((v) => v.nameFr);
  return (
    <CadrePage2027 cle="region">
      <Feuille />
      <JsonLd graphe={jsonLdRegion(region)} />
      <div className="im-pg">
        <Section fond="peche" etiquette="hero-heading">
          <Fil items={fil} />
          <p className="im-chip">{`Implantations · ${region.nameFr}`}</p>
          <Titre niveau={1} id="hero-heading" texte={h1Region(region)} />
          <p className="im-appui">{paragrapheHeroRegion(region)}</p>
          <div className="im-actions">
            <BoutonAppel depuis={`region-${region.slug}-haut`} micro />
          </div>
        </Section>

        <Section etiquette="chiffres-titre">
          <h2 id="chiffres-titre" className="im-h2">{`La Journée IA ${en}`}</h2>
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
          <LienFleche href="/journee-ia">Voir le déroulé complet de la Journée IA</LienFleche>
        </Section>

        {outreMer ? (
          <Section fond="sable" etiquette="local-titre">
            <h2 id="local-titre" className="im-h2">{`Les entreprises ${en}, en chiffres`}</h2>
            <DonneesRegionOutreMer slug={region.slug} classeTexte="im-appui" />
          </Section>
        ) : null}

        {principales.length > 0 ? (
          <Section fond="sable" etiquette="villes-titre">
            <Titre niveau={2} id="villes-titre" texte="Votre ville" />
            <ul className="im-villes">
              {principales.map((v) => (
                <li key={v.slug}>
                  <Link
                    href={adresse(`/implantations/${region.slug}/${v.slug}`)}
                    prefetch={false}
                    aria-label={`La Journée IA ${aVille(v.nameFr)}`}
                  >
                    {v.nameFr}
                    <span>{libelleDepartement(v)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {groupes.length > 0 ? (
          <Section etiquette="communes-titre">
            <Titre
              niveau={2}
              id="communes-titre"
              texte="Toutes les communes de plus de 5 000 habitants"
            />
            {groupes.map(([code, liste]) => (
              <details key={code} className="im-dep">
                <summary>{libelleDepartement(liste[0]!)}</summary>
                <ul className="im-communes">
                  {liste.map((v) => (
                    <li key={v.slug}>
                      <Link
                        href={adresse(`/implantations/${region.slug}/${v.slug}`)}
                        prefetch={false}
                      >
                        {v.nameFr}
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </Section>
        ) : null}

        <Section fond="sable" etiquette="matin-titre">
          <Titre niveau={2} id="matin-titre" texte="Ce que nous regardons le matin" />
          <p className="im-appui">
            Exemples de tâches, selon votre activité. La vôtre est la vôtre.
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

        <Section fond="sable" etiquette="faq-titre">
          <Titre niveau={2} id="faq-titre" texte={`Questions sur la Journée IA ${en}`} />
          <Faq id="faq-region" questions={faq} />
        </Section>

        <Section etiquette="regions-titre">
          <h2 id="regions-titre" className="im-h2">
            Les autres régions
          </h2>
          <LienFleche href="/implantations">Toutes les régions</LienFleche>
        </Section>

        <Section fond="mocha" etiquette="appel-titre">
          <AppelFinal
            titre={`Une journée chez vous, ${en} : parlons-en ?`}
            depuis={`region-${region.slug}-bas`}
            titreId="appel-titre"
          />
        </Section>
        <SignaturePageLocale className="p27-micro" />
      </div>
    </CadrePage2027>
  );
}
