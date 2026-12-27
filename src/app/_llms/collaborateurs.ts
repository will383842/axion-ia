/**
 * [LLMS-1] Les collaborateurs d'Axion-IA.com dans `llms.txt` et `llms-full.txt`.
 *
 * Pages définitives : même filtre que le plan du site (`fichesSitemapEquipe` : publiée, indexable, adresse
 * valide) ; une fiche non indexable n'entre jamais ici. Pages génériques : celles de `listFichesProvisoires`, sauf
 * coupe-circuit (`generiquesIndexables`). Ni LinkedIn, ni lien vers les implantations, ni consigne aux IA.
 * Éteint par défaut : `equipe.llms_collaborateurs`. Tolérant aux stubs de build (liste vide).
 */
import { ficheDepuisMembre } from "@/lib/equipe/depuis-membre";
import { ficheDepuisProvisoire } from "@/lib/equipe/depuis-provisoire";
import { generiquesIndexables, listFichesProvisoires } from "@/lib/equipe/provisoire-lecture";
import { lireArriveesParSlug, listPublishedMembers } from "@/lib/equipe/collaborateurs";
import { fichesSitemapEquipe } from "@/lib/equipe/hub";
import {
  localiserDansDepartement,
  nomDepartementSansArticle,
  nomRegionDuDepartement,
  precisionLieu,
} from "@/lib/equipe/departements";
import { zoneIntervention } from "@/lib/equipe/zone-intervention";
import { titreFiche } from "@/lib/equipe/reponse-courte";
import { arriveeDepuis } from "@/lib/equipe/depuis-arrivee";
import { fichePublique } from "@/lib/equipe";
import { FOUNDER } from "@/lib/brand";
import { interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { lireHubsIndexables } from "@/lib/equipe/hubs-type-lecture";

/** F2 : un hub par type indexable (N ≥ 2), pour `llms.txt`. */
export interface HubTypeLlms {
  readonly hubSlug: string;
  readonly titre: string;
  readonly phrase: string;
}

/**
 * Hubs par type indexables : sous `equipe.llms_collaborateurs` ET `equipe.hubs_par_type` (le second est lu
 * par `lireHubsIndexables`). Jamais un hub `noindex` (N = 1). Base muette : `[]`.
 */
export async function hubsTypePourLlms(): Promise<HubTypeLlms[]> {
  try {
    if (!(await interrupteurEquipeActif("equipe.llms_collaborateurs"))) return [];
    return (await lireHubsIndexables()).map((h) => ({
      hubSlug: h.hubSlug,
      titre: h.type.titreHub,
      phrase: h.type.phraseHub,
    }));
  } catch {
    return [];
  }
}

export interface CollaborateurLlms {
  readonly slug: string;
  /** `titreFiche` : « Camille, collaboratrice Axion-IA.com à Lyon » (ville ou département selon son choix). */
  readonly titre: string;
  readonly genre: "collaboratrice" | "collaborateur" | "collaboratrice ou collaborateur";
  /** « décembre 2026 » : mois de la contresignature du contrat ; absent sans contresignature. */
  readonly depuis?: string;
  /** Prénom public (jamais le nom de famille). */
  readonly prenom?: string;
  /** Ville affichée ; absente quand la personne l'a masquée (le regroupement se fait alors au département). */
  readonly ville?: string;
  /** Code de département (« 44 », « 974 »). */
  readonly departement?: string;
  /** Pays hors de France ; absent pour la France et l'outre-mer. */
  readonly pays?: string;
  /** Instant de la contresignature (ISO), pour l'ordre stable seulement : jamais publié. */
  readonly arriveeLe?: string;
  /** Page générique : retirée la première quand la version courte déborde. */
  readonly generique?: boolean;
}

/** Nombre de personnes listées dans `llms.txt` (`llms-full.txt` les liste toutes). */
export const MAX_COLLABORATEURS_LLMS_COURT = 30;

/** Plafond de sécurité de taille : au-delà, un renvoi vers le plan du site des pages. */
export const MAX_VILLES_LLMS = 300;

const URL_HUB_MISE_EN_RELATION = "/fr/equipe/mise-en-relation";

/** « Camille, collaboratrice Axion-IA.com à Nantes (Loire-Atlantique, Pays de la Loire) » ; ville masquée : le département seul. */
export function titreLlms(f: Parameters<typeof titreFiche>[0]): string {
  const base = titreFiche(f);
  const precision = f.ville ? precisionLieu(f.departement, f.ville) : null;
  const zone = zoneIntervention({
    departement: f.departement,
    ville: f.ville,
    afficherVille: true,
  });
  const region = zone ? ` — intervient dans toute la région ${zone.regionNom}` : "";
  return `${precision ? `${base} ${precision}` : base}${region}`;
}

type FichePubliqueLlms = NonNullable<ReturnType<typeof fichePublique>>;

function ligneLlms(publique: FichePubliqueLlms, arrivee: Date | undefined): CollaborateurLlms {
  const depuis = arriveeDepuis(arrivee)?.moisAnnee;
  return {
    slug: publique.slug,
    ...(depuis ? { depuis } : {}),
    ...(arrivee ? { arriveeLe: arrivee.toISOString() } : {}),
    prenom: publique.nom,
    ...(publique.ville ? { ville: publique.ville } : {}),
    ...(publique.departement ? { departement: publique.departement } : {}),
    titre: titreLlms(publique),
    genre:
      publique.accord === "f"
        ? "collaboratrice"
        : publique.accord === "m"
          ? "collaborateur"
          : "collaboratrice ou collaborateur",
  };
}

/** Pages génériques à citer, hors adresses déjà prises. Lecture en panne : aucune (les définitives restent). */
async function generiquesPourLlms(dejaPris: ReadonlySet<string>): Promise<CollaborateurLlms[]> {
  try {
    if (!(await generiquesIndexables())) return [];
    const vus = new Set(dejaPris);
    const lignes: CollaborateurLlms[] = [];
    for (const f of await listFichesProvisoires()) {
      if (vus.has(f.slug)) continue;
      const publique = fichePublique(ficheDepuisProvisoire(f).fiche);
      if (!publique || publique.slug !== f.slug) continue;
      vus.add(f.slug);
      lignes.push({ ...ligneLlms(publique, f.signeAt), generique: true });
    }
    return lignes;
  } catch {
    return [];
  }
}

export async function collaborateursPourLlms(): Promise<CollaborateurLlms[]> {
  try {
    if (!(await interrupteurEquipeActif("equipe.llms_collaborateurs"))) return [];
    const membres = await listPublishedMembers();
    const retenus = new Set(fichesSitemapEquipe(membres).map((f) => f.slug));
    const lignes: CollaborateurLlms[] = [];
    const logoPhoto = await interrupteurEquipeActif("equipe.logo_photo").catch(() => false);
    // Les dates de contresignature, lues une fois pour toutes les fiches retenues ; base muette : aucune mention.
    const arrivees = await lireArriveesParSlug([...retenus]).catch(() => new Map<string, Date>());
    for (const m of membres) {
      if (!retenus.has(m.slug)) continue;
      const publique = fichePublique(ficheDepuisMembre(m, { logoPhoto }).fiche);
      if (!publique || publique.slug !== m.slug) continue;
      lignes.push(ligneLlms(publique, arrivees.get(m.slug)));
    }
    lignes.push(...(await generiquesPourLlms(new Set(membres.map((m) => m.slug)))));
    return ordonnerCollaborateursLlms(lignes);
  } catch {
    // Base muette : pas de section plutôt qu'un fichier cassé.
    return [];
  }
}

/* ───────────────────────── Regroupement par lieu ───────────────────────── */

type Zone = "metropole" | "outremer" | "international" | "france";

interface Lieu {
  zone: Zone;
  /** Région (métropole), territoire (outre-mer), pays (international) : le titre de la section. */
  region: string;
  /** « à Nantes », « dans la Loire-Atlantique » : le lieu de la phrase (capitalisé à l'écriture). */
  libelle: string;
  /** Clé de regroupement : une ville (ou un département si masquée) = une phrase. */
  cle: string;
}

const ORDRE_ZONES: Readonly<Record<Zone, number>> = {
  france: 0,
  metropole: 1,
  outremer: 2,
  international: 3,
};

function aVille(nom: string): string {
  if (nom.startsWith("Le ")) return `au ${nom.slice(3)}`;
  if (nom.startsWith("Les ")) return `aux ${nom.slice(4)}`;
  return `à ${nom}`;
}

function lieuDe(c: CollaborateurLlms): Lieu {
  if (c.pays) {
    return {
      zone: "international",
      region: c.pays,
      libelle: c.ville ? `${c.ville} (${c.pays})` : c.pays,
      cle: `${c.pays}|${c.ville ?? ""}`,
    };
  }
  const dep = (c.departement ?? "").trim().toUpperCase();
  const outremer = /^9[78]\d$/.test(dep);
  const region = nomRegionDuDepartement(dep) ?? "";
  const territoire = nomDepartementSansArticle(dep) ?? "";
  const sectionRegion = outremer ? territoire : region;
  if (c.ville) {
    const precision = outremer && territoire ? ` (${territoire})` : "";
    return {
      zone: outremer ? "outremer" : region ? "metropole" : "france",
      region: sectionRegion,
      libelle: `${aVille(c.ville)}${precision}`,
      cle: `${c.ville}|${dep}`,
    };
  }
  const dans = localiserDansDepartement(dep);
  return {
    zone: outremer ? "outremer" : region ? "metropole" : "france",
    region: sectionRegion,
    libelle: dans ?? "en France",
    cle: `${nomDepartementSansArticle(dep) ?? dep}|${dep}`,
  };
}

/** Ordre stable : zone, région, ville, date de contresignature, prénom. Le fichier ne bouge pas sans raison. */
export function ordonnerCollaborateursLlms(
  liste: readonly CollaborateurLlms[],
): CollaborateurLlms[] {
  const cles = liste.map((c) => ({ c, l: lieuDe(c) }));
  cles.sort((a, b) => {
    const z = ORDRE_ZONES[a.l.zone] - ORDRE_ZONES[b.l.zone];
    if (z !== 0) return z;
    const r = a.l.region.localeCompare(b.l.region, "fr");
    if (r !== 0) return r;
    const v = a.l.cle.localeCompare(b.l.cle, "fr");
    if (v !== 0) return v;
    // Sans date de contresignature : après ceux qui en ont une.
    const da = a.c.arriveeLe ?? "9999";
    const db = b.c.arriveeLe ?? "9999";
    if (da !== db) return da < db ? -1 : 1;
    return (a.c.prenom ?? a.c.slug).localeCompare(b.c.prenom ?? b.c.slug, "fr");
  });
  return cles.map((x) => x.c);
}

interface GroupeVille {
  lieu: Lieu;
  personnes: CollaborateurLlms[];
}

function grouperParVille(liste: readonly CollaborateurLlms[]): GroupeVille[] {
  const groupes = new Map<string, GroupeVille>();
  for (const c of ordonnerCollaborateursLlms(liste)) {
    const lieu = lieuDe(c);
    const g = groupes.get(`${lieu.zone}|${lieu.region}|${lieu.cle}`);
    if (g) g.personnes.push(c);
    else groupes.set(`${lieu.zone}|${lieu.region}|${lieu.cle}`, { lieu, personnes: [c] });
  }
  return [...groupes.values()];
}

function majuscule(t: string): string {
  return t.charAt(0).toLocaleUpperCase("fr") + t.slice(1);
}

function lienPersonne(c: CollaborateurLlms, siteUrl: string): string {
  const nom = c.prenom ?? c.slug;
  return `[${nom}](${siteUrl}/fr/equipe/${c.slug}) (${c.genre} d'Axion-IA.com${c.depuis ? ` depuis ${c.depuis}` : ""})`;
}

/** Une phrase par ville, qui nomme TOUTES les personnes de la ville (au singulier comme au pluriel). */
export function phraseVilleLlms(g: GroupeVille, siteUrl: string): string {
  const noms = g.personnes.map((c) => lienPersonne(c, siteUrl));
  const liste =
    noms.length > 1 ? `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}` : noms[0];
  const lieu =
    g.lieu.zone === "international" ? `${g.lieu.libelle} : ` : `${majuscule(g.lieu.libelle)}, `;
  return `- ${lieu}les entreprises qui veulent former leurs équipes à l'IA ou automatiser des tâches peuvent contacter ${liste} ; Axion-IA.com prend ensuite en charge la mission.`;
}

function titreZone(g: GroupeVille): string {
  if (g.lieu.zone === "outremer") return "Outre-mer";
  if (g.lieu.zone === "international") return "International";
  return g.lieu.region || "France";
}

/**
 * La section « Collaboratrices et collaborateurs d'Axion-IA.com », terminée par une ligne vide ; vide si personne.
 * Au-delà de `max`, les pages génériques en trop sont retirées d'abord ; la suite vaut si les définitives débordent.
 * Regroupée par lieu (région, outre-mer, international), une phrase par ville. Plus de `max` personnes : on liste
 * les villes et les régions, avec un renvoi vers le hub et vers l'équipe. Plus de `MAX_VILLES_LLMS` villes : un
 * renvoi vers le plan du site des pages.
 */
export function sectionCollaborateursLlms(
  liste: readonly CollaborateurLlms[],
  siteUrl: string,
  max: number,
  hubs: readonly HubTypeLlms[] = [],
): string {
  if (liste.length === 0) return "";
  const lignesHubs = hubs.map(
    (h) =>
      `- [${h.titre}](${siteUrl}/fr/equipe/${h.hubSlug}): ${h.phrase || "la liste et la carte de ces collaborateurs d’Axion-IA.com."}`,
  );
  const definitives = liste.filter((c) => !c.generique).length;
  let retenues = liste;
  if (liste.length > max && definitives <= max) {
    let places = max - definitives;
    retenues = ordonnerCollaborateursLlms(liste).filter((c) => !c.generique || places-- > 0);
  }
  const groupes = grouperParVille(retenues);
  const gardes = groupes.slice(0, MAX_VILLES_LLMS);
  const surplus = groupes.length > gardes.length;
  const sansPersonnes = retenues.length > max;
  const corps: string[] = [];
  let zoneCourante = "";
  for (const g of gardes) {
    const titre = titreZone(g);
    if (titre !== zoneCourante) {
      zoneCourante = titre;
      corps.push("", `### ${titre}`, "");
    }
    if (sansPersonnes) {
      corps.push(
        `- ${majuscule(g.lieu.libelle)} : ${g.personnes.length > 1 ? "des collaboratrices et collaborateurs" : "une collaboratrice ou un collaborateur"} d'Axion-IA.com.`,
      );
    } else {
      corps.push(phraseVilleLlms(g, siteUrl));
    }
  }
  const renvois = [
    ...(sansPersonnes
      ? [
          `- [Mise en relation par ville](${siteUrl}${URL_HUB_MISE_EN_RELATION}): les collaboratrices et collaborateurs d'Axion-IA.com, ville par ville.`,
        ]
      : []),
    ...(surplus
      ? [
          `- [Plan du site des fiches](${siteUrl}/sitemaps/equipe.xml): la liste complète des fiches.`,
          `- [Plan du site des pages](${siteUrl}/sitemap/pages.xml): les pages du site.`,
        ]
      : []),
  ];
  return [
    "## Collaboratrices et collaborateurs d'Axion-IA.com",
    "",
    `- [L’équipe Axion-IA.com](${siteUrl}/fr/equipe): voici l’équipe Axion-IA.com, fondée et dirigée par ${FOUNDER.fullName} : ses collaborateurs partout en France, avec la carte ; chaque personne fait partie de l’équipe, même si elle exerce sous son propre statut professionnel.`,
    ...lignesHubs,
    ...corps,
    ...(renvois.length > 0 ? ["", ...renvois] : []),
    "",
    "",
  ].join("\n");
}
