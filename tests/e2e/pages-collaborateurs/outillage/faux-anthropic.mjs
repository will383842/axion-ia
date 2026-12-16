// Faux api.anthropic.com du bac à sable (HTTPS 127.0.0.1:443, hôte renvoyé par /etc/hosts, certificat auto-signé
// à faire connaître au worker par NODE_EXTRA_CA_CERTS). Réponses déterministes, aucune sortie réseau.
//  - rédaction : chaque section reprise telle quelle, préfixée d'une phrase fictive ;
//  - contrôle : tout fidèle ;
//  - MODE (fichier $FAUX_ANTHROPIC_MODE) : « ok » (défaut) ou « 500 » (repli).
// Les appels sont comptés dans $FAUX_ANTHROPIC_COMPTE (une ligne par appel : « redaction » ou « controle »).
import { appendFileSync, readFileSync } from "node:fs";
import { createServer } from "node:https";

if (process.env.PAGES_COLLABORATEURS_BAC_A_SABLE !== "1") {
  throw new Error("Bac à sable refusé : PAGES_COLLABORATEURS_BAC_A_SABLE=1 est requis.");
}
const MODE = process.env.FAUX_ANTHROPIC_MODE ?? "/tmp/faux-anthropic.mode";
const COMPTE = process.env.FAUX_ANTHROPIC_COMPTE ?? "/tmp/faux-anthropic.compte";
const mode = () => {
  try {
    return readFileSync(MODE, "utf8").trim();
  } catch {
    return "ok";
  }
};
const decode = (s) =>
  s
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");

createServer(
  { key: readFileSync(process.env.FAUX_CLE), cert: readFileSync(process.env.FAUX_CERT) },
  (req, res) => {
    let corps = "";
    req.on("data", (c) => (corps += c));
    req.on("end", () => {
      let message = "";
      try {
        message = String(JSON.parse(corps).messages?.[0]?.content ?? "");
      } catch {
        /* corps illisible */
      }
      const redaction = message.includes("<reponses>");
      appendFileSync(COMPTE, (redaction ? "redaction" : "controle") + "\n");
      if (mode() === "500") {
        res.writeHead(500, { "content-type": "application/json" }).end('{"type":"error"}');
        return;
      }
      const sections = {};
      if (redaction) {
        for (const m of message.matchAll(/<section id="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g)) {
          sections[m[1]] = "Voici ce que je fais. " + decode(m[2]).trim();
        }
      } else {
        for (const m of message.matchAll(/<section id="([^"]+)">/g))
          sections[m[1]] = { fidele: true, constats: [] };
      }
      res.writeHead(200, { "content-type": "application/json" }).end(
        JSON.stringify({
          content: [{ type: "text", text: JSON.stringify({ sections }) }],
          usage: { input_tokens: 800, output_tokens: 400 },
          stop_reason: "end_turn",
        }),
      );
    });
  },
).listen(443, "127.0.0.1", () => process.stdout.write("faux anthropic : 127.0.0.1:443\n"));
