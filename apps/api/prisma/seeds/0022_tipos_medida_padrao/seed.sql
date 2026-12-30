-- BE-MED-02 · Seed: tipos de medida padrão do sistema.
--
-- profissional_id NULL = "padrão do sistema, sem dono". A API copia estes tipos
-- para cada profissional na primeira vez que ele usa as medidas; o padrão nunca muda.
-- Mesmos ids e dados de src/modules/medidas/medidas.padroes.ts.
--
-- IDEMPOTENTE: id fixo; se já existe, pula. Rodar: npm run db:seed

BEGIN;

INSERT INTO "tipos_medida" ("id", "profissional_id", "nome", "unidade")
VALUES
    ('00000000-0000-4000-c000-000000000001', NULL, 'Tórax', 'cm'),
    ('00000000-0000-4000-c000-000000000002', NULL, 'Cintura', 'cm'),
    ('00000000-0000-4000-c000-000000000003', NULL, 'Abdômen', 'cm'),
    ('00000000-0000-4000-c000-000000000004', NULL, 'Quadril', 'cm'),
    ('00000000-0000-4000-c000-000000000005', NULL, 'Braço direito', 'cm'),
    ('00000000-0000-4000-c000-000000000006', NULL, 'Braço esquerdo', 'cm'),
    ('00000000-0000-4000-c000-000000000007', NULL, 'Coxa direita', 'cm'),
    ('00000000-0000-4000-c000-000000000008', NULL, 'Coxa esquerda', 'cm'),
    ('00000000-0000-4000-c000-000000000009', NULL, 'Panturrilha direita', 'cm'),
    ('00000000-0000-4000-c000-000000000010', NULL, 'Panturrilha esquerda', 'cm'),
    ('00000000-0000-4000-c000-000000000011', NULL, 'Gordura corporal', '%')
ON CONFLICT ("id") DO NOTHING;

COMMIT;
