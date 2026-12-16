/**
 * Style de base de tout le socle : UNIQUEMENT du flex. Jamais `inline-flex`, jamais `grid`
 * (cause du 502 précédent : Satori ne les rend pas ; verrouillé par `flex-seulement.spec.ts`).
 */
import type { CSSProperties } from "react";

/** Satori plante sur une valeur `undefined` : on retire les clés vides. */
const propre = (style: CSSProperties): CSSProperties =>
  Object.fromEntries(Object.entries(style).filter(([, v]) => v !== undefined)) as CSSProperties;

export const flex = (style: CSSProperties = {}): CSSProperties =>
  propre({ display: "flex", ...style });

/** Boîte positionnée de façon absolue dans son parent. */
export const abs = (
  x: number,
  y: number,
  l: number,
  h: number,
  style: CSSProperties = {},
): CSSProperties =>
  propre({ position: "absolute", display: "flex", left: x, top: y, width: l, height: h, ...style });
