/**
 * P-autonomie-7 : fusion automatique des corrections de classe A SEULEMENT (décision D3). ÉTEINTE PAR DÉFAUT.
 * Lancé par `.github/workflows/seo-fusion-auto.yml`, depuis `main` SEULEMENT.
 *
 * QUI A QUEL DROIT
 *  - `GH_TOKEN` (jeton du workflow) : LECTURE seule. Il ne peut pas fusionner.
 *  - App GitHub dédiée, créée par le dirigeant : écriture du contenu, rien d'autre. SEULE identité qui
 *    fusionne. Absente, incomplète ou trop puissante : le programme le dit et s'arrête, sans repli.
 *  - `SEO_FUSION_JETON` : la route du site, qui réserve et garde la trace. Le site ne fusionne rien.
 *    Ce n'est PAS le jeton de l'équipe : son porteur pourrait sinon fausser la trace et le plafond.
 *
 * À BLANC (`SEO_FUSION_AUTO` = « a_blanc », ou `SEO_FUSION_A_BLANC` différent de « false ») : tout est lu et
 * jugé, puis arrêt AVANT la réservation. Rien n'est écrit, ni sur GitHub, ni sur le site.
 *
 * Aucun code de la PR n'est récupéré ni exécuté : son diff est lu par l'API, épinglé au commit relu.
 * La fusion porte ce même commit (`sha`) : une tête qui a bougé est refusée par GitHub.
 * Journal public : numéros de PR et codes fermés, jamais un texte de la PR ni une page.
 */
import { createSign } from "node:crypto";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import {
  analyserDiff,
  jugerCi,
  jugerPr,
  lireRelecture,
  MOTIFS,
  pageAPublier,
  RE_SHA,
  RECETTES_FUSION,
  verifierBloc,
  type CommentaireLu,
  type ControleLu,
  type FichierLu,
  type Motif,
  type PrLue,
} from "../../src/server/seo-pilotage/fusion-auto/regles";

export const ENVIRONNEMENT = "fusion-auto";
/** Droits que l'App peut avoir. Un droit de plus = refus. */
const DROITS_PERMIS: Readonly<Record<string, string>> = { contents: "write", metadata: "read" };
const PAGES_API_MAX = 20;

type Env = Readonly<Record<string, string | undefined>>;
type Fetch = typeof fetch;

class Arret extends Error {}

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

/** Preuve d'identité de l'App, valable 9 minutes au plus. */
export function jwtApp(appId: string, cle: string, maintenant: number): string {
  const s = Math.floor(maintenant / 1000);
  const corps = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iat: s - 60, exp: s + 480, iss: appId })}`;
  return `${corps}.${createSign("RSA-SHA256").update(corps).sign(cle, "base64url")}`;
}

export async function executer(
  env: Env,
  f: Fetch,
  dire: (ligne: string) => void,
  maintenant: () => number = Date.now,
): Promise<number> {
  const interrupteur = env["SEO_FUSION_AUTO"];
  // Dans le doute, à blanc : seule la valeur exacte « false » laisse fusionner.
  const aBlanc = interrupteur === "a_blanc" || env["SEO_FUSION_A_BLANC"] !== "false";
  if (interrupteur !== "true" && interrupteur !== "a_blanc") {
    dire("Fusion automatique éteinte (SEO_FUSION_AUTO) : la fusion reste manuelle.");
    return 0;
  }
  const appId = env["SEO_FUSION_APP_ID"] ?? "";
  const cle = env["SEO_FUSION_APP_CLE"] ?? "";
  if (!/^[A-Za-z0-9.]{1,40}$/.test(appId) || !cle.includes("PRIVATE KEY")) {
    dire("App GitHub dédiée absente : rien ne peut fusionner. Aucun autre jeton n'est essayé.");
    return 1;
  }
  const depot = env["GITHUB_REPOSITORY"] ?? "";
  const api = env["GITHUB_API_URL"] ?? "";
  const site = env["SITE_URL"] ?? "";
  const run = env["GITHUB_RUN_ID"] ?? "";
  const lecture = env["GH_TOKEN"] ?? "";
  const jetonSite = env["SEO_FUSION_JETON"] ?? "";
  if (!depot || !api || !site || !run || !lecture || !jetonSite) {
    dire("Réglage manquant : arrêt, rien n'est fusionné.");
    return 1;
  }
  if (env["GITHUB_REF"] !== "refs/heads/main") {
    dire("Le contrôle ne tourne que depuis main : arrêt.");
    return 1;
  }

  const appeler = (url: string, jeton: string, methode = "GET", corps?: unknown) =>
    f(url, {
      method: methode,
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
      headers: {
        authorization: `Bearer ${jeton}`,
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        ...(corps === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(corps === undefined ? {} : { body: JSON.stringify(corps) }),
    });
  const gh = async <T>(chemin: string, jeton = lecture): Promise<T> => {
    const r = await appeler(`${api}/repos/${depot}${chemin}`, jeton);
    if (!r.ok) throw new Arret(`GitHub illisible (${r.status})`);
    return (await r.json()) as T;
  };
  /** Toutes les pages, ou un arrêt : une liste coupée ne se juge pas. */
  const ghListe = async <T>(chemin: string, extraire: (v: unknown) => T[]): Promise<T[]> => {
    const tout: T[] = [];
    const sep = chemin.includes("?") ? "&" : "?";
    for (let page = 1; page <= PAGES_API_MAX; page++) {
      const lot = extraire(await gh(`${chemin}${sep}per_page=100&page=${page}`));
      tout.push(...lot);
      if (lot.length < 100) return tout;
    }
    throw new Arret("liste GitHub trop longue");
  };
  const auSite = async (corps?: object) => {
    const r = await appeler(
      `${site}/api/admin/seo-equipe/fusion`,
      jetonSite,
      corps ? "POST" : "GET",
      corps,
    );
    const v = (await r.json().catch(() => null)) as {
      ok?: boolean;
      motif?: string;
      en_cours?: { pr: number; sha: string; perimee: boolean } | null;
    } | null;
    // Code fermé seulement : rien du site n'est recopié tel quel dans un journal public.
    const motif: Motif = MOTIFS.find((m) => m === v?.motif) ?? "indisponible";
    return { ok: r.ok && v?.ok === true, motif, enCours: v?.en_cours };
  };

  /** Jeton de l'App : une heure, ce dépôt, un seul droit. */
  const jetonApp = async (): Promise<string> => {
    const jwt = jwtApp(appId, cle.replaceAll("\\n", "\n"), maintenant());
    const inst = await gh<{
      id: number;
      permissions: Record<string, string>;
      repository_selection?: string;
    }>("/installation", jwt);
    if (inst.repository_selection !== "selected")
      throw new Arret("App non limitée à des dépôts choisis");
    const droits = Object.entries(inst.permissions);
    if (
      inst.permissions["contents"] !== "write" ||
      droits.some(([d, niveau]) => niveau !== DROITS_PERMIS[d] && niveau !== "read")
    )
      throw new Arret("droits de l'App différents de ceux prévus");
    const r = await appeler(`${api}/app/installations/${inst.id}/access_tokens`, jwt, "POST", {
      repositories: [depot.split("/")[1]],
      permissions: { contents: "write" },
    });
    const v = (await r.json().catch(() => null)) as { token?: string } | null;
    if (!r.ok || !v?.token) throw new Arret("jeton de l'App refusé");
    return v.token;
  };

  /** La clé de l'App ne doit être lisible que depuis `main`. */
  const controlerEnvironnement = async () => {
    const e = await gh<{
      deployment_branch_policy: { custom_branch_policies: boolean } | null;
    }>(`/environments/${ENVIRONNEMENT}`);
    const regles = e.deployment_branch_policy?.custom_branch_policies
      ? await gh<{ branch_policies: { name: string }[] }>(
          `/environments/${ENVIRONNEMENT}/deployment-branch-policies`,
        )
      : null;
    if (regles?.branch_policies.length !== 1 || regles.branch_policies[0]?.name !== "main")
      throw new Arret(`environnement ${ENVIRONNEMENT} non limité à la branche main`);
  };

  /** Le commit de la BRANCHE main : son nom court pourrait aussi désigner une étiquette. */
  const shaDeMain = async (): Promise<string> => {
    const r = await gh<{ ref?: string; object?: { type?: string; sha?: string } }>(
      "/git/ref/heads/main",
    );
    const v = r.object?.sha ?? "";
    if (r.ref !== "refs/heads/main" || r.object?.type !== "commit" || !RE_SHA.test(v))
      throw new Arret("branche main illisible");
    return v;
  };

  const lireFichier = async (fichier: string, commit: string): Promise<string> => {
    const r = await gh<{ encoding?: string; content?: string }>(
      `/contents/${fichier}?ref=${commit}`,
    );
    if (r.encoding !== "base64" || !r.content) throw new Arret("fichier illisible");
    return Buffer.from(r.content, "base64").toString("utf8");
  };

  /**
   * Page servie en ce moment, sans jeton et sans suivre de redirection. Elle doit venir du commit de `main`
   * lu par ce passage : une page plus ancienne (cache, mise en ligne en cours) peut avoir été exclue depuis.
   */
  const enLigne = async (chemin: string, main: string): Promise<boolean> => {
    const url = `${site}${chemin}`;
    const r = await f(url, { redirect: "manual", signal: AbortSignal.timeout(20_000) });
    if (r.status === 200 && r.headers.get("x-axion-build-sha") !== main)
      throw new Arret(
        "la page en ligne ne vient pas du commit de main (mise en ligne à finir, puis passage neuf)",
      );
    return pageAPublier({ status: r.status, entetes: r.headers, html: await r.text() }, url);
  };

  const relire = async (pr: PrLue) =>
    lireRelecture(
      await ghListe(`/issues/${pr.number}/comments`, (v) => v as CommentaireLu[]),
      depot.split("/")[0]!,
      pr.head.sha,
    );

  const juger = async (pr: PrLue) => {
    const sha = pr.head.sha;
    const surPr = jugerPr(pr, depot);
    if (surPr) return { motif: surPr };
    const relecture = await relire(pr);
    if ("motif" in relecture) return relecture;
    const ci = jugerCi(
      await ghListe(
        `/commits/${sha}/check-runs?filter=all`,
        (v) => (v as { check_runs: ControleLu[] }).check_runs,
      ),
    );
    if (ci) return { motif: ci };
    // Comparaison ÉPINGLÉE au commit relu : la liste des fichiers de la PR suivrait sa tête.
    const main = await shaDeMain();
    const diff = await gh<{ files?: FichierLu[]; merge_base_commit?: { sha?: string } }>(
      `/compare/${main}...${sha}`,
    );
    const lu = analyserDiff(diff.files ?? [], relecture.recette);
    if ("motif" in lu) return lu;
    const base = diff.merge_base_commit?.sha ?? "";
    if (!RE_SHA.test(base)) return { motif: "diff_illisible" as const };
    const { fichier } = RECETTES_FUSION[relecture.recette];
    const [avant, apres] = [await lireFichier(fichier, base), await lireFichier(fichier, sha)];
    if (!verifierBloc(avant, apres, lu.chemins)) return { motif: "forme" as const };
    for (const chemin of lu.chemins)
      if (!(await enLigne(chemin, main))) return { motif: "page_non_concernee" as const };
    return { recette: relecture.recette, chemins: lu.chemins };
  };

  try {
    if (aBlanc) dire("Passage à blanc : rien ne sera réservé, fusionné ni enregistré.");
    await controlerEnvironnement();

    const etat = await auSite();
    if (!etat.ok) throw new Arret(`site : ${etat.motif}`);
    if (etat.enCours) {
      const { pr, sha, perimee } = etat.enCours;
      if (!perimee) {
        dire("Une autre fusion est en cours : rien n'est fait.");
        return 0;
      }
      if (aBlanc) {
        dire(`PR ${pr} : réservation ancienne à conclure, laissée telle quelle.`);
        return 0;
      }
      // Passage coupé entre la réservation et la conclusion : GitHub dit ce qui s'est passé.
      const lue = await gh<{ merged: boolean }>(`/pulls/${pr}`);
      const fin = lue.merged ? "fusionnee" : "echouee";
      const c = await auSite({ action: "conclure", pr, sha, etat: fin, run_id: run });
      dire(`PR ${pr} : réservation ancienne conclue (${fin}).`);
      if (!c.ok) throw new Arret(`site : ${c.motif}`);
    }

    const prs = (await ghListe("/pulls?state=open&base=main", (v) => v as PrLue[]))
      .filter((p) => p.head.ref.startsWith("seo-equipe/"))
      .sort((a, b) => a.number - b.number);
    if (prs.length === 0) dire("Aucune PR de l'équipe ouverte.");

    for (const pr of prs) {
      const id = { pr: pr.number, sha: pr.head.sha };
      const refuser = async (motif: Motif) => {
        dire(`PR ${pr.number} : non fusionnée (${motif}).`);
        if (aBlanc) return;
        const t = await auSite({ action: "refus", ...id, motif });
        if (!t.ok) throw new Arret(`trace refusée par le site : ${t.motif}`);
      };
      const j = await juger(pr);
      if (!("recette" in j)) {
        await refuser(j.motif);
        continue;
      }
      // Jeton AVANT la réservation : une App en panne ne brûle pas la tentative.
      const jeton = await jetonApp();
      // EN DERNIER : un refus a pu être écrit pendant la lecture des pages, qui peut durer plusieurs minutes.
      const relecture = await relire(pr);
      if ("motif" in relecture || relecture.recette !== j.recette) {
        await refuser("motif" in relecture ? relecture.motif : "recette");
        continue;
      }
      if (aBlanc) {
        dire(`PR ${pr.number} : à blanc, aurait demandé la fusion au site.`);
        continue;
      }
      const r = await auSite({
        action: "reserver",
        ...id,
        recette: j.recette,
        chemins: j.chemins,
        run_id: run,
      });
      if (!r.ok) {
        dire(`PR ${pr.number} : non fusionnée (${r.motif}).`);
        continue;
      }
      // Titre et message écrits ICI : un texte de la PR pourrait sauter la CI ou fermer un ticket.
      const m = await appeler(`${api}/repos/${depot}/pulls/${pr.number}/merge`, jeton, "PUT", {
        sha: id.sha,
        merge_method: "squash",
        commit_title: `seo(auto): ${j.recette} (#${pr.number})`,
        commit_message: `Fusion automatique P-autonomie-7. Commit relu : ${id.sha}`,
      });
      const rendu = (await m.json().catch(() => null)) as { merged?: boolean } | null;
      // Réponse incertaine : la réservation reste ouverte, le passage suivant demandera à GitHub.
      if (m.status >= 500 || (m.ok && rendu?.merged !== true)) throw new Arret("issue inconnue");
      const fin = m.ok ? "fusionnee" : "echouee";
      dire(`PR ${pr.number} : ${m.ok ? "FUSIONNÉE" : `refusée par GitHub (${m.status})`}.`);
      const c = await auSite({ action: "conclure", ...id, etat: fin, run_id: run });
      if (!c.ok) throw new Arret(`conclusion non enregistrée : ${c.motif}`);
      // Une seule fusion par passage.
      return m.ok ? 0 : 1;
    }
    return 0;
  } catch (err) {
    // Jamais le détail d'une erreur réseau : il peut porter une adresse ou un en-tête.
    dire(`Arrêt, rien de plus n'est fusionné : ${err instanceof Arret ? err.message : "panne"}.`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const resume = process.env["GITHUB_STEP_SUMMARY"];
  process.exitCode = await executer(process.env, fetch, (ligne) => {
    console.log(ligne);
    if (resume) appendFileSync(resume, `- ${ligne}\n`);
  });
}
