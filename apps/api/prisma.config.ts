/// <reference types="node" />

import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    // DB-021: dados iniciais (modelos e poses padrão). Roda com "npm run db:seed"
    // e também sozinho depois de "prisma migrate reset".
    seed: 'tsx --env-file-if-exists=.env src/db-seed.cli.ts',
  },
  datasource: {
    // Vazio não atrapalha o "prisma generate" (roda no npm install, antes de existir o .env).
    // Os comandos que usam o banco (migrate, seed...) avisam se a variável faltar.
    url: process.env['DATABASE_URL'] ?? '',
  },
});
