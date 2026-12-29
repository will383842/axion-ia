/**
 * Nouveau dessin de la console (lot 6-H6), onglet « Page web » : l'état de la page et de la photo en
 * tête, puis le bloc actuel (gestes compris) dans un repli, ouvert tant que la page n'est pas en
 * ligne ou que la photo attend. Le code QR et les relevés de la maquette ne sont pas lus par cet
 * onglet : ils ne sont pas affichés. Composant serveur.
 */
import { Camera, Globe } from "lucide-react";

import { AdminBadge } from "@/components/admin/ui";
import { Ligne, ListeLignes, Repli } from "@/components/admin/ui/console";
import type { PageEquipeDeLApporteur } from "@/features/apporteurs-reseau/page-equipe-console";

type Ton = "success" | "warning" | "neutral" | "destructive";

const PAGE: Record<PageEquipeDeLApporteur["etat"], [Ton, string]> = {
  aucune: ["neutral", "Aucune page"],
  en_relecture: ["warning", "En relecture"],
  brouillon: ["neutral", "Brouillon"],
  apercu_personne: ["neutral", "Chez l'apporteur"],
  en_ligne: ["success", "En ligne"],
  retiree: ["neutral", "Retirée"],
};

const PHOTO: Record<PageEquipeDeLApporteur["photo"], [Ton, string]> = {
  aucune: ["neutral", "Aucune photo"],
  a_valider: ["warning", "À valider"],
  validee: ["success", "Validée"],
  a_refaire: ["destructive", "À refaire"],
};

const pastille = ([tone, mot]: [Ton, string]) => <AdminBadge tone={tone}>{mot}</AdminBadge>;

export function WebDessin({
  page,
  details,
}: {
  page: PageEquipeDeLApporteur;
  details: React.ReactNode;
}): React.ReactElement {
  const aFaire = page.etat !== "en_ligne" || page.photo === "a_valider";
  return (
    <div className="flex flex-col gap-4">
      <ListeLignes nom="En ligne">
        <Ligne
          debut={<Globe size={24} aria-hidden="true" className="shrink-0" />}
          titre="Page web"
          bout={pastille(PAGE[page.etat])}
        />
        {page.etat !== "aucune" ? (
          <Ligne
            debut={<Camera size={24} aria-hidden="true" className="shrink-0" />}
            titre="Photo"
            bout={pastille(PHOTO[page.photo])}
          />
        ) : null}
      </ListeLignes>
      <Repli icone={Globe} titre="Détails et gestes de la page" ouvert={aFaire}>
        {details}
      </Repli>
    </div>
  );
}
