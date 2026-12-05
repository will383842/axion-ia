// PUITS SMTP LOCAL — capture tout e-mail émis par le worker, ne relaie RIEN (aucun fournisseur réel).
//   · SMTP 127.0.0.1:2525 (sans TLS, sans authentification) : le worker, en non-production, s'y branche
//     par défaut (SMTP_HOST/SMTP_PORT, sans SMTP_USER/SMTP_PASS — cf. src/lib/email/client.ts).
//   · HTTP 127.0.0.1:8026 : GET /api/messages (JSON), GET /api/reset (vide), DELETE idem,
//     GET /m/<n> (page de lecture : en-têtes + HTML du message + liste des pièces),
//     GET /m/<n>/html (le HTML seul), GET /m/<n>/pj/<k> (octets d'une pièce jointe).
// Usage : node puits-smtp.mjs
import { createServer as smtp } from "node:net";
import { createServer as http } from "node:http";
import { createHash } from "node:crypto";

const messages = [];

function decoderQp(s) {
  return Buffer.from(
    s
      .replace(/=\r?\n/g, "")
      .replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))),
    "latin1",
  );
}
function decoderMotsRfc2047(v) {
  // RFC 2047 §6.2 : l'espace entre deux mots encodés adjacents n'est pas du texte.
  v = v.replace(/(\?=)\s+(?==\?)/g, "$1");
  return v.replace(/=\?([^?]+)\?([BQbq])\?([^?]*)\?=/g, (_, _cs, enc, t) =>
    enc.toUpperCase() === "B"
      ? Buffer.from(t, "base64").toString("utf8")
      : decoderQp(t.replace(/_/g, " ")).toString("utf8"),
  );
}
function separer(brut) {
  const i = brut.indexOf("\r\n\r\n");
  const j = brut.indexOf("\n\n");
  const k = i >= 0 && (j < 0 || i < j) ? i : j;
  const l = k === i ? 4 : 2;
  if (k < 0) return { tete: brut, corps: "" };
  return { tete: brut.slice(0, k), corps: brut.slice(k + l) };
}
function entetes(tete) {
  const h = {};
  for (const l of tete.replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/)) {
    const m = l.match(/^([^:]+):\s*(.*)$/);
    if (m) h[m[1].toLowerCase()] = m[2];
  }
  return h;
}
function parametre(v = "", nom) {
  const m = v.match(new RegExp(`${nom}\\*?="?([^";]+)"?`, "i"));
  return m ? m[1] : undefined;
}
function octets(corps, enc) {
  const e = (enc ?? "7bit").toLowerCase();
  if (e === "base64") return Buffer.from(corps.replace(/\s+/g, ""), "base64");
  if (e === "quoted-printable") return decoderQp(corps);
  return Buffer.from(corps, "latin1");
}
function parser(brut, parties) {
  const { tete, corps } = separer(brut);
  const h = entetes(tete);
  const type = (h["content-type"] ?? "text/plain").toLowerCase();
  if (type.startsWith("multipart/")) {
    const b = parametre(h["content-type"], "boundary");
    const morceaux = corps.split(`--${b}`).slice(1);
    for (const m of morceaux) {
      if (m.startsWith("--")) break;
      parser(m.replace(/^\r?\n/, ""), parties);
    }
    return;
  }
  const disp = (h["content-disposition"] ?? "").toLowerCase();
  const nom =
    parametre(h["content-disposition"], "filename") ?? parametre(h["content-type"], "name");
  const contenu = octets(corps, h["content-transfer-encoding"]);
  if (nom || disp.startsWith("attachment")) {
    parties.pj.push({
      nom: decoderMotsRfc2047(nom ?? "sans-nom"),
      type: type.split(";")[0],
      taille: contenu.length,
      contenu,
      sha: createHash("sha256").update(contenu).digest("hex").slice(0, 12),
    });
  } else if (type.startsWith("text/html")) parties.html = contenu.toString("utf8");
  else if (type.startsWith("text/plain")) parties.texte = contenu.toString("utf8");
}
function enregistrer(brut, enveloppe) {
  const { tete } = separer(brut);
  const h = entetes(tete);
  const parties = { pj: [] };
  parser(brut, parties);
  messages.push({
    n: messages.length,
    recu: new Date().toISOString(),
    de: decoderMotsRfc2047(h["from"] ?? enveloppe.de),
    a: decoderMotsRfc2047(h["to"] ?? enveloppe.a.join(",")),
    cc: h["cc"],
    objet: decoderMotsRfc2047(h["subject"] ?? ""),
    enTetes: h,
    html: parties.html ?? "",
    texte: parties.texte ?? "",
    pj: parties.pj,
  });
}

smtp((s) => {
  let tampon = "";
  let data = null;
  const env = { de: "", a: [] };
  s.write("220 puits.local ESMTP\r\n");
  s.on("data", (d) => {
    tampon += d.toString("latin1");
    for (;;) {
      if (data !== null) {
        const fin = tampon.indexOf("\r\n.\r\n");
        if (fin < 0) return;
        data = tampon.slice(0, fin);
        tampon = tampon.slice(fin + 5);
        enregistrer(data.replace(/\r\n\.\./g, "\r\n."), env);
        data = null;
        env.a = [];
        s.write("250 2.0.0 OK capturé\r\n");
        continue;
      }
      const i = tampon.indexOf("\r\n");
      if (i < 0) return;
      const l = tampon.slice(0, i);
      tampon = tampon.slice(i + 2);
      const u = l.toUpperCase();
      if (u.startsWith("EHLO")) s.write("250-puits.local\r\n250 8BITMIME\r\n");
      else if (u.startsWith("HELO")) s.write("250 puits.local\r\n");
      else if (u.startsWith("MAIL FROM")) {
        env.de = l;
        s.write("250 OK\r\n");
      } else if (u.startsWith("RCPT TO")) {
        env.a.push(l);
        s.write("250 OK\r\n");
      } else if (u === "DATA") {
        data = "";
        s.write("354 go\r\n");
      } else if (u.startsWith("RSET")) s.write("250 OK\r\n");
      else if (u.startsWith("NOOP")) s.write("250 OK\r\n");
      else if (u.startsWith("QUIT")) {
        s.write("221 bye\r\n");
        s.end();
        return;
      } else s.write("250 OK\r\n");
    }
  });
  s.on("error", () => {});
}).listen(2525, "127.0.0.1", () => console.warn("puits SMTP : 127.0.0.1:2525"));

const resume = (m) => ({
  n: m.n,
  recu: m.recu,
  de: m.de,
  a: m.a,
  cc: m.cc,
  objet: m.objet,
  htmlTaille: m.html.length,
  texteTaille: m.texte.length,
  pj: m.pj.map(({ nom, type, taille, sha }) => ({ nom, type, taille, sha })),
});
const esc = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );

http((rq, rs) => {
  const u = new URL(rq.url, "http://x");
  const p = u.pathname;
  if (p === "/api/messages") {
    rs.setHeader("content-type", "application/json");
    return rs.end(JSON.stringify(messages.map(resume)));
  }
  if (p === "/api/reset") {
    messages.length = 0;
    return rs.end("ok");
  }
  let m = p.match(/^\/m\/(\d+)(?:\/(html|pj)(?:\/(\d+))?)?$/);
  if (!m || !messages[+m[1]]) {
    rs.statusCode = 404;
    return rs.end("introuvable");
  }
  const msg = messages[+m[1]];
  if (m[2] === "html") {
    rs.setHeader("content-type", "text/html; charset=utf-8");
    return rs.end(msg.html || `<pre>${esc(msg.texte)}</pre>`);
  }
  if (m[2] === "pj") {
    const pj = msg.pj[+m[3]];
    if (!pj) {
      rs.statusCode = 404;
      return rs.end("pj introuvable");
    }
    rs.setHeader("content-type", pj.type);
    return rs.end(pj.contenu);
  }
  rs.setHeader("content-type", "text/html; charset=utf-8");
  rs.end(`<!doctype html><meta charset=utf-8><body style="margin:0;font:14px system-ui;background:#eee">
<div style="padding:8px 12px;background:#fff;border-bottom:1px solid #ccc">
<div><b>Objet :</b> <span id="objet">${esc(msg.objet)}</span></div>
<div><b>De :</b> ${esc(msg.de)} &nbsp; <b>À :</b> ${esc(msg.a)}</div>
<div id="pj"><b>Pièces jointes (${msg.pj.length}) :</b> ${msg.pj.map((x, k) => `<a href="/m/${msg.n}/pj/${k}">${esc(x.nom)}</a> (${x.type}, ${x.taille} o)`).join(" · ") || "aucune"}</div></div>
<iframe src="/m/${msg.n}/html" style="width:100%;height:calc(100vh - 80px);border:0;background:#fff"></iframe>`);
}).listen(8026, "127.0.0.1", () => console.warn("puits HTTP : 127.0.0.1:8026"));
