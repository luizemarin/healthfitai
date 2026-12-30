-- BE-MED-02 · Rollback do seed: remove só os tipos de medida padrão (sem dono).
-- As cópias dos profissionais ficam intactas. Rodar: npm run db:seed:rollback

BEGIN;

DELETE FROM "tipos_medida"
WHERE "profissional_id" IS NULL
  AND "id"::text LIKE '00000000-0000-4000-c000-%';

COMMIT;
