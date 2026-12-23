/**
 * R16 : réponse « revenez plus tard » (503 + `Retry-After` + `no-store`), jamais une page vide ni un
 * 404. ÉTEINTE sans `MAINTENANCE_SITE="true"` (variable du SITE, pas du worker).
 * Restent servis : `/api/*` (contrôle de santé du conteneur), `robots.txt` (un 5xx ferait suspendre
 * toute exploration par Google) et la console. Compatible avec le runtime du proxy.
 */
type Env = Readonly<Record<string, string | undefined>>;

const DUREE_PAR_DEFAUT_S = 600;

const PAGE = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Maintenance en cours · Axion-IA.com</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;padding:24px;text-align:center;
background:#faf8f3;color:#2a2520;font-family:Manrope,system-ui,sans-serif}h1{color:#b23f16;font-size:1.6rem}</style>
</head><body><main><h1>Site en maintenance</h1>
<p>Axion-IA.com revient dans quelques minutes.</p></main></body></html>`;

function exempte(chemin: string, prefixeConsole: string | undefined): boolean {
  if (chemin === "/robots.txt" || chemin.startsWith("/api/")) return true;
  if (!prefixeConsole) return false;
  const [, langue, segment] = chemin.split("/");
  return (langue === "fr" || langue === "en") && segment === prefixeConsole;
}

export function reponseMaintenance(url: URL, env: Env = process.env): Response | null {
  if (env["MAINTENANCE_SITE"] !== "true") return null;
  if (exempte(url.pathname, env["ADMIN_URL_PREFIX"])) return null;
  const demande = Number(env["MAINTENANCE_RETRY_APRES_S"]);
  const duree = Number.isInteger(demande) && demande > 0 ? demande : DUREE_PAR_DEFAUT_S;
  return new Response(PAGE, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Retry-After": String(duree),
      "Cache-Control": "no-store",
    },
  });
}
