-- Rollback: desfaz a migration 20261222170000_ajustar_banco_para_a_api.
--
-- Rodar (a partir de apps/api ou da raiz):   npm run db:rollback
-- Depois, para aplicar de novo:              npm run db:migrate
--
-- ATENÇÃO: apaga as respostas "sim_nao". Uso pensado para o banco local/dev.
-- Se algum modelo já tem mais de uma versão, o rollback para com um aviso e não
-- muda nada: a estrutura antiga não consegue guardar as versões. Nesse caso,
-- para recomeçar do zero no banco local: npm run db:reset e npm run db:up.
--
-- Os valores "texto_curto" e "sim_nao" continuam no ENUM (o Postgres não remove
-- valor de ENUM); não atrapalham e o migration.sql já conta com isso.
--
-- Tudo numa transação: se algo falhar, nada é desfeito pela metade.

BEGIN;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM "perguntas" WHERE "versao" > 1) THEN
        RAISE EXCEPTION 'Há modelos com mais de uma versão: o rollback perderia as perguntas deles.';
    END IF;
END $$;

DROP FUNCTION IF EXISTS "sem_acento"(TEXT);

ALTER TABLE "alunos" ALTER COLUMN "nome" TYPE VARCHAR(120) COLLATE "default";
ALTER TABLE "modelos_questionario" ALTER COLUMN "nome" TYPE VARCHAR(120) COLLATE "default";
ALTER TABLE "exercicios" ALTER COLUMN "nome" TYPE VARCHAR(120) COLLATE "default";
ALTER TABLE "treinos" ALTER COLUMN "nome" TYPE VARCHAR(120) COLLATE "default";
ALTER TABLE "planos_nutricionais" ALTER COLUMN "nome" TYPE VARCHAR(120) COLLATE "default";

DELETE FROM "respostas" WHERE "valor_booleano" IS NOT NULL;
ALTER TABLE "respostas" DROP CONSTRAINT "respostas_um_valor_chk";
ALTER TABLE "respostas" DROP COLUMN "valor_booleano";
ALTER TABLE "respostas"
    ADD CONSTRAINT "respostas_um_valor_chk"
    CHECK (num_nonnulls("valor_texto", "valor_numero", "valor_json") = 1);

DROP INDEX "perguntas_modelo_id_versao_ordem_key";
ALTER TABLE "perguntas" DROP COLUMN "versao";
CREATE UNIQUE INDEX "perguntas_modelo_id_ordem_key" ON "perguntas"("modelo_id", "ordem");

ALTER TYPE "tipo_pergunta" RENAME VALUE 'texto_longo' TO 'texto';

-- Tira a migration do histórico do Prisma, para ele considerá-la não aplicada.
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261222170000_ajustar_banco_para_a_api';

COMMIT;
