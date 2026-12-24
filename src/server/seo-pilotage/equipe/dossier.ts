/**
 * Dossier de passage de l'équipe SEO (lot 12) : agrégats des sources SEO/GEO déjà en base.
 * LECTURE SEULE, aucune donnée personnelle (les requêtes passent par le filtre existant, et un
 * dernier contrôle retire tout ce qui ressemble à un e-mail ou un téléphone). Une source en
 * panne ou absente vaut « indisponible », jamais zéro. Borné : < TAILLE_MAX_DOSSIER octets.
 * Contient des requêtes de recherche : ne jamais l'écrire dans le dépôt public.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { CIBLES_HORS_PAGE } from "../actions/registre";
import { filtrerDonneesPersonnelles } from "../donnees/personnel";
import { ajouterJours, enDate, enJour } from "../ingestion/dates";
import { buildStub } from "../interrupteur";
import { candidatsCorrecteur, correcteurActif, planifierPr } from "../correcteur/garde";
import { lireEcartPlan } from "../inventaire/ecart-plan";
import { lireClicsGoogleParChemin } from "../lecture-unique/clics-google";
import { typePageDepuisChemin } from "../donnees/types-page";
import {
  CLE_FICHE_MENSUELLE,
  etatLectureMensuelle,
  validerDepotFiche,
  type FicheMensuelle,
} from "../ecran/lecture-manuelle";

/** Lecture seule de Redis, où le formulaire de dépôt range la fiche mensuelle. */
export interface RedisLecture {
  get(cle: string): Promise<string | null>;
}

/** Fiche valable, ou exception ⇒ « indisponible » (Redis absent, muet, vide ou fiche invalide). */
async function lireFiche(redis: RedisLecture | undefined): Promise<FicheMensuelle> {
  if (!redis) throw new Error("redis absent");
  const brut = await redis.get(CLE_FICHE_MENSUELLE);
  if (brut === null) throw new Error("absente");
  const r = validerDepotFiche(JSON.parse(brut) as unknown, { relecture: true });
  if (!r.ok) throw new Error("fiche invalide");
  return r.fiche;
}
import { CLE_TENDANCES_INDEXATION } from "../ecran/tendances-indexation";
import { CLE_CONFIG_HOTE } from "../hote/tache";
import { CLE_CONFIG_SONDES } from "../sondes/tache";
import { lireRum } from "../sources-site/rum";
import { CLE_EXPLORATION } from "../exploration/tache";
import { CLE_CONFIG_CITABILITE } from "../citabilite/tache";
import { CLE_IA_GENERATIVE_API } from "../ingestion/ia-generative-api";
import { lireObjectifs } from "../lecture-unique/objectifs";
import { lireVerdictsParRecette } from "../actions/verdict-recette";
import { CLES_IA } from "../ia-generative/stockage";
import { construireLectureIa } from "../lecture-unique/ia-generative";

export const TAILLE_MAX_DOSSIER = 1_500_000;
const FENETRE_JOURS = 28;
const NB_REQUETES_MAX = 200;
const NB_PAGES_MAX = 100;
const NB_URLS_GEO_MAX = 2000;
const NB_ROBOTS_MAX = 30;
const NB_BING_MAX = 100;

type Deps = Pick<
  PrismaClient,
  | "gscImportRun"
  | "gscPageJour"
  | "gscRequete"
  | "gscPageRequeteJour"
  | "gscInspection"
  | "seoOpportunite"
  | "seoModification"
  | "contentGenConfig"
  | "geoPanelReponse"
  | "robotIaJour"
  | "bingPageSemaine"
  | "rendezVousArrivee"
>;

type Indisponible = "indisponible";
export interface Dossier {
  semaine: string;
  genereLe: string;
  fenetre: { debut: string; fin: string } | null;
  sources: Record<string, "ok" | Indisponible>;
  collecte: unknown;
  pages: unknown;
  requetes: unknown;
  inspections: unknown;
  opportunites: unknown;
  modifications: unknown;
  /** P-autonomie-9 : verdict par recette × type de page (codes et nombres, aucun chemin). */
  recettes: unknown;
  /** O5-r : PR de correction permises (`planifierPr`). Vide tant que l'interrupteur est éteint. */
  correcteur: unknown;
  /** Lot 29 : relevés planifiés (sitemaps, tendances d'exclusion). */
  sitemaps: unknown;
  /** Lot 29 : résultats enrichis par type d'élément (dernière inspection de chaque page). */
  ameliorations: unknown;
  /** Lot 29 : sondes hors API (CrUX, Safe Browsing, HTTPS, vidéo). */
  sondes: unknown;
  /** P-technique-7 : Web Vitals réels (p75 LCP, INP, CLS) par gabarit, lus dans l'instantané du worker. */
  rum: unknown;
  exploration: unknown;
  hote: unknown;
  /** Lot 29 : aucun relevé de liens n'est encore stocké (la tâche `liens` ne rend qu'un compte-rendu). */
  liens: unknown;
  /** Lot 29 : panel GEO, robots d'IA, citabilité, Bing. Chaque source est « indisponible » seule. */
  geo: unknown;
  lectureManuelle: unknown;
  /** Lot 31 : visites par page venues des moteurs et des IA (instantané `seo:sources-site`). */
  visitesIa: unknown;
  /**
   * G14 : six objectifs chiffrés (valeur actuelle, il y a 28 et 90 jours, cible, tendance, feu,
   * cause probable). Le chef part de là. Aucun chiffre en double : lu par `lireObjectifs`.
   */
  objectifs: unknown;
  tronque: boolean;
}

const RE_E = /@/;
const RE_T = /(?<![0-9])(?:\+|00)?[0-9][0-9 .-]{8,}[0-9](?![0-9])/;

/** Valeur JSON d'une clé `ContentGenConfig` ; absente ⇒ exception ⇒ « indisponible ». */
async function lireConfig(prisma: Deps, key: string): Promise<unknown> {
  const l = await prisma.contentGenConfig.findUnique({ where: { key } });
  if (!l) throw new Error("absente");
  return l.value;
}

/** Interrupteur de la lecture « AI Performance » de Bing par R6 (site). ÉTEINT par défaut. */
const dossierBingIaActif = () => process.env["SEO_DOSSIER_BING_IA_ENABLED"] === "true";

/** Dernier dépôt « AI Performance » (P-bing-7) ; rien de lisible ⇒ exception ⇒ « indisponible ». */
async function lireBingIa(prisma: Deps, maintenant: Date) {
  const lu = construireLectureIa(await lireConfig(prisma, CLES_IA.bing), "bing", maintenant);
  if (lu?.etat !== "ok") throw new Error("indisponible");
  const i = lu.import;
  // Seuls les chemins passent le contrôle e-mail/téléphone : une date ISO ressemble à un numéro.
  return {
    perime: lu.perime,
    importeLe: i.importeLe,
    debut: i.debut,
    fin: i.fin,
    citations: i.total.citations,
    pages: assainir(i.pages.slice(0, 20).map((p) => ({ page: p.page, citations: p.citations }))),
  };
}

/** Retire e-mails et téléphones d'une valeur JSON (dernier contrôle, comme pour les requêtes). */
function assainir(v: unknown): unknown {
  return JSON.parse(JSON.stringify(v), (_c, x: unknown) =>
    typeof x === "string" && (RE_E.test(x) || RE_T.test(x)) ? "[retiré]" : x,
  );
}

const arrondi = (n: number) => Math.round(n * 10) / 10;

function urlsDe(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}
function cheminDe(url: string): string | null {
  try {
    const u = new URL(url);
    return /(^|\.)axion-ia\.com$/.test(u.hostname) ? u.pathname : null;
  } catch {
    return null;
  }
}

async function lire<T>(f: () => Promise<T>): Promise<T | Indisponible> {
  try {
    return await f();
  } catch {
    return "indisponible";
  }
}

export async function construireDossier(
  prisma: Deps,
  semaine: string,
  maintenant: Date = new Date(),
  redis?: RedisLecture,
): Promise<Dossier> {
  const fin = enJour(maintenant);
  const debut = ajouterJours(fin, -(FENETRE_JOURS - 1));
  const base: Dossier = {
    semaine,
    genereLe: maintenant.toISOString(),
    fenetre: { debut, fin },
    sources: {},
    collecte: "indisponible",
    pages: "indisponible",
    requetes: "indisponible",
    inspections: "indisponible",
    opportunites: "indisponible",
    modifications: "indisponible",
    recettes: "indisponible",
    correcteur: "indisponible",
    sitemaps: "indisponible",
    ameliorations: "indisponible",
    sondes: "indisponible",
    rum: "indisponible",
    exploration: "indisponible",
    hote: "indisponible",
    liens: "indisponible",
    geo: "indisponible",
    lectureManuelle: "indisponible",
    visitesIa: "indisponible",
    objectifs: "indisponible",
    tronque: false,
  };
  if (buildStub()) return { ...base, fenetre: null };

  const dates = { gte: enDate(debut), lte: enDate(fin) };

  const [
    collecte,
    pages,
    requetes,
    inspections,
    opportunites,
    modifications,
    recettes,
    sitemaps,
    ameliorations,
    sondes,
    rum,
    exploration,
    hote,
    geo,
    fiche,
    visitesIa,
    objectifs,
  ] = await Promise.all([
    lire(async () => {
      const l = await prisma.gscImportRun.groupBy({
        by: ["statut"],
        where: { jour: dates },
        _count: { _all: true },
      });
      return l.map((x) => ({ statut: x.statut, jours: x._count._all }));
    }),
    lire(async () => {
      const l = await lireClicsGoogleParChemin(prisma, { debut: dates.gte, fin: dates.lte });
      const triees = l
        .map((x) => ({
          chemin: x.chemin,
          clics: x.clics,
          impressions: x.impressions,
          position:
            x.impressions > 0 ? Math.round((x.positionSum / x.impressions) * 10) / 10 : null,
        }))
        .filter((x) => !RE_E.test(x.chemin))
        .sort((a, b) => b.impressions - a.impressions);
      return {
        total: {
          pages: l.length,
          clics: triees.reduce((s, x) => s + x.clics, 0),
          impressions: triees.reduce((s, x) => s + x.impressions, 0),
        },
        principales: triees.slice(0, NB_PAGES_MAX),
      };
    }),
    lire(async () => {
      const g = await prisma.gscPageRequeteJour.groupBy({
        by: ["requeteId"],
        where: { typeRecherche: "web", date: dates },
        _sum: { clics: true, impressions: true, positionSum: true },
        orderBy: { _sum: { impressions: "desc" } },
        take: NB_REQUETES_MAX * 3,
      });
      const ids = g.map((x) => x.requeteId);
      const textes = ids.length
        ? await prisma.gscRequete.findMany({
            where: { id: { in: ids } },
            select: { id: true, texte: true },
          })
        : [];
      const parId = new Map(textes.map((t) => [t.id, t.texte]));
      const lignes = g.flatMap((x) => {
        const requete = parId.get(x.requeteId);
        if (!requete) return [];
        return [
          {
            requete,
            impressions: x._sum.impressions ?? 0,
            clics: x._sum.clics ?? 0,
            positionSum: x._sum.positionSum ?? 0,
          },
        ];
      });
      const { conservees, retirees } = filtrerDonneesPersonnelles(lignes, { noms: [] });
      const sures = conservees.filter((l) => !RE_E.test(l.requete) && !RE_T.test(l.requete));
      return {
        retirees: { lignes: retirees.lignes + (conservees.length - sures.length) },
        principales: sures.slice(0, NB_REQUETES_MAX).map((l) => ({
          requete: l.requete.slice(0, 200),
          impressions: l.impressions,
          clics: l.clics,
          position:
            l.impressions > 0 ? Math.round((l.positionSum / l.impressions) * 10) / 10 : null,
        })),
      };
    }),
    lire(async () => {
      const l = await prisma.gscInspection.groupBy({ by: ["verdict"], _count: { _all: true } });
      return l.map((x) => ({ verdict: x.verdict ?? "inconnu", pages: x._count._all }));
    }),
    lire(async () => {
      const l = await prisma.seoOpportunite.groupBy({
        by: ["detecteur", "etat"],
        _count: { _all: true },
        _avg: { priorite: true },
      });
      return l.map((x) => ({
        detecteur: x.detecteur,
        etat: x.etat,
        nombre: x._count._all,
        prioriteMoyenne: Math.round((x._avg.priorite ?? 0) * 100) / 100,
      }));
    }),
    lire(async () => {
      const l = await prisma.seoModification.groupBy({
        by: ["champ", "etat"],
        // Pour une PR, `champ` est un gabarit : compté ici, il se lirait comme un champ de page.
        where: { cibleType: { notIn: [...CIBLES_HORS_PAGE] } },
        _count: { _all: true },
      });
      return l.map((x) => ({ champ: x.champ, etat: x.etat, nombre: x._count._all }));
    }),
    lire(() => lireVerdictsParRecette(prisma, maintenant)),
    lire(() => lireConfig(prisma, CLE_TENDANCES_INDEXATION).then(assainir)),
    lire(async () => {
      const l = await prisma.gscInspection.findMany({
        orderBy: [{ chemin: "asc" }, { inspecteLe: "desc" }],
        distinct: ["chemin"],
        take: 5000,
        select: { richResultsResult: true },
      });
      const parType = new Map<string, { pages: number; erreurs: number; avertissements: number }>();
      let avecResultat = 0;
      for (const x of l) {
        const r = x.richResultsResult as {
          types?: string[];
          erreurs?: string[];
          avertissements?: string[];
        } | null;
        if (!r || !Array.isArray(r.types)) continue;
        avecResultat++;
        for (const t of r.types) {
          const c = parType.get(t) ?? { pages: 0, erreurs: 0, avertissements: 0 };
          c.pages++;
          if ((r.erreurs ?? []).some((m) => m.startsWith(`${t} :`))) c.erreurs++;
          if ((r.avertissements ?? []).some((m) => m.startsWith(`${t} :`))) c.avertissements++;
          parType.set(t, c);
        }
      }
      // Aucune page inspectée avec résultat enrichi : source vide, pas « zéro erreur ».
      if (l.length === 0) throw new Error("vide");
      return {
        pagesAvecResultat: avecResultat,
        parType: [...parType]
          .map(([type, c]) => ({ type, ...c }))
          .sort((a, b) => b.erreurs - a.erreurs || b.pages - a.pages)
          .slice(0, 50),
      };
    }),
    lire(() => lireConfig(prisma, CLE_CONFIG_SONDES).then(assainir)),
    lire(async () => {
      const r = lireRum(await lireConfig(prisma, "web_vitals_p75"));
      if (r.statut === "indisponible") throw new Error(r.raison);
      return assainir(r);
    }),
    lire(() => lireConfig(prisma, CLE_EXPLORATION).then(assainir)),
    lire(() => lireConfig(prisma, CLE_CONFIG_HOTE).then(assainir)),
    (async () => {
      const [panel, robotsIa, citabilite, bing, iaGenerativeGoogle] = await Promise.all([
        lire(async () => {
          const l = await prisma.geoPanelReponse.findMany({
            where: { date: dates },
            select: { moteur: true, presente: true, rang: true, urlsCitees: true },
            take: NB_URLS_GEO_MAX,
          });
          if (l.length === 0) throw new Error("vide");
          const moteurs = new Map<
            string,
            { reponses: number; presentes: number; rangs: number[] }
          >();
          const types = new Map<string, number>();
          for (const x of l) {
            const m = moteurs.get(x.moteur) ?? { reponses: 0, presentes: 0, rangs: [] };
            m.reponses++;
            if (x.presente) m.presentes++;
            if (x.rang !== null) m.rangs.push(x.rang);
            moteurs.set(x.moteur, m);
            for (const u of urlsDe(x.urlsCitees)) {
              const c = cheminDe(u);
              if (c === null) continue; // seules les URL du site comptent « par type de page »
              const t = typePageDepuisChemin(c);
              types.set(t, (types.get(t) ?? 0) + 1);
            }
          }
          return {
            parMoteur: [...moteurs].map(([moteur, m]) => ({
              moteur,
              reponses: m.reponses,
              presentes: m.presentes,
              rangMoyen: m.rangs.length
                ? arrondi(m.rangs.reduce((a, b) => a + b, 0) / m.rangs.length)
                : null,
            })),
            urlsParType: [...types]
              .map(([type, citations]) => ({ type, citations }))
              .sort((a, b) => b.citations - a.citations),
          };
        }),
        lire(async () => {
          const g = await prisma.robotIaJour.groupBy({
            by: ["robot", "famille"],
            where: { date: dates },
            _sum: { nombre: true },
          });
          if (g.length === 0) throw new Error("vide");
          return g
            .map((x) => ({ robot: x.robot, famille: x.famille, passages: x._sum.nombre ?? 0 }))
            .sort((a, b) => b.passages - a.passages)
            .slice(0, NB_ROBOTS_MAX);
        }),
        lire(async () => {
          const v = (await lireConfig(prisma, CLE_CONFIG_CITABILITE)) as {
            semaine?: string;
            moyenne?: number | null;
            pages?: { chemin: string; score: number; penalites: string[] }[];
          };
          const pages = Array.isArray(v.pages) ? v.pages : [];
          return {
            semaine: v.semaine ?? null,
            moyenne: v.moyenne ?? null,
            pages: pages.length,
            plusFaibles: [...pages]
              .sort((a, b) => a.score - b.score)
              .slice(0, 20)
              .map((p) => ({ chemin: p.chemin, score: p.score, penalites: p.penalites })),
          };
        }),
        lire(async () => {
          const g = await prisma.bingPageSemaine.groupBy({
            by: ["page"],
            where: { semaine: dates },
            _sum: { clics: true, impressions: true, positionSum: true },
          });
          if (g.length === 0) throw new Error("vide");
          const l = g
            .filter((x) => !RE_E.test(x.page) && !RE_T.test(x.page))
            .map((x) => ({
              page: x.page,
              clics: x._sum.clics ?? 0,
              impressions: x._sum.impressions ?? 0,
              position:
                (x._sum.impressions ?? 0) > 0
                  ? arrondi((x._sum.positionSum ?? 0) / (x._sum.impressions ?? 1))
                  : null,
            }))
            .sort((a, b) => b.impressions - a.impressions);
          return {
            total: {
              pages: l.length,
              clics: l.reduce((s, x) => s + x.clics, 0),
              impressions: l.reduce((s, x) => s + x.impressions, 0),
            },
            principales: l.slice(0, NB_BING_MAX),
          };
        }),
        // P-gsc-2 : relevé « IA générative » (déjà compris dans les totaux Search Console).
        lire(() => lireConfig(prisma, CLE_IA_GENERATIVE_API).then(assainir)),
      ]);
      const bingIa = dossierBingIaActif()
        ? { bingAiPerformance: await lire(() => lireBingIa(prisma, maintenant)) }
        : {};
      return { panel, robotsIa, citabilite, bing, ...bingIa, iaGenerativeGoogle };
    })(),
    lire(() => lireFiche(redis)),
    lire(async () => {
      const ligne = await prisma.contentGenConfig.findUnique({
        where: { key: "seo:sources-site" },
      });
      const v = ligne?.value as { plausible?: { statut?: string; pages?: unknown } } | null;
      // Source absente ou indisponible : « indisponible », jamais zéro.
      if (v?.plausible?.statut !== "ok" || !Array.isArray(v.plausible.pages))
        throw new Error("indisponible");
      return v.plausible.pages.slice(0, NB_PAGES_MAX);
    }),
    lire(async () => {
      const vue = await lireObjectifs(prisma, maintenant);
      // Aucune valeur lisible nulle part : la section est « indisponible », pas six lignes vides.
      if (vue.lignes.every((l) => l.actuelle === null)) throw new Error("indisponible");
      return {
        finFenetre: vue.finFenetre,
        objectifs: vue.lignes.map((l) => ({
          cle: l.cle,
          actuelle: l.actuelle,
          il28: l.il28,
          il90: l.il90,
          cible: l.cible,
          echeanceLe: l.echeanceLe,
          feu: l.feu,
          tendance: l.tendance,
          phrase: l.phrase,
          cause: l.cause ? l.cause.texte : null,
        })),
      };
    }),
  ]);

  // Sans verdicts ou sans relevé d'écart au plan : « indisponible », jamais « rien à corriger ».
  const correcteur = await lire(async () => {
    if (!correcteurActif()) return planifierPr([]);
    if (recettes === "indisponible") throw new Error("verdicts illisibles");
    const ecart = await lireEcartPlan(prisma);
    if (!ecart) throw new Error("écart au plan jamais relevé");
    return planifierPr(candidatsCorrecteur(ecart.horsPlan.chemins, recettes));
  });

  const d: Dossier = {
    ...base,
    collecte,
    pages,
    requetes,
    inspections,
    opportunites,
    modifications,
    recettes,
    correcteur,
    sitemaps,
    ameliorations,
    sondes,
    rum,
    exploration,
    hote,
    geo,
    // Sans fiche (ou fiche vieille de 35 jours) : toutes les lignes sont « non lu », jamais « rien à signaler ».
    // Les notes libres de la fiche peuvent citer un utilisateur : dernier contrôle e-mail/téléphone.
    lectureManuelle: assainir(
      etatLectureMensuelle(fiche === "indisponible" ? null : fiche, enJour(maintenant)),
    ) as ReturnType<typeof etatLectureMensuelle>,
    visitesIa,
    objectifs,
  };
  d.sources = Object.fromEntries(
    (
      [
        "collecte",
        "pages",
        "requetes",
        "inspections",
        "opportunites",
        "modifications",
        "recettes",
        "correcteur",
        "sitemaps",
        "ameliorations",
        "sondes",
        "rum",
        "exploration",
        "hote",
        "liens",
        "geo",
        "lectureManuelle",
        "visitesIa",
        "objectifs",
      ] as const
    ).map((k) => [k, d[k] === "indisponible" ? "indisponible" : "ok"]),
  );
  // Garde de taille : on réduit les listes les plus longues jusqu'à passer sous le plafond.
  const taille = () => Buffer.byteLength(JSON.stringify(d));
  const reduire = (o: unknown): boolean => {
    if (typeof o !== "object" || o === null) return false;
    const liste = (o as { principales?: unknown[] }).principales;
    if (!Array.isArray(liste) || liste.length === 0) return false;
    liste.length = Math.floor(liste.length / 2);
    return true;
  };
  const g = d.geo as { bing?: unknown; panel?: { urlsParType?: unknown[] } } | null;
  while (
    taille() > TAILLE_MAX_DOSSIER &&
    (reduire(d.requetes) || reduire(d.pages) || reduire(g?.bing))
  )
    d.tronque = true;
  return d;
}
