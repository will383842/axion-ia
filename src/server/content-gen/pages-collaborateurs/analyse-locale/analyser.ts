/**
 * Analyste local (lot 8 « Ma page web », tâche `analyse_locale` de la file `equipe-textes`).
 * Entrées toutes internes : fiche, villes du département, requêtes Search Console déjà en base,
 * mémoire des analyses des autres fiches. Seul le fournisseur IA déjà utilisé est appelé.
 * Aucun nom, aucune coordonnée dans la consigne envoyée, dans les journaux ni dans `constats` :
 * identifiants et codes seulement. Le plan est rangé dans `TeamPageAmelioration.constats` (nature
 * `analyse_locale`) : pas de migration.
 */
import { getVillesCoreByDepartement, getVilleCore } from "@/content/villes/core";
import { nomDepartement } from "@/lib/equipe/departements";
import { prisma } from "@/lib/prisma";
import { filtrerDonneesPersonnelles } from "@/server/seo-pilotage/donnees/personnel";
import { computeClaudeCost } from "@/server/clients/claude-search";
import { interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { enregistrerCout, verifierPlafonds } from "@/server/equipe/textes/plafonds";
import { parseLlmJsonSafe } from "../../shared/parse-llm-json";
import { appelerModele, ErreurModele, type AppelModele, type ReponseModele } from "../appel-modele";
import { reponsesBrutes } from "../similarite";
import {
  ESSAIS_MAX,
  MAX_TOKENS_ANALYSE,
  MODELE_ANALYSE,
  SCHEMA_ANALYSE,
  CONSIGNE_ANALYSE_V2,
  VERSION_CONSIGNE_ANALYSE_V2,
  construireMessageAnalyse,
  type EntreesAnalyse,
} from "./consigne";
import { validerPlan, type CodePlan, type PlanLocal } from "./plan";

export const NATURE_ANALYSE = "analyse_locale";
export type IssueAnalyseLocale = "terminee" | "repli" | "ignoree" | "eteinte";

const SEMAINES_GSC = 12;
const REQUETES_MAX = 30;
const VILLES_PROCHES_MAX = 8;
const MEMOIRE_MAX = 40;

export interface DepsAnalyse {
  db: typeof prisma;
  appelerModele: (a: AppelModele) => Promise<ReponseModele>;
  interrupteurActif: () => Promise<boolean>;
  maintenant?: () => Date;
}

const defaut = (): DepsAnalyse => ({
  db: prisma,
  appelerModele,
  interrupteurActif: () => interrupteurEquipeActif("equipe.analyse_locale"),
});

function objet(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

function listeTexte(v: unknown, max: number): string[] {
  const brut = Array.isArray(v) ? v : typeof v === "string" ? [v] : [];
  return brut
    .filter((x): x is string => typeof x === "string")
    .map((x) => x.trim())
    .filter((x) => x !== "" && x.length <= 80)
    .slice(0, max);
}

/** Une requête de recherche ne passe au modèle que si elle ne ressemble pas à une donnée personnelle. */
export function requetePropre(t: string): boolean {
  return t.length >= 3 && t.length <= 80 && !/@|https?:|www\.|\d[\d\s.-]{7,}\d/i.test(t);
}

function planDepuisConstats(
  c: unknown,
): { motsCles: string[]; angle: string; villes: string[] } | null {
  const o = objet(c);
  const mc = o["motsCles"];
  if (!Array.isArray(mc) || typeof o["angle"] !== "string") return null;
  return {
    motsCles: mc.filter((x): x is string => typeof x === "string"),
    angle: o["angle"],
    villes: Array.isArray(o["villes"])
      ? o["villes"].filter((x): x is string => typeof x === "string")
      : [],
  };
}

/** Dernière analyse terminée de chaque autre fiche (hors retirées), par département puis ailleurs. */
export async function lireMemoire(
  db: typeof prisma,
  memberId: string,
  departementCode: string,
): Promise<{
  departement: Array<{ motsCles: string[]; angle: string }>;
  france: Array<{ motsCles: string[]; angle: string }>;
}> {
  const base = {
    nature: NATURE_ANALYSE,
    etat: "terminee",
    memberId: { not: memberId },
  } as const;
  const choisir = (
    lignes: ReadonlyArray<{ constats: unknown }>,
  ): Array<{ motsCles: string[]; angle: string }> =>
    lignes
      .map((l) => planDepuisConstats(l.constats))
      .filter((p): p is NonNullable<typeof p> => p !== null)
      .map(({ motsCles, angle }) => ({ motsCles, angle }));
  const dept = await db.teamPageAmelioration.findMany({
    where: { ...base, member: { departmentCode: departementCode, status: { not: "retire" } } },
    orderBy: { creeLe: "desc" },
    distinct: ["memberId"],
    take: MEMOIRE_MAX,
    select: { constats: true },
  });
  const france = await db.teamPageAmelioration.findMany({
    where: {
      ...base,
      member: { departmentCode: { not: departementCode }, status: { not: "retire" } },
    },
    orderBy: { creeLe: "desc" },
    distinct: ["memberId"],
    take: MEMOIRE_MAX,
    select: { constats: true },
  });
  return { departement: choisir(dept), france: choisir(france) };
}

/** Prénoms et noms de structure de TOUTES les fiches (jamais envoyés, servent seulement à filtrer). */
export async function lireNomsFiches(db: typeof prisma): Promise<string[]> {
  const fiches = await db.teamMember.findMany({
    select: { firstName: true, organizationName: true },
    take: 20_000,
  });
  const noms = new Set<string>();
  for (const f of fiches) {
    for (const n of [f.firstName, f.organizationName]) {
      const t = (n ?? "").trim();
      if (t) noms.add(t);
    }
  }
  return [...noms];
}

/** Mots (3 lettres au moins) des slugs des pages servies : une requête qui en contient un est écartée. */
function motsDesSlugs(slugs: ReadonlyArray<string>): Set<string> {
  return new Set(
    slugs.flatMap((s) =>
      s
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((m) => m.length >= 3),
    ),
  );
}

/** Requêtes Search Console des pages publiées du département, sur les dernières semaines. */
export async function lireRequetes(
  db: typeof prisma,
  departementCode: string,
  maintenant: Date,
): Promise<Array<{ texte: string; impressions: number }>> {
  const pages = await db.teamMember.findMany({
    where: { departmentCode: departementCode, status: "publie" },
    select: { slug: true },
    take: 200,
  });
  if (pages.length === 0) return [];
  const noms = await lireNomsFiches(db);
  const motsSlug = motsDesSlugs(pages.map((p) => p.slug));
  const chemins = pages.flatMap((p) => [`/fr/equipe/${p.slug}`, `/equipe/${p.slug}`]);
  const depuis = new Date(maintenant.getTime() - SEMAINES_GSC * 7 * 86_400_000);
  const groupes = await db.gscPageRequeteSemaine.groupBy({
    by: ["requeteId"],
    where: { chemin: { in: chemins }, semaine: { gte: depuis } },
    _sum: { impressions: true },
    orderBy: { _sum: { impressions: "desc" } },
    take: REQUETES_MAX * 2,
  });
  if (groupes.length === 0) return [];
  const textes = await db.gscRequete.findMany({
    where: { id: { in: groupes.map((g) => g.requeteId) } },
    select: { id: true, texte: true },
  });
  const parId = new Map(textes.map((t) => [t.id, t.texte] as const));
  const candidates = groupes
    .map((g) => ({
      requete: parId.get(g.requeteId) ?? "",
      impressions: g._sum.impressions ?? 0,
      clics: 0,
    }))
    .filter((r) => requetePropre(r.requete));
  // Données personnelles : prénoms et noms de toutes les fiches, puis mots du slug de la page.
  const { conservees } = filtrerDonneesPersonnelles(candidates, { noms });
  return conservees
    .filter((r) => {
      const mots = r.requete
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .split(/[^a-z0-9]+/);
      return !mots.some((m) => motsSlug.has(m));
    })
    .map((r) => ({ texte: r.requete, impressions: r.impressions }))
    .slice(0, REQUETES_MAX);
}

function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** Villes proches à citer : seulement si la personne affiche sa ville (règle RGPD B1), sinon aucune. */
export function villesProches(
  departementCode: string,
  citySlug: string | null,
  afficherVille: boolean,
): string[] {
  if (!afficherVille) return [];
  const propre = citySlug ? getVilleCore(citySlug) : undefined;
  const autres = getVillesCoreByDepartement(departementCode).filter((v) => v.slug !== citySlug);
  const tri = propre
    ? [...autres].sort((a, b) => distanceKm(propre.geo, a.geo) - distanceKm(propre.geo, b.geo))
    : [...autres].sort((a, b) => b.population - a.population);
  return tri.slice(0, VILLES_PROCHES_MAX).map((v) => v.nameFr);
}

function codeCourt(e: unknown): string {
  return e instanceof ErreurModele ? e.code : "inconnue";
}

export async function executerAnalyseLocale(
  ameliorationId: string,
  deps: DepsAnalyse = defaut(),
): Promise<IssueAnalyseLocale> {
  const { db } = deps;
  const maintenant = deps.maintenant ? deps.maintenant() : new Date();

  // 1. idempotence : une ligne de la bonne nature, en attente
  const ligne = await db.teamPageAmelioration.findUnique({
    where: { id: ameliorationId },
    select: { id: true, memberId: true, etat: true, nature: true },
  });
  if (!ligne || ligne.nature !== NATURE_ANALYSE || ligne.etat !== "en_attente") return "ignoree";

  // 2. interrupteur : éteint = aucune lecture de fiche, aucun appel au modèle
  if (!(await deps.interrupteurActif())) {
    await db.teamPageAmelioration.updateMany({
      where: { id: ameliorationId, etat: "en_attente" },
      data: { etat: "eteinte", termineLe: maintenant },
    });
    return "eteinte";
  }

  // 3. prise conditionnelle
  const prise = await db.teamPageAmelioration.updateMany({
    where: { id: ameliorationId, etat: "en_attente" },
    data: { etat: "en_cours", commenceLe: maintenant },
  });
  if (prise.count !== 1) return "ignoree";

  const memberId = ligne.memberId;
  const replier = async (motif: string, erreur?: string): Promise<"repli"> => {
    await db.teamPageAmelioration.updateMany({
      where: { id: ameliorationId, etat: "en_cours" },
      data: {
        etat: "repli",
        motif: motif.slice(0, 40),
        ...(erreur ? { erreur: erreur.slice(0, 200) } : {}),
        termineLe: new Date(),
      },
    });
    await db.teamMemberEvent.create({
      data: {
        memberId,
        action: "analyse_locale_repli",
        actor: "systeme",
        details: { amelioration: ameliorationId, etat: "repli", motif },
      },
    });
    return "repli";
  };

  try {
    const m = await db.teamMember.findUnique({
      where: { id: memberId },
      select: {
        id: true,
        citySlug: true,
        departmentCode: true,
        afficherVille: true,
        jobTitle: true,
        bioMd: true,
        categoryAnswers: true,
      },
    });
    if (!m || !m.departmentCode) return await replier("fiche_sans_lieu");
    const departement = nomDepartement(m.departmentCode);
    if (!departement) return await replier("fiche_sans_lieu");

    const brutes = reponsesBrutes(m);
    const secteurs = [1, 2, 3]
      .map((n) => (brutes[`secteur_${n}_nom`] ?? "").trim())
      .filter((s) => s !== "");
    const categorie = objet(objet(m.categoryAnswers)["categorie"]);
    const commun = objet(objet(m.categoryAnswers)["commun"]);
    // Lot 2b (non fusionné) : liste fermée facultative ; absente = aucun type.
    const typesEntreprises = listeTexte(
      categorie["types_entreprises"] ?? commun["types_entreprises"],
      8,
    );

    const nomVille = m.citySlug ? (getVilleCore(m.citySlug)?.nameFr ?? null) : null;
    const ville = m.afficherVille ? nomVille : null;
    const proches = villesProches(m.departmentCode, m.citySlug, m.afficherVille);
    const [memoire, requetes, nomsConnus] = await Promise.all([
      lireMemoire(db, memberId, m.departmentCode),
      lireRequetes(db, m.departmentCode, maintenant),
      lireNomsFiches(db),
    ]);

    const entrees: EntreesAnalyse = {
      departement,
      ville,
      villesProches: proches,
      secteurs,
      typesEntreprises,
      requetes,
      prisDepartement: memoire.departement,
      prisFrance: memoire.france,
    };
    const ctx = {
      villesAutorisees: proches,
      villeMasquee: m.afficherVille ? null : nomVille,
      prisDepartement: memoire.departement.map((p) => p.motsCles.slice(0, 1)),
      grenobleAutorise: /^grenoble$/i.test(ville ?? ""),
      nomsConnus,
      textesPersonne: [
        ...Object.values(brutes),
        ...secteurs,
        ...typesEntreprises,
        m.jobTitle ?? "",
        m.bioMd ?? "",
      ],
    };

    // 4. appels au modèle : ESSAIS_MAX au plus (garde-fou anti-boucle), coût relevé à chaque appel
    let plan: PlanLocal | null = null;
    let dernierCode: CodePlan | "illisible" = "illisible";
    let essais = 0;
    for (let i = 0; i < ESSAIS_MAX && plan === null; i++) {
      // Ligne reprise par le chef (expiration) ou autrement sortie de « en_cours » : plus aucun appel payant.
      const courante = await db.teamPageAmelioration.findUnique({
        where: { id: ameliorationId },
        select: { etat: true },
      });
      if (!courante || courante.etat !== "en_cours") return "ignoree";
      const message = construireMessageAnalyse(
        entrees,
        i === 0 ? undefined : `essai précédent refusé : ${dernierCode}`,
      );
      // Plafonds (page et mois) vérifiés AVANT chaque appel, avec le coût maximal possible de cet appel.
      const coutMax = computeClaudeCost(
        MODELE_ANALYSE,
        Math.ceil((CONSIGNE_ANALYSE_V2.length + message.length) / 3),
        MAX_TOKENS_ANALYSE,
      );
      const plafond = await verifierPlafonds(memberId, coutMax, maintenant, db);
      if (!plafond.ok) return await replier(plafond.motif);
      essais++;
      const rep = await deps.appelerModele({
        modele: MODELE_ANALYSE,
        systeme: CONSIGNE_ANALYSE_V2,
        message,
        maxTokens: MAX_TOKENS_ANALYSE,
        effort: "high",
        schema: SCHEMA_ANALYSE,
      });
      await enregistrerCout(
        {
          memberId,
          ameliorationId,
          model: MODELE_ANALYSE,
          jetonsEntree: rep.jetonsEntree,
          jetonsSortie: rep.jetonsSortie,
          coutUsd: computeClaudeCost(MODELE_ANALYSE, rep.jetonsEntree, rep.jetonsSortie),
        },
        db,
      );
      const brut = parseLlmJsonSafe<unknown>(rep.texte);
      if (brut === null || brut === undefined) {
        dernierCode = "illisible";
        continue;
      }
      const r = validerPlan(brut, ctx);
      if (r.ok) plan = r.plan;
      else dernierCode = r.code;
    }
    if (plan === null) return await replier(`plan_${dernierCode}`);

    // 5. écriture : plan et trace, sans aucun nom
    let ecrit = false;
    await db.$transaction(async (tx) => {
      // Prise conditionnelle : une ligne déjà reprise par le chef (expirée) ne reçoit jamais de plan.
      const r = await tx.teamPageAmelioration.updateMany({
        where: { id: ameliorationId, etat: "en_cours" },
        data: {
          etat: "terminee",
          modeleRedaction: MODELE_ANALYSE,
          versionConsigne: VERSION_CONSIGNE_ANALYSE_V2,
          constats: { ...plan, departement: m.departmentCode, essais } as object,
          termineLe: new Date(),
        },
      });
      if (r.count !== 1) return;
      ecrit = true;
      await tx.teamMemberEvent.create({
        data: {
          memberId,
          action: "analyse_locale_terminee",
          actor: "systeme",
          details: { amelioration: ameliorationId, etat: "terminee", essais },
        },
      });
    });
    return ecrit ? "terminee" : "ignoree";
  } catch (e) {
    const code = codeCourt(e);
    try {
      await db.teamPageAmelioration.updateMany({
        where: { id: ameliorationId, etat: "en_cours" },
        data: { etat: "repli", erreur: code.slice(0, 200), termineLe: new Date() },
      });
    } catch {
      /* l'état reste « en_cours » */
    }
    throw new Error("equipe-textes : échec " + code);
  }
}

/**
 * Plan terminé d'une fiche. Avec `analyseId` : SEUL le plan de cette analyse (celle du cycle courant du chef) ;
 * sans : le dernier plan terminé, tous cycles confondus. Aucun nom.
 */
export async function lirePlanLocal(
  memberId: string,
  db: typeof prisma = prisma,
  analyseId?: string,
): Promise<PlanLocal | null> {
  const l = await db.teamPageAmelioration.findFirst({
    where: {
      memberId,
      nature: NATURE_ANALYSE,
      etat: "terminee",
      ...(analyseId !== undefined ? { id: analyseId } : {}),
    },
    orderBy: { creeLe: "desc" },
    select: { constats: true },
  });
  const p = l ? planDepuisConstats(l.constats) : null;
  return p ? { motsCles: p.motsCles, angle: p.angle, villes: p.villes } : null;
}

/** Pose une demande d'analyse (ligne `en_attente`). L'émission de la tâche relève du chef (lot 5). */
export async function demanderAnalyseLocale(
  memberId: string,
  demandeePar: string,
  db: typeof prisma = prisma,
): Promise<string> {
  const l = await db.teamPageAmelioration.create({
    data: {
      memberId,
      nature: NATURE_ANALYSE,
      etat: "en_attente",
      origineDemande: "chef",
      demandeePar: demandeePar.slice(0, 64),
    },
    select: { id: true },
  });
  return l.id;
}
