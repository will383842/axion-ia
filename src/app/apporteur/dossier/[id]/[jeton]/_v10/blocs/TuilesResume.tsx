import { Icone, type NomIcone } from "../icones";

export type TuileResume = { href: string; icone: NomIcone; nombre: number; libelle: string };

/** Tuiles chiffrées cliquables (liens GET, sans JavaScript) : icône, nombre, libellé. Serveur. */
export function TuilesResume({ tuiles }: { tuiles: TuileResume[] }) {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {tuiles.map((t) => (
        <li key={t.href}>
          <a
            href={t.href}
            className="bg-paper border-border hover:border-border-strong focus-visible:outline-terracotta flex min-h-[48px] items-center gap-4 rounded-2xl border p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
          >
            <span className="bg-terracotta-soft text-terracotta-deep flex size-12 shrink-0 items-center justify-center rounded-full">
              <Icone nom={t.icone} />
            </span>
            <span className="min-w-0">
              <span className="text-fg block text-[28px] leading-none font-extrabold">
                {t.nombre}
              </span>
              <span className="text-fg-soft mt-1 block text-[16px]">{t.libelle}</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
