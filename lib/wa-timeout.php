<?php
/* ============================================================
   Lembrete (20h) e encerramento da conversa que espera o cliente.

   So mexe em conversa que esta ESPERANDO resposta (estado 'aguardando').
   Conversa entregue a humana, encerrada, ou parada por falha de envio
   ('novo' com card_atual: ninguem esta sendo aguardado) nunca e tocada:
   encerrar atendimento em andamento por relogio seria pior do que nao ter
   cron nenhum.

   Roda de hora em hora, sem ninguem olhando. Um defeito aqui nao aparece
   numa tela: aparece como "a conversa parou" dias depois.
============================================================ */

require_once __DIR__ . '/wa-db.php';
require_once __DIR__ . '/wa-send.php';
require_once __DIR__ . '/wa-motor.php';

/* CADENCIA NOVA (reuniao de 07/12/2026): uma mensagem so, no ULTIMO horario
   permitido (9h as 19h50, Sao Paulo) antes de a janela de 24h vencer, contada
   da ULTIMA MENSAGEM DO CLIENTE. A pergunta de qualificacao, que sai 1 hora
   depois do PDF, ja faz o papel do primeiro lembrete. Essa mensagem e o
   lembrete do card, se ele tiver um ligado; senao, o card de "sem resposta".
   Sem horario util entre a pergunta e o fim da janela, nada sai: a conversa
   so e encerrada no fim dela. O cron roda de 10 em 10 minutos.

   (Historico) O lembrete saia com 20h de espera, e NAO com 24h, por causa da janela de
   atendimento da Cloud API: fora das 24h depois da ultima mensagem do
   cliente a Meta recusa tudo que nao seja template aprovado, e este plano
   nao manda template nenhum. O cron roda de hora em hora; com o lembrete em
   24h a varredura que o dispararia cairia na borda da janela ou depois dela,
   o envio seria recusado, lembrete_at nunca seria carimbado (so se carimba
   quando saiu), e a conversa seria encerrada em silencio sem nunca ter sido
   lembrada. Com 20h sobram 4 horas para o cron acertar a janela. */
const WA_HORAS_LEMBRETE = 20;
const WA_HORAS_JANELA   = 24;
const WA_HORAS_ENCERRA  = 24; // contadas DEPOIS do lembrete
// Antes do fim da janela: o ultimo lembrete sai ate 40 min antes, e a conversa
// e encerrada (sem mensagem) 20 min antes, para o cron de 10 min acertar.
const WA_MIN_MARGEM_LEMBRETE = 40;
const WA_MIN_MARGEM_FIM      = 20;
// O ultimo lembrete nunca sai menos de 1 hora depois da pergunta que espera.
const WA_MIN_APOS_PERGUNTA   = 60;

// Minimo pra uma WA_CRON_KEY ser levada a serio. Abaixo disso conta como
// "nao configurada": chave ausente ou fraca nunca autoriza, nem contra um
// pedido tambem vazio - hash_equals('', '') === true, e e exatamente o
// defeito que deixava wa-cron.php aberto pela web (revisao: Critical).
const WA_CRON_KEY_MIN = 16;

function wa_timeout_set_deps($d) { $GLOBALS['WA_TO_DEPS'] = array_merge($GLOBALS['WA_TO_DEPS'] ?? [], $d); }
function wa_to_call($nome, ...$args) {
    $padrao = ['select' => 'wa_db_select', 'update' => 'wa_db_update', 'send_text' => 'wa_send_text',
               'grafo' => 'wa_fluxo_grafo', 'executa' => 'wa_fluxo_executa',
               'percorre' => 'wa_fluxo_percorre', 'trava' => 'wa_trava', 'destrava' => 'wa_destrava'];
    $f = $GLOBALS['WA_TO_DEPS'][$nome] ?? $padrao[$nome];
    return call_user_func_array($f, $args);
}

/* Segredo nao configurado (ou curto demais pra contar como segredo) e
   ausencia de permissao, nunca permissao - por isso a checagem de
   tamanho vem ANTES do hash_equals, nao depois. Isolada em funcao pura
   (sem $_GET, sem rede) pra dar pra testar sem tocar em nada. Usada por
   wa-cron.php, que fica no docroot e por isso precisa de segredo na
   query quando chamado pela web. */
function wa_cron_autorizado($chave_configurada, $chave_recebida) {
    $chave_configurada = (string) $chave_configurada;
    if (strlen($chave_configurada) < WA_CRON_KEY_MIN) {
        error_log('wa-cron: chamado pela web sem WA_CRON_KEY configurada (ou chave curta demais)');
        return false;
    }
    return hash_equals($chave_configurada, (string) $chave_recebida);
}

/* Encerra a conversa e carimba o lead como perdido. E o UNICO ponto de
   encerramento da varredura, e o carimbo mora aqui de proposito: o publico
   "perdeu so pela data" da transmissao (wa_camp_perdeu_data) seleciona
   status='perdido', entao um caminho de encerramento que esquecesse o carimbo
   faria aquele publico murchar em silencio. */
function wa_to_encerra($wa, $campos = [], $carimba = true) {
    wa_to_call('update', 'po_wa_conversas', 'wa_id=eq.' . rawurlencode($wa),
        $campos + ['estado' => 'encerrado']);
    if ($carimba) wa_to_call('update', 'po_leads', 'wa_id=eq.' . rawurlencode($wa), ['status' => 'perdido']);
}

/* Executa o card de "sem resposta" e fecha a conversa. So chamada DENTRO da
   janela de 24h. Devolve 'encerrada' ou 'humana' quando a conversa foi
   resolvida, e false quando deve ficar como esta para a proxima
   varredura (envio que falhou sem destino terminal: a janela ainda esta
   aberta, vale tentar de novo). Executa UM card, sem seguir o `proximo`:
   seguir poderia chegar a um card que espera. */
function wa_to_sem_resposta($c, $grafo, $nome, $agora) {
    $wa    = $c['wa_id'];
    $atual = (string) $c['card_atual'];
    $dest  = wa_fluxo_sem_resposta($grafo, $atual);
    if ($dest === null) { wa_to_encerra($wa); return 'encerrada'; }

    // O cron executa sem ninguem olhando e NAO confia na validacao de quem
    // publicou: card que espera (botoes, lista) mandaria uma pergunta de
    // madrugada e agendaria uma espera dentro de outra.
    if (!in_array($grafo['cards'][$dest]['tipo'] ?? '', WA_SEM_RESPOSTA_TIPOS, true)) {
        error_log('wa_varre_timeouts: sem_resposta de ' . $atual . ' aponta para card de tipo nao permitido (' . $dest . '), encerrando sem executar | ' . $wa);
        wa_to_encerra($wa);
        return 'encerrada';
    }

    // Um card `marca` pode gravar o status do lead (e a spec 6.4 deixa ele
    // dizer outra coisa que nao `perdido`). Entao o carimbo vem ANTES dele:
    // carimbar depois atropelaria o que ele acabou de escrever. Nos outros
    // tipos o carimbo fica para o encerramento, depois de o envio ter saido
    // (envio falho que tenta de novo na proxima varredura nao pode deixar o
    // lead perdido com a conversa ainda aberta).
    $marca = ($grafo['cards'][$dest]['tipo'] ?? '') === 'marca';
    if ($marca) wa_to_call('update', 'po_leads', 'wa_id=eq.' . rawurlencode($wa), ['status' => 'perdido']);

    $ctx = ['roteiro_slug' => $c['roteiro_slug'] ?? null, 'tentativas' => (int) ($c['tentativas'] ?? 0)];
    $r = wa_to_call('executa', $grafo, $dest, $wa, $ctx, $nome);

    if (($r['terminal'] ?? null) === 'humano') {
        // ok diz se o aviso saiu, terminal diz para onde a conversa vai: a
        // humana recebe de qualquer jeito. Nao e encerramento, entao o lead
        // nao e carimbado perdido: quem decide e a pessoa que assume.
        wa_to_call('update', 'po_wa_conversas', 'wa_id=eq.' . rawurlencode($wa), [
            'estado' => 'humano', 'card_atual' => $dest, 'lembrete_at' => null, 'silenciado_at' => gmdate('c', $agora),
        ]);
        wa_nota_lead($wa, 'O cliente não respondeu a tempo e o fluxo entregou a conversa para atendimento humano.');
        return 'humana';
    }
    if (($r['terminal'] ?? null) === 'fim' || !empty($r['ok'])) {
        wa_to_encerra($wa, ['card_atual' => $dest, 'lembrete_at' => null], !$marca);
        return 'encerrada';
    }
    error_log('wa_varre_timeouts: sem_resposta nao saiu (' . ($r['erro'] ?? '?') . '), tenta de novo na proxima varredura | ' . $wa);
    return false;
}

/* Hora (epoch) da ULTIMA mensagem do cliente: e dela que a Meta conta as 24h
   gratuitas. null quando o log nao responde ou nao tem nada; quem chama cai
   no aguardando_desde, que pode ser POSTERIOR a ela (a pergunta agendada sai
   1 hora depois da fala do cliente). O erro nesse caso e tentar enviar perto
   demais do fim; a Meta recusa, o envio falha e nada avanca. */
function wa_to_ultima_do_cliente($wa) {
    $l = wa_to_call('select', 'po_wa_mensagens',
        'wa_id=eq.' . rawurlencode($wa) . '&direcao=eq.in&select=ts&order=ts.desc&limit=1');
    if (!is_array($l) || !$l) return null;
    $ts = strtotime((string) ($l[0]['ts'] ?? ''));
    return $ts ?: null;
}

/* Quando sai o ultimo lembrete de uma conversa que espera desde $desde, com a
   ultima fala do cliente em $ultima. null = nao ha horario util. Pura. */
function wa_to_hora_lembrete($ultima, $desde) {
    $f = wa_ultimo_horario($ultima + WA_HORAS_JANELA * 3600 - WA_MIN_MARGEM_LEMBRETE * 60);
    return $f >= $desde + WA_MIN_APOS_PERGUNTA * 60 ? $f : null;
}

function wa_varre_timeouts($agora = null) {
    $agora = $agora ?: time();
    $lembretes = 0; $encerrados = 0; $fora_da_janela = 0; $agendados = 0;
    $resultado = function () use (&$lembretes, &$encerrados, &$fora_da_janela, &$agendados) {
        return ['lembretes' => $lembretes, 'encerrados' => $encerrados, 'fora_da_janela' => $fora_da_janela,
                'agendados' => $agendados];
    };

    $agendados = wa_varre_agendados($agora);

    // Conversa esperando o cliente = estado 'aguardando'. NAO varrer 'novo':
    // 'novo' com card_atual e uma cadeia parada por falha de envio, onde
    // ninguem esta sendo aguardado, e lembrete ali cobraria resposta de uma
    // pergunta que o cliente nunca recebeu. Tambem nao varrer so por
    // aguardando_desde, que numa linha 'novo' pode ficar antigo.
    //
    // order= junto do limit: sem ordem definida, se um dia passar de 500
    // conversas abertas, o Postgrest devolve um recorte qualquer e as mais
    // antigas poderiam nunca ser varridas.
    $abertas = wa_to_call('select', 'po_wa_conversas',
        'estado=eq.aguardando&order=aguardando_desde.asc&limit=500');
    if (!is_array($abertas)) return $resultado();

    $grafos = [];     // cache por versao dentro da varredura (null tambem: "nao sei")
    $catalogo = null;

    foreach ($abertas as $c) {
        // Guarda dupla: mesmo que a query mude, so 'aguardando' com ponto marcado entra.
        if (($c['estado'] ?? '') !== 'aguardando' || empty($c['card_atual'])) continue;

        $desde = strtotime($c['aguardando_desde'] ?? '') ?: null;
        if (!$desde) continue;
        $wa = $c['wa_id'];
        $lembrete = !empty($c['lembrete_at']) ? strtotime($c['lembrete_at']) : null;
        $ultima = wa_to_ultima_do_cliente($wa) ?? $desde;
        if ($ultima > $desde) $ultima = $desde;   // a fala que abriu a espera e a ultima
        $fim = $ultima + WA_HORAS_JANELA * 3600 - WA_MIN_MARGEM_FIM * 60;

        // GUARDA DA JANELA, antes de qualquer envio: perto do fim (e depois
        // dele) a Meta recusa tudo que nao e template. Nao tenta, encerra.
        // Conta como "fora da janela" quando havia algo a dizer que se perdeu.
        if ($agora >= $fim) {
            wa_to_encerra($wa);
            $encerrados++;
            if (!$lembrete && wa_to_hora_lembrete($ultima, $desde) !== null) $fora_da_janela++;
            continue;
        }
        // Ja lembrou: so resta encerrar no fim da janela (acima).
        if ($lembrete) continue;

        $hora = wa_to_hora_lembrete($ultima, $desde);
        if ($hora === null || $agora < $hora || !wa_em_horario($agora)) continue;

        // Dentro da janela: precisa do card para saber o que fazer.
        $versao = (string) ($c['fluxo_versao_id'] ?? '');
        if ($versao === '') {
            error_log('wa_varre_timeouts: conversa aguardando sem fluxo_versao_id, nada feito | ' . $wa);
            continue;
        }
        if (!array_key_exists($versao, $grafos)) $grafos[$versao] = wa_to_call('grafo', $versao);
        $grafo = $grafos[$versao];
        // null = "nao sei" (versao inexistente OU banco fora do ar): nao envia,
        // nao avanca estado, deixa para a proxima varredura.
        if ($grafo === null) {
            error_log('wa_varre_timeouts: grafo da versao ' . $versao . ' indisponivel, fica para a proxima varredura | ' . $wa);
            continue;
        }
        $card = $grafo['cards'][$c['card_atual']] ?? null;
        if (!is_array($card)) {
            error_log('wa_varre_timeouts: card ' . $c['card_atual'] . ' nao existe na versao ' . $versao . ' | ' . $wa);
            continue;
        }

        $lead = wa_to_call('select', 'po_leads', 'wa_id=eq.' . rawurlencode($wa));
        $nome = $lead[0]['nome'] ?? '';

        // Lembrete do CARD: cada card decide se lembra e o que diz. Ele e a
        // unica mensagem; depois dele a conversa so e encerrada, calada.
        $msg = '';
        if (!empty($card['lembrete_ativo'])) {
            if ($catalogo === null) { $cat = wa_fl_call('roteiros'); $catalogo = is_array($cat) ? $cat : []; }
            $slug = (string) ($c['roteiro_slug'] ?? '');
            $roteiro = $slug !== '' ? wa_acha_roteiro($slug, $catalogo) : null;
            $msg = trim(wa_fluxo_texto((string) ($card['lembrete_texto'] ?? ''), wa_fluxo_vars_do_roteiro($roteiro, $nome, $c)));
        }
        if ($msg !== '') {
            $envio = wa_to_call('send_text', $wa, $msg);
            wa_registra_saida($wa, $envio, 'text', $msg);
            if (!empty($envio['ok'])) {
                wa_to_call('update', 'po_wa_conversas', 'wa_id=eq.' . rawurlencode($wa),
                    ['lembrete_at' => gmdate('c', $agora)]);
                $lembretes++;
            } else {
                error_log('wa_varre_timeouts: falha ao enviar lembrete, tenta de novo na proxima varredura | wa_id ' . $wa);
            }
            continue;
        }

        // Card sem lembrete: o "sem resposta" e a mensagem final.
        if (wa_to_sem_resposta($c, $grafo, $nome, $agora) === 'encerrada') $encerrados++;
    }

    return $resultado();
}

/* Executa os cards AGENDADOS cuja hora chegou (card com `atraso_min`, ver
   wa_fluxo_percorre). Devolve quantos sairam. Fora do horario comercial nao
   faz nada: a hora marcada ja foi ajustada, e um cron atrasado que caisse as
   20h05 mandaria fora do combinado. Perto do fim da janela de 24h, encerra
   calado: nao ha mais como falar sem template. */
function wa_varre_agendados($agora) {
    $feitos = 0;
    if (!wa_em_horario($agora)) return 0;
    $lista = wa_to_call('select', 'po_wa_conversas',
        'estado=eq.agendado&agendado_at=lte.' . rawurlencode(gmdate('c', $agora)) . '&order=agendado_at.asc&limit=200');
    if (!is_array($lista)) return 0;
    $grafos = [];
    foreach ($lista as $c) {
        if (($c['estado'] ?? '') !== 'agendado' || empty($c['card_atual'])) continue;
        $quando = strtotime((string) ($c['agendado_at'] ?? '')) ?: null;
        if (!$quando || $quando > $agora) continue;
        $wa = $c['wa_id'];
        $desde = strtotime((string) ($c['aguardando_desde'] ?? '')) ?: $quando;
        $ultima = wa_to_ultima_do_cliente($wa) ?? $desde;
        if ($ultima > $desde) $ultima = $desde;
        if ($agora >= $ultima + WA_HORAS_JANELA * 3600 - WA_MIN_MARGEM_FIM * 60) {
            wa_to_encerra($wa);
            continue;
        }
        $versao = (string) ($c['fluxo_versao_id'] ?? '');
        if ($versao === '') { error_log('wa_varre_agendados: sem fluxo_versao_id | ' . $wa); continue; }
        if (!array_key_exists($versao, $grafos)) $grafos[$versao] = wa_to_call('grafo', $versao);
        $grafo = $grafos[$versao];
        if ($grafo === null || !isset($grafo['cards'][$c['card_atual']])) {
            error_log('wa_varre_agendados: grafo ou card indisponivel, fica para a proxima | ' . $wa);
            continue;
        }
        // A trava e a mesma do webhook: uma mensagem do cliente chegando agora
        // nao pode cruzar com o envio agendado. Ocupada, fica para a proxima.
        $h = wa_to_call('trava', $wa, false);
        if (!$h) continue;
        try {
            // Relido DENTRO da trava: o cliente pode ter escrito entre a lista
            // e aqui, e a conversa ja nao e mais agendada.
            $agora_c = wa_to_call('select', 'po_wa_conversas', 'wa_id=eq.' . rawurlencode($wa) . '&limit=1');
            $atual = is_array($agora_c) ? ($agora_c[0] ?? null) : null;
            if (!is_array($atual) || ($atual['estado'] ?? '') !== 'agendado'
                || (string) ($atual['card_atual'] ?? '') !== (string) $c['card_atual']) continue;
            $lead = wa_to_call('select', 'po_leads', 'wa_id=eq.' . rawurlencode($wa));
            $nome = $lead[0]['nome'] ?? '';
            $ctx = ['roteiro_slug' => $atual['roteiro_slug'] ?? null, 'tentativas' => (int) ($atual['tentativas'] ?? 0),
                    'destino_nome' => $atual['destino_nome'] ?? null,
                    'roteiros_enviados' => is_array($atual['roteiros_enviados'] ?? null) ? $atual['roteiros_enviados'] : []];
            $card = (string) $atual['card_atual'];
            $r = wa_to_call('percorre', $wa, $nome, $grafo, $versao, $card, $ctx, false, $card);
            if ($r === 'fluxo') $feitos++;
        } finally {
            wa_to_call('destrava', $h);
        }
    }
    return $feitos;
}
