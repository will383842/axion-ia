/**
 * La phrase VRAIE de ce qui arrive au message écrit depuis la page d'un collaborateur : il arrive
 * chez Axion-IA.com ; le collaborateur ne le reçoit que sous conditions (SIRET, entreprise libre,
 * interrupteur), il « peut en être informé ». Même accord que la sous-page de contact.
 */
export type AccordPersonne = "f" | "m" | "n";

export function phraseMessageArrive(prenom: string, accord: AccordPersonne = "n"): string {
  const informe = accord === "f" ? "informée" : accord === "m" ? "informé" : "informé(e)";
  return `Votre message arrive chez Axion-IA.com, qui vous répond et vous rappelle. ${prenom} peut en être ${informe}.`;
}
