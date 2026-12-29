/**
 * Garde posée AVANT un bloc titré : s'il reste moins que `hauteur` sur la page, le titre part avec
 * la suite. Elle doit être un frère du bloc : @react-pdf ignore `minPresenceAhead` sur le premier
 * enfant d'un bloc (aucun frère avant lui).
 */

import React from "react";
import { View } from "@react-pdf/renderer";

export function GardeTitre({ hauteur = 72 }: { hauteur?: number }): React.ReactElement {
  return <View minPresenceAhead={hauteur} />;
}
