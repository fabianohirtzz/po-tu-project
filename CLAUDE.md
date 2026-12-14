# Pereira Oliveira Turismo — Site + Painel de Leads

> Documento-cérebro do projeto. Manter a seção **Estado atual** sempre atualizada.
> Método: `freela-method` / comando `/site`. Regras de copy Freela valem para todo texto.

---

## Cliente & negócio

- **Razão social:** Pereira Oliveira Consultoria em Turismo e Viagens LTDA
- **CNPJ:** 05.622.878/0001-82
- **Assinatura de marca:** "Realizando sonhos desde 1967"
- **Segmento:** Operadora de viagens em grupo — roteiros internacionais com datas fixas
  (Europa, Ásia, cruzeiros, mercados de Natal, floração das cerejeiras etc.)
- **Cidade:** Florianópolis / SC
- **Endereço:** Rua Almirante Lamego 1090, Sala 801, Centro, Florianópolis/SC
  (atendimento presencial apenas com hora marcada)
- **Contato:** WhatsApp +55 48 99604-8882 · Instagram @pereiraoliveiraturismo
- **Site atual:** https://pereiraoliveiraturismo.com.br (WordPress + Elementor) — será substituído

## Objetivo do projeto

Substituir o site atual por um site próprio (código-fonte nosso) e **trocar o fluxo de
contato**: hoje a reserva/informação vai direto para o WhatsApp; passará a ser
**formulário de captura de lead** + **painel de acompanhamento** de leads, no mesmo
padrão do projeto **NOX Cozinhas**.

## Escopo & estrutura (mesma do site atual)

Página única institucional, seções ancoradas:

1. **Header** fixo — logo · Início · Nossa História · Contato · "desde 1967" · WhatsApp/Instagram
2. **Hero** — título do roteiro em destaque + carrossel dos roteiros (capas retrato)
3. **Nossa História** — trajetória desde 1967
4. **Roteiros / Próximas viagens** — cards com destino, duração e datas
5. **Contato** — **formulário de lead** (substitui o "fale no WhatsApp")
6. **Footer** — dados, redes, endereço
7. **WhatsApp flutuante** (mantido como canal secundário)

Separado: **/painel** — login + gestão de leads (ver Arquitetura).

## Arquitetura técnica (replicando NOX)

- **Front-end:** HTML/CSS/JS estático (sem build), fontes via Google Fonts.
- **Backend do formulário:** `enviar.php` (PHP no cPanel) com **PHPMailer via SMTP
  autenticado** (o host bloqueia `mail()` sem auth) + gravação do lead no **Supabase**.
  Antispam: honeypot, time-trap (`_t`), bloqueio de links/BBCode. Captura UTM/origem.
  Segredos ficam em `config.local.php` (só no servidor, fora do Git).
- **Painel `/painel`:** HTML/JS + Supabase Auth (login) e RLS. Lista de leads, filtros,
  gaveta de edição (status, valor de orçamento, valor de venda, observações) e aba de
  **Relatórios** (conversão, ROAS, ROI, CPL, funil, orçado×vendido, timeline, ad_spend).
- **Supabase:** tabela `leads` (+ `ad_spend`). Definir se reaproveita o projeto Supabase
  compartilhado (como NOX/hd360) ou cria projeto novo. `service_role` só no servidor;
  `anon key` pública no painel protegida por RLS + login.

### Campos do formulário (turismo — a refinar)

nome · telefone/WhatsApp · e-mail · cidade · roteiro de interesse · nº de viajantes ·
mensagem/observação · (ocultos: origem, utm_*, gclid, referrer, landing_page).

## Feature planejada — Importador de roteiros (Word/PDF/PPT)

A cliente monta os roteiros no **Word**, exporta em **PDF**, e anexa imagens no documento.
Objetivo: tela no painel para **anexar o arquivo → sistema lê texto + imagens → gera a
página do roteiro**.

- **Word (.docx):** formato ideal — pacote XML, texto e imagens (`word/media/`) extraíveis
  de forma confiável. Recomendado padronizar títulos/campos no documento para import
  determinístico.
- **PPT (.pptx):** viável (XML/zip), extrai texto e imagens dos slides.
- **PDF:** melhor esforço — texto sem estrutura e imagens dependentes de layout.
- **Recomendação:** padronizar no **.docx** com estrutura mínima de campos.
- **Status:** **implementado com IA (Gemini)**. O painel tem importador (`painel/app.js`)
  que manda o arquivo pro `importar.php` (proxy PHP no cPanel; chave `GEMINI_API_KEY` no
  `config.local.php`, valida login Supabase). PDF vai inteiro pro `gemini-2.5-flash`
  multimodal (resolve capa embaralhada e alocação errada); docx/pptx mandam texto.
  Saída em JSON estruturado (responseSchema) casando 1:1 com o formulário. Fallback: se
  a IA falhar (preview sem PHP), cai no parser regex local. Imagens: extraídas no
  navegador (PDF via pdf.js embedded XObjects com filtro <200px + dedup; docx/pptx do zip)
  e vão **só pra galeria** — capa é sempre manual. Tier gratuito do AI Studio cobre o
  volume (~10 roteiros/ano). Spec: `docs/superpowers/specs/2026-07-12-importador-roteiros-ia-design.md`.

## Design tokens (base — extraídos do site atual, refinar página a página)

- **Tipografia:** `Rubik` (títulos/display) · `DM Sans` (corpo) — Google Fonts.
- **Marca (logo pin+globo, gradiente):** azul `#1FA8DD` → verde `#84C440`.
- **Texto/ink:** `#2C2B2B` / `#333333` · **cinza:** `#7A7A7A`.
- **Superfícies:** branco `#FFFFFF` · off-white `#F9F9F9`.
- **Hero:** foto de fundo com overlay escuro, texto branco, botões pill translúcidos.
- Assets reais salvos em `assets/images/` (logo, favicon, 5 capas de roteiro).

## Integrações

- WhatsApp (botão flutuante + no header/contato) · Instagram.
- Analytics: o site atual usa Google Tag `GT-TNH4L3BV` — confirmar se mantemos/migramos.

## Deploy

- **Produção:** hospedagem **erehost** (cPanel/PHP, padrão NOX). Domínio
  `pereiraoliveiraturismo.com.br`. Deploy é **manual via FTP** (não há CI/GitHub Action).
- **Preview/acompanhamento:** **GitHub Pages** deste repo — sempre com `noindex`
  (o backend PHP não roda no Pages; o preview serve o front-end em construção).
- Repo: https://github.com/fabianohirtzz/po-tu-project

### Como fazer deploy na hospedagem (FTP erehost)

- **Protocolo:** FTPS explícito (porta 21). O certificado do servidor tem nome
  divergente (hospedagem compartilhada), então o `curl` precisa de `-k` para pular a
  verificação do certificado (a conexão continua criptografada).
- **Host:** `ftp.pereiraoliveiraturismo.com.br`
- **Usuário:** `pereirapo@pereiraoliveiraturismo.com.br`
- **Senha:** NÃO versionada aqui (o CLAUDE.md vai pro GitHub). O cliente/dono fornece
  na hora do deploy; usar via arquivo `.netrc` temporário no scratchpad (fora do Git),
  nunca colar a senha inline no comando. Apagar o `.netrc` ao terminar.
- **A raiz do FTP já é o docroot** do site — `index.html`, as páginas de roteiro,
  `enviar.php`, `importar.php`, `config.local.php` e as pastas `assets/`, `images/`,
  `lib/`, `painel/` ficam direto na raiz. Ou seja, cada arquivo do repo sobe para o
  caminho equivalente (ex.: `painel/app.js` → `/painel/app.js`).
- **Segredos:** `config.local.php` (chaves SMTP/Supabase) e a chave `GEMINI_API_KEY`
  já vivem só no servidor; **nunca** sobrescrever esses no deploy.

Receita (ajustar o `<ARQUIVO>` e o caminho de destino):

```bash
# 1) netrc temporario no scratchpad (fora do Git)
cat > "$SCRATCH/.netrc" <<'EOF'
machine ftp.pereiraoliveiraturismo.com.br
login pereirapo@pereiraoliveiraturismo.com.br
password <SENHA_FORNECIDA_NA_HORA>
EOF
chmod 600 "$SCRATCH/.netrc"

# 2) listar (conferir estrutura antes de sobrescrever)
curl -sS -k --ssl-reqd --netrc-file "$SCRATCH/.netrc" --ftp-pasv \
  "ftp://ftp.pereiraoliveiraturismo.com.br/painel/"

# 3) subir um arquivo (upload = -T)
curl -sS -k --ssl-reqd --netrc-file "$SCRATCH/.netrc" --ftp-pasv \
  -T "painel/app.js" "ftp://ftp.pereiraoliveiraturismo.com.br/painel/app.js"

# 4) conferir tamanho/data no servidor e apagar o netrc
curl -sS -k --ssl-reqd --netrc-file "$SCRATCH/.netrc" --ftp-pasv \
  "ftp://ftp.pereiraoliveiraturismo.com.br/painel/" | grep app.js
rm -f "$SCRATCH/.netrc"
```

Depois do deploy, testar com **Ctrl+F5** (cache do navegador para JS/CSS).

**O código de saída do `curl` NÃO decide se o arquivo subiu (medido em 02/11/2026).**
O upload do `painel/fluxo.js` devolveu `curl: (18) server did not report OK, got 451`
em três tentativas seguidas, e nas três **os bytes já tinham passado**: o 451 vem na
resposta final do servidor, depois da transferência, e o arquivo estava lá com o
tamanho e o hash certos. Quem decide é o **hash**, nunca o exit code nem o tamanho.
Isto corta nos dois sentidos e o lado perigoso é este: tratar o falso negativo como
falha de verdade teria deixado o `index.html` (já pedindo `?v=` novo) carimbando o JS
velho por um mês, que é o bug de 13/09/2026 outra vez.

**O portão do MCP do Supabase recusa `delete`.** Em 02/11/2026 o bloco final de uma
migration (delete + insert + update, sem DDL) foi recusado nas DUAS ferramentas
(`execute_sql` e `apply_migration`). Migration com comando destrutivo o dono roda no
**SQL Editor**; não procurar uma terceira porta para passar o destrutivo.

**Grafo transcrito pelo MCP se confere por HASH CANÔNICO, e o instrumento se calibra
antes.** O JSON do fluxo não entra no MCP a partir do arquivo, então ele é retranscrito,
e a fidelidade se prova depois: o mesmo hash calculado em Python a partir do arquivo e em
SQL a partir do que foi gravado. Use **só campos escalares** (`->>`, `jsonb_each_text`,
booleano como `true`/`false`, ausente como `''`), senão a conta depende de como cada lado
serializa jsonb. E **calibre na versão que já existe nos dois lados** antes de confiar no
resultado: hash nunca conferido contra dado conhecido não prova nada, só mostra que os
dois lados erram igual.
#### Conferir o deploy: `bash scripts/confere-deploy.sh`

Compara o painel publicado com o repo **arquivo por arquivo**, montando a lista a
partir do proprio `painel/index.html` (arquivo novo entra sozinho na conferencia).

**A regra que ele encarna, e que custou um bug em producao:** conferir a **lista
completa**, nunca a lista do que voce lembra de ter subido. Em 13/09/2026 o deploy
subiu o `painel/index.html` (que passou a pedir `app.js?v=8`) e **nao** subiu o
`painel/app.js` nem o `painel/painel.css`. A conferencia olhou so os arquivos
enviados e deu tudo certo; a aba "Textos do robo" foi ao ar desenhando a tela de
Roteiros, porque o `app.js` publicado nao conhecia a view.

**O `?v=` nao muda o arquivo no servidor.** Ele so muda a URL que o navegador
pede. Subir o `index.html` com versao nova sem subir o arquivo faz o cache-buster
servir o conteudo velho — e pior, carimba o conteudo velho na versao nova por mais
um mes. Quando isso acontecer, **suba o `?v=` de novo**: quem ja abriu o painel tem
o par errado em cache.

`tests/test-cache-buster.mjs` amarra cada `?v=` ao **SHA** do arquivo
(`painel/assets-lock.json`): arquivo alterado sem bump fica vermelho. Pino no
numero na mao nao protege nada — o que existia passou verde com o bug dentro.

## Regras de copy (Freela)

Português. Sem travessões, sem emojis. Números concretos. Tom de confiança e tradição
(58 anos), sem exageros vazios.

---

## Estado atual

> ### ▲ AJUSTES DA REUNIÃO DE 07/12/2026 (ata + PDF da Laís): CÓDIGO NO AR E FLUXO PUBLICADO (triagem versão 7), ROBÔ RELIGADO EM 08/12
>
> - **Motor:** card com pausa (`config.atraso_min`, 1 a 240): a cadeia para ANTES dele, a conversa fica
>   `estado = agendado` (`po_wa_conversas.agendado_at`, migration `2026-12-07-conversa-agendada.sql`,
>   **rodada**) e o cron o envia, só entre **9h e 20h** (São Paulo; último horário 19h50). Quem escreve
>   durante a pausa vai para a equipe, salvo cortesia ("obrigada", reação). `opcao_nao` faz o "não"
>   digitado valer em card de 3 botões. Regra 19 do validador. Variável `{apresentacao}` (descrição
>   curta, 400). Nome do PDF = título + ano ("Vietnã Completo com Tailândia 2027.pdf"). Lead de anúncio
>   não recebe a saudação do atalho. Rajada: `unsupported` seguido de texto no 1º contato não responde
>   (e o webhook grava o lote inteiro antes de processar).
> - **Lembretes:** UMA mensagem no último horário permitido antes de a janela de 24h vencer (contada da
>   última fala do cliente, margem 40 min); depois encerra calado (margem 20 min). Card com lembrete
>   manda o lembrete; sem lembrete roda o `sem_resposta`. **Cron a cada 10 min** (`*/10`, trocado em 07/12).
> - **Triagem publicada na versão 5 (07/12, 23 cards):** atalho de roteiro e lista passam pelo card
>   "Apresentação do roteiro" (026) antes do PDF; qualificação (007) 1h depois do PDF ("Datas da viagem:
>   {data}", porque o `periodo` já começa com "De"), 3 botões "Posso nessa data" / "Estou avaliando" /
>   "Prefiro outras datas", atalhos "não li" (028) e "avaliando" (027); outras datas → marca perdido por
>   data → link do site (029, sem lista de espera, decisão A); sem resposta → "Último lembrete" (030).
>   Cards 014/020 apagados pelo Fabiano no SQL Editor. Caminhos conferidos no simulador com o banco real.
> - **Site:** botão "Reserve pelo WhatsApp" do roteiro manda "Olá, gostaria de mais informações sobre o
>   roteiro X" (o `origem.js` do Carlos mantém o texto e acrescenta o `(ref ...)`; o robô reconhece os 7
>   roteiros à venda pela frase). Home no celular: menu colado no topo, sem subtítulo, sem WhatsApp
>   flutuante, folga para o "Sobre", data numa linha (`style.css?v=24`). Painel: contador da descrição
>   curta (160 caracteres = 4 linhas a 360px; avisa, não trava), servidor `app.js?v=38`.
> - **Apresentação por roteiro (08/12, no ar, triagem versão 7):** coluna `po_roteiros.wa_apresentacao`
>   (migration `2026-12-08-roteiro-wa-apresentacao.sql`, **rodada**), editada na aba Fluxo pelo seletor
>   (grupo "Apresentação dos roteiros", valor `rot:<id>`; sem texto o nome avisa "(falta o texto)"). Vale
>   ao salvar, sem publicar. O `{apresentacao}` usa ela e, vazia, a descrição curta (`wa_fluxo_apresentacao`),
>   sempre numa linha. Os 7 textos da Laís gravados e conferidos por hash. Card 026 virou só
>   "Que bom que você se interessou pela nossa viagem {roteiro}! {apresentacao}" (a frase do coordenador
>   saiu: os textos já dizem o acompanhamento) e "A Laís assume" fala em "nossa equipe". **Cadastrou
>   roteiro novo: escrever a apresentação dele na aba Fluxo.** O `fluxo.js` tem duas escritas, e só
>   duas (card e `wa_apresentacao`), travadas no `test-fluxo-painel.mjs`.
> - **PDFs comprimidos no mesmo nome** (Vietnã 25,8→5,8 MB, Grécia 25,1→7,4, Peru 17,1→4,0, Puglia
>   13,7→4,2, Escandinávia 5,8→3,6). Originais em `~/.claude/projects/<projeto>/backups/pdf-originais-2026-12-07/`.
> - **PDF COMPRIMIDO AUTOMATICAMENTE NO ENVIO (08/12/2026, no ar).** O `upload-pdf.php` passa o arquivo pelo
>   Ghostscript do servidor (`/usr/bin/gs` 9.27, perfil `/ebook`, 150 dpi) antes de publicar (`lib/po-pdf.php`).
>   O comprimido só entra com cabeçalho `%PDF-`, MESMO número de páginas e ganho de 10% ou mais; senão, ou com
>   o gs com erro, fica o original e o envio não falha. Medido: Vietnã 30,9→5,8 MB em 22 s. Abaixo de 1 MB nem
>   tenta. Os 15 PDFs de `/docs` passaram pela mesma função no mesmo dia (originais em
>   `backups/pdf-originais-2026-12-08/`). O aviso do painel ainda mostra o tamanho ENVIADO (o `app.js` do
>   servidor tem mudanças do Carlos e não foi mexido); a resposta já traz `bytes` (publicado). `test-po-pdf.php`.
>
> ### ◆ ROBÔ INTERPRETA TODA MENSAGEM COM IA (08/12/2026, NO AR, triagem versão 8)
>
> Teste do Fabiano: "gostei, como funciona para reservar?" na pausa depois do PDF foi calado para a equipe e
> o cliente ficou sem resposta. Agora, enquanto o robô conduz, a IA (`wa_ia_escolhe`: Haiku em texto/imagem,
> Gemini em áudio/vídeo) escolhe UMA das saídas que o fluxo já tem no ponto da conversa
> (`wa_fluxo_saidas_ia`: botões do card, atalhos de palavras, "ver outras viagens", "pedir outra viagem",
> "falar com a equipe", "cortesia"); quem responde continua sendo o card da Laís. Vale no card que espera
> (`wa_fluxo_proximo_ia`, motor E simulador), na pausa antes da pergunta (a pergunta agendada nunca sai) e no
> recomeço da conversa. **Determinístico, sem IA:** clique, número/nome na lista, atalhos de roteiro/destino/
> encerrado. **"nenhuma" ou confiança < 0,6 vai para o card humano, que AVISA o cliente** (nunca mais silêncio).
> IA fora do ar = regra de antes. `opcao_nao` entra na descrição do botão (sem isso o "não" seco virava
> "ainda não li"). Sonda no servidor: 12/12 frases certas, 1 a 3 s cada. **Quem falou com o robô nas últimas
> 24h não recebe boas-vindas de novo** (`WA_RECENTE_SEG`). **"Prefiro outras datas" oferece a lista de espera**
> (card 031 → 015; "Não, obrigado" → 029); o destino sai do título do roteiro quando a conversa não tem um.
> Testes: `test-wa-ia-escolha.php`, `test-wa-fluxo-ia.php`, `test-wa-motor-ia.php`.
> **Viagem sem data também pela IA (08/12, no ar):** áudio "tem viagem pra Turquia?" ia para a equipe, porque o atalho
> de destino só lia TEXTO. Agora a transcrição passa pelos atalhos do card, e quando a IA só acha "equipe" ou "lista"
> a frase passa pelos atalhos de destino/encerrado do card atual e do inicial (card 022, lista de espera). Escolha clara
> da IA nunca é trocada; roteiro à venda nunca vira "sem data".
> **Primeiro contato ILEGÍVEL vai para a lista (09/12, no ar):** lead do anúncio do Vietnã escreveu "gostaria de saber
> mais sobre o grupo para o Vietnã" e a Meta entregou só um `unsupported` VAZIO (sem texto, sem `referral`; a versão do
> webhook é v26.0 em todos os campos, não é isso). Recebia "Como podemos ajudar?" e sumia: 30 casos em 14 dias. Agora,
> sem texto, sem transcrição e sem anúncio conhecido, entra pelo botão do card inicial que leva à lista
> (`wa_fluxo_opcao_lista`), com a saudação do atalho de roteiro. A rajada (texto chegando atrás) e o anúncio conhecido
> continuam vencendo. O webhook passou a gravar o motivo da Meta em `po_wa_mensagens.payload.erro_meta` (código e
> título, nunca conteúdo): conferir nos próximos casos para entender o padrão. `test-wa-motor-ia.php` (11), `test-wa-webhook.php`.
> **"Está no PDF" e pedido de roteiro na conversa da equipe (10/12, no ar):** (1) com o PDF do robô enviado nas últimas 48h,
> pergunta que ele responde ("Valor um casal de idosos", datas, incluso, pagamento, "mais informações") recebe UMA vez o
> lembrete gentil `WA_PDF_LEMBRETE` (saída `material` da IA, só existe com `$ctx['pdf_lembrete']`); a pergunta aberta ou
> agendada continua valendo; a segunda pergunta vai para a equipe. (2) Conversa `humano` que recebe pedido de UM roteiro à
> venda (pelo anúncio, ou pelo nome no texto fora da agenda pessoal) e está PARADA (equipe sem falar há 3 dias) é agendada na
> porta do atalho de roteiro (card 026) para 15 min (`WA_HUMANO_ESPERA_MIN`), no horário permitido; se a Laís responde antes,
> o eco devolve para a equipe e nada sai (`wa_humano_pede_roteiro`). Testes 12 e 13 do `test-wa-motor-ia.php`.
> **Número dito numa frase na lista (10/12, no ar):** "1 para duas pessoas" foi para a equipe, porque a lista só aceitava o número sozinho ou com marcador ("1.", "1 -"). Agora "o 3", "quero o 2", "opção 1", "2 por favor" valem pela posição (`wa_fluxo_casa_roteiro`); quantidade ("2 pessoas", "3 dias") e faixa ("2 a 3") não. A IA também passa a ver o número de cada viagem na lista. `test-wa-fluxo-roteiros.php`.
> **REVISÃO DAS 130 CONVERSAS DESDE 08/12 (14/12, no ar, sem versão nova de fluxo):** (1) **anúncio da Puglia** caía no menu:
> o texto termina em "peça o roteiro completo" e "completo" casava com "Vietnã Completo". Adjetivos de título viraram palavra vazia e
> `wa_roteiro_do_anuncio` tenta o TÍTULO do anúncio antes do corpo, e no empate vence quem casa mais palavras. O ad
> `52513087401381` já foi mapeado à mão em `po_wa_anuncios`. (2) **Pedido genérico** ("Gostaria de informações", "Valor da viagem",
> "Procuro información") vai para a LISTA (`wa_pede_info`), no primeiro contato e no card de boas-vindas; com anúncio conhecido, o
> roteiro do anúncio. (3) **Vários roteiros** ("Puglia e Balcãs", "2 e 4", até 3): um PDF cada, `{roteiro}` nomeia todos; coluna
> `po_wa_conversas.roteiros_extra` (migration `2026-12-14-conversa-roteiros-extra.sql`, **rodada**). (4) **Botão antigo depois do fim**
> segue o botão. (5) **Resposta à pergunta de antes** até 3 dias depois do fim ("a data não coincide com minhas férias") é lida na
> pergunta que ficou aberta (`wa_fluxo_card_da_pergunta`). (6) **Rajada do 1º contato** com roteiro chegando atrás do menu refaz a porta.
> (7) **Resposta automática de empresa** não recebe resposta nem vira ficha (`wa_resposta_automatica`). IA: "só tem essa data?" é
> outras datas; "achei caro" é equipe. **Triagem versão 10 (14/12, no ar):** o card 004 trocou "Perfeito!" por "Obrigado pela mensagem!"
> (soava mal para quem diz que achou caro). v10 = cópia da v9 com só esse texto, conferido por diferença de grafo; rascunho igual.
> **Triagem versão 9 (08/12):** card 004 "Atendimento humano" fala em "nossa equipe", não mais no nome da Laís (nenhum
> texto do fluxo cita o nome dela). v9 = cópia da v8 com só esse texto trocado, conferido por diferença de grafo.
>
> ### ▶ ROBÔ RELIGADO EM 08/12/2026 (pedido do Fabiano)
>
> `POST /subscribed_apps` na WABA `374665579072339`; `GET` conferido mostra o app `4057725214358864`.
> Triagem na versão 7, IA com Claude Haiku (texto/imagem) e Gemini (áudio/vídeo). Backup dos números de
> teste (2 conversas, 68 mensagens, 2 fichas) em `po_bkp_teste_20261208` (RLS ligada, sem grant; apagar
> quando não servir mais). A limpeza deles é SQL destrutivo: o MCP recusou, roda no SQL Editor.
>
> ### ■ (histórico) ROBÔ DESLIGADO EM 07/12/2026 (pedido do Fabiano, para ajustes)
>
> `DELETE /subscribed_apps` na WABA `374665579072339`; `GET` conferido devolve `data: []`. Fluxos seguem
> `ativo = true` e o cron segue instalado (sem webhook não há o que responder). Religar = `POST` no mesmo
> endereço (`cfg/inscreve.php` no scratchpad). As mensagens seguem chegando no celular da Laís.
>
> ### ▶ ROBÔ RELIGADO EM 03/12/2026 (pedido do Fabiano)
>
> Ficou desligado de 27/11 a 03/12. Religado com `POST /subscribed_apps`; `GET` conferido mostra
> o app `4057725214358864` inscrito. Fluxos `ativo = true` na versão 4, cron instalado.
> (`cfg/inscreve.php` no scratchpad faz GET/POST/DELETE sem imprimir o token.)
>
> **Ajustes de 30/11 (no ar desde 30/11, valendo desde o religamento):** (1) primeira mensagem `unsupported` de número
> desconhecido ENTRA no robô: é a resposta do lead à saudação "Preencha o formulário abaixo" do anúncio
> com formulário, que não chega ao webhook, e a resposta chega sem `referral` (0 de 17 tinham; os 7
> primeiros contatos `unsupported` de 27/11 eram leads sem resposta). Reação segue com a equipe.
> (2) **sim/não DIGITADO vale no card de botões sim/não** (`wa_fluxo_opcao_sim_nao`): só card de 2 opções
> com um rótulo "sim" e outro "não" (5 cards no fluxo real); dúvida ("não sei", "sim, mas só em
> outubro") segue para o fallback; só com a resposta vazia (clique antigo não é lido). Inverte a
> antiga trava 20d do `test-wa-motor.php`, a pedido do Fabiano.
>
> ### ⚠ ROBÔ DO WHATSAPP ATIVO EM PRODUÇÃO (desde 25/11/2026, ~22h)
>
> **O webhook está LIGADO.** O app `4057725214358864` está inscrito na WABA real
> `374665579072339` (número +55 48 9604-8882, `phone_id 444498328748420`) e os dois fluxos
> estão `ativo = true` na versão 4: "Lista de espera" e "Boas-vindas e triagem". Toda
> mensagem que chega no WhatsApp da Laís passa pelo `whatsapp.php` e o robô RESPONDE
> número novo. **Qualquer deploy em `whatsapp.php`, `lib/wa-*.php` ou `po_wa_*` afeta
> cliente real na hora.**
>
> - **Desligar (freio):** `DELETE /v26.0/374665579072339/subscribed_apps` com o `WA_TOKEN`
>   do `config.local.php` do servidor. Sem 2FA, sem a Laís. As mensagens seguem chegando no
>   celular dela; só o robô para. Religar = `POST` no mesmo endereço. Conferir com `GET`
>   (`data: []` = desligado). O "Desligar fluxo" do painel só barra conversa NOVA.
> - **Quem o robô NÃO atende** (conversa nasce com a equipe, `estado = humano`): número da
>   agenda da Laís (tabela `po_wa_agenda`, `acao = nao_atender`, 2.257 números do .vcf; os
>   números NÃO vão para o Git), ficha importada (`origem_import` preenchido: agendas e CRM,
>   revisada ou não) e cliente aprovado. Qualquer fala da Laís pelo celular cala o robô
>   naquele contato para sempre. **Quem escreve o nome dela** ("Lais", "Laís", "Laiiiss",
>   em qualquer mensagem enquanto o robô conduz) também vai para a equipe
>   (`wa_chamou_lais`, 26/11): conhecido fora da agenda e da base recebia boas-vindas.
>   **E desde 26/11 a lógica é invertida: número desconhecido SEM ficha só entra no robô
>   se a primeira mensagem tem cara de lead** (`wa_parece_lead`): veio de anúncio
>   (`ad_id`/`ctwa_clid`), do site (`(ref X-...)`, "vim pelo site"), é a mensagem padrão do
>   anúncio, cita palavra de viagem (viagem, roteiro, excursão, pacote...), destino de
>   `po_destinos` ou roteiro à venda, ou é clique em botão de modelo. O resto ("oi",
>   vidraceiro, conhecido) nasce com a equipe, sem ficha. Primeira mensagem `unsupported`
>   ou reação também. O erro aceito: lead que escreve só "oi" cai com a Laís.
>   A agenda foi atualizada com o .vcf de 26/11 (2.778 contatos; leitor precisa de
>   `pcre.backtrack_limit` alto por causa das fotos embutidas).
> - **IA: TEXTO E IMAGEM NO CLAUDE HAIKU desde 08/12** (`claude-haiku-5-5`, chave
>   `ANTHROPIC_API_KEY` no `config.local.php`, por ora na conta do Fabiano; trocar pela conta da
>   Laís é só trocar essa linha). Áudio e vídeo seguem no Gemini (o Claude não ouve). Claude fora,
>   recusa ou imagem em formato que ele não lê (HEIC) cai no Gemini; sem nenhuma chave, regra de
>   palavras. O `error_log` diz `claude` ou `gemini` em cada veredito. Medido no servidor: ~2 s.
>   `tests/test-wa-ia-claude.php`. O texto abaixo descreve o resto, que não mudou.
> - **IA como segunda opinião no primeiro contato (27/11, `lib/wa-ia.php`).** O Gemini
>   (`gemini-flash-lite-latest`, chave `GEMINI_API_KEY` do projeto pago) só CLASSIFICA, nunca
>   responde. É chamado só em número desconhecido sem ficha, em dois casos: **mídia** (áudio,
>   vídeo, imagem, baixada da Graph com o `WA_TOKEN`, até 8 MB), onde pode deixar entrar; e
>   **texto com sinal fraco** (palavra de viagem, destino, roteiro), onde pode VETAR. Sinal
>   forte (anúncio, site, botão) e texto sem sinal não gastam chamada. Aceita lead só com
>   `confianca >= 0.8`. IA fora ou sem chave = regra de antes (`wa_ia_aceita` devolve null).
>   Medido: ~1 s texto, ~2 s áudio, ~400 tokens. Veredito vai para o `error_log` do servidor
>   (sem o conteúdo da mensagem). A política de privacidade ainda não cita o Google como operador.
>   A IA também devolve a `transcricao`: mídia aceita como lead usa esse texto nos ATALHOS do card
>   inicial (`wa_ia_transcricao`, mesmo `wamid`), então áudio pedindo "roteiro da Grécia" pula
>   para a Grécia em vez do menu. Só a primeira mensagem decide: depois que a conversa vai para
>   a Laís, o robô não volta nela.
> - **Lead de anúncio recebe o roteiro do anúncio (27/11, `689f33b`).** Dez leads do anúncio do
>   Vietnã (`ad_id 52508154975981`) mandaram a mensagem padrão ("Posso ter mais informações sobre
>   isso?") e receberam o menu. Agora, no primeiro contato, o roteiro do anúncio vem de
>   `po_wa_anuncios` (ad_id → slug) ou do **título/texto do anúncio** que a Meta manda no
>   `referral` (`headline`/`body`, casado contra os roteiros do site, um só); nesse caso o mapa
>   **aprende sozinho**. Aí a conversa entra pela porta do atalho de roteiro do card inicial
>   (saudação, PDF, pergunta), ou pelo `encerrado` se o roteiro saiu da venda. A frase da pessoa
>   vem antes ("quero falar com alguém" vence o anúncio). Mensagem `unsupported` vinda de
>   anúncio agora entra no fluxo (o Sândro ficou sem resposta). O `referral` fica gravado em
>   `po_wa_mensagens.payload.anuncio`. A Graph NÃO lê o anúncio pelo id (sem `ads_read`).
>   Junto: a **lista casa frase inteira** ("Roteiro com valores para o Vietna" caía no "sem data
>   para Vietnã" com o Vietnã em 1º na lista) e o **atalho de destino não dispara** quando a
>   frase nomeia roteiro à venda.
> - **Números de teste** (`po_wa_agenda.acao = teste`): Fabiano e os dois do Carlos. Desde
>   27/11 eles passam por cima só de QUEM a pessoa é (agenda, base), nunca do que a mensagem
>   diz: áudio solto, "oi" ou o nome da Laís ficam com ela (o Fabiano mandou áudio para a
>   Laís e o robô entrou). Para testar o robô, escrever como lead ("quero saber da viagem"). Para testar de novo do zero, apagar a conversa, as mensagens e a ficha
>   deles (backup em `~/.claude/projects/<projeto>/backups/`).
> - **Correções do teste real de 25/11** (`lib/wa-motor.php`, `lib/wa-fluxo.php`): trava por
>   contato (`wa_trava`, uma mensagem por vez por pessoa), mensagem enviada antes da pergunta
>   atual não é respondida (`antes_da_pergunta`), clique em botão de mensagem antiga é
>   ignorado (`clique_antigo`), pausa de 5 s depois do PDF (`WA_FLUXO_PAUSA_DOC`).
> - **Cron do `wa-cron.php`: INSTALADO em 27/11/2026** (lembrete de 20h e despedida de ~23h),
>   de hora em hora: `0 * * * * /usr/local/bin/php /home/pereirao/public_html/wa-cron.php >/dev/null 2>&1`.
>   Sem login do cPanel: instalado no crontab da conta por um PHP de uso único subido por FTP
>   (`shell_exec('crontab ...')`, a hospedagem não bloqueia), apagado em seguida. Aparece na tela
>   Trabalhos Cron do cPanel. Para mexer de novo, o mesmo caminho: ler `crontab -l`, acrescentar,
>   nunca sobrescrever. Pela linha de comando o cron não exige a `WA_CRON_KEY`.
> - **Ainda não feito:** forma de pagamento na conta da Meta (erro 141006: bloqueia só
>   mensagem iniciada pela empresa, ou seja, a transmissão; as respostas do robô saem).
> - **Para quem mexe no rastreio (Carlos):** lead do robô nasce em `po_leads` com
>   `origem = 'whatsapp'` (ou `'pago'` quando vem `ad_id` de anúncio Click-to-WhatsApp, com
>   `ctwa_clid`). Mensagem do site chega com `(ref X-XXXXX)` no texto. O `painel/index.html`
>   do SERVIDOR tem as mudanças do Carlos e foi patchado lá (etiqueta PO, exportação); nunca
>   subir o do repo por cima.


- **Fase:** Build em andamento, página a página.
- **Arquitetura de páginas:** o site é **multi-página**. `index.html` (home) é uma
  **tela cheia travada** (`position:fixed`, sem rolagem, vídeo + focus-rail) e **deve
  permanecer assim**. Cada seção institucional vira **página própria** que rola. O menu
  "Nossa História" aponta para `nossa-historia.html`. CSS/JS da home ficam em
  `assets/css/style.css` + `assets/js/main.js`; a página História é **standalone**
  (`assets/css/historia.css` + `assets/js/historia.js`) para não interferir na home.
- **Pronto:** Home (header glass · hero vídeo · coverflow dos roteiros) ·
  **Página `nossa-historia.html`** · **as 5 páginas de roteiro** (`grecia-terra-mar`,
  `mercados-de-natal`, `tesouros-asiaticos`, `floracao-das-cerejeiras`,
  `encantos-do-mediterraneo`), todas no mesmo template.
- **nossa-historia.html:** conceito "arquivo em papel" (papel morno, contraste com a home
  cinematográfica). Blocos: (1) intro com o ano **1967** como janela fotográfica
  (`background-clip:text` com `images/Fotos antigas/turismo3.jpg`); (2) fundador Antônio
  Pereira Oliveira (`images/historia1.jpg`) em cópia impressa com fita kraft; (3) linha do
  tempo em ledger (1967 · 80/90 · 2003 · 2000s · Hoje) com as fotos de
  `images/Fotos antigas/`; (4) contact sheet "Do arquivo"; (5) fecho com números (anos
  calculados ao vivo desde 1967, 3 gerações, +35 países); (6) **Roteiros** em carrossel de
  **cards-destino** (porte do 21st.dev `ravikatiyar162/card-21`: imagem full-bleed,
  overlay, título + badge de duração, stats, botão "Ver roteiro", **tilt 3D no hover**),
  **3 visíveis** no desktop / 2 tablet / 1 mobile, com setas + swipe + contador; depois
  footer escuro + WhatsApp flutuante. Fontes: Rubik + DM Sans + **DM Mono**. Reveal on
  scroll + count-up via IntersectionObserver, `prefers-reduced-motion` respeitado.
- **grecia-terra-mar.html:** primeira **página de roteiro** e template das demais. Standalone
  (`assets/css/roteiro.css` + `assets/js/roteiro.js`), conceito **hero cinematográfica →
  corpo editorial claro** (contraste com o papel morno da História). Seções: hero de tela
  cheia com **vídeo do YouTube em background** (embed `youtube-nocookie`, cover, poster =
  capa do roteiro, fallback em `prefers-reduced-motion`) → "Por que viajar" (5 propostas de
  valor) → **roteiro dia a dia** (timeline dos 16 dias, pills de refeições) → informações do
  roteiro (spec de inclusos) → **investimento** (2 price cards: duplo €6.115+€535 / individual
  €7.635, entrada 30% + 10x) → **galeria** com lightbox → **outros roteiros** (carrossel de
  cards-destino, mesmo componente da História) → **formulário de lead `#contato`** (honeypot,
  time-trap `_t`, UTM ocultos; posta em `enviar.php`, com fallback WhatsApp no preview) →
  footer + WhatsApp. IDs de vídeo de cada roteiro coletados do site atual: Mercados de Natal
  `K6l4OFPdqkw` · Tesouros Asiáticos `S4Z-125K3_0` · Cerejeiras `6gQV0HJALEE` · **Grécia
  `8Z2kpec0TSE`** · Mediterrâneo `b5SY6WY498I`. No painel haverá campo para o link do vídeo.
  Fotos reais de cada destino em `images/roteiros/<slug>/` (baixadas do site atual: Grécia
  como `grecia1..20`, os demais normalizados como `img1..N`; o set `images/galeria-de-imagens/`
  é genérico de outras viagens, **não** usar em roteiro). Todos os botões "Ver roteiro"
  (home + História) já apontam para as páginas.
- **As 5 páginas de roteiro** seguem o mesmo template do `grecia-terra-mar.html`. O bloco
  "outros roteiros" é **data-driven**: catálogo único em `roteiro.js`, cada página declara
  `data-current="<slug>"` no `#more-track` e exclui a si mesma; o nome do roteiro no lead
  vem do input `#f-roteiro`. Investimento adapta-se: Grécia tem 2 cards (duplo €6.115+€535 /
  individual €7.635, entrada 30% + 10x); os demais têm **1 card** (`.invest__cards--single`) —
  Mercados de Natal €6.635, Tesouros Asiáticos R$ 42.311,48, Cerejeiras R$ 57.891,52,
  Mediterrâneo R$ 34.145,00 (sem forma de pagamento informada). Dias da semana calculados e
  conferidos (os do site atual estavam errados).
- **SEO (feito):** todas as 8 páginas indexáveis (home, História, Contato e os 5 roteiros)
  têm `<title>`/`description` únicos, **canonical**, **Open Graph** (type/site_name/locale/
  title/description/url/image/image:alt), **Twitter Card** `summary_large_image`,
  `meta robots` (`index,follow,max-image-preview:large`), `theme-color` e `apple-touch-icon`.
  **JSON-LD**: home = `TravelAgency` (com CNPJ/endereço/telefone/foundingDate 1967) + `WebSite`;
  História = `AboutPage` + `BreadcrumbList`; Contato = `ContactPage` + `BreadcrumbList`; cada
  roteiro = `TouristTrip` + `Offer` (preço/moeda reais, casando com a página) + `BreadcrumbList`.
  Cada página com **1 `<h1>`** (Contato promovido de h2→h1); todas as `<img>` com `alt`. og:image
  usa a capa de cada roteiro (`assets/images/roteiro-*.jpg`) e a da Grécia nas páginas gerais.
  `roteiro.html` (template dinâmico) fica `noindex` e fora do sitemap. Criado **`404.html`**
  branded (`noindex`) + `ErrorDocument 404` no `.htaccess`. `sitemap.xml` + `robots.txt` já ok.
  **Deploy (12/07/2026):** as 8 páginas + `404.html` + `.htaccess` publicados na ereHost por
  FTP (docroot direto); verificado no ar (OG, JSON-LD, 404 = HTTP 404). Meta
  `google-site-verification` (token `nGYv…dAVg`) já no `index.html` em produção. Google Tag
  `GT-TNH4L3BV` confirmada pela cliente como a correta.
  **Search Console (13/07/2026):** propriedade **verificada** e **`sitemap.xml` submetido**
  pelo cliente (verificação pelo método HTML tag; não há TXT no DNS, e não precisa). Saúde
  externa conferida: sitemap HTTP 200 `application/xml`, `robots.txt` apontando o sitemap,
  e **as 8 URLs do sitemap retornam 200 sem redirect**, todas com `meta robots index,follow`.
  Indexação e relatórios do Search Console levam de horas a dias para popular.
- **Vídeo do Instagram no roteiro (16/07/2026):** a seção "por que viajar" mostra o **reels
  do roteiro** quando existe, e a **capa + selo de dias** quando não (regra única em
  `poIntroMedia()`, no `roteiros-shared.js`; vale p/ as páginas estáticas e a dinâmica).
  Nunca toca sozinho: `preload="none"`, poster = capa, botão de play central e a tag
  "Assista ao vídeo do roteiro" (somem no play, voltam no pause). Controles **nativos**
  (só depois do play) com `controlslist="nofullscreen"` — a **tela cheia é própria**
  (`.intro__media:fullscreen`), com o reels em `contain` e o fundo preenchido pela capa
  borrada, porque o fullscreen nativo deixaria tarjas pretas no desktop. As páginas
  estáticas nascem com a capa (SEO/LCP) e trocam pelo vídeo via `poFetchRoteiro(slug)`,
  usando o Supabase que elas **já carregam** para o carrossel.
  **Painel:** o campo "Playlist/mix" (`video_list`) foi **removido** (nunca usado; o loop do
  hero já cai no fallback `playlist=<id>`, que é o truque padrão do YouTube). No lugar entrou
  **"Vídeo do Instagram"**, por upload. Aceita **arquivo de qualquer tamanho**: o
  `painel/video-encode.js` re-encoda no navegador com **mediabunny/WebCodecs** para 720x1280
  a ~1,2 Mbps (**áudio copiado sem re-encodar**) e o `upload-video.php` recebe **em fatias de
  5 MB**, contornando o `upload_max_filesize` do cPanel. Se o re-encode sair maior que o
  original, manda o original. Medido: 38,7 MB → 1,1 MB.
  **Vídeo fica na ereHost, em `/videos/<slug>-<tipo>-<hash>.mp4`, NÃO no Supabase Storage** — o
  projeto Supabase é compartilhado com NOX/hd360 e o free tier dá 1 GB de storage e 5 GB de
  egress/mês pro projeto inteiro; um reels de 10 MB visto 500× já come 5 GB. Coluna nova:
  `po_roteiros.video_insta_url` (migration em `supabase/migrations/`).
- **Vídeo capa no hero + fim do YouTube (16/07/2026):** o hero de cada roteiro deixou de ser
  embed do YouTube e virou **`<video>` self-hosted**. Motivo: o **YouTube não faz autoplay no
  mobile** — é bloqueio de plataforma, não configuração (o código já tinha `mute=1` +
  `playsinline=1` + `allow="autoplay"` e mesmo assim o hero ficava parado no celular). Um
  `<video autoplay muted loop playsinline>` toca, e ainda economiza o ~1 MB de JS do player
  que todo visitante baixava. Coluna `video_id` **removida**; entra `po_roteiros.video_capa_url`
  (migration `2026-07-16-video-capa.sql`). Sem vídeo, o hero mostra a `capa_url` parada.
  **São 2 vídeos por roteiro e os perfis são diferentes de propósito** (`painel/video-encode.js`):
  `insta` = 1,2 Mbps, áudio copiado, sem corte, `preload="none"` (só baixa no clique);
  `capa` = **700 kbps, áudio descartado, corte em 15 s** — porque ele **autoplay para todo
  visitante**, então o orçamento de peso não é o mesmo. Medido no fonte 4K de 40 MB da home:
  1280x720/15 s → **1,33 MB** (500k→0,97 MB · 800k→1,51 MB). A **guarda de tamanho não vale
  para a capa**: lá o re-encode não é só compressão (tira áudio e corta), então cair no
  original publicaria vídeo com som e sem corte. Sem WebCodecs o painel **recusa** a capa
  (aceita o reels).
  **Colisão de arquivo (corrigida):** o `upload-video.php` limpa os vídeos antigos por glob.
  Com o nome `<slug>-<hash>.mp4`, o glob `<slug>-*.mp4` casava com os DOIS vídeos e subir um
  apagava o outro em silêncio. Agora o POST manda `tipo` (`insta|capa`, lista fechada) e nome
  e limpeza são escopados: `<slug>-<tipo>-<hash>.mp4` / glob `<slug>-<tipo>-*.mp4`.
  **Legado:** quando o `tipo` entrou, **já havia 5 reels em produção** com o nome antigo
  `<slug>-<hash>.mp4` (a cliente subiu pelo painel em 16/07). Eles não casam com o glob novo,
  então virariam órfãos eternos na troca. Por isso a limpeza do `insta` também varre o padrão
  legado, com regex **fechada em 8 dígitos hex** (`^<slug>-[0-9a-f]{8}\.mp4$`) — assim um
  `<slug>-capa-<hash>.mp4` nunca casa, e a limpeza do reels jamais alcança o vídeo capa.
  **Deploy (16/07/2026): FEITO.** Migrations rodadas (conferido: `video_capa_url` existe,
  `video_id` e `video_list` retornam 400) e tudo publicado por FTP — as 10 páginas HTML,
  `assets/css/{style,roteiro}.css`, `assets/js/{main,roteiro,roteiros-shared,roteiro-dynamic,
  lead-form}.js`, `upload-video.php`, `painel/*`, `videos/home.mp4`, o poster e o `.htaccess`.
  Verificado no ar: `videos/home.mp4` HTTP 200 `video/mp4`, poster 200, `.hero__vid` no CSS,
  `wireHero` no JS, e **zero ocorrência de "youtube" na home**. Cache-buster aplicado
  (`style.css?v=9`, `main.js?v=3`, `roteiro.css?v=5`, `roteiro.js?v=2`, `roteiros-shared.js?v=2`)
  — o `.htaccess` cacheia JS/CSS por 1 mês, sem isso o visitante recorrente ficaria com o
  arquivo velho. `/videos` já tem permissão de escrita (a cliente já subiu reels por lá).
  **Falta:** a cliente subir os vídeos capa pelo painel.
  **ATENÇÃO — as 5 páginas estáticas não estão no banco.** O `po_roteiros` tem 6 roteiros
  (`caminhos-da-india`, `turquia-com-antalia`, `chile-santiago-e-deserto-do-atacama`,
  `tesouros-asiaticos2`, `coreia-do-sul-japao-dubai`, `um-roteiro-...-escandinavia`), e
  **nenhum** é `grecia-terra-mar`/`mercados-de-natal`/`tesouros-asiaticos`/
  `floracao-das-cerejeiras`/`encantos-do-mediterraneo`. Como o vídeo capa das páginas
  estáticas vem do banco via `poFetchRoteiro(slug)`, **elas nunca vão receber vídeo** —
  o fetch devolve null e fica a capa parada (fallback correto, mas sem vídeo). Os roteiros
  do banco são servidos pela `roteiro.html` dinâmica e esses sim recebem. Decidir se as 5
  estáticas entram no banco ou são aposentadas.
- **Home também saiu do YouTube (16/07/2026):** o fundo da `index.html` virou `<video>`
  self-hosted, pelo mesmo motivo (autoplay não funcionava no mobile). **`videos/home.mp4`**
  = 1280x720, sem áudio, ~900 kbps, 24 s, **2,5 MB** (encodado de `videos/video site2.mp4`,
  o fonte 4K de 40 MB, que segue no repo). O poster `assets/images/home-poster.jpg` (52 KB)
  é **background da `.video-bg`**: preenche a tela antes do vídeo e é o que fica com
  `prefers-reduced-motion` (aí o `main.js` remove o vídeo, que nem chega a baixar).
  **Não há campo no painel para a home** — trocar o vídeo é substituir `videos/home.mp4` +
  o poster, por código/FTP. Decisão do cliente: o volume não justifica UI.
  **Com isso o YouTube saiu 100% do site** (home + 5 roteiros).
- **Leads zerados (16/07/2026):** os 3 leads da `po_leads` eram todos de teste
  ("TESTE Fabiano (preview)", "Fabiano Teste UI", "Fabiano Hirtz / teste 1") e foram
  apagados por ID via REST com a `service_role`. Base em 0.
- **Home sem roteiro escrito na mão (16/07/2026):** o `index.html` trazia o Mercados de
  Natal no painel (título, subtítulo, data e descrição). O navegador pintava isso no
  primeiro frame e o `main.js` só sobrescrevia depois da resposta do Supabase, então o
  roteiro **já excluído piscava ~1s em toda recarga** — e, por estar no fonte do HTML,
  cache e guia anônima não tinham efeito. Agora o painel nasce com **chamada
  institucional** (sem dado de roteiro nenhum): é o que veem quem está sem JS e os
  crawlers que não renderizam. **REGRA: nunca colocar dados de roteiro no `index.html`** —
  eles envelhecem e piscam.
  O esconderijo mora num **`<script>` inline no `<head>`** (classe `.po-boot` no `<html>`),
  não no `main.js`: o `main.js` carrega no fim do `<body>` e **na rede real o HTML pinta
  antes** — a primeira tentativa escondia pelo `main.js` e só trocou um flash por outro
  (a chamada institucional piscando ~400ms). **Cuidado: localhost esconde esse bug**, o
  servidor responde instantâneo e o teste local passa como falso positivo; testar com
  latência (CDP `Network.emulateNetworkConditions`, 400ms) ou direto em produção.
  Ser um `<script>` é o que garante o progressive enhancement (sem JS a classe nunca entra).
  Tem **rede de segurança de 5s** que remove a `.po-boot` sozinha: sem ela, se o `main.js`
  não carregar, ninguém tira a classe e o painel (`opacity:0`) fica invisível para sempre.
  O `FALLBACK` do `main.js` **foi removido** — as 5 viagens dele estavam todas com data
  vencida (12/2025 a 06/2026) e uma era a excluída, então ele reapresentaria o bug se o
  banco piscasse. **O banco é a única fonte dos roteiros da home.** Sem banco: só a chamada
  institucional, sem carrossel. **Deploy feito** (`index.html` + `assets/js/main.js`,
  `main.js?v=5`); verificado em produção com 400ms de latência: nada pisca, 6 cards, zero
  erro no console.
  **Armadilha de teste:** o perfil do Chrome do Playwright tinha um **mock interceptando o
  Supabase** (fixture com `"data_label":"x"` e um `grecia-terra-mar` inexistente no banco),
  sobra de sessão antiga, que fez uma verificação passar com dado falso. Se o teste
  divergir do `curl`, conferir se a resposta tem os cabeçalhos `sb-project-ref`/`CF-Ray`;
  limpar com `context.unrouteAll()`.
- **WhatsApp em todo o site (16/07/2026):** o número é **(48) 99604-8882** e o link é
  **`https://wa.me/5548996048882`** — com o **55** na frente. O cliente passou
  `wa.me/48996048882` (sem código do país), que o WhatsApp não resolve de forma
  confiável; o site já usava a forma completa e ela foi mantida em todos os pontos.
  Onde ele aparece: botão **`.hd__wa`** ao lado do CTA de contato no header (os dois
  agora vivem dentro de um `.hd__actions`, para o `justify-content:space-between` do
  `.hd` seguir com 4 filhos) · mesmo botão no **menu mobile** (o header some abaixo de
  960px) · **`.btn--wa` "Reserve pelo WhatsApp"** ao lado de todo "Quero este roteiro"
  (hero + investimento, nas 5 páginas estáticas e no `roteiro-dynamic.js`) · ícone no
  **`.ft__social`** e telefone (`tel:`) no bloco Contato do rodapé · **`.cta__contact`**
  do WhatsApp abaixo do Instagram na página Contato · botões **"Reservar um roteiro" +
  "Falar no WhatsApp"** no fecho da Nossa História (o `historia.css` não tinha `.btn`,
  foi adicionado no mesmo porte do `roteiro.css`).
  **Botão flutuante:** era um envelope apontando pro formulário; agora é o WhatsApp
  (`--wa:#25D366`) em todas as páginas. **Passou a existir também na home** — lá o
  header esconde o botão no celular, então o flutuante é o único acesso; ele fica fora
  da `.stage` travada e não colide com o "Ver roteiro" (conferido a 390px).
  **Texto e ícone dos botões verdes são brancos, por decisão do cliente** (16/07), para
  casar com o botão Contato ao lado. Fica registrado que **branco sobre `#25D366` dá
  ~1.9:1** de contraste (o mínimo AA para texto normal é 4.5:1); é o mesmo par que o
  próprio WhatsApp usa, mas se um dia o contraste virar requisito, a saída é **escurecer
  o verde** e manter o branco, não voltar o texto para escuro.
  No menu mobile o branco precisa de `.sheet__panel .hd__wa{color:#fff}` explícito: o
  `.sheet__panel a` genérico (0,2,0) ganha do `.hd__wa` (0,1,0), então qualquer cor que
  se queira ali tem que vencer aquela regra.
  **Descrição dos dias (`.day__p`) agora é justificada** (`text-align:justify` +
  `hyphens:auto`, que depende do `lang="pt-BR"` que todas as páginas já têm).
- **Página de links da bio `/link` (16/07/2026):** destino do link único da bio do
  Instagram. Standalone (`link.html` + `assets/css/link.css` + `assets/js/link.js`),
  coluna de 420px no **papel morno da Nossa História** (contraste com a home). Fundo de
  **mapa-múndi em SVG inline** com rotas pontilhadas e aviões — **opacidade 7%, é textura,
  não ilustração**. O mapa é **dado cartográfico real** (Natural Earth 110m, domínio
  público), convertido de TopoJSON pelo `tools/mapa-mundi.py` e projetado na
  equiretangular do viewBox 1000x500 (`x=(lon+180)/360*1000`, `y=(90-lat)/180*500`) — a
  **mesma** das rotas, senão o avião pousa fora do continente. Desenhar continente à mão
  virava mancha; refazer o mapa = rodar o script (Antártida fora, e anel que cruza o
  antimeridiano vira polilinha aberta, senão o traço risca o mapa). As rotas são decoração
  fixa (o banco não tem coordenadas, então roteiro novo não ganha rota) e apontam para os
  destinos que a empresa vende. Os **aviões** são o `images/plane.svg` (num `<defs>` com 3
  `<use>`; nascem apontando para cima-e-direita, daí o `rotate(45)` que os alinha ao +x que
  o `rotate="auto"` prende na rota). **Opacidade é por camada, não no container**: a terra
  fica em 7% (é textura), rota e avião sobem para ~0,2 (são o acento) — no container tudo
  achatava em 7% e o avião sumia. Tem: selo do Google 5,0 → `https://www.google.com/maps?cid=10478700579601202326`
  · números da História (anos calculados ao vivo desde 1967 (59 em 2026), 3 gerações, +35
  países) · CTA "Reservar passeio" → `contato.html` · WhatsApp · **cards de roteiro do
  banco** (capa quadrada, dias, período, "Ver roteiro" via `poRoteiroHref`) · redes ·
  rodapé. **`noindex` e fora do `sitemap.xml`** — conteúdo fino e duplicado; indexar só
  criaria concorrência com a home e as páginas de roteiro. `.htaccess` faz o rewrite
  `/link`. UTM (`utm_source=instagram&utm_medium=bio&utm_campaign=link`, + `utm_content=<slug>`
  no card) vai **escrito na URL**, não injetado por JS, para rastrear mesmo sem JS; o
  `lead-form.js` já captura. **Sem banco = sem card**, e o resto da página segue de pé — a
  mesma regra da home, e nunca escrever roteiro à mão no HTML.
  **Logo:** esta página usa **`assets/images/logo-azul.png`**, e é a única que usa. O
  `logo.png` padrão é o **wordmark branco**, feito para as superfícies escuras do resto do
  site (header de vidro, rodapé preto); no papel claro daqui ele sumiria, sobrando só o
  pin. A versão azul veio de `images/logo pereira oliveira turismo azul.png`, que estava
  no repo fora do Git. **Regra: fundo claro pede o logo azul, fundo escuro pede o branco.**
  **Selo do Google:** as 5 estrelas são **visuais**; nada de `AggregateRating` no JSON-LD
  (avaliação que a própria empresa hospeda sobre si é violação de política e não gera
  estrela na busca). **Link do Google:** usar o formato `?cid=`; o botão "Compartilhar" da
  página de resultados gera `share.google/...`, que compartilha a **pesquisa**, não a
  ficha.
  **Logo:** esta página usa **`assets/images/logo-azul.png`** (362x108, ~23 KB), a versão
  de tinta para fundo claro; o `logo.png` padrão é o wordmark branco das superfícies
  escuras. Regra: fundo claro pede o azul, fundo escuro pede o branco.
  **Números iguais:** o contador dos anos vive num `<span>` dentro do `<b>`, então a regra
  do rótulo (`.lk__nums span`) o acertava e o número saía menor e cinza; a regra é
  `li > span`, que pega só o rótulo. **Verificação:** o Chrome `--headless` desta máquina
  **não desce abaixo de ~500px** (janela mínima do Windows), então screenshot a 390 sai
  cortado como falso positivo — validar mobile a 500px ou pelo Playwright MCP.
  Spec: `docs/superpowers/specs/2026-07-16-pagina-link-bio-design.md`.
- **`roteiro.php` (SEO fase 1, 16/07/2026):** a página de roteiro passou a existir também
  renderizada no servidor, em `/roteiros/<slug>` (`roteiro.php?slug=`), porte 1:1 de
  `assets/js/roteiro-dynamic.js` (que só montava a página no navegador e ficava
  `noindex`, então os 6 roteiros à venda não existiam na busca). `lib/po-data.php` lê o
  Supabase com cache em disco; `lib/po-view.php` monta o `<head>`/header/footer/chrome;
  `roteiro.php` monta o corpo (`po_roteiro_html`) e o JSON-LD `TouristTrip`
  (`po_roteiro_jsonld`, só emite `offers` com preço real, nunca inventado). Slug
  inexistente ou inativo devolve **404 de verdade** (`http_response_code(404)` + o
  `404.html`), não 200 com "não encontrado" (isso vira soft-404 indexado pelo Google).
  "Outros roteiros" saem prontos no HTML (`po_outros_roteiros`, busca no banco e pula o
  slug atual) em vez de esperar JavaScript, porque link interno é sinal de SEO.
  **Decisão registrada:** o `<video class="hero__vid">` do hero, que o JS só emitia
  depois de checar `matchMedia('prefers-reduced-motion: reduce')` no navegador, agora
  **sempre** sai no HTML (o servidor não sabe a preferência de quem pediu a página); quem
  pede menos animação passa a **baixar o vídeo capa (~1,3 MB) e não vê-lo**, escondido via
  CSS (`assets/css/roteiro.css`, regra `@media (prefers-reduced-motion: reduce)` em
  `.hero__vid`). Custo aceito em troca de a página existir para o Google.
- **Próximo:** página/seção de Contato geral (formulário de lead na home) · backend
  `enviar.php` + Supabase · painel de leads.
- **SEO fase 1 — DEPLOY COMPLETO E VERIFICADO NO AR (20/07/2026).** As 5 páginas
  estáticas de roteiro foram **aposentadas** (decisão da cliente: são passado) e o site
  passou a servir os roteiros **do banco, por PHP**. Publicado por FTP na ereHost e
  conferido em produção:
  - `/roteiros/<slug>` (via `roteiro.php`) e `/roteiros` (página mãe, `roteiros.php`)
    renderizam **no servidor**, indexáveis, com `robots index,follow`, canonical, OG,
    JSON-LD (`TouristTrip`+`Offer` no roteiro, `ItemList` na mãe). `sitemap.php` gera o
    sitemap **do banco** (roteiro novo no painel entra sozinho, sem deploy) e é servido
    em `/sitemap.xml` via rewrite. O `roteiro.html?slug=` `noindex` **não existe mais**.
  - **Slugs renomeados** (migration `2026-07-16-slug-estavel.sql`, rodada no Supabase):
    `turquia`, `chile-e-deserto-do-atacama`, `tesouros-asiaticos`, `escandinavia`
    (os 2 bons mantidos). **Regra permanente:** slug = identidade estável da viagem
    (sem data/tema/parada da edição); uma edição ativa por slug (índice único parcial
    `po_roteiros_slug_ativo_uniq`); edição nova **herda a URL e a autoridade** da
    anterior. O painel truncava slug no meio da palavra (`.slice(0,60)`); corrigido para
    limite de palavra. `PO_STATIC_ROTEIRO`/`STATIC_ROTEIRO` **removidos** (front + painel).
  - **301 do WordPress antigo:** ~20 URLs que eram **404 sem redirect** (a `/turquia`
    rankeava e jogava fora a autoridade) agora redirecionam para o roteiro/página certa;
    `www`→não-www; conferido 1 salto, sem laço. O `.htaccess` foi **fundido** com o
    bloco `/link` da outra sessão (nunca sobrescrever: FTP não faz merge).
  - **Copy de SEO:** títulos no padrão "Excursão <destino> <ano> · Viagem em grupo saindo
    de Florianópolis" (o público 60+ busca **"excursão"**, não "roteiro"); o diferencial
    que rankeia sem concorrência é **grupo + acompanhante brasileiro + saída de Floripa**,
    não o destino. `<h1>` da mãe = "Viagens em grupo com saída de Florianópolis".
  - **Cache:** `po-data.php` tem cache em disco de 10 min (`/tmp/po-cache`). Depois de
    editar roteiro/rodar migration, ele mascara a mudança por até 10 min. Para forçar,
    apagar os `*.json` de lá (script de uso único; não deixar no servidor).
  - **`prefers-reduced-motion` do hero virou CSS** (`.hero__vid{display:none}`), porque o
    servidor não sabe a preferência: quem pede menos animação baixa o vídeo e não o vê.
  - **Injeções corrigidas na branch:** JSON-LD fechava `<script>` (resolvido com
    `JSON_HEX_TAG`; a flag `JSON_UNESCAPED_SLASHES` era a causa) e `capa_url` escapava do
    atributo `style` (`po_e` vira `&#039;` mas o parser decodifica antes do CSS ler;
    resolvido com `po_css_url()`). Dado de roteiro vem do painel/importador IA: **sempre
    escapar** com `po_e`/`po_css_url`.
  - **Ainda pendente da cliente:** resubmeter o `sitemap.xml` no Search Console e pedir
    indexação de `/roteiros`; **reivindicar o Google Business Profile** (5,0 · 22
    avaliações, provavelmente **não reivindicado** — link "É proprietário desta empresa?";
    é possivelmente o maior retorno de tudo e decide "agência de viagem Florianópolis").
- **Slug repetido no painel (22/10/2026): CORRIGIDO E NO AR.** A cliente reimportou o
  "Vietnã completo e Tailândia com Paris" (já salvo oculto mais cedo) e o painel recusou
  com `duplicate key ... po_roteiros_slug_key`. A migration do slug estável criou o
  índice parcial `po_roteiros_slug_ativo_uniq`, mas **nunca derrubou o `UNIQUE (slug)`
  original**, então a regra "edição arquivada mantém o slug" nunca tinha valido. A
  migration `2026-10-22-slug-sem-unique-global.sql` (**rodada**) derruba a constraint.
  Quando o índice parcial recusar (dois roteiros **visíveis** no mesmo endereço), o painel
  agora diz qual roteiro ocupa o endereço (`rotSaveErro`, `app.js?v=12`). Reimportar o
  mesmo arquivo gera um segundo card oculto: é esperado, basta excluir o repetido.
- **Status da viagem + importar dentro da gaveta (22/10/2026): FEITO E NO AR.**
  - Coluna `po_roteiros.status_viagem` (`em_breve` | `em_viagem` | `esgotado` | null,
    check no banco; migration `2026-10-22-status-viagem.sql`, **rodada**). Separado de
    `ativo`: `ativo` decide se o roteiro existe no site; o status só informa a situação.
  - Vira tag colorida (amarelo / verde / vermelho, classe `st-tag--<chave>`) no card da
    home (canto superior direito), no hero da página do roteiro (acima do `<h1>`), nos
    cards de `/roteiros` e no card do painel. **A lista vive em três lugares que têm que
    andar juntos:** `PO_STATUS_VIAGEM` (`lib/po-view.php`), `poStatusTag`
    (`roteiros-shared.js`) e `STATUS_VIAGEM` (`painel/app.js`); `test-status-tag.mjs`
    confere PHP x JS. Valor fora da lista não emite tag nem classe.
  - **Ícones:** relógio (em breve), avião inclinado (em viagem), círculo cortado
    (esgotado). São SVG em `mask` no `.st-tag::before`, pintados com `currentColor`,
    então seguem a cor do texto e não exigem markup.
  - **REGRA: a tag aparece em TODO lugar que mostra roteiro** (pedido do cliente):
    home, `/roteiros`, hero e "Outros roteiros" da página do roteiro, carrossel da
    Nossa História, cards do `/link` e painel. O CSS é **um arquivo só**,
    `assets/css/status-tag.css`, carregado por todas essas páginas (antes era copiado
    por CSS e faltava onde ninguém copiou). Card novo de roteiro em qualquer lugar =
    chamar `po_status_tag()`/`poStatusTag()` + carregar o `status-tag.css` + posicionar
    o seletor lá; `test-status-tag.mjs` confere cada renderizador e cada página.
  - **O painel limpa o cache do site ao salvar/excluir roteiro** (`limpa-cache.php`,
    só com login; `po_cache_limpa()`). Antes o status levava até 10 min para aparecer
    em `/roteiros` e nas páginas dos roteiros.
  - **"Últimas vagas" (`ultimas_vagas`)** entrou depois (migration
    `2026-10-22-status-ultimas-vagas.sql`, **rodada**): laranja `#F07C1A` com texto
    escuro e ícone de chama; vira `LimitedAvailability` no JSON-LD. Ordem da lista =
    ciclo da viagem: em breve, últimas vagas, esgotado, em viagem. O teste exige a
    MESMA lista, na mesma ordem, em PHP, `roteiros-shared.js` e painel, e cor + ícone
    de cada uma no `status-tag.css` e no `painel.css`.
- **Card do carrossel da home é clicável (22/10/2026).** Imagem e título do card do
  centro abrem o roteiro (o título é `<a>` de verdade). A regra está em
  `slideClique()` (`main.js`, `test-home-slide.mjs`): **click até 400 ms depois de um
  arraste é ignorado**, senão arrastar abriria o roteiro (e antes fazia o carrossel
  voltar ao card de origem). **Card lateral NÃO recebe clique** e já não recebia antes:
  no 3D ele fica atrás do `.rail__track`, que leva o clique (`elementFromPoint` dá o
  trilho). Acesso aos laterais é por setas e arraste.
- **Trilha "Início > Roteiros > nome" removida (22/10/2026)**, a pedido do cliente.
  Só existia no hero do `roteiro.php`; o CSS `.hero__crumb` saiu junto e o teste da
  página trava a ausência. Os `BreadcrumbList` em JSON-LD de Contato e História
  (invisíveis) ficaram.
  - **Esgotado vira `SoldOut` no JSON-LD** (antes era `InStock` fixo).
  - **Cache:** a home lê o banco ao vivo; `/roteiros` e `/roteiros/<slug>` passam pelo
    cache de 10 min do `po-data.php`, então o status leva até 10 min para aparecer lá.
  - **O importador saiu da barra e mora na gaveta.** A IA só preenche campo **vazio**
    (`rotPreenche`, função pura, `test-rot-preenche.mjs`); dia a dia, valores e galeria
    são um bloco cada e só entram se o bloco estiver vazio. Galeria já com foto nem sobe
    as imagens do arquivo (ficariam órfãs no storage). Importar não abre gaveta nova.
- **Pré-visualização do roteiro pelo painel (22/10/2026): NO AR.** O "Ver" do painel
  abria `/roteiros/<slug>`, que só serve roteiro **ativo**, então todo roteiro oculto
  dava 404. Agora `rotVer()` (`painel/app.js`) posta `preview_id` + `sb_token` para a
  mesma URL; o `roteiro.php` confere o login (`po_auth_ok`) e lê **por id, com o token
  dela** (`po_fetch_roteiro_preview`), então quem libera o rascunho é a RLS, sem
  `service_role`. Leitura com token **nunca passa pelo cache em disco** (o cache é
  compartilhado e serviria o rascunho ao próximo anônimo). Resposta `noindex` +
  `no-store` + faixa "Pré-visualização do painel". Login inválido = o mesmo 404.
  Por id, não por slug: edições ocultas podem repetir o slug.
- **Bug que eu introduzi e corrigi no mesmo dia (22/10):** a emenda que pôs a tag de
  status no card de `/roteiros` colou `<img` no atributo (`<imgsrc=`) e **as fotos
  sumiram da página**. O teste olhava só a tag. Agora `test-roteiros-page.php` confere
  `<img src=` de cada card. Lição: ao emendar HTML em string, testar o elemento vizinho.
- **GEO (buscas com IA), 22/10/2026.** Auditoria no ar: nenhum robô de IA é bloqueado
  (GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, PerplexityBot, Google-Extended: 200);
  páginas de roteiro têm ~2.000 palavras sem JS (ótimo); **a home tem 126**.
  - **`/perguntas-frequentes` (`faq.php` + `assets/css/faq.css`): NO AR.** 11 perguntas
    em `<details>` nativo; o `FAQPage` do JSON-LD sai da **mesma lista** que o texto
    visível (`po_faq_itens()`, `test-faq.php` confere item a item). **Regra do conteúdo:
    só afirmar o que site e banco já publicam**; o que varia por roteiro (aéreo, seguro,
    acompanhante com número mínimo no Chile) manda para a página do roteiro. Rich result
    de FAQ o Google só mostra para gov/saúde desde 2023: a marcação é para IA. Link no
    rodapé de todas as páginas e no sitemap.
  - **`/llms.txt` (`llms.php`): NO AR**, gerado do banco como o sitemap (roteiro oculto
    nunca entra). Sem efeito comprovado em buscador grande; custo zero.
  - **Texto oculto na home: RECUSADO** (spam de "texto oculto" do Google, risco de ação
    manual no site inteiro). **Feito no lugar: painel "Sobre" (`#sobre` no `index.html`)**,
    aberto por um link pequeno, mas visível, no canto inferior esquerdo ("Sobre a
    Pereira Oliveira"). Abre por `:target`, então funciona sem JS; o `main.js` só põe
    Esc e foco. ~600 palavras escritas a partir de pesquisa de busca do nicho (viagem
    em grupo saindo de Florianópolis, excursão com coordenador brasileiro, melhor idade,
    viajar sem companhia, seguro na Europa): dado do MTur (84% dos 60+ preferem grupo)
    e Schengen (30 mil euros). `test-home-sobre.mjs` trava: link não pode ficar
    invisível (opacidade >= .5), painel abre por `:target`, **nada de preço/data de
    roteiro** ali. Título da home virou "Viagens em grupo saindo de Florianópolis ·
    Pereira Oliveira Turismo" (era o slogan, que ninguém busca).
    **Reescrito no mesmo dia para ~900 palavras** (cliente achou pouco): como funciona,
    acompanhante brasileiro, terceira idade/aposentados, viajar sem companhia, "vale a
    pena viajar em grupo", destinos, cidades de SC (Joinville, Blumenau, BC, Itajaí,
    Criciúma, São José, Palhoça), seguro/passaporte/visto, pagamento, reserva.
    **A lista de destinos só cita o que comprovadamente esteve nos roteiros** (banco +
    slugs do WordPress antigo nos 301): não inventar país.
  - **A HOME AGORA É SERVIDA POR `index.php` (22/10/2026).** Ele lê o `index.html` e
    troca o marcador `<!--PO:PROXIMAS-VIAGENS-->` (dentro do painel "Sobre") pela
    lista dos roteiros **visíveis** (`po_fetch_roteiros()`, cache de 10 min que o
    painel limpa ao salvar). `.htaccess`: `DirectoryIndex index.php index.html` (antes
    era o contrário, por medo do `index.php` do WordPress, que não existe mais) e
    `/index.html` reescrito para o `index.php`. **Editar a home continua sendo editar o
    `index.html`**; o PHP só injeta a lista. Banco fora: vira link para `/roteiros`.
    Escolhido no lugar de uma rotina semanal regravando o HTML: o FTP do deploy
    desfaria a regravação, e a lista ficaria até 7 dias velha. `test-home-index.php`.
  - **"Coordenador/acompanhante", NÃO "guia".** Guia de turismo é profissão
    regulamentada (Lei 8.623/93, Cadastur). O site só pode chamar o acompanhante de
    "guia brasileiro" se ele tiver registro; **perguntado ao cliente em 22/10, sem
    resposta ainda**. Guias locais: o idioma varia (Turquia português, Chile e Coreia
    espanhol), então nunca prometer "guia em português" de forma geral.
  - **Menu ganhou "FAQ"** (→ `/perguntas-frequentes`) em todas as páginas; o rodapé
    segue com "Perguntas frequentes". FAQ centralizado. O menu da 404 apontava
    "Roteiros" para `/index.html#inicio`; corrigido para `/roteiros`.
  - **Search Console (22/10/2026), URL por URL:** 9 roteiros do WordPress em 404
    ganharam 301 → `/roteiros`; `/india-nepal` e `/tesouros-asiaticos.html` apontavam
    para roteiros ocultos (404) e agora vão para `/roteiros`; restos do WordPress
    (`/feed`, `/author`, `/wp-includes`, `/wp-content`, `/wp-json`, `xmlrpc`,
    `wp-login`) respondem **410**. `test-htaccess-redirects.php` aplica as regex e
    garante que nenhuma URL do site atual cai nelas. **Chile e Tesouros do Oriente
    estavam em "Detectada, não indexada" (nunca rastreados)**: pedir indexação manual.
  - **Pendências:** Bing Webmaster (cliente importando do Search Console); ficha da
    empresa no JSON-LD sem CEP, coordenadas, horário, e-mail, fundador e `sameAs` além do
    Instagram (aguardando dados); Google Business Profile ainda sem dono; Cadastur.
  - **Achado, não corrigido:** o select "Roteiro de interesse" do `contato.html` ainda
    lista os 5 roteiros aposentados (Mercados de Natal, Grécia etc.).
- **PROVA SOCIAL: avaliações do Google + Instagram (22/10/2026): NO AR.**
  - Tabelas `po_avaliacoes` e `po_instagram` (migration `2026-10-22-avaliacoes-instagram.sql`,
    **rodada**; RLS igual ao `po_roteiros`). Aba **"Prova social"** no painel
    (`painel/vitrine.js`). Montado no servidor por `lib/po-social.php`:
    `nossa-historia.php` (lê o `nossa-historia.html` e troca `<!--PO:AVALIACOES-->` e
    `<!--PO:INSTAGRAM-->`; `/nossa-historia.html` é reescrito para ele) e `index.php`
    (`<!--PO:AVALIACOES-SOBRE-->`, 3 avaliações + selo no painel Sobre).
  - **Avaliações:** as 12 foram lidas do perfil do Google pelo navegador e gravadas no
    banco (nota 5,0, 27 avaliações, todas 5 estrelas em 22/10). **Nome publicado =
    primeiro nome + inicial (LGPD)**, garantido por `poNomeCurto` no ponto de gravação.
    **Texto fiel ao Google**, sem corrigir ortografia (só o fim truncado com "…" foi
    cortado). **A avaliação do Fabiano (desenvolvedor) fica de fora**: prova social
    de quem fez o site é enganosa. **Sem `AggregateRating`/microdata** (teste trava).
    Link do perfil: `?cid=10478700579601202326`.
  - **Instagram = VÍDEOS enviados pelo painel (padrão Casa Angelina).** A 1ª versão
    (colar o link e buscar a capa pelo `og:image`) foi **recusada pelo cliente** no
    mesmo dia e removida (`insta-capa.php`, `lib/po-insta.php`, apagados do servidor).
    Agora: a cliente **sobe o reels**; o painel tira um quadro como capa (canvas → jpg
    no storage do projeto via `uploadImg`), comprime com o `POVideo` dos roteiros e
    envia ao `upload-video.php` com **tipo `feed`** e "slug" = id do item `ig-<8hex>`
    (arquivo `/videos/ig-<id>-feed-<hash>.mp4`, na ereHost, nunca no Supabase). Id por
    item = excluir/trocar um nunca apaga outro; `poIdDoVideo` só reconhece esse
    formato, então a exclusão do feed nunca alcança vídeo de roteiro (testado).
    Colunas `video_url`, `poster_url`, `url` (link do post, **opcional**: sem ele o
    "Ver no Instagram" vai ao perfil), ordem pelas setas; o site mostra os 12 primeiros.
    **A grade não tem nenhum `<video>`** (teste trava): só capas; `assets/js/insta-feed.js`
    toca a prévia muda no hover (desktop) e abre o visualizador com som no clique.
    Medido: **0 bytes de vídeo antes da interação**. Sem JS, cada capa é link para o
    post/perfil. Carrossel horizontal 9:16 com setas (mesmo estilo do de roteiros).
    **Os 9 vídeos iniciais** vieram do Snapinsta pelo Fabiano, comprimidos aqui com
    ffmpeg (1,2 Mbps, áudio copiado). O 10º era o mesmo reels da Índia repetido em
    loop (76s = 2×38s) e ficou de fora. `video-encode.js` passou a ter `?v=` e entrou
    no `assets-lock.json`. **Armadilha:** `md5sum` com caminho Windows prefixa `\` no
    hash; usar `md5sum < arquivo`.
  - **Do perfil do Google também saíram:** CEP **88015-601**, coordenadas
    -27.5887033,-48.5565705 e horário (abre 08:00). Ainda não foram para o JSON-LD.
- **Painel: "Prova social" virou DUAS abas (23/10/2026): "Avaliações" e "Instagram"**
  (`data-view` `avaliacoes` e `instagram`, mesmo `painel/vitrine.js` e mesmo
  `poCarregaVitrine`). **Instagram = só envio de vídeo**: o campo de link do post saiu
  (o "Ver no Instagram" do site vai ao perfil; `url` fica null). Compressão automática
  no envio (POVideo, perfil do reels); sem WebCodecs, avisa e manda o original.
- **URLs sem `.html` (22/10/2026): NO AR.** `/nossa-historia`, `/contato`,
  `/politica-de-privacidade`, `/link`, `/`. O `.htaccess` dá **301 do `.html` para o
  limpo** olhando `%{THE_REQUEST}` (o que o navegador pediu), o que impede loop com o
  rewrite interno de volta para o arquivo; barra no fim também vira 301 (rewrite com
  barra quebraria os caminhos relativos `assets/...`). **Havia o redirect contrário**
  (`/nossa-historia` → `.html`, `/contato` → `.html`), removido; `/sobre-nos` agora vai
  para `/nossa-historia`. Todos os links internos, canonical, og:url, JSON-LD, sitemap
  e `llms.txt` usam o limpo (`test-urls-limpas.php`). Medido no ar: 1 salto, UTM
  preservado. **Os arquivos continuam `.html` no disco**; só o endereço mudou.
- **1967 da Nossa História (22/10/2026):** o número recorta agora a foto do **grupo
  Ilhatur na Disney** (`turismo2.jpg`, 1440x600, camisetas "30 anos, 1997"), no lugar
  da foto do fundador entre folhagens; Rubik **900** (peso adicionado ao link do
  Google Fonts da página) e `letter-spacing:-.055em`. O cliente escolheu a **primeira
  versão** testada (celular a 30vw); versões que preenchiam mais a largura foram
  recusadas. O `<figure>` mantém a margem padrão do navegador nessa versão.
- **Selo do Cadastur (23/10/2026): NO AR.** Certificado de **Agência de Turismo** do
  Ministério do Turismo (CNPJ, válido de 25/03/2025 a 25/03/2027). Logo **extraído do
  próprio PDF** (desmistura do fundo azul): `assets/images/cadastur.png`, **branco**, só
  sobre fundo escuro (rodapé) ou sobre o cartão azul `.cad-selo` (Contato, FAQ). Rodapé de
  todas as páginas (`po_footer()` + cópias em `contato.html`, `nossa-historia.html`,
  `politica-de-privacidade.html`), selo no Contato e no FAQ, e uma pergunta nova no FAQ
  ("é uma agência regularizada?", entra no `FAQPage`). CSS único `assets/css/cadastur.css`.
  Link = a consulta pública do **QR code do certificado**
  (`PO_CADASTUR_URL`). **A validade NÃO vai para o site** (data vencida publicada é pior
  que nenhuma; `test-cadastur.php` trava). **Renovar até 25/03/2027.**
  **O Cadastur é da EMPRESA:** não libera chamar o acompanhante de "guia", que exige
  Cadastur de pessoa física, como guia de turismo.
- **Fase 2 (planejada):** avaliações do Google no site (mãe, roteiro, História), cadastro
  manual pelo painel (permite filtrar negativa). **Sem `AggregateRating`** — a diretriz do
  Google proíbe estrela de review que a própria empresa controla; é violação com risco de
  ação manual. Avaliação no site é **conversão, não SEO**. Nota real **5,0** pode ser
  publicada; usar `<blockquote>` semântico.

## Automação de WhatsApp + funil automático (11/09/2026)

Projeto novo, vendido por **R$ 2.850 (3x) ou R$ 2.300 (2x)**, sem mensalidade. Proposta em
`propostas.freelainhome.com.br/proposal-2w4UybS27p5Sotv6sc7hKoVc/`.
Spec: `docs/superpowers/specs/2026-09-11-automacao-whatsapp-crm-design.md`.

- **Arquitetura:** Cloud API oficial da Meta em **modo de convivência** (a cliente segue
  atendendo pelo app do celular; o mesmo número roda na API em paralelo). Motor próprio em
  PHP no cPanel, **sem BSP e sem IA**. Descartados n8n (exige VPS, o cPanel não roda Node) e
  ManyChat/BotConversa (mensalidade + ainda exigiriam a ponte com o Supabase).
- **Custo:** lead vindo de anúncio Click-to-WhatsApp abre janela grátis de 72h; mensagem que
  ela digita no app **nunca** é cobrada. O único custo real é a **transmissão** (~R$ 0,31 por
  destinatário), porque a coexistência **desativa a lista de transmissão do app**.
- **PLANO 1 DE 3 — MOTOR DA CONVERSA: FEITO E MERGEADO** (`main`, merge `14304be`).
  8 tarefas em TDD, 13 arquivos de teste, revisão por tarefa + revisão final de branch.
  Arquivos: `whatsapp.php` (webhook), `wa-cron.php`, `lib/wa-{config,db,send,fone,roteiro,
  webhook,motor,timeout}.php`, migrations `2026-09-11-whatsapp-motor.sql` e
  `2026-09-11-lembrete-menu.sql` (**as duas já rodadas no Supabase**).
- **NO AR desde 12/09/2026, porém INERTE.** Os 10 arquivos do motor estão publicados na
  ereHost, mas o `config.local.php` do servidor **ainda não tem as chaves da Meta** — e com
  `WA_APP_SECRET`, `WA_VERIFY_TOKEN` e `WA_CRON_KEY` vazios os dois endpoints **recusam
  tudo** (segredo vazio nunca autoriza, por decisão de segurança). Conferido em produção:
  `whatsapp.php` devolve 403 no GET sem token, no `hub_verify_token` chutado e no POST sem
  assinatura; `wa-cron.php` devolve 403 sem chave e com chave chutada; os `lib/wa-*.php`
  servem corpo vazio. **Nenhum cron foi cadastrado no cPanel** — cadastrar só junto com as
  chaves, senão ele roda de hora em hora sem ter o que varrer.
- **Regras permanentes deste subsistema:**
  - **O eco (`smb_message_echoes`) silencia o robô para sempre naquele contato**, inclusive
    quando o eco é atalho ou PDF. Robô e humana falando por cima uma da outra é o pior modo
    de falha do sistema.
  - **Estado só avança se o envio saiu** (`ok=true`, que garante `wamid`). Senão o lead fica
    "aguardando resposta" de mensagem que nunca chegou e o cron o encerra.
  - **Idempotência por `wamid`**, gravando antes de processar; `duplicado` pula, `falha`
    processa assim mesmo (perder mensagem de cliente é pior que duplicar).
  - **Só a pergunta da data desqualifica.** Quem tem data e nunca viajou em grupo é o
    cliente-alvo, não um descarte. Incerteza ("não sei ainda") devolve `null` e não mexe no
    funil.
  - **Segredo vazio ou com menos de 16 caracteres nunca autoriza** (`hash_equals('','')` é
    `true`; foi buraco real no webhook e no cron).
  - **`po_config()` não expõe segredo** — é carregada no render público das páginas de
    roteiro. Segredo vem de `wa_config()`, em `lib/wa-config.php`.
  - Status do funil: `novo` (contato feito) → `atendimento` (qualificado) → `negociacao`
    (proposta) → `venda`. `venda`/`venda_at` intocados, então ROAS e ciclo seguem valendo.
- **Pendências conhecidas:** `docs/superpowers/reviews/2026-09-11-wa-motor-pendencias.md`.
  As duas primeiras bloqueiam o go-live.
- **PLANO 2 DE 3 — PAINEL DO FUNIL: FEITO E MERGEADO** (`main`, merge `e7145ed`).
  6 tarefas em TDD, a suíte foi de 13 para **19 arquivos** de teste (o runner passou a
  rodar também os `test-*.mjs`, que existiam e nunca rodavam). Arquivos novos:
  `painel/{clientes,funil,conversa}.js`. **NO AR desde 12/09/2026** (ver Deploy abaixo).
  - **Aba Clientes:** lista **pessoas**, não interesses avulsos. A ficha agrega por
    telefone (spec 7.1), sem tabela nova. O KPI "já viajaram" existe porque é a lista
    que a transmissão do plano 3 vai querer.
  - **Aba Funil:** kanban de 5 colunas. Arrastar no desktop, menu de etapas no celular
    (HTML puro não tem arrastar por toque e o projeto não carrega biblioteca de front).
  - **Conversa** do WhatsApp numa aba dentro da gaveta do lead.
  - **Regras permanentes deste subsistema:**
    - **`semresposta` NÃO é legado.** É o `DEFAULT` de `po_leads.status`, então todo lead
      do formulário do site nasce assim. Cai em "Contato feito" junto com os do WhatsApp.
    - **Cada tela tem seu recorte de filtro:** o Funil ignora o filtro de status (as
      colunas *são* os status) e a aba Clientes ignora o de mês (base de clientes não é
      recorte mensal). A aba Leads segue como sempre foi.
    - **Somatório de venda filtra por `status === 'venda'`**, nos relatórios e na ficha.
      Sem isso, tirar um card de "Contrato assinado" deixava o valor inflando o
      faturamento e o ROAS para sempre, em silêncio.
    - **A gaveta só força `status='venda'` quando o valor acabou de mudar.** Antes,
      salvar uma nota recarimbava `venda_at` com a data de hoje e apagava a data real do
      fechamento, que alimenta o ciclo de venda.
    - **A consulta da conversa filtra por `wa_id` e isso é travado por teste.** O filtro
      já sumiu uma vez num commit que prometia outra coisa, e a tela passou a mostrar as
      mensagens de todos os contatos. Ver as pendências.
  - **Pendências:** `docs/superpowers/reviews/2026-09-11-painel-funil-pendencias.md`.
    A primeira (duas linhas de teste) fecha o gatilho do vazamento acima.
- **DEPLOY (12/09/2026): FEITO.** 16 arquivos por FTP, conferidos byte a byte contra o
  local e por HTTPS: `painel/{index.html,app.js,painel.css,clientes,funil,conversa}.js`,
  `lib/wa-{config,db,fone,send,roteiro,webhook,motor,timeout}.php`, `whatsapp.php` e
  `wa-cron.php`. `config.local.php` **não** foi tocado. O site público segue de pé
  (home, `/roteiros`, `/roteiros/turquia`, `/link`, `/contato.html` todos 200).
  - **Cache-buster obrigatório no painel.** O `.htaccess` cacheia JS/CSS por 1 mês e o
    `painel/index.html` não tinha versão nenhuma nas tags: sem o `?v=` a cliente seguiria
    com o `app.js` e o `painel.css` de julho. Hoje está `painel.css?v=2`, `app.js?v=2`,
    `{clientes,funil,conversa}.js?v=1`. **Toda mexida nesses arquivos exige subir o número.**
  - **Ordem do upload importa:** os JS novos primeiro, o `index.html` por último. Ao
    contrário, existe uma janela em que a página já pede arquivos que ainda dão 404.
- **PLANO 3 DE 3 — IMPORTADOR E AUDITORIA DE FUSÃO: FEITO E REVISADO** (branch
  `plano3-importador`, 24 commits, **ainda não mergeada nem empurrada**). 9 tarefas em TDD,
  a suíte foi de 19 para **31 arquivos**. Arquivos novos: `lib/wa-{import,vcard,import-carga}.php`,
  `lib/po-auth.php`, `contatos-importar.php`, `painel/{fone,importar-contatos}.js`,
  `scripts/importa-crm.php`, migrations `2026-09-12-ficha-cliente.sql` e
  `2026-09-12-pos-carga-crm.sql` (**as duas já rodadas**).
  - **A base do CRM antigo já está carregada:** 775 fichas (de 778, 3 eram a própria
    agência repetida), com 423 CPFs e 289 passaportes. `po_leads` foi de 11 para **786**.
  - **O número que decide o plano 4:** dessas 775, só **22 têm celular**. 138 têm só fixo
    e **615 não têm telefone nenhum**. A base do CRM é ficha de cliente, **não lista de
    disparo** — quem vai encher a transmissão são as duas agendas de celular.
  - **Regras permanentes deste subsistema:**
    - **As três regras do Armando (dono), que são critério de aceitação:** (1) o registro
      com histórico é o dono e nunca é sobrescrito; (2) a fusão **só soma, nunca zera**;
      (3) **nunca duplicar**.
    - **Identidade por camadas, a primeira que bate vence:** CPF → celular E.164 →
      nome + data de nascimento. **Fusão automática só por CPF ou celular**; nome+nascimento
      apenas **sugere** (vira `revisar`).
    - **Fixo nunca casa identidade.** Há fixo de empresa repetido em 3 fichas; se casasse,
      três clientes virariam um.
    - **`WA_IMPORT_CAMPOS_PREENCHIVEIS` é a trava estrutural da regra 1.** Se `status`,
      `venda`, `venda_at`, `notas` ou `qualif_*` entrarem em `preenche`, uma importação de
      agenda apaga o funil e o faturamento. A escrita leva **exatamente** as chaves de
      `preenche`, nada mais.
    - **Da agenda, só entra quem tem o marcador "PO"** no nome. O regex precisa do
      modificador `/u`: sem ele, `PO` casa dentro de `Poá`/`Poços` e come o nome.
    - **Leitura de banco tem que distinguir erro de vazio** (`wa_db_select_estrito`). Com
      `wa_db_select`, um Supabase fora do ar faz a base ler como vazia e **todo contato do
      arquivo entra como novo**, duplicando tudo com a tela dizendo sucesso.
    - **Revogar privilégio por COLUNA não restringe nada no Supabase** — os grants são no
      nível da TABELA e quem restringe é a **RLS**. Foi assim que se fechou o buraco de
      `anon` poder plantar contato já `revisado=true`.
    - **Nunca usar dado real de cliente em fixture de teste.** Aconteceu duas vezes nesta
      branch (CPF válido e ID do CRM); o repositório é **público**.
  - **Pendências que bloqueiam o uso real do importador** (viraram o plano 3.1): não existe
    **nenhuma** UI de `revisado`/`cliente` no painel, então contato de agenda entra
    `revisado=false` e **não há caminho para virar `true`**; o preview calcula `preenche` e
    nunca o mostra; as 775 entraram no denominador dos relatórios do mês sem filtro; e
    reaplicar o mesmo arquivo duplica as fichas sem CPF nem celular.
- **PLANO 3.1 — REVISÃO, PREVIEW E RELATÓRIOS: FEITO, MERGEADO E PUBLICADO.** 5 tarefas em
  TDD; a suíte foi de 31 para **33 arquivos**. Novos: `painel/revisao.js`, migrations
  `2026-09-12-import-lotes.sql` e `2026-09-12-import-lotes-estado.sql` (**as duas rodadas**).
  - **Aba Revisão:** a fila de contatos importados, com ação em massa. Sem ela não existia
    **nenhum** caminho para um contato virar `revisado=true`, e a importação de agenda era
    um beco sem saída.
  - **Regras permanentes deste subsistema:**
    - **"Marcar todos" seleciona só os pendentes**, mesmo com "mostrar já revisados" ligado.
      Sem isso, um clique em "Não é cliente" tirava os 775 clientes das campanhas de uma vez.
    - **Ação em massa vai em lotes de 100.** `.in('id', ids)` com ~180 ids já estoura o
      buffer de 8 KB do gateway (414). A spec 9.5 pede "lista em lotes" por esse motivo.
    - **O lote de importação é RESERVADO antes da escrita** (o `unique` em `hash` é o lock),
      com `concluido_at` marcando o fim. Registrar só no fim deixava passar o retry disparado
      enquanto a primeira requisição ainda rodava — que é justamente o que o timeout produz.
      Linha incompleta e mais velha que 10 min é órfã e libera nova tentativa.
    - **`wa_id` está na whitelist da fusão.** Sem isso, uma ficha existente com telefone e
      `wa_id` nulo fundia sem ganhar o `wa_id`, e o motor criava um lead novo na primeira
      mensagem. São 11 fichas nessa situação hoje.
    - **O KPI da aba Leads ignora a base importada; a TABELA mostra tudo.** A tabela é o que
      permite achar a ficha de um cliente antigo; o KPI é o número que ela lê primeiro.
- **FAXINA + TELA DE TEXTOS (13/09): FEITA, MERGEADA E NO AR.** 5 tarefas; a suíte foi de
  33 para **35 arquivos**. Novo: `painel/textos.js`, `lib/po-fone-lead.php`.
  - **`wa_e164` aceita os formatos que export de agenda produz** (`0048…`, `048 …`), que
    antes viravam `null` e faziam o contato entrar **sem telefone**. Medido sobre 96 mil
    entradas: **zero telefones que funcionavam pararam de funcionar**.
  - **Regras permanentes deste subsistema:**
    - **O `wamid` de um evento `status` É o da mensagem original**, e `po_wa_mensagens.wamid`
      é `unique`. Por isso status **não** passa pela idempotência de `po_wa_mensagens`: eles
      competiriam pela mesma linha e o eco viraria `duplicado`, fazendo **o robô não se
      calar**. A idempotência de entrega é do plano 4, em `po_wa_envios`.
    - **Estrangeiro discado por `00` pode virar celular brasileiro plausível.** A regra não é
      uma lista de países: é **todo DDI de dois dígitos que também é DDD válido**. Cuba,
      Espanha, Peru e Coreia estão no catálogo de roteiros da casa. Conferir a lista
      importada antes do primeiro disparo pago.
    - **A ordem das perguntas é contrato:** `wa_respostas_numeradas` atribui sempre
      `1 → data`, `2 → grupo`. Texto com as perguntas trocadas transforma o cliente-alvo em
      lead perdido. A tela de textos valida isso.
    - **Limite da Cloud API:** 1024 caracteres para legenda de documento e corpo de lista,
      4096 para texto. `wa_send_text` e `wa_send_document` **não truncam** — acima disso a
      Meta devolve 400 e o cliente não recebe nada, em silêncio.
    - **Trava tem que ser no PONTO DE CHAMADA, não só na função pura.** Foi assim que o
      filtro `wa_id` da conversa sumiu uma vez, e assim que a Task 4 passou verde reintroduzindo
      o próprio bug.
  - **A tela de Textos** deixa a cliente escrever as 7 mensagens do robô sem SQL. São elas
    que viram os **templates submetidos à Meta**. A linha `saudacao` continua no banco e o
    motor **nunca a lê** (resíduo do seed, decisão de não apagar).
- **PLANO 4 DE 4 — TRANSMISSÃO: FEITO, MERGEADO E NO AR, PORÉM INERTE (14/09).**
  8 tarefas em TDD; a suíte foi de 33 para **42 arquivos**. Novos: `campanha.php`,
  `lib/wa-camp.php`, `lib/wa-camp-fila.php`, `lib/wa-camp-recibo.php`,
  `painel/campanhas.js`, migration `2026-09-14-transmissao.sql` (**já rodada**).
  Pendências e as 24 decisões da execução:
  `docs/superpowers/reviews/2026-09-14-transmissao-pendencias.md`.
  - **Está no ar e não pode disparar.** `WA_PHONE_ID` está vazio (o número só ganha
    id depois de conectado em convivência) e **o cron não foi cadastrado no cPanel**.
    O `campanha.php` **recusa criar e drenar** enquanto o número não estiver conectado:
    sem ele todo envio falharia, e `falha` é **terminal**, então uma campanha criada
    agora queimaria a base sem possibilidade de reenvio.
  - **Regras permanentes deste subsistema:**
    - **O cadeado da campanha é por FICHA e por NÚMERO.** A Meta cobra por número e a
      base tem ficha repetida da mesma pessoa (CRM antigo mais agenda). Só o índice
      por ficha deixava o mesmo telefone ser cobrado duas vezes.
    - **Quem pede SAIR é excluído por NÚMERO, não por ficha.** `wa_lead()` acha só por
      `wa_id` e as fichas importadas não têm esse campo, então o SAIR criava ficha nova
      enquanto a antiga continuava recebendo — com a tela dizendo que não.
    - **Reserve antes de enviar, e tome posse antes de chamar a Meta.** São duas travas
      diferentes: a primeira impede duplicar a LINHA, a segunda impede duplicar o ENVIO.
      A posse é um PATCH que casa `status=eq.reservado`; quem escreve primeiro leva.
    - **Linha em `enviando` conta como pendente.** Contar só `reservado` fazia a campanha
      ser concluída com gente sem receber, e a recuperação de órfãs só roda enquanto
      alguém drena.
    - **`falha` é terminal e fica no TOPO da escada de status.** Sem posto, caía no
      degrau zero e um recibo reentregue depois de uma falha ressuscitava o envio.
    - **Contador de entrega não vira coluna.** `enviados`/`entregues`/`lidos`/`falhas`
      são contados de `po_wa_envios` na hora de mostrar. Contador copiado desanda no
      primeiro webhook fora de ordem.
    - **Trava no PONTO DE CHAMADA.** Vale para o `select=` do `campanha.php`, a fiação
      do `wa-cron.php` e a idempotência do webhook. Três defeitos deste plano foram
      exatamente isso: a função pura travada e o chamador livre.
    - **Teste que fabrica resposta que o servidor não manda não é teste.** Um dublê
      inventava um campo e metade de uma guarda estava morta com a suíte verde.
    - **`WA_CAMP_TETO_DIARIO` está em 250**, que é o piso da Meta para número novo.
      Subir exige conferir o tier real no painel dela, não editar a constante.
  - **Perdeu por DATA entra na transmissão (23/10/2026, pedido do cliente).**
    `wa_camp_perdeu_data()` = `status='perdido'` + `qualif_data=false` (o que o robô
    grava quando a data não serve). Entra **sem passar pela Revisão** (o lead veio
    da própria pessoa, não de agenda); SAIR, fixo e "Não é cliente" marcado na
    Revisão continuam valendo. `#perdeu` manual NÃO conta (não diz o motivo).
    Para os perdidos à mão, a gaveta do lead tem a caixa **"Perdeu só pela data"**
    (só aparece com status Perdido) que grava a **mesma coluna**. O resumo da
    transmissão diz quantos entraram por isso. Em 23/10: 13 perdidos, 0 marcados.
  - **Antes do primeiro disparo pago:** ensaio com um destinatário; conferir que o
    template aprovado tem **exatamente uma variável** (`{{1}}` = nome), senão a campanha
    inteira vira falha terminal; conferir o tier do número; e conferir a lista contra
    estrangeiro discado com `00`.
- **CONEXAO EM CONVIVENCIA: a pagina existe e esta publicada (07/10/2026).**
  Novos: `conectar-numero.php`, `lib/wa-es.php`, `tests/test-wa-es.php`
  (suite de 42 para **43** arquivos). Ainda **nao conectado**: falta a Lais
  com o celular na mao.
  - **A convivencia nao tem tela no WhatsApp Manager.** O unico caminho
    documentado pela Meta e o **Embedded Signup**, um popup que so abre a
    partir de uma pagina **nossa**, com o SDK do Facebook, em dominio
    cadastrado no app. O caminho "Adicionar numero de telefone" do Manager e
    o fluxo normal, que **tira o numero do celular** e nao se desfaz.
  - **A diferenca entre convivencia e migracao e um parametro:**
    `extras.featureType = 'whatsapp_business_app_onboarding'`. Perder essa
    palavra **nao da erro em tela**: abre o outro fluxo. Por isso ela mora em
    `wa_es_extras()`, no PHP, e o teste confere o **HTML servido**, nao so a
    funcao pura. O valor antigo `coexistence` foi invalidado em 29/05/2025.
  - **Construida na v4.** A Meta desliga o Embedded Signup v2 e v3 em
    **15/10/2026**. Na v4 quem decide o fluxo e a **configuracao do Login do
    Facebook para Empresas**, e `sessionInfoVersion` **nao vai mais** no
    extras.
  - **O app precisa ser PROVEDOR DE TECNOLOGIA antes de existir configuracao
    de convivencia.** Conferido no console em 08/10/2026: o assistente de
    configuracao do Login do Facebook para Empresas oferece **so a variacao
    "Geral"**, e a tela de ativos nao lista "contas do WhatsApp". Sem o ativo
    do WhatsApp nao ha Embedded Signup, e sem Embedded Signup nao ha
    convivencia. A leitura anterior aqui (de que revisao de app nao seria
    exigida por serem nossos proprios ativos) vale para o uso comum da Cloud
    API, **nao** para o Embedded Signup. O cadastro fica em Casos de uso >
    WhatsApp > Personalizar > integracao de provedor de tecnologia, e pede
    verificacao de negocio (ja feita) mais revisao de app com acesso avancado
    a `whatsapp_business_messaging` e `whatsapp_business_management`, com dois
    videos demonstrando envio e criacao de template.
  - **O `phone_number_id` chega pelo evento `WA_EMBEDDED_SIGNUP`**, no
    `window.addEventListener('message')`, **nao** no retorno do `FB.login`.
    Sem esse ouvinte o fluxo conecta e o numero que o sistema precisa morre
    junto com a janela.
  - A pagina fica atras de `WA_ES_KEY` (piso de 16 caracteres) e **nao
    imprime uma linha de html antes de conferir a chave** - senao contaria a
    estranhos em que pe esta a instalacao. `WA_ES_APP_ID` e `WA_ES_CONFIG_ID`
    tambem vivem no `config.local.php`, por comodidade de deploy; segredo
    de verdade ali e so a `WA_ES_KEY`.
  - **Apagar `conectar-numero.php` do servidor depois de conectar.** A
    convivencia e uma vez so.
  - **Sincronizacao de contatos e de historico: UMA vez cada, e a janela e de
    24 horas** depois do fluxo. Perdida, so desconectando e refazendo tudo.
  - **O que a convivencia tira do celular dela para sempre:** a lista de
    transmissao do app (que e o motivo de existir o plano 4), as mensagens
    temporarias nas conversas individuais, e os dispositivos vinculados
    Windows/WearOS. Grupos, chamadas, localizacao ao vivo e "ver uma vez"
    continuam no app, mas o robo **nao os enxerga**. Vazao fixa em 20 msg/s.
  - **Depois de conectar, o usuario de sistema precisa ganhar acesso a nova
    conta do WhatsApp** nas configuracoes do portfolio, senao o `WA_TOKEN`
    que ja esta no servidor nao alcanca o numero.
- **`WA_GRAPH` SUBIU PARA `v26.0` (08/10/2026), e a validade virou TESTE.**
  Antes estava em `v21.0`, que expira em 21/01/2027. Versao expirada da Graph
  **nao devolve erro**: a Meta redireciona a chamada em silencio e segue
  respondendo, entao o motor pode ler um formato diferente, dar o envio como
  feito e avancar o estado da conversa sem nada ter saido.
  - **O despertador agora e `tests/test-wa-graph.php`.** `WA_GRAPH_VALIDADE`
    (em `lib/wa-send.php`) guarda a data de expiracao de cada versao, e o
    teste fica **vermelho 90 dias antes** do vencimento da versao pinada.
    Versao fora do catalogo tambem e vermelho, que e o caso de alguem subir o
    numero e esquecer de trazer a data nova. Rodada de mutacao: 6 de 6 mortas.
    Suite de 46 para **47** arquivos.
  - **A versao e lida do proprio `WA_GRAPH`** por regex ancorada em `/$`, que
    e o que trava a **barra final**: sem ela o id do numero cola na versao
    (`.../v26.0123456/messages`) e a Meta recusa.
  - **v26.0 foi a mais nova medida no proprio endpoint** em 08/10/2026 (a
    v27.0 ainda nao existe) e a Meta ainda nao publicou expiracao para ela.
    Datas das outras: v22 20/05/2027 · v23 08/10/2027 · v24 18/02/2028 ·
    v25 29/07/2028.
  - **Conferido contra a conta de verdade, nao contra o changelog:** o GET
    `message_templates` devolve `data[]` com `name`/`status`/`language`/
    `category`/`components`/`id` **identicos** na v21 e na v26 (7 modelos), e
    o POST `/messages` devolve o mesmo envelope `error.message` nas duas (a
    sonda manda corpo vazio, que a Meta recusa na validacao, entao **nada e
    entregue a ninguem**). O envelope de SUCESSO (`messages[0].id`) nao tem
    como ser conferido sem entregar mensagem: fica para o ensaio com um
    destinatario, que ja e passo obrigatorio antes do primeiro disparo.
  - **O SDK do navegador em `conectar-numero.php` e um dial SEPARADO** e
    segue em `v25.0` (expira 29/07/2028). Nao foi mexido de proposito: a
    convivencia e uma vez so e acontece em dias, e mudar a versao do dialogo
    de login as vesperas nao compra nada.
  - **A versao do WEBHOOK e um terceiro dial**, que mora no console da Meta
    (Webhooks do app), nao no `WA_GRAPH`. O payload que `lib/wa-webhook.php`
    le (`entry[].changes[].value.messages[]` e `.statuses[]`) obedece a ela.
    Para v24.0+ a Meta parou de mandar o objeto `conversation` nos status
    fora de janela de entrada gratuita - **o codigo nao le `conversation` nem
    `pricing`**, entao nao quebra, mas conferir a versao escolhida la quando
    o webhook for ligado.
  - **`wa_tpl_lista` pede `limit=50` e NAO pagina.** A conta tem 7 modelos
    hoje; passando de 50, um modelo da segunda pagina seria lido como
    inexistente e o `campanha.php` recusaria criar a campanha (502/400, nunca
    envio errado). Falha segura, mas e divida.

- **ABA MODELOS + POLITICA DE PRIVACIDADE (08/10/2026).** Novos:
  `painel/modelos.js`, `templates.php`, `lib/wa-template.php`,
  `politica-de-privacidade.html`. Suite de 43 para **46** arquivos. No ar.
  - **Nasceram da analise de app da Meta**, que exige URL de politica de
    privacidade e um video da **criacao de um modelo de mensagem**. O painel
    nao criava template: a cliente escrevia na aba "Textos do robo" e alguem
    copiava para o WhatsApp Manager na mao.
  - **As regras de template da Meta agora sao codigo** (`wa_tpl_problemas`).
    A conferencia que o CLAUDE.md mandava fazer na mao antes do primeiro
    disparo pago parou de depender de alguem lembrar. Alem do numero de
    variaveis: nao comecar nem terminar com variavel, numeracao em sequencia
    a partir de {{1}}, chaves sem espaco dentro, duas variaveis nunca
    coladas, exemplo obrigatorio, e o limite de 1024 contado em
    **caracteres** (com `strlen`, 900 letras acentuadas seriam recusadas a
    toa). A Meta so informa isso por recusa generica, horas depois, por
    e-mail, sem dizer qual regra caiu.
  - **O modo `conferir` julga pela MESMA funcao do `criar`**, sem gastar
    chamada. Tela que valida diferente do envio aprova o que a Meta recusa.
    Por isso a tela **nao** reimplementa as regras em JavaScript, e um teste
    de fonte impede que alguem o faca.
  - **A validacao mora dentro de `wa_tpl_cria`**, nao so no endpoint: assim
    nao existe caminho que submeta sem ela.
  - **Modelo criado nao se renomeia nem se apaga de imediato na Meta.** Por
    isso o botao nasce desabilitado e so uma conferencia limpa o habilita, e
    volta a desabilitar depois de cada envio.
  - **So modelo `APPROVED` ganha botao de usar na transmissao.** Campanha com
    modelo em analise faz a Graph recusar todo destinatario, e falha e
    terminal.
  - **Erro de leitura da lista nunca vira "nenhum modelo"**: com a Meta fora
    do ar alguem criaria um duplicado que fica na conta para sempre. Mesma
    regra do `wa_db_select_estrito`.
  - **`WA_WABA_ID` e `WA_TEST_PHONE_ID` ja estao no servidor** (08/10/2026),
    apontando para a conta e o numero de TESTE criados pela Etapa 1 do
    console. Sem `WA_WABA_ID` o endpoint recusa em vez de chamar a Meta sem
    destino. **Modelo nao se transfere entre contas**: o que for aprovado na
    conta de teste nao serve para a campanha real.
  - **ENSAIO (`modo=ensaio`): uma mensagem, um numero, longe da base.** Ele
    existe porque o vidoe 1 da analise pede o app enviando, e o caminho
    obvio - a tela de Transmissao - e justamente o proibido.
    **NUNCA preencher `WA_PHONE_ID` com o numero de teste.** Aquela chave
    vazia e o que mantem o `campanha.php` inerte; preenchida, uma campanha
    reservaria as 786 fichas e tentaria enviar pelo numero de teste, que so
    alcanca 5 destinatarios cadastrados. Todas falhariam, e **falha e
    terminal**: o indice unico impede re-reservar, entao a base inteira
    ficaria queimada para campanha em definitivo, sem custar um centavo.
  - **O ensaio sai pelo numero da AGENCIA quando ele existir, e pelo de teste
    so enquanto nao existir.** Nesta ordem, e nao na inversa: preferindo o de
    teste, um `WA_TEST_PHONE_ID` esquecido no config faria o ensaio seguir
    saindo por ele depois da convivencia, e o ensaio com um destinatario no
    numero REAL - exigido antes do primeiro disparo pago - nunca aconteceria,
    com todo mundo vendo "enviado". A rodada de mutacao achou isto.
  - **MODELO E IDENTIFICADO POR NOME + IDIOMA, nao so por nome.** O nome
    certo com o idioma errado devolve `#132001 Template name does not exist
    in the translation` e **nao entrega** - para um destinatario ou para a
    base inteira, do mesmo jeito. O `hello_world` que a Meta cria junto com
    a conta de teste existe **so em en_US**, e foi assim que isto apareceu.
    O ensaio pergunta o idioma a conta antes de enviar; a campanha confere
    o modelo na Meta no `criar` (aprovado? no idioma certo?) e recusa em
    400, porque descobrir isso no envio significa a base inteira marcada
    como `falha`, que e terminal. **`WA_CAMP_IDIOMA` e lida pelo criar E
    pelo envio**: lados que leem valores diferentes aprovam o que o outro
    recusa. Meta fora do ar na conferencia vira **502, nunca "modelo
    invalido"** - a cliente iria cacar um erro de digitacao que nao existe.
  - **Numero novo da Meta nasce `status=PENDING` e nao envia.** O numero de
    teste criado pela Etapa 1 do console devolvia `#133010 Account not
    registered` ate receber um `POST /{phone_id}/register` com um PIN de 6
    digitos (usamos `135790` no de teste). Depois disso ele fica
    `platform_type=CLOUD_API` e `status=CONNECTED`.
  - **`templates.php` nao carrega o `lib/wa-db.php` e nao conhece `po_leads`**,
    e um teste de fonte trava isso: o ensaio manda para um numero digitado na
    hora e nao pode ganhar caminho para varrer a base.
  - **A politica de privacidade diz o que vai ser verdade, nao o padrao:**
    aviso de novos roteiros para quem ja viajou ou ja pediu informacao se
    apoia em **legitimo interesse** pela relacao existente, nao em
    consentimento, porque os 775 clientes do CRM antigo nunca assinaram
    autorizacao de marketing. Escrever "consentimento" ali faria a
    transmissao contradizer a propria politica no primeiro disparo. **O SAIR
    deixou de ser detalhe tecnico e virou a contrapartida que sustenta essa
    base legal**, com quadro proprio na pagina.
  - Prazos publicados: 5 anos para lead que nao virou viagem, 5 anos apos a
    viagem para quem viajou. Contato: poturismo@poturismo.com.br.
  - **Cabecalho, menu e rodape da pagina vem do `contato.html` por script,
    verbatim.** Copiar esses blocos na mao produz a pagina com o menu
    atrasado em relacao as outras.

- **ANALISE DE APP SUBMETIDA A META (08/10/2026).** App `4057725214358864`,
  portfolio da Pereira Oliveira (nao da Freela In Home: a agencia nao tem
  negocio verificado e este trabalho e sob medida para esta cliente). Pedido
  de **Independent Tech Provider**, com `whatsapp_business_messaging`,
  `whatsapp_business_management` e `public_profile`.
  - **Sem isso nao ha convivencia.** O assistente de configuracao do Login
    para Empresas so oferece a variacao "Geral" e nao lista contas do
    WhatsApp nos ativos enquanto o app nao for provedor aprovado. Sem esse
    ativo nao ha Embedded Signup, e sem ele nao ha convivencia.
  - **Os dois videos foram gravados no numero de TESTE**, nunca no da
    agencia: envio de `hello_world` com o WhatsApp Web ao lado, e criacao de
    modelo pelo painel. Modelos `teste_analise_meta` e `teste_analise_meta_2`
    ficaram na conta de teste (modelo nao se apaga nem se renomeia na Meta).
  - **Nunca gravar passando pela aba Leads.** Ela mostra nome, telefone e
    e-mail de cliente real, e o video vai para um revisor terceiro. A
    gravacao comeca com a aba Modelos ja aberta.
  - **Credencial de revisor foi RECUSADA, com justificativa.** O painel nao
    tem nivel de acesso reduzido: quem entra ve as 786 fichas, com CPF e
    passaporte. A recusa cita a propria politica de privacidade publicada, com
    link. Isso e mais defensavel que inventar um usuario de teste.
  - **`fblogin-web-1` foi respondida NAO.** O produto esta configurado, mas a
    pagina de conexao devolve 403 (a chave nao existe e a configuracao do
    Login so pode ser criada depois da aprovacao). Revisor que testa e bate em
    erro recusa. O texto das instrucoes declara isso explicitamente, entao nao
    ha contradicao escondida.
  - **A sugestao de texto da IA da Meta nao foi usada, nas tres permissoes.**
    Ela afirmava que o app integra contas de clientes empresariais terceiros,
    que nao existem aqui, e vinha com `[Your Name]` e com o proprio rascunho
    dela no fim do texto.
  - **Operadores declarados:** ereHost (Brasil), Supabase (EUA) e Freela In
    Home (Brasil), todos na categoria de solucoes e servicos de TI.
    Controlador: Pereira Oliveira Consultoria em Turismo e Viagens LTDA.
  - **`requests-4` foi marcada com analise de legitimidade e minimizacao, e a
    politica de privacidade ganhou a secao "Pedidos de autoridades" NO MESMO
    DIA** para a declaracao ter lastro. Contestacao judicial e livro de
    registro ficaram desmarcados: a agencia nao faz nem um nem outro, e
    declarar o que nao se faz e pior que declarar menos.
  - **APROVADA (envio de 22/10/2026, conferido em 26/10).** As tres permissoes
    em **Aprovado**, e a tela de Verificacao mostra os dois selos verdes:
    **Verificacao da empresa** (BM - Pereira Oliveira, id `968987612512542`) e
    **Verificacao do acesso** - "sua empresa foi verificada como uma provedora
    de tecnologia". O medidor de "0 de 1 chamada de API obrigatoria" que tinha
    ficado em aberto no envio deixou de ser problema: a analise concluiu.
    **Com isso cai o unico bloqueio da convivencia** - o assistente do Login
    para Empresas passa a oferecer o ativo de contas do WhatsApp.

- **`git checkout --` altera fim de linha neste repo** (`core.autocrlf=true`). O teste de
  cache-buster hasheia conteúdo **normalizado** por causa disso — hashear bytes crus fazia
  o lock depender de como o arquivo tinha sido materializado, e o merge do plano 4 ficou
  vermelho com o `painel.css` idêntico. Para restaurar arquivo em rodada de mutação, use
  cópia de bytes.
  **A regra por trás disso, medida no merge do Plano B (28/10/2026):** arquivo que uma
  ferramenta escreve nasce **LF**; arquivo que o **git** materializa nasce **CRLF**. Um
  arquivo novo, portanto, é LF durante todo o desenvolvimento e só vira CRLF no primeiro
  checkout que o apaga e o recria — ou seja, **no merge**. Foi assim que o
  `test-fluxo-painel.mjs` passou nos 19 commits da branch e ficou vermelho na árvore
  mesclada, com o `painel/fluxo.js` idêntico: a trava de statement de topo ancora em `$`
  e `function poFluxoTipos() {` passou a terminar em CR. Por isso o worktree tem fim de
  linha **misto** (o checkout só reescreve o que mudou).
  **REGRA: teste que lê fonte normaliza na LEITURA**, nunca em cada regex. Em `.mjs`, uma
  função `le(rel)` por onde passam todas as leituras (`test-fluxo-painel.mjs`); em PHP,
  `str_replace("\r\n", "\n", file_get_contents(...))` (`test-wa-fluxo-versao.php`). Os
  outros ~45 testes que leem fonte seguem crus e **passam nos dois estados hoje** (medido:
  suíte verde com LF na branch e com CRLF em `main`); quem mexer num deles e vê-lo ficar
  vermelho sem ter mudado o código, suspeite disto primeiro.
  **Suíte verde na branch não prova a árvore mesclada** — rodar depois do merge, antes de
  apagar a branch, é o que pegou isto.
  **E a própria normalização em PHP estava um no-op até 02/11/2026.** Os bytes no
  fonte eram `str_replace("<CR><LF>", "<CR><LF>", ...)` — os dois argumentos
  **iguais**, newline literal em vez das escapes de duas letras. Nunca normalizou
  nada; passava porque o arquivo lido era LF na branch. No merge os dois viraram
  CRLF e a trava de `wa_fluxo_publica` caiu, com o `lib/wa-fluxo.php` idêntico.
  **Escape em string PHP não se escreve apertando Enter**: conferir os bytes com
  `cat -A`, e matar um mutante para provar que a trava morde. Um `str_replace`
  cujos dois primeiros argumentos são iguais é sempre um no-op, nunca uma regra.
- **Falta:** a conexão real com a Meta e a homologação. (O plano 4 saiu, e a
  conferência visual do painel logado foi feita em 08/10/2026 — ver abaixo.)

- **CONFERENCIA VISUAL DO PAINEL LOGADO: FEITA (08/10/2026).** Era a pendência
  mais antiga aberta: seis tarefas mexeram em `painel/app.js`, `index.html` e
  `painel.css` e **ninguém nunca tinha visto a tela logada**. As 10 abas foram
  abertas com a sessão real da Laís. **Todas renderizam.**
  - **Nenhuma tela do painel pode ser julgada por screenshot imediato.** Três
    "defeitos" que apareceram nesta rodada eram todos a mesma coisa: a aba
    pinta a moldura na hora e preenche depois do fetch. A aba Textos apareceu
    **sem nenhum campo** (eram 7, chegaram depois), a Transmissão ficou em
    "Calculando o público..." (resolveu), e os cards de Roteiros ficaram
    **cinza** (as capas são ~600 KB cada, 6 delas, ~2,5 MB na primeira
    pintura). Esperar de 5 a 10 segundos antes de concluir qualquer coisa.
  - **Clique sintético de automação some durante o boot do painel.** Um
    `left_click` do navegador controlado no primeiro segundo **não chega nem
    como `pointerdown`** (confirmado com listener de captura: log vazio). Não
    é bug do painel - o handler está ligado e funciona. Para trocar de aba por
    automação, use `document.querySelector('[data-view="..."]').click()`.
  - **DIVERGENCIA REAL, a decidir:** o mesmo lead é contado em caixas
    diferentes em duas telas. `painel/funil.js:13` dobra `semresposta` dentro
    de **"Contato feito"** (que é a regra escrita deste subsistema), mas
    `painel/app.js:495` lista `semresposta` como **coluna própria** no funil
    dos Relatórios. Hoje, com 1 lead: o Funil mostra "Contato feito 1" e os
    Relatórios mostram "Contato feito 0 / Sem resposta 1". Nenhum dado está
    errado; o que confunde é o rótulo igual com número diferente.
  - **Transmissão calcula certo e bate com a base:** R$ 6,82 estimado, **22
    pessoas recebem**, 17 não são clientes, **753 estão sem telefone** - os
    mesmos 22 celulares que o plano 3 mediu.
  - **A aba Modelos lista pela Graph v26.0 de ponta a ponta** (painel →
    `templates.php` → Meta, com o token e a WABA reais): 7 modelos, os 2 de
    teste em EM ANÁLISE **sem** botão de usar, os 5 aprovados **com** botão.
    É a prova de que a subida de versão funciona no servidor.
  - **Clientes mostra contato de EMPRESA vindo da agenda** ("VIVO INTERNET",
    "VIVO CELULARES", "Vital Card"). Todos sem telefone, então não entram em
    campanha nem custam nada - mas sujam a lista de pessoas.
  - **Celular NAO foi verificado.** A janela do Chrome desta máquina não
    encolhe abaixo de ~1440px (maximizada; o `resize_window` responde sucesso
    e o `innerWidth` não muda), então o ponto de quebra de 980px, onde a barra
    lateral vira gaveta, continua sem ninguém ter visto. Testar no celular de
    verdade, que é onde a Laís usa.
  - **O formulário do site está produzindo:** entrou um lead orgânico em
    08/10/2026 às 05:45 (Chile e Deserto do Atacama, Balneário Camboriú), o
    primeiro desde que a base foi zerada. Ele aparece em Leads, em Clientes e
    no Funil, e o KPI ignora a base importada, como foi desenhado.
- **RESOLVIDO (26/10/2026):** o Embedded Signup da coexistência **exigia** sim revisão
  de app da Meta, e ela **foi aprovada**. A etapa a mais existiu e está cumprida.

- **CONVIVENCIA ESTABELECIDA (26/10/2026) - E NAO FOI PELA NOSSA PAGINA.**
  O numero da agencia **ja estava conectado** ao portfolio quando fomos rodar o
  Embedded Signup. Descoberto em Configuracoes > Contas do WhatsApp, e
  confirmado pela tela "Plataforma conectada" do app da Lais, que diz
  textualmente **"O app WhatsApp Business nao sera afetado"** e oferece
  "Toque para desconectar". Isso e convivencia, nao migracao.
  - **Os numeros que o sistema precisava** (lidos da Graph, nao da tela):
    WABA real **`1150774113972883`** (`account_review_status: APPROVED`),
    `phone_number_id` **`444498328748420`**, +55 48 9604-8882,
    `status: CONNECTED`, `platform_type: CLOUD_API`, limite 250/24h.
    Ja gravados: `WA_PHONE_ID` saiu de vazio, e `WA_WABA_ID` saiu da conta de
    TESTE (`2153684915493165`) para a real.
  - **O `WA_TOKEN` que ja estava no servidor ALCANCA a WABA nova** (as consultas
    a `/phone_numbers` e `/subscribed_apps` responderam 200). Entao o passo de
    "dar acesso do usuario de sistema a conta nova", que este documento previa,
    **nao e necessario**: a conta nasceu dentro do mesmo portfolio.
  - **POR QUE O EMBEDDED SIGNUP FALHAVA, e e a licao cara do dia:** com o numero
    ja conectado, o fluxo tentava criar uma conta NOVA e compartilha-la com
    `BM - Pereira Oliveira`, que e o proprio portfolio de quem estava logado.
    Empresa nao compartilha ativo consigo mesma: dai o
    `#1690130 - 968987612512542 nao e uma identificacao da empresa valida`, e
    dai a queda no caminho generico, que oferecia **criar numero novo com
    verificacao por SMS**. **REGRA: antes de rodar o Embedded Signup, abrir
    Configuracoes > Contas do WhatsApp e ver se o numero ja esta la.** Um
    clique teria poupado a sessao inteira com a cliente.
  - **Na convivencia a verificacao e por QR CODE escaneado no app, nunca por
    SMS ou ligacao.** Tela oferecendo SMS e o fluxo normal, o que tira o numero
    do aparelho. Foi o sinal que fez parar a tempo.
  - **A Lais precisa abrir o app ao menos uma vez a cada 14 dias**, senao a
    conexao cai (aviso da propria tela do aplicativo).
  - **O app foi PUBLICADO** (saiu do modo de desenvolvimento) em 26/10. Nao era
    a causa do problema, mas e requisito do Embedded Signup de qualquer forma.
  - **O QUE AINDA BLOQUEIA O ENVIO, medido na Graph:**
    1. **`health_status.can_send_message = BLOCKED`**, erro **141006: "There is
       an error with the payment method. This will block business initiated
       conversations."** E isto que a tela do celular chama de "Termine a
       configuracao em BM - Pereira Oliveira". **Sem forma de pagamento na
       conta, nenhuma conversa iniciada pela empresa sai.**
    2. **`subscribed_apps` esta VAZIO.** O app nao esta inscrito no webhook
       desta WABA, entao **nenhuma mensagem de cliente chega no
       `whatsapp.php`**. Inscrever e `POST /{waba_id}/subscribed_apps`, mas
       isso **liga o robo para os clientes reais** - decisao da cliente, nao
       tarefa tecnica.
    3. **`message_templates` esta VAZIO.** Modelo nao se transfere entre
       contas: os `teste_analise_meta*` ficaram na conta de teste. Os de
       verdade precisam ser criados aqui e aprovados pela Meta.
  - **O piso de 16 caracteres vale so para SEGREDO** (`WA_ES_KEY`,
    `WA_CRON_KEY`, webhook). `WA_PHONE_ID` tem 15 digitos e isso esta correto.

- **CONFIGURACAO DO LOGIN PARA EMPRESAS CRIADA, E A PAGINA DE CONEXAO ESTA VIVA
  (26/10/2026).** (Acabou nao sendo o caminho usado - ver o item acima.) `WA_ES_CONFIG_ID = 1104813102438169`. As tres chaves do Embedded
  Signup foram acrescentadas ao `config.local.php` do servidor (as outras 10 variaveis
  conferidas uma a uma, por hash de linha, antes e depois). **`conectar-numero.php`
  saiu do 403**: sem chave 403, com chave errada 403, com a certa 200.
  - **O que foi marcado no assistente, e por que** (cada tela avisa "nao pode ser
    alterado depois"): variacao **Cadastro incorporado do WhatsApp** (em 08/10 so
    existia "Geral" - e a prova de que a aprovacao surtiu efeito); produto **somente
    WhatsApp Cloud API**, sem a MM Lite (a transmissao manda template pelo `/messages`
    comum) e sem CTWA/CTD/CTM/Conversions (sao para apps que gerenciam anuncio em nome
    da empresa, que nao e o caso; conversa vinda de anuncio chega no webhook do mesmo
    jeito); token de **usuario do sistema** (travado pela variacao, e o que casa com o
    `response_type: 'code'` da pagina); expiracao **Nunca**; ativo **Contas do WhatsApp**
    (ja vinha travado), com as outras cinco desmarcadas e as task permissions vazias
    (a Meta ja atribui "Gerenciar" por padrao, que e o nivel cheio).
  - **Expiracao "Nunca" foi escolha deliberada, contra o "recomendado" da Meta.** Aquele
    prazo vale para o token que sairia da troca do `code`, **que este projeto nao troca**:
    o motor roda com o `WA_TOKEN` permanente do proprio portfolio. Como o token nem chega
    a ser emitido, "Nunca" nao deixa credencial eterna solta, e evita que uma porta de
    uso unico ganhe prazo de validade que morreria em silencio.
  - **Conferido no HTML servido, nao so no codigo:** `featureType` =
    `whatsapp_business_app_onboarding`, sem o valor antigo `coexistence`, sem
    `sessionInfoVersion` (que a v4 nao quer), com o `config_id` e o `app_id` certos e
    com o ouvinte de `WA_EMBEDDED_SIGNUP` presente.
  - **Falta so `WA_PHONE_ID`** — ele so existe depois da convivencia, e **continua sendo
    o que mantem o `campanha.php` inerte**. Nunca preencher com o numero de teste.
  - **`WA_WABA_ID` aponta para a conta de TESTE.** Depois de conectar ele tem que
    passar a apontar para a WABA real, e **os modelos têm que ser recriados lá**
    (modelo não se transfere entre contas) e esperar nova aprovação da Meta. Essa
    espera é o que separa a conexão do primeiro disparo: começar cedo.
- **FLUXO DE CONVERSA, PLANO A (o motor): FEITO, MERGEADO, NADA ATIVO (27/10/2026).**
  10 tarefas em TDD na branch `worktree-fluxo-motor` (26 commits, merge fast-forward em
  `main`); a suite foi de 47 para **56** arquivos. Novos: `lib/wa-fluxo.php`, as migrations
  `2026-10-27-fluxo-conversa.sql` e `2026-10-27-fluxo-semeado.sql`, e 9 arquivos de teste.
  Spec: `docs/superpowers/specs/2026-10-27-fluxo-conversa-painel-design.md` · plano:
  `docs/superpowers/plans/2026-10-27-fluxo-motor.md` · **pendencias e a heranca obrigatoria
  do Plano B: `docs/superpowers/reviews/2026-10-27-fluxo-motor-pendencias.md`** (ler antes
  de comecar o painel).
  - O robo deixou de ter maquina de estados escrita a mao: ele **interpreta um grafo de
    cards**, para a cliente montar o atendimento sem codigo. A ramificacao e por **botao
    interativo**, para a resposta voltar como identificador e nao como frase, e **todo card
    que espera resposta tem caminho para quem digita** (o publico tem 60+ e digita).
  - **PUBLICADO EM 28/10/2026** (ver o bloco de deploy no item do Plano B). Os dois fluxos
    semeados estao no banco **`ativo = false`**, e o webhook segue **nao inscrito**.
  - **Regras permanentes deste subsistema:**
    - **O motor so le `po_wa_fluxo_versoes.grafo`**, que e retrato imutavel. As tabelas de
      edicao sao rascunho, e `po_wa_conversas.fluxo_versao_id` **prende a conversa a versao
      em que ela entrou**: editar o fluxo nunca muda a conversa de quem ja esta no meio.
    - **Publicar e Ligar sao atos separados.** `wa_fluxo_publica` **nunca escreve `ativo`**
      (ha trava de fonte). Publicar fluxo novo nao o poe no ar.
    - **As nove leis do motor continuam no motor.** O `wa-fluxo.php` so roteia, e **nunca
      requer o `wa-motor.php`** (a seta e uma so: db/send/po-data <- fluxo <- motor <- timeout).
    - **A paciencia caiu para ~23h, nao ~48h:** lembrete em 20h e despedida em ~23h, tudo
      **dentro da janela de 24h** da Meta. Fora dela so sai template aprovado, e este plano
      nao manda template: a despedida que a cliente escrever nunca sairia.
    - **Rotulo de botao recusa acima de 20 caracteres, nao trunca** (contado em
      `mb_strlen`), porque truncar manda ao cliente um rotulo mutilado.
    - **Deploy, nesta ordem:** `wa-fluxo.php` **antes** de `wa-motor.php` (o motor faz
      `require_once` dele; no FTP arquivo a arquivo a janela invertida da fatal error). A
      conversao de estado da migration e de **rodada unica**. E ao ligar, **"Lista de
      espera" antes de "Boas-vindas e triagem"**, porque a triagem salta para a espera e a
      regra 11 bloqueia saltar para fluxo desligado.
    - **Trava de fonte le arquivo normalizando o fim de linha.** Com `core.autocrlf=true`
      aqui, regex ancorado em `
` casa no worktree (LF) e falha no checkout principal
      (CRLF). Custou um vermelho que dez revisoes nao viram, porque o worktree so teve LF.
- **FLUXO DE CONVERSA, PLANO B (a aba do painel): FEITO, MERGEADO, NADA ATIVO (28/10/2026).**
  7 tarefas em TDD na branch `fluxo-painel` (19 commits, merge `1df8065`); a suite foi de
  56 para **58** arquivos **no Git** (3 nascem, 1 morre com a aba antiga), enquanto o
  runner executava **72**: a diferenca eram **14 arquivos de teste que existiam so no
  disco**, e quem clonasse o repo rodava 58 **sem ter como saber que faltavam 14**.
  **RESOLVIDO em 05/11/2026:** o commit de baseline da branch `semanal-datas` (`94221d0`,
  57 arquivos de outubro que estavam em producao e nunca tinham sido commitados) levou
  esses 14 para o Git junto. **Medido depois do merge: 82 arquivos de teste no disco, 82
  no Git, nenhum fora.** Um clone novo roda a suite inteira. Novos: `fluxo.php`,
  `painel/fluxo.js`, `painel/fluxo.css`. Plano:
  `docs/superpowers/plans/2026-10-27-fluxo-painel.md` · **pendencias, heranca e as tres
  pre-condicoes do Plano C: `docs/superpowers/reviews/2026-10-27-fluxo-painel-pendencias.md`**.
  - A cliente passa a **montar o atendimento sem codigo**: le os fluxos do banco, ve o grafo
    desenhado, edita card em gaveta, **Publica** (retrato de versao) e **Liga** (uma porta de
    entrada por vez), com a **lista de problemas do validador antes de qualquer dos dois**.
    O `fluxo.php` entra com cinco modos (`ler|conferir|publicar|ligar|desligar`).
  - **A aba "Textos do robo" SAIU** (`painel/textos.js` e `tests/test-textos.mjs` apagados):
    os 7 textos soltos viraram cards do grafo. Nao ha mais dois lugares escrevendo a mesma
    mensagem.
  - **DEPLOY DO PLANO A + PLANO B (28/10/2026): FEITO, E O ROBO SEGUE SEM ATENDER
    NINGUEM.** Decisao do cliente: publicar agora, **webhook fora** ate o fluxo estar
    ajustado ("eu te aviso quando chegar este momento"). A suite ficou **100% verde**
    (72 arquivos) assim que as migrations rodaram.
    - **Migrations rodadas no projeto `hd-360` (`euzmbswywwhmicjlszqw`)**, que e o
      compartilhado. Aplicadas em 6 pedacos, porque o portao recusa `drop`/`update` no
      mesmo bloco do DDL. O DDL e aditivo e toca **so tabelas `po_*`**: nada de NOX/hd360.
    - **Os dois `update` de conversao de estado NAO foram rodados**, de proposito:
      `po_wa_conversas` estava **vazia** (medido antes), entao eles seriam no-op e a
      rodada unica fica intacta para quem precisar dela.
    - **O grafo foi transcrito a mao e conferido por hash, nao por leitura.** As 440
      linhas de JSON nao entram no MCP a partir do arquivo, entao a fidelidade foi
      provada depois: um hash canonico por card, calculado **em Python a partir do
      arquivo** e **em SQL a partir do que foi gravado**, com a mesma forma canonica.
      Bateram: triagem `2269de117f6ebb2164df972c9efe9749` (20 cards) e espera
      `81c84b314d399423eb5acb9d9211b998` (2 cards), mais os campos de topo um a um.
      **Os cards do rascunho sao DERIVADOS do grafo por SQL**, entao conferir o grafo
      antes de derivar e o que impede o erro de se multiplicar.
    - **9 arquivos por FTP**, na ordem que as dependencias exigem: `lib/wa-fluxo.php`
      primeiro, depois `wa-motor`/`wa-timeout`/`wa-send`, o `fluxo.php`, os
      `painel/fluxo.{js,css}` e o `painel/app.js`, e o `painel/index.html` **por ultimo**.
      `painel/textos.js` foi **apagado** do servidor (ficou orfao com a aba).
      **`painel/assets-lock.json` nao vai para o servidor**: e a trava do cache-buster,
      usada so por `tests/test-cache-buster.mjs`.
    - **A conferencia comparou os 40 arquivos de `lib/` e `painel/` por hash contra o
      servidor, nao a lista do que eu lembrava de ter subido** (a regra que custou o bug
      de 13/09). Antes: 5 DIFERE + 4 AUSENTE. Depois: **todos iguais**. O comparador
      reporta hash bruto **e** normalizado, porque com `core.autocrlf=true` um arquivo
      identico aparece como diferente so pelo fim de linha.
    - **Medido no ar:** `painel/` 200 · `fluxo.js?v=10`, `fluxo.css?v=4`, `app.js?v=20`
      200 · `textos.js` **404** · `lib/wa-fluxo.php` 200 com **corpo vazio** ·
      `fluxo.php` **405 no GET** (so aceita POST) e **401 em todo POST** sem login
      valido, inclusive com modo inventado (a autenticacao vem **antes** da lista de
      modos) · webhook **403** sem token e com token chutado · cron **403** sem chave ·
      campanha **401** · e o site publico inteiro de pe (`/`, `/roteiros`,
      `/roteiros/turquia`, `/link`, `/contato`, `/perguntas-frequentes`, `/sitemap.xml`).
    - **SAO DUAS TRAVAS INDEPENDENTES, e as duas estao postas:** o app **nao esta
      inscrito** no webhook da WABA (a Meta nao entrega mensagem nenhuma) e os dois
      fluxos estao **`ativo = false`** (sem porta de entrada, o motor nao atende nem se
      uma mensagem chegasse). **Nenhum cron foi cadastrado no cPanel** — sem webhook ele
      rodaria de hora em hora sem ter o que varrer.
    - **Ainda no servidor, fora do escopo deste deploy:** `conectar-numero.php`, que o
      proprio CLAUDE.md manda apagar depois da convivencia (feita em 26/10).
  - **Regras permanentes deste subsistema:**
    - **O canvas nao pode ter altura fixa.** Medido na migration semeada: com 150px o card
      de boas-vindas perdia 4 das 5 saidas e 16 dos 20 cards tinham corte. Como o canvas
      nao rotula as setas, o cortado nao migra para elas: deixa de existir na tela.
    - **`Ligar` recusa fluxo nunca publicado.** Fluxo ligado sem versao ocupa a porta de
      entrada sem atender nada, e impede ligar o legitimo.
    - **`confirm` so no Ligar.** Desligar e o freio, e freio com caixa de dialogo falha na
      hora em que serve.
    - **Limite de caracteres nao bloqueia o Salvar** (o contador e projecao e rascunho nao
      vai ao ar), mas bloqueia o Publicar.
    - **Arquivo novo em `painel/` que ninguem carrega deixa a suite vermelha na hora:**
      criar e fiar (`<script>`/`<link>` + entrada no `assets-lock.json`) sao a **mesma**
      tarefa, nunca duas.
  - **ZOOM DO CANVAS (28/10/2026): NO AR** (`fluxo.js?v=11`, `fluxo.css?v=5`). O grafo
    semeado mede **3060x2160** e a area util do painel fica em torno de 1400x650: ele
    **nunca coube**, e so dava para rolar nas duas direcoes procurando card. Agora a tela
    **abre no tamanho que cabe** (30% num monitor de 1440, 25% em 1024) e tem `-`, `+`,
    **"Caber na tela"**, **"100%"** e **Ctrl + roda do mouse**.
    - **O `.fl-palco` existe por um motivo exato:** `transform` **nao muda o espaco que o
      elemento ocupa no layout**. Sem um palco com o tamanho JA escalado, o navegador
      reserva sempre a area CRUA e sobra um vazio de duas telas a direita a 30%.
    - **Quem rola e a `.fl-rolagem`, nao a `.fl-vista--canvas`**: a barra do zoom fica
      fora dela, senao rolaria junto com o grafo e sairia da tela.
    - **O ajuste arredonda para BAIXO e tem piso proprio (0,08)**, mais baixo que o da
      escada manual (0,25): com o piso da escada um grafo alto nao caberia e o botao
      "Caber na tela" **mentiria**. Nunca amplia sozinho.
    - **A trava "o fluxo.js nao le largura de tela" ficou mais PRECISA, nao mais frouxa:**
      segue proibindo ler a TELA em qualquer lugar, e permite `clientWidth/clientHeight`
      **so dentro de `poFluxoZoomAplica`**, onde isso e a conta do zoom e nao decisao de
      layout. A regra D5 (quem escolhe lista x canvas e o CSS) continua intacta.
    - **ORDEM NA CASCATA DO CSS, e foi defeito de verdade:** o padrao
      `.fl-zoom{display:none}` ficou **depois** do `@media`. Mesma especificidade, vence a
      **ultima declarada**, entao a barra ficava invisivel em qualquer largura — **com os
      dois testes verdes**, porque conferiam presenca dentro/fora e nunca ordem. So
      apareceu **abrindo a tela**. O teste agora exige que o padrao venha ANTES do
      `@media`, para `.fl-zoom` e `.fl-vista--canvas`.
    - **Como foi visto sem login e sem dado de cliente:** uma pagina no scratchpad que
      carrega `fluxo.css`/`fluxo.js` e desenha o grafo extraido da propria migration
      semeada, servida por `python -m http.server` (o Playwright bloqueia `file:`).
      **Cuidado: ela usa COPIAS dos arquivos** — alterar o original e recarregar nao muda
      nada ate recopiar; foi o que escondeu a correcao da cascata por uma rodada.
    - Medido no navegador com o grafo real: ao abrir **nao rola em nenhuma direcao**, os
      20 cards aparecem, o clique no card **ainda abre a gaveta a 30%**, Ctrl+roda da zoom
      e barra o zoom do navegador, roda sem Ctrl segue rolando, e abaixo de 980px a barra
      some junto com o canvas. Mutacao: 9/10 e depois **8/8** em defeitos dentro de
      `poFluxoZoomAplica`, que ganhou **teste de comportamento com DOM em duble** — trava
      de fonte se contorna movendo a palavra de lugar.
  - **Falta o Plano C:** o simulador e o filtro de transmissao por fluxo. As tres
    pre-condicoes estao no documento de pendencias.
- **ORDEM POR DATA E SIMULADOR DO CHAT (03/11/2026): FEITO, NADA NO AR.** Branch
  `fluxo-ordem-simulador`, 5 tarefas em TDD; a suite foi de 73 para **76** arquivos
  executados (62 no Git, 14 so no disco). Novos: `lib/wa-sim.php`,
  `painel/simulador.js`, `tests/test-wa-roteiro-ordem.php`, `tests/test-wa-sim.php`,
  `tests/test-simulador.mjs`. Plano:
  `docs/superpowers/plans/2026-11-03-ordem-por-data-e-simulador.md` · pendencias e
  herancas: `docs/superpowers/reviews/2026-11-03-ordem-e-simulador-pendencias.md`.
  **DEPLOY FEITO EM 04/11/2026**; webhook segue fora e os dois fluxos seguem
  `ativo = false`, entao o robo continua sem atender ninguem.
  - **9 arquivos por FTP, nesta ordem, e a ordem importa:** `lib/wa-roteiro.php`
    (o `wa-fluxo.php` novo chama `wa_roteiro_data_ini`), `lib/wa-fluxo.php`,
    `lib/wa-sim.php`, `lib/wa-motor.php`, `fluxo.php`, `painel/simulador.js`,
    `painel/fluxo.js`, `painel/fluxo.css` e o `painel/index.html` **por ultimo**.
  - **`wa-fluxo.php` ANTES de `wa-motor.php` por causa da constante que mudou de
    casa.** `WA_FLUXO_MAX_PASSOS` saiu do motor e foi para o fluxo, entao durante a
    janela do FTP havia duas possibilidades: nesta ordem os DOIS arquivos a declaram
    (medido: declaracao duplicada de `const` e **warning**, nao fatal, e o valor e
    o mesmo 10, entao nada quebra); na ordem inversa **nenhum** a declararia, e o
    painel daria fatal de constante indefinida. Constante que muda de arquivo sempre
    tem uma ordem de upload certa e uma errada: medir qual antes de subir.
  - **Conferido por hash, duas vezes e por caminhos diferentes:** cada um dos 9 foi
    baixado de volta por FTP e comparado por md5 (curl=0 nos 9, mas quem decidiu foi
    o hash); depois `bash scripts/confere-deploy.sh` comparou os **16 arquivos do
    painel por HTTPS** (lista completa tirada do proprio `index.html`) e um
    comparador novo passou pelos **28 PHP de `lib/` + os endpoints da raiz** por FTP.
    Resultado: 16/16 e 28/28 iguais, zero ausentes.
  - **Medido no ar:** `fluxo.php` 405 no GET e **401 em todo POST sem login**,
    inclusive `modo=simular` e modo inventado (a autenticacao vem antes da lista de
    modos); `lib/wa-sim.php` e `lib/wa-fluxo.php` servem **corpo vazio**; webhook
    403, cron 403, campanha 401; o `index.html` servido pede `fluxo.js?v=19`,
    `fluxo.css?v=9` e `simulador.js?v=2`, e os tres respondem 200; e o site publico
    inteiro de pe (`/`, `/roteiros`, `/roteiros/turquia`, `/link`, `/contato`,
    `/perguntas-frequentes`, `/nossa-historia`, `/sitemap.xml`, `/llms.txt`).
  - **`painel/assets-lock.json` nao subiu**, como manda a regra: e trava de teste.
  - **Falta ver a aba Fluxo logada**, com o botao Simular. A tela foi conferida a
    1440 e a 390 com envelopes reais do `lib/wa-sim.php`, mas fora do painel: ninguem
    abriu o simulador com a sessao da cliente ainda.
  - **A DATA DO ROTEIRO VEM DE `periodo`.** O banco nao tem coluna de data: ela vive
    no texto que a cliente escreve. `wa_roteiro_data_ini()` (em `lib/wa-roteiro.php`)
    le a primeira data `d/m/a` valida procurando em `periodo`, `data_label` e
    `descricao_curta`, **nesta ordem**. Medido nos 7 roteiros em 03/11/2026: os 7 tem
    data em `periodo` e **so 1** tem data em `descricao_curta` (nos outros 6 aquilo e
    texto de venda, e ler data dali daria a data errada). Data impossivel (`31/02`) e
    descartada por `checkdate` e a busca continua.
  - **A ordenacao entra em DOIS pontos e so neles**, com trava de fonte: dentro de
    `wa_fluxo_roteiros_venda` (a lista que vira texto numerado e a MESMA que casa a
    resposta por numero, entao as duas nao podem divergir) e na closure `$roteiros` de
    `wa_fluxo_executa` (para o card `lista` legado herdar a regra). Sem data vai para o
    **fim**; empate desfeito pela posicao de origem, porque o numero vale por POSICAO e
    uma ordem que varia troca o roteiro entre o envio e a resposta.
  - **Vale so para o chat.** Home, `/roteiros` e `/link` seguem em `ordem.asc`, que e a
    ordenacao manual da cliente. Ninguem pediu para mudar.
  - **O SIMULADOR LE O RASCUNHO.** Unica excecao a regra de o motor so ler
    `po_wa_fluxo_versoes.grafo`, e existe porque o pedido e testar ANTES de publicar. A
    montagem e a mesma funcao do Publicar (`wa_fluxo_grafo_de`): nao existe segunda
    montagem.
  - **Ele roda o motor de verdade com as funcoes `wa_send_*` REAIS**, atras de um
    transporte falso (`wa_set_transport`). Por isso os limites da Cloud API valem nele:
    4 botoes viram "mais de 3 botoes", rotulo de 21 caracteres e recusado e nao
    truncado, corpo acima de 1024 nao sai. As bolhas saem do PAYLOAD capturado, nao do
    texto do card. Trocar por um envio de mentira faria a tela aprovar rascunho que a
    Meta recusa, que e o oposto do que ele existe para fazer.
  - **Ele ignora `ativo` no salto `ir_para_fluxo`, e isso aparece na tela.** Em producao
    a regra 11 bloqueia saltar para fluxo desligado, e hoje os dois estao desligados:
    sem a diferenca ela nunca alcancaria a Lista de espera. Cada salto desses empilha um
    aviso, e o aviso e testado.
  - **`wa_sim_passo` instala as dependencias a cada passo**, em vez de confiar em quem
    chama: assim nao existe caminho em que o simulador rode com o banco e o transporte
    de verdade. Ele **nao** chama `wa_fluxo_percorre`, que e casado com a persistencia.
  - **`WA_FLUXO_MAX_PASSOS` mudou de `wa-motor.php` para `wa-fluxo.php`.** O simulador
    precisa do mesmo teto e nao pode requerer o motor (a seta e db/send/po-data <-
    fluxo <- sim/motor <- timeout). Um numero proprio la seriam dois tetos desandando
    separados.
  - **A tela nao roteia.** `painel/simulador.js` manda o que a pessoa fez e desenha o
    que voltou; quem decide o caminho e o servidor. O clique manda o **id** da opcao e
    mostra o **rotulo** na bolha: mandar o rotulo quebra o roteamento, mostrar o id poe
    nome tecnico numa conversa que o cliente veria.
  - **Trava de fonte por substring se escreve sem a palavra proibida, nem em**
    **comentario.** Tanto o `lib/wa-sim.php` quanto o `painel/simulador.js` explicam o
    que NAO fazem sem nomear o que nao fazem. E o que torna a trava impossivel de
    burlar, e custou duas rodadas vermelhas ate ficar claro.
  - **Funcao pura que o teste precisa alcancar nao pode morar no endpoint.** `require
    fluxo.php` EXECUTA o endpoint, entao o processo pai do teste nunca chamaria uma
    funcao definida nele: `wa_sim_ctx()` mora no `lib/wa-sim.php`.
  - **O envelope do passo vai ANINHADO em `passo`**, nunca achatado na resposta:
    `fok()` faz `['ok' => true] + $dados` e o `+` do PHP mantem a chave da esquerda,
    entao achatar responderia `ok:true` sempre e esconderia as recusas da Cloud API.
  - **O `@media` do simulador vem DEPOIS dos padroes do celular**, e ha teste travando
    a ordem: mesma especificidade, vence a ultima declarada. E a mesma classe de
    defeito que deixou a barra de zoom invisivel com dois testes verdes.
  - **O item 2 da reuniao (filtrar o que a Lais recebe no WhatsApp) e IMPOSSIVEL.** Na
    convivencia, o espelhamento e do NUMERO, nao da conversa: nao ha parametro que
    filtre por lead ou por etapa do funil. O que ja e verdade e que **o robo nao a
    envolve nos descartados** - ele se despede sozinho e so chama o humano no caminho de
    quem qualificou. Ela pode arquivar ou silenciar a conversa no app.
- **STATUS "SAIDAS SEMANAIS" + DATAS DO MES (05/11/2026): FEITO, MERGEADO EM `main`
  (fast-forward, 9 commits) e **NO AR** (deploy em 05/11).** Branch `semanal-datas` (apagada); a suite foi
  de 76 para **82** arquivos, e os 82 agora estao **todos no Git** (ver a correcao do
  item de 28/10 abaixo). Novos:
  `lib/po-datas.php`, `painel/datas.js`, migration `2026-11-04-status-semanal-datas.sql`
  (**rodada em 05/11**), e 4 arquivos de teste. Spec:
  `docs/superpowers/specs/2026-11-04-robo-entende-frase-e-roteiro-semanal-design.md`
  (Parte B) · plano: `docs/superpowers/plans/2026-11-04-status-semanal-e-datas.md`.
  Nasceu do roteiro do **Peru, que sai toda semana** e por isso nao tem periodo unico.
  - **A ARMADILHA QUE ISTO EXISTE PARA IMPEDIR:** roteiro sem data vai para o **FIM** de
    toda lista ordenada, que e onde ficam as viagens **que ja partiram**. Um semanal nao
    tem data em `periodo`, entao o Peru seria anunciado depois de todos, saindo na semana
    que vem. Vale em QUATRO lugares. Tres foram corrigidos: `wa_roteiro_data_ini`
    (a lista do robo), `po_data_saida` (as "Proximas viagens" da home) e `po_ano` (o ano
    do `<title>`) — os dois ultimos o plano nao tinha contado. **O quarto NAO foi
    tratado:** `tripTime` (`assets/js/main.js`), que ordena o carrossel da home, exige ano
    de **4 digitos**, e o editor novo ensina 2 (`02/12/26`). Hoje e inocuo porque todos os
    `periodo` reais tambem tem 2 digitos e empatam, caindo na `ordem` manual; no dia em
    que um roteiro tiver ano de 4 digitos ele sobe sozinho e o semanal afunda. Divida
    registrada, fora do escopo desta branch.
  - **`lib/po-datas.php` e ARQUIVO FOLHA, PURO, SEM NENHUM `require`.** E o que permite a
    camada de view e o motor do robo requererem os dois sem ciclo e sem furar a seta
    `db/send/po-data <- fluxo <- sim/motor <- timeout`.
  - **A conta da data existe em TRES implementacoes** (`lib/po-datas.php`,
    `assets/js/roteiros-shared.js`, `painel/datas.js`), porque as paginas publicas leem o
    banco **no navegador** e o painel **nao carrega** o `roteiros-shared.js` (ele define
    `poClient` e le `window.PO_CONFIG`, que colidiriam com o `config.js` do painel).
    `tests/test-datas-semanal.mjs` roda a MESMA tabela de 25 casos nas tres e exige que
    concordem caso a caso. **Tabela unica, nunca uma lista por implementacao:** lista
    propria por lado e exatamente como duas divergem com os dois testes verdes.
  - **A tela e o banco sao DUAS leituras de `datas_texto`.** `rotDatasDaTela` mantem o que
    esta na tela; `rotDatasDoForm` limpa para gravar (descarta grupo sem data, apara). Usar
    a do banco para redesenhar fazia o **mes recem-adicionado sumir no primeiro clique** e
    os indices dos botoes deslocarem, fazendo "excluir mes" apagar o mes errado. **So
    apareceu abrindo a tela.** Junto com ele: os botoes "Adicionar" sairam **sem estilo**
    porque inventei uma classe `btn-sec` que nao existe; a convencao da gaveta e `rep-add`.
  - **A variavel `{datas}` entrou**, com teto de **300** caracteres. `WA_FLUXO_VARS`,
    `WA_FLUXO_VARS_ROTEIRO` e `WA_FLUXO_VAR_MAX` no `lib/wa-fluxo.php` e o espelho
    `poFluxoVariaveis` no `painel/fluxo.js` **andam juntos**, com teste dos dois lados. Ela
    ganhou `sup` (superlativo) proprio: com o `'maior'` fixo, a tela diria "as maior datas".
    **O corte cai sempre numa DATA COMPLETA**, nunca no meio: a legenda do card de PDF para
    em 1024 e acima disso a Meta recusa a mensagem INTEIRA em silencio, mas cortar no meio
    de uma data afirma ao cliente um dia que nao existe.
  - **O status `semanal` abre a lista** (as outras quatro estao em ordem de ciclo da viagem;
    semanal nao tem ciclo). Azul da marca `#1FA8DD` com **texto escuro**: branco sobre ele
    da 2,78:1 e o `status-tag.css` declara "todos acima de 4:1".
  - **O robo NAO exclui semanal do catalogo de venda**, e ha teste travando isso: um roteiro
    que sai toda semana sumir da lista e o pior defeito possivel deste status.
  - **A MIGRATION VEM ANTES DO PRIMEIRO ARQUIVO, e nao e um item paralelo.** O
    `collectRoteiro` do painel manda `datas_texto` em **todo** salvamento, de todo
    roteiro, em qualquer status. Com o `painel/app.js` novo no ar e a coluna ainda
    inexistente, o PostgREST devolve `PGRST204 Could not find the 'datas_texto'
    column` e a **aba Roteiros inteira fica inutilizavel** — nao da para editar preco,
    capa nem video de roteiro nenhum — ate alguem rodar o SQL. Salvar com
    `status_viagem='semanal'` antes da troca do check devolve 23514 pelo mesmo
    caminho. Os dois caem no `else` generico do `rotSaveErro` e aparecem como erro
    cru para a cliente.
  - **Ordem de deploy** (depois da migration): `lib/po-datas.php` **antes** de `lib/po-view.php`, `lib/po-data.php`
    e `lib/wa-roteiro.php`, que passam a requere-lo; `painel/datas.js` antes do
    `painel/app.js`; o `painel/index.html` **por ultimo**. Cache-buster, lido dos locks e
    nao da memoria: painel `painel.css?v=17`, `app.js?v=24`, `datas.js?v=4`,
    `fluxo.js?v=22`; **site publico** `status-tag.css?v=4`, `main.js?v=11`,
    `historia.js?v=5`, `link.js?v=3`, `roteiros-shared.js?v=8`.
  - **O SITE PUBLICO GANHOU LOCK DE CACHE-BUSTER** (`assets/assets-lock.json` +
    `tests/test-cache-buster-site.mjs`), irmao do que o painel ja tinha. Ele nasceu de um
    defeito medido em producao: o `status-tag.css` ganhou a tag "Saidas semanais" e o `?v=`
    das paginas ficou parado, com `max-age=2592000` no ar - sem a regra `.st-tag--semanal`,
    `--st-ico` fica indefinida, a mascara do `::before` vira declaracao invalida e a tag
    sai como **quadrado solido** por ate 30 dias. Ele tambem exige **versao unica por
    arquivo em todas as paginas** (o `roteiros-shared.js` ja esteve em `?v=4` em duas
    paginas e `?v=6` em tres, ou seja metade dos visitantes rodava codigo de outra epoca).
  - **ACHADO NO MERGE, E SO LA: `"\n"` ESCRITO APERTANDO O ENTER** (commit `17fa1f6`).
    A suite estava verde na branch e ficou **vermelha na arvore mesclada**, com o codigo
    identico. `lib/po-datas.php` juntava as linhas do `{datas}` com um literal apertado no
    Enter em **quatro** pontos, e o `tests/test-po-datas.php` dividia com outro; o checkout
    do merge materializou o **teste** em CRLF e deixou a **funcao** em LF (o worktree fica
    misto porque o checkout so reescreve o que mudou), o `explode` parou de dividir, e a
    linha inteira passou a ser medida como se fosse uma data.
    **O defeito da funcao de producao estava LATENTE**, que e o lado perigoso: hoje ela
    emite LF, mas esta a um checkout de mandar CR para o WhatsApp e de gastar **um
    caractere a mais por linha** contra o teto de 300 do `{datas}` e o de **1024 da legenda
    de PDF** da Cloud API - teto que a Meta aplica recusando a mensagem **inteira**, em
    silencio. O FTP sobe os bytes que estiverem no disco na hora.
    **E a segunda violacao desta regra depois de ela estar escrita aqui** (a primeira foi o
    `str_replace` no-op de 02/11), entao ela parou de depender de alguem lembrar:
    **`tests/test-fonte-escapes.php`** varre os **104 PHP** do projeto com `token_get_all`
    e recusa string cujo conteudo e so quebra de linha crua. Tres decisoes dele, cada uma
    medida por mutacao (10/10 mortos): **aspas simples CONTAM** (o defeito e o byte que o
    Enter grava, nao a interpretacao da escape); **heredoc fica FORA** (la apertar Enter e
    a unica forma correta, e heredoc com linha em branco entre duas variaveis daria falso
    positivo); e o detector e **funcao pura testada contra fonte conhecida**, senao o ramo
    das strings interpoladas e o filtro de heredoc nao sao exercitados por nada - os dois
    sobreviveram a primeira rodada de mutacao.
    **Conferido no estado que revela o bug:** os tres arquivos foram apagados e
    rematerializados pelo `git checkout` (184/176/140 linhas CRLF) e a suite seguiu
    **verde, 82 arquivos**. Teste que le fonte normaliza na leitura; **esta trava le bytes
    crus de proposito**, porque o que ela mede e o byte.
  - **DEPLOY (05/11/2026): FEITO E CONFERIDO NO AR.**
    - **A migration foi a PRIMEIRA coisa**, antes de qualquer arquivo, porque o
      `collectRoteiro` do painel manda `datas_texto` em todo salvamento: com o `app.js`
      novo no ar e a coluna inexistente, o PostgREST devolve `PGRST204` e a aba Roteiros
      inteira para de salvar. Aplicada pelo MCP em **um bloco** (o portao NAO recusou:
      `drop constraint` e DDL, nao comando destrutivo de dado). Conferido depois:
      o check aceita `semanal` **primeiro** na lista, `datas_texto` e
      `jsonb NOT NULL default '[]'`, e as **8 linhas** ficaram com lista vazia, zero nulos.
    - **24 arquivos por FTP**, e a lista nao foi a que eu lembrava: os 41 candidatos do
      `git diff` foram comparados por **hash** contra o servidor antes de subir. Resultado
      da triagem: 7 ja identicos, **10 diferindo so no fim de linha** (conteudo igual, nao
      subiram), 22 com diferenca real e 2 ausentes (os arquivos novos).
      `preview-pdf-roteiro.html` ficou **de fora de proposito**: e um mockup local
      (`noindex`, "Preview · Secao...") que entrou no Git pelo commit de baseline e nunca
      esteve no servidor.
    - **Ordem, e ela tem um motivo cada:** `lib/po-datas.php` primeiro (os outros tres
      `lib/` passam a requere-lo, e a janela invertida da fatal error) · depois
      `po-view`/`po-data`/`wa-roteiro`/`wa-fluxo` · **os assets antes das paginas HTML**,
      porque o `?v=` novo no HTML com o arquivo velho no servidor carimba o conteudo velho
      na versao nova por um mes (o bug de 13/09) · os endpoints e as paginas ·
      `painel/datas.js` antes do `painel/app.js` · `painel/index.html` **por ultimo**.
    - **Conferido por hash, nao pelo codigo de saida do curl** (que deu 0 nos 24, e nao
      decide nada): os 41 foram recomparados **por inteiro** depois do envio e os 24 deram
      iguais; `bash scripts/confere-deploy.sh` comparou os **17 arquivos do painel por
      HTTPS** e todos batem.
    - **Medido no ar:** as 10 paginas publicas 200 (`/`, `/roteiros`, `/roteiros/turquia`,
      `/nossa-historia`, `/contato`, `/perguntas-frequentes`, `/link`, `/sitemap.xml`,
      `/llms.txt`, `/politica-de-privacidade`) · **zero** `Fatal error`/`Warning`/
      `Undefined` em qualquer uma delas · `status-tag.css?v=4` serve a regra
      `.st-tag--semanal` (era o risco: sem ela a tag sai como quadrado solido) e **as tres
      paginas pedem a MESMA versao** · os 5 `lib/*.php` servem **corpo vazio** ·
      `/roteiros` lista os **5 slugs** que o banco tem como visiveis, com 7 `<img src=`
      bem formados e **zero** `<imgsrc=` (o bug de 22/10) · a lista do painel "Sobre" da
      home tambem com 5 · e os assets do painel `datas.js?v=4`, `app.js?v=24`,
      `fluxo.js?v=22`, `painel.css?v=17` todos 200.
    - **NADA FOI LIGADO, e as duas travas seguem postas:** o app **nao esta inscrito** no
      webhook da WABA e os dois fluxos seguem **`ativo = false`**. Nenhum cron no cPanel.
      Conferido: `whatsapp.php` 403, `wa-cron.php` 403, `campanha.php` 401, `fluxo.php`
      405 no GET e **401 em todo POST sem login**, inclusive com modo inventado.
    - **`config.local.php` nao foi tocado.**
  - **Falta:** a cliente cadastrar o Peru (e o que vai exercitar o editor de datas pela
    primeira vez). **A gaveta com o editor novo ainda nao foi vista com a sessao dela** -
    foi conferida a 1440 e a 390 num harness local, fora do painel logado.
- **ORDEM CRONOLOGICA EM TODO LUGAR + VENCIDO SE OCULTA SOZINHO (05/11/2026).**
  Pedido do cliente: "em todo site, todos roteiros devem seguir a ordem cronologica
  de suas datas, e o roteiro do peru fica por ultimo pois nao tem data definida,
  puxa a data do campo Periodo (texto)" e "se venceu ja entra como oculto
  automaticamente, considerar dai o ultimo dia da viagem se possivel".
  - **O estado anterior, medido:** so DOIS lugares ordenavam por data (a lista do
    painel "Sobre" e o robo). A home, `/roteiros`, "Outros roteiros", a Nossa
    Historia e o `/link` saiam na `ordem` manual do painel, que estava com 4 dos 7
    roteiros em `ordem = 0`. E o carrossel da home **dizia** ordenar por data e nao
    ordenava: o `tripTime` exigia ano de 4 digitos e todos os `periodo` reais tem 2
    ("De 27/10/26 à 12/11/26"), entao a comparacao empatava e a ordenacao era um
    **no-op silencioso**. Era a divida registrada no item anterior.
  - **Agora a ordem e o filtro moram na UNICA leitura de lista de cada lado:**
    `po_fetch_roteiros()` (servidor) e `poFetchRoteiros()` (navegador). Superficie
    nova de roteiro nasce ordenada e sem viagem vencida sem ninguem lembrar de
    chamar nada. `tripTime` e `ordenarPorData` foram **removidos** do `main.js`.
  - **UMA funcao de data para o site e para o robo.** Havia duas, e elas
    **divergiam**: `po_data_saida` (dentro do `index.php`) lia `data_label` antes de
    `periodo`, e `wa_roteiro_data_ini` lia `periodo` antes. Ordem de campo diferente
    produz ordem de lista diferente na home e na conversa do robo. Agora e
    `po_data_saida` em `lib/po-datas.php`, com **`periodo` primeiro** (o que o
    cliente pediu, e o que a medicao dos 7 roteiros confirma: os 7 tem data ali, e
    so 1 tem data em `descricao_curta`, onde aquilo e texto de venda).
    `wa_roteiro_data_ini` passou a **delegar**.
  - **O QUE VENCE E O ULTIMO DIA, nao o primeiro**, e isto foi medido no caso real:
    em 05/11/2026 a Turquia tinha partido em **27/10** e terminava em **12/11** - uma
    viagem **EM CURSO**. Pelo primeiro dia ela sumiria do site no meio do passeio do
    grupo. `po_data_fim()` le a ULTIMA data do MESMO campo que deu a partida (nao a
    ultima data que existir no roteiro: misturar o periodo com uma data perdida na
    descricao de venda daria um fim que nao e desta viagem).
  - **Oculta por DERIVACAO, nunca escrevendo `ativo=false`.** Tres razoes: a cliente
    continua vendo o roteiro no painel para reativar na proxima edicao; nao ha cron
    para rodar; e nao existe como o site e o painel discordarem sobre o que esta
    publicado.
  - **O SITEMAP CONTINUA COM OS VENCIDOS**, e esta e a excecao que protege o SEO.
    `po_fetch_roteiros_todos()` tem um chamador so, o `sitemap.php`. O slug e a
    identidade estavel da viagem e a URL carrega a autoridade que a edicao seguinte
    herda; tirar do sitemap no dia seguinte a viagem, somado a nenhum link interno
    apontar para ela, orfanaria a URL e jogaria fora o que os 301 de 20/07
    existiram para recuperar. **A pagina do roteiro segue respondendo 200** porque
    `po_fetch_roteiro($slug)` e uma consulta separada da lista.
  - **O Peru fica por ultimo porque esta sem data**, nao porque e semanal. Ele JA
    ESTA cadastrado (`peru-fascinante`, status Saidas semanais) com `periodo` vazio
    e **zero** grupos em `datas_texto`. No dia em que a cliente cadastrar as datas
    do mes, ele passa a ordenar pela proxima saida e sobe na lista - que e
    exatamente o que o trabalho de 05/11 existe para produzir. Semanal **nunca
    vence**: ele sai toda semana, nao termina.
  - **Empate desfeito pela posicao de ORIGEM** (a `ordem` manual do painel). Por
    isso o `order=ordem.asc` continua na consulta: ele e o critério de empate, e sem
    ele a ordem dependeria do que o PostgREST devolvesse. Ordem que varia entre duas
    leituras troca o roteiro debaixo do visitante - e, no robo, troca o roteiro
    entre o numero enviado e a resposta do cliente.
  - **UM relogio, uma CHAMADA.** Os defaults de `$hoje` passaram a chamar
    `po_hoje()`, o unico ponto que le o relogio, e a trava de fonte conta **uma**
    ocorrencia de `gmdate` (era duas). UTC nos dois lados: com hora local, entre 21h
    e meia-noite em Sao Paulo a ORDEM da lista e o ROTULO impresso ao lado dela
    discordariam.
  - **Teste cruzado:** `tests/test-ordem-cronologica.mjs` roda 17 casos de uma
    **tabela unica** no PHP (executado pela ponte, nao lido por regex) e no
    `roteiros-shared.js`, e exige que concordem caso a caso - mais a ordem dos 7
    roteiros reais em tres datas diferentes, incluindo 13/11, quando a Turquia sai
    de cena sozinha. `tests/test-po-ordem-cronologica.php` cobre o lado PHP.
  - **Duas travas alheias trocaram NOME por COMPORTAMENTO**, porque nome de funcao
    num fonte envelhece: `test-home-index.php` procurava a string
    `po_por_saida(po_fetch_roteiros())` no `index.php` (a ordenacao desceu um nivel
    e ela ficou vermelha sem haver defeito), e agora injeta lista fora de ordem e
    confere o resultado; `test-wa-roteiro-ordem.php` exigia exatamente 2 leituras do
    catalogo em `wa-fluxo.php` e agora exige que **toda** leitura passe por
    `wa_fluxo_roteiros_venda`.
  - **DEPLOY (05/11/2026): FEITO E CONFERIDO NO AR.** 16 arquivos por FTP, nesta
    ordem: `lib/po-datas.php` PRIMEIRO (os outros tres `lib/` chamam funcoes que so
    existem na versao nova, e a janela invertida da fatal error) · `wa-destinos` ·
    `wa-roteiro` · `po-data` · `wa-fluxo` · `wa-motor` · `wa-sim` · **os assets antes
    do HTML** (`?v=` novo com arquivo velho carimba o conteudo velho na versao nova
    por um mes) · `index.php`/`sitemap.php` · as 5 paginas HTML. Triagem e
    conferencia por **hash** contra o servidor, antes e depois: 16/16 iguais.
    Medido no ar: as 10 paginas 200, **zero** erro de PHP em qualquer uma,
    `/roteiros` e o `llms.txt` na ordem Turquia, Chile, Vietna, Coreia, Grecia,
    Escandinavia, **Peru por ultimo**, o **sitemap com os 7** (a excecao do SEO
    funcionando), `main.js?v=12` e `roteiros-shared.js?v=9` servidos, `poPorSaida`
    presente no JS publicado e `tripTime` ausente. O carrossel da home foi aberto no
    navegador: 7 cards na mesma ordem, requisicao real ao projeto
    `euzmbswywwhmicjlszqw` (nao mock), zero erro de console. O robo segue desligado
    (webhook 403, cron 403, campanha 401, `fluxo.php` 401, `lib/` servindo 0 bytes).
- **AJUSTES DA REUNIAO DE 09/11 COM A LAIS (11/11/2026).** Branch `robo-frase`,
  commits `bb95b16`, `9b67a51`, `4f4cbf3`, `60025bc`; suite em **94** arquivos.
  - **A BRANCH `robo-frase` NAO ESTAVA PUBLICADA**, ao contrario do que parecia:
    a triagem por hash em 11/11 achou `lib/wa-espera.php` **ausente** no servidor e
    `wa-motor`/`wa-sim`/`wa-timeout`/`fluxo.css`/`simulador.js` diferentes (o
    painel servia `fluxo.js?v=22`). As migrations de 05/11 ja tinham rodado. Foi
    tudo publicado em 11/11, conferido arquivo a arquivo por hash.
  - **Caminho do roteiro de SAIDAS SEMANAIS (Peru).** Card que NAO espera pode ter
    `config.se_semanal` (id de card); o executor anota `roteiro_semanal` no contexto
    (ele tem o catalogo) e o roteador desvia, com motivo `proximo` (motor e
    simulador seguem sem caso novo). Regra **18** do validador (desvio so em card
    que nao espera, para card que existe e nao e ele mesmo); a regra 10 pula a
    chave porque ela e caminho, nao campo da ficha. No painel e saida do card,
    seta no canvas e conta no alcance (`poFluxoSemanal`). No rascunho: "Marca
    interesse" desvia para **"Saidas semanais: o roteiro atende?"** (023) e
    "Repete: o roteiro atende?" (024), botoes "Falar com a equipe" (-> 008, que
    qualifica, -> "A Lais assume") e "Ver outros roteiros" (-> "Qual viagem?").
    **Ficou DENTRO da triagem, nao em fluxo separado:** "Ver outros roteiros" volta
    para a triagem, e dois fluxos que saltam um para o outro nunca poderiam ser
    ligados (a regra 11 exige o destino do salto ja ligado). Medido no simulador
    com o grafo real: Peru -> PDF -> card novo; Chile segue em "A data serve?".
    **Antes disto o Peru receberia "programada para na data prevista".**
  - **Coluna "Lista de espera" no funil** (status `espera`, antes de Perdido). O
    card "Anota o destino na espera" grava `status: espera`, entao quem toca em
    "Sim, tenho interesse" cai sozinho nela. **O robo nunca troca o status de quem
    esta em `negociacao` ou `venda`** (`WA_FLUXO_STATUS_INTOCAVEIS`); se a leitura
    do status falhar, vale a regra antiga do marca (grava e segue).
  - **Clique simples no card do funil abre a gaveta** (era duplo clique, e a
    cliente achava que nada acontecia). No celular segue o menu de etapas.
  - **A gaveta mostra o que o robo sabe:** link do WhatsApp, "Roteiro de interesse"
    (o NOME), "Roteiros que pediu" e a lista de espera ativa. O marca `+roteiro`
    passou a gravar `po_leads.roteiro` com o nome: `WA_FLUXO_CAMPOS_DERIVADOS`,
    lista fechada **separada** da whitelist do config (a cliente nao configura
    isso; a trava de "nada fora da whitelist" confere as duas). Lead de anuncio
    mostra "Anuncio <ad_id>" em Campanha (o motor ja gravava `ad_id`/`ctwa_clid`).
  - **Transmissao segmentada.** Seletor "Quem recebe": todos os clientes, quem
    **pediu um roteiro** (slug em `interesses` pelo robo, ou o nome em `roteiro`
    pelo formulario do site) ou a **lista de espera** de um destino. Quem entra por
    segmento PEDIU, entao nao passa pela Revisao; SAIR (por numero, de qualquer
    ficha), fixo e "Nao e cliente" seguem valendo. **O segmento fica gravado em
    `po_wa_campanhas.segmento` e a reserva le de la, nunca da tela** (ela recalcula
    o publico a cada pedaco). Segmento ilegivel e **recusado, nunca vira "todos"**.
    Quem esta na lista de espera tambem entra em "todos", como quem perdeu pela data.
  - **Local de saida do roteiro:** campo "Saida" na gaveta do roteiro, linha em
    destaque so no hero da pagina do roteiro (nada na home nem nos cards).
    **Coluna nova `po_roteiros.saida`: migration `2026-11-11-roteiro-saida.sql`
    tem que rodar no SQL Editor ANTES de publicar o painel** (o salvamento manda
    `saida` em todo roteiro; sem a coluna a aba Roteiros para de salvar).
  - **No ar em 11/11:** robo e motor (`lib/wa-*`), funil e gaveta (painel
    `app.js?v=25`, `funil.js?v=2`, `fluxo.js?v=25`), backend da transmissao, e o
    lado do site da saida (`roteiro.css?v=13` em todas as paginas). **Fora do ar
    ate a migration da saida:** `painel/app.js?v=26`, `campanhas.js?v=3` e o
    `painel/index.html` que pede os dois.
  - **Modelo com o PDF do roteiro (commit `96c81ec`, no ar).** Texto aprovado pela
    Lais, nome `po_roteiro_interesse`: PDF no TOPO (a Meta so aceita documento no
    cabecalho, por isso "No PDF acima"), `{{1}}` = NOME DO ROTEIRO (nao da pessoa),
    botao "Ver roteiro no site" com o slug + utm no fim do endereco. Criar: opcao
    na aba Modelos; o servidor sobe um PDF de roteiro publicado como exemplo pela
    API de upload retomavel (`WA_ES_APP_ID` + `WA_TOKEN`, "OAuth" no envio dos
    bytes). Enviar: o `criar` da campanha le o FORMATO do modelo na Meta
    (`wa_tpl_formato`: `nome` ou `roteiro_pdf`), exige roteiro em "Quem recebe" e
    grava `segmento.envio` (PDF, nome, sufixo); o dreno monta cada mensagem disso.
    **Trava nova no servidor: o texto do modelo precisa ter exatamente UMA
    variavel** (antes era so aviso na tela). O montador mora no `wa-template.php`
    (puro): o `templates.php` nao pode carregar o modulo do banco, e o ensaio usa o
    mesmo montador. **CRIADO em 11/11/2026** pela aba Modelos (id
    `29715640084699609`, PENDING, a Meta o devolve como `roteiro_pdf`).
  - **O `WA_WABA_ID` DO SERVIDOR ESTAVA ERRADO** (`1150774113972883`, registrado em
    26/10 como "a WABA real"). Toda chamada a conta devolvia `100/2388339 This API
    is not supported for this WhatsApp Business Account`, e a tela so dizia "nao
    consegui ler os modelos". **A conta dona do numero e `374665579072339`**
    (aprovada, verificada, `ownership_type SELF`), descoberta pelo
    `health_status.entities` do PROPRIO NUMERO. Trocada so essa linha do
    `config.local.php`, conferido byte a byte. **Regra: a WABA certa e a que o
    numero diz ser a dele**, nao a que uma tela do console mostra. O modo
    `diagnostico` do `templates.php` (so GET, sem token na resposta) existe para
    isso, e a listagem agora mostra o erro real da Meta.
  - **Envio segue bloqueado por pagamento** (141006 na WABA). O nome de exibicao
    do numero ainda nao foi aprovado ("display name has not been approved yet"),
    o que limita o volume ate a aprovacao.
  - **Rascunho do fluxo alterado por REST com a service_role** (o MCP do Supabase
    estava fora): so cards novos e chaves novas no `config` de dois cards, com o
    resto conferido identico antes/depois. Nada publicado, nada ligado.
- **AJUSTES DA REUNIAO DE 11/11 (TARDE): NO AR, e `main` no GitHub (e4b3fa3).**
  - **Importador:** `CIASC` virou marcador (substring, qualquer grafia); contato **sem
    telefone valido nao entra** (vale para CRM tambem; sem DDD conta como sem telefone;
    so fixo continua entrando); destino escrito **depois** do marcador ("- PO Egito")
    poe a pessoa na Lista de espera (`wa_import_anotacao` + `wa_import_com_espera`,
    casado contra `po_destinos`). O que vem ANTES do marcador nunca e destino (sobrenome
    "Porto" nao vira Portugal). Ficha existente so muda para `espera` se estava em
    novo/semresposta (filtro na propria escrita). O iPhone grava telefone rotulado como
    `item1.TEL`: o parser agora tira o grupo. Medido no .vcf da Lais (2.776 contatos):
    481 entram, 74 ficam de fora sem telefone, 11 vao para a espera.
  - **Funil:** card da Lista de espera mostra "Espera: <destinos>" (`PO_ESPERA_FN`).
  - **Clientes:** busca propria (`#cli-q`; a do topo e da aba Leads, que e do Carlos),
    selecao multipla e exclusao em lote de 100 e na ficha. "Marcar todos" pega so o que
    esta na tela.
  - **Base limpa:** as **615 fichas do CRM sem telefone nenhum foram apagadas** (pedido
    da Lais; nenhuma tinha venda; 402 tinham CPF e 271 passaporte). Copia integral fora
    do Git em `~/.claude/projects/<projeto>/backups/po_leads-sem-telefone-crm-*.json`.
    Base foi de 812 para 197. Ficaram sem telefone so os 3 TESTE (mantidos ate validar) e
    12 "EXEMPLO ..." que nao sao meus (provavelmente do Carlos).
  - **Depois, no mesmo dia:** so FIXO tambem nao entra mais no importador (Fabiano: "nao
    vamos fazer lista de transmissao para telefone fixo"), e as **138 fichas do CRM so com
    fixo foram apagadas** (copia em `backups/po_leads-so-fixo-crm-*.json`). Base em 59.
  - **AGENDA DA LAIS IMPORTADA (11/11/2026)**, origem `agenda-esposa`, pelo proprio
    `contatos-importar.php`: 466 novos, 15 casaram por celular (5 completaram ficha),
    11 na Lista de espera, 0 falhas, lote registrado. Base em **525**. Os 466 entram
    `revisado=false`: so vao para a transmissao "todos os clientes" depois da aba Revisao.
  - **O Carlos tem liberdade total nas abas Leads e Relatorios.** Nao mexer nelas.
- **INCIDENTE DA REVISAO + ROBO FECHA A VENDA (17/11/2026): NO AR.**
  - A Lais marcou os 435 da agenda como cliente de uma vez; foram devolvidos para a
    Revisao (copia do antes em `backups/po_leads-antes-de-desfazer-revisao-*.json`).
    Os "duplicados" que ela via eram o MESMO registro nas duas abas: a aba Clientes
    listava todo mundo. **Agora Clientes mostra so quem ja passou pela Revisao como
    cliente** (`poEntraEmClientes`); pendente fica so na Revisao, "nao e cliente" sai
    das duas, lead do site/robo e quem tem venda aparecem sempre. Etiqueta: "Cliente" =
    aprovado, "Ja viajou" = tem venda. Por telefone so a Ilza repete (agenda + 2 forms).
  - **Site: "Em viagem" pela data** (`po_status_do_dia` + `poStatusDoDia`, derivado,
    nunca gravado; aplicado em `po_fetch_roteiros`/`po_fetch_roteiro` e nas duas
    leituras do navegador). Do dia da saida ao ultimo dia; no dia seguinte ja e vencido.
  - **Robo: sai da venda faltando 15 dias ou menos** (`WA_FLUXO_DIAS_ANTES`, "exatamente
    15": saida 25/11 sai no dia 10/11). Semanal e sem data nunca saem. O SITE segue
    mostrando ate a saida, por isso a regra mora em `wa_fluxo_roteiros_venda`.
  - **Atalho `encerrado`** (4o tipo, `WA_ATALHO_TIPOS`): roteiro no site mas fora da
    venda (15 dias, em viagem, esgotado) -> card "Roteiro encerrado" (`...025`), que
    oferece a lista de espera pelo MESMO caminho do "Sem data" (015). O destino da
    espera e o que a pessoa escreveu, senao o do titulo, senao o titulo.
  - **Rascunho do fluxo:** card 025 criado, atalho `encerrado` antes do de destino no
    001 e no 002, e o texto do 002 sem a lista que a Lais tinha DIGITADO (o card ja
    anexa a lista automatica: publicado assim, o cliente receberia duas listas). Formato
    da lista: o original, "1. Titulo (periodo)". Nada publicado, nada ligado.
  - Pendente: os 9 contatos com destino no nome que parecem viagem passada/sobrenome
    (decisao do Fabiano); Maria Carlota Boabaid com 2 numeros quase iguais.
  - **Formulario do site: NAO mexer** (decisao ainda nao tomada).
- **AGENDA DO MARIDO SEM MARCADOR (24/11/2026): NO AR.** O Toninho nao marca "PO"/"CIASC",
  entao a origem `agenda-marido` dispensa o marcador (`WA_IMPORT_ORIGENS_SEM_MARCADOR`):
  entra todo contato com celular, `revisado=false`, para triar na Revisao (filtro novo
  "So da agenda do marido", pela ORIGEM). A agenda da esposa segue exigindo marcador.
  Duplicado nao entra de novo: a auditoria casa pelo celular contra a base inteira
  (Revisao, Clientes, site, robo) e so preenche campo vazio da ficha existente.
  **O `painel/index.html` do servidor tem mudancas do Carlos (Leads/Relatorios: canais
  Meta/Google, investimento por plataforma, `painel.css?v=25`) que NAO estao no repo.**
  Nunca subir o `index.html` do repo por cima: aplicar a mudanca na copia do servidor.
- **VALOR EM REAIS + VALOR EM DOLAR/EURO NO ROTEIRO (24/11/2026): NO AR.** Cada card
  de valor da gaveta tem "Valor em reais" (`valor`) e "Valor em dolar ou euro" (`valor2`),
  texto livre (a cliente digita R$, EUR, USD). Sem coluna nova: os dois vivem no jsonb
  `valores`, entao roteiro antigo sai igual. A pagina mostra os dois no card (reais
  primeiro, o outro menor embaixo); o JSON-LD usa reais e, sem ele, o em moeda, com a
  moeda lida do texto (EUR/€, USD/US$/U$; o "EUR 7.695" antigo virava BRL). Texto do
  investimento: "Valores sujeitos a alteracao conforme cotacao do cambio na data do
  orcamento/pagamento." `tests/test-roteiro-valor-moeda.php`.
  **O servidor estava a frente do `main`:** `painel/app.js`, `roteiro.php` e
  `painel/index.html` publicados sao os da branch `origin/origem-fase1` do Carlos
  (origens Meta/Google, rastreio). A mudanca foi aplicada SOBRE as copias do servidor
  (painel em `app.js?v=35` no ar; no repo `v=29`). Ao mergear a branch do Carlos, o
  conflito em `app.js`/`roteiro.php` e so este trecho, e a versao do ar e a que vale.
- **COLUNA PERDIDO SUMIDA DO FUNIL (26/11/2026): CORRIGIDO E NO AR.** O `.fn-board` tinha `repeat(5,...)` fixo; com a Lista de espera (11/11) virou 6 colunas e o Perdido descia para uma segunda linha, embaixo dos ~840 cards do Contato feito. Agora `grid-auto-flow:column` (uma coluna por status, quantas houver). Servidor patchado na copia de la (`painel.css?v=27`, tem mudancas do Carlos); repo em `v=22`.
- **CONTATO FEITO SO COM QUEM ESCREVEU (26/11/2026): NO AR** (`funil.js?v=5` no servidor, `v=4` no repo). Ficha importada (`origemImport`: agendas, CRM) parada na etapa inicial (`novo`/`semresposta`) NAO entra no quadro do funil: ela nasce com o mesmo DEFAULT do formulario do site e enchia o Contato feito com ~820 fichas. Saindo da etapa inicial (espera, #proposta, venda, perdido) aparece. Regra em `poAgrupaFunil`, `test-funil.mjs`. Fichas de teste do Fabiano e do Carlos apagadas (backup em `backups/`).
- **ETIQUETA PO/CIASC NA ABA CLIENTES (25/11/2026): NO AR** (`clientes.js?v=5`). A pessoa leva a etiqueta se qualquer ficha dela veio marcada da agenda; a regra e a MESMA da Revisao (`poRevMarcador` sobre o nome original em `payload_import.raw`), sem coluna nova. Filtro `#cli-marcador` (Todos / So PO / So CIASC) e etiqueta tambem na ficha. O `index.html` do servidor foi PATCHADO na copia de la (tem mudancas do Carlos).
- **ASSINATURA ANIMADA DA FREELA NO RODAPÉ (27/11/2026): NO AR.** Mesmo padrão da Barra Boat:
  pílula com um avião parado no início de uma rota tracejada; no hover ele decola por
  `offset-path`, deixa o rastro azul→verde da marca e pousa no pin. "Sites prontos para decolar,
  desenvolvido pela Freela In Home" (o emoji ✈️ saiu: regra de copy). CSS único
  `assets/css/assinatura.css` (`?v=1`) carregado pelas 6 páginas com rodapé; a curva existe em
  3 lugares (2 `<path>` + `offset-path`) e o `test-assinatura.php` exige que sejam iguais.
  **contato/nossa-historia/politica e faq/roteiro/roteiros.php do servidor têm as tags de
  rastreio do Carlos (`origem.js`, `rastreio.js`) que não estão no repo**: a assinatura foi
  aplicada sobre as cópias de lá. Nunca subir esses arquivos do repo por cima.
- **A confirmar com a cliente:** identidade nas fotos do arquivo (legendei por local/era,
  ex. "Cuba · arquivo Ilhatur"; se o homem jovem for o próprio fundador, dá para virar um
  "então & agora") · destino dos botões "Ver roteiro" (hoje `#`; criar páginas de roteiro
  ou levar ao WhatsApp) · texto/números da História ("até 300 pessoas", "+35 países",
  2003 rebranding, puxados do site atual).
- **Pendências a decidir:** projeto Supabase (novo x compartilhado) · confirmação do
  host cPanel do domínio · manter/migrar a Google Tag · campos finais do formulário.
