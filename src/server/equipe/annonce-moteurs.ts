/**
 * Annonce des pages d'équipe (définitives et génériques) à IndexNow et Bing : une fois par page, rattrapée chaque jour.
 *
 * ⚠️ Atteint par le WORKER (passage quotidien, tsx hors Next) : ni `server-only`, ni `next/*`.
 * `@/lib/indexnow` n'est chargé qu'au moment d'envoyer. La trace est l'événement `mise_en_ligne_signalee` de la
 * fiche (aucune donnée personnelle) : la mise en ligne depuis la console écrit le même.
 */
import { membresIndexablesEquipe } from "@/lib/equipe/hub";
import { generiquesIndexables, listFichesProvisoires } from "@/lib/equipe/provisoire-lecture";
import { cheminsZoneCollaborateur } from "@/lib/equipe/zone";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

export interface PageAAnnoncer {
  memberId: string;
  slug: string;
  /** Chemins de région et de ville (`cheminsZoneCollaborateur`). */
  zone: ReadonlyArray<string>;
  page: "generique" | "definitive";
}

type StatutMoteur = "accepte" | "refuse" | "non_tente" | "inconnu";

export interface DepsAnnonce {
  interrupteur?: () => Promise<boolean>;
  signaler?: typeof import("@/lib/indexnow").signalerAuxMoteurs;
}

const ACTION_SIGNALEE = "mise_en_ligne_signalee";
/** Attente maximale du résultat, comme à la mise en ligne depuis la console. */
const ATTENTE_STATUT_MS = 8_000;
/** Au rattrapage, personne n'attend : le lot entier a le temps de répondre. */
const ATTENTE_RATTRAPAGE_MS = 90_000;
/** Mêmes noms que `page-provisoire.ts` (non importé ici : c'est lui qui charge ce module). */
const ACTION_REAFFICHEE = "provisoire.reaffichee";
const ACTION_REVALIDATION_A_FAIRE = "provisoire.revalidation_a_faire";
const ACTION_REVALIDATION_FAITE = "provisoire.revalidation_faite";
const PAGES_PAR_PASSAGE = 100;
const REFUS_MAX = 3;

const interrupteurAllume = (): Promise<boolean> =>
  interrupteurEquipeActif(CLES_EQUIPE.signalementMoteurs);

/** Même liste que `urlsSignalees` (`publier.ts`, module `server-only` : non importable ici). */
function urlsDe(pages: ReadonlyArray<PageAAnnoncer>): string[] {
  return [
    ...new Set(
      pages.flatMap((p) => [
        `${SITE_URL}/fr/equipe/${p.slug}`,
        `${SITE_URL}/fr/equipe`,
        `${SITE_URL}/sitemaps/images-equipe.xml`,
        ...p.zone.map((c) => `${SITE_URL}${c}`),
      ]),
    ),
  ];
}

async function envoyer(
  urls: string[],
  deps: DepsAnnonce,
  attenteMs: number,
): Promise<{ moteurs: boolean; indexnow: StatutMoteur; bing: StatutMoteur }> {
  let signaler: NonNullable<DepsAnnonce["signaler"]>;
  try {
    signaler = deps.signaler ?? (await import("@/lib/indexnow")).signalerAuxMoteurs;
  } catch (err) {
    console.error("[equipe] annonce aux moteurs : module non chargé —", err);
    return { moteurs: false, indexnow: "non_tente", bing: "non_tente" };
  }
  const inconnu = { moteurs: true, indexnow: "inconnu", bing: "inconnu" } as const;
  const host = SITE_URL.replace(/^https?:\/\//, "");
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  try {
    const rapport = await Promise.race([
      signaler(host, process.env["INDEXNOW_KEY"], urls, "equipe"),
      new Promise<null>((r) => {
        minuteur = setTimeout(() => r(null), attenteMs);
      }),
    ]);
    if (!rapport) return inconnu;
    const { indexnow, bing } = rapport;
    return {
      moteurs: true,
      indexnow: indexnow ? (indexnow.accepted ? "accepte" : "refuse") : "non_tente",
      bing:
        bing && bing.configured
          ? bing.failed === 0 && bing.submitted > 0
            ? "accepte"
            : "refuse"
          : "non_tente",
    };
  } catch {
    return inconnu;
  } finally {
    clearTimeout(minuteur);
  }
}

/**
 * Un seul envoi pour toutes les pages, puis un événement par fiche. Interrupteur éteint : rien. Aucun moteur sollicité
 * (clés absentes, module non chargé) : aucune trace. Ne lève jamais.
 */
export async function annoncerPages(
  pages: ReadonlyArray<PageAAnnoncer>,
  deps: DepsAnnonce = {},
  attenteMs: number = ATTENTE_STATUT_MS,
): Promise<{ annoncees: number }> {
  try {
    if (pages.length === 0 || !(await (deps.interrupteur ?? interrupteurAllume)()))
      return { annoncees: 0 };
    const statut = await envoyer(urlsDe(pages), deps, attenteMs);
    if (statut.indexnow === "non_tente" && statut.bing === "non_tente") return { annoncees: 0 };
    for (const p of pages) {
      try {
        await prisma.teamMemberEvent.create({
          data: {
            memberId: p.memberId,
            action: ACTION_SIGNALEE,
            actor: "systeme",
            details: { page: p.page, ...statut },
          },
        });
      } catch (err) {
        console.error("[equipe] annonce aux moteurs : trace non écrite —", err);
      }
    }
    return { annoncees: pages.length };
  } catch (err) {
    console.error("[equipe] annonce aux moteurs : échec inattendu —", err);
    return { annoncees: 0 };
  }
}

type Candidate = PageAAnnoncer & { depuis: Date };

const SELECTION_ZONE = {
  id: true,
  slug: true,
  departmentCode: true,
  citySlug: true,
  afficherVille: true,
} as const;

/**
 * Journal des pages génériques : celles dont le cache public reste à expirer (écartées), et le dernier retour en ligne
 * de chacune (une annonce antérieure ne compte plus).
 */
async function journalGeneriques(
  memberIds: string[],
): Promise<{ aRevalider: Set<string>; reaffichees: Map<string, Date> }> {
  const evenements = await prisma.teamMemberEvent.findMany({
    where: {
      memberId: { in: memberIds },
      action: {
        in: [ACTION_REAFFICHEE, ACTION_REVALIDATION_A_FAIRE, ACTION_REVALIDATION_FAITE],
      },
    },
    select: { memberId: true, createdAt: true, action: true },
  });
  const dernier = (action: string): Map<string, Date> => {
    const m = new Map<string, Date>();
    for (const e of evenements) {
      if (e.action !== action || !e.memberId) continue;
      const d = m.get(e.memberId);
      if (!d || e.createdAt > d) m.set(e.memberId, e.createdAt);
    }
    return m;
  };
  const faites = dernier(ACTION_REVALIDATION_FAITE);
  const aRevalider = new Set<string>();
  for (const [id, le] of dernier(ACTION_REVALIDATION_A_FAIRE)) {
    const faite = faites.get(id);
    if (!faite || faite < le) aRevalider.add(id);
  }
  return { aRevalider, reaffichees: dernier(ACTION_REAFFICHEE) };
}

async function candidates(maintenant: Date): Promise<Candidate[]> {
  const liste: Candidate[] = [];
  if (await generiquesIndexables()) {
    const visibles = await listFichesProvisoires(maintenant);
    if (visibles.length > 0) {
      const membres = await prisma.teamMember.findMany({
        where: { slug: { in: visibles.map((f) => f.slug) } },
        select: SELECTION_ZONE,
      });
      const parSlug = new Map(membres.map((m) => [m.slug, m] as const));
      const journal = await journalGeneriques(membres.map((m) => m.id));
      for (const f of visibles) {
        const m = parSlug.get(f.slug);
        if (!m || journal.aRevalider.has(m.id)) continue;
        const revenue = journal.reaffichees.get(m.id);
        liste.push({
          memberId: m.id,
          slug: f.slug,
          // Le lieu suit la lecture publique : la ville seulement si la page la montre.
          zone: cheminsZoneCollaborateur({
            departmentCode: f.departementCode,
            citySlug: m.citySlug,
            afficherVille: f.ville !== null,
          }),
          page: "generique",
          depuis: revenue && revenue > f.provisoireEnLigneAt ? revenue : f.provisoireEnLigneAt,
        });
      }
    }
  }
  const publiees = await prisma.teamMember.findMany({
    where: { status: "publie", erasureRequestedAt: null },
  });
  // Même filtre que le plan du site : jamais d'annonce d'une adresse que les moteurs ne doivent pas lire.
  const indexables = new Set(membresIndexablesEquipe(publiees).map((m) => m.slug));
  for (const m of publiees) {
    if (!indexables.has(m.slug)) continue;
    liste.push({
      memberId: m.id,
      slug: m.slug,
      zone: cheminsZoneCollaborateur(m),
      page: "definitive",
      depuis: m.validatedAt ?? m.publishedAt ?? new Date(0),
    });
  }
  return liste;
}

/** Une trace compte comme annonce (`accepte`, `inconnu`, ou ancien format `moteurs: true`), comme refus, ou pas. */
function lireTrace(details: unknown): "annoncee" | "refus" | "rien" {
  const d = (details ?? {}) as { moteurs?: unknown; indexnow?: unknown; bing?: unknown };
  const statuts = [d.indexnow, d.bing];
  if (statuts.includes("accepte") || statuts.includes("inconnu")) return "annoncee";
  if (d.moteurs === true && d.indexnow === undefined && d.bing === undefined) return "annoncee";
  return statuts.includes("refuse") ? "refus" : "rien";
}

/**
 * Rattrapage quotidien : les pages en ligne jamais annoncées depuis leur mise en ligne (ou refusées moins de trois
 * fois), 100 au plus, les plus anciennes d'abord, en un seul envoi. Interrupteur éteint : aucune lecture.
 */
export async function rattraperAnnonces(
  maintenant: Date = new Date(),
  deps: DepsAnnonce = {},
): Promise<{ candidates: number; annoncees: number }> {
  if (!(await (deps.interrupteur ?? interrupteurAllume)())) return { candidates: 0, annoncees: 0 };
  const toutes = await candidates(maintenant);
  if (toutes.length === 0) return { candidates: 0, annoncees: 0 };
  const depuisMin = new Date(Math.min(...toutes.map((c) => c.depuis.getTime())));
  const evenements = await prisma.teamMemberEvent.findMany({
    where: {
      action: ACTION_SIGNALEE,
      memberId: { in: toutes.map((c) => c.memberId) },
      createdAt: { gte: depuisMin },
    },
    select: { memberId: true, createdAt: true, details: true },
  });
  const restantes = toutes.filter((c) => {
    let refus = 0;
    for (const e of evenements) {
      if (e.memberId !== c.memberId || e.createdAt < c.depuis) continue;
      const trace = lireTrace(e.details);
      if (trace === "annoncee") return false;
      if (trace === "refus") refus += 1;
    }
    return refus < REFUS_MAX;
  });
  const lot = restantes
    .sort((a, b) => a.depuis.getTime() - b.depuis.getTime())
    .slice(0, PAGES_PAR_PASSAGE);
  const { annoncees } = await annoncerPages(lot, deps, ATTENTE_RATTRAPAGE_MS);
  return { candidates: restantes.length, annoncees };
}
