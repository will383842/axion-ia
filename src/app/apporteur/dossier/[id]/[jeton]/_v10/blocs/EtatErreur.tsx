import { TEXTES_COMMUNS } from "../../_communs/textes-communs";

/** État d'erreur : « Réessayer » est un lien vers la même adresse (aucun JavaScript). Serveur. */
export function EtatErreur({ href }: { href: string }) {
  return (
    <div
      role="alert"
      className="bg-paper border-border flex flex-col items-start gap-4 rounded-2xl border p-6"
    >
      <p className="text-fg text-[18px] font-bold">{TEXTES_COMMUNS.problemeSurvenu}</p>
      <a
        href={href}
        className="border-terracotta text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center rounded-xl border-2 px-5 text-[19px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
      >
        {TEXTES_COMMUNS.reessayer}
      </a>
    </div>
  );
}
