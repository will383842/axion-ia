/**
 * L'horloge de l'ouverture automatique des pages d'apporteurs. Un passage toutes les 10 minutes : relire après une
 * mise en ligne, contrôler, noter le départ, mesurer Google, demander l'ouverture, prévenir.
 *
 * L'horloge n'ouvre JAMAIS elle-même : la route interne du site décide. PUR : base, Redis, réseau, Google, horloge
 * et messagerie sont injectés (le worker tourne sous `tsx`). En cas de doute, rien ne s'ouvre.
 */
import { z } from "zod";

import { PAGES_OUVERTES } from "@/features/pages-apporteurs/interrupteurs";
import { RETIREES, SEUILS } from "@/features/pages-apporteurs/vagues/config";
import {
  CLE_CONTROLE,
  CLE_DEPART,
  CLE_GOOGLE,
  CLE_OUVERTURE_AUTO,
  VAGUE_PLANCHER,
  lireDepart,
  lireGoogle,
  lireModePages,
  type LigneReglage,
  type MesureGoogle,
} from "@/features/pages-apporteurs/vagues/etat";
import { aParis, lireControle, type Controle } from "@/lib/cas-concrets/ouverture-etat";
import {
  PASSAGES_AVANT_ALERTE,
  confirmerDefauts,
  pagesOuvertesEn404,
  type Defaut,
  type ResultatControle,
} from "@/server/cas-concrets/controle-en-ligne";
import { controleDu, type Memoire } from "@/server/cas-concrets/horloge";

import { controlerEnLigne, pagesFermeesVisibles } from "./controle-en-ligne";
import { mesureDue } from "./google";
import {
  messageContrat,
  messageControlesAnnules,
  messageDefauts,
  messageEchecOuverture,
  messageGoogleAttend,
  messageOuvertes,
  messagePageFermeeVisible,
  messageRelectureRatee,
  messageRougeInstable,
} from "./messages";

export const ROUTE_PAGES = "/api/internal/pages-apporteurs/vagues";

export interface DepsHorloge {
  /** Origine publique du site. */
  base: string;
  /** Secret de la route interne. */
  secret: string;
  fetch: typeof fetch;
  maintenant: () => Date;
  /** Les lignes `apporteurs_pages.*`. Lève si la base ne répond pas. */
  lireReglages: () => Promise<LigneReglage[]>;
  ecrire: (cle: string, valeur: unknown) => Promise<void>;
  /** Arrêt décidé par le contrôle : réglage écrit et tracé comme acte du système. */
  arreter: () => Promise<void>;
  /** Écrit seulement si la clé n'existe pas. */
  creer: (cle: string, valeur: unknown) => Promise<void>;
  memoire: Memoire;
  /** `true` si le message est parti. */
  alerter: (message: string) => Promise<boolean>;
  mesurer: (
    pages: ReadonlyArray<{ slug: string; url: string }>,
    precedente: MesureGoogle | null,
    enregistrer: (mesure: MesureGoogle) => Promise<void>,
  ) => Promise<MesureGoogle>;
  journal?: (message: string) => void;
}

export type IssuePassage =
  | "occupe"
  | "route-absente"
  | "version-changee"
  | "sans-controle"
  | "controle-vert"
  | "controle-rouge"
  | "controle-annule";

const CLE_ETAT = "pages-apporteurs:horloge:etat";
const CLE_VERROU = "pages-apporteurs:horloge:verrou";
const CLE_MESSAGE = "pages-apporteurs:message:";
const VERROU_SEC = 45 * 60;
const ETAT_SEC = 7 * 24 * 3600;
const MESSAGE_SEC = 8 * 24 * 3600;
const DELAI_ROUTE_MS = 60_000;

const schemaEtat = z.object({
  sha: z.string().nullable(),
  aRefaire: z.boolean(),
  compteurs: z.record(z.string(), z.number()),
  rouges: z.number(),
  annules: z.number(),
  dernierEssai: z.number(),
  aRafraichir: z.boolean(),
  /** Passages de suite où le site n'a pas relu l'état après une mise en ligne. */
  relecturesRatees: z.number().default(0),
});
type EtatHorloge = z.infer<typeof schemaEtat>;

const ETAT_VIDE: EtatHorloge = {
  sha: null,
  aRefaire: false,
  compteurs: {},
  rouges: 0,
  annules: 0,
  dernierEssai: 0,
  aRafraichir: false,
  relecturesRatees: 0,
};

const schemaDecision = z.union([
  z.object({
    ouvrir: z.object({ nom: z.string(), slugs: z.array(z.string()) }),
    google: z.enum(["mesure", "date"]),
  }),
  z.object({ attendre: z.string(), code: z.string(), jours: z.number().optional() }),
]);

const schemaRoute = z.object({
  ouvertes: z.array(
    z.object({ url: z.string(), slug: z.string(), vague: z.string(), ouverteLe: z.string() }),
  ),
  fermees: z.array(z.string()),
  prochaine: z.object({ decision: schemaDecision }).nullable(),
});

export async function passerHorloge(deps: DepsHorloge): Promise<IssuePassage> {
  const jeton = `${deps.maintenant().getTime()}-${Math.random()}`;
  if (!(await deps.memoire.reserver(CLE_VERROU, jeton, VERROU_SEC))) return "occupe";
  try {
    return await passage(deps);
  } finally {
    if ((await deps.memoire.lire(CLE_VERROU)) === jeton) await deps.memoire.liberer(CLE_VERROU);
  }
}

async function passage(deps: DepsHorloge): Promise<IssuePassage> {
  const journal = deps.journal ?? (() => {});
  const url = new URL(ROUTE_PAGES, deps.base).href;
  const entetes = { "x-revalidate-secret": deps.secret };

  /** `null` = refusée ou sans réponse ; sinon le corps de la réponse. */
  async function demander(
    action: "ouvrir" | "reconcilier" | "purger",
  ): Promise<Record<string, unknown> | null> {
    try {
      const r = await deps.fetch(url, {
        method: "POST",
        headers: { ...entetes, "content-type": "application/json" },
        body: JSON.stringify({ action }),
        signal: AbortSignal.timeout(DELAI_ROUTE_MS),
      });
      if (!r.ok) {
        journal(`route : « ${action} » refusée (${r.status})`);
        return null;
      }
      const corps: unknown = await r.json().catch(() => null);
      return typeof corps === "object" && corps !== null ? (corps as Record<string, unknown>) : {};
    } catch {
      journal(`route : « ${action} » sans réponse`);
      return null;
    }
  }

  /** Le site relit la base, PUIS Cloudflare est vidé. */
  async function rafraichir(): Promise<boolean> {
    const bilan = await demander("reconcilier");
    if (!bilan) return false;
    return bilan["adresses"] === 0 || (await demander("purger")) !== null;
  }

  async function lireRoute() {
    try {
      const r = await deps.fetch(url, {
        headers: entetes,
        cache: "no-store",
        signal: AbortSignal.timeout(DELAI_ROUTE_MS),
      });
      if (!r.ok) return null;
      const lu = schemaRoute.safeParse(await r.json());
      return lu.success ? { ...lu.data, sha: r.headers.get("x-axion-build-sha") } : null;
    } catch {
      return null;
    }
  }

  let route = await lireRoute();
  if (!route) {
    journal("route interne absente ou illisible : rien à faire");
    return "route-absente";
  }

  let etat = ETAT_VIDE;
  try {
    const lu = schemaEtat.safeParse(JSON.parse((await deps.memoire.lire(CLE_ETAT)) ?? "null"));
    if (lu.success) etat = lu.data;
  } catch {
    // état illisible : on repart de zéro
  }
  const garder = () => deps.memoire.ecrire(CLE_ETAT, JSON.stringify(etat), ETAT_SEC);

  /** Un message par événement et par jour. */
  async function prevenir(evenement: string, message: string): Promise<void> {
    const cle = `${CLE_MESSAGE}${evenement}`;
    if (!(await deps.memoire.reserver(cle, "1", MESSAGE_SEC))) return;
    if (!(await deps.alerter(message).catch(() => false))) await deps.memoire.liberer(cle);
  }
  const { jour } = aParis(deps.maintenant());

  if (etat.aRafraichir) {
    etat = { ...etat, aRafraichir: !(await rafraichir()), aRefaire: true };
    await garder();
  }

  // Mise en ligne : l'état doit être relu par le site. Le contrôle attend le passage suivant.
  if (route.sha && etat.sha && route.sha !== etat.sha) {
    if (await rafraichir()) {
      etat = { ...etat, sha: route.sha, aRefaire: true, relecturesRatees: 0 };
      await garder();
    } else {
      etat = { ...etat, relecturesRatees: etat.relecturesRatees + 1 };
      await garder();
      if (etat.relecturesRatees >= PASSAGES_AVANT_ALERTE) {
        const reglage = (await deps.lireReglages()).find((l) => l.key === CLE_OUVERTURE_AUTO);
        if (lireModePages(reglage?.value) === "marche")
          await prevenir(`relecture:${jour}`, messageRelectureRatee());
      }
    }
    return "version-changee";
  }
  // Même version (ou retour à l'ancienne) : plus rien à relire, le compte repart de zéro.
  etat = {
    ...etat,
    sha: route.sha ?? etat.sha,
    relecturesRatees: route.sha ? 0 : etat.relecturesRatees,
  };

  let lignes = await deps.lireReglages();
  const valeur = (cle: string): unknown => lignes.find((l) => l.key === cle)?.value;
  const noter = (cle: string, v: unknown) => {
    lignes = [...lignes.filter((l) => l.key !== cle), { key: cle, value: v }];
  };
  let mode = lireModePages(valeur(CLE_OUVERTURE_AUTO));
  const derniereOuverture =
    route.ouvertes
      .filter((p) => p.vague !== VAGUE_PLANCHER)
      .map((p) => p.ouverteLe)
      .sort((a, b) => Date.parse(a) - Date.parse(b))
      .at(-1) ?? null;

  let issue: IssuePassage = "sans-controle";
  let confirmes: Defaut[] = [];
  let resultat: ResultatControle | null = null;
  const attendControle = route.prochaine?.decision;

  if (
    controleDu({
      maintenant: deps.maintenant(),
      mode,
      controle: lireControle(valeur(CLE_CONTROLE)),
      etat,
      derniereOuverture,
      attendControleRecent: Boolean(
        attendControle &&
        "code" in attendControle &&
        attendControle.code === "controle-vieux" &&
        lireControle(valeur(CLE_CONTROLE))?.vert,
      ),
    })
  ) {
    const lue = route;
    const controler = () =>
      controlerEnLigne({
        base: deps.base,
        ouvertes: lue.ouvertes,
        fermees: lue.fermees,
        fetch: deps.fetch,
        maintenant: deps.maintenant,
      });
    etat = { ...etat, dernierEssai: deps.maintenant().getTime() };
    let r = await controler();
    // Premier 404 sur une page ouverte : faire relire le site, puis refaire le contrôle.
    if (!r.annule && pagesOuvertesEn404(r).some((u) => !etat.compteurs[u])) {
      if (await rafraichir()) r = await controler();
      else etat = { ...etat, aRafraichir: true };
    }
    // Deux versions depuis plusieurs passages : une purge de mise en ligne a sans doute échoué.
    if (r.annule && etat.annules + 1 === PASSAGES_AVANT_ALERTE - 1 && (await demander("purger")))
      r = await controler();

    if (r.annule) {
      etat = { ...etat, annules: etat.annules + 1, aRefaire: true };
      issue = "controle-annule";
    } else {
      if (!r.sha || r.sha === "inconnue")
        r = {
          ...r,
          vert: false,
          defauts: [
            { url: deps.base, motif: "contrôle incomplet : version inconnue" },
            ...r.defauts,
          ].slice(0, 50),
        };
      const suite = confirmerDefauts(etat.compteurs, r);
      confirmes = suite.confirmes;
      resultat = r;
      const controle: Controle = {
        debut: r.debut,
        fin: r.fin,
        sha: r.sha ?? "",
        vert: r.vert,
        derniereVague: r.derniereVague,
        pages: r.pages,
        defauts: r.defauts,
      };
      await deps.ecrire(CLE_CONTROLE, controle);
      noter(CLE_CONTROLE, controle);
      etat = {
        ...etat,
        aRefaire: false,
        annules: 0,
        compteurs: suite.compteurs,
        rouges: r.vert ? 0 : etat.rouges + 1,
      };
      issue = r.vert ? "controle-vert" : "controle-rouge";
    }
  }
  await garder();

  // Une page qui doit rester fermée est visible, confirmé : arrêt, reprise à la main seulement.
  const visibles = new Set(pagesFermeesVisibles(confirmes));
  if (visibles.size > 0) {
    // Toujours appelé : le mode a pu changer pendant le contrôle ; déjà à l'arrêt, rien n'est écrit.
    await deps.arreter();
    noter(CLE_OUVERTURE_AUTO, { mode: "arret" });
    mode = "arret";
    await prevenir(
      `fermee-visible:${jour}`,
      messagePageFermeeVisible(
        deps.base,
        confirmes.filter((d) => visibles.has(d.url)),
      ),
    );
  } else if (confirmes.length > 0) {
    await prevenir(`defauts:${jour}`, messageDefauts(deps.base, confirmes));
  }

  // Premier contrôle vert qui couvre les pages du code : le départ est noté.
  const duCode = PAGES_OUVERTES.filter((s) => !RETIREES.includes(s)).length;
  if (
    resultat?.vert &&
    !lireDepart(valeur(CLE_DEPART)) &&
    route.ouvertes.filter((p) => p.vague === VAGUE_PLANCHER).length === duCode
  )
    await deps.creer(CLE_DEPART, { le: resultat.fin });

  if (mode === "arret") return issue;

  if (etat.annules >= PASSAGES_AVANT_ALERTE)
    await prevenir(`annules:${jour}`, messageControlesAnnules());
  if (resultat && etat.rouges >= PASSAGES_AVANT_ALERTE && confirmes.length === 0)
    await prevenir(`instable:${jour}`, messageRougeInstable(deps.base, resultat.defauts));

  const precedente = lireGoogle(valeur(CLE_GOOGLE));
  if (mesureDue(precedente, deps.maintenant())) {
    const mesure = await deps.mesurer(
      route.ouvertes.map(({ slug, url: adresse }) => ({ slug, url: adresse })),
      precedente,
      (partielle) => deps.ecrire(CLE_GOOGLE, partielle),
    );
    await deps.ecrire(CLE_GOOGLE, mesure);
  }

  // Contrôle à refaire (mise en ligne, contrôle annulé) : aucune décision sur un ancien résultat.
  if (etat.aRefaire) return issue;

  // La route décide, avec le contrôle et la mesure qui viennent d'être écrits.
  route = await lireRoute();
  const decision = route?.prochaine?.decision;
  if (!route || !decision) return issue;

  if ("attendre" in decision) {
    // Un contrôle vert vient d'être écrit et le site ne s'y reconnaît pas : sans message, rien ne s'ouvrirait jamais.
    if (decision.code === "version" && resultat?.vert)
      await prevenir(`version:${jour}`, messageEchecOuverture(decision.attendre));
    if (decision.code === "contrat")
      await prevenir(`contrat:${jour}`, messageContrat(decision.attendre));
    if (decision.code === "insuffisant" && (decision.jours ?? 0) >= SEUILS.alerteJours)
      await prevenir(
        `google:${derniereOuverture ?? "depart"}:${Math.floor((decision.jours! - SEUILS.alerteJours) / 7)}`,
        messageGoogleAttend(decision.jours!),
      );
    return issue;
  }

  // Le bouton « Arrêter » a pu être pressé pendant le contrôle : relu juste avant de demander.
  const frais = await deps.lireReglages();
  if (lireModePages(frais.find((l) => l.key === CLE_OUVERTURE_AUTO)?.value) !== "marche")
    return issue;
  const reponse = await demander("ouvrir");
  const ouverte = typeof reponse?.["ouverte"] === "string" ? reponse["ouverte"] : null;
  const motif = typeof reponse?.["attendre"] === "string" ? reponse["attendre"] : null;
  const dejaOuverte = motif?.endsWith("est déjà ouverte") === true;
  // Sans réponse, ou déjà ouverte : elle l'est peut-être sans que le site l'ait relue.
  let siteAJour = true;
  if (ouverte)
    siteAJour = Boolean(reponse?.["reconciliation"]) && (await demander("purger")) !== null;
  else if (!reponse || dejaOuverte) siteAJour = false;
  if (!siteAJour) {
    etat = { ...etat, aRafraichir: true };
    await garder();
  }
  if (ouverte) {
    const slugs = Array.isArray(reponse?.["slugs"]) ? reponse["slugs"].length : 0;
    await prevenir(
      `ouverte:${ouverte}:${jour}`,
      messageOuvertes({
        vague: ouverte,
        pages: slugs,
        enLigne: route.ouvertes.length + slugs,
        google: decision.google,
      }),
    );
  } else if (!dejaOuverte) {
    if (motif) journal(`route : ouverture refusée : ${motif}`);
    await prevenir(`echec-ouverture:${jour}`, messageEchecOuverture(motif));
  }
  return issue;
}
