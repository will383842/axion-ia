import { NextResponse } from "next/server";
import type { LectureVerifiee } from "@/server/careers/cv-storage";

/** Page sans script, lisible au téléphone. Textes fixes seulement : rien n'est échappé. */
function pageDeRefus(titre: string, phrase: string): string {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${titre}</title><style>body{margin:0;padding:24px;background:#faf8f3;color:#2a2520;font:18px/1.5 Manrope,system-ui,sans-serif}main{max-width:32rem;margin:10vh auto 0}h1{font-size:1.4rem;line-height:1.3}</style></head><body><main><h1>${titre}</h1><p>${phrase}</p><p>Revenez en arrière pour retrouver le dossier.</p></main></body></html>`;
}

/** Réponse d'une route de la console quand un fichier reçu n'est pas servi. Rien n'est supprimé. */
export function refusOuverture(etat: Exclude<LectureVerifiee["etat"], "ok">): NextResponse {
  const infecte = etat === "infecte";
  return new NextResponse(
    pageDeRefus(
      infecte ? "Fichier refusé" : "Fichier pas encore vérifié",
      infecte
        ? "L'antivirus a refusé ce fichier : il reste conservé, mais ne peut pas être ouvert."
        : "Le contrôle antivirus ne répond pas. Le fichier est conservé : réessayez dans quelques minutes.",
    ),
    {
      status: infecte ? 409 : 503,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        ...(infecte ? {} : { "Retry-After": "120" }),
      },
    },
  );
}

export const MESSAGE_FICHIER_ABSENT = "Fichier absent du serveur, à redemander au candidat.";

/** Le dossier pointe vers un fichier que le disque n'a plus. */
export function refusFichierAbsent(): NextResponse {
  return new NextResponse(MESSAGE_FICHIER_ABSENT, {
    status: 404,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
