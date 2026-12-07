<?php
require __DIR__ . '/../lib/wa-timeout.php';

function ok($cond, $msg) { if (!$cond) { fwrite(STDERR, "ASSERT: $msg\n"); exit(1); } }

// O codigo loga as recusas de proposito (error_log); aqui isso vai para um arquivo, nao para a saida do teste.
ini_set('error_log', sys_get_temp_dir() . '/po-test-wa-timeout.log');

/* CADENCIA NOVA (07/12/2026): UMA mensagem, no ultimo horario permitido
   (9h-19h50 em Sao Paulo) antes de a janela de 24h vencer, contada da ultima
   fala do cliente. Os horarios abaixo sao UTC; Sao Paulo e UTC-3.

   Cenario A: a pessoa falou as 10h (SP) do dia 10. A janela fecha as 10h do
   dia 11; o ultimo lembrete sai as 9h20 do dia 11 (40 min de margem) e a
   conversa e encerrada, calada, a partir das 9h40 (20 min de margem). */
$DESDE_A  = strtotime('2026-09-10 13:00:00 UTC');   // 10h00 SP
$ANTES_A  = strtotime('2026-09-11 12:10:00 UTC');   // 09h10 SP
$HORA_A   = strtotime('2026-09-11 12:20:00 UTC');   // 09h20 SP
$FIM_A    = strtotime('2026-09-11 12:45:00 UTC');   // 09h45 SP
$agora    = $HORA_A;

ok(WA_HORAS_JANELA === 24, 'a janela de atendimento e de 24h');
ok(WA_MIN_MARGEM_LEMBRETE === 40 && WA_MIN_MARGEM_FIM === 20, 'margens de 40 e 20 minutos antes do fim da janela');

/* ---------- o fluxo de mentira ---------- */
$GRAFO = ['id' => 'f1', 'nome' => 'Teste', 'inicial' => 'c_bot', 'humano' => 'c_hum', 'cards' => [
    // espera, lembra, sem destino de "sem resposta"
    'c_bot'  => ['id'=>'c_bot','tipo'=>'botoes','texto'=>'Quer ver?','opcoes'=>[],'config'=>[],'proximo'=>null,'fallback'=>null,
                 'sem_resposta'=>null,'lembrete_ativo'=>true,'lembrete_texto'=>'Oi, viu o roteiro da {roteiro}?'],
    // espera, lembrete desligado, sem_resposta para um card `fim`
    'c_off'  => ['id'=>'c_off','tipo'=>'botoes','texto'=>'Quer ver?','opcoes'=>[],'config'=>[],'proximo'=>null,'fallback'=>null,
                 'sem_resposta'=>'c_txt','lembrete_ativo'=>false,'lembrete_texto'=>null],
    // espera, lembrete desligado, sem_resposta vazio
    'c_seco' => ['id'=>'c_seco','tipo'=>'botoes','texto'=>'Quer ver?','opcoes'=>[],'config'=>[],'proximo'=>null,'fallback'=>null,
                 'sem_resposta'=>null,'lembrete_ativo'=>false,'lembrete_texto'=>null],
    // espera, lembrete desligado, sem_resposta APONTA PARA CARD QUE ESPERA (publicacao corrompida)
    'c_ruim' => ['id'=>'c_ruim','tipo'=>'botoes','texto'=>'Quer ver?','opcoes'=>[],'config'=>[],'proximo'=>null,'fallback'=>null,
                 'sem_resposta'=>'c_bot','lembrete_ativo'=>false,'lembrete_texto'=>null],
    // espera, lembrete desligado, sem_resposta para a humana
    'c_p_hum'=> ['id'=>'c_p_hum','tipo'=>'botoes','texto'=>'Quer ver?','opcoes'=>[],'config'=>[],'proximo'=>null,'fallback'=>null,
                 'sem_resposta'=>'c_hum','lembrete_ativo'=>false,'lembrete_texto'=>null],
    // espera, lembrete desligado, sem_resposta para um card de TEXTO (que nao e terminal)
    'c_off_t'=> ['id'=>'c_off_t','tipo'=>'botoes','texto'=>'Quer ver?','opcoes'=>[],'config'=>[],'proximo'=>null,'fallback'=>null,
                 'sem_resposta'=>'c_aviso','lembrete_ativo'=>false,'lembrete_texto'=>null],
    'c_aviso'=> ['id'=>'c_aviso','tipo'=>'texto','texto'=>'Qualquer coisa, estou por aqui.','opcoes'=>[],'config'=>[],'proximo'=>null,'fallback'=>null,
                 'sem_resposta'=>null,'lembrete_ativo'=>false,'lembrete_texto'=>null],
    // espera, lembrete LIGADO e sem_resposta definido: e o padrao do banco (lembrete_ativo default true)
    'c_both' => ['id'=>'c_both','tipo'=>'botoes','texto'=>'Quer ver?','opcoes'=>[],'config'=>[],'proximo'=>null,'fallback'=>null,
                 'sem_resposta'=>'c_aviso','lembrete_ativo'=>true,'lembrete_texto'=>'Oi, ainda por ai?'],
    // sem_resposta para um `marca` que grava status (a spec 6.4 deixa o marca vencer o perdido)
    'c_off_m'=> ['id'=>'c_off_m','tipo'=>'botoes','texto'=>'Quer ver?','opcoes'=>[],'config'=>[],'proximo'=>null,'fallback'=>null,
                 'sem_resposta'=>'c_marca','lembrete_ativo'=>false,'lembrete_texto'=>null],
    'c_marca'=> ['id'=>'c_marca','tipo'=>'marca','texto'=>null,'opcoes'=>[],'config'=>['status'=>'atendimento'],'proximo'=>null,'fallback'=>null,
                 'sem_resposta'=>null,'lembrete_ativo'=>false,'lembrete_texto'=>null],
    /* Lembra usando {destino}, que NAO vem do roteiro: vem de `destino_nome`,
       gravado na conversa pelo atalho de destino. O cron manda este lembrete
       horas depois, por fora da mensagem que semeou o destino. */
    'c_dst'  => ['id'=>'c_dst','tipo'=>'botoes','texto'=>'Quer entrar na lista?','opcoes'=>[],'config'=>[],'proximo'=>null,'fallback'=>null,
                 'sem_resposta'=>null,'lembrete_ativo'=>true,'lembrete_texto'=>'Ainda quer que eu avise quando abrir data para a {destino}?'],
    'c_txt'  => ['id'=>'c_txt','tipo'=>'fim','texto'=>'Vou encerrar por aqui.','opcoes'=>[],'config'=>[],'proximo'=>null,'fallback'=>null,
                 'sem_resposta'=>null,'lembrete_ativo'=>false,'lembrete_texto'=>null],
    'c_hum'  => ['id'=>'c_hum','tipo'=>'humano','texto'=>'Vou passar para a equipe.','opcoes'=>[],'config'=>[],'proximo'=>null,'fallback'=>null,
                 'sem_resposta'=>null,'lembrete_ativo'=>false,'lembrete_texto'=>null],
]];
$ROTEIROS = [['slug' => 'turquia', 'titulo' => 'Turquia com Antalia', 'periodo' => '10/2027', 'pdf_url' => null]];

/* ---------- o mundo de mentira ----------
   Roda uma varredura sobre as conversas dadas e devolve tudo que aconteceu.
   O select de po_wa_conversas IGNORA a query de proposito (devolve todas as
   conversas, inclusive humano/novo/encerrado) para provar que quem barra
   essas e a guarda no laco, nao so o filtro que iria na query real. */
function varre($conversas, $agora, $opt = []) {
    global $GRAFO, $ROTEIROS;
    $M = ['envios' => [], 'conv' => [], 'lead' => [], 'log' => [], 'query' => null, 'queries' => [], 'seq' => [],
          'grafo_chamado' => 0, 'executa' => [], 'percorre' => []];
    $leads = [['wa_id' => '+5548900000002', 'nome' => 'Marta']];
    $grafo_dep = array_key_exists('grafo', $opt) ? $opt['grafo'] : $GRAFO;
    $envio_ok = $opt['envio_ok'] ?? true;
    $ultima = $opt['ultima'] ?? null;

    wa_motor_set_deps([
        'select' => function ($t, $q) { return []; },
        'insert' => function ($t, $linha) use (&$M) { $M['log'][] = [$t, $linha]; return $linha; },
        'update' => function ($t, $q, $c) use (&$M) { if ($t === 'po_leads') $M['seq'][] = ['executa', $c]; return true; },
    ]);
    wa_fluxo_set_deps([
        'roteiros'  => function () use ($ROTEIROS) { return $ROTEIROS; },
        'send_text' => function ($para, $txt) use (&$M, $envio_ok) {
            $M['envios'][] = [$para, 'executa', $txt];
            return $envio_ok ? ['ok' => true, 'wamid' => 'w' . count($M['envios']), 'erro' => null]
                             : ['ok' => false, 'wamid' => null, 'erro' => 'falhou de proposito'];
        },
    ]);
    $executa_real = 'wa_fluxo_executa';
    wa_timeout_set_deps([
        'select' => function ($t, $q) use (&$M, $conversas, $leads, $ultima) {
            if ($t === 'po_wa_conversas') { $M['query'] = $q; $M['queries'][] = $q; return $conversas; }
            if ($t === 'po_wa_mensagens') { return $ultima === null ? [] : [['ts' => gmdate('c', $ultima)]]; }
            if ($t === 'po_leads') {
                preg_match('/wa_id=eq\.([^&]+)/', $q, $m);
                $wa = isset($m[1]) ? urldecode($m[1]) : null;
                return array_values(array_filter($leads, fn($l) => $l['wa_id'] === $wa));
            }
            return [];
        },
        'update' => function ($t, $q, $c) use (&$M) {
            preg_match('/wa_id=eq\.([^&]+)/', $q, $m);
            $wa = isset($m[1]) ? urldecode($m[1]) : '?';
            if ($t === 'po_wa_conversas') $M['conv'][$wa][] = $c;
            if ($t === 'po_leads') { $M['lead'][$wa][] = $c; $M['seq'][] = ['cron', $c]; }
            return true;
        },
        'send_text' => function ($para, $txt) use (&$M, $envio_ok) {
            $M['envios'][] = [$para, 'lembrete', $txt];
            return $envio_ok ? ['ok' => true, 'wamid' => 'w' . count($M['envios']), 'erro' => null]
                             : ['ok' => false, 'wamid' => null, 'erro' => 'falhou de proposito'];
        },
        'grafo' => function ($v) use (&$M, $grafo_dep) { $M['grafo_chamado']++; return $grafo_dep; },
        'executa' => function ($g, $card, $wa, $ctx, $nome) use (&$M, $executa_real, $opt) {
            $M['executa'][] = $card;
            if (isset($opt['executa'])) return call_user_func($opt['executa'], $g, $card, $wa, $ctx, $nome);
            return $executa_real($g, $card, $wa, $ctx, $nome);
        },
        'percorre' => function (...$a) use (&$M) { $M['percorre'][] = $a; return 'fluxo'; },
        'trava' => function ($wa, $espera) use ($opt) { return ($opt['travado'] ?? false) ? null : 'h'; },
        'destrava' => function ($h) {},
    ]);
    $M['r'] = wa_varre_timeouts($agora);
    return $M;
}
function conv($wa, $estado, $card, $desde = null, $lembrete = null, $extra = []) {
    global $DESDE_A;
    $desde = $desde ?? $DESDE_A;
    return array_merge(['wa_id' => $wa, 'estado' => $estado, 'card_atual' => $card, 'fluxo_versao_id' => 'v1',
        'aguardando_desde' => gmdate('c', $desde), 'lembrete_at' => $lembrete === null ? null : gmdate('c', $lembrete),
        'roteiro_slug' => 'turquia', 'tentativas' => 0], $extra);
}
$W = '+5548900000002';
$ZERO = ['lembretes' => 0, 'encerrados' => 0, 'fora_da_janela' => 0, 'agendados' => 0];

/* 0. As contas de horario, puras */
$sp = function ($iso) { return strtotime($iso . ' America/Sao_Paulo'); };
ok(wa_horario_permitido($sp('2026-09-10 10:30')) === $sp('2026-09-10 10:30'), 'dentro do horario: sai na hora');
ok(wa_horario_permitido($sp('2026-09-10 20:00')) === $sp('2026-09-11 09:00'), '20h ja e fora: vai para as 9h do dia seguinte');
ok(wa_horario_permitido($sp('2026-09-10 23:10')) === $sp('2026-09-11 09:00'), 'noite: 9h do dia seguinte');
ok(wa_horario_permitido($sp('2026-09-10 06:00')) === $sp('2026-09-10 09:00'), 'madrugada: 9h do mesmo dia');
ok(wa_ultimo_horario($sp('2026-09-11 09:20')) === $sp('2026-09-11 09:20'), 'ultimo horario dentro: ele mesmo');
ok(wa_ultimo_horario($sp('2026-09-11 21:20')) === $sp('2026-09-11 19:50'), 'ultimo horario depois das 20h: 19h50 do dia');
ok(wa_ultimo_horario($sp('2026-09-11 06:20')) === $sp('2026-09-10 19:50'), 'ultimo horario de madrugada: 19h50 da vespera');
// os exemplos levados a reuniao
ok(wa_to_hora_lembrete($sp('2026-09-10 10:00'), $sp('2026-09-10 11:00')) === $sp('2026-09-11 09:20'), 'contato as 10h: ultimo lembrete as 9h20 do dia seguinte');
ok(wa_to_hora_lembrete($sp('2026-09-10 22:00'), $sp('2026-09-11 09:00')) === $sp('2026-09-11 19:50'), 'contato as 22h: ultimo lembrete as 19h50 do dia seguinte');
ok(wa_to_hora_lembrete($sp('2026-09-10 07:00'), $sp('2026-09-10 09:00')) === $sp('2026-09-10 19:50'), 'contato as 7h: ultimo lembrete as 19h50 do mesmo dia');
ok(wa_to_hora_lembrete($sp('2026-09-10 10:00'), $sp('2026-09-11 09:00')) === null, 'pergunta perto demais do fim da janela: sem horario util');

/* 1. A query seleciona por aguardando, nao pelos estados antigos */
$M = varre([], $agora);
ok(strpos($M['query'], 'estado=eq.aguardando') !== false, 'varre por aguardando');
ok(strpos($M['query'], 'enviado_roteiro') === false, 'nao varre mais os estados antigos');
ok(strpos($M['query'], 'order=aguardando_desde.asc&limit=500') !== false, 'ordem e limite preservados');
ok($M['r'] === $ZERO, 'retorno ampliado, zerado');
ok(strpos($M['queries'][0], 'estado=eq.agendado&agendado_at=lte.') === 0, 'e varre tambem os agendados vencidos');

/* 2. O texto do lembrete vem do CARD, com as variaveis substituidas */
$M = varre([conv($W, 'aguardando', 'c_bot')], $HORA_A);
ok($M['r']['lembretes'] === 1, 'lembrete no ultimo horario (deu: ' . $M['r']['lembretes'] . ')');
ok($M['envios'] === [[$W, 'lembrete', 'Oi, viu o roteiro da Turquia com Antalia?']],
    'lembrete_texto do card, com o roteiro (veio: ' . json_encode($M['envios']) . ')');
ok(count($M['conv'][$W]) === 1 && !empty($M['conv'][$W][0]['lembrete_at']), 'grava lembrete_at quando o envio saiu');
ok(count($M['log']) === 1 && $M['log'][0][0] === 'po_wa_mensagens' && $M['log'][0][1]['autor'] === 'robo' && $M['log'][0][1]['direcao'] === 'out',
    'o lembrete entra no log de saida do robo (senao o eco virava handoff)');
ok($M['lead'] === [], 'lembrete nao mexe no lead');

/* 2b. {destino} NO LEMBRETE vem da CONVERSA (`destino_nome`). */
$M = varre([conv($W, 'aguardando', 'c_dst', null, null, ['destino_nome' => 'Itália'])], $HORA_A);
ok($M['envios'] === [[$W, 'lembrete', 'Ainda quer que eu avise quando abrir data para a Itália?']],
    '{destino} sai do destino gravado na conversa (veio: ' . json_encode($M['envios'], JSON_UNESCAPED_UNICODE) . ')');
$M = varre([conv($W, 'aguardando', 'c_dst')], $HORA_A);
ok($M['envios'] === [[$W, 'lembrete', 'Ainda quer que eu avise quando abrir data para a?']],
    'sem destino na conversa a variavel some, sem deixar chave crua');

/* 3. Cedo demais: nada */
$M = varre([conv($W, 'aguardando', 'c_bot')], $ANTES_A);
ok($M['envios'] === [] && $M['conv'] === [], 'antes do ultimo horario nao incomoda');
// A janela e contada da ULTIMA FALA DO CLIENTE, lida do log de mensagens
$M = varre([conv($W, 'aguardando', 'c_bot')], $HORA_A, ['ultima' => $DESDE_A + 3600]);
ok($M['r']['lembretes'] === 1, 'fala registrada depois do aguardando_desde nao estica a janela');
$M = varre([conv($W, 'aguardando', 'c_bot', $DESDE_A + 3600)], $HORA_A, ['ultima' => $DESDE_A]);
ok($M['r']['lembretes'] === 1, 'pergunta agendada 1h depois da fala: o relogio e o da fala');
// Ja levou lembrete: so resta encerrar, calado, no fim da janela
$M = varre([conv($W, 'aguardando', 'c_bot', null, $HORA_A)], $HORA_A + 600);
ok($M['envios'] === [] && $M['conv'] === [] && $M['lead'] === [], 'lembrete enviado: nada mais ate o fim da janela');
$M = varre([conv($W, 'aguardando', 'c_bot', null, $HORA_A)], $FIM_A);
ok($M['envios'] === [] && ($M['conv'][$W][0]['estado'] ?? '') === 'encerrado' && $M['r']['fora_da_janela'] === 0,
    'no fim da janela, depois do lembrete: encerra sem mensagem e sem contar como perdido por janela');

/* 4. Card com lembrete desligado nao manda lembrete */
$M = varre([conv($W, 'aguardando', 'c_seco')], $HORA_A);
ok($M['r']['lembretes'] === 0 && $M['envios'] === [], 'card com lembrete desligado nao manda lembrete');

/* 5. So grava lembrete_at se o envio saiu */
$M = varre([conv($W, 'aguardando', 'c_bot')], $HORA_A, ['envio_ok' => false]);
ok($M['r']['lembretes'] === 0, 'envio falhado nao conta como lembrete');
ok($M['conv'] === [] && $M['lead'] === [], 'envio falhado nao carimba lembrete_at nem encerra');
ok($M['log'] === [], 'envio falhado nao entra no log de saida');

/* 6. CADEIA PARADA (novo + card_atual) nunca recebe lembrete nem encerra */
foreach ([$HORA_A, $FIM_A, $FIM_A + 86400 * 3] as $t) {
    $M = varre([conv($W, 'novo', 'c_bot'), conv('+5548900000003', 'novo', 'c_seco', null, $DESDE_A + 3600)], $t);
    ok($M['envios'] === [] && $M['conv'] === [] && $M['lead'] === [] && $M['grafo_chamado'] === 0, 'cadeia parada nao e tocada');
    ok($M['r'] === $ZERO, 'cadeia parada nao conta');
}

/* 7. Humano, encerrado, qualificado: nunca tocados */
foreach (['humano', 'encerrado', 'qualificado'] as $estado) {
    $M = varre([conv($W, $estado, 'c_bot', $DESDE_A - 86400 * 5), conv('+5548900000003', $estado, 'c_bot')], $FIM_A);
    ok($M['envios'] === [] && $M['conv'] === [] && $M['lead'] === [], "conversa em $estado nao e tocada");
    ok($M['r']['encerrados'] === 0, "conversa em $estado nao e encerrada por relogio");
}
$M = varre([conv($W, 'aguardando', null)], $HORA_A);
ok($M['envios'] === [] && $M['conv'] === [], 'aguardando sem card_atual nao e tocada');

/* 8. GUARDA DA JANELA: no fim dela, sem lembrete, encerra calado */
$M = varre([conv($W, 'aguardando', 'c_bot')], $FIM_A);
ok($M['r']['lembretes'] === 0 && $M['r']['fora_da_janela'] === 1 && $M['r']['encerrados'] === 1, 'fim da janela sem lembrete: encerra e conta como perdido por janela');
ok($M['envios'] === [], 'nenhum envio no fim da janela');
ok(($M['conv'][$W][0]['estado'] ?? '') === 'encerrado', 'conversa encerrada');
ok(($M['lead'][$W][0]['status'] ?? '') === 'perdido', 'lead carimbado perdido');
ok($M['grafo_chamado'] === 0, 'no fim da janela nem consulta o fluxo');

/* 9. FORA DO HORARIO: passou do ultimo horario, mas sao 21h -> espera */
$DESDE_B = strtotime('2026-09-11 01:00:00 UTC');    // 22h00 SP do dia 10
$M = varre([conv($W, 'aguardando', 'c_bot', $DESDE_B)], strtotime('2026-09-11 22:40:00 UTC')); // 19h40
ok($M['envios'] === [], 'cenario B: 19h40 ainda nao');
$M = varre([conv($W, 'aguardando', 'c_bot', $DESDE_B)], strtotime('2026-09-11 22:50:00 UTC')); // 19h50
ok($M['r']['lembretes'] === 1, 'cenario B: o ultimo lembrete sai as 19h50');
$M = varre([conv($W, 'aguardando', 'c_bot', $DESDE_B)], strtotime('2026-09-12 00:30:00 UTC')); // 21h30
ok($M['envios'] === [] && $M['conv'] === [], 'cron atrasado as 21h30 nao manda nada fora do horario');

/* 10. CARIMBO perdido nos caminhos de encerramento */
$M = varre([conv($W, 'aguardando', 'c_seco')], $HORA_A);
ok(($M['conv'][$W][0]['estado'] ?? '') === 'encerrado' && ($M['lead'][$W][0]['status'] ?? '') === 'perdido', 'sem destino: encerra e carimba perdido');
ok($M['envios'] === [], 'sem destino: nada enviado');
$M = varre([conv($W, 'aguardando', 'c_off')], $HORA_A);
ok(($M['lead'][$W][0]['status'] ?? '') === 'perdido', 'sem_resposta: carimba perdido');
$M = varre([conv($W, 'aguardando', 'c_ruim')], $HORA_A);
ok(($M['lead'][$W][0]['status'] ?? '') === 'perdido', 'tipo proibido: carimba perdido');

/* 11. sem_resposta: o card e a mensagem final */
$M = varre([conv($W, 'aguardando', 'c_off')], $HORA_A);
ok($M['executa'] === ['c_txt'], 'o card de sem_resposta e executado');
ok($M['envios'] === [[$W, 'executa', 'Vou encerrar por aqui.']], 'e a mensagem sai (veio: ' . json_encode($M['envios']) . ')');
ok(($M['conv'][$W][0]['card_atual'] ?? '') === 'c_txt' && ($M['conv'][$W][0]['estado'] ?? '') === 'encerrado', 'a conversa segue para ele e encerra');
ok($M['r']['encerrados'] === 1 && $M['r']['lembretes'] === 0, 'conta como encerrada');
$M = varre([conv($W, 'aguardando', 'c_off_t')], $HORA_A);
ok(($M['conv'][$W][0]['card_atual'] ?? '') === 'c_aviso' && ($M['conv'][$W][0]['estado'] ?? '') === 'encerrado', 'card de texto enviado: encerra');
$M = varre([conv($W, 'aguardando', 'c_off')], $HORA_A, ['envio_ok' => false]);
ok(($M['conv'][$W][0]['estado'] ?? '') === 'encerrado' && ($M['lead'][$W][0]['status'] ?? '') === 'perdido', 'fim com aviso falhado: encerra e carimba');

/* 11b. Lembrete ligado E sem_resposta: UMA mensagem so, a do lembrete */
$M = varre([conv($W, 'aguardando', 'c_both')], $HORA_A);
ok($M['envios'] === [[$W, 'lembrete', 'Oi, ainda por ai?']] && $M['executa'] === [], 'lembrete ligado: so o lembrete sai, o sem_resposta nao');
$M = varre([conv($W, 'aguardando', 'c_both', null, $HORA_A)], $FIM_A);
ok($M['envios'] === [] && $M['executa'] === [] && ($M['conv'][$W][0]['estado'] ?? '') === 'encerrado', 'e no fim da janela encerra calado');

/* 11c. sem_resposta para `marca`: o status que ele grava VENCE o perdido */
$M = varre([conv($W, 'aguardando', 'c_off_m')], $HORA_A);
ok($M['executa'] === ['c_marca'], 'o marca e executado');
$ult = null; foreach ($M['seq'] as $e) if (isset($e[1]['status'])) $ult = $e[1]['status'];
ok($ult === 'atendimento', 'o ultimo status gravado e o do marca, nao perdido');
ok(($M['seq'][0][0] ?? '') === 'cron' && ($M['seq'][0][1]['status'] ?? '') === 'perdido' && ($M['seq'][1][0] ?? '') === 'executa', 'o perdido e carimbado ANTES do marca');

/* 12. sem_resposta para card que ESPERA nunca e executado pelo cron */
$M = varre([conv($W, 'aguardando', 'c_ruim')], $HORA_A);
ok($M['executa'] === [] && $M['envios'] === [], 'o cron recusa executar card que espera');
ok(($M['conv'][$W][0]['estado'] ?? '') === 'encerrado', 'e encerra em vez de mandar botoes');

/* 13. sem_resposta para a humana: entrega, nao carimba perdido */
$M = varre([conv($W, 'aguardando', 'c_p_hum')], $HORA_A);
ok(($M['conv'][$W][0]['estado'] ?? '') === 'humano' && ($M['conv'][$W][0]['silenciado_at'] ?? '') === gmdate('c', $HORA_A), 'entregue a humana e silenciada');
ok($M['r']['encerrados'] === 0 && !isset($M['lead'][$W][0]['status']), 'entrega a humana nao e encerramento');

/* 14. sem_resposta que nao saiu e sem destino terminal: fica para a proxima */
$M = varre([conv($W, 'aguardando', 'c_off_t')], $HORA_A, ['envio_ok' => false]);
ok($M['executa'] === ['c_aviso'] && $M['conv'] === [] && $M['lead'] === [], 'envio do sem_resposta falhou: nada avanca');

/* 15. grafo null = "nao sei": nao envia, nao avanca, nao encerra */
$M = varre([conv($W, 'aguardando', 'c_bot'), conv('+5548900000003', 'aguardando', 'c_off')], $HORA_A, ['grafo' => null]);
ok($M['envios'] === [] && $M['conv'] === [] && $M['lead'] === [] && $M['r'] === $ZERO, 'grafo indisponivel: nada e feito');
$M = varre([conv($W, 'aguardando', 'c_bot', null, null, ['fluxo_versao_id' => null])], $HORA_A);
ok($M['envios'] === [] && $M['conv'] === [], 'sem versao registrada: nada e feito');
$M = varre([conv($W, 'aguardando', 'c_fantasma')], $HORA_A);
ok($M['envios'] === [] && $M['conv'] === [], 'card que nao existe mais na versao: nada e feito');

/* 16. Lembrete com texto que fica vazio nao vira mensagem em branco */
$G3 = $GRAFO; $G3['cards']['c_bot']['lembrete_texto'] = '{x}';
$M = varre([conv($W, 'aguardando', 'c_bot')], $HORA_A, ['grafo' => $G3]);
ok($M['r']['lembretes'] === 0 && !in_array([$W, 'lembrete', ''], $M['envios'], true), 'lembrete que renderiza vazio nao manda mensagem em branco');

/* 17. AGENDADOS: o card com atraso sai pelo cron, na hora e no horario */
$AG = conv($W, 'agendado', 'c_bot', $DESDE_A, null, ['agendado_at' => gmdate('c', $HORA_A - 60)]);
$M = varre([$AG], $HORA_A);
ok(count($M['percorre']) === 1 && $M['r']['agendados'] === 1, 'agendado vencido: a cadeia e retomada');
$a = $M['percorre'][0];
ok($a[0] === $W && $a[4] === 'c_bot' && $a[6] === false && $a[7] === 'c_bot', 'retoma do card agendado, sem reestampar a versao, e pulando o atraso so dele');
ok(($a[5]['roteiro_slug'] ?? '') === 'turquia', 'com o roteiro da conversa no contexto');
$M = varre([conv($W, 'agendado', 'c_bot', $DESDE_A, null, ['agendado_at' => gmdate('c', $HORA_A + 600)])], $HORA_A);
ok($M['percorre'] === [], 'agendado para depois: ainda nao');
$M = varre([$AG], strtotime('2026-09-12 00:30:00 UTC'));
ok($M['percorre'] === [] && $M['queries'] === [$M['query']], 'fora do horario comercial: nem consulta os agendados');
$M = varre([$AG], $HORA_A, ['travado' => true]);
ok($M['percorre'] === [], 'conversa travada pelo webhook: fica para a proxima');
$M = varre([conv($W, 'agendado', 'c_bot', $DESDE_A, null, ['agendado_at' => gmdate('c', $DESDE_A + 3600)])], $FIM_A);
ok($M['percorre'] === [] && ($M['conv'][$W][0]['estado'] ?? '') === 'encerrado', 'agendado que perdeu a janela: encerra sem mandar');

/* 18. O lembrete e registrado como saida do robo */
$fonte = file_get_contents(__DIR__ . '/../lib/wa-timeout.php');
ok(strpos($fonte, 'wa_registra_saida') !== false, 'o lembrete e registrado como saida do robo');
ok(strpos($fonte, "'estado=eq.aguardando&") !== false, 'a query do fonte varre por aguardando');

// --- wa_cron_autorizado: segredo ausente ou fraco nunca autoriza (revisao: Critical) ---
ok(wa_cron_autorizado('', '') === false, 'chave vazia nunca autoriza, nem contra pedido tambem vazio');
ok(wa_cron_autorizado('', 'qualquer-coisa-que-mandarem') === false, 'chave vazia nunca autoriza');
ok(wa_cron_autorizado('curta-demais', 'curta-demais') === false, 'chave com menos de 16 caracteres nao e levada a serio, mesmo batendo');
ok(wa_cron_autorizado('12345678901234567890', 'outra-chave-longa-mas-errada') === false, 'chave configurada e longa, mas recebida errada, nao autoriza');
ok(wa_cron_autorizado('12345678901234567890', '12345678901234567890') === true, 'chave configurada e longa, e igual a recebida, autoriza');

echo "test-wa-timeout OK\n";
