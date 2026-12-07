<?php
/* Ajustes da reuniao de 07/12/2026:
   - card com pausa (`config.atraso_min`): a cadeia para ANTES dele, a conversa
     fica `agendado` e o cron o envia depois, so entre 9h e 20h;
   - quem escreve durante a pausa vai para a equipe (salvo cortesia);
   - primeiro contato ilegivel seguido de outra mensagem (rajada) nao responde;
   - `opcao_nao` deixa o "nao" digitado valer em card de 3 botoes;
   - regra 19 do validador. */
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
function com_pausa($min) {
    $GLOBALS['DB'] = fx_banco_inicial(); $GLOBALS['ENVIADAS'] = []; $GLOBALS['QUERIES'] = [];
    $GLOBALS['DB']['po_wa_fluxo_versoes'][0]['grafo']['cards']['data']['config']['atraso_min'] = $min;
    fx_instala();
    wa_motor_set_anuncios([]);
}
function conv() { return $GLOBALS['DB']['po_wa_conversas'][0]; }
function ate_o_pdf() {
    wa_processar(ev('oi queria saber da Turquia'));
    wa_processar(clica('rot'));
    $GLOBALS['ENVIADAS'] = [];
    return wa_processar(clica('turquia', 'list_reply'));
}

/* 1. A cadeia para antes do card com pausa */
com_pausa(60);
$acao = ate_o_pdf();
ok($acao === 'agendado', "o PDF sai e a cadeia para na pausa (deu: $acao)");
ok(count($ENVIADAS) === 1 && $ENVIADAS[0][0] === 'doc', 'so o PDF sai; a pergunta da data espera (veio: ' . json_encode(array_column($ENVIADAS, 0)) . ')');
$c = conv();
ok($c['estado'] === 'agendado' && $c['card_atual'] === 'data', 'conversa agendada no card da pergunta');
$quando = strtotime((string) $c['agendado_at']);
ok($quando >= time() + 59 * 60 && wa_em_horario($quando), 'agendada para 1h depois, ajustada ao horario permitido');
ok($quando === wa_horario_permitido($quando), 'agendado_at ja e um horario permitido');
ok($c['roteiro_slug'] === 'turquia' && $DB['po_leads'][0]['interesses'] === ['turquia'], 'o roteiro e o interesse ficam gravados antes da pausa');

/* 2. Cortesia durante a pausa: nada muda */
$ENVIADAS = [];
$acao = wa_processar(ev('Obrigada!'));
ok($acao === 'agendado_cortesia', "obrigada durante a pausa e so cortesia (deu: $acao)");
ok($ENVIADAS === [] && conv()['estado'] === 'agendado', 'nada sai e a pergunta continua agendada');

/* 3. O cron retoma: a pergunta sai e a conversa passa a esperar */
$c = conv();
$r = wa_fluxo_percorre($WA, 'Maria', fx_grafo_triagem_com_pausa(), $c['fluxo_versao_id'], 'data',
    ['roteiro_slug' => 'turquia', 'tentativas' => 0], false, 'data');
ok($ENVIADAS && $ENVIADAS[0][0] === 'buttons' && strpos($ENVIADAS[0][2], '10/05/27') !== false, 'o cron envia a pergunta da data, com a data do roteiro');
ok(conv()['estado'] === 'aguardando' && conv()['card_atual'] === 'data', 'e a conversa passa a esperar a resposta');
function fx_grafo_triagem_com_pausa() { return $GLOBALS['DB']['po_wa_fluxo_versoes'][0]['grafo']; }

/* 4. Pergunta de verdade durante a pausa: vai para a equipe */
com_pausa(60);
ate_o_pdf();
$ENVIADAS = [];
$acao = wa_processar(ev('Quanto fica para casal?'));
ok($acao === 'agendado_humano', "pergunta durante a pausa vai para a equipe (deu: $acao)");
ok(conv()['estado'] === 'humano', 'a conversa fica com a equipe');

/* 5. Sem pausa, tudo como antes */
com_pausa(0);
ate_o_pdf();
ok($ENVIADAS[0][0] === 'doc' && ($ENVIADAS[1][0] ?? '') === 'buttons', 'sem atraso a pergunta sai logo depois do PDF');
ok(conv()['estado'] === 'aguardando', 'e a conversa espera');

/* 6. Rajada: unsupported seguido de texto, no primeiro contato */
com_pausa(0);
$t = time();
$DB['po_wa_mensagens'][] = ['wa_id' => $WA, 'direcao' => 'in', 'ts' => gmdate('c', $t + 2), 'texto' => 'grupo para o Vietna'];
$acao = wa_processar(ev('', ['tipo_msg' => 'unsupported', 'ts' => $t]));
ok($acao === 'rajada', "ilegivel com outra mensagem atras: sai do caminho (deu: $acao)");
ok($ENVIADAS === [] && empty($DB['po_wa_conversas']), 'nada enviado, nenhuma conversa aberta');
com_pausa(0);
$acao = wa_processar(ev('', ['tipo_msg' => 'unsupported', 'ts' => time()]));
ok($acao !== 'rajada', "ilegivel sozinho segue a regra de antes (deu: $acao)");

/* 7. opcao_nao: "nao" digitado vale no card de 3 botoes */
$c3 = ['tipo' => 'botoes', 'config' => ['opcao_nao' => 'outras'], 'opcoes' => [
    ['id' => 'pode', 'rotulo' => 'Posso nessa data'], ['id' => 'aval', 'rotulo' => 'Estou avaliando'],
    ['id' => 'outras', 'rotulo' => 'Prefiro outras datas']]];
ok(wa_fluxo_opcao_sim_nao($c3, 'não') === 'outras', 'nao digitado vai para a opcao marcada');
ok(wa_fluxo_opcao_sim_nao($c3, 'sim') === 'pode', 'sim digitado vai para a opcao de sim');
ok(wa_fluxo_opcao_sim_nao($c3, 'não sei') === null, 'duvida segue para o fallback');
$c3b = $c3; unset($c3b['config']['opcao_nao']);
ok(wa_fluxo_opcao_sim_nao($c3b, 'não') === null, 'sem opcao_nao, card de 3 botoes nao le sim/nao');

/* 8. Regra 19: atraso e opcao_nao validos */
function r19($g) {
    $fluxo = ['id' => $g['id'], 'nome' => $g['nome'], 'card_inicial' => $g['inicial'], 'gatilho' => $g['porta']];
    return array_values(array_filter(wa_fluxo_valida($fluxo, array_values($g['cards'])), fn($p) => (string) $p['regra'] === '19'));
}
ok(r19(fx_grafo_triagem()) === [], 'sem atraso nem opcao_nao: nada da regra 19');
$g = fx_grafo_triagem();
$g['cards']['data']['config']['atraso_min'] = 60;
$g['cards']['data']['config']['opcao_nao'] = 'nao';
ok(r19($g) === [], 'atraso e opcao_nao validos passam (veio: ' . json_encode(r19($g), JSON_UNESCAPED_UNICODE) . ')');
foreach ([[-5, 'atraso negativo'], [241, 'atraso acima de 4h'], ['x', 'atraso em texto']] as [$v, $o]) {
    $g2 = fx_grafo_triagem(); $g2['cards']['data']['config']['atraso_min'] = $v;
    ok(count(r19($g2)) === 1, "$o e recusado");
}
$g2 = fx_grafo_triagem(); $g2['cards']['boas']['config']['atraso_min'] = 60;
ok(count(r19($g2)) === 1, 'atraso no card inicial e recusado');
$g2 = fx_grafo_triagem(); $g2['cards']['data']['config']['opcao_nao'] = 'inexistente';
ok(count(r19($g2)) === 1, 'opcao_nao que nao e opcao do card e recusada');
$g2 = fx_grafo_triagem(); $g2['cards']['pdf']['config']['opcao_nao'] = 'nao';
ok(count(r19($g2)) === 1, 'opcao_nao em card que nao e de botoes e recusada');

echo "test-wa-agendado OK\n";
