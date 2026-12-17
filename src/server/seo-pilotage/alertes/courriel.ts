/** Courriel groupé des alertes du pilotage SEO. Module PUR : du texte et du HTML, rien d'autre. */
import type { Alerte } from "./detecteurs";

function echapper(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function dureeRepetition(alertes: ReadonlyArray<Alerte>): string {
  const lib = (s: number): string => (s > 86_400 ? `${Math.round(s / 86_400)} jours` : "24 h");
  const durees = [...new Set(alertes.map((a) => a.repetitionS ?? 86_400))].sort((x, y) => x - y);
  return durees.length <= 1
    ? `Un même problème n'est signalé qu'une fois par ${lib(durees[0] ?? 86_400)}.`
    : `Un même problème n'est signalé qu'une fois par ${durees.map(lib).join(" ou ")}, selon sa nature.`;
}

export function construireCourrielAlertes(
  alertes: ReadonlyArray<Alerte>,
  lienConsole: string,
): { subject: string; html: string; text: string } {
  const n = alertes.length;
  const urgentes = alertes.filter((a) => a.niveau !== "info").length;
  const subject =
    urgentes > 0
      ? `Alerte SEO Axion-IA.com — ${urgentes} problème${urgentes > 1 ? "s" : ""} à regarder`
      : `Information SEO Axion-IA.com — ${n} point${n > 1 ? "s" : ""} à lire`;
  const text = [
    "Alerte du pilotage SEO Axion-IA.com",
    "",
    ...alertes.flatMap((a, i) => [
      `${i + 1}. ${a.niveau === "info" ? "(Information) " : ""}${a.titre}`,
      `   Ce qui se passe : ${a.quoi}`,
      `   Quoi faire : ${a.action}`,
      "",
    ]),
    `Console du pilotage : ${lienConsole}`,
  ].join("\n");
  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"></head>
<body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:20px">
  <h2 style="color:#c24a1b">Alerte du pilotage SEO</h2>
  ${alertes
    .map(
      (a) =>
        `<div style="border-left:4px solid #c24a1b;padding:4px 12px;margin:16px 0"><p style="margin:0;font-weight:bold">${echapper((a.niveau === "info" ? "(Information) " : "") + a.titre)}</p><p style="margin:6px 0"><b>Ce qui se passe :</b> ${echapper(a.quoi)}</p><p style="margin:6px 0"><b>Quoi faire :</b> ${echapper(a.action)}</p></div>`,
    )
    .join("")}
  <p><a href="${echapper(lienConsole)}" style="color:#1a4dd9">Ouvrir la console du pilotage</a></p>
  <p style="margin-top:30px;font-size:12px;color:#999">Alerte automatique du pilotage SEO — Axion-IA.com. ${dureeRepetition(alertes)}</p>
</body></html>`;
  return { subject, html, text };
}
