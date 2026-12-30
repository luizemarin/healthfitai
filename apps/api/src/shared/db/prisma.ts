import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../../generated/prisma/client';

/**
 * Conexão da API com o PostgreSQL. Um client só para o processo inteiro (ele
 * mantém o pool de conexões): criado no server.ts e entregue aos repositórios
 * em routes.ts.
 *
 * O client é gerado a partir do prisma/schema.prisma por "prisma generate"
 * (roda sozinho no npm install e no npm run dev:api).
 */
export function createPrismaClient(databaseUrl: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
}
