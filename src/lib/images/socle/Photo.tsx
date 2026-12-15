import type { ReactElement } from "react";

import { flex } from "./style";

export interface PhotoProps {
  src: string;
  alt: string;
  l: number;
  h: number;
  /** Rayon des coins du haut : une arche (D5) si égal à `l / 2`. */
  arche?: boolean | undefined;
  /** Point de cadrage (visage en haut). */
  position?: string | undefined;
}

/** Photo cadrée (object-fit cover), en arche ou en rectangle. `src` est une data URI préparée. */
export function Photo({ src, alt, l, h, arche, position = "50% 20%" }: PhotoProps): ReactElement {
  return (
    <div
      style={flex({
        width: l,
        height: h,
        overflow: "hidden",
        borderRadius: arche ? `${l / 2}px ${l / 2}px 0 0` : 0,
      })}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- rendu Satori, pas de next/image */}
      <img
        alt={alt}
        src={src}
        width={l}
        height={h}
        style={{ width: l, height: h, objectFit: "cover", objectPosition: position }}
      />
    </div>
  );
}
