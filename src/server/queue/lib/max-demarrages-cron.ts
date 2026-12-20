/**
 * Nombre maximal de démarrages d'un job de tâche planifiée (cron) BullMQ.
 *
 * Un job répétable dont le verrou expire échappe à `maxStalledCount` et est rejoué sans fin
 * (BullMQ, moveStalledJobsToWait). `maxStartedAttempts` le fait échouer AVANT d'appeler le
 * traitement, après ce nombre de démarrages. Pour une file en `attempts: 1`, 3 suffit.
 * Si une file porte `attempts` > 1, utiliser `attempts + MAX_DEMARRAGES_CRON` et le commenter.
 *
 * Fichier volontairement sans import : il est lu par chaque worker et par les tests.
 */
export const MAX_DEMARRAGES_CRON = 3;
