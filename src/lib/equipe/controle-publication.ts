// PUB-3 : contrôle automatique de la page publique après sa mise en ligne.
// Sans `server-only` : tourne dans le worker. Aucun prénom, aucun slug dans la table, l'alerte ni le journal.
import { alerteInterne } from "@/features/apporteurs-reseau/alerte-interne";
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import { ficheDepuisMembre, type MembrePublic } from "./depuis-membre";
import { visibiliteGoogle } from "./donnees/visibilite-google";
import { fichePublique } from "./regles";

const MIN = 60_000;
const ESSAIS_MAX = 3;
const ECART_ESSAIS_MS = 15 * MIN;
const DELAI_MIN_MS = 5 * MIN;
const FENETRE_MS = 24 * 60 * MIN;
const DELAI_REQUETE_MS = 10_000;
const USER_AGENT = "axion-ia-controle-publication";

export interface AnalysePage {
  robotsLu: string | null;
  robotsOk: boolean;
  canoniqueOk: boolean;
}

function attribut(balise: string, nom: string): string | null {
  const m = new RegExp(`\\b${nom}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(balise);
  return m ? (m[1] ?? m[2] ?? null) : null;
}

/** Pur : lit la balise robots (absente = `index, follow`) et l'adresse canonique. */
export function analyserPage(html: string, url: string, attenduIndexable: boolean): AnalysePage {
  let robotsLu: string | null = null;
  let canonique: string | null = null;
  for (const b of html.match(/<(?:meta|link)\b[^>]*>/gi) ?? []) {
    if (/^<meta/i.test(b) && attribut(b, "name")?.toLowerCase() === "robots") {
      robotsLu ??= attribut(b, "content");
    } else if (/^<link/i.test(b) && attribut(b, "rel")?.toLowerCase() === "canonical") {
      canonique ??= attribut(b, "href");
    }
  }
  const jetons = (robotsLu ?? "index, follow")
    .toLowerCase()
    .split(",")
    .map((t) => t.trim());
  const robotsOk = attenduIndexable
    ? jetons.includes("index") && !jetons.includes("noindex")
    : jetons.includes("noindex");
  return { robotsLu: robotsLu?.slice(0, 60) ?? null, robotsOk, canoniqueOk: canonique === url };
}

type Fetcher = typeof fetch;
export interface DepsControle {
  fetch: Fetcher;
  alerter: (a: Parameters<typeof alerteInterne>[0]) => Promise<boolean>;
}

interface LigneControle {
  essai: number;
  resultat: string;
  controleLe: Date;
}

/** Même calcul que la console (PUB-2) : la page publique n'accepte qu'un slug qui ressort tel quel. */
function indexableAttendu(m: Parameters<typeof visibiliteGoogle>[0] & { slug: string }): boolean {
  let adresseValide = false;
  try {
    adresseValide =
      fichePublique(ficheDepuisMembre(m as unknown as MembrePublic).fiche)?.slug === m.slug;
  } catch {
    adresseValide = false;
  }
  return visibiliteGoogle(m, { adresseValide }).visible;
}

function siteUrl(): string {
  return (process.env["NEXT_PUBLIC_SITE_URL"] ?? "https://axion-ia.com").replace(/\/+$/, "");
}

function estP2021(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: unknown }).code === "P2021";
}

async function lire(f: Fetcher, url: string): Promise<Response> {
  return f(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(DELAI_REQUETE_MS),
    headers: { "User-Agent": USER_AGENT },
  });
}

function jj(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)} à ${p(d.getUTCHours())}h${p(d.getUTCMinutes())}`;
}

/** Points d'échec (textes du plan, e-mail interne n° 18), lus des colonnes de la ligne. */
export function pointsEnEchec(l: {
  statutHttp: number | null;
  robotsOk: boolean;
  canoniqueOk: boolean;
  planDuSiteOk: boolean;
  attenduIndexable: boolean;
  photoOk?: boolean;
}): string[] {
  const p: string[] = [];
  if (l.statutHttp !== 200)
    p.push(`la page ne répond pas normalement (code ${l.statutHttp ?? "inconnu"})`);
  else {
    if (!l.robotsOk) {
      p.push(
        l.attenduIndexable
          ? "la balise robots ne permet pas l'indexation"
          : "la balise robots permet l'indexation alors que la page ne remplit pas les conditions",
      );
    }
    if (!l.canoniqueOk) p.push("l'adresse canonique est absente ou différente");
    if (!l.planDuSiteOk) p.push("la page n'est pas dans le plan du site");
  }
  if (l.photoOk === false) p.push("la photo de la page n'est pas servie normalement");
  return p;
}

export async function controlerPagesPubliees(
  maintenant: Date,
  deps: DepsControle = { fetch: globalThis.fetch, alerter: alerteInterne },
): Promise<{ controlees: number; echecs: number }> {
  const rien = { controlees: 0, echecs: 0 };
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return rien;
  let controlees = 0;
  let echecs = 0;
  try {
    const membres = await prisma.teamMember.findMany({
      where: {
        status: "publie",
        erasureRequestedAt: null,
        validatedAt: {
          gte: new Date(maintenant.getTime() - FENETRE_MS),
          lte: new Date(maintenant.getTime() - DELAI_MIN_MS),
        },
      },
    });
    const base = siteUrl();
    // État du logo lu UNE fois : la même adresse de photo que celle servie par la page.
    const logoPhoto = await interrupteurEquipeActif(CLES_EQUIPE.logoPhoto).catch(() => false);
    let plan: string | null | undefined; // undefined = pas encore lu ; null = indisponible
    const lirePlan = async (): Promise<string | null> => {
      if (plan !== undefined) return plan;
      try {
        const r = await lire(deps.fetch, `${base}/sitemaps/equipe.xml`);
        plan = r.status === 200 ? await r.text() : null;
      } catch {
        plan = null;
      }
      return plan;
    };

    for (const m of membres) {
      const publieLe = m.validatedAt;
      if (!publieLe) continue;
      const lignes = (await prisma.teamPageControle.findMany({
        where: { memberId: m.id, publieLe },
      })) as LigneControle[];
      if (lignes.some((l) => l.resultat === "ok") || lignes.length >= ESSAIS_MAX) continue;
      const dernier = Math.max(0, ...lignes.map((l) => new Date(l.controleLe).getTime()));
      if (lignes.length > 0 && maintenant.getTime() - dernier < ECART_ESSAIS_MS) continue;

      const url = `${base}/fr/equipe/${m.slug}`;
      const attenduIndexable = indexableAttendu(m);
      let statutHttp: number | null = null;
      let analyse: AnalysePage = { robotsLu: null, robotsOk: false, canoniqueOk: false };
      let planDuSiteOk = true;
      let photoOk = true;
      let indisponible = false;
      try {
        const r = await lire(deps.fetch, url);
        statutHttp = r.status;
        if (r.status === 200) analyse = analyserPage(await r.text(), url, attenduIndexable);
        if (attenduIndexable) {
          const p = await lirePlan();
          if (p === null) indisponible = true;
          else planDuSiteOk = p.includes(`<loc>${url}</loc>`);
        }
        const photo = ficheDepuisMembre(m as unknown as MembrePublic, { logoPhoto }).fiche.photo;
        if (photo) {
          const src = /^https?:/i.test(photo.src) ? photo.src : `${base}${photo.src}`;
          const rp = await lire(deps.fetch, src);
          photoOk =
            rp.status === 200 && (rp.headers.get("content-type") ?? "").includes("image/webp");
        }
      } catch {
        indisponible = true;
      }

      const ok =
        statutHttp === 200 && analyse.robotsOk && analyse.canoniqueOk && planDuSiteOk && photoOk;
      const resultat = indisponible ? "indisponible" : ok ? "ok" : "echec";
      const essai = lignes.length + 1;
      const ligne = await prisma.teamPageControle.create({
        data: {
          memberId: m.id,
          publieLe,
          essai,
          controleLe: maintenant,
          statutHttp,
          robotsLu: analyse.robotsLu,
          robotsOk: analyse.robotsOk,
          canoniqueOk: analyse.canoniqueOk,
          planDuSiteOk,
          attenduIndexable,
          resultat,
        },
      });
      controlees += 1;
      if (resultat !== "echec") continue;
      echecs += 1;
      if (essai < ESSAIS_MAX) continue;
      const points = pointsEnEchec({
        statutHttp,
        robotsOk: analyse.robotsOk,
        canoniqueOk: analyse.canoniqueOk,
        planDuSiteOk,
        attenduIndexable,
        photoOk,
      });
      const partie = await deps.alerter({
        jobId: `equipe-controle-publication-${m.id}-${publieLe.getTime()}`,
        code: "equipe_controle_publication",
        titre: "Page d'un collaborateur : contrôle après mise en ligne en échec",
        message:
          `La page d'un collaborateur, mise en ligne le ${jj(publieLe)}, ne passe pas le contrôle automatique ` +
          `après trois essais : ${points.join(" ; ")}. La page reste en ligne. Ouvrez la console, rubrique ` +
          `Collaborateurs, pour la vérifier ou la retirer.`,
        cibleType: "TeamMember",
        cibleId: m.id,
        niveau: "important",
        chemin: m.apporteurReseauId ? `apporteurs/${m.apporteurReseauId}` : "apporteurs",
        maintenant,
      });
      if (partie) {
        await prisma.teamPageControle.update({
          where: { id: (ligne as { id: string }).id },
          data: { alerteEnvoyeeLe: maintenant },
        });
      }
    }
  } catch (err) {
    if (estP2021(err)) return rien;
    throw err;
  }
  return { controlees, echecs };
}
