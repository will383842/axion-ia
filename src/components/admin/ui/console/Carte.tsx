/** Carte blanche à 12 px, avec au besoin un liseré épais en tête (brique : urgent ; ambre : à faire). */
import { cn } from "@/lib/utils";

const LISERE = {
  brique: "overflow-hidden border-t-[6px]! border-t-[color:var(--cd-brique)]!",
  ambre: "overflow-hidden border-t-[6px]! border-t-[color:var(--cd-ambre)]!",
  brouillon: "border-2! border-dashed! border-[color:var(--cd-controle)]!",
} as const;

export function Carte({
  comme: Balise = "section",
  lisere,
  className,
  children,
  ...attributs
}: {
  comme?: "section" | "li" | "div" | "article";
  lisere?: keyof typeof LISERE;
  className?: string;
  children: React.ReactNode;
} & Pick<React.HTMLAttributes<HTMLElement>, "aria-label" | "aria-labelledby">): React.ReactElement {
  return (
    <Balise {...attributs} className={cn("carte p-5", lisere && LISERE[lisere], className)}>
      {children}
    </Balise>
  );
}
