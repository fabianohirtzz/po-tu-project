<?php
/* ============================================================
   IA que so CLASSIFICA o primeiro contato (27/11/2026).

   Pergunta uma coisa a IA (Claude Haiku para texto e imagem, Gemini para
   audio e video, desde 08/12/2026): a primeira mensagem deste numero desconhecido
   e de alguem pedindo informacao sobre viagem? A IA NUNCA responde ao cliente,
   nunca escreve no banco e nunca decide sozinha: devolve um veredito e o motor
   (wa_parece_lead) decide. Qualquer falha devolve null, e o motor segue a
   regra de antes, como se a IA nao existisse.

   So entra em jogo onde a regra de palavras nao basta: audio, video e imagem
   (que a regra nao le) e texto que so tem palavra de viagem (que pode ser de
   conhecido: "Lais, e aquela viagem do meu pai?"). Medido em 27/11 com o
   flash-lite: 6/6 frases e 2/2 audios certos, ~1 s por texto, ~2 s por audio,
   ~400 tokens. Com uns 500 primeiros contatos por mes, fica em centavos.

   A chave vai no CABECALHO, nunca na URL: URL cai em log de erro.
   Midia vem da Meta (Graph) com o WA_TOKEN e vai inline em base64.
============================================================ */

require_once __DIR__ . '/wa-config.php';
require_once __DIR__ . '/wa-send.php';   // WA_GRAPH

/* Alias do flash-lite mais novo, como o importador faz com o flash: versao
   numerada aposentada viraria erro e a IA sumiria em silencio (null). */
const WA_IA_MODELO    = 'gemini-flash-lite-latest';
/* Abaixo disto, "lead" e duvida, e na duvida a conversa fica com a Lais: o
   pior erro do sistema e o robo entrar em conversa pessoal. */
const WA_IA_CONFIANCA = 0.8;
/* Midia acima disto nem e baixada: o pedido inline do Gemini aceita ~20 MB
   e um audio de 2 minutos tem ~200 KB. Video grande fica com a Lais. */
const WA_IA_MIDIA_MAX = 8 * 1024 * 1024;
const WA_IA_MIDIAS    = ['audio', 'video', 'image'];

/* Claude Haiku para texto e imagem (07/12/2026). Imagem so nos formatos que a
   Messages API aceita; outro formato nao vai ao Claude e cai no Gemini, como
   qualquer falha do Claude. */
const WA_IA_CLAUDE_MODELO  = 'claude-haiku-5-5';
const WA_IA_CLAUDE_VERSAO  = '2026-10-21';
const WA_IA_CLAUDE_TIPOS   = ['text', 'image'];
const WA_IA_CLAUDE_IMAGENS = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

const WA_IA_INSTRUCAO = 'Você classifica a PRIMEIRA mensagem que um número desconhecido mandou para o WhatsApp da Pereira Oliveira Turismo, uma agência de viagens em grupo de Florianópolis. A mensagem pode ser texto, áudio, imagem ou vídeo.

Responda lead=true SOMENTE se a pessoa está pedindo informação sobre viagens, roteiros, excursões, pacotes, preços, datas ou vagas, como um cliente novo ou antigo que quer viajar de novo.

Responda lead=false se for: conversa pessoal ou familiar com a dona (Laís), amigo ou conhecido, relato de viagem que já aconteceu, fornecedor, prestador de serviço, vendedor oferecendo algo, cobrança, assunto de trabalho interno, saudação solta sem pedido ("oi", "bom dia"), ou qualquer coisa que você não consiga entender.

Na dúvida, lead=false. confianca vai de 0 a 1. motivo em até 10 palavras, em português.

transcricao: o que a pessoa disse ou escreveu, em português, fiel e em até 300 caracteres. Em imagem, o texto visível nela. Sem conteúdo, vazio.';

function wa_ia_set_transport($f) { $GLOBALS['WA_IA_TRANSPORT'] = $f; }

/* ['status' => int, 'body' => string] ou null (rede fora). */
function wa_ia_http($metodo, $url, $headers, $corpo = null, $timeout = 10) {
    if (!empty($GLOBALS['WA_IA_TRANSPORT'])) {
        return call_user_func($GLOBALS['WA_IA_TRANSPORT'], $metodo, $url, $headers, $corpo, $timeout);
    }
    if (!function_exists('curl_init')) return null;
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST  => $metodo,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER     => $headers,
        CURLOPT_TIMEOUT        => $timeout,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_FOLLOWLOCATION => true,
    ]);
    if ($corpo !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $corpo);
    $body = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($body === false) return null;
    return ['status' => $status, 'body' => (string) $body];
}

/* ['mime' => 'audio/ogg', 'dados' => bytes] ou null. Duas idas a Meta: o
   metadado (url, tipo, tamanho) e os bytes, as duas com o token. */
function wa_ia_baixa_midia($media_id, $token) {
    if ($media_id === '' || $token === '') return null;
    /* A mesma midia pode ser lida duas vezes na mesma mensagem (o primeiro
       contato pergunta "e lead?" e depois "o que a pessoa quer?"): baixa uma
       vez so por requisicao. So o sucesso fica guardado. */
    if (isset($GLOBALS['WA_IA_MIDIAS_LIDAS'][$media_id])) return $GLOBALS['WA_IA_MIDIAS_LIDAS'][$media_id];
    $auth = ['Authorization: Bearer ' . $token];
    $r = wa_ia_http('GET', WA_GRAPH . rawurlencode($media_id), $auth, null, 8);
    if (!$r || $r['status'] !== 200) return null;
    $meta = json_decode($r['body'], true);
    $url = (string) ($meta['url'] ?? '');
    $mime = trim(explode(';', (string) ($meta['mime_type'] ?? ''))[0]);
    if ($url === '' || $mime === '') return null;
    if ((int) ($meta['file_size'] ?? 0) > WA_IA_MIDIA_MAX) return null;
    $b = wa_ia_http('GET', $url, $auth, null, 15);
    if (!$b || $b['status'] !== 200 || $b['body'] === '' || strlen($b['body']) > WA_IA_MIDIA_MAX) return null;
    return $GLOBALS['WA_IA_MIDIAS_LIDAS'][$media_id] = ['mime' => $mime, 'dados' => $b['body']];
}

/* ['lead' => bool, 'confianca' => float, 'motivo' => string, 'transcricao' => string] ou null.

   Quem classifica (reuniao de 07/12/2026): TEXTO e IMAGEM vao ao Claude Haiku
   (chave ANTHROPIC_API_KEY); AUDIO e VIDEO seguem no Gemini, o unico dos dois
   que ouve audio. Sem a chave da Anthropic, ou com o Claude fora, texto e
   imagem caem no Gemini como antes: a IA nunca fica pior do que era. */
function wa_ia_lead($ev, $cfg = null) {
    $r = wa_ia_pede($ev, WA_IA_INSTRUCAO, wa_ia_pergunta((string) ($ev['tipo_msg'] ?? 'text'), wa_ia_texto($ev)),
        WA_IA_ESQUEMA_LEAD, $cfg);
    if ($r === null) return null;
    $out = wa_ia_veredito($r['v']);
    if ($out === null) return null;
    // Sem o conteudo da mensagem no log: so o veredito, para auditar a regua.
    error_log('wa_ia_lead: ' . $r['quem'] . ' ' . $r['tipo'] . ' lead=' . ($out['lead'] ? 'sim' : 'nao') . ' conf=' . $out['confianca'] . ' | ' . $out['motivo']);
    return $out;
}

function wa_ia_texto($ev) {
    return trim((string) ($ev['texto'] ?? '') . ' ' . (string) ($ev['legenda'] ?? ''));
}

const WA_IA_ESQUEMA_LEAD = [
    'props'    => ['lead' => 'boolean', 'confianca' => 'number', 'motivo' => 'string', 'transcricao' => 'string'],
    'required' => ['lead', 'confianca', 'motivo', 'transcricao'],
];

/* A rota comum das duas perguntas (lead e escolha): TEXTO e IMAGEM vao ao
   Claude Haiku (chave ANTHROPIC_API_KEY); AUDIO e VIDEO seguem no Gemini, o
   unico dos dois que ouve audio. Sem a chave da Anthropic, ou com o Claude
   fora, texto e imagem caem no Gemini: a IA nunca fica pior do que era.
   Devolve ['quem','tipo','v' => array decodificado] ou null. */
function wa_ia_pede($ev, $instrucao, $pergunta, $esquema, $cfg = null) {
    $cfg = $cfg ?? wa_config();
    $tipo = (string) ($ev['tipo_msg'] ?? 'text');
    $claude = (string) ($cfg['ANTHROPIC_API_KEY'] ?? '');
    $gemini = (string) ($cfg['GEMINI_API_KEY'] ?? '');
    $pro_claude = $claude !== '' && in_array($tipo, WA_IA_CLAUDE_TIPOS, true);
    if (!$pro_claude && $gemini === '') return null;

    $midia = null;
    if (in_array($tipo, WA_IA_MIDIAS, true)) {
        $midia = wa_ia_baixa_midia((string) ($ev['media_id'] ?? ''), (string) ($cfg['WA_TOKEN'] ?? ''));
        if (!$midia) return null;
    }
    $quem = 'gemini';
    $v = null;
    if ($pro_claude) {
        $quem = 'claude';
        $v = wa_ia_claude($instrucao, $pergunta, $midia, $claude, $esquema);
        if ($v === null && $gemini !== '') { $quem = 'gemini'; $v = wa_ia_gemini($instrucao, $pergunta, $midia, $gemini, $esquema); }
    } else {
        $v = wa_ia_gemini($instrucao, $pergunta, $midia, $gemini, $esquema);
    }
    if (!is_array($v)) return null;
    return ['quem' => $quem, 'tipo' => $tipo, 'v' => $v];
}

/* O JSON devolvido por qualquer dos dois, conferido campo a campo. */
function wa_ia_veredito($v) {
    if (!is_array($v) || !is_bool($v['lead'] ?? null) || !is_numeric($v['confianca'] ?? null)) return null;
    return ['lead' => $v['lead'], 'confianca' => (float) $v['confianca'], 'motivo' => (string) ($v['motivo'] ?? ''),
            'transcricao' => mb_substr(trim((string) ($v['transcricao'] ?? '')), 0, 300)];
}

function wa_ia_pergunta($tipo, $texto) {
    return 'Tipo da mensagem: ' . $tipo . '. Texto: ' . ($texto === '' ? '(nenhum)' : $texto);
}

/* Gemini: array decodificado ou null. */
function wa_ia_gemini($instrucao, $pergunta, $midia, $chave, $esquema) {
    $parts = [['text' => $pergunta]];
    if ($midia) $parts[] = ['inlineData' => ['mimeType' => $midia['mime'], 'data' => base64_encode($midia['dados'])]];
    $props = [];
    foreach ($esquema['props'] as $k => $t) {
        $props[$k] = ['type' => strtoupper($t)];
        if (isset($esquema['enum'][$k])) { $props[$k]['enum'] = $esquema['enum'][$k]; $props[$k]['format'] = 'enum'; }
    }
    $corpo = [
        'systemInstruction' => ['parts' => [['text' => $instrucao]]],
        'contents'          => [['parts' => $parts]],
        'generationConfig'  => [
            'responseMimeType' => 'application/json',
            'temperature'      => 0,
            'responseSchema'   => ['type' => 'OBJECT', 'properties' => $props, 'required' => $esquema['required']],
        ],
    ];
    $r = wa_ia_http('POST',
        'https://generativelanguage.googleapis.com/v1beta/models/' . WA_IA_MODELO . ':generateContent',
        ['Content-Type: application/json', 'x-goog-api-key: ' . $chave],
        json_encode($corpo, JSON_UNESCAPED_UNICODE), 15);
    if (!$r || $r['status'] !== 200) {
        error_log('wa_ia: Gemini ' . ($r ? $r['status'] : 'sem rede'));
        return null;
    }
    $j = json_decode($r['body'], true);
    return json_decode((string) ($j['candidates'][0]['content']['parts'][0]['text'] ?? ''), true);
}

/* Claude (Messages API por HTTP, como o Gemini: o projeto nao tem Composer no
   cPanel). Raciocinio desligado: e uma classificacao de uma linha, e pensar
   so somaria tempo e custo. Sem `temperature`: o Haiku 5.5 recusa parametro
   de amostragem. A saida vem presa ao esquema (output_config.format). */
function wa_ia_claude($instrucao, $pergunta, $midia, $chave, $esquema) {
    $conteudo = [];
    if ($midia) {
        if (!in_array($midia['mime'], WA_IA_CLAUDE_IMAGENS, true)) return null;
        $conteudo[] = ['type' => 'image', 'source' => ['type' => 'base64', 'media_type' => $midia['mime'], 'data' => base64_encode($midia['dados'])]];
    }
    $conteudo[] = ['type' => 'text', 'text' => $pergunta];
    $props = [];
    foreach ($esquema['props'] as $k => $t) {
        $props[$k] = ['type' => $t];
        if (isset($esquema['enum'][$k])) $props[$k]['enum'] = $esquema['enum'][$k];
    }
    $corpo = [
        'model'         => WA_IA_CLAUDE_MODELO,
        'max_tokens'    => 400,
        'thinking'      => ['type' => 'disabled'],
        'system'        => $instrucao,
        'messages'      => [['role' => 'user', 'content' => $conteudo]],
        'output_config' => ['format' => ['type' => 'json_schema', 'schema' => [
            'type' => 'object',
            'properties' => $props,
            'required' => $esquema['required'],
            'additionalProperties' => false,
        ]]],
    ];
    $r = wa_ia_http('POST', 'https://api.anthropic.com/v1/messages',
        ['Content-Type: application/json', 'x-api-key: ' . $chave, 'anthropic-version: ' . WA_IA_CLAUDE_VERSAO],
        json_encode($corpo, JSON_UNESCAPED_UNICODE), 15);
    if (!$r || $r['status'] !== 200) {
        error_log('wa_ia: Claude ' . ($r ? $r['status'] : 'sem rede'));
        return null;
    }
    $j = json_decode($r['body'], true);
    if (($j['stop_reason'] ?? '') !== 'end_turn') return null;   // refusal, max_tokens: sem veredito
    foreach ((array) ($j['content'] ?? []) as $b) {
        if (($b['type'] ?? '') === 'text') return json_decode((string) ($b['text'] ?? ''), true);
    }
    return null;
}

/* A regua: true so com lead confiante, false para o resto, null sem veredito. */
function wa_ia_aceita($v) {
    if (!is_array($v)) return null;
    return $v['lead'] === true && $v['confianca'] >= WA_IA_CONFIANCA;
}

/* A transcricao da midia que a IA acabou de ouvir, para os atalhos do card
   inicial ("quero o roteiro da Grecia" falado pula para a Grecia, como se
   tivesse sido escrito). Vale so para a MESMA mensagem (wamid), so para midia
   e so quando a IA aceitou como lead. Quem grava o veredito e wa_parece_lead. */
function wa_ia_transcricao($ev) {
    $x = $GLOBALS['WA_IA_VEREDITO'] ?? null;
    $wamid = (string) ($ev['wamid'] ?? '');
    if (!is_array($x) || $wamid === '' || ($x['wamid'] ?? '') !== $wamid) return '';
    if (!in_array($ev['tipo_msg'] ?? '', WA_IA_MIDIAS, true)) return '';
    if (wa_ia_aceita($x['v'] ?? null) !== true) return '';
    return trim((string) ($x['v']['transcricao'] ?? ''));
}

/* ============================================================
   A IA QUE ESCOLHE A SAIDA (08/12/2026, pedido do Fabiano e da Lais).

   O fluxo so entendia botao e palavra exata: "gostei, como funciona para
   reservar?" depois do PDF caia calado na equipe. Agora, com a conversa
   num card que espera (ou na pausa antes da pergunta), a IA le a mensagem e
   aponta UMA das saidas que o fluxo oferece ali. Ela continua sem escrever
   nada ao cliente: quem responde sao os cards da Lais. Saida fora da lista
   devolve null, e o motor segue a regra de antes.
============================================================ */

const WA_IA_INSTRUCAO_ESCOLHA = 'Você lê a resposta de um cliente numa conversa de WhatsApp com o assistente virtual da Pereira Oliveira Turismo, uma agência de viagens em grupo de Florianópolis. A mensagem pode ser texto, áudio, imagem ou vídeo.

Você recebe a última mensagem do assistente e as saídas possíveis da conversa. Escolha a saída que corresponde ao que o cliente quis dizer. Você não responde ao cliente, só escolhe a saída.

Regras:
- Interesse claro em seguir com a viagem (gostei, quero ir, como faço para reservar, como pago, quero garantir minha vaga, pode me inscrever) é a saída de quem aceita a data ou quer seguir, quando ela existir. Se não existir, é falar com a equipe.
- Quem diz que a data não serve, que não pode nesse período, que gostaria de outras datas ou pergunta se há outra data ("só tem essa data?") escolhe a saída de outras datas, quando ela existir.
- Pergunta sobre a viagem que o PDF já enviado responde (valores, preço para casal ou individual, datas, o que está incluído, hotéis, formas de pagamento, roteiro dia a dia, "quero mais informações") é a saída material, quando ela existir.
- Pergunta que nenhuma saída responde (documentos, visto, saúde, um pedido especial, ou as perguntas acima quando a saída material não existir) é falar com a equipe.
- Pedido de uma viagem específica só quando o cliente nomeia ou descreve essa viagem.
- Pedido genérico de informações, valores, preços, orçamento ou roteiros, sem nomear uma viagem e sem a conversa ser sobre uma viagem, é a saída que mostra as viagens (o botão que leva à lista ou a saída de outras viagens).
- Achar caro, dizer que está fora do orçamento ou que agora não dá é falar com a equipe, nunca cortesia.
- cortesia só quando a mensagem for apenas agradecimento, cumprimento, emoji ou reação, sem pedido nenhum.
- Mensagem que você não entende, ou sem relação com viagens e com a conversa, é "nenhuma".

confianca vai de 0 a 1. motivo em até 10 palavras, em português. transcricao: o que o cliente disse ou escreveu, fiel, em até 300 caracteres; em imagem, o texto visível nela.';

/* ['saida' => chave, 'confianca' => float, 'motivo' => string, 'transcricao' => string] ou null.
   $saidas: chave => descricao. A chave volta como veio; "nenhuma" e sempre
   aceita. $contexto: linha livre (a viagem da conversa), pode ser vazia. */
function wa_ia_escolhe($ev, $pergunta, $saidas, $contexto = '', $cfg = null) {
    if (!is_array($saidas) || !$saidas) return null;
    $tipo = (string) ($ev['tipo_msg'] ?? 'text');
    $texto = wa_ia_texto($ev);
    if ($texto === '' && !in_array($tipo, WA_IA_MIDIAS, true)) return null;
    $chaves = array_map('strval', array_keys($saidas));
    $enum = array_values(array_unique(array_merge($chaves, ['nenhuma'])));
    $linhas = [];
    foreach ($saidas as $k => $d) $linhas[] = '- ' . $k . ': ' . $d;
    $p = 'Última mensagem do assistente: ' . trim((string) $pergunta) . "\n"
       . (trim((string) $contexto) !== '' ? trim((string) $contexto) . "\n" : '')
       . "Saídas possíveis:\n" . implode("\n", $linhas) . "\n- nenhuma: não dá para saber o que o cliente quer\n\n"
       . wa_ia_pergunta($tipo, $texto);
    $esquema = [
        'props'    => ['saida' => 'string', 'confianca' => 'number', 'motivo' => 'string', 'transcricao' => 'string'],
        'required' => ['saida', 'confianca', 'motivo', 'transcricao'],
        'enum'     => ['saida' => $enum],
    ];
    $r = wa_ia_pede($ev, WA_IA_INSTRUCAO_ESCOLHA, $p, $esquema, $cfg);
    if ($r === null) return null;
    $v = $r['v'];
    $saida = (string) ($v['saida'] ?? '');
    if (!in_array($saida, $enum, true) || !is_numeric($v['confianca'] ?? null)) return null;
    $out = ['saida' => $saida, 'confianca' => (float) $v['confianca'], 'motivo' => (string) ($v['motivo'] ?? ''),
            'transcricao' => mb_substr(trim((string) ($v['transcricao'] ?? '')), 0, 300)];
    // Sem o conteudo da mensagem no log: so a escolha, para auditar.
    error_log('wa_ia_escolhe: ' . $r['quem'] . ' ' . $r['tipo'] . ' saida=' . $saida . ' conf=' . $out['confianca'] . ' | ' . $out['motivo']);
    return $out;
}
