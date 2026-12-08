<?php
/* wa_ia_escolhe (08/12/2026): a IA le a resposta do cliente e escolhe UMA das
   saidas que o fluxo oferece naquele ponto. Ela nunca responde ao cliente: so
   aponta a saida, e quem decide a rota e o fluxo. Nenhum teste toca a rede. */
require_once __DIR__ . '/../lib/wa-ia.php';

function ok($c, $m) { if (!$c) { fwrite(STDERR, "ASSERT: $m\n"); exit(1); } }

$CHAMADAS = [];
$RESPOSTAS = [];
wa_ia_set_transport(function ($metodo, $url, $headers, $corpo, $timeout) {
    $GLOBALS['CHAMADAS'][] = compact('metodo', 'url', 'headers', 'corpo', 'timeout');
    return array_shift($GLOBALS['RESPOSTAS']);
});
function claude($obj) {
    return ['status' => 200, 'body' => json_encode(['stop_reason' => 'end_turn',
        'content' => [['type' => 'text', 'text' => json_encode($obj)]]])];
}
function gemini($obj) {
    return ['status' => 200, 'body' => json_encode(['candidates' => [['content' => ['parts' => [['text' => json_encode($obj)]]]]]])];
}
function zera() { $GLOBALS['CHAMADAS'] = []; $GLOBALS['RESPOSTAS'] = []; }
function ev($tipo, $texto = '', $extra = []) {
    return array_merge(['tipo' => 'mensagem', 'wa_id' => '+5548900000001', 'wamid' => 'w1', 'tipo_msg' => $tipo,
        'texto' => $texto, 'nome' => 'X', 'ts' => 0], $extra);
}
$CFG = ['ANTHROPIC_API_KEY' => 'chave-claude-teste-1234567890', 'GEMINI_API_KEY' => 'chave-gemini-teste-123456', 'WA_TOKEN' => 'tk'];
$SAIDAS = ['op_d_sim' => 'Botão "Posso nessa data"', 'op_d_nao' => 'Botão "Prefiro outras datas"', 'equipe' => 'Falar com a equipe'];
$PERG = 'As datas previstas para essa viagem seriam convenientes para você?';

// --- texto: Claude, com as saidas no pedido e presas no esquema
zera();
$RESPOSTAS[] = claude(['saida' => 'op_d_sim', 'confianca' => 0.92, 'motivo' => 'quer reservar', 'transcricao' => '']);
$r = wa_ia_escolhe(ev('text', 'gostei, como funciona para reservar o passeio?'), $PERG, $SAIDAS, 'Viagem: Norte Italiano', $CFG);
ok($r === ['saida' => 'op_d_sim', 'confianca' => 0.92, 'motivo' => 'quer reservar', 'transcricao' => ''], 'le a escolha');
ok(count($CHAMADAS) === 1 && $CHAMADAS[0]['url'] === 'https://api.anthropic.com/v1/messages', 'uma chamada, ao Claude');
$c = json_decode($CHAMADAS[0]['corpo'], true);
ok($c['system'] === WA_IA_INSTRUCAO_ESCOLHA, 'instrucao propria da escolha');
$enum = $c['output_config']['format']['schema']['properties']['saida']['enum'] ?? null;
ok($enum === ['op_d_sim', 'op_d_nao', 'equipe', 'nenhuma'], 'as saidas e "nenhuma" no enum');
$p = $c['messages'][0]['content'][0]['text'];
ok(strpos($p, $PERG) !== false, 'a pergunta do robo vai no pedido');
ok(strpos($p, '- op_d_nao: Botão "Prefiro outras datas"') !== false, 'cada saida com a descricao');
ok(strpos($p, 'Viagem: Norte Italiano') !== false, 'o contexto vai junto');
ok(strpos($p, 'gostei, como funciona') !== false, 'a mensagem do cliente vai junto');

// --- saida fora da lista: sem veredito (null), nunca uma rota inventada
zera();
$RESPOSTAS[] = claude(['saida' => 'op_inventada', 'confianca' => 0.99, 'motivo' => 'x', 'transcricao' => '']);
ok(wa_ia_escolhe(ev('text', 'sim'), $PERG, $SAIDAS, '', $CFG) === null, 'saida inventada: null');

// --- "nenhuma" e resposta valida
zera();
$RESPOSTAS[] = claude(['saida' => 'nenhuma', 'confianca' => 0.9, 'motivo' => 'assunto pessoal', 'transcricao' => '']);
ok(wa_ia_escolhe(ev('text', 'e o jogo ontem?'), $PERG, $SAIDAS, '', $CFG)['saida'] === 'nenhuma', 'nenhuma passa');

// --- audio: Gemini, com o enum no esquema dele
zera();
$RESPOSTAS[] = ['status' => 200, 'body' => json_encode(['url' => 'https://x/a', 'mime_type' => 'audio/ogg', 'file_size' => 10])];
$RESPOSTAS[] = ['status' => 200, 'body' => 'AUD'];
$RESPOSTAS[] = gemini(['saida' => 'op_d_nao', 'confianca' => 0.85, 'motivo' => 'outras datas', 'transcricao' => 'nao posso em maio']);
$r = wa_ia_escolhe(ev('audio', '', ['media_id' => 'MAUD']), $PERG, $SAIDAS, '', $CFG);
ok($r['saida'] === 'op_d_nao' && $r['transcricao'] === 'nao posso em maio', 'audio interpretado pelo Gemini');
$g = json_decode($CHAMADAS[2]['corpo'], true);
ok(($g['generationConfig']['responseSchema']['properties']['saida']['enum'] ?? null) === ['op_d_sim', 'op_d_nao', 'equipe', 'nenhuma'], 'enum no Gemini');

// --- a mesma midia nao e baixada duas vezes na mesma requisicao
zera();
$RESPOSTAS[] = gemini(['saida' => 'equipe', 'confianca' => 0.9, 'motivo' => 'x', 'transcricao' => '']);
wa_ia_escolhe(ev('audio', '', ['media_id' => 'MAUD']), $PERG, $SAIDAS, '', $CFG);
ok(count($CHAMADAS) === 1, 'midia ja lida: so a chamada da IA');

// --- sem chave nenhuma: null, sem rede
zera();
ok(wa_ia_escolhe(ev('text', 'sim'), $PERG, $SAIDAS, '', []) === null && !$CHAMADAS, 'sem chave: null');
// --- sem saidas: null, sem rede
ok(wa_ia_escolhe(ev('text', 'sim'), $PERG, [], '', $CFG) === null && !$CHAMADAS, 'sem saidas: null');
// --- mensagem vazia e sem midia: null, sem rede
ok(wa_ia_escolhe(ev('text', '  '), $PERG, $SAIDAS, '', $CFG) === null && !$CHAMADAS, 'vazia: null');

// --- confianca fora do formato: null
zera();
$RESPOSTAS[] = claude(['saida' => 'equipe', 'confianca' => 'alta', 'motivo' => 'x', 'transcricao' => '']);
ok(wa_ia_escolhe(ev('text', 'oi'), $PERG, $SAIDAS, '', $CFG) === null, 'confianca nao numerica: null');

echo "test-wa-ia-escolha OK\n";
