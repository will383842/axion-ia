/**
 * Données des usages de la carte (régions ; référence sans personne ; présence par région ; collaborateurs),
 * traduites en propriétés de `CarteFranceUnique`. Aucune notion de dessin ici : tout part vers le composant central.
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

import { regionsPresentes, type PresenceRegion } from "@/lib/equipe/presence-par-region";
import { villesPhares } from "@/lib/equipe/villes-phares";

import { pointsZoomDe } from "./points-zoom";
import { PointsRegions, pointsZoomRegions, type PointRegionCarte } from "./PointsRegions";
import type {
  CompteurCarte,
  EncartOutreMer,
  ItemListeCarte,
  PropsCarteGenerique,
  RepereCarte,
} from "./types";

/** Commun à tous les usages. */
interface OptionsUsage {
  /** Retire le panneau outre-mer (encarts et autres territoires), sans rien changer d'autre à la carte. */
  sansOutreMer?: boolean;
}

export type PropsUsage = OptionsUsage & PropsParUsage;

type PropsParUsage =
  | { usage: "regions"; sansListes?: boolean }
  /** Carte sans personne : les villes et régions où Axion-IA.com intervient (repli de l'accueil, jamais un bloc vide). */
  | { usage: "reference"; sansListes?: boolean }
  /** « Qui est dans votre région ? » : chaque région « déjà présent » ou « place libre » (page des apporteurs). */
  | { usage: "presence"; presence: ReadonlyArray<PresenceRegion>; sansListes?: boolean }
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
      /** Identifiant du titre visible qui nomme la carte (`aria-labelledby` de la figure). */
      idTitre?: string;
    };

export const estUsage = (p: unknown): p is PropsUsage =>
  typeof p === "object" && p !== null && "usage" in p;

/** Points et petites fiches : une seule feuille par page, quel que soit l'usage (dédoublonnée par `href`). */
const FEUILLE_POINTS = { href: "carte-personnes-v2", css: CSS_CARTE_PERSONNES };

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

/** Un point cliquable par région (petite fiche, zoom) : la couche commune aux usages « regions » et « presence ». */
function coucheRegions(
  points: ReadonlyArray<PointRegionCarte>,
  idCarte: string,
): Pick<PropsCarteGenerique, "reperes" | "couche" | "zoom" | "feuille"> {
  return {
    reperes: [],
    couche: <PointsRegions regions={points} idCarte={idCarte} />,
    zoom: pointsZoomRegions(points),
    feuille: FEUILLE_POINTS,
  };
}

function regions(idCarte: string): PropsCarteGenerique {
  const points: PointRegionCarte[] = METROPOLE.flatMap((r) => {
    const p = position(r.geo.lat, r.geo.lon);
    return p
      ? [
          {
            slug: r.slug,
            nom: r.nameFr,
            ...p,
            etat: "neutre" as const,
            href: adresse(`/implantations/${r.slug}`),
          },
        ]
      : [];
  });
  const items: ItemListeCarte[] = METROPOLE.map((r) => ({
    id: r.slug,
    texte: r.nameFr,
    etat: "neutre",
    href: adresse(`/implantations/${r.slug}`),
  }));
  return {
    titre: "Carte de France : toutes les régions",
    ...coucheRegions(points, idCarte),
    outreMer: outreMer(new Set(), false),
    attributs: { "data-carte-regions": "" },
    listes: [{ libelle: "Régions", items }],
  };
}

/** Titre accessible de la carte de présence : n'annonce que ce qui existe, et finit toujours par « toute la France ». */
function titrePresence(personnes: number, libres: number): string {
  const morceaux = [
    ...(personnes > 0
      ? [personnes > 1 ? "des collaborateurs déjà présents" : "un collaborateur déjà présent"]
      : []),
    ...(libres > 0 ? [libres > 1 ? "des places libres" : "une place libre"] : []),
  ];
  return `Carte de France : ${morceaux.length > 0 ? morceaux.join(", ") : "Axion-IA.com intervient"} dans toute la France`;
}

/**
 * « Qui est dans votre région ? » (page des apporteurs) : chaque région est « déjà présent » ou « place libre »,
 * d'après `composerPresenceRegions`. Aucune donnée n'est ajoutée ici ; l'outre-mer est montré sans rien affirmer.
 */
function presenceParRegion(
  presence: ReadonlyArray<PresenceRegion>,
  idCarte: string,
): PropsCarteGenerique {
  const presentes = regionsPresentes(presence);
  const libres = presence.length - presentes;
  const gens = presence.flatMap((r) => r.personnes);
  const lien = (p: PresenceRegion["personnes"][number]) => ({
    slug: p.slug,
    texte: `${p.prenom}${p.ville ? ` · ${p.ville}` : ""}`,
    href: adresse(`/equipe/${p.slug}`),
  });
  const points: PointRegionCarte[] = presence.flatMap((r) =>
    r.x === null || r.y === null
      ? []
      : [
          {
            slug: r.slug,
            nom: r.nom,
            x: r.x,
            y: r.y,
            etat: r.presents > 0 ? ("present" as const) : ("libre" as const),
            libelleEtat: r.presents > 0 ? "déjà présent" : "place libre",
            href: adresse(`/implantations/${r.slug}`),
            personnes: r.personnes.map(lien),
          },
        ],
  );
  const compteurs: CompteurCarte[] = [
    ...(gens.length > 0
      ? [{ libelle: gens.length > 1 ? "personnes" : "personne", valeur: gens.length }]
      : []),
    // Deux compteurs au plus : « places libres » tient en entier, même à 320 px.
    { libelle: libres > 1 ? "places libres" : "place libre", valeur: libres },
  ];
  return {
    titre: titrePresence(gens.length, libres),
    ...coucheRegions(points, idCarte),
    compteurs,
    legende: [
      { libelle: "Déjà présent", couleur: "var(--s, var(--color-pep-or))" },
      { libelle: "Place libre", couleur: "none" },
    ],
    outreMer: outreMer(new Set(), false),
    attributs: { "data-carte-regions": "", "data-carte-presence": "" },
    listes: [
      {
        libelle: "Régions",
        items: presence.map((r) => ({
          id: r.slug,
          texte: r.nom,
          etat: r.presents > 0 ? ("present" as const) : ("libre" as const),
          precision: r.presents > 0 ? " : déjà présent" : " : place libre",
          href: adresse(`/implantations/${r.slug}`),
        })),
      },
      {
        libelle: "Collaborateurs présents",
        items: gens.map(lien).map((p) => ({
          id: p.slug,
          texte: p.texte,
          href: p.href,
          etat: "neutre" as const,
        })),
      },
    ],
    enPlus:
      gens.length === 0 ? (
        <p className="mt-4 text-base text-[var(--color-mocha-fg-muted)]">
          Aucun collaborateur n’est encore présenté dans cette zone : toutes les régions sont
          ouvertes.
        </p>
      ) : null,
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
        libelle: siege ? SIEGE.libelle : v.nom,
        etat: siege ? ("present" as const) : ("neutre" as const),
        taille: siege ? 30 : 20,
        infobulle: false,
        nom: siege ? SIEGE.libelle : v.nom,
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
  const compteurs: CompteurCarte[] = [
    { libelle: nbVilles > 1 ? "villes" : "ville", valeur: nbVilles },
  ];
  return {
    titre: `Carte de France : Axion-IA.com intervient dans toute la France${
      nbVilles > 0
        ? `, dont ${nbVilles} ville${nbVilles > 1 ? "s présentées" : " présentée"} ici`
        : ""
    }`,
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
  { sansOutreMer = false, idTitre }: OptionsUsage & { idTitre?: string | undefined },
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
    centres: {
      c2: ((i % 2) + 0.5) * 50,
      c3: ((i % 3) + 0.5) * (100 / 3),
      c5: ((i % 5) + 0.5) * 20,
    },
  }));
  const collectivites = sansOutreMer
    ? []
    : COLLECTIVITES_OUTRE_MER.filter((c) => d.amas.some((a) => a.outreMer === c.code));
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
  // Les chiffres à côté de la carte : personnes et rôles. Jamais un nombre de régions, qui ferait croire à une zone limitée.
  const nbRoles = new Set(
    placees.map((f) => (f.roleOuvert ? `ouvert:${f.roleOuvert.slug}` : ROLE_DE[f.categorie])),
  ).size;
  const compteurs: CompteurCarte[] = [
    { libelle: d.total > 1 ? "personnes" : "personne", valeur: d.total },
    { libelle: nbRoles > 1 ? "rôles" : "rôle", valeur: nbRoles },
  ];
  return {
    titre: `Carte de France : ${d.total} personne${d.total > 1 ? "s" : ""} d'Axion-IA.com, qui ${d.total > 1 ? "interviennent" : "intervient"} dans toute la France`,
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
    feuille: FEUILLE_POINTS,
    outreMer: encarts,
    attributs: {
      "data-carte-regions": "",
      "data-carte-personnes": "",
      ...(idTitre ? { "aria-labelledby": idTitre } : {}),
    },
    listes: [
      { libelle: "Régions", items },
      { libelle: "Collaborateurs présents", items: personnes },
    ],
    enPlus,
  };
}

export function proprietesUsage(p: PropsUsage, idCarte = "carte"): PropsCarteGenerique {
  const props = proprietesParUsage(p, idCarte);
  return p.sansOutreMer ? { ...props, outreMer: [] } : props;
}

function proprietesParUsage(p: PropsUsage, idCarte: string): PropsCarteGenerique {
  const sansListes = p.sansListes ?? false;
  if (p.usage === "regions") return { ...regions(idCarte), sansListes };
  if (p.usage === "reference") return { ...reference(), sansListes };
  if (p.usage === "presence") return { ...presenceParRegion(p.presence, idCarte), sansListes };
  const props = collaborateurs(
    p.fiches,
    p.hrefFiche ?? ((slug) => `/fr/equipe/${slug}`),
    p.miniFiches ?? false,
    idCarte,
    // Sans listes ici, une ancre locale ne mènerait nulle part : les liens visent la page qui les porte.
    sansListes ? p.hrefListe : undefined,
    p,
  );
  return { ...props, sansListes };
}
