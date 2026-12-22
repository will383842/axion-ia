/**
 * Données des deux usages « vitrine » de la carte (régions ; collaborateurs présents), traduites en propriétés de
 * `CarteFranceUnique`. Aucune notion de dessin ici : tout part vers le composant central.
 */
import { REGIONS } from "@/content/regions";
import { estPlacable, preparerCarte } from "@/components/equipe/carte-donnees";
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
import { TERRITOIRES_DROM } from "@/components/equipe/outre-mer-donnees";
import { projeter } from "@/lib/equipe/geo";
import { codeDepartementConnu } from "@/lib/equipe/presence";
import type { FichePublique } from "@/lib/equipe";

import { nomsRegions, villesPhares } from "@/lib/equipe/villes-phares";

import { pointsZoomDe } from "./points-zoom";
import type {
  CompteurCarte,
  EncartOutreMer,
  ItemListeCarte,
  PropsCarteGenerique,
  RepereCarte,
} from "./types";

export type PropsUsage =
  | { usage: "regions"; sansListes?: boolean }
  /** Carte sans personne : les villes et régions où Axion-IA.com intervient (repli de l'accueil, jamais un bloc vide). */
  | { usage: "reference"; sansListes?: boolean }
  | {
      usage: "collaborateurs";
      fiches: ReadonlyArray<FichePublique>;
      hrefFiche?: (slug: string) => string;
      /** Interrupteur `equipe.mini_fiche_carte`, lu par la page : petite fiche au survol, au clavier, au premier appui. */
      miniFiches?: boolean;
      /** Ni listes ni pied de panneau (la page porte déjà ces listes, ou renvoie à une autre page). */
      sansListes?: boolean;
      /** Avec `sansListes` : la page qui porte la liste par ville (cible des liens « +N »). Sans effet sinon. */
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

function regions(): PropsCarteGenerique {
  const reperes: RepereCarte[] = METROPOLE.flatMap((r) => {
    const p = position(r.geo.lat, r.geo.lon);
    return p
      ? [{ id: r.slug, ...p, libelle: r.nameFr, etat: "neutre" as const, nom: r.nameFr, poids: 1 }]
      : [];
  });
  const items: ItemListeCarte[] = METROPOLE.map((r) => ({
    id: r.slug,
    texte: r.nameFr,
    etat: "neutre",
    href: adresse(`/implantations/${r.slug}`),
  }));
  return {
    titre: "Carte de France : les treize régions",
    reperes,
    outreMer: outreMer(new Set(), false),
    attributs: { "data-carte-regions": "" },
    listes: [{ libelle: "Régions", items }],
  };
}

/**
 * Carte de référence sans personne : les villes où Axion-IA.com intervient (`villesPhares`, déjà dans le dépôt),
 * le siège nommé, les régions en liens. Les noms des villes apparaissent en zoomant.
 */
function reference(): PropsCarteGenerique {
  const villes = villesPhares();
  const reperes: RepereCarte[] = villes.flatMap((v, i) => {
    if (!v.point) return [];
    const siege = v.nom === SIEGE.ville;
    return [
      {
        id: v.slug,
        x: v.point.x,
        y: v.point.y,
        libelle: siege ? `${SIEGE.libelle} · ${v.nom}` : v.nom,
        etat: siege ? ("present" as const) : ("neutre" as const),
        taille: siege ? 30 : 20,
        infobulle: false,
        nom: siege ? `${SIEGE.libelle} · ${v.nom}` : v.nom,
        // Les premières villes de la liste (les plus grandes) gardent leur nom en priorité.
        poids: siege ? 1000 : Math.max(0, 12 - i),
        ...(siege ? { nomToujours: true } : {}),
      },
    ];
  });
  const items: ItemListeCarte[] = METROPOLE.map((r) => ({
    id: r.slug,
    texte: r.nameFr,
    etat: "neutre",
    href: adresse(`/implantations/${r.slug}`),
  }));
  const nbVilles = reperes.length;
  // Le siège est toujours montré, même quand sa ville n'est pas dans la liste des villes phares.
  const pSiege = positionSiege();
  if (pSiege && !villes.some((v) => v.point && v.nom === SIEGE.ville))
    reperes.push({
      id: SIEGE.id,
      x: pSiege.x,
      y: pSiege.y,
      libelle: SIEGE.libelle,
      etat: "present",
      taille: 30,
      infobulle: false,
      nom: SIEGE.libelle,
      poids: 1000,
      nomToujours: true,
    });
  const nbRegions = nomsRegions().length || METROPOLE.length;
  const compteurs: CompteurCarte[] = [
    { libelle: nbVilles > 1 ? "villes" : "ville", valeur: nbVilles },
    { libelle: nbRegions > 1 ? "régions" : "région", valeur: nbRegions },
  ];
  return {
    titre: `Carte de France : Axion-IA.com intervient dans ${nbVilles} villes et ${nbRegions} régions ; siège à ${SIEGE.ville}`,
    reperes,
    compteurs: nbVilles > 0 ? compteurs : [],
    legende: [
      { libelle: `${SIEGE.libelle} · ${SIEGE.ville}`, couleur: "var(--s, var(--color-pep-or))" },
      { libelle: "Villes où nous intervenons" },
    ],
    outreMer: outreMer(new Set(), false),
    attributs: { "data-carte-regions": "", "data-carte-reference": "" },
    listes: [{ libelle: "Régions", items }],
  };
}

function collaborateurs(
  fiches: ReadonlyArray<FichePublique>,
  hrefFiche: (slug: string) => string,
  miniFiches: boolean,
  idCarte: string,
  pageListes: string | undefined,
): PropsCarteGenerique {
  // MÊME calcul que le hub : positions, groupes (deux personnes au même endroit), `estPlacable`, outre-mer.
  const d = preparerCarte(fiches, [], { avecDirigeant: false });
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
    <ul
      className="lg my-[22px] grid list-none gap-2.5 p-0 text-lg font-bold"
      aria-label="Légende de la carte"
    >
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
  // Les chiffres à côté de la carte (personnes, rôles, régions), comme sur les pages de personne.
  const nbRoles = new Set(
    placees.map((f) => (f.roleOuvert ? `ouvert:${f.roleOuvert.slug}` : ROLE_DE[f.categorie])),
  ).size;
  const nbRegionsToutes = new Set([...parRegion, ...drom]).size;
  const compteurs: CompteurCarte[] = [
    { libelle: d.total > 1 ? "personnes" : "personne", valeur: d.total },
    { libelle: nbRoles > 1 ? "rôles" : "rôle", valeur: nbRoles },
    { libelle: nbRegionsToutes > 1 ? "régions" : "région", valeur: nbRegionsToutes },
  ];
  const nbRegions = parRegion.size;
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
        pageListes={pageListes}
      />
    ),
    zoom: pointsZoomDe(d),
    pageListes,
    compteurs,
    feuille: { href: "carte-personnes-v2", css: CSS_CARTE_PERSONNES },
    outreMer: encarts,
    attributs: { "data-carte-regions": "", "data-carte-personnes": "" },
    listes: [
      { libelle: "Régions", items },
      { libelle: "Collaborateurs présents", items: personnes },
    ],
    enPlus,
  };
}

export function proprietesUsage(p: PropsUsage, idCarte = "carte"): PropsCarteGenerique {
  const sansListes = p.sansListes ?? false;
  if (p.usage === "regions") return { ...regions(), sansListes };
  if (p.usage === "reference") return { ...reference(), sansListes };
  const props = collaborateurs(
    p.fiches,
    p.hrefFiche ?? ((slug) => `/fr/equipe/${slug}`),
    p.miniFiches ?? false,
    idCarte,
    // Sans listes ici, une ancre locale ne mènerait nulle part : les liens visent la page qui les porte.
    sansListes ? p.hrefListe : undefined,
  );
  return { ...props, sansListes };
}
