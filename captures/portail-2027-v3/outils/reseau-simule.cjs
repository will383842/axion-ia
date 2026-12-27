// Préchargé par `node --require` dans le serveur Next : AUCUN appel ne sort du bac à sable.
// api.calendly.com est simulé (données fictives) ; tout autre hôte non local est refusé et journalisé.
const JOUR = 86_400_000;
const API = "https://api.calendly.com";
const vrai = globalThis.fetch;
const json = (corps, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { "content-type": "application/json" } });
const annules = new Set();
const TYPE = {
  uri: `${API}/event_types/RECETTE-TYPE-appel`,
  slug: "appel",
  active: true,
  duration: 30,
  name: "Échange projet",
  scheduling_url: "https://calendly.com/recette-fictive/appel",
  custom_questions: [],
  locations: [{ kind: "google_conference" }, { kind: "outbound_call" }],
};
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;

function calendly(url, init) {
  const p = url.pathname;
  const methode = (init && init.method) || "GET";
  if (p === "/users/me") return json({ resource: { uri: `${API}/users/RECETTE` } });
  if (p === "/event_types") return json({ collection: [TYPE], pagination: { next_page: null } });
  if (p === "/event_type_available_times") {
    const debut = Date.parse(url.searchParams.get("start_time"));
    const fin = Date.parse(url.searchParams.get("end_time"));
    const collection = [];
    for (let j = Math.floor(debut / JOUR) * JOUR; j < fin; j += JOUR) {
      if ([0, 6].includes(new Date(j).getUTCDay())) continue;
      for (let m = 8 * 60; m < 17 * 60; m += 30) {
        const t = j + m * 60_000;
        if (t <= debut || t >= fin || (m >= 11 * 60 && m < 13 * 60)) continue;
        const iso = new Date(t).toISOString();
        collection.push({
          status: "available",
          invitees_remaining: 1,
          start_time: iso,
          scheduling_url: `${TYPE.scheduling_url}/${iso}`,
        });
      }
    }
    return json({ collection });
  }
  if (p === "/invitees" && methode === "POST") {
    const corps = JSON.parse(init.body);
    // Un créneau à :30 est « pris entre-temps » : sert à voir le message d'échec.
    if (new Date(corps.start_time).getUTCMinutes() === 30)
      return json(
        {
          title: "Invalid Argument",
          message: "The supplied parameters are invalid.",
          details: [
            {
              parameter: "start_time",
              message: "Cette heure de début est déjà occupée",
              code: "already_filled",
            },
          ],
        },
        400,
      );
    const ev = `${API}/scheduled_events/aaaaaaaa-0000-4000-8000-000000000999`;
    return json(
      {
        resource: {
          uri: `${ev}/invitees/inv-999`,
          event: ev,
          status: "active",
          cancel_url: "https://calendly.com/x",
          reschedule_url: "https://calendly.com/y",
        },
      },
      201,
    );
  }
  const m = /^\/scheduled_events\/([^/]+)(\/.*)?$/.exec(p);
  if (m) {
    const [, id, suite] = m;
    // L'identifiant finissant par 500 simule un agenda muet.
    if (suite === "/cancellation") {
      if (id.endsWith("500")) return json({ message: "panne simulée" }, 503);
      annules.add(id);
      return json({ resource: {} }, 201);
    }
    const uri = `${API}/scheduled_events/${id}`;
    const start = new Date(Date.now() + 12 * JOUR).toISOString();
    if (!suite)
      return json({
        resource: {
          uri,
          name: TYPE.name,
          event_type: TYPE.uri,
          status: annules.has(id) ? "canceled" : "active",
          start_time: start,
          end_time: start,
          location: { type: "google_conference", join_url: "https://visio.example.test/x" },
        },
      });
    return json({ collection: [], pagination: { next_page: null } });
  }
  return json({ title: "Resource Not Found", message: "recette" }, 404);
}

globalThis.fetch = async (entree, init) => {
  const url = new URL(
    typeof entree === "string" ? entree : entree instanceof URL ? entree.href : entree.url,
  );
  if (LOCAL.test(url.hostname)) return vrai(entree, init);
  if (url.hostname === "api.calendly.com") return calendly(url, init);
  if (url.protocol === "data:" || url.protocol === "blob:") return vrai(entree, init);
  console.warn(`[recette] appel extérieur REFUSÉ : ${url.hostname}`);
  throw new TypeError(`recette : appel extérieur refusé (${url.hostname})`);
};

// Les autres clients (nodemailer, sockets) : connexion TCP refusée hors machine locale.
const net = require("node:net");
const connecter = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const o = Array.isArray(args[0]) ? args[0][0] : args[0];
  const hote =
    o && typeof o === "object" ? o.host : typeof args[1] === "string" ? args[1] : undefined;
  if (hote && !/^(localhost|127\.0\.0\.1|::1|0\.0\.0\.0|::)$/.test(hote)) {
    console.warn(`[recette] connexion TCP REFUSÉE : ${hote}`);
    process.nextTick(() => this.destroy(new Error(`recette : ${hote} refusé`)));
    return this;
  }
  return connecter.apply(this, args);
};

// Stockage distant simulé en mémoire (lancer avec RECETTE_STOCKAGE=1) : sert à voir une signature tracée enregistrée.
if (process.env.RECETTE_STOCKAGE) {
  const https = require("node:https");
  const http = require("node:http");
  const { createHash } = require("node:crypto");
  const objets = new Map();
  const srv = http.createServer((q, r) => {
    const morceaux = [];
    q.on("data", (d) => morceaux.push(d));
    q.on("end", () => {
      const cle = (q.headers.host ?? "") + q.url.split("?")[0];
      if (q.method === "PUT") {
        const corps = Buffer.concat(morceaux);
        objets.set(cle, corps);
        // Corps découpé par le SDK : son empreinte n'est pas celle du fichier, on ne l'annonce pas.
        if (!/aws-chunked/.test(q.headers["content-encoding"] ?? ""))
          r.setHeader("etag", `"${createHash("md5").update(corps).digest("hex")}"`);
        return r.end();
      }
      if (q.method === "DELETE") return (objets.delete(cle), (r.statusCode = 204), r.end());
      const o = objets.get(cle);
      if (!o) return ((r.statusCode = 404), r.end());
      r.setHeader("content-length", o.length);
      return r.end(q.method === "HEAD" ? undefined : o);
    });
  });
  srv.listen(0, "127.0.0.1");
  srv.unref();
  const requete = https.request;
  https.request = function (o, ...suite) {
    if (
      o &&
      typeof o === "object" &&
      /\.r2\.cloudflarestorage\.com$/.test(o.host ?? o.hostname ?? "")
    )
      return http.request(
        {
          ...o,
          agent: undefined,
          protocol: "http:",
          host: "127.0.0.1",
          hostname: "127.0.0.1",
          port: srv.address().port,
        },
        ...suite,
      );
    return requete.call(this, o, ...suite);
  };
}
