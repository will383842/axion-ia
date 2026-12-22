/**
 * Données des deux usages « vitrine » de la carte (régions ; collaborateurs présents), traduites en propriétés de
 * `CarteFranceUnique`. Aucune notion de dessin ici : tout part vers le composant central. Sans personne à placer,
 * l'usage « collaborateurs » rend la carte des régions : la page a toujours une carte.
 */
import { REGIONS } from "@/content/regions";
import {
  estPlacable,
  preparerCarte,
  type DonneesCarte as DonneesCarteLue,
} from "@/components/equipe/carte-donnees";
import { CSS_CARTE_PERSONNES } from "@/components/equipe/hub-maquette/carte-personnes-css";
import {
  LIBELLE_ROLE_PLURIEL,
  Point,
  PointsMetropole,
  ROLE_DE_FORME,
  rolesOuvertsDe,
} from "@/components/equipe/hub-maquette/NoyauCarte";
import { Marque, ROLE_DE, ROLES_ORDRE } from "@/components/equipe/hub-maquette/roles";
import { COLLECTIVITES_OUTRE_MER } from "@/components/equipe/outre-mer-donnees";
import { SIEGE, positionSiege } from "@/lib/equipe/siege";
import { villesPhares } from "@/lib/equipe/villes-phares";
import { TERRITOIRES_DROM } from "@/components/equipe/outre-mer-donnees";
import { projeter } from "@/lib/equipe/geo";
import { codeDepartementConnu } from "@/lib/equipe/presence";
import type { FichePublique } from "@/lib/equipe";

import type { EtiquetteVille, PointZoom } from "./zoom-logique";
import type {
  CompteurCarte,
  EncartOutreMer,
  ItemListeCarte,
  PropsCarteGenerique,
  RepereCarte,
} from "./types";

export type PropsUsage =
  | { usage: "regions" }
  | {
      usage: "collaborateurs";
      fiches: ReadonlyArray<FichePublique>;
      hrefFiche?: (slug: string) => string;
      /** Interrupteur `equipe.mini_fiche_carte`, lu par la page : petite fiche au survol, au clavier, au premier appui. */
      miniFiches?: boolean;
      /** Conservé pour compatibilité : la liste complète est celle des pastilles. */
      hrefListe?: string;
    };

export const estUsage = (p: unknown): p is PropsUsage =>
  typeof p === "object" && p !== null && "usage" in p;

const adresse = (href: string): string => `/fr${href}`;
const METROPOLE = REGIONS.filter((r) => r.type === "metropole");

function position(lat: number, lon: number): { x: number; y: number } | null {
  const p = projeter(lat, lon);
  return p ? { x: p.x, y: p.y } : null;
}

function outreMer(presents: ReadonlySet<string>, avecEtat: boolean): EncartOutreMer[] {
  return TERRITOIRES_DROM.map((t) => ({
    code: t.code,
    nom: t.nom,
    silhouette: t.silhouette,
    href: adresse(`/implantations/${t.region}`),
    present: avecEtat && presents.has(t.code),
  }));
}

const pluriel = (n: number, mot: string): string => (n > 1 ? `${mot}s` : mot);

/**
 * Noms de villes montrés en zoomant, communs à toutes les cartes : le siège (toujours nommé), les grandes villes
 * (les plus peuplées parmi celles qui ont une page), puis les préfectures de région. Positions : `projeter()`.
 */
export function etiquettesDeReference(): EtiquetteVille[] {
  const siege = positionSiege();
  const grandes: EtiquetteVille[] = villesPhares().flatMap((v) =>
    v.point
      ? [
          {
            id: `ville-${v.slug}`,
            nom: v.nom,
            x: v.point.x,
            y: v.point.y,
            genre: "grande" as const,
            poids: v.population,
          },
        ]
      : [],
  );
  const dejaLa = new Set(grandes.map((g) => g.nom));
  const prefectures: EtiquetteVille[] = METROPOLE.flatMap((r) => {
    const p = position(r.geo.lat, r.geo.lon);
    return p && !dejaLa.has(r.prefecture)
      ? [{ id: `pref-${r.slug}`, nom: r.prefecture, ...p, genre: "ville" as const, poids: 1 }]
      : [];
  });
  return [
    ...(siege
      ? [
          {
            id: "siege",
            nom: `${SIEGE.libelle} · ${SIEGE.ville}`,
            x: siege.x,
            y: siege.y,
            genre: "siege" as const,
          },
        ]
      : []),
    ...grandes,
    ...prefectures,
  ];
}

/**
 * La carte des régions : un repère par région métropolitaine (sa préfecture), l'outre-mer, les chiffres du
 * territoire couvert. C'est aussi la carte rendue quand aucune personne n'est à placer : jamais un bloc vide.
 */
function regions(): PropsCarteGenerique {
  const reperes: RepereCarte[] = METROPOLE.flatMap((r) => {
    const p = position(r.geo.lat, r.geo.lon);
    return p ? [{ id: r.slug, ...p, libelle: r.nameFr, etat: "neutre" as const, taille: 34 }] : [];
  });
  const items: ItemListeCarte[] = METROPOLE.map((r) => ({
    id: r.slug,
    texte: r.nameFr,
    etat: "neutre",
    href: adresse(`/implantations/${r.slug}`),
  }));
  const siege = positionSiege();
  const nbDepartements = REGIONS.reduce((n, r) => n + r.departements.length, 0);
  const compteurs: CompteurCarte[] = [
    { libelle: "régions", valeur: REGIONS.length },
    { libelle: "départements", valeur: nbDepartements },
  ];
  // Les repères sont aux préfectures : elles sont nommées dès qu'on zoome.
  const etiquettes = etiquettesDeReference().map((e) =>
    reperes.some((r) => Math.hypot(r.x - e.x, r.y - e.y) < 6) ? { ...e, avecPoint: true } : e,
  );
  return {
    titre: "Carte de France : Axion-IA.com intervient dans toutes les régions",
    reperes,
    ici: siege ? { ...siege, etiquette: `${SIEGE.libelle} · ${SIEGE.ville}` } : null,
    compteurs,
    legende: [
      { libelle: "Une région, sa préfecture" },
      { libelle: `${SIEGE.libelle} · ${SIEGE.ville}`, ici: true },
    ],
    etiquettes,
    outreMer: outreMer(new Set(), false),
    attributs: { "data-carte-regions": "" },
    listes: [{ libelle: "Régions", items }],
    resumeListes: `Voir les ${items.length} régions de métropole`,
  };
}

function collaborateurs(
  fiches: ReadonlyArray<FichePublique>,
  hrefFiche: (slug: string) => string,
  miniFiches: boolean,
  idCarte: string,
): PropsCarteGenerique {
  // MÊME calcul que le hub : positions, groupes (deux personnes au même endroit), `estPlacable`, outre-mer.
  const d = preparerCarte(fiches, [], { avecDirigeant: false });
  // Personne à placer (base absente au moment du rendu, ou aucune fiche publiée) : la carte des régions.
  if (d.total === 0) {
    const r = regions();
    return { ...r, attributs: { ...r.attributs, "data-carte-sans-fiche": "" } };
  }
  const placees = d.amas.flatMap((a) => a.personnes);
  const rangDe = new Map(placees.map((f, i) => [f.slug, i] as const));
  const parRegion = new Set<string>();
  for (const f of fiches.filter((x) => estPlacable(x))) {
    const code = codeDepartementConnu(f.departement);
    const region = code ? METROPOLE.find((r) => r.departements.includes(code)) : undefined;
    if (region) parRegion.add(region.slug);
  }
  const drom = new Set(d.amas.flatMap((a) => (a.outreMer ? [a.outreMer] : [])));
  const items: ItemListeCarte[] = METROPOLE.map((r) => {
    const present = parRegion.has(r.slug);
    return {
      id: r.slug,
      texte: r.nameFr,
      etat: present ? "present" : "neutre",
      ...(present ? { precision: " : déjà présent" } : {}),
    };
  });
  // Les ancres visées par les liens « +N » de la carte (ville, région ou liste) : une seule fois chacune.
  const ancres = new Map<string, string>();
  for (const a of d.amas) {
    const premier = a.personnes[0];
    if (premier && !ancres.has(a.ancre) && ![...ancres.values()].includes(premier.slug))
      ancres.set(a.ancre, premier.slug);
  }
  const ancreDe = new Map([...ancres].map(([ancre, slug]) => [slug, ancre] as const));
  const personnes: ItemListeCarte[] = placees.map((f) => ({
    id: f.slug,
    texte: f.ville ? `${f.nom} · ${f.ville}` : f.nom,
    href: hrefFiche(f.slug),
    etat: "neutre" as const,
    ...(ancreDe.has(f.slug) ? { ancre: ancreDe.get(f.slug)! } : {}),
  }));
  const pointsOM = (code: string, cote: "g" | "d") =>
    (d.amas.find((a) => a.outreMer === code)?.personnes ?? []).map((f) => {
      const amas = d.amas.find((a) => a.outreMer === code)!;
      return (
        <Point
          key={f.slug}
          f={f}
          amas={amas}
          x={0}
          y={0}
          rang={rangDe.get(f.slug) ?? 0}
          multi={false}
          href={hrefFiche}
          miniFiches={miniFiches}
          dansEncart
          coteEncart={cote}
          idCarte={idCarte}
        />
      );
    });
  const encarts: EncartOutreMer[] = outreMer(drom, true).map((t, i) => ({
    ...t,
    points: pointsOM(t.code, "d"),
    centres: { c3: ((i % 3) + 0.5) * (100 / 3), c5: ((i % 5) + 0.5) * 20 },
  }));
  const collectivites = COLLECTIVITES_OUTRE_MER.filter((c) =>
    d.amas.some((a) => a.outreMer === c.code),
  );
  // Légende : une ligne par rôle présent (forme + couleur du rôle), les rôles créés en console, le siège.
  const nombre = (r: (typeof ROLES_ORDRE)[number]) =>
    placees.filter((f) => !f.roleOuvert && ROLE_DE[f.categorie] === r).length;
  const rolesPresents = ROLES_ORDRE.filter((r) => nombre(r) > 0);
  const ouverts = rolesOuvertsDe(placees);
  const legende = (
    <ul className="lg cfu-legende" aria-label="Légende de la carte">
      {rolesPresents.map((r) => (
        <li key={r} className={`flex items-center gap-3 c-${r}`}>
          <Marque role={r} enLigne />
          <span className="text-[var(--color-mocha-fg)]">
            {LIBELLE_ROLE_PLURIEL[r]} ({nombre(r)})
          </span>
        </li>
      ))}
      {ouverts.map((r) => (
        <li key={r.slug} className="flex items-center gap-3" style={{ color: r.couleur }}>
          <Marque role={ROLE_DE_FORME[r.forme]} enLigne />
          <span className="text-[var(--color-mocha-fg)]">
            {r.libellePluriel} ({r.nombre})
          </span>
        </li>
      ))}
      <li className="c-dir flex items-center gap-3">
        <span className="relative grid h-[30px] w-[30px] place-items-center" aria-hidden="true">
          <span className="siege-halo" />
          <Marque role="dir" enLigne />
        </span>
        <span className="text-[var(--color-mocha-fg)]">
          {SIEGE.libelle} · {SIEGE.ville}
        </span>
      </li>
    </ul>
  );
  const enPlus = (
    <>
      {legende}
      {collectivites.length > 0 ? (
        <div className="cpers-om" aria-label="Autres territoires d'outre-mer">
          {collectivites.map((c) => (
            <span key={c.code} className="flex items-center gap-2">
              <span className="text-[var(--color-mocha-fg)]">{c.nom}</span>
              {pointsOM(c.code, "d")}
            </span>
          ))}
        </div>
      ) : null}
    </>
  );
  const zoom = pointsZoomDe(d);
  const nbRegions = parRegion.size;
  const nbRoles = rolesPresents.length + ouverts.length;
  const compteurs: CompteurCarte[] = [
    { libelle: pluriel(d.total, "personne"), valeur: d.total },
    { libelle: pluriel(nbRoles, "rôle"), valeur: nbRoles },
    { libelle: pluriel(d.regions.length, "région"), valeur: d.regions.length },
  ];
  return {
    titre: `Carte de France : ${d.total} personne${d.total > 1 ? "s" : ""} d'Axion-IA.com, dans ${nbRegions} région${nbRegions > 1 ? "s" : ""}, chacune à sa ville`,
    reperes: [],
    couche: (
      <PointsMetropole
        donnees={d}
        idCarte={idCarte}
        hrefFiche={hrefFiche}
        miniFiches={miniFiches}
        rangDe={rangDe}
        siege
        fichesSiege={fiches}
      />
    ),
    zoom,
    etiquettes: etiquettesDeReference(),
    compteurs,
    feuille: { href: "carte-personnes-v2", css: CSS_CARTE_PERSONNES },
    outreMer: encarts,
    attributs: { "data-carte-regions": "", "data-carte-personnes": "" },
    listes: [
      { libelle: "Régions", items },
      { libelle: "Collaborateurs présents", items: personnes },
    ],
    resumeListes: `Voir la liste : ${personnes.length} ${pluriel(personnes.length, "personne")}, ${items.length} régions`,
    enPlus,
  };
}

/**
 * Personnes zoomables d'une carte préparée : la métropole, chacune à la position de SA ville (jamais décalée en
 * couronne, et distincte de celle d'une ville voisine fusionnée en vue d'ensemble : le zoom les sépare).
 */
export function pointsZoomDe(d: DonneesCarteLue): PointZoom[] {
  return d.amas
    .filter((a) => a.outreMer === null)
    .flatMap((a) =>
      a.personnes.map((f) => {
        const p = a.positions[f.slug] ?? a.centre;
        return {
          id: f.slug,
          x: p.x,
          y: p.y,
          lieu: a.lieux[f.slug] ?? a.libelle,
          ancre: a.ancre,
        };
      }),
    );
}

export function proprietesUsage(p: PropsUsage, idCarte = "carte"): PropsCarteGenerique {
  if (p.usage === "regions") return regions();
  return collaborateurs(
    p.fiches,
    p.hrefFiche ?? ((slug) => `/fr/equipe/${slug}`),
    p.miniFiches ?? false,
    idCarte,
  );
}
