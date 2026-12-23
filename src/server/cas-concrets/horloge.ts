/**
 * L'horloge de l'ouverture automatique des vagues (plan, PR 3 étapes 1 à 3, 5 et 6).
 * Un passage toutes les 10 minutes : relire après une mise en ligne, contrôler si nécessaire, demander
 * l'ouverture, prévenir.
 *
 * L'horloge n'ouvre JAMAIS elle-même : elle le demande à la route interne du site, qui relit la base et décide.
 * Elle n'écrit qu'une ligne : le résultat du contrôle (`cas_concrets.controle`).
 *
 * PUR : base, Redis, réseau, horloge et messagerie sont injectés (le worker tourne sous `tsx`).
 * En cas de doute, rien ne s'ouvre.
 */
import { z } from "zod";

import {
  CLE_CONTROLE,
  CLE_OUVERTURE_AUTO,
  aParis,
  fusionner,
  lireControle,
  lireMode,
  lireOuvertures,
  prochaineOuverture,
  type Controle,
  type LigneReglage,
  type ModeOuverture,
} from "@/lib/cas-concrets/ouverture-etat";
import type { Vague } from "@/lib/cas-concrets/vagues-config";

import {
  PASSAGES_AVANT_ALERTE,
  confirmerDefauts,
  controlerEnLigne,
  pagesOuvertesEn404,
  type Defaut,
  type ResultatControle,
} from "./controle-en-ligne";
import {
  messageControlesAnnules,
  messageDefauts,
  messageEchecOuverture,
  messageEssaiAttendrait,
  messageEssaiOuvrirait,
  messageOuverte,
  messageRougeInstable,
} from "./messages";

export const ROUTE_VAGUES = "/api/internal/cas-concrets/vagues";

/** Petite mémoire partagée (Redis en production). */
export interface Memoire {
  lire(cle: string): Promise<string | null>;
  ecrire(cle: string, valeur: string, dureeSec: number): Promise<void>;
  /** Pose la clé seulement si elle est libre. `false` = déjà prise. */
  reserver(cle: string, valeur: string, dureeSec: number): Promise<boolean>;
  liberer(cle: string): Promise<void>;
}

export interface DepsHorloge {
  /** Origine publique du site. */
  base: string;
  /** Secret de la route interne. */
  secret: string;
  vagues: ReadonlyArray<Vague>;
  fetch: typeof fetch;
  maintenant: () => Date;
  /** Toutes les lignes `cas_concrets.*`. Lève si la base ne répond pas. */
  lireReglages: () => Promise<LigneReglage[]>;
  ecrireControle: (controle: Controle) => Promise<void>;
  memoire: Memoire;
  /** `true` si le message est parti. */
  alerter: (message: string) => Promise<boolean>;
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

const CLE_ETAT = "cas-concrets:horloge:etat";
const CLE_VERROU = "cas-concrets:horloge:verrou";
const CLE_MESSAGE = "cas-concrets:message:";
const VERROU_SEC = 45 * 60;
const ETAT_SEC = 7 * 24 * 3600;
const MESSAGE_SEC = 8 * 24 * 3600;
const DELAI_ROUTE_MS = 60_000;

/** Créneaux fixes, en minutes depuis minuit à Paris. */
const CINQ_HEURES_TRENTE = 5 * 60 + 30;
const SEPT_HEURES_TRENTE = 7 * 60 + 30;
const DERNIERE_RELANCE = 17 * 60 + 30;
/** Une heure, moins la dérive d'un passage. */
const ENTRE_RELANCES_MS = 55 * 60_000;

const schemaEtat = z.object({
  sha: z.string().nullable(),
  /** Une mise en ligne a eu lieu : le contrôle est à refaire. */
  aRefaire: z.boolean(),
  compteurs: z.record(z.string(), z.number()),
  /** Contrôles rouges consécutifs. */
  rouges: z.number(),
  /** Contrôles annulés consécutifs. */
  annules: z.number(),
  dernierEssai: z.number(),
  /** Le site ou Cloudflare n'a pas pu être rafraîchi : à refaire au passage suivant. */
  aRafraichir: z.boolean().default(false),
});
export type EtatHorloge = z.infer<typeof schemaEtat>;

const ETAT_VIDE: EtatHorloge = {
  sha: null,
  aRefaire: false,
  compteurs: {},
  rouges: 0,
  annules: 0,
  dernierEssai: 0,
  aRafraichir: false,
};

const schemaRoute = z.object({
  ouvertes: z.array(
    z.object({ url: z.string(), vague: z.string(), type: z.enum(["cas", "situation"]) }),
  ),
  fermees: z.array(z.union([z.string(), z.object({ url: z.string() }).transform((f) => f.url)])),
});

const FORMAT_MINUTES = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Paris",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function minutesAParis(instant: Date): number {
  const [h, m] = FORMAT_MINUTES.format(instant).split(":").map(Number);
  return h! * 60 + m!;
}

/** Faut-il contrôler à ce passage ? Jamais toutes les 10 minutes, hors confirmation d'un défaut. */
export function controleDu(e: {
  maintenant: Date;
  mode: ModeOuverture;
  controle: Controle | null;
  etat: EtatHorloge;
  /** Instant de la dernière ouverture écrite en base. */
  derniereOuverture: string | null;
  /** Une vague s'ouvrirait maintenant si le contrôle vert était récent. */
  attendControleRecent: boolean;
}): boolean {
  const { maintenant, mode, controle, etat } = e;
  const depuisEssai = maintenant.getTime() - etat.dernierEssai;
  // Annulations répétées (version instable) : on revient à une fois par heure.
  if (etat.annules >= 2 && depuisEssai < ENTRE_RELANCES_MS) return false;
  if (etat.aRefaire) return true;
  if (etat.rouges > 0 && etat.rouges < PASSAGES_AVANT_ALERTE) return true;
  if (
    e.derniereOuverture &&
    (!controle || Date.parse(controle.debut) <= Date.parse(e.derniereOuverture))
  )
    return true;

  const { jour } = aParis(maintenant);
  const minute = minutesAParis(maintenant);
  const debut = controle ? new Date(controle.debut) : null;
  const creneaux =
    mode === "arret" ? [CINQ_HEURES_TRENTE] : [CINQ_HEURES_TRENTE, SEPT_HEURES_TRENTE];
  const manque = creneaux.some(
    (c) =>
      minute >= c &&
      (!debut ||
        aParis(debut).jour < jour ||
        (aParis(debut).jour === jour && minutesAParis(debut) < c)),
  );
  if (manque) return true;

  if (e.attendControleRecent && depuisEssai >= ENTRE_RELANCES_MS) return true;

  return (
    mode !== "arret" &&
    !controle?.vert &&
    minute >= CINQ_HEURES_TRENTE &&
    minute <= DERNIERE_RELANCE + 5 &&
    depuisEssai >= ENTRE_RELANCES_MS
  );
}

const jourSuivant = (jour: string): string =>
  new Date(Date.parse(`${jour}T12:00:00Z`) + 24 * 3600_000).toISOString().slice(0, 10);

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
  const url = new URL(ROUTE_VAGUES, deps.base).href;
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

  /** Le site relit la base, PUIS Cloudflare est vidé : dans l'autre ordre, il regarderait l'ancienne page. */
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

  // Route absente (site plus ancien que le worker) ou illisible : on attend.
  const route = await lireRoute();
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

  if (etat.aRafraichir) {
    etat = { ...etat, aRafraichir: !(await rafraichir()), aRefaire: true };
    await garder();
  }

  // Mise en ligne : l'état doit être relu par le site. Le contrôle attend le passage suivant.
  if (route.sha && etat.sha && route.sha !== etat.sha) {
    if (await rafraichir()) {
      etat = { ...etat, sha: route.sha, aRefaire: true };
      await garder();
    }
    return "version-changee";
  }
  etat = { ...etat, sha: route.sha ?? etat.sha };

  let lignes = await deps.lireReglages();
  const valeur = (cle: string): unknown => lignes.find((l) => l.key === cle)?.value;
  const mode = lireMode(valeur(CLE_OUVERTURE_AUTO));
  const derniereOuverture =
    [...lireOuvertures(lignes).values()]
      .map((o) => o.ouverteLe)
      .filter((d): d is string => d !== null)
      .sort((a, b) => Date.parse(a) - Date.parse(b))
      .at(-1) ?? null;

  /** Un message par événement et par jour. */
  async function prevenir(evenement: string, message: string): Promise<void> {
    const cle = `${CLE_MESSAGE}${evenement}`;
    if (!(await deps.memoire.reserver(cle, "1", MESSAGE_SEC))) return;
    if (!(await deps.alerter(message).catch(() => false))) await deps.memoire.liberer(cle);
  }

  const { jour, heure } = aParis(deps.maintenant());
  const effectives = () => fusionner(deps.vagues, lignes, () => {});
  const prochaine = () => effectives().find((v) => !v.publiee) ?? null;

  /** Tout est réuni pour ouvrir, sauf que le contrôle vert a vieilli (site ou worker arrêté le matin). */
  function attendControleRecent(): boolean {
    const controle = lireControle(valeur(CLE_CONTROLE));
    if (mode === "arret" || !controle?.vert) return false;
    const maintenant = deps.maintenant();
    const essayer = (c: Controle) =>
      "ouvrir" in
      prochaineOuverture({
        mode: { mode: "marche" },
        maintenant,
        vagues: deps.vagues,
        lignes,
        controle: c,
      });
    const instant = maintenant.toISOString();
    return !essayer(controle) && essayer({ ...controle, debut: instant, fin: instant });
  }

  let issue: IssuePassage = "sans-controle";
  let confirmes: Defaut[] = [];
  let resultat: ResultatControle | null = null;

  if (
    controleDu({
      maintenant: deps.maintenant(),
      mode,
      controle: lireControle(valeur(CLE_CONTROLE)),
      etat,
      derniereOuverture,
      attendControleRecent: attendControleRecent(),
    })
  ) {
    const controler = () =>
      controlerEnLigne({
        base: deps.base,
        ouvertes: route.ouvertes,
        fermees: route.fermees,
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
    // Deux versions depuis plusieurs passages : une purge de mise en ligne a sans doute échoué, on la refait une fois.
    if (r.annule && etat.annules + 1 === PASSAGES_AVANT_ALERTE - 1 && (await demander("purger")))
      r = await controler();

    if (r.annule) {
      // Le vert précédent ne vaut plus : la version du site a changé depuis.
      etat = { ...etat, annules: etat.annules + 1, aRefaire: true };
      issue = "controle-annule";
    } else {
      // Sans version ou sans dernière vague, un résultat ne vaut pas un contrôle vert.
      if (!r.sha || r.sha === "inconnue" || r.derniereVague === "aucune")
        r = {
          ...r,
          vert: false,
          defauts: [
            { url: deps.base, motif: "contrôle incomplet : version ou vague inconnue" },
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
      await deps.ecrireControle(controle);
      lignes = [
        ...lignes.filter((l) => l.key !== CLE_CONTROLE),
        { key: CLE_CONTROLE, value: controle },
      ];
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

  if (confirmes.length > 0) {
    const vagueDe = new Map(
      route.ouvertes.map((p) => [new URL(p.url, deps.base).pathname, p.vague]),
    );
    await prevenir(
      `defauts:${jour}`,
      messageDefauts({
        base: deps.base,
        defauts: confirmes,
        vague: confirmes.map((d) => vagueDe.get(d.url)).find(Boolean) ?? null,
        enAttente: mode === "marche" ? (prochaine()?.nom ?? null) : null,
      }),
    );
  }

  if (mode === "arret") return issue;

  // Blocages que la confirmation par adresse ne voit pas : sans message, rien ne s'ouvrirait en silence.
  if (etat.annules >= PASSAGES_AVANT_ALERTE)
    await prevenir(`annules:${jour}`, messageControlesAnnules());
  if (
    mode === "marche" &&
    resultat &&
    etat.rouges >= PASSAGES_AVANT_ALERTE &&
    confirmes.length === 0
  )
    await prevenir(
      `instable:${jour}`,
      messageRougeInstable({
        base: deps.base,
        exemple: resultat.defauts[0] ?? null,
        enAttente: prochaine()?.nom ?? null,
      }),
    );

  // Contrôle à refaire (mise en ligne, contrôle annulé) : aucune décision sur un ancien résultat.
  if (etat.aRefaire) return issue;

  const entree = () => ({
    maintenant: deps.maintenant(),
    vagues: deps.vagues,
    lignes,
    controle: valeur(CLE_CONTROLE),
  });

  if (mode === "essai") {
    if (heure >= 8 && heure < 18) {
      // Mode « marche » simulé : la règle répond, rien n'est écrit ni demandé.
      const decision = prochaineOuverture({ ...entree(), mode: { mode: "marche" } });
      await prevenir(
        `essai:${jour}`,
        "ouvrir" in decision
          ? messageEssaiOuvrirait(decision.ouvrir)
          : messageEssaiAttendrait(prochaine()?.nom ?? null, decision.attendre),
      );
    }
    return issue;
  }

  // Nouvelle vague contrôlée au vert.
  if (resultat?.vert) {
    const derniere = effectives()
      .filter((v) => v.publiee)
      .at(-1);
    const ouverteLe = derniere ? lireOuvertures(lignes).get(derniere.nom)?.ouverteLe : null;
    if (
      derniere &&
      ouverteLe &&
      Date.parse(resultat.debut) > Date.parse(ouverteLe) &&
      deps.maintenant().getTime() - Date.parse(ouverteLe) < 24 * 3600_000
    ) {
      const suivante = prochaine();
      const demain = jourSuivant(jour);
      await prevenir(
        `ouverte:${derniere.nom}`,
        messageOuverte({
          vague: derniere.nom,
          pagesVague: route.ouvertes.filter((p) => p.vague === derniere.nom).length,
          pagesEnLigne: resultat.pages,
          prochaine: suivante
            ? { nom: suivante.nom, jour: suivante.date > demain ? suivante.date : demain }
            : null,
          demain,
        }),
      );
    }
  }

  // Ouverture : demandée à la route seulement si la règle, ici aussi, dit oui.
  const decision = prochaineOuverture({ ...entree(), mode: valeur(CLE_OUVERTURE_AUTO) });
  if ("ouvrir" in decision) {
    // Le bouton « Arrêter » a pu être pressé pendant le contrôle : relu juste avant de demander.
    const frais = await deps.lireReglages();
    if (lireMode(frais.find((l) => l.key === CLE_OUVERTURE_AUTO)?.value) !== "marche") return issue;
    const reponse = await demander("ouvrir");
    const motif = typeof reponse?.["attendre"] === "string" ? reponse["attendre"] : null;
    const dejaOuverte = motif?.endsWith("est déjà ouverte") === true;
    // Ouverte : vider Cloudflare. Sans réponse, ou déjà ouverte : elle l'est peut-être sans que le site l'ait relue.
    let siteAJour = true;
    if (typeof reponse?.["ouverte"] === "string")
      siteAJour = Boolean(reponse["reconciliation"]) && (await demander("purger")) !== null;
    else if (!reponse || dejaOuverte) siteAJour = false;
    if (!siteAJour) {
      etat = { ...etat, aRafraichir: true };
      await garder();
    }
    if (typeof reponse?.["ouverte"] === "string") return issue;
    // La route répond 200 avec un motif quand elle refuse d'ouvrir.
    if (dejaOuverte) return issue;
    if (motif) journal(`route : ouverture refusée : ${motif}`);
    await prevenir(`echec-ouverture:${jour}`, messageEchecOuverture(decision.ouvrir, motif));
  }
  return issue;
}
