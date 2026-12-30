import type { MensagemEmail } from '../../shared/mensageria/email-sender';

/**
 * Visual único dos e-mails: cabeçalho, textos, um botão e rodapé. Tabelas e estilos
 * dentro das tags porque muitos leitores de e-mail (ex.: Outlook) ignoram CSS moderno.
 */

export interface ConteudoEmail {
  assunto: string;
  /** Nome completo; a saudação usa só o primeiro nome. */
  nome: string;
  paragrafos: readonly string[];
  botao: string;
  link: string;
  rodape: string;
}

const ENTIDADES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Nomes são digitados por pessoas: sem isto, um "<" quebraria o e-mail (ou injetaria HTML). */
function escapar(texto: string): string {
  return texto.replace(/[&<>"']/g, (caractere) => ENTIDADES[caractere] ?? caractere);
}

export function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? nome;
}

function montarHtml({ assunto, nome, paragrafos, botao, link, rodape }: ConteudoEmail): string {
  const textos = paragrafos
    .map(
      (paragrafo) =>
        `<p style="margin:0 0 14px;font-size:16px;line-height:1.55;color:#24324d">${escapar(paragrafo)}</p>`,
    )
    .join('\n');
  const url = escapar(link);

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapar(assunto)}</title>
</head>
<body style="margin:0;padding:0;background:#eef1f7">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f7">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:12px;overflow:hidden;font-family:Inter,Arial,sans-serif;text-align:left">
<tr><td style="background:#081225;padding:18px 28px;font-size:18px;font-weight:700;color:#f1f4fa">HealthFit<span style="color:#f28705">AI</span></td></tr>
<tr><td style="padding:28px">
<p style="margin:0 0 14px;font-size:20px;font-weight:700;color:#081225">Olá, ${escapar(primeiroNome(nome))}!</p>
${textos}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0"><tr><td style="background:#f28705;border-radius:8px">
<a href="${url}" style="display:inline-block;padding:13px 24px;font-size:16px;font-weight:700;color:#081225;text-decoration:none">${escapar(botao)}</a>
</td></tr></table>
<p style="margin:0 0 14px;font-size:13px;line-height:1.5;color:#55637f">Se o botão não funcionar, copie este endereço no navegador:<br><span style="color:#24324d;word-break:break-all">${url}</span></p>
<p style="margin:0;padding-top:14px;border-top:1px solid #dde3ee;font-size:13px;line-height:1.5;color:#55637f">${escapar(rodape)}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

function montarTexto({ nome, paragrafos, botao, link, rodape }: ConteudoEmail): string {
  return [`Olá, ${primeiroNome(nome)}!`, ...paragrafos, `${botao}: ${link}`, rodape].join('\n\n');
}

export function montarEmail(conteudo: ConteudoEmail): MensagemEmail {
  return {
    assunto: conteudo.assunto,
    html: montarHtml(conteudo),
    texto: montarTexto(conteudo),
  };
}
