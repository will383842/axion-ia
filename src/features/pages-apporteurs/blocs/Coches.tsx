/** Liste de points : une coche, ou une croix à partir du rang `croixDes` (ce qui est refusé, impossible, à éviter). */
import { PictoTrait } from "@/components/pages-2027/socle/PictoTrait";

export function Signe({ croix, classe }: { croix: boolean; classe: string }) {
  if (!croix) return <PictoTrait nom="coche" classe={classe} />;
  return (
    <svg
      className={classe}
      data-signe="croix"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
    </svg>
  );
}

export function estCroix(rang: number, croixDes: number | undefined): boolean {
  return croixDes !== undefined && rang >= croixDes;
}

export function Coches({
  points,
  croixDes,
  classe = "aa-coches",
}: {
  points: ReadonlyArray<string>;
  croixDes?: number | undefined;
  classe?: string;
}) {
  return (
    <ul className={classe}>
      {points.map((p, i) => (
        <li key={p}>
          <Signe croix={estCroix(i, croixDes)} classe="aa-ic" />
          <span>{p}</span>
        </li>
      ))}
    </ul>
  );
}
