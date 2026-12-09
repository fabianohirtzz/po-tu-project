<?php
/* O motor com a IA escolhendo a saida (08/12/2026). Caso real: depois do PDF,
   na pausa antes da pergunta das datas, "gostei, como funciona para reservar
   o passeio?" foi calado para a equipe e o cliente ficou sem resposta. */
require __DIR__ . '/../lib/wa-motor.php';
require __DIR__ . '/fixtures/fluxo-motor.php';

function ok($cond, $msg) { if (!$cond) { fwrite(STDERR, "ASSERT: $msg\n"); exit(1); } }

wa_db_set_transport(function ($metodo, $url, $corpo) {
    fwrite(STDERR, "ASSERT: chamada de banco nao simulada: $metodo $url\n"); exit(1);
});

$WA = '+5548900000001';
function ev($texto, $extra = []) {
    global $WA;
    return array_merge(['tipo' => 'mensagem', 'wa_id' => $WA, 'wamid' => 'wamid.' . md5($texto . mt_rand()),
        'tipo_msg' => 'text', 'texto' => $texto, 'nome' => 'Maria', 'ad_id' => null, 'ctwa_clid' => null, 'ts' => time()], $extra);
}
function clica($id, $tipo_msg = 'button_reply') { return ev($id, ['tipo_msg' => $tipo_msg]); }
function conv() { return $GLOBALS['DB']['po_wa_conversas'][0]; }
function textos() { return array_map(function ($e) { return (string) ($e[2] ?? ''); }, $GLOBALS['ENVIADAS']); }
/* A IA de mentira: devolve a saida pedida e guarda o que lhe perguntaram. */
function ia($saida, $conf = 0.9) {
    $GLOBALS['IA_PEDIDOS'] = [];
    wa_motor_set_deps(['ia_escolhe' => function ($ev, $pergunta, $saidas) use ($saida, $conf) {
        $GLOBALS['IA_PEDIDOS'][] = ['pergunta' => $pergunta, 'saidas' => $saidas];
        return $saida === null ? null : ['saida' => $saida, 'confianca' => $conf, 'motivo' => 'x', 'transcricao' => ''];
    }]);
}
function inicio($pausa) {
    $GLOBALS['DB'] = fx_banco_inicial(); $GLOBALS['ENVIADAS'] = []; $GLOBALS['QUERIES'] = [];
    $GLOBALS['DB']['po_wa_fluxo_versoes'][0]['grafo']['cards']['data']['config']['atraso_min'] = $pausa;
    fx_instala();
    wa_motor_set_anuncios([]);
    ia(null);
    wa_processar(ev('oi queria saber da Turquia'));
    wa_processar(clica('rot'));
    $r = wa_processar(clica('turquia', 'list_reply'));
    $GLOBALS['ENVIADAS'] = [];
    return $r;
}

/* 1. Na pausa: quem quer reservar segue o botao de quem aceita a data */
ok(inicio(60) === 'agendado', 'a conversa para na pausa antes da pergunta');
ia('op_sim');
$acao = wa_processar(ev('gostei, como funciona para reservar o passeio?'));
ok($acao === 'agendado_ia', "a mensagem da pausa e interpretada (deu: $acao)");
ok(strpos($IA_PEDIDOS[0]['pergunta'], 'A data') === 0 && isset($IA_PEDIDOS[0]['saidas']['op_sim'], $IA_PEDIDOS[0]['saidas']['op_nao']),
   'a IA le a pergunta que ia sair e as saidas dela');
ok(count($ENVIADAS) === 1 && $ENVIADAS[0][0] === 'buttons' && $ENVIADAS[0][2] === 'Ja viajou em grupo?',
   'seguiu o caminho do sim: a proxima pergunta saiu, a da data nao (veio: ' . json_encode(textos()) . ')');
ok($DB['po_leads'][0]['status'] === 'atendimento' && $DB['po_leads'][0]['qualif_data'] === true, 'a ficha foi qualificada como no clique');
ok(conv()['estado'] === 'aguardando' && conv()['card_atual'] === 'grupo' && conv()['agendado_at'] === null, 'a pergunta agendada foi cancelada');

/* 2. Na pausa, IA fora do ar: vai para a equipe AVISANDO o cliente */
inicio(60);
ia(null);
$acao = wa_processar(ev('qual o valor no quarto individual?'));
ok($acao === 'agendado_humano', "sem IA, equipe (deu: $acao)");
ok(textos() === ['Ja chamo a equipe.'], 'o cliente recebe o aviso do card humano, nunca o silencio (veio: ' . json_encode(textos()) . ')');
ok(conv()['estado'] === 'humano', 'a conversa fica com a equipe');

/* 3. Na pausa, so agradeceu (pela IA): nada muda */
inicio(60);
ia('cortesia');
ok(wa_processar(ev('🙏🏻 que lindo')) === 'agendado_cortesia' && $ENVIADAS === [] && conv()['estado'] === 'agendado', 'cortesia mantem a pausa');

/* 4. Pergunta respondida por texto: outras datas */
inicio(0);
ia('op_nao');
$acao = wa_processar(ev('nesse periodo eu nao consigo ir'));
ok(textos() === ['Entendo. Quando houver outra data, avisamos.'], 'texto livre segue o botao que a IA apontou (veio: ' . json_encode(textos()) . ')');
ok($DB['po_leads'][0]['status'] === 'perdido', 'e marca como o clique marcaria');

/* 5. Cortesia com a pergunta aberta: nada sai, a pergunta continua valendo */
inicio(0);
ia('cortesia');
ok(wa_processar(ev('obrigada pelo material')) === 'cortesia' && $ENVIADAS === [] && conv()['card_atual'] === 'data', 'cortesia nao repete a pergunta');

/* 6. Clique nunca passa pela IA */
inicio(0);
ia('equipe');
wa_processar(clica('nao'));
ok($IA_PEDIDOS === [] && textos() === ['Entendo. Quando houver outra data, avisamos.'], 'clique segue o botao, sem IA');

/* 7. Nada que a IA reconheca: equipe com aviso, nunca o "nao entendi" em laco */
inicio(0);
ia('nenhuma');
wa_processar(ev('kkkk'));
ok(textos() === ['Ja chamo a equipe.'] && conv()['estado'] === 'humano', 'nenhuma: card humano');

/* 8. Volta a escrever logo depois do fim: sem boas-vindas de novo */
inicio(0);
ia('op_nao');
wa_processar(ev('nao posso nessa data'));            // termina a conversa (card fim)
ok(conv()['estado'] === 'encerrado', 'conversa encerrada');
$ENVIADAS = [];
ia('op_rot');
wa_processar(ev('quero ver as outras viagens de voces'));
ok(!array_filter(textos(), function ($t) { return strpos($t, 'Oi') === 0; }), 'nas ultimas 24h nao ha boas-vindas de novo (veio: ' . json_encode(textos()) . ')');
ok(($ENVIADAS[0][0] ?? '') === 'list', 'foi direto ao que pediu: a lista');

/* 9. Mais de 24h depois: boas-vindas como sempre */
inicio(0);
ia('op_nao');
wa_processar(ev('nao posso nessa data'));
$DB['po_wa_conversas'][0]['updated_at'] = gmdate('c', time() - 2 * 86400);
$ENVIADAS = [];
ia('op_rot');
wa_processar(ev('quero ver as outras viagens de voces'));
ok(strpos(textos()[0] ?? '', 'Oi') === 0, 'depois de 24h a conversa recomeca pelas boas-vindas (veio: ' . json_encode(textos()) . ')');

/* 10. Audio perguntando por viagem SEM DATA depois das boas-vindas (caso real
   de 08/12: "tem viagem pra Turquia?" falado foi para a equipe). */
$DB = fx_banco_inicial(); $ENVIADAS = []; $QUERIES = [];
$gr = &$DB['po_wa_fluxo_versoes'][0]['grafo'];
$gr['cards']['boas']['config']['atalhos'] = [['tipo' => 'destino', 'destino' => 'sd', 'palavras' => [], 'saudacao' => 'Ola! Deixe eu ver.']];
$gr['cards']['sd'] = fx_card('sd', 'botoes', ['texto' => 'Ainda nao temos data aberta para {destino}. Quer entrar na lista de espera?',
    'opcoes' => [['id' => 'sd_sim', 'rotulo' => 'Sim, quero', 'destino' => 'hum']]]);
unset($gr);
fx_instala();
wa_motor_set_anuncios([]);
wa_motor_set_deps(['destinos' => function () { return [['nome' => 'Japão', 'palavras' => 'japao']]; }]);
ia(null);
wa_processar(ev('oi, quero saber das viagens'));
ok(conv()['card_atual'] === 'boas', 'boas-vindas enviadas');
$ENVIADAS = [];
ia('equipe');
$GLOBALS['IA_TRANSCRICAO'] = 'voces tem viagem pro Japao?';
wa_motor_set_deps(['ia_escolhe' => function () { return ['saida' => 'equipe', 'confianca' => 0.9, 'motivo' => 'x', 'transcricao' => 'voces tem viagem pro Japao?']; }]);
wa_processar(ev('', ['tipo_msg' => 'audio', 'media_id' => 'M1']));
ok(textos() === ['Ainda nao temos data aberta para Japão. Quer entrar na lista de espera?'],
   'audio pedindo destino sem data recebe a lista de espera, nao a equipe (veio: ' . json_encode(textos()) . ')');
ok(conv()['estado'] === 'aguardando' && conv()['card_atual'] === 'sd', 'a conversa segue com o robo');

/* 11. Primeiro contato ILEGIVEL (caso real de 09/12): o lead do anuncio do
   Vietna escreveu "gostaria de saber mais sobre o grupo para o Vietna", a Meta
   entregou so um `unsupported` vazio (sem texto, sem anuncio) e o robo mandou
   "Como podemos ajudar?". Sem nada para ler, o pedido e o de quem quer uma
   viagem: vai direto para a lista, com a saudacao do atalho de roteiro. */
$DB = fx_banco_inicial(); $ENVIADAS = []; $QUERIES = [];
$DB['po_wa_fluxo_versoes'][0]['grafo']['cards']['boas']['config']['atalhos'] = [
    ['tipo' => 'roteiro', 'destino' => 'lista', 'palavras' => [], 'saudacao' => 'Ola! Bem-vindo a agencia.']];
fx_instala();
wa_motor_set_anuncios([]);
ia(null);
wa_motor_set_deps(['parece_lead' => 'wa_parece_lead', 'pausa' => function () {}]);
$acao = wa_processar(ev('', ['tipo_msg' => 'unsupported']));
ok(textos()[0] === 'Ola! Bem-vindo a agencia.' && ($ENVIADAS[1][0] ?? '') === 'list',
   'ilegivel: saudacao e a lista de viagens, nunca o "sobre o que quer falar" (veio: ' . json_encode(textos()) . ", acao $acao)");
ok(conv()['card_atual'] === 'lista' && conv()['estado'] === 'aguardando', 'a conversa espera a escolha da viagem');

/* 11c. "oi" legivel continua nas boas-vindas: a regra e so para o ilegivel */
$DB = fx_banco_inicial(); $ENVIADAS = []; $QUERIES = [];
fx_instala();
wa_motor_set_anuncios([]);
ia(null);
wa_processar(ev('oi, quero saber das viagens'));
ok(conv()['card_atual'] === 'boas', 'texto legivel segue para as boas-vindas');

echo "test-wa-motor-ia OK\n";
