import { Icone, type NomIcone } from "../icones";

/** État vide : un visuel, une phrase, une action. Serveur. */
export function EtatVide({
  icone,
  phrase,
  action,
}: {
  icone: NomIcone;
  phrase: string;
  action?: { href: string; libelle: string };
}) {
  return (
    <div className="border-border-strong flex flex-col items-center gap-4 rounded-2xl border-2 border-dashed px-6 py-10 text-center">
      <span className="bg-sand text-terracotta-deep flex size-16 items-center justify-center rounded-full">
        <Icone nom={icone} taille={32} />
      </span>
      <p className="text-fg max-w-[32ch] text-[18px] leading-relaxed">{phrase}</p>
      {action ? (
        <a
          href={action.href}
          className="text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center text-[17px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
        >
          {action.libelle}
        </a>
      ) : null}
    </div>
  );
}
