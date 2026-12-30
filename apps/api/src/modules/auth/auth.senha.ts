import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

/**
 * Hash de senha com scrypt (nativo do Node, sem dependência nativa extra).
 *   - scrypt é lento e gasta memória de propósito: atrapalha ataques de força bruta
 *     mesmo se o banco vazar. Parâmetros recomendados pela OWASP (N=2^15, r=8, p=3).
 *   - Sal aleatório por senha: duas senhas iguais geram hashes diferentes.
 *   - Formato salvo (cabe em usuarios.senha_hash, VARCHAR 255):
 *       scrypt$<N>$<r>$<p>$<sal base64url>$<hash base64url>
 *     Os parâmetros vão junto: dá para endurecer no futuro sem invalidar senhas antigas.
 */
const PARAMETROS = { N: 2 ** 15, r: 8, p: 3 } as const;
const TAMANHO_SAL_BYTES = 16;
const TAMANHO_HASH_BYTES = 64;
/** scrypt usa 128 * N * r bytes (32 MiB aqui); o limite padrão do Node é justo demais. */
const MEMORIA_MAXIMA = 64 * 1024 * 1024;

interface ParametrosScrypt {
  N: number;
  r: number;
  p: number;
}

async function derivar(
  senha: string,
  sal: Buffer,
  tamanho: number,
  params: ParametrosScrypt,
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(senha, sal, tamanho, { ...params, maxmem: MEMORIA_MAXIMA }, (error, chave) => {
      if (error) {
        reject(error);
      } else {
        resolve(chave);
      }
    });
  });
}

export async function hashSenha(senha: string): Promise<string> {
  const sal = randomBytes(TAMANHO_SAL_BYTES);
  const hash = await derivar(senha, sal, TAMANHO_HASH_BYTES, PARAMETROS);
  const { N, r, p } = PARAMETROS;
  return ['scrypt', N, r, p, sal.toString('base64url'), hash.toString('base64url')].join('$');
}

/**
 * Confere a senha com o hash salvo. Comparação em tempo constante.
 * Hash em formato desconhecido ou corrompido = senha não confere (nunca lança).
 */
export async function verificarSenha(senha: string, hashSalvo: string): Promise<boolean> {
  const [algoritmo, N, r, p, sal, hash] = hashSalvo.split('$');
  if (algoritmo !== 'scrypt' || !N || !r || !p || !sal || !hash) {
    return false;
  }

  try {
    const esperado = Buffer.from(hash, 'base64url');
    const params = { N: Number(N), r: Number(r), p: Number(p) };
    const calculado = await derivar(senha, Buffer.from(sal, 'base64url'), esperado.length, params);
    return timingSafeEqual(calculado, esperado);
  } catch {
    return false;
  }
}
