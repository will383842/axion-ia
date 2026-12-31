import { NextResponse } from "next/server";
import type { LectureVerifiee } from "@/server/careers/cv-storage";
import { MESSAGE_TROP_GROS, type IssueControle } from "@/server/securite/fichiers-a-controler";

/** Page sans script, lisible au téléphone. Textes fixes seulement : rien n'est échappé. */
function pageDeRefus(titre: string, phrase: string): string {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${titre}</title><style>body{margin:0;padding:24px;background:#faf8f3;color:#2a2520;font:18px/1.5 Manrope,system-ui,sans-serif}main{max-width:32rem;margin:10vh auto 0}h1{font-size:1.4rem;line-height:1.3}</style></head><body><main><h1>${titre}</h1><p>${phrase}</p><p>Revenez en arrière pour retrouver le dossier.</p></main></body></html>`;
}

function reponsePage(
  titre: string,
  phrase: string,
  status: number,
  reessayer: boolean,
): NextResponse {
  return new NextResponse(pageDeRefus(titre, phrase), {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      ...(reessayer ? { "Retry-After": "120" } : {}),
    },
  });
}

/** Réponse d'une route de la console quand un fichier reçu n'est pas servi. Rien n'est supprimé. */
export function refusOuverture(etat: Exclude<LectureVerifiee["etat"], "ok">): NextResponse {
  if (etat === "trop_gros") return reponsePage("Fichier bloqué", MESSAGE_TROP_GROS, 409, false);
  const infecte = etat === "infecte";
  return reponsePage(
    infecte ? "Fichier refusé" : "Fichier pas encore vérifié",
    infecte
      ? "L'antivirus a refusé ce fichier : il reste conservé, mais ne peut pas être ouvert."
      : "Le contrôle antivirus ne répond pas. Le fichier est conservé : réessayez dans quelques minutes.",
    infecte ? 409 : 503,
    !infecte,
  );
}

/** Même page pour une pièce, un RIB ou un document que le contrôle garde fermé. */
export function refusControle(suite: Exclude<IssueControle, "ok">): NextResponse {
  return suite === "trop_gros"
    ? reponsePage("Fichier bloqué", MESSAGE_TROP_GROS, 409, false)
    : refusOuverture(suite);
}

export const MESSAGE_FICHIER_ABSENT = "Fichier absent du serveur, à redemander au candidat.";
export const MESSAGE_STOCKAGE_INACCESSIBLE =
  "Fichiers momentanément inaccessibles : ne redemandez rien au candidat, réessayez plus tard.";

/** Le dossier pointe vers un fichier que le disque n'a plus, ou le disque des fichiers manque en entier. */
export function refusFichierAbsent(inaccessible = false): NextResponse {
  return inaccessible
    ? reponsePage("Fichiers inaccessibles", MESSAGE_STOCKAGE_INACCESSIBLE, 503, true)
    : reponsePage("Fichier absent", MESSAGE_FICHIER_ABSENT, 404, false);
}
