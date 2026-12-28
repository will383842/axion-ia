import { NextResponse } from "next/server";
import type { LectureVerifiee } from "@/server/careers/cv-storage";

/** Réponse d'une route de la console quand un fichier reçu n'est pas servi. Rien n'est supprimé. */
export function refusOuverture(etat: Exclude<LectureVerifiee["etat"], "ok">): NextResponse {
  const infecte = etat === "infecte";
  return new NextResponse(
    infecte
      ? "L'antivirus a refusé ce fichier : il reste conservé, mais ne peut pas être ouvert."
      : "Le contrôle antivirus ne répond pas. Le fichier est conservé : réessayez dans quelques minutes.",
    {
      status: infecte ? 409 : 503,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        ...(infecte ? {} : { "Retry-After": "120" }),
      },
    },
  );
}
