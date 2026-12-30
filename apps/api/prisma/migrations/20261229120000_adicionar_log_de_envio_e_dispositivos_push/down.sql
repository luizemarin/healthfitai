-- BE-NOT-01 / BE-NOT-02 · Rollback: desfaz a migration
-- 20261229120000_adicionar_log_de_envio_e_dispositivos_push.
--
-- O Prisma não roda "down" sozinho. Use o script do projeto (a partir de
-- apps/api ou da raiz):
--
--   npm run db:rollback
--
-- Depois rode "npm run db:migrate" para aplicar de novo.
--
-- ATENÇÃO: apaga o log de envio e os celulares registrados (cada um volta a se
-- registrar quando o app abrir). Uso pensado para o banco local/dev. A fila
-- (notificacoes) continua. Índices, FK e CHECK caem junto.
-- Tudo numa transação: se algo falhar, nada é desfeito pela metade.

BEGIN;

DROP TABLE IF EXISTS "dispositivos_push";

DROP INDEX IF EXISTS "notificacoes_status_enviada_em_idx";
ALTER TABLE "notificacoes"
    DROP COLUMN IF EXISTS "enviada_em",
    DROP COLUMN IF EXISTS "provedor_id",
    DROP COLUMN IF EXISTS "ultimo_erro",
    DROP COLUMN IF EXISTS "recibo_em";

-- Tira a migration do histórico do Prisma, para ele considerá-la não aplicada.
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261229120000_adicionar_log_de_envio_e_dispositivos_push';

COMMIT;
