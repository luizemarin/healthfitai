/**
 * BE-NFR-01 · Termos de consentimento mostrados ao aluno (dados de saúde e fotos).
 *
 * São dois, separados: o aluno pode aceitar um e recusar o outro.
 *
 * MUDOU O TEXTO? Aumente a `versao`. O aceite guarda só a versão, e é ela que prova o
 * que o aluno leu; por isso, nunca altere o texto de uma versão que já foi publicada
 * (as antigas ficam no histórico do Git). Versão nova = todos precisam aceitar de novo.
 */

export const TIPOS_TERMO = ['saude', 'fotos'] as const;

export type TipoTermo = (typeof TIPOS_TERMO)[number];

export interface SecaoTermo {
  titulo: string;
  texto: string;
}

export interface Termo {
  tipo: TipoTermo;
  versao: string;
  titulo: string;
  resumo: string;
  secoes: readonly SecaoTermo[];
  /** Texto do checkbox, que deve vir DESMARCADO. */
  declaracao: string;
}

// ─── Trechos iguais nos dois termos ─────────────────────────────────────────

const QUEM_RESPONDE: SecaoTermo = {
  titulo: 'Quem cuida dos seus dados?',
  texto:
    'A consultoria do profissional que acompanha você. É ela que decide como os dados são ' +
    'usados e que responde por eles. Ficou com dúvida? Fale com o seu profissional.',
};

const SEUS_DIREITOS: SecaoTermo = {
  titulo: 'Quais são os seus direitos?',
  texto:
    'Você pode ver seus dados, corrigir o que estiver errado, receber uma cópia, pedir a exclusão ' +
    'e perguntar com quem eles são compartilhados. É de graça: basta falar com o seu ' +
    'profissional. Se achar que não foi atendido, você pode reclamar à ANPD, o órgão do governo ' +
    'que cuida da proteção de dados.',
};

// ─── Termos em vigor ────────────────────────────────────────────────────────

export const TERMOS: Readonly<Record<TipoTermo, Termo>> = {
  saude: {
    tipo: 'saude',
    versao: '1.0',
    titulo: 'Uso dos seus dados de saúde',
    resumo:
      'Para cuidar bem de você, seu profissional precisa conhecer a sua saúde. Aqui você entende ' +
      'o que guardamos, para que serve e como mudar de ideia. Leia com calma antes de decidir.',
    secoes: [
      {
        titulo: 'Quais dados guardamos?',
        texto:
          'Suas respostas na anamnese (o questionário inicial), nas avaliações e nos feedbacks, ' +
          'como dores, lesões, doenças, remédios e hábitos. Também o seu peso e as suas medidas.',
      },
      {
        titulo: 'Para que usamos?',
        texto:
          'Só para o seu acompanhamento: montar treinos seguros para você, ajustar o plano e ' +
          'mostrar a sua evolução. Não vendemos seus dados nem usamos para propaganda.',
      },
      {
        titulo: 'Quem pode ver?',
        texto:
          'Você e o seu profissional. A equipe que mantém o sistema só acessa se for preciso para ' +
          'resolver um problema. Os dados ficam em serviços de nuvem contratados por nós, que ' +
          'podem estar fora do Brasil e não podem usá-los para outra finalidade.',
      },
      {
        titulo: 'Como protegemos?',
        texto:
          'Os dados são criptografados (embaralhados) no caminho pela internet e também onde ficam ' +
          'guardados. Nenhum sistema é totalmente à prova de falhas: se acontecer algo que possa ' +
          'prejudicar você, vamos avisar.',
      },
      {
        titulo: 'Por quanto tempo guardamos?',
        texto:
          'Durante o seu acompanhamento ou até você pedir a exclusão. Se pedir, apagamos os seus ' +
          'dados e guardamos apenas o registro dos seus aceites e do pedido (data, versão do termo ' +
          'e endereço de internet), para comprovar que respeitamos a sua decisão.',
      },
      {
        titulo: 'Sou obrigado a aceitar?',
        texto:
          'Não, a escolha é sua. Mas, sem este aceite, não é possível usar a anamnese, as ' +
          'avaliações, os feedbacks e o registro de peso e medidas.',
      },
      {
        titulo: 'E se eu mudar de ideia?',
        texto:
          'Você pode retirar este aceite quando quiser, sem custo. A partir daí, não registramos ' +
          'novos dados de saúde. O que já foi registrado continua guardado até você pedir a exclusão.',
      },
      QUEM_RESPONDE,
      SEUS_DIREITOS,
    ],
    declaracao:
      'Li e entendi. Autorizo o uso dos meus dados de saúde no meu acompanhamento, como explicado acima.',
  },

  fotos: {
    tipo: 'fotos',
    versao: '1.0',
    titulo: 'Uso das suas fotos de evolução',
    resumo:
      'As fotos ajudam você e o seu profissional a enxergar a evolução do seu corpo. Enviar é ' +
      'opcional. Aqui você entende como cuidamos delas e como mudar de ideia.',
    secoes: [
      {
        titulo: 'O que guardamos?',
        texto:
          'As fotos do seu corpo que você ou o seu profissional enviarem, com a data e a pose ' +
          '(por exemplo: frente, perfil e costas). Informações escondidas no arquivo, como o local ' +
          'onde a foto foi tirada, são apagadas no envio.',
      },
      {
        titulo: 'Para que usamos?',
        texto:
          'Só para comparar a sua evolução ao longo do tempo. Suas fotos não são publicadas, ' +
          'vendidas nem usadas em propaganda. Para qualquer outro uso, seria preciso pedir uma ' +
          'nova autorização a você.',
      },
      {
        titulo: 'Quem pode ver?',
        texto:
          'Você e o seu profissional. A equipe que mantém o sistema só acessa se for preciso para ' +
          'resolver um problema. As fotos ficam em um serviço de nuvem contratado por nós, que ' +
          'pode estar fora do Brasil e não pode usá-las para outra finalidade.',
      },
      {
        titulo: 'Como protegemos?',
        texto:
          'As fotos ficam em um espaço privado e criptografado. Elas não têm endereço público: cada ' +
          'link para ver uma foto vale só por alguns minutos. Nenhum sistema é totalmente à prova ' +
          'de falhas: se acontecer algo que possa prejudicar você, vamos avisar.',
      },
      {
        titulo: 'Por quanto tempo guardamos?',
        texto:
          'Durante o seu acompanhamento ou até você pedir a exclusão. Se pedir, apagamos as fotos ' +
          'e guardamos apenas o registro dos seus aceites e do pedido (data, versão do termo e ' +
          'endereço de internet), para comprovar que respeitamos a sua decisão.',
      },
      {
        titulo: 'Sou obrigado a aceitar?',
        texto:
          'Não, a escolha é sua. Sem este aceite, só o envio de fotos fica indisponível. O resto do ' +
          'seu acompanhamento continua normalmente.',
      },
      {
        titulo: 'E se eu mudar de ideia?',
        texto:
          'Você pode retirar este aceite quando quiser, sem custo. A partir daí, não recebemos ' +
          'novas fotos. As que já foram enviadas continuam guardadas até você pedir a exclusão.',
      },
      QUEM_RESPONDE,
      SEUS_DIREITOS,
    ],
    declaracao:
      'Li e entendi. Autorizo o uso das minhas fotos para acompanhar a minha evolução, como explicado acima.',
  },
};
