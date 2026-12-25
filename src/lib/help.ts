// Conteúdo da Ajuda. Um texto por assunto, no passo a passo de quem está usando.
import { BadgeCheck, Camera, ChevronsUp, CircleHelp, CloudOff, DoorOpen, Footprints, House, Info, Link2, Map as MapIcon, Rotate3d, Settings, SunMedium, Users, type LucideIcon } from 'lucide-react';

export interface Topic {
  id: string;
  icon: LucideIcon;
  title: string;
  /** Uma frase que diz para que serve. */
  summary: string;
  steps?: string[];
  tips?: string[];
}
export interface Section {
  title: string;
  topics: Topic[];
}

export const START: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: House, title: 'Crie o imóvel', text: 'Toque em Novo imóvel e dê um nome.' },
  { icon: Camera, title: 'Fotografe', text: 'Faça uma foto em 360° de cada cômodo.' },
  { icon: DoorOpen, title: 'Ligue as portas', text: 'Toque na porta da foto e escolha aonde ela leva.' },
  { icon: Link2, title: 'Envie o link', text: 'O cliente visita pelo celular, sem instalar nada.' },
];

export const HELP: Section[] = [
  {
    title: 'Fotografar',
    topics: [
      {
        id: '360', icon: Rotate3d, title: 'Foto 360° completa',
        summary: 'Mostra tudo em volta, inclusive teto e chão. Leva cerca de 1 minuto.',
        steps: [
          'No imóvel, toque em Adicionar cômodo e escolha 360°.',
          'Fique no meio do cômodo, com o celular em pé, e toque no botão amarelo.',
          'Gire o corpo devagar até completar a volta.',
          'Aparece uma bolinha. Mova o celular até ela entrar no círculo e segure firme: a foto sai sozinha.',
          'Repita com as outras bolinhas, primeiro no teto e depois no chão.',
          'Espere a montagem, dê um nome e salve.',
        ],
        tips: [
          'Gire em volta do celular, e não com o braço esticado: ele deve ficar sempre no mesmo ponto.',
          'Acenda todas as luzes e afaste o que estiver a menos de 1 metro.',
          'O modo 360° só aparece em celulares que liberam a lente 0,5x para o navegador. Nos outros, use Panorâmica.',
          'O botão ✓ no meio da captura salva só a volta, como panorâmica.',
        ],
      },
      {
        id: 'panoramica', icon: Camera, title: 'Panorâmica, foto comum e galeria',
        summary: 'Jeitos mais rápidos de fotografar, ou de usar fotos que você já tem.',
        steps: [
          'Panorâmica: toque no botão e gire o corpo. Pode parar a partir de 60°.',
          'Foto comum: mostra só a parte do cômodo à sua frente.',
          'Galeria: escolha uma foto pronta, inclusive de câmeras 360°.',
        ],
        tips: ['Na panorâmica, 0,5x mostra mais teto e chão, e 1x mostra mais de perto.'],
      },
      {
        id: 'luz', icon: SunMedium, title: 'Luz, cor e foto borrada',
        summary: 'O app clareia cômodos escuros e corrige a cor antes de salvar. Também avisa quando a foto parece borrada.',
        steps: ['Tire ou escolha a foto.', 'Compare tocando em Original e em Luz melhorada. Fica salva a que estiver marcada.', 'Se aparecer o aviso de foto borrada, toque em Refazer a foto, ou salve assim mesmo.'],
        tips: ['Os botões só aparecem quando há o que melhorar.', 'Para começar sempre pela original, desligue Melhorar a luz das fotos em Ajustes.', 'Acender as luzes ainda dá o melhor resultado.'],
      },
      {
        id: 'trocar-foto', icon: Camera, title: 'Trocar a foto e mostrar o antes',
        summary: 'A foto nova entra no lugar da antiga. As portas e informações continuam.',
        steps: ['Abra o cômodo e toque nos três pontinhos.', 'Escolha Editar este cômodo.', 'Troque a foto ou adicione uma foto de antes, para comparar uma reforma.'],
        tips: ['Se a foto nova começar em outra direção, ajuste as portas com Mover de lugar.'],
      },
    ],
  },
  {
    title: 'Montar o passeio',
    topics: [
      {
        id: 'portas', icon: DoorOpen, title: 'Ligar um cômodo ao outro',
        summary: 'As portas levam o visitante de um cômodo para outro.',
        steps: ['Toque no lápis para editar.', 'Toque na foto, em cima da porta.', 'Escolha Passagem para outro cômodo e diga para qual.', 'O app abre o outro cômodo: toque na porta que volta.'],
        tips: ['Toque numa porta que já existe para mover, apagar ou escolher a vista de quem chega.'],
      },
      {
        id: 'andar', icon: Footprints, title: 'Andar por um corredor',
        summary: 'Setas no chão levam de um ponto a outro, como no Google Street View.',
        steps: [
          'Abra a primeira foto do corredor e toque nos três pontinhos.',
          'Escolha Continuar o caminho.',
          'Toque no chão, no lugar onde vai ficar a próxima foto.',
          'Ande até lá e comece a foto olhando para a frente, no sentido em que está andando.',
          'Salve: o app cria as setas de ida e volta. Repita até o fim do corredor.',
        ],
        tips: ['Uma foto a cada 2 ou 3 metros dá um passeio natural.', 'Se a seta ficar torta, toque no lápis, depois nela, e use Mover de lugar.'],
      },
      {
        id: 'informacoes', icon: Info, title: 'Informações na foto',
        summary: 'Um ponto com título, texto e imagem, para destacar um detalhe.',
        steps: ['Toque no lápis para editar.', 'Toque no lugar da foto.', 'Escolha Informação e preencha.'],
      },
      {
        id: 'planta', icon: MapIcon, title: 'Mapa e planta',
        summary: 'O mapa é montado pelas portas. Com a planta do andar, fica exato.',
        steps: ['Abra um cômodo do andar e toque nos três pontinhos.', 'Escolha Planta deste andar e envie a imagem.', 'Marque onde o cômodo fica.'],
      },
      {
        id: 'automatico', icon: ChevronsUp, title: 'Passeio automático e olhar com o celular',
        summary: 'O botão de tocar gira a foto e troca de cômodo sozinho. A bússola acompanha o movimento do celular.',
        tips: ['O tempo em cada cômodo muda em Ajustes.', 'Tocar na foto para o passeio automático.'],
      },
    ],
  },
  {
    title: 'Vender e alugar',
    topics: [
      {
        id: 'compartilhar', icon: Link2, title: 'Enviar para o cliente',
        summary: 'Cada cliente pode ter o próprio link, com prazo e senha.',
        steps: ['No imóvel, toque no botão de compartilhar.', 'Crie um link e dê o nome do cliente.', 'Copie, envie ou mostre o QR Code.'],
        tips: ['Desligar um link não afeta os outros.', 'Quem abre o link só visita: não vê os botões de editar.'],
      },
      {
        id: 'marca', icon: BadgeCheck, title: 'Sua marca no tour',
        summary: 'Seu nome, foto e logo aparecem para quem abre o link, e também no chão das fotos 360°.',
        steps: ['Toque na sua foto ou inicial, no alto da página inicial.', 'Escolha Sua marca.', 'Preencha o nome, escolha a foto e a logo e toque em Salvar marca.'],
        tips: ['Vale para todos os seus imóveis, inclusive fotos antigas e links já enviados.', 'Num imóvel em equipe, aparece a marca de quem criou o imóvel.', 'A logo fica melhor em PNG, sem fundo.'],
      },
      {
        id: 'ficha', icon: House, title: 'Preço, WhatsApp e visitas',
        summary: 'Os dados aparecem para quem abre o link, com um botão para falar com você.',
        steps: ['Toque nos três pontinhos e escolha Dados do imóvel.', 'Preencha preço, área, quartos e WhatsApp.', 'Em Visitas, veja quantas vezes cada link foi aberto e os cômodos mais vistos.'],
        tips: ['As visitas são só contagens. O app não guarda quem visitou.'],
      },
      {
        id: 'equipe', icon: Users, title: 'Trabalhar em equipe',
        summary: 'Quem você convida edita o imóvel junto com você.',
        steps: ['Toque nos três pontinhos e escolha Equipe.', 'Toque em Convidar alguém e envie o link do convite.'],
        tips: ['O convite vale para uma pessoa, por 7 dias.', 'Só quem criou o imóvel pode apagá-lo ou convidar.'],
      },
    ],
  },
  {
    title: 'Resolver problemas',
    topics: [
      {
        id: 'emendas', icon: Rotate3d, title: 'A foto 360° ficou com emendas ou falhas',
        summary: 'Quase sempre é o celular que mudou de lugar durante a volta.',
        steps: [
          'Refaça mantendo o celular no mesmo ponto e girando devagar.',
          'Espere a bolinha ficar azul e não mexa até a foto sair.',
          'Se aparecerem perto de 30 bolinhas, o app usou a lente comum: vá em Ajustes e toque em Reconhecer as lentes de novo.',
        ],
      },
      {
        id: 'sem-internet', icon: CloudOff, title: 'Estou sem internet',
        summary: 'Dá para criar imóveis e fotografar. Tudo fica guardado e sobe sozinho depois.',
        steps: ['Fotografe normalmente. O cômodo aparece com o aviso A enviar.', 'Quando a internet voltar, abra o app e espere o aviso sumir.'],
        tips: ['Não saia da conta nem limpe os dados do navegador antes de tudo subir.', 'Editar portas e trocar fotos precisa de internet.'],
      },
      {
        id: 'camera', icon: Camera, title: 'A câmera não abre',
        summary: 'Falta permissão, ou outro aplicativo está usando a câmera.',
        steps: ['Feche outros aplicativos que usam a câmera.', 'Nas configurações do celular, abra as permissões do navegador e libere a câmera.', 'Volte ao app e toque em Tentar de novo.'],
      },
      {
        id: 'versao', icon: Settings, title: 'O app não mostra as novidades',
        summary: 'Ele se atualiza sozinho ao ser aberto, mas dá para pedir na hora.',
        steps: ['Abra Ajustes.', 'Toque em Procurar atualização.'],
      },
      {
        id: 'senha', icon: CircleHelp, title: 'Esqueci a senha',
        summary: 'Você recebe um link por e-mail para criar outra.',
        steps: ['Na tela de entrada, toque em Esqueci a senha.', 'Digite seu e-mail e abra o link que chegar.'],
        tips: ['Quem entra com o Google não precisa de senha.'],
      },
    ],
  },
];

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Assuntos com todas as palavras buscadas, sem ligar para acentos. */
export function searchHelp(query: string): Section[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return HELP;
  return HELP.map((section) => ({
    ...section,
    topics: section.topics.filter((t) => {
      const text = plain([t.title, t.summary, ...(t.steps ?? []), ...(t.tips ?? [])].join(' '));
      return words.every((w) => text.includes(w));
    }),
  })).filter((section) => section.topics.length);
}
