import { Icone, type NomIcone } from "../icones";

const TONS = {
  fait: { icone: "coche", classes: "bg-[var(--color-pep-vert-soft)] text-[var(--color-pep-vert)]" },
  attente: { icone: "horloge", classes: "bg-[var(--color-pep-or-soft)] text-fg" },
  action: { icone: "aide", classes: "bg-terracotta-soft text-terracotta-deep" },
  neutre: { icone: "cadenas", classes: "bg-sand text-fg-soft" },
} as const satisfies Record<string, { icone: NomIcone; classes: string }>;

/** Une étiquette d'état : une couleur, une icône ET un mot (jamais la couleur seule). Serveur. */
export function EtiquetteEtat({ ton, mot }: { ton: keyof typeof TONS; mot: string }) {
  const t = TONS[ton];
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[18px] font-bold ${t.classes}`}
    >
      <Icone nom={t.icone} taille={20} className="shrink-0" />
      {mot}
    </span>
  );
}
