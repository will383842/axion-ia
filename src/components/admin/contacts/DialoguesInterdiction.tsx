"use client";
// use-client: dialogues de motif + Server Actions + rafraîchissement. Les deux gestes (interdire,
// lever) d'une adresse de réservation, posés sur une ligne ou une fiche. Le déclencheur (bouton
// ou entrée de menu) est à l'appelant : ici, seulement les dialogues et le message de résultat.

import { useRouter } from "next/navigation";
import {
  interdireAdresseAction,
  leverInterdictionAction,
} from "@/features/admin-calendly/interdictions-actions";
import { messageAnnulation } from "@/features/admin-calendly/interdictions-format";
import { DialogueMotif } from "./DialogueMotif";

export type GesteInterdiction = "interdire" | "lever";

interface Props {
  readonly geste: GesteInterdiction | null;
  readonly adresse: string;
  /** Identifiant de l'interdiction active, pour la lever. */
  readonly interditId: string | null;
  readonly onFermer: () => void;
  /** Message de succès à afficher après le geste. */
  readonly onMessage: (message: string) => void;
}

export function DialoguesInterdiction({
  geste,
  adresse,
  interditId,
  onFermer,
  onMessage,
}: Props): React.ReactElement {
  const router = useRouter();
  return (
    <>
      <DialogueMotif
        ouvert={geste === "interdire"}
        onFermer={onFermer}
        titre="Interdire cette adresse"
        description="Les réservations faites à partir de maintenant avec cette adresse seront annulées, pour tous les types de rendez-vous. La personne n'est pas prévenue par nous."
        libelleMotif="Motif (obligatoire)"
        confirmer="Interdire"
        caseACocher={{ libelle: "Annuler aussi ses rendez-vous à venir", cocheeParDefaut: true }}
        onValider={async (motif, coche) => {
          const r = await interdireAdresseAction(adresse, motif, coche);
          if (!r.ok) return r.error;
          onMessage(["Adresse interdite.", messageAnnulation(r.annulation)].join(" ").trim());
          router.refresh();
          return null;
        }}
      />
      <DialogueMotif
        ouvert={geste === "lever" && interditId !== null}
        onFermer={onFermer}
        titre="Lever l'interdiction"
        description="Cette adresse pourra de nouveau réserver. L'interdiction reste dans l'historique."
        libelleMotif="Motif de la levée (obligatoire)"
        confirmer="Lever l'interdiction"
        onValider={async (motif) => {
          if (!interditId) return "Interdiction introuvable.";
          const r = await leverInterdictionAction(interditId, motif);
          if (!r.ok) return r.error;
          onMessage("Interdiction levée.");
          router.refresh();
          return null;
        }}
      />
    </>
  );
}
