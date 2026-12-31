/**
 * `<Text>` de la charte v2 : celui de @react-pdf, sans coupure de mot par tiret (« conven-tion »).
 *
 * Posé élément par élément, jamais par `Font.registerHyphenationCallback` : le réglage global
 * toucherait aussi les pièces émises aujourd'hui (et donc leurs empreintes).
 */

import React from "react";
import { Text as TexteDuMoteur } from "@react-pdf/renderer";

export const SANS_COUPURE = (mot: string): string[] => [mot];

export function Text(props: React.ComponentProps<typeof TexteDuMoteur>): React.ReactElement {
  return <TexteDuMoteur hyphenationCallback={SANS_COUPURE} {...props} />;
}
