/**
 * Fiches locales des villes (lot 1) : garde-fous du PLAN-VILLES §3.1.
 *
 *   - chaque source appartient à une liste blanche de domaines officiels ;
 *   - date de consultation au 2026-11-01 ou après ;
 *   - catégories d'institutions fermées (aucune entreprise privée) ;
 *   - aucun chiffre orphelin dans la prose et la FAQ ;
 *   - aucun mot interdit ; 3 questions locales de 40 à 80 mots ;
 *   - ressemblance entre deux fiches : moins de 30 % de suites de 6 mots communes.
 */

import { describe, expect, it } from "vitest";

import { FICHES_LOCALES } from "@/content/villes/fiches-locales";
import { FICHES_EN_ATTENTE } from "@/content/villes/fiches-locales/en-attente";
import type { FicheLocale } from "@/content/villes/fiches-locales/types";
import { VILLES_CORE } from "@/content/villes/core";

const FICHES = Object.values(FICHES_LOCALES);

/** Domaines autorisés (sources officielles : Urssaf, geo.api.gouv.fr, institutions publiques). */
const HOTES_AUTORISES = new Set([
  "en.destinationdijon.com",
  "en.lac-annecy.com",
  "festival-aix.com",
  "inventaire-qualif.hautsdefrance.fr",
  "inventaire.hautsdefrance.fr",
  "lehavre.fr",
  "presse.angers.fr",
  "provence-alpes-cotedazur.com",
  "www.24h-lemans.com",
  "www.amiens-tourisme.com",
  "www.amiens.fr",
  "www.annecy-ville.fr",
  "www.annecyfestival.com",
  "www.auvergne-rhone-alpes.developpement-durable.gouv.fr",
  "www.bourgogne-franche-comte.developpement-durable.gouv.fr",
  "www.destination-angers.com",
  "www.france.fr",
  "www.lehavre-etretat-tourisme.com",
  "www.lemans-tourisme.com",
  "www.seine-maritime-tourisme.com",
  // Approfondissement des fiches a–l (identité locale)
  "www.besancon-tourisme.com",
  "besancon-tourisme.com",
  "www.culture.gouv.fr",
  "www.insee.fr",
  "www.bordeaux.fr",
  "www.bordeaux-tourisme.com",
  "www.mer.gouv.fr",
  "brest.fr",
  "www.brest-metropole-tourisme.fr",
  "puy-de-dome.fr",
  "laventure.michelin.com",
  "www.lecourt-clermont.org",
  "www.inpi.fr",
  "www.destination-limoges.com",
  "www.limoges.fr",
  "whc.unesco.org",
  "www.lyon.fr",
  "www.visiterlyon.com",
  "www.grandlyon.com",
  "open.urssaf.fr",
  "geo.api.gouv.fr",
  "www.univ-amu.fr",
  "polemermediterranee.com",
  "www.aktantis.com",
  "www.marseille.aeroport.fr",
  "www.univ-lyon1.fr",
  "www.univ-lyon2.fr",
  "www.axelera.org",
  "www.lyonaeroports.com",
  "www.univ-toulouse.fr",
  "www.aerospace-valley.com",
  "www.toulouse.aeroport.fr",
  "univ-cotedazur.fr",
  "www.nice.aeroport.fr",
  "www.cannes.aeroport.fr",
  "www.drome.cci.fr",
  "www.garesetconnexions.sncf",
  "university.parisnanterre.fr",
  "www.univ-poitiers.fr",
  "technopole-futuroscope.com",
  "www.ensma.fr",
  "plaine-images.fr",
  "www.euracreative.fr",
  "www.univ-nantes.fr",
  "www.pole-emc2.fr",
  "www.atlanpole.fr",
  "www.umontpellier.fr",
  "www.montpellier.aeroport.fr",
  "www.unistra.fr",
  "www.strasbourg.aeroport.fr",
  "www.u-bordeaux.fr",
  "www.alpha-rlh.com",
  "www.bordeaux.aeroport.fr",
  "www.univ-lille.fr",
  "www.euratechnologies.com",
  "www.lille.aeroport.fr",
  "www.pole-valorial.fr",
  "www.rennes.aeroport.fr",
  "www.sorbonne-universite.fr",
  "u-paris.fr",
  "www.capdigital.com",
  "www.cci-paris-idf.fr",
  "www.univ-st-etienne.fr",
  "www.citedudesign.com",
  "www.mines-stetienne.fr",
  "www.cimes-hub.com",
  "www.insa-lyon.fr",
  "www.cpe.fr",
  "www.ube.fr",
  "www.vitagora.com",
  "institut-agro-dijon.fr",
  "www.bsb-education.com",
  "www.univ-tln.fr",
  "isen-mediterranee.fr",
  "www.univ-reims.fr",
  "neoma-bs.fr",
  "esad-reims.fr",
  "www.univ-angers.fr",
  "www.vegepolys-valley.eu",
  "www.groupe-esa.com",
  "www.univ-lehavre.fr",
  "www.haropaport.com",
  "www.supmaritime.fr",
  "www.sciencespo-aix.fr",
  "artsetmetiers.fr",
  "www.uca.fr",
  "www.clermont-auvergne-inp.fr",
  "www.clermont-aeroport.com",
  "www.univ-brest.fr",
  "www.imt-atlantique.fr",
  "www.ensta.fr",
  "www.pole-mer-bretagne-atlantique.com",
  "www.univ-tours.fr",
  "polytech.univ-tours.fr",
  "cesr.univ-tours.fr",
  "www.unilim.fr",
  "www.ensil-ensci.unilim.fr",
  "www.ester-technopole.org",
  "www.univ-rouen.fr",
  "www.insa-rouen.fr",
  "www.esigelec.fr",
  "www.unicaen.fr",
  "www.ensicaen.fr",
  "www.ganil-spiral2.eu",
  "www.univ-lorraine.fr",
  "www.enim.univ-lorraine.fr",
  "www.centralesupelec.fr",
  "www.univ-perp.fr",
  "iut.univ-perp.fr",
  "www.aeroport-perpignan.com",
  "frenchtech-perpignan.fr",
  "www.uha.fr",
  "www.ensisa.uha.fr",
  "www.euroairport.com",
  "www.vehiculedufutur.com",
  "www.umlp.fr",
  "www.supmicrotech.fr",
  "isifc.univ-fcomte.fr",
  "www.isba-besancon.fr",
  "mines-nancy.univ-lorraine.fr",
  "polytech-nancy.univ-lorraine.fr",
  "ensad-nancy.eu",
  "www.systematic-paris-region.org",
  "www.cote-azur.cci.fr",
  "www.institut-agro-montpellier.fr",
  "www.insa-strasbourg.fr",
  "www.insa-rennes.fr",
  "www.univ-paris8.fr",
  "iutsd.univ-spn.fr",
  "www.univ-smb.fr",
  "www.unimes.fr",
  "iut-nimes.edu.umontpellier.fr",
  "esba-nimes.fr",
  "www.univ-lemans.fr",
  "ensim.univ-lemans.fr",
  "esad-talm.fr",
  "www.u-picardie.fr",
  "esad-amiens.fr",
  "hautsdefrance.cci.fr",
  "www.univ-orleans.fr",
  "asnieres-sur-seine.fr",
  "univ-avignon.fr",
  "www.banquedesterritoires.fr",
  "www.campus-condorcet.fr",
  "www.dunkerque-port.fr",
  "www.grandavignon.fr",
  "www.paristerresdenvol.fr",
  "www.sequano.fr",
  "www.ter.sncf.com",
  "www.univ-littoral.fr",
  "www.valence-romans-tourisme.com",
  "www.vaucluse.cci.fr",
  // Grenoble (fiche de la ville du siège, 2026-12-03) : collectivité, université, pôle, technopole,
  // centre de recherche, tourisme, conseil départemental.
  "www.grenoblealpesmetropole.fr",
  "www.univ-grenoble-alpes.fr",
  "www.minalogic.com",
  "www.inovallee.com",
  "www.esrf.fr",
  "www.grenoble-tourisme.com",
  "www.alpes-isere.com",
  // Sources du champ `identite` (repères d'identité locale), toutes institutionnelles :
  // communes et intercommunalités
  "archives.aubervilliers.fr",
  "projetsurbains.aubervilliers.fr",
  "www.aubervilliers.fr",
  "www.aulnay-sous-bois.fr",
  "www.avignon.fr",
  "www.colombes.fr",
  "m.nanterre.fr",
  "www.nanterre.fr",
  "www.montelimar.fr",
  "www.montelimar-agglo.fr",
  "www.grandpoitiers.fr",
  "www.poitiers.fr",
  "saint-chamond.fr",
  "www.saint-marcellin.fr",
  "www.valenceromansagglo.fr",
  "www.versailles.fr",
  "www.versaillesgrandparc.fr",
  "www.ville-courbevoie.fr",
  "www.ville-creteil.fr",
  "www.ville-dunkerque.fr",
  "www.ville-roubaix.fr",
  "www.vitry94.fr",
  "www.paris.fr",
  // départements et région
  "applis.hauts-de-seine.fr",
  "collections.albert-kahn.hauts-de-seine.fr",
  "www.valdemarne.fr",
  "www.iledefrance.fr",
  // offices et comités de tourisme officiels
  "avignon-tourisme.com",
  "destination.hauts-de-seine.fr",
  "en.cannes-france.com",
  "en.lilletourism.com",
  "www.lilletourism.com",
  "www.dunkerque-tourisme.fr",
  "www.ladrometourisme.com",
  "www.montelimar-tourisme.com",
  "www.tourcoing-tourisme.com",
  "tourisme.saintmarcellin-vercors-isere.fr",
  "www.tourisme-valdemarne.com",
  // État, patrimoine, musées et sites officiels des lieux
  "pop.culture.gouv.fr",
  "extranet.inao.gouv.fr",
  "www.inao.gouv.fr",
  "www.olympics.com",
  "bienvenue.chateauversailles.fr",
  "festival-avignon.com",
  "www.lepalais.poitiers.fr",
  "www.macval.fr",
  // repères d’identité des fiches m–z
  "admin.mucem.org",
  "archeologie.culture.gouv.fr",
  "calanques-parcnational.fr",
  "cosmetic-valley.com",
  "eco.plainecommune.fr",
  "eco.saint-etienne-metropole.fr",
  "eur-lex.europa.eu",
  "facmedecine.umontpellier.fr",
  "inao.gouv.fr",
  "info.agriculture.gouv.fr",
  "lelieuunique.com",
  "lesmachines-nantes.fr",
  "loiretourisme.com",
  "metropole.nantes.fr",
  "metropole.toulouse.fr",
  "metropoletpm.fr",
  "metz.fr",
  "mucem.org",
  "mulhouse.fr",
  "musee-ecole-de-nancy.nancy.fr",
  "musee-marine.fr",
  "orleans-metropole.fr",
  "patrimonia.nantes.fr",
  "plainecommune.fr",
  "plui.eurometropolemetz.eu",
  "provence-alpes-cotedazur.com",
  "tourisme-meurtheetmoselle.fr",
  "uk.tourisme93.com",
  "us.france.fr",
  "whc.unesco.org",
  "www-rec.franceagrimer.fr",
  "www.aeroscopia.fr",
  "www.archives.montpellier.fr",
  "www.aubagne.fr",
  "www.centrepompidou-metz.fr",
  "www.chateaunantes.fr",
  "www.culture.gouv.fr",
  "www.ecomusee.alsace",
  "www.entreprises.gouv.fr",
  "www.france.fr",
  "www.herault-tourisme.com",
  "www.info.gouv.fr",
  "www.jardinbotaniquedenancy.eu",
  "www.levoyageanantes.fr",
  "www.loiretourisme.com",
  "www.m2a.fr",
  "www.marseille-tourisme.com",
  "www.montpellier-france.com",
  "www.montpellier.fr",
  "www.mucem.org",
  "www.mulhouse.fr",
  "www.nimes-metropole.fr",
  "www.nimes.fr",
  "www.orleans.fr",
  "www.prefectures-regions.gouv.fr",
  "www.saint-etienne-hors-cadre.fr",
  "www.toulouse-tourisme.com",
  "www.tourainevaldeloire.com",
  "www.tourisme-metz.com",
  "www.tourisme-mulhouse.com",
  "www.tourisme-occitanie.com",
  "www.tourisme-pyreneesorientales.com",
  "www.tourismegard.com",
  "www.visitparisregion.com",
  "www.muba-tourcoing.fr",
]);

const CATEGORIES = new Set([
  "pole",
  "technopole",
  "zone",
  "universite",
  "ecole",
  "french-tech",
  "gare",
  "aeroport",
  "cci",
]);

/** Interdit sur toute fiche, sauf celle de Grenoble (page DE la ville, le nom y est le sujet). */
const NOM_SIEGE = /grenoble/i;

const MOTS_INTERDITS: ReadonlyArray<RegExp> = [
  /qualiopi/i,
  /\bOPCO\b/i,
  /financement/i,
  /prise en charge/i,
  /aucun gain garanti/i,
  /faites-le vous-m/i,
  /certifi/i,
  /t[ée]moignage/i,
  /nous avons accompagn/i,
  /nous sommes pr[ée]sents/i,
  /willi/i,
  /politique[s-]+de[s-]+d[ée]placement/i,
];

/** Jetons communs permis dans la prose sans figurer dans un champ chiffré. */
const NOMBRES_COMMUNS = new Set(["2", "3", "4", "15", "250", "45", "2025", "31"]);

const nbMots = (t: string) => t.trim().split(/\s+/).length;

/** Nombres entiers portés par les champs chiffrés (valeurs numériques seulement, ni URL ni prose). */
function nombresDesChamps(f: FicheLocale): Set<number> {
  const out = new Set<number>();
  const marche = (v: unknown, cle: string): void => {
    if (cle === "prose" || cle === "faqLocale") return;
    if (typeof v === "number" && Number.isInteger(v)) out.add(v);
    else if (Array.isArray(v)) v.forEach((x) => marche(x, cle));
    else if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) marche(x, k);
    }
  };
  marche(f, "");
  // Chiffres faisant partie du nom d'une institution (ex. « Lyon 1 »).
  for (const i of f.institutions) for (const n of i.nom.match(/\d+/g) ?? []) out.add(Number(n));
  return out;
}

function textesEcrits(f: FicheLocale): string[] {
  return [
    f.prose.tissu,
    f.prose.ecosysteme,
    f.prose.zone,
    ...f.faqLocale.flatMap((q) => [q.q, q.a]),
  ];
}

describe("fiches locales : sources et dates", () => {
  it("couvre cinquante-trois villes qui existent dans le catalogue", () => {
    expect(FICHES).toHaveLength(53);
    const slugs = new Set(VILLES_CORE.map((v) => v.slug));
    for (const f of FICHES) expect(slugs.has(f.slug), f.slug).toBe(true);
  });

  it("chaque URL de source est sur un domaine de la liste blanche", () => {
    for (const f of FICHES) {
      const urls = [
        f.population.url,
        f.epci.url,
        f.epci.urlPopulation,
        f.entreprises.urlTotal,
        f.entreprises.urlSecteurs,
        ...f.institutions.map((i) => i.url),
      ];
      for (const u of urls) {
        expect(HOTES_AUTORISES.has(new URL(u).hostname), `${f.slug} : ${u}`).toBe(true);
      }
    }
  });

  it("chaque source d'identité locale (fiches enregistrées et en attente) est sur la liste blanche", () => {
    const urls = Object.values({ ...FICHES_LOCALES, ...FICHES_EN_ATTENTE }).flatMap((f) =>
      (f.identite?.paragraphes ?? []).flatMap((p) => p.sources.map((u) => ({ slug: f.slug, u }))),
    );
    expect(urls.length).toBeGreaterThan(0);
    for (const { slug, u } of urls) {
      expect(HOTES_AUTORISES.has(new URL(u).hostname), `${slug} : ${u}`).toBe(true);
    }
  });

  it("chaque consulteLe est au 2026-11-01 ou après", () => {
    for (const f of FICHES) {
      const dates = [
        f.dateFiche,
        f.population.consulteLe,
        f.epci.consulteLe,
        f.entreprises.consulteLe,
        ...f.institutions.map((i) => i.consulteLe),
      ];
      for (const d of dates) expect(d >= "2026-11-01", `${f.slug} : ${d}`).toBe(true);
    }
  });

  it("les catégories d'institutions sont fermées (aucune entreprise privée)", () => {
    for (const f of FICHES) {
      for (const i of f.institutions) expect(CATEGORIES.has(i.categorie), i.nom).toBe(true);
    }
  });

  it("le nombre de communes annoncé est celui de la liste", () => {
    for (const f of FICHES) {
      expect(f.epci.communes).toHaveLength(f.epci.nombreCommunes);
      expect(f.epci.communes).toContain(f.nomVille);
    }
  });
});

describe("fiches locales : texte", () => {
  it("aucun mot interdit", () => {
    for (const f of FICHES) {
      for (const t of textesEcrits(f)) {
        for (const m of f.slug === "grenoble" ? MOTS_INTERDITS : [NOM_SIEGE, ...MOTS_INTERDITS])
          expect(m.test(t), `${f.slug} : ${m} dans « ${t.slice(0, 50)} »`).toBe(false);
      }
    }
  });

  it("aucun chiffre orphelin : tout nombre écrit figure dans un champ chiffré", () => {
    for (const f of FICHES) {
      const champs = nombresDesChamps(f);
      for (const t of textesEcrits(f)) {
        const nombres = t.replace(/[  ]/g, "").match(/\d+/g) ?? [];
        for (const n of nombres) {
          expect(NOMBRES_COMMUNS.has(n) || champs.has(Number(n)), `${f.slug} : ${n}`).toBe(true);
        }
      }
    }
  });

  it("3 questions locales, réponses de 40 à 80 mots", () => {
    for (const f of FICHES) {
      expect(f.faqLocale).toHaveLength(3);
      for (const q of f.faqLocale) {
        const n = nbMots(q.a);
        expect(n >= 40 && n <= 80, `${f.slug} : ${n} mots`).toBe(true);
      }
    }
  });

  it("chaque bloc de prose fait 45 à 140 mots", () => {
    for (const f of FICHES) {
      for (const t of [f.prose.tissu, f.prose.ecosysteme, f.prose.zone]) {
        const n = nbMots(t);
        expect(n >= 45 && n <= 140, `${f.slug} : ${n} mots`).toBe(true);
      }
    }
  });
});

function suites(f: FicheLocale): Set<string> {
  let t = textesEcrits(f).join(" ").toLowerCase();
  for (const g of FICHES) {
    for (const nom of [g.nomVille, g.epci.nom]) t = t.split(nom.toLowerCase()).join("x");
  }
  t = t.replace(/[  ]/g, " ").replace(/\d+/g, "n");
  const mots = t.split(/[^\p{L}'’]+/u).filter(Boolean);
  const s = new Set<string>();
  for (let i = 0; i + 6 <= mots.length; i++) s.add(mots.slice(i, i + 6).join(" "));
  return s;
}

describe("fiches locales : unicité", () => {
  it("moins de 30 % de suites de 6 mots communes entre deux fiches (noms et nombres masqués)", () => {
    const S = new Map(FICHES.map((f) => [f.slug, suites(f)] as const));
    let max = 0;
    for (const [a, sa] of S) {
      for (const [b, sb] of S) {
        if (a === b) continue;
        let communs = 0;
        for (const g of sa) if (sb.has(g)) communs++;
        const part = communs / sa.size;
        max = Math.max(max, part);
        expect(part, `${a} / ${b}`).toBeLessThan(0.3);
      }
    }
    expect(max).toBeLessThan(0.3);
  });
});
