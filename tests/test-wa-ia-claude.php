<?php
/* lib/wa-ia.php (08/12/2026): texto e imagem vao ao Claude Haiku; audio e video
   seguem no Gemini; Claude fora ou sem chave cai no Gemini. Nenhum teste toca a
   rede: tudo passa pelo transporte injetado. */
require_once __DIR__ . '/../lib/wa-ia.php';

function ok($c, $m) { if (!$c) { fwrite(STDERR, "ASSERT: $m\n"); exit(1); } }

$CHAMADAS = [];
$RESPOSTAS = [];
wa_ia_set_transport(function ($metodo, $url, $headers, $corpo, $timeout) {
    $GLOBALS['CHAMADAS'][] = compact('metodo', 'url', 'headers', 'corpo', 'timeout');
    return array_shift($GLOBALS['RESPOSTAS']);
});
function claude($obj, $stop = 'end_turn') {
    return ['status' => 200, 'body' => json_encode(['stop_reason' => $stop,
        'content' => [['type' => 'text', 'text' => json_encode($obj)]]])];
}
function gemini($obj) {
    return ['status' => 200, 'body' => json_encode(['candidates' => [['content' => ['parts' => [['text' => json_encode($obj)]]]]]])];
}
$CFG = ['ANTHROPIC_API_KEY' => 'chave-claude-teste-1234567890', 'GEMINI_API_KEY' => 'chave-gemini-teste-123456', 'WA_TOKEN' => 'token-wa-teste'];
function ev($tipo, $texto = '', $extra = []) {
    return array_merge(['tipo' => 'mensagem', 'wa_id' => '+5548900000001', 'wamid' => 'w1', 'tipo_msg' => $tipo,
        'texto' => $texto, 'nome' => 'X', 'ad_id' => null, 'ctwa_clid' => null, 'ts' => 0], $extra);
}
function zera() { $GLOBALS['CHAMADAS'] = []; $GLOBALS['RESPOSTAS'] = []; }
$ehClaude = fn($c) => $c['url'] === 'https://api.anthropic.com/v1/messages';
$ehGemini = fn($c) => strpos($c['url'], 'generativelanguage.googleapis.com') !== false;

// --- texto: uma chamada, ao Claude, no Haiku, com chave no cabecalho
zera();
$RESPOSTAS[] = claude(['lead' => true, 'confianca' => 0.95, 'motivo' => 'pede valores', 'transcricao' => '']);
$r = wa_ia_lead(ev('text', 'Quanto custa a Grecia?'), $CFG);
ok($r === ['lead' => true, 'confianca' => 0.95, 'motivo' => 'pede valores', 'transcricao' => ''], 'le o veredito do Claude');
ok(count($CHAMADAS) === 1 && $ehClaude($CHAMADAS[0]), 'uma chamada so, ao Claude');
$c = json_decode($CHAMADAS[0]['corpo'], true);
ok($c['model'] === 'claude-haiku-5-5', 'no Haiku 5.5');
ok(($c['thinking'] ?? null) === ['type' => 'disabled'], 'raciocinio desligado (classificacao de uma linha)');
ok(!array_key_exists('temperature', $c) && !array_key_exists('top_p', $c), 'sem parametro de amostragem (o Haiku 5.5 recusa)');
ok($c['system'] === WA_IA_INSTRUCAO, 'a mesma instrucao do Gemini');
ok(($c['output_config']['format']['type'] ?? '') === 'json_schema', 'saida presa ao esquema');
ok(($c['output_config']['format']['schema']['required'] ?? []) === ['lead', 'confianca', 'motivo', 'transcricao'], 'com os 4 campos');
ok(($c['output_config']['format']['schema']['additionalProperties'] ?? null) === false, 'e nada alem deles');
ok(strpos(json_encode($c, JSON_UNESCAPED_UNICODE), 'Quanto custa a Grecia?') !== false, 'o texto vai no pedido');
ok(in_array('x-api-key: chave-claude-teste-1234567890', $CHAMADAS[0]['headers'], true), 'chave no cabecalho');
ok(in_array('anthropic-version: 2026-10-21', $CHAMADAS[0]['headers'], true), 'com a versao da API');
ok(strpos($CHAMADAS[0]['url'], 'chave-claude') === false, 'a chave nunca na URL');

// --- imagem: baixa da Meta e manda ao Claude em base64
zera();
$RESPOSTAS[] = ['status' => 200, 'body' => json_encode(['url' => 'https://x/i', 'mime_type' => 'image/jpeg', 'file_size' => 10])];
$RESPOSTAS[] = ['status' => 200, 'body' => 'IMG'];
$RESPOSTAS[] = claude(['lead' => true, 'confianca' => 0.9, 'motivo' => 'print do anuncio', 'transcricao' => 'Grecia 2027']);
$r = wa_ia_lead(ev('image', '', ['media_id' => 'MID4', 'legenda' => 'quero esse']), $CFG);
ok($r['transcricao'] === 'Grecia 2027', 'imagem classificada pelo Claude');
ok(count($CHAMADAS) === 3 && $ehClaude($CHAMADAS[2]), 'meta, meta, claude');
$img = json_decode($CHAMADAS[2]['corpo'], true)['messages'][0]['content'][0];
ok($img === ['type' => 'image', 'source' => ['type' => 'base64', 'media_type' => 'image/jpeg', 'data' => base64_encode('IMG')]], 'imagem em base64 com o tipo');
ok(strpos($CHAMADAS[2]['corpo'], 'quero esse') !== false, 'legenda junto');

// --- audio e video: Gemini, mesmo com a chave do Claude
zera();
$RESPOSTAS[] = ['status' => 200, 'body' => json_encode(['url' => 'https://x/a', 'mime_type' => 'audio/ogg; codecs=opus', 'file_size' => 50])];
$RESPOSTAS[] = ['status' => 200, 'body' => 'AUD'];
$RESPOSTAS[] = gemini(['lead' => true, 'confianca' => 0.9, 'motivo' => 'pede roteiro', 'transcricao' => 'quero a Grecia']);
$r = wa_ia_lead(ev('audio', '', ['media_id' => 'MA']), $CFG);
ok($r['transcricao'] === 'quero a Grecia' && $ehGemini($CHAMADAS[2]), 'audio vai ao Gemini');
ok(!array_filter($CHAMADAS, $ehClaude), 'e nunca ao Claude');

// --- Claude fora: cai no Gemini
zera();
$RESPOSTAS[] = ['status' => 529, 'body' => '{"type":"error"}'];
$RESPOSTAS[] = gemini(['lead' => false, 'confianca' => 0.8, 'motivo' => 'conversa pessoal', 'transcricao' => '']);
$r = wa_ia_lead(ev('text', 'Lais, e a viagem do pai?'), $CFG);
ok($r['lead'] === false && count($CHAMADAS) === 2 && $ehClaude($CHAMADAS[0]) && $ehGemini($CHAMADAS[1]), 'Claude 529 cai no Gemini');

// --- recusa ou corte do Claude: sem veredito dele, cai no Gemini
zera();
$RESPOSTAS[] = claude(['lead' => true, 'confianca' => 1, 'motivo' => 'x', 'transcricao' => ''], 'refusal');
$RESPOSTAS[] = gemini(['lead' => true, 'confianca' => 0.9, 'motivo' => 'pede datas', 'transcricao' => '']);
ok(wa_ia_lead(ev('text', 'datas?'), $CFG)['motivo'] === 'pede datas', 'stop_reason diferente de end_turn nao vale');

// --- sem Gemini e com Claude fora: null (o motor segue a regra antiga)
zera();
$RESPOSTAS[] = null;
ok(wa_ia_lead(ev('text', 'viagem'), ['ANTHROPIC_API_KEY' => 'k-claude-1234567890']) === null, 'Claude sem rede e sem Gemini: null');
ok(count($CHAMADAS) === 1, 'uma tentativa so');

// --- sem chave do Claude: tudo como antes (Gemini)
zera();
$RESPOSTAS[] = gemini(['lead' => true, 'confianca' => 0.9, 'motivo' => 'x', 'transcricao' => '']);
wa_ia_lead(ev('text', 'viagem'), ['GEMINI_API_KEY' => 'g-1234567890']);
ok(count($CHAMADAS) === 1 && $ehGemini($CHAMADAS[0]), 'sem chave da Anthropic, Gemini');

// --- audio sem Gemini: nao ha quem ouca
zera();
ok(wa_ia_lead(ev('audio', '', ['media_id' => 'M']), ['ANTHROPIC_API_KEY' => 'k-claude-1234567890']) === null && !$CHAMADAS,
   'audio sem chave do Gemini: null, sem rede');

// --- imagem em formato que o Claude nao le: vai ao Gemini
zera();
$RESPOSTAS[] = ['status' => 200, 'body' => json_encode(['url' => 'https://x/h', 'mime_type' => 'image/heic', 'file_size' => 10])];
$RESPOSTAS[] = ['status' => 200, 'body' => 'HEIC'];
$RESPOSTAS[] = gemini(['lead' => false, 'confianca' => 0.9, 'motivo' => 'foto pessoal', 'transcricao' => '']);
wa_ia_lead(ev('image', '', ['media_id' => 'MH']), $CFG);
ok(count($CHAMADAS) === 3 && $ehGemini($CHAMADAS[2]), 'heic vai direto ao Gemini, sem chamar o Claude');

echo "test-wa-ia-claude OK\n";
