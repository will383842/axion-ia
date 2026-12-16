import type { ReactElement, ReactNode } from "react";

import { flex } from "./style";

export interface CarteInclineeProps {
  l: number;
  h: number;
  fond: string;
  angle?: number | undefined;
  /** Ombre colorée pleine (D17), sans flou. */
  ombre?: string | undefined;
  enfants: ReactNode;
}

/** Carte inclinée (D16). */
export function CarteInclinee({
  l,
  h,
  fond,
  angle = -3,
  ombre,
  enfants,
}: CarteInclineeProps): ReactElement {
  return (
    <div
      style={flex({
        width: l,
        height: h,
        background: fond,
        borderRadius: 28,
        flexDirection: "column",
        justifyContent: "center",
        padding: 36,
        transform: `rotate(${angle}deg)`,
        boxShadow: ombre ? `14px 14px 0 ${ombre}` : undefined,
      })}
    >
      {enfants}
    </div>
  );
}
