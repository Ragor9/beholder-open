# Beholder — como colocar no ar

Estado: os arquivos de Docker estão escritos, mas **ainda não foram exercitados** num deploy
real. O primeiro deploy é também o teste deles. Troque `seu-dominio.exemplo` pelo seu domínio.

## 1. Domínio e Cloudflare

1. Conta na Cloudflare com o seu domínio.
2. *Zero Trust* › *Networks* › *Tunnels* › criar túnel do tipo **cloudflared**. Copiar o token
   (vai em `TUNNEL_TOKEN`).
3. No túnel, duas rotas públicas:
   - `seu-dominio.exemplo`, caminho `escriba*` → `http://escriba:7681`
   - `seu-dominio.exemplo` → `http://guildboard:3000`
   A rota do escriba precisa vir **antes** da geral.
4. O login do painel é do próprio Beholder (usuário e senha). A rota do escriba (terminal web)
   **não tem autenticação própria**: proteja-a com o Cloudflare Access antes de ir ao ar.

## 2. Servidor

1. VPS Linux com 4 GB de RAM, Docker e o plugin Compose instalados.
2. Firewall do provedor: **nenhuma porta de entrada** além do SSH (e o SSH só por chave).
3. Clonar este repositório e entrar em `infra/`.

## 3. Chaves de leitura dos repositórios das guildas

Em `infra/ssh-escriba/` (fora do Git): uma chave `id_ed25519` + `config`, cadastrada como
**deploy key somente leitura** em cada repositório de `escriba/guildas.conf`. Sem isso o escriba
sobe, mas sem os clones.

## 4. Variáveis

`cp .env.example .env` e preencher:

| Variável | O que é |
|---|---|
| `POSTGRES_PASSWORD` | senha aleatória longa |
| `MCP_TOKEN` | 64 caracteres hexadecimais aleatórios (`openssl rand -hex 32`) |
| `TUNNEL_TOKEN` | do passo 1.2 |
| `GUILDBOARD_URL` | `https://seu-dominio.exemplo` (links dos e-mails de recuperação; nunca vem do pedido) |
| `GUILDBOARD_URL_INTERNA` | endereço interno do Beholder para o MCP do escriba (ex.: `http://guildboard:3000`) |
| `GUILDBOARD_AGENTES_SIMULTANEOS` | execuções de agente ao mesmo tempo (padrão 2) |
| `GUILDBOARD_SMTP_*`, `GUILDBOARD_EMAIL_REMETENTE` | envio do e-mail de recuperação de senha (Gmail com senha de app, ou outro SMTP) |
| `GLPI_URL`, `GLPI_USER_TOKEN` | opcional: raiz do GLPI e o `user_token` da API v1 |
| `GLPI_CATEGORIA_ID`, `GLPI_GRUPO_TECNICO_ID`, `GLPI_GRUPOS_EXCLUIDOS`, `GLPI_TERMOS_TRIAGEM` | recorte do painel de chamados (ver `web/.env.example`) |
| `GUILDBOARD_VAPID_PUBLICA`, `GUILDBOARD_VAPID_PRIVADA` | avisos por Web Push: `node -e "console.log(require('web-push').generateVAPIDKeys())"` |
| `GUILDBOARD_CHAVE` | cofre do endereço secreto da agenda: `openssl rand -hex 32`. Perder = ligar a agenda de novo em Contas |

Pendência conhecida: o volume `evidencias` é criado pelo Docker como `root`, e o app roda como
o usuário `guildboard`. Sem ajuste, a cópia em disco das evidências não é gravada; os anexos
continuam abrindo, só que sempre buscados no GLPI. A correção é criar `/app/data/evidencias`
com dono `guildboard` no `web/Dockerfile`, antes do `USER guildboard`.

## 5. Subir

```bash
docker compose up -d --build
```

## 6. Primeiro login do escriba

Abrir `https://seu-dominio.exemplo`, clicar na pena (escriba) e, no terminal, entrar com a sua conta
Claude pelo fluxo da Anthropic (o Claude Code pede na primeira vez). O login fica salvo no volume
`escriba-home`. O Beholder nunca vê essa credencial.

## Primeiro acesso

Na primeira subida não existe administrador. Abra `https://seu-dominio.exemplo`: a tela pede o código de
instalação, que fica no servidor:

```bash
docker compose exec guildboard cat /app/data/codigo-instalacao.txt
```

Crie o seu usuário (ex.: `nome.sobrenome`) e a senha. O código some depois de usado. As outras pessoas
você cria em *Pessoas e acessos* (menu da conta, no topo).
