// S17 « Comment je suis payé » (apporteur seul), dessinée comme sa maquette `S17-paiement.html` : bandeau « Pour
// vous seul », hero, bande de trois disques, trois pas, « La TVA » et « Ce qui suspend une commission », renvoi à
// « Mes commissions », pied d'une ligne. Ni contact ni QR. Les briques communes sont dans `briques-apporteur.tsx`.

import { View } from "@react-pdf/renderer";

import { C, mm } from "../fiche-pdf-primitives";
import {
  CarteMiel,
  CartePas,
  CarteSombre,
  Espace,
  PageApporteur,
  Riche,
} from "./briques-apporteur";
import type { PageSurMesure } from "./types";

const CORPS = { fontSize: 10.5, color: C.texte } as const;

export const PAGE: PageSurMesure = ({ m, fp }) => {
  const t = m.textes;
  const pas = t.apres.find((b) => b.type === "pas");
  const duo = t.apres.find((b) => b.type === "duo");
  const cartes = [
    t.cartes[0]?.titre ?? "",
    t.cartes[1]?.titre ?? "",
    t.cartes[2]?.titre ?? "",
  ] as const;
  return (
    <PageApporteur
      fp={fp}
      alerte={t.bandeau ?? ""}
      titre={{ avant: t.hero.avant, accent: t.hero.accent }}
      chapo={t.hero.chapo}
      largeurChapo={128}
      disques={cartes}
      pied={{ gauche: "Axion-IA.com · AXION IA SAS" }}
    >
      <Espace h={3} />
      <View style={{ gap: mm(2), marginTop: mm(2) }}>
        {pas?.type === "pas"
          ? pas.items.map((p, i) => (
              <CartePas key={p.titre} n={i + 1} texte={`**${p.titre}** ${p.texte}`} />
            ))
          : null}
      </View>
      {duo?.type === "duo" ? (
        <View style={{ flexDirection: "row", gap: mm(3), marginTop: mm(3) }}>
          <CarteMiel titre={duo.clair.titre}>
            <View style={{ marginTop: mm(2) }}>
              <Riche texte={duo.clair.texte} style={{ ...CORPS, lineHeight: 1.35 }} />
            </View>
          </CarteMiel>
          <CarteSombre titre={duo.sombre.titre} note={duo.sombre.texte} />
        </View>
      ) : null}
      {t.mise ? (
        <Riche texte={t.mise.gauche} style={{ ...CORPS, fontWeight: 500, marginTop: mm(2) }} />
      ) : null}
    </PageApporteur>
  );
};
