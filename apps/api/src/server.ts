import { createApp } from './app';
import { EnvValidationError, parseEnv } from './config/env';
import { iniciarWorkerNotificacoes } from './modules/notificacoes/notificacoes.worker';
import { createPrismaClient } from './shared/db/prisma';

import type { Env } from './config/env';
import type { PrismaClient } from './generated/prisma/client';

function loadEnv(): Env | undefined {
  try {
    return parseEnv(process.env);
  } catch (error) {
    if (error instanceof EnvValidationError) {
      process.stderr.write(`${error.message}\n`);
      return undefined;
    }
    throw error;
  }
}

/** Confere banco e tabelas antes de abrir a porta: melhor avisar aqui do que num erro 500. */
async function bancoPronto(prisma: PrismaClient): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    const motivo = error instanceof Error ? error.message : String(error);
    process.stderr.write(
      `Não foi possível conectar ao banco (DATABASE_URL). Ele está no ar? Rode: npm run db:up\n${motivo}\n`,
    );
    return false;
  }
  try {
    // Usa a coluna mais nova que a API precisa: falha se faltar alguma migration.
    await prisma.notificacao.findFirst({ select: { enviadaEm: true } });
  } catch {
    process.stderr.write('Faltam tabelas ou colunas no banco. Rode: npm run db:migrate\n');
    return false;
  }
  if ((await prisma.tipoMedida.count({ where: { profissionalId: null } })) === 0) {
    process.stderr.write('Aviso: faltam os dados padrão no banco. Rode: npm run db:seed\n');
  }
  return true;
}

async function bootstrap(): Promise<void> {
  const env = loadEnv();

  if (!env) {
    process.exitCode = 1;
    return;
  }

  const prisma = createPrismaClient(env.DATABASE_URL);
  if (!(await bancoPronto(prisma))) {
    await prisma.$disconnect();
    process.exitCode = 1;
    return;
  }

  const app = createApp(env, prisma);

  // No Express 5 o callback do listen recebe o erro de bind (ex.: EADDRINUSE).
  app.listen(env.PORT, env.HOST, (error) => {
    if (error) {
      process.stderr.write(`Falha ao iniciar o servidor HTTP: ${error.message}\n`);
      process.exitCode = 1;
      return;
    }
    process.stdout.write(`API no ar em http://${env.HOST}:${env.PORT} (${env.NODE_ENV}) 🚀 \n`);
    if (!env.API_KEY_SEND_EMAIL) {
      process.stderr.write('Aviso: e-mail não configurado (API_KEY_SEND_EMAIL).\n');
    }
    // Só depois de a porta abrir: envia os e-mails e push que estão na fila.
    iniciarWorkerNotificacoes(env, prisma);
  });
}

bootstrap().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  );
  process.exitCode = 1;
});
