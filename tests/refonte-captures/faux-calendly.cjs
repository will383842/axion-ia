/* eslint-disable @typescript-eslint/no-require-imports -- fichier de routine en CommonJS (chargé par --require), jamais lancé par la CI */
/**
 * Faux Calendly de routine (PLAN-CODE-PAGES § 8.4) — JAMAIS en CI, JAMAIS en production.
 *
 * Le site appelle Calendly CÔTÉ SERVEUR (`src/server/calendly/api.ts`, adresse fixe
 * `https://api.calendly.com`) : Playwright ne peut pas l'intercepter. Ce fichier remplace
 * `globalThis.fetch` du processus Node qui sert le site, AVANT que Next ne l'enveloppe :
 *
 *   CALENDLY_API_TOKEN=faux RESERVATION_DIRECTE_ACTIVE=true \
 *   NODE_OPTIONS="--require ./tests/refonte-captures/faux-calendly.cjs" pnpm exec next start
 *
 * Règles :
 *  - toute requête vers un hôte `calendly.com` (ou sous-domaine) est répondue ICI, jamais envoyée.
 *    Une adresse que le faux ne connaît pas rend 404 (et reste notée dans `appels`) : elle ne sort pas ;
 *  - tout autre hôte (le site local, etc.) passe au vrai `fetch`, inchangé ;
 *  - aucune donnée personnelle : tout est figé et fictif.
 *
 * Le journal des appels est écrit (une ligne JSON par appel) dans le fichier nommé par
 * `FAUX_CALENDLY_JOURNAL`, s'il est défini : le test de bout en bout s'en sert pour prouver
 * qu'aucun appel n'est sorti et que la page a bien lu le faux.
 *
 * `FAUX_CALENDLY_AUTO=0` : n'installe rien au chargement (tests unitaires).
 */
const fs = require("node:fs");

const BASE = "https://api.calendly.com";
const UUID_EVENEMENT = "fa0e0000-1111-2222-3333-444455556666";
const URI_TYPE = `${BASE}/event_types/FAUXTYPE-0001`;
const URI_EVENEMENT = `${BASE}/scheduled_events/${UUID_EVENEMENT}`;

const TYPE = {
  uri: URI_TYPE,
  name: "Échange de projet (30 min) — faux",
  slug: "echange-projet-faux",
  active: true,
  kind: "solo",
  duration: 30,
  scheduling_url: "https://calendly.com/faux/echange-projet-faux",
  custom_questions: [],
  locations: [{ kind: "google_conference" }],
};

const EVENEMENT = {
  uri: URI_EVENEMENT,
  name: TYPE.name,
  status: "active",
  start_time: "2027-01-12T09:00:00.000000Z",
  end_time: "2027-01-12T09:30:00.000000Z",
  event_type: URI_TYPE,
  location: {
    type: "google_conference",
    status: "pushed",
    join_url: "https://meet.example.invalid/faux-rendez-vous",
  },
};

function json(statut, corps) {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { "content-type": "application/json" },
  });
}

function estHoteCalendly(hote) {
  return hote === "calendly.com" || hote.endsWith(".calendly.com");
}

function urlDe(entree) {
  if (typeof entree === "string") return entree;
  if (entree instanceof URL) return entree.href;
  if (entree && typeof entree.url === "string") return entree.url;
  return String(entree);
}

/** Réponse figée pour une adresse de l'API (`api.calendly.com`), ou `null` si inconnue. */
function reponseApi(methode, url) {
  const u = new URL(url);
  const chemin = u.pathname.replace(/\/+$/, "");
  if (u.hostname !== "api.calendly.com") return null;

  if (methode === "GET" && chemin === "/event_types") {
    return json(200, { collection: [TYPE], pagination: { count: 1, next_page: null } });
  }
  if (methode === "GET" && chemin === "/users/me") return null; // jamais lu par le parcours : 404
  if (methode === "GET" && chemin === "/event_type_available_times") {
    const creneaux = ["2027-01-12T09:00:00.000000Z", "2027-01-12T10:00:00.000000Z"].map(
      (debut) => ({
        status: "available",
        invitees_remaining: 1,
        start_time: debut,
        scheduling_url: `${TYPE.scheduling_url}/${debut}`,
      }),
    );
    return json(200, { collection: creneaux });
  }
  if (methode === "GET" && chemin === `/scheduled_events/${UUID_EVENEMENT}`) {
    return json(200, { resource: EVENEMENT });
  }
  if (methode === "GET" && chemin === `/scheduled_events/${UUID_EVENEMENT}/invitees`) {
    return json(200, { collection: [], pagination: { count: 0, next_page: null } });
  }
  if (methode === "POST" && chemin === "/invitees") {
    return json(201, {
      resource: {
        uri: `${BASE}/scheduled_events/${UUID_EVENEMENT}/invitees/FAUXINV-0001`,
        event: URI_EVENEMENT,
        status: "active",
        location: EVENEMENT.location,
      },
    });
  }
  return null;
}

/**
 * Installe le faux sur `cible` (par défaut `globalThis`). Rend l'état : `appels` liste chaque requête
 * adressée à un hôte Calendly (méthode + adresse), servie ou refusée.
 */
function installer(cible) {
  const reel = cible.fetch;
  const etat = { appels: [] };
  const journal = process.env.FAUX_CALENDLY_JOURNAL;

  cible.fetch = async function fauxFetch(entree, init) {
    const url = urlDe(entree);
    let hote = "";
    try {
      hote = new URL(url).hostname;
    } catch {
      return reel.call(cible, entree, init);
    }
    if (!estHoteCalendly(hote)) return reel.call(cible, entree, init);

    const methode = String(
      (init && init.method) || (entree && typeof entree === "object" && entree.method) || "GET",
    ).toUpperCase();
    const reponse =
      reponseApi(methode, url) || json(404, { title: "Not Found", message: "faux-calendly" });
    const ligne = { methode, url, statut: reponse.status };
    etat.appels.push({ methode, url });
    if (journal) {
      try {
        fs.appendFileSync(journal, JSON.stringify(ligne) + "\n");
      } catch {
        // le journal est un confort de routine : jamais une raison de casser le site
      }
    }
    return reponse;
  };
  return etat;
}

if (process.env.FAUX_CALENDLY_AUTO !== "0") installer(globalThis);

module.exports = { installer, UUID_EVENEMENT, URI_TYPE, EVENEMENT, TYPE };
