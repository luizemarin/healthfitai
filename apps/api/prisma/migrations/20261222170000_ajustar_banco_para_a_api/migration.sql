-- Ajustes para a API gravar no banco (troca dos repositórios em memória pelo Prisma).
--
-- As tabelas foram criadas antes de a API ficar pronta; estes pontos ficaram
-- diferentes do que a API usa hoje:
--
--   1. tipo_pergunta: "texto" vira "texto_longo"; entram "texto_curto" e "sim_nao" (BE-QST-02).
--   2. perguntas.versao: guarda as perguntas de cada versão do modelo (BE-QST-04).
--   3. respostas.valor_booleano: resposta das perguntas "sim_nao".
--   4. Nomes ordenados em português: "Ágata" antes de "Bruno", sem separar maiúsculas.
--   5. Função sem_acento(): busca que ignora acento e maiúscula ("triceps" acha "Tríceps").
--
-- As linhas que já existem continuam válidas (perguntas antigas = versão 1).
--
-- Tudo dentro de uma transação: ou aplica tudo, ou nada. Para desfazer, ver
-- down.sql nesta mesma pasta.

BEGIN;

-- 1 · Tipos de pergunta. IF NOT EXISTS: o down.sql não consegue remover valores
-- de um ENUM (o Postgres não tem esse comando), então podem já existir.
ALTER TYPE "tipo_pergunta" RENAME VALUE 'texto' TO 'texto_longo';
ALTER TYPE "tipo_pergunta" ADD VALUE IF NOT EXISTS 'texto_curto' BEFORE 'texto_longo';
ALTER TYPE "tipo_pergunta" ADD VALUE IF NOT EXISTS 'sim_nao' BEFORE 'data';

-- 2 · Versão de cada pergunta. A posição passa a ser única dentro da versão.
ALTER TABLE "perguntas" ADD COLUMN "versao" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "perguntas"
    ADD CONSTRAINT "perguntas_versao_positiva_chk"
    CHECK ("versao" >= 1);

DROP INDEX "perguntas_modelo_id_ordem_key";
CREATE UNIQUE INDEX "perguntas_modelo_id_versao_ordem_key"
    ON "perguntas"("modelo_id", "versao", "ordem");

-- 3 · Resposta sim/não. Continua valendo: exatamente uma coluna de valor preenchida.
ALTER TABLE "respostas" ADD COLUMN "valor_booleano" BOOLEAN;

ALTER TABLE "respostas" DROP CONSTRAINT "respostas_um_valor_chk";
ALTER TABLE "respostas"
    ADD CONSTRAINT "respostas_um_valor_chk"
    CHECK (num_nonnulls("valor_texto", "valor_numero", "valor_json", "valor_booleano") = 1);

-- 4 · Ordem alfabética em português nas colunas que as listagens ordenam.
ALTER TABLE "alunos" ALTER COLUMN "nome" TYPE VARCHAR(120) COLLATE "pt-BR-x-icu";
ALTER TABLE "modelos_questionario" ALTER COLUMN "nome" TYPE VARCHAR(120) COLLATE "pt-BR-x-icu";
ALTER TABLE "exercicios" ALTER COLUMN "nome" TYPE VARCHAR(120) COLLATE "pt-BR-x-icu";
ALTER TABLE "treinos" ALTER COLUMN "nome" TYPE VARCHAR(120) COLLATE "pt-BR-x-icu";
ALTER TABLE "planos_nutricionais" ALTER COLUMN "nome" TYPE VARCHAR(120) COLLATE "pt-BR-x-icu";

-- 5 · Texto sem acento, minúsculo e sem espaços nas pontas: separa a letra do
-- acento (NFD) e remove os acentos (U+0300 a U+036F).
CREATE FUNCTION "sem_acento"("texto" TEXT) RETURNS TEXT
    LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
    AS $$ SELECT lower(regexp_replace(normalize(btrim("texto"), NFD), '[\u0300-\u036f]', '', 'g')) $$;

COMMIT;
