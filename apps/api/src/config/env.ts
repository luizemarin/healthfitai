import { z } from 'zod';

/** Variáveis do storage de fotos (BE-FOT-02): ou vêm todas, ou nenhuma. */
const STORAGE_OBRIGATORIAS = [
  'STORAGE_ENDPOINT',
  'STORAGE_BUCKET',
  'STORAGE_ACCESS_KEY_ID',
  'STORAGE_SECRET_ACCESS_KEY',
] as const;

/** sslmode que obriga conexão criptografada com o PostgreSQL. */
const SSLMODES_SEGUROS: readonly (string | null)[] = ['require', 'verify-ca', 'verify-full'];

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().trim().min(1).default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3333),
    /**
     * BE-NFR-01 · Quantos proxies ficam na frente da API (0 = nenhum, como no ambiente local).
     * Com o número errado, a API grava o IP do proxy no aceite do termo ou acredita num IP falso.
     */
    PROXIES_CONFIAVEIS: z.coerce.number().int().min(0).max(5).default(0),
    /** Conexão com o PostgreSQL (a mesma usada pelas migrations). */
    DATABASE_URL: z.url({
      protocol: /^postgres(ql)?$/,
      error: 'Obrigatória: conexão do PostgreSQL (postgresql://usuario:senha@host:5432/banco).',
    }),
    /** Link que abre o app na ativação (MB-AUT-01); o token vai em ?token=... (BE-ALU-04). */
    CONVITE_URL_BASE: z.url().default('healthfitai://convite'),
    /** Por quantas horas o link de convite vale (padrão: 7 dias). */
    CONVITE_VALIDADE_HORAS: z.coerce
      .number()
      .int()
      .min(1)
      .max(24 * 30)
      .default(24 * 7),

    /**
     * BE-AUT-01/03 · Tokens de acesso (JWT assinado com HS256).
     * Segredo longo e aleatório, diferente em cada ambiente. Gere com:
     *   node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
     * Trocar o segredo invalida todos os access tokens (os refresh tokens continuam valendo).
     */
    JWT_SECRET: z
      .string({ error: 'Obrigatória: segredo usado para assinar os tokens de acesso.' })
      .trim()
      .min(32, 'Use um segredo com pelo menos 32 caracteres.'),
    /** Validade do access token, em minutos (curto: ele não pode ser revogado antes de vencer). */
    ACCESS_TOKEN_VALIDADE_MINUTOS: z.coerce.number().int().min(5).max(60).default(15),
    /** Validade do refresh token (sessão), em dias. */
    REFRESH_TOKEN_VALIDADE_DIAS: z.coerce.number().int().min(1).max(90).default(30),

    /**
     * BE-FOT-02 · Storage compatível com S3 (Cloudflare R2), bucket PRIVADO.
     * Sem estas variáveis a API sobe normalmente, mas as rotas de envio e
     * visualização de fotos respondem 503 STORAGE_NAO_CONFIGURADO.
     */
    STORAGE_ENDPOINT: z.url().optional(),
    STORAGE_BUCKET: z.string().trim().min(3).max(63).optional(),
    STORAGE_ACCESS_KEY_ID: z.string().trim().min(1).optional(),
    STORAGE_SECRET_ACCESS_KEY: z.string().trim().min(1).optional(),
    /** No R2 é sempre "auto". */
    STORAGE_REGION: z.string().trim().min(1).default('auto'),
    /** Tamanho máximo do arquivo enviado pelo app/painel, em MB. */
    FOTO_TAMANHO_MAXIMO_MB: z.coerce.number().int().min(1).max(25).default(10),
    /** Validade das URLs assinadas para VER as fotos (1 a 5 min; LG-SEG-03). */
    FOTO_URL_VALIDADE_SEGUNDOS: z.coerce.number().int().min(60).max(300).default(300),

    /**
     * BE-NOT-01 · Chave da API do Resend. Sem ela a API sobe normalmente, mas o
     * que depende de e-mail responde 503 EMAIL_NAO_CONFIGURADO.
     */
    API_KEY_SEND_EMAIL: z.string().trim().min(1).optional(),
    /** Quem aparece como remetente. O domínio precisa estar verificado no Resend. */
    EMAIL_REMETENTE: z.string().trim().min(3).default('HealthFitAI <onboarding@resend.dev>'),
    /** De quantos em quantos segundos a API confere a fila de e-mails e push. */
    NOTIFICACOES_INTERVALO_SEGUNDOS: z.coerce.number().int().min(5).max(3600).default(30),
  })
  .superRefine((env, ctx) => {
    const faltando = STORAGE_OBRIGATORIAS.filter((nome) => env[nome] === undefined);
    if (faltando.length > 0 && faltando.length < STORAGE_OBRIGATORIAS.length) {
      faltando.forEach((nome) => {
        ctx.addIssue({
          code: 'custom',
          path: [nome],
          message: 'Obrigatória quando o storage de fotos está configurado (STORAGE_*).',
        });
      });
    }

    // BE-NFR-01 · Criptografia em trânsito: em produção, nada trafega sem TLS.
    if (env.NODE_ENV === 'production') {
      if (!SSLMODES_SEGUROS.includes(new URL(env.DATABASE_URL).searchParams.get('sslmode'))) {
        ctx.addIssue({
          code: 'custom',
          path: ['DATABASE_URL'],
          message: 'Em produção, a conexão deve ser criptografada: use sslmode=require.',
        });
      }
      if (env.STORAGE_ENDPOINT && !env.STORAGE_ENDPOINT.startsWith('https://')) {
        ctx.addIssue({
          code: 'custom',
          path: ['STORAGE_ENDPOINT'],
          message: 'Em produção, o endereço deve começar com https://.',
        });
      }
      if (env.PROXIES_CONFIAVEIS === 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['PROXIES_CONFIAVEIS'],
          message: 'Em produção, informe quantos proxies ficam na frente da API (ex.: 1).',
        });
      }
    }
  });

export type Env = Readonly<z.infer<typeof envSchema>>;

export class EnvValidationError extends Error {
  public readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(`Variáveis de ambiente inválidas:\n${issues.map((issue) => `  - ${issue}`).join('\n')}`);
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}

/**
 * Valida e normaliza as variáveis de ambiente.
 * Recebe a fonte explicitamente (em vez de ler process.env) para ser testável.
 * Reporta todos os problemas de uma vez, não só o primeiro.
 */
export function parseEnv(source: NodeJS.ProcessEnv): Env {
  // Valor vazio ("PORT=") é tratado como ausente, caindo no default.
  const normalized = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value.trim() !== ''),
  );

  const result = envSchema.safeParse(normalized);

  if (!result.success) {
    throw new EnvValidationError(
      result.error.issues.map((issue) => `${issue.path.join('.') || '(raiz)'}: ${issue.message}`),
    );
  }

  return Object.freeze(result.data);
}
