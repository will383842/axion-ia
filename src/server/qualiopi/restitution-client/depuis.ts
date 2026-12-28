/**
 * Les stagiaires des sessions commencées depuis cette date ont été informés avant de répondre. `null` : ils ne
 * le sont pas encore, rien ne se publie. À renseigner en L11, jamais avant la date inscrite dans l'ADR 0086
 * (garde). La moyenne publique suit la même date (`../indicateurs/moyenne-publique-service`).
 *
 * Dans son propre module : la moyenne publique la lit sans pouvoir importer la publication (garde).
 */
export const RESTITUTION_DEPUIS: Date | null = null;
