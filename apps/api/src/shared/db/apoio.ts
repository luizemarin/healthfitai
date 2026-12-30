import { Prisma } from '../../generated/prisma/client';

/** Pequenas conversões entre o formato do banco e o da API, usadas pelos repositórios Prisma. */

const DIA_EM_MS = 24 * 60 * 60 * 1000;

/** Só os campos informados (`undefined` = não alterar; `null` = limpar). */
export function semUndefined<T extends object>(
  objeto: T,
): { [K in keyof T]?: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(objeto).filter(([, valor]) => valor !== undefined)) as {
    [K in keyof T]?: Exclude<T[K], undefined>;
  };
}

/** "AAAA-MM-DD" → coluna DATE (o Prisma usa a meia-noite UTC do dia). */
export function diaParaBanco(dia: string): Date {
  return new Date(`${dia}T00:00:00Z`);
}

/** Coluna DATE → "AAAA-MM-DD". */
export function diaDoBanco(data: Date): string {
  return data.toISOString().slice(0, 10);
}

/** Filtro de período (dias inclusive) para uma coluna DATE. */
export function periodoDeDias(de?: string, ate?: string): { gte?: Date; lte?: Date } {
  return {
    ...(de !== undefined && { gte: diaParaBanco(de) }),
    ...(ate !== undefined && { lte: diaParaBanco(ate) }),
  };
}

/**
 * Filtro de período para uma coluna de data E HORA quando os dias são de Brasília.
 * Traz um dia de folga de cada lado (diferença de fuso); quem chama confere o dia exato.
 */
export function periodoComFolga(de?: string, ate?: string): { gte?: Date; lte?: Date } {
  return {
    ...(de !== undefined && { gte: new Date(diaParaBanco(de).getTime() - DIA_EM_MS) }),
    ...(ate !== undefined && { lte: new Date(diaParaBanco(ate).getTime() + 2 * DIA_EM_MS) }),
  };
}

/**
 * Datas de criação para itens gravados juntos: 1 ms de diferença entre eles, para
 * que ordenar por criado_em devolva a mesma ordem em que foram enviados.
 */
export function criadoEmSequencia(indice: number, inicio: Date): Date {
  return new Date(inicio.getTime() + indice);
}

/** Texto digitado na busca: "%" e "_" valem como letras comuns, não como curingas do LIKE. */
export function contendo(texto: string): { contains: string; mode: 'insensitive' } {
  return { contains: texto.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' };
}

/** Se o banco recusou por valor repetido numa coluna única. */
export function violouUnico(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/**
 * Trava a linha até o fim da transação: duas requisições simultâneas passam uma
 * de cada vez. Usado quando "conferir se já existe e criar" não pode duplicar.
 */
export async function travarProfissional(
  tx: Prisma.TransactionClient,
  profissionalId: string,
): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM profissionais WHERE id = ${profissionalId}::uuid FOR UPDATE`;
}

/** Igual a travarProfissional, para o aluno. */
export async function travarAluno(tx: Prisma.TransactionClient, alunoId: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM alunos WHERE id = ${alunoId}::uuid FOR UPDATE`;
}
