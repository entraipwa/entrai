# EntraAí

PWA de tour virtual 360°: fotografe os cômodos, ligue as portas e compartilhe um link para passear pelo imóvel.

Este repositório tem só o site. Banco, regras de acesso e funções ficam em um repositório privado.

## O que dá para fazer num tour

No imóvel, toque no lápis para editar e depois na foto:

- **Passagem:** leva a outro cômodo. Em seguida o app pede a porta de volta.
- **Informação:** título, texto e imagem num ponto da foto.
- Tocando num ponto que já existe: mover, apagar e, nas passagens, escolher a vista de quem chega.

Em **Mais opções**: trocar a foto do cômodo sem perder os pontos e enviar a planta baixa do andar. Sem planta, o tour mostra um mapa aproximado, montado pelas passagens.

O botão de tocar inicia o passeio automático: gira devagar, fica 12 segundos em cada cômodo e para quando alguém toca na foto.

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
  hooks/        useCameraCapture, useAuth, useTour
  pages/        login, imóveis, imóvel, tour público
  lib/          supabase.ts, api.ts, foto, panorama, mapa, modo offline
  types/
```

## Publicar no GitHub Pages

1. **Settings > Pages > Source**: escolha *GitHub Actions*.
2. **Settings > Secrets and variables > Actions > Variables**: cadastre `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
3. Rode **Actions > Site > Run workflow**, ou envie um commit para a `main`.

As duas variáveis são públicas por natureza: quem protege os dados são as regras do banco. Nunca coloque aqui a `service_role`, uma chave `sb_secret_...` ou chaves de IA.
