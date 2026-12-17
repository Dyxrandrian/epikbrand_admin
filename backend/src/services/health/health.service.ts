import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { FileStorage } from '../files/storage/file-storage.js';

/** Éléments vérifiés par la sonde, un par composant de la page de statut. */
export const HEALTH_CHECKS = ['database', 'storage'] as const;
export type HealthCheck = (typeof HEALTH_CHECKS)[number];
export type CheckStatus = 'ok' | 'error';

/** Au-delà, l'élément est considéré en panne : une sonde ne doit jamais rester suspendue. */
const TIMEOUT_MS = 3000;

function withTimeout<T>(task: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`délai de ${TIMEOUT_MS} ms dépassé`)),
      TIMEOUT_MS,
    );
  });
  return Promise.race([task, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Vérifie réellement ce dont l'application a besoin pour servir : la base de données et le
 * stockage des fichiers. Lu par la surveillance externe (Instatus) : les causes détaillées vont
 * dans le journal du serveur, jamais dans la réponse publique.
 */
@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly storage: FileStorage,
  ) {}

  async run(
    only?: HealthCheck,
  ): Promise<{
    ok: boolean;
    checks: Partial<Record<HealthCheck, CheckStatus>>;
  }> {
    const names = only ? [only] : [...HEALTH_CHECKS];
    const results = await Promise.all(
      names.map(async (name) => [name, await this.check(name)] as const),
    );
    const checks = Object.fromEntries(results) as Partial<
      Record<HealthCheck, CheckStatus>
    >;
    return { ok: results.every(([, status]) => status === 'ok'), checks };
  }

  private async check(name: HealthCheck): Promise<CheckStatus> {
    const started = Date.now();
    try {
      if (name === 'database')
        await withTimeout(this.dataSource.query('SELECT 1'));
      else await withTimeout(this.storage.check());
      return 'ok';
    } catch (error) {
      this.logger.error(
        `Sonde ${name} en échec après ${Date.now() - started} ms : ${(error as Error).message}`,
      );
      return 'error';
    }
  }
}
