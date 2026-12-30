-- BE-NOT-01 / BE-NOT-02 · Log de envio e dispositivos de push (complementa o DB-020).
--
-- 1. notificacoes: o DB-020 dizia só SE a notificação saiu. Entram as colunas
--    que contam o resto da história (log de envio):
--      enviada_em   = quando o provedor (Resend ou Expo) aceitou a mensagem
--      provedor_id  = id da mensagem no provedor, para localizar no painel dele
--      ultimo_erro  = motivo da última falha (NULL se nunca falhou)
--      recibo_em    = só push: quando a Expo confirmou o resultado da entrega
--
-- 2. dispositivos_push: em quais celulares cada usuário recebe push. Um usuário
--    pode ter vários; um token (um aparelho) é de um usuário só, o último que
--    entrou nele. Aqui a linha é APAGADA ao sair do app ou desinstalar: o token
--    não tem valor de histórico.
--
-- Colunas novas e opcionais: as linhas que já existem continuam válidas.
--
-- Tudo dentro de uma transação: ou cria tudo, ou nada. Para desfazer depois
-- de aplicada, ver down.sql nesta mesma pasta.

BEGIN;

-- AlterTable
ALTER TABLE "notificacoes"
    ADD COLUMN "enviada_em" TIMESTAMPTZ(3),
    ADD COLUMN "provedor_id" VARCHAR(120),
    ADD COLUMN "ultimo_erro" VARCHAR(500),
    ADD COLUMN "recibo_em" TIMESTAMPTZ(3);

-- CreateIndex (conferência de recibos: "enviadas nas últimas horas")
CREATE INDEX "notificacoes_status_enviada_em_idx"
    ON "notificacoes"("status", "enviada_em");

-- CreateTable
CREATE TABLE "dispositivos_push" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "usuario_id" UUID NOT NULL,
    "token" VARCHAR(200) NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dispositivos_push_pkey" PRIMARY KEY ("id")
);

-- CreateIndex (um aparelho nunca fica em dois usuários)
CREATE UNIQUE INDEX "dispositivos_push_token_key" ON "dispositivos_push"("token");

-- CreateIndex (aparelhos do usuário; serve também à FK)
CREATE INDEX "dispositivos_push_usuario_id_idx" ON "dispositivos_push"("usuario_id");

-- AddForeignKey
ALTER TABLE "dispositivos_push"
    ADD CONSTRAINT "dispositivos_push_usuario_id_fkey"
    FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- SQL manual (o Prisma não modela CHECK, mas também não o remove):
-- token não pode ser vazio.
ALTER TABLE "dispositivos_push"
    ADD CONSTRAINT "dispositivos_push_token_preenchido_chk"
    CHECK (btrim("token") <> '');

COMMIT;
