# EntrAI (endereço antigo)

**O app mudou para <https://entrai.github.io/> e o código para [entrai/entrai.github.io](https://github.com/entrai/entrai.github.io).** Este repositório só leva os links antigos ao endereço novo (script no `index.html`). Não o apague: os links já enviados a clientes passam por ele.

PWA de tour virtual 360°: fotografe os cômodos, ligue as portas e compartilhe um link para passear pelo imóvel.

Este repositório tem só o site. Banco, regras de acesso e funções ficam em um repositório privado.

## O que dá para fazer num tour

No imóvel, toque no lápis para editar e depois na foto:

- **Passagem:** leva a outro cômodo. Em seguida o app pede a porta de volta.
- **Informação:** título, texto e imagem num ponto da foto.
- Tocando num ponto que já existe: mover, apagar e, nas passagens, escolher a vista de quem chega.

Em **Mais opções**: trocar a foto do cômodo sem perder os pontos e enviar a planta baixa do andar. Sem planta, o tour mostra um mapa aproximado, montado pelas passagens.

O botão de tocar inicia o passeio automático: gira devagar, fica 12 segundos em cada cômodo e para quando alguém toca na foto.

## Fotografar

Na câmera do app, **360°** faz a volta e depois as fotos do teto e do chão, guiadas por bolinhas, com a logo na base (`lib/sphere.ts`; só em aparelhos que liberam a lente 0,5x). A quantidade de fotos depende da lente medida, e a lente ampla é achada comparando as imagens das câmeras (`lib/lens.ts`). Para corredores e ambientes grandes, **Mais opções > Continuar o caminho** liga várias fotos com setas no chão: toque onde vai ficar, ande até lá e fotografe olhando para a frente. **Panorâmica** monta a foto enquanto você gira o corpo com o celular em pé: até 360° de volta, com a lente 0,5x quando o navegador a libera (mais chão e teto), usando o sensor de movimento e a comparação entre quadros (`lib/sweep.ts`). **Foto comum** e **Galeria** continuam disponíveis; fotos de câmeras 360° entram pela Galeria.

## Vender ou alugar

- **Dados do imóvel:** preço, área, quartos, vagas, bairro e WhatsApp aparecem na abertura do link.
- **Compartilhar:** um link por cliente, com prazo e senha opcionais, desligados um a um, e QR Code para imprimir.
- **Visitas:** quantas vezes cada link foi aberto e os cômodos mais vistos. São só contagens, sem dados de quem visitou.
- **Foto de antes:** duas fotos do mesmo cômodo, com um botão para alternar.
- **Equipe:** quem recebe o convite edita o imóvel junto. Só quem o criou pode apagá-lo ou convidar.

## Ajustes e Ajuda

A foto (ou inicial) no alto da página inicial abre os **Ajustes**: nome, vibração, tempo do passeio automático, lentes, instalação, fotos guardadas, versão e sair. O **?** abre a **Ajuda**, com busca; os textos ficam em `lib/help.ts` e devem mudar junto com o app.

## Luz, cor e marca

Antes de salvar, a foto é medida no aparelho (`lib/enhance.ts`): se faltar luz ou a cor estiver puxada, entra a versão melhorada, e um botão volta à original. O mesmo arquivo mede a nitidez para avisar quando a foto parece borrada.

Em **Ajustes > Sua marca** ficam nome, frase, foto e logo de quem anuncia. O link do cliente mostra tudo isso, e o tour desenha a marca no chão por cima da foto (`lib/floorLogo.ts`): trocar a logo vale na hora para fotos antigas.

## Sem internet

Imóveis novos e cômodos novos ficam guardados no aparelho e sobem sozinhos quando a conexão volta (com o app aberto). Editar o que já existe, incluir portas e trocar fotos precisam de internet.

## Rodar na sua máquina

Precisa do Node 24.

```bash
npm install
cp .env.example .env.local   # preencha com a URL e a chave anon/publishable do Supabase
npm run dev                  # http://localhost:5173
```

A câmera ao vivo só funciona em `https://` ou `localhost`. O modo offline só existe na versão compilada: `npm run build && npm run preview`.

| Comando | O que faz |
|---|---|
| `npm run typecheck` | confere os tipos |
| `npm test` | testes das contas de foto, panorama e mapa |
| `npm run build` | gera o site em `dist/` |

## Estrutura

```
src/
  components/   TourViewer (360°, passagens, informações), RoomCameraModal, MiniMap, FloorPlanView, janelas
  hooks/        useCameraCapture, useAuth, useTour, useQueue
  pages/        login, imóveis, imóvel, tour público
  lib/          supabase.ts, api.ts, foto, panorama, mapa, modo offline, fila de envio (queue.ts), atualização automática (update.ts), nome e logo (brand.ts)
  types/
```

## Publicar no GitHub Pages

1. **Settings > Pages > Source**: escolha *GitHub Actions*.
2. **Settings > Secrets and variables > Actions > Variables**: cadastre `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
3. Rode **Actions > Site > Run workflow**, ou envie um commit para a `main`.

Opcional: `VITE_SHARE_BASE`, o endereço da prévia de links no Cloudflare. Com ela, os links enviados mostram foto e nome do imóvel no WhatsApp.

O botão do Google aparece sozinho quando o login com Google é ligado no Supabase.

As variáveis são públicas por natureza: quem protege os dados são as regras do banco. Nunca coloque aqui a `service_role`, uma chave `sb_secret_...` ou chaves de IA.
