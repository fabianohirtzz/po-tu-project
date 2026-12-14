<?php
/* ============================================================
   A maquina de estados da conversa.

   Quem decide o proximo passo da conversa e o interpretador de fluxo
   (lib/wa-fluxo.php); este arquivo guarda as leis que ficam ACIMA dele e
   fala com o grafo em wa_processar / wa_fluxo_percorre.
   Estado (espelho do card atual, spec 6.5): aguardando | humano | encerrado.
   'novo' tem dois sentidos: SEM card_atual, e a conversa recem-criada que
   ainda nao respondeu nada; COM card_atual, e uma cadeia parada por falha de
   envio (o card_atual e o proximo a executar e ninguem esta sendo aguardado).
   A varredura de timeout so toca 'aguardando', nunca 'novo'.

   REGRA MAIS IMPORTANTE DO ARQUIVO: o eco (o que a cliente digita no
   celular) silencia o robo naquele contato para sempre. Sem isso, robo e
   humana falam por cima uma da outra com o cliente na linha.

   Toda dependencia externa (banco, envio, catalogo) entra por
   wa_motor_set_deps, para o teste rodar sem tocar a rede.
============================================================ */

require_once __DIR__ . '/po-data.php';
require_once __DIR__ . '/wa-db.php';
require_once __DIR__ . '/wa-fluxo.php';
require_once __DIR__ . '/wa-send.php';
require_once __DIR__ . '/wa-roteiro.php';
require_once __DIR__ . '/wa-fone.php';
require_once __DIR__ . '/wa-camp-recibo.php';
require_once __DIR__ . '/wa-ia.php';

// WA_SITE mora em wa-fluxo.php (o motor ja o requer): um dono so para o dominio.

function wa_motor_set_deps($d) {
    $GLOBALS['WA_DEPS'] = array_merge($GLOBALS['WA_DEPS'] ?? [], $d);
}
function wa_motor_set_anuncios($mapa) { $GLOBALS['WA_ANUNCIOS'] = $mapa; }

function wa_dep($nome) { return wa_fl_dep($nome); }
function wa_call($nome, ...$args) { return call_user_func_array(wa_dep($nome), $args); }

/* ---------- textos ---------- */
function wa_texto($chave, $vars = []) {
    $linhas = wa_call('select', 'po_wa_textos', 'chave=eq.' . rawurlencode($chave));
    // Filtra pela chave em vez de confiar em $linhas[0]: o select do
    // Postgrest de verdade ja devolve so a linha pedida, mas um simulador
    // pode devolver a tabela inteira, e pegar a primeira linha da lista
    // trocaria o texto de um evento pelo de outro (ex.: perguntas virando
    // envio_pdf) sem erro nenhum, so a mensagem errada saindo pro cliente.
    $t = null;
    foreach ($linhas as $l) {
        if (($l['chave'] ?? null) === $chave) { $t = $l['texto'] ?? ''; break; }
    }
    if ($t === null) {
        // Chave apagada no painel ou nunca cadastrada: sem isto o robo
        // manda mensagem em branco pro cliente em silencio. Quem decide o
        // que fazer com o corpo vazio e quem manda (wa_envia_texto ou o
        // proprio ponto de chamada), este log so entrega o rastro.
        error_log('wa_texto: chave nao encontrada em po_wa_textos: ' . $chave);
        $t = '';
    }
    foreach ($vars as $k => $v) $t = str_replace('{' . $k . '}', (string) $v, $t);
    // Placeholder sem valor nao pode vazar para o cliente.
    $t = preg_replace('/\{[a-z_]+\}/', '', $t);
    return wa_limpa_pontuacao($t);
}

/* Envia texto puro, mas nunca com o corpo vazio: uma chave apagada do
   painel nao pode virar mensagem em branco entregue ao cliente. Tratado
   como falha de envio, no mesmo formato de wa_send_text, para o chamador
   decidir com a mesma checagem de $envio['ok']. */
function wa_envia_texto($wa_id, $texto) {
    if ($texto === '') {
        error_log('wa_envia_texto: texto vazio, nada enviado para ' . $wa_id);
        return ['ok' => false, 'wamid' => null, 'erro' => 'texto vazio'];
    }
    $envio = wa_call('send_text', $wa_id, $texto);
    wa_registra_saida($wa_id, $envio, 'text', $texto);
    return $envio;
}

/* Meses por extenso, sem acento (mesma normalizacao de wa_normaliza). So
   entram na checagem de duvida combinados com "mas" (ver wa_tem_duvida) -
   nao criam duvida sozinhos, senao "a viagem e em outubro" viraria null. */
/* @deprecated Plano A: substituidas pelos cards botoes.
   De WA_MESES ate wa_respostas_numeradas/wa_resposta_data/wa_resposta_grupo,
   mais wa_envia_roteiro adiante: eram o roteamento da maquina de estados
   antiga e nenhuma e chamada por wa_processar. Ficam (com os testes) ate o
   Plano A estar no ar e verificado; so entao saem. wa_envia_roteiro mantem de
   proposito o `??` em data_label (nao pega string vazia); o caminho novo,
   wa_fluxo_vars_do_roteiro, usa `?:`. Nao conserte uma, apague as duas. */
const WA_MESES = [
    'janeiro','fevereiro','marco','abril','maio','junho',
    'julho','agosto','setembro','outubro','novembro','dezembro',
];

/* Frases que uma cliente de 60+ usa para nao decidir, e que nao sao nem
   sim nem nao. Medido com casos reais: "acho que sim, mas preciso ver com
   meu marido" e "sim, mas so em outubro" tem "sim" no meio e caiam no
   sim; "nao sei ainda" tem "nao" e caia no nao - os dois errados, porque
   nenhuma das duas decidiu nada. Checar duvida ANTES de sim/nao e o que
   impede isso. */
function wa_tem_duvida($t) {
    if (preg_match('/\b(acho que|nao sei|talvez|preciso ver|vou ver|depende|pode ser que|tenho que ver|vou pensar)\b/', $t)) {
        return true;
    }
    // "sim, mas so em outubro": confirmacao com ressalva de data que o
    // robo nao tem como conferir contra o roteiro (isso e trabalho da
    // humana). Nao tenta resolver "mas + qualquer condicao" no geral (um
    // reflexo generico desses ia caçar frase legitima demais), so o par
    // mas + mes, que e o caso medido de verdade com o publico da agencia.
    if (preg_match('/\bmas\b/', $t)) {
        foreach (WA_MESES as $mes) {
            if (preg_match('/\b' . $mes . '\b/', $t)) return true;
        }
    }
    return false;
}

/* ---------- interpretacao de sim/nao ----------
   Devolve true, false, ou null quando o trecho nao e nenhum dos dois (uma
   pergunta, por exemplo). Null nunca avanca o funil: preferimos deixar o
   lead parado a classifica-lo errado. */
function wa_sim_nao($t) {
    if (preg_match('/\b(nao|nunca|infelizmente|impossivel|nenhuma)\b/', $t)) return false;
    if (preg_match('/\b(sim|claro|tenho|posso|consigo|pode ser|isso|certo|perfeito|ja fui|ja viajei|ok)\b/', $t)) return true;
    return null;
}

/* ---------- as duas perguntas, lidas separadamente ----------
   As perguntas ("tem disponibilidade nessa data?" e "ja viajou em grupo?")
   saem numa mensagem so, e a resposta volta numa mensagem so. Antes, um
   unico veredicto plano decidia as duas, e o "nunca" da segunda jogava o
   lead em perdido: "tenho disponibilidade sim, mas nunca viajei em grupo"
   virava desqualificado. Numa operadora que VENDE viagem em grupo, quem
   nunca viajou em grupo e o cliente-alvo, nao o descarte.

   Quem desqualifica e SO a pergunta da data (spec, secao 5). A experiencia
   previa em grupo e informacao complementar: entra no lead quando o
   cliente falou dela, e fica null quando ninguem sabe.

   A leitura e por oracao: a frase e quebrada, cada pedaco e classificado
   pelo assunto (data, grupo ou solta) e so entao vira sim, nao ou null. */
const WA_MARCAS_GRUPO = ['grupo', 'grupos', 'excursao', 'excursoes', 'viajei', 'viajamos', 'viajado', 'primeira vez'];
const WA_MARCAS_DATA  = ['data', 'datas', 'disponibilidade', 'disponivel', 'periodo', 'agenda', 'livre', 'posso', 'consigo', 'nessa epoca'];

function wa_oracoes($texto) {
    // A quebra na pontuacao vem ANTES de wa_normaliza de proposito: a
    // normalizacao troca toda pontuacao por espaco, e sem quebrar antes
    // "tenho a data sim, mas nunca viajei em grupo" vira uma frase so,
    // onde o "nunca" da segunda resposta contamina a primeira.
    $oracoes = [];
    foreach (preg_split('/[.,;:!?\r\n]+/u', (string) $texto) as $parte) {
        $n = trim(wa_normaliza($parte));
        if ($n === '') continue;
        // "mas" e "e" separam as duas respostas tanto quanto a virgula
        // ("posso sim e nunca viajei em grupo").
        foreach (preg_split('/\b(?:mas|porem|e)\b/', $n) as $o) {
            $o = trim($o);
            if ($o !== '') $oracoes[] = $o;
        }
    }
    return $oracoes;
}

function wa_assunto_oracao($o) {
    // Grupo primeiro: a marca de grupo e mais especifica, entao uma oracao
    // que fala das duas coisas conta como resposta da segunda pergunta.
    foreach (WA_MARCAS_GRUPO as $m) if (preg_match('/\b' . $m . '\b/', $o)) return 'grupo';
    foreach (WA_MARCAS_DATA  as $m) if (preg_match('/\b' . $m . '\b/', $o)) return 'data';
    return 'solta';
}

/* Quando a pessoa numera ("1 sim 2 nao"), a numeracao e a evidencia mais
   forte que existe: cada numero aponta uma pergunta. So vale se pelo menos
   um dos dois lados decidir algo, senao "1 pessoa e 2 quartos" viraria
   resposta das perguntas. */
function wa_respostas_numeradas($texto) {
    $n = wa_normaliza($texto);
    if (!preg_match('/\b1\b\s*(.*?)\s*\b2\b\s*(.*)$/', $n, $m)) return null;
    $d = wa_sim_nao(trim($m[1]));
    $g = wa_sim_nao(trim($m[2]));
    if ($d === null && $g === null) return null;
    return ['data' => $d, 'grupo' => $g];
}

/* Pergunta 1: disponibilidade na data. E a unica que desqualifica. */
function wa_resposta_data($texto) {
    // Duvida em qualquer ponto da mensagem derruba a data para null: "sim,
    // mas so em outubro" e "acho que sim, preciso ver com meu marido" nao
    // decidiram nada. Null nao classifica ninguem, fica para a humana.
    if (wa_tem_duvida(wa_normaliza($texto))) return null;

    $num = wa_respostas_numeradas($texto);
    if ($num && $num['data'] !== null) return $num['data'];

    // A oracao que fala de data manda. Sem nenhuma, vale a primeira oracao
    // solta: a resposta da pergunta 1 vem primeiro na frase quase sempre.
    $solta = null;
    foreach (wa_oracoes($texto) as $o) {
        $assunto = wa_assunto_oracao($o);
        if ($assunto === 'data') {
            $v = wa_sim_nao($o);
            if ($v !== null) return $v;
        } elseif ($assunto === 'solta' && $solta === null) {
            $solta = wa_sim_nao($o);
        }
    }
    return $solta;
}

/* Pergunta 2: ja viajou em grupo. Nunca desqualifica, e so aceita
   evidencia explicita: um "sim" solto responde a pergunta 1, e carimbar
   qualif_grupo com ele seria inventar um dado que a dona vai ler no painel
   como se tivesse saido da boca do cliente. */
function wa_resposta_grupo($texto) {
    $num = wa_respostas_numeradas($texto);
    if ($num && $num['grupo'] !== null) return $num['grupo'];

    foreach (wa_oracoes($texto) as $o) {
        if (wa_assunto_oracao($o) === 'grupo') {
            $v = wa_sim_nao($o);
            if ($v !== null) return $v;
        }
    }
    return null;
}

/* Defesa 3 da spec 8.1: "Responda SAIR para nao receber mais".

   O casamento e ESTRITO - a palavra sozinha, com pontuacao e espaco ao
   redor. Duas razoes:

   1) "quero sair do grupo" e uma pergunta sobre a viagem, nao um descadastro.
   2) "cancelar" ficou FORA da lista de proposito: numa agencia de viagem
      "quero cancelar" quase sempre e cancelar uma reserva, e trata-lo como
      descadastro tiraria da lista justamente quem esta em negociacao. */
function wa_e_saida($texto) {
    return (bool) preg_match('/^\s*(sair|parar|descadastrar)[\s.!]*$/iu', (string) $texto);
}

/* ---------- estado ---------- */
function wa_conversa($wa_id) {
    $l = wa_call('select', 'po_wa_conversas', 'wa_id=eq.' . rawurlencode($wa_id));
    return $l[0] ?? null;
}
function wa_conversa_set($wa_id, $campos) {
    $campos['updated_at'] = gmdate('c');
    if (wa_conversa($wa_id)) {
        wa_call('update', 'po_wa_conversas', 'wa_id=eq.' . rawurlencode($wa_id), $campos);
    } else {
        wa_call('insert', 'po_wa_conversas', array_merge(['wa_id' => $wa_id], $campos));
    }
}
function wa_lead($wa_id) {
    $l = wa_call('select', 'po_leads', 'wa_id=eq.' . rawurlencode($wa_id));
    return $l[0] ?? null;
}
function wa_lead_set($wa_id, $campos) {
    if (wa_lead($wa_id)) {
        wa_call('update', 'po_leads', 'wa_id=eq.' . rawurlencode($wa_id), $campos);
    } else {
        // O telefone entra SO no insert: no update sobrescreveria a edicao
        // feita a mao no painel. O wa_id ja esta em E.164, entao serve como
        // telefone sem conversao. Sem isto, o lead nascido do eco (ela
        // inicia a conversa pelo celular, ou digita #proposta numa conversa
        // que o robo nunca viu) aparecia como "(sem nome)" com telefone
        // "-", e ela nao conseguia nem ligar para a pessoa a partir da
        // ficha. O nome, quando existe, ja vem em $campos.
        wa_call('insert', 'po_leads', array_merge(['wa_id' => $wa_id, 'telefone' => $wa_id], $campos));
    }
}

/* Escreve na linha do tempo de observacoes do lead, que e o que a dona le
   no painel. Sem isto, "entregue para atendimento humano" seria uma
   mudanca de estado invisivel: ela abriria a ficha sem saber por que o
   robo parou nem o que o cliente mandou. */
function wa_nota_lead($wa_id, $txt) {
    $lead  = wa_lead($wa_id);
    $notas = (is_array($lead) && isset($lead['notas']) && is_array($lead['notas'])) ? $lead['notas'] : [];
    $notas[] = ['ts' => gmdate('c'), 'txt' => $txt];
    wa_lead_set($wa_id, ['notas' => $notas]);
}

/* @deprecated Plano A: sem chamador desde que o fluxo decide quando chamar a humana
   (o fallback dos cards). Fica ate o Plano A estar no ar e verificado.

   Quantas mensagens o cliente mandou depois de o roteiro sair. O webhook
   grava a mensagem em po_wa_mensagens ANTES de chamar o motor, entao a que
   esta sendo processada agora ja esta contada: duas ou mais significa que
   ele voltou a escrever sem ter respondido as perguntas.

   A comparacao e estritamente maior que aguardando_desde de proposito: a
   mensagem que pediu o roteiro pode cair no mesmo segundo do envio, e
   conta-la faria o primeiro "quanto custa?" ja virar handoff. Errar para o
   lado de esperar mais uma mensagem e melhor do que tirar o robo da
   conversa cedo demais. */
function wa_msgs_do_cliente_depois($wa_id, $desde) {
    $corte = strtotime((string) $desde);
    if (!$corte) return 0;
    $linhas = wa_call('select', 'po_wa_mensagens',
        'wa_id=eq.' . rawurlencode($wa_id) . '&direcao=eq.in&order=ts.desc&limit=20');
    $n = 0;
    if (!is_array($linhas)) return 0;
    foreach ($linhas as $l) {
        if (($l['direcao'] ?? '') !== 'in') continue;
        $ts = strtotime((string) ($l['ts'] ?? ''));
        if ($ts && $ts > $corte) $n++;
    }
    return $n;
}

/* ---------- envio do roteiro ---------- */
function wa_envia_roteiro($wa_id, $r, $nome) {
    $legenda = wa_texto('envio_pdf', ['roteiro' => $r['titulo'] ?? '', 'nome' => $nome]);

    if (!empty($r['pdf_url'])) {
        $arquivo = ($r['slug'] ?? 'roteiro') . '.pdf';
        $envio = wa_call('send_doc', $wa_id, $r['pdf_url'], $arquivo, $legenda);
        wa_registra_saida($wa_id, $envio, 'document', $legenda);
    } else {
        // Sem PDF a conversa nao pode morrer: manda o link da pagina, que
        // sempre existe porque o roteiro esta ativo no banco.
        $envio = wa_envia_texto($wa_id, trim($legenda . "\n\n" . WA_SITE . '/roteiros/' . ($r['slug'] ?? '')));
    }

    // O estado so avanca se o roteiro de fato saiu. Sem esta checagem, um
    // envio que falhou (Graph API fora do ar, token vencido, telefone
    // invalido) marcava a conversa como "enviado_roteiro" mesmo sem o
    // cliente ter recebido nada - e o cron de timeout (Task 8) encerraria
    // esse lead por silencio 48h depois de uma mensagem que nunca chegou.
    // Melhor a dona ver a conversa parada do que o funil mentir.
    if (empty($envio['ok'])) {
        error_log('wa_envia_roteiro: falha ao enviar o roteiro para ' . $wa_id);
        return 'falha_envio';
    }

    // O documento saiu, entao o estado avanca AGORA, antes das perguntas.
    // Se a gravacao esperasse as perguntas e elas falhassem, a conversa
    // ficaria em 'novo' e a proxima mensagem do cliente reenviaria o PDF
    // inteiro: com a Graph API instavel, isso vira PDF duplicado em serie.
    // Cliente com o roteiro na mao e sem as perguntas e melhor do que
    // cliente recebendo o mesmo roteiro duas vezes.
    wa_conversa_set($wa_id, [
        'estado'           => 'enviado_roteiro',
        'roteiro_slug'     => $r['slug'] ?? null,
        'aguardando_desde' => gmdate('c'),
        'lembrete_at'      => null,
    ]);
    wa_lead_set($wa_id, ['roteiro' => $r['titulo'] ?? '']);

    // As duas perguntas vao na sequencia, sem pedir licenca: e exatamente
    // como a cliente faz na mao.
    $perguntas = wa_envia_texto($wa_id, wa_texto('perguntas', [
        'nome'    => $nome,
        'roteiro' => $r['titulo'] ?? '',
        'data'    => $r['data_label'] ?? 'na data prevista',
    ]));
    if (empty($perguntas['ok'])) {
        error_log('wa_envia_roteiro: roteiro saiu e as perguntas falharam, estado avancado assim mesmo para nao reenviar o PDF | ' . $wa_id);
        return 'falha_perguntas';
    }

    return 'enviou_roteiro';
}

/* ---------- atalhos digitados por ela ---------- */
function wa_atalho($wa_id, $texto) {
    $t = trim(mb_strtolower($texto, 'UTF-8'));

    if (strpos($t, '#proposta') === 0) {
        wa_lead_set($wa_id, ['status' => 'negociacao', 'proposta_at' => gmdate('c')]);
        return 'proposta';
    }
    /* #contrato e o nome que a equipe usa (contrato assinado = venda, reuniao
       de 24/11/2026); #fechou segue valendo. O valor e OPCIONAL: sem ele a
       venda entra com valor 0 e e completada na gaveta do lead. */
    if (strpos($t, '#fechou') === 0 || strpos($t, '#contrato') === 0) {
        $campos = ['status' => 'venda', 'venda_at' => gmdate('c')];
        // "#contrato 22900", "#contrato 22.900,50" ou "#contrato R$ 22.900"
        if (preg_match('/^#(?:fechou|contrato)\s+(?:r\$\s*)?([\d.,]+)/u', $t, $m)) {
            $n = str_replace(['.', ','], ['', '.'], $m[1]);
            if (is_numeric($n)) $campos['venda'] = (float) $n;
        }
        wa_lead_set($wa_id, $campos);
        return 'venda';
    }
    if (strpos($t, '#perdeu') === 0) {
        wa_lead_set($wa_id, ['status' => 'perdido']);
        return 'perdido';
    }
    return null;
}

/* ---------- ponto de entrada ---------- */
/* TRAVA POR CONTATO (segundo teste real, 25/11/2026). A Meta entrega cada
   mensagem numa requisicao propria, e tres mensagens seguidas da mesma pessoa
   rodavam AO MESMO TEMPO: duas viram "conversa nova" e as boas-vindas sairam
   duas vezes no mesmo segundo. Com a trava, a segunda espera a primeira
   terminar (inclusive a pausa do PDF) e le o estado que ela deixou. Pessoas
   diferentes nao se esperam. Se o arquivo da trava nao abrir, segue sem trava:
   melhor o risco de duplicar que o robo mudo. */
function wa_trava($wa_id, $espera = true) {
    $arq = rtrim(sys_get_temp_dir(), '/' . chr(92)) . DIRECTORY_SEPARATOR . 'po-wa-trava-' . md5((string) $wa_id) . '.lock';
    $h = @fopen($arq, 'c');
    if (!$h) return null;
    if (!flock($h, $espera ? LOCK_EX : (LOCK_EX | LOCK_NB))) { fclose($h); return null; }
    return $h;
}
function wa_destrava($h) {
    if (!$h) return;
    flock($h, LOCK_UN);
    fclose($h);
}

function wa_processar($ev) {
    $trava = wa_trava($ev['wa_id'] ?? '');
    try {
        return wa_processar_evento($ev);
    } finally {
        wa_destrava($trava);
    }
}

/* SO AGRADECE / SE DESPEDE? (04/12/2026). Caso real: a lead entrou na lista de
   espera, o robo se despediu, ela respondeu "Obrigada!" e recebeu as
   boas-vindas de novo, porque conversa encerrada volta pela porta. Mensagem
   feita SO de cortesia (obrigada, ok, valeu, tchau, emoji) depois do fim nao
   e pedido: o robo fica quieto. Basta UMA palavra fora da lista ("obrigada, e
   o Chile?") para nao ser so cortesia, e a conversa recomeca como sempre.
   Precisa de ao menos uma palavra de fechamento (ou so emoji): "boa noite"
   sozinho pode ser alguem voltando, e recomeca. Pura. */
const WA_CORTESIA_FECHA = ['obrigad', 'obg', 'brigad', 'agradec', 'grata', 'grato', 'gratidao', 'valeu', 'vlw', 'ok', 'okay',
    'okey', 'blz', 'beleza', 'certo', 'certinho', 'combinado', 'perfeito', 'otimo', 'otima', 'show', 'top',
    'tchau', 'abraco', 'abracos', 'abs', 'bj', 'bjs', 'beijo', 'beijos', 'aguardo', 'aguardando', 'amem',
    'abencoe', 'legal', 'entendi', 'entendido', 'joia', 'massa', 'maravilha'];
const WA_CORTESIA_RESTO = ['muito', 'mto', 'mt', 'muitissimo', 'de', 'nada', 'pela', 'pelo', 'por', 'a',
    'o', 'e', 'atencao', 'retorno', 'rapidez', 'gentileza', 'informacao', 'informacoes', 'info', 'boa',
    'bom', 'noite', 'tarde', 'dia', 'semana', 'ta', 'to', 'esta', 'tudo', 'bem', 'entao', 'deus',
    'voce', 'voces', 'sua', 'seu', 'ate', 'mais', 'logo', 'breve', 'fico', 'no', 'na', 'aguardo', 'sim',
    'otimo', 'ai', 'tb', 'tambem', 'querida', 'querido', 'lindo', 'linda'];
function wa_so_agradece($texto) {
    $t = trim((string) $texto);
    if ($t === '') return false;
    $t = mb_strtolower($t, 'UTF-8');
    $t = strtr($t, ['á'=>'a','à'=>'a','â'=>'a','ã'=>'a','é'=>'e','ê'=>'e','í'=>'i','ó'=>'o','ô'=>'o',
                    'õ'=>'o','ú'=>'u','ü'=>'u','ç'=>'c']);
    // tudo que nao e letra vira espaco (pontuacao, emoji, numero)
    $palavras = preg_split('/[^a-z]+/', $t, -1, PREG_SPLIT_NO_EMPTY);
    if (!$palavras) return true;                 // so emoji/pontuacao: 👍 🙏
    if (count($palavras) > 12) return false;
    $fecha = false;
    foreach ($palavras as $p) {
        $e_fecha = false;
        foreach (WA_CORTESIA_FECHA as $f) {
            // radicais curtos (obrigad, agradec, grat, brigad) casam pelo inicio
            if ($p === $f || (strlen($f) >= 4 && strpos($p, $f) === 0)) { $e_fecha = true; break; }
        }
        if ($e_fecha) { $fecha = true; continue; }
        if (!in_array($p, WA_CORTESIA_RESTO, true)) return false;
    }
    return $fecha;
}

/* "Lais", "Laís", "Laiiiss", "LAIS" como palavra inteira ("Laisa" nao conta). */
function wa_chamou_lais($texto) {
    return (bool) preg_match('/(?<![\p{L}\p{N}])la+[iíì]+s+(?![\p{L}\p{N}])/iu', (string) $texto);
}

/* TEM CARA DE LEAD? (26/11/2026, decisao do Fabiano). O robo so puxa conversa
   com numero desconhecido quando a primeira mensagem parece de quem quer
   viajar; o resto nasce com a Lais. Antes ele presumia que todo desconhecido
   era lead, e entrava em conversa de conhecido fora da agenda (vidraceiro,
   amigo que nao chamou pelo nome). Medido de 25 a 26/11: os 7 leads reais
   passariam todos (6 de anuncio, 1 do site) e os 9 erros ficariam de fora.
   O erro que sobra e um lead que escreve so "oi": ele cai com a Lais, que e
   como era antes do robo. Funcao PURA: destinos e roteiros chegam prontos, e
   so sao consultados se os sinais baratos nao bastarem (callables). */
const WA_LEAD_PALAVRAS = ['viag', 'viaj', 'roteir', 'excurs', 'pacote', 'cruzeir', 'turismo', 'passeio', 'destino', 'passagen'];
/* A IA COMO SEGUNDA OPINIAO (27/11/2026, lib/wa-ia.php). Sinal FORTE (anuncio,
   site, botao, mensagem padrao do anuncio) entra direto, sem chamada. Texto sem
   sinal nenhum ("oi", vidraceiro) fica com a Lais, sem chamada. A IA so e
   consultada em dois casos: MIDIA (audio, video, imagem: a regra nao le), onde
   ela pode deixar entrar; e texto com sinal FRACO (palavra de viagem, destino,
   roteiro), onde ela pode VETAR ("Lais, e aquela viagem do meu pai?"). Sem
   veredito (IA fora, sem chave), vale exatamente a regra de antes. */
function wa_parece_lead($ev, $destinos, $roteiros, $ia = null) {
    if (!empty($ev['ad_id']) || !empty($ev['ctwa_clid'])) return true;                       // anuncio
    if (in_array($ev['tipo_msg'] ?? '', ['button', 'button_reply', 'list_reply'], true)) return true; // resposta a modelo/botao
    if (($ev['tipo_msg'] ?? '') === 'unsupported') return true; // resposta a saudacao do anuncio com formulario (30/11)
    $cru = (string) ($ev['texto'] ?? '');
    if (preg_match('/\(ref\s*[a-z]-/i', $cru)) return true;                                   // botao do site
    $t = ' ' . trim(wa_normaliza($cru)) . ' ';
    if (strpos($t, ' vim pelo site ') !== false || strpos($t, ' posso ter mais informac') !== false) return true;

    $midia = in_array($ev['tipo_msg'] ?? '', WA_IA_MIDIAS, true);
    $fraco = false;
    $alvo = trim($cru . ' ' . (string) ($ev['legenda'] ?? ''));
    if ($alvo !== '') {
        foreach (explode(' ', trim(wa_normaliza($alvo))) as $tok) {
            foreach (WA_LEAD_PALAVRAS as $p) if ($tok !== '' && strpos($tok, $p) === 0) { $fraco = true; break 2; }
        }
        if (!$fraco) {
            $d = is_callable($destinos) ? $destinos() : $destinos;
            $fraco = (bool) wa_match_destinos($alvo, (array) $d);
        }
        if (!$fraco) {
            $r = is_callable($roteiros) ? $roteiros() : $roteiros;
            $fraco = (bool) wa_match_roteiros($alvo, (array) $r);
        }
    }
    if (!$fraco && !$midia) return false;

    $ia = $ia ?? ($GLOBALS['WA_DEPS']['ia_lead'] ?? 'wa_ia_lead');
    $v = $ia($ev);
    // Guardado para wa_ia_transcricao: o audio que nomeia o roteiro pula para ele.
    $GLOBALS['WA_IA_VEREDITO'] = ['wamid' => (string) ($ev['wamid'] ?? ''), 'v' => $v];
    $aceita = wa_ia_aceita($v);
    return $aceita === null ? $fraco : $aceita;
}

/* Janela da conversa "recente" (08/12/2026): sem boas-vindas de novo, e a
   viagem de antes vale como contexto para a IA. */
const WA_RECENTE_SEG = 86400;
/* Ate quando a resposta a pergunta de antes ainda e lida nela (14/12/2026). */
const WA_RETOMA_SEG = 259200;   // 3 dias

/* A mensagem que chegou ANTES da pergunta atual e uma rajada do primeiro
   contato que nomeia um roteiro? (ver wa_processar_evento) */
function wa_rajada_com_roteiro($conv, $ev, $texto, $desde) {
    if (($conv['estado'] ?? '') !== 'aguardando' || $desde < time() - 120) return false;
    $versao_id = (string) ($conv['fluxo_versao_id'] ?? '');
    $grafo = $versao_id !== '' ? wa_fluxo_grafo($versao_id) : null;
    if (!is_array($grafo) || (string) ($conv['card_atual'] ?? '') !== (string) ($grafo['inicial'] ?? '')) return false;
    if (wa_slug_do_anuncio($ev) !== null) return true;
    return trim((string) $texto) !== '' && (bool) wa_match_roteiros($texto, wa_fluxo_roteiros_venda((array) wa_call('roteiros')));
}

/* RESPOSTA AUTOMATICA DE EMPRESA (14/12/2026). "Essa e uma mensagem
   automatica", "Agradecemos o seu contato, responderemos em breve": o robo
   respondia a outro robo. Pura. */
const WA_AUTOMATICA = ['mensagem automatica', 'resposta automatica', 'agradece o contato', 'agradece seu contato',
    'agradece o seu contato', 'agradecemos o seu contato', 'agradecemos seu contato', 'agradecemos o contato',
    'agradecemos pelo contato', 'agradece pelo contato', 'obrigado pelo contato com', 'obrigada pelo contato com',
    'responderemos em breve', 'retornaremos em breve', 'em breve retornaremos', 'retornaremos o mais breve',
    'retornaremos assim que', 'estamos fora do horario', 'fora do nosso horario', 'fora do horario de atendimento',
    'nosso horario de atendimento e', 'recebemos sua mensagem', 'recebemos a sua mensagem',
    'nao conseguimos atender sua ligacao', 'no momento nao podemos atender', 'estamos ausentes',
    'seu atendimento foi finalizado', 'digite de 0 a 10', 'nao realizamos atendimento por este numero',
    'sua mensagem sera registrada'];
function wa_resposta_automatica($texto) {
    $t = ' ' . trim(preg_replace('/\s+/', ' ', wa_normaliza((string) $texto))) . ' ';
    if (trim($t) === '') return false;
    foreach (WA_AUTOMATICA as $f) if (strpos($t, ' ' . $f . ' ') !== false) return true;
    return false;
}

/* O contexto de roteamento a partir da conversa gravada. Um lugar so: a
   retomada do card e a pausa (agendado) leem a mesma coisa. */
function wa_ctx_da_conversa($conv) {
    $ctx = ['roteiro_slug' => $conv['roteiro_slug'] ?? null, 'tentativas' => (int) ($conv['tentativas'] ?? 0),
            'destino_nome' => $conv['destino_nome'] ?? null,
            'roteiros_enviados' => is_array($conv['roteiros_enviados'] ?? null) ? $conv['roteiros_enviados'] : [],
            'roteiros_extra' => is_array($conv['roteiros_extra'] ?? null) ? $conv['roteiros_extra'] : []];
    return $ctx;
}

/* A saudacao de um atalho do card inicial: o primeiro do tipo, ou o de indice
   $i. Vazia quando nao ha. */
/* wa_fluxo_opcao_lista mora em lib/wa-fluxo.php desde 14/12/2026 (o roteador usa). */

function wa_saudacao_atalho($card, $tipo, $i = null) {
    foreach (wa_atalhos_do_card($card) as $k => $a) {
        if ($i !== null ? $k === $i : $a['tipo'] === $tipo) return (string) $a['saudacao'];
    }
    return '';
}

function wa_processar_evento($ev) {
    $wa_id = $ev['wa_id'];
    $texto = (string) ($ev['texto'] ?? '');
    $nome  = $ev['nome'] ?? '';

    if ($ev['tipo'] === 'status') {
        /* O recibo atualiza po_wa_envios, e SO ele. Nao passa por
           wa_registra_evento de proposito: o wamid de um status E o da
           mensagem original e po_wa_mensagens.wamid e unique, entao recibo e
           eco competiriam pela mesma linha e o eco viraria 'duplicado' -
           fazendo o robo nao se calar. */
        wa_camp_recibo($ev['wamid'] ?? '', $ev['texto'] ?? '');
        return 'status';
    }

    /* ----- eco: ela falou pelo celular ----- */
    if ($ev['tipo'] === 'eco') {
        // ...ou fomos nos. O eco pode ser o proprio envio do robo voltando
        // pela Cloud API, e trata-lo como handoff silenciaria o robo no
        // primeiro PDF que ele mandasse, em toda conversa. O log de saida
        // (wa_registra_saida) e o que permite separar os dois.
        if (wa_msg_do_robo($ev['wamid'] ?? '')) return 'eco_do_robo';

        $conv      = wa_conversa($wa_id);
        $ja_humano = ($conv['estado'] ?? '') === 'humano';

        $acao = wa_atalho($wa_id, $texto);

        /* Documento numa conversa ja QUALIFICADA (ou ja em humano) e proposta,
           com alta confianca no fluxo dela. Cobre o esquecimento do atalho.

           A qualificacao e exigida de proposito, e e o ponto delicado daqui:
           no motor antigo a rede era o estado 'qualificado', que significava
           "respondeu as duas perguntas". Com o interpretador, 'aguardando' vale
           desde a PRIMEIRA mensagem (a boas-vindas ja deixa a conversa assim),
           entao aceitar 'aguardando' sozinho faria o PDF dela virar
           `negociacao` + `proposta_at` para quase todo contato novo - inflando
           a etapa Proposta do Funil e distorcendo os Relatorios em silencio. O
           equivalente novo de 'qualificado' e a ficha ter `qualif_at`, que o
           card `marca` da qualificacao grava. Em 'humano' nao se exige nada:
           ali ela ja esta conduzindo o atendimento.
           A ficha so e lida quando o evento e documento: nenhum eco comum
           ganha uma consulta a mais por causa disto. */
        $lead_eco = ($ev['tipo_msg'] ?? '') === 'document' ? wa_lead($wa_id) : null;
        if (!$acao && ($ev['tipo_msg'] ?? '') === 'document'
            && (($conv['estado'] ?? '') === 'humano'
                || (($conv['estado'] ?? '') === 'aguardando' && !empty($lead_eco['qualif_at'])))) {
            wa_lead_set($wa_id, ['status' => 'negociacao', 'proposta_at' => gmdate('c')]);
            $acao = 'proposta';
        }

        // Qualquer fala dela pelo celular e handoff, tenha sido atalho,
        // documento ou frase qualquer: o robo se cala aqui, sempre - mesmo
        // quando a fala tambem disparou uma acao de funil. Sem isto, um
        // atalho ou PDF digitado a partir de um estado que o robo ainda
        // controla (enviado_roteiro, qualificado) deixava o estado como
        // estava, e a proxima mensagem do cliente era respondida pelo robo
        // por cima da humana, que ja estava na conversa.
        if (!$ja_humano) {
            wa_conversa_set($wa_id, ['estado' => 'humano', 'silenciado_at' => gmdate('c')]);
        }

        if ($acao) return $acao;
        return $ja_humano ? 'ja_humano' : 'silenciou';
    }

    /* SAIR vem antes de tudo, inclusive do silencio. O silencio existe para
       o robo nao falar por cima da humana; nao existe para a pessoa perder o
       direito de sair da lista. Por isso o CARIMBO acontece sempre e so a
       RESPOSTA respeita o silencio. */
    if ($ev['tipo'] === 'mensagem' && wa_e_saida($ev['texto'] ?? '')) {
        wa_lead_set($wa_id, ['opt_out_at' => gmdate('c')]);
        $conv = wa_conversa($wa_id);
        if (empty($conv['silenciado_at'])) {
            /* Nao prometer a volta: NADA limpa opt_out_at, nem o painel nem o
               motor, entao "e so escrever aqui" e promessa que o sistema nao
               cumpre - a pessoa escreve, nada acontece, e a agencia fica com a
               conta. Enquanto nao existir o caminho de volta, a frase diz o que
               e verdade: o canal continua aberto para falar com a equipe. */
            wa_envia_texto($wa_id,
                'Tudo bem, você não vai mais receber nossas mensagens sobre viagens. ' .
                'Se precisar de alguma coisa, é só chamar a nossa equipe neste mesmo número.');
            wa_conversa_set($wa_id, ['estado' => 'encerrado']);
        }
        return 'opt_out';
    }

    /* Resposta automatica de outra empresa: o robo nao responde a robo, nem
       cria ficha. Lead de anuncio nunca chega assim. */
    if ($ev['tipo'] === 'mensagem' && empty($ev['ad_id']) && wa_resposta_automatica($texto)) {
        return 'automatica';
    }

    /* ----- mensagem do cliente ----- */
    $conv = wa_conversa($wa_id);
    /* Conversa com o robo nas ultimas 24h (08/12/2026): quem volta a escrever
       logo depois de a conversa terminar nao recebe as boas-vindas de novo, e
       a IA le a mensagem dele com a viagem de antes no contexto. Lido AQUI,
       antes de qualquer escrita deste evento mexer no updated_at. */
    $recente = $conv && !empty($conv['updated_at'])
        && strtotime((string) $conv['updated_at']) > time() - WA_RECENTE_SEG;

    /* Conversa entregue a humana nunca volta para o robo, com UMA excecao
       (10/12/2026): o pedido de um roteiro a venda que a equipe nao responde
       (wa_humano_pede_roteiro). */
    if (($conv['estado'] ?? '') === 'humano') {
        return wa_humano_pede_roteiro($wa_id, $ev, $texto) ? 'humano_roteiro_agendado' : 'silenciado';
    }

    /* Conversa que o robo ENCERROU (despedida, lista de espera, perdido):
       "Obrigada!", reacao ou figurinha e cortesia, nao pedido. Sem isto a
       mensagem voltava pela porta e a pessoa recebia as boas-vindas de novo
       (04/12/2026). Pedido de verdade ("e o Chile?") recomeca como sempre. */
    if (($conv['estado'] ?? '') === 'encerrado'
        && (in_array($ev['tipo_msg'] ?? '', ['reaction', 'sticker'], true) || wa_so_agradece($texto))) {
        return 'agradeceu';
    }

    /* Mensagem enviada ANTES de a pergunta atual sair (rajada: "Ola", "Teste",
       "07" em seis segundos). Ela nao responde a pergunta, que a pessoa nem
       tinha visto; responder cada uma empilha "nao entendi" na tela. A hora e
       a do WhatsApp (quando a pessoa enviou), e aguardando_desde e gravado
       logo depois de a pergunta sair. Vem antes do reinicio do lembrete, que
       reescreve aguardando_desde. */
    $refaz_porta = false;
    if (in_array($conv['estado'] ?? '', ['aguardando', 'agendado'], true) && !empty($conv['aguardando_desde']) && !empty($ev['ts'])) {
        $desde = strtotime((string) $conv['aguardando_desde']);
        if ($desde !== false && (int) $ev['ts'] < $desde) {
            /* Excecao (14/12/2026): rajada no PRIMEIRO contato. Um `unsupported`
               do anuncio chegou junto com "Gostaria de informacoes sobre o grupo
               para o Vietna"; o robo respondeu o ilegivel com o menu e o texto
               de verdade foi descartado aqui. Se a conversa esta parada nas
               boas-vindas ha menos de 2 minutos e a mensagem de tras nomeia um
               roteiro (ou veio de anuncio conhecido), ela refaz a porta. */
            if (!wa_rajada_com_roteiro($conv, $ev, $texto, $desde)) return 'antes_da_pergunta';
            $refaz_porta = true;
        }
    }

    /* CONVERSA AGENDADA (07/12/2026): o PDF ja saiu e a pergunta de
       qualificacao sai sozinha daqui a pouco (card com atraso). Agradecimento,
       reacao e figurinha nao mudam nada: a pergunta sai na hora marcada.
       Qualquer outra coisa ("qual o valor no single?", audio, "gostei") e a
       pessoa puxando conversa com o material na mao: vai para a equipe, que e
       quem responde duvida. O robo perguntar "voce chegou a ver o material?"
       depois de ela ja ter falado dele seria pior que nao perguntar. */
    /* Desde 08/12/2026 a mensagem da pausa e INTERPRETADA como resposta a
       pergunta que ainda ia sair (teste do Fabiano: "gostei, como funciona
       para reservar?" ficou sem resposta nenhuma). A IA escolhe a saida
       daquele card: quem quer reservar segue o "Posso nessa data", quem quer
       outras datas segue o dele, pergunta vai para a equipe. A pergunta
       agendada nunca sai (a pessoa ja respondeu). Sem IA, ou sem saida, a
       conversa vai para o card humano do fluxo, que AVISA o cliente. */
    if (($conv['estado'] ?? '') === 'agendado') {
        if (in_array($ev['tipo_msg'] ?? '', ['reaction', 'sticker'], true) || wa_so_agradece($texto)) {
            return 'agendado_cortesia';
        }
        $versao_id = (string) ($conv['fluxo_versao_id'] ?? '');
        $grafo = $versao_id !== '' ? wa_fluxo_grafo($versao_id) : null;
        $atual = (string) ($conv['card_atual'] ?? '');
        if (is_array($grafo) && isset($grafo['cards'][$atual])) {
            $ctx = wa_ctx_da_conversa($conv);
            $ctx['pdf_lembrete'] = wa_pdf_lembrete_pode($wa_id, $conv);
            $ia = wa_fluxo_interpreta($grafo, $atual, $ev, $ctx);
            if ($ia !== null && $ia['motivo'] === 'cortesia') return 'agendado_cortesia';
            // A pergunta agendada continua valendo: sai na hora marcada.
            if ($ia !== null && $ia['motivo'] === 'material') return wa_lembra_pdf($wa_id);
            $dest = $ia !== null ? $ia['card'] : ($grafo['humano'] ?? null);
            if (is_string($dest) && isset($grafo['cards'][$dest])) {
                wa_conversa_set($wa_id, ['agendado_at' => null]);
                wa_fluxo_percorre($wa_id, $nome, $grafo, $versao_id, $dest, $ia !== null ? $ia['ctx'] : $ctx, false);
                return $ia !== null ? 'agendado_ia' : 'agendado_humano';
            }
        }
        wa_entrega_humana($wa_id, 'O cliente escreveu depois de receber o roteiro, antes da pergunta automática. A conversa fica com a equipe.');
        return 'agendado_humano';
    }

    // O cliente voltou a falar: o relogio do timeout recomeca do zero. E o
    // significado real de "ele respondeu", e vale para qualquer mensagem,
    // nao so para a que o robo consegue interpretar. Sem isto, um
    // lembrete_at de ontem sobrevivia a conversa viva e wa_varre_timeouts
    // encerrava como perdida uma conversa em que o cliente escreveu
    // minutos antes (a varredura decide pelo lembrete_at e ignora o
    // aguardando_desde depois que ele existe).
    if (!empty($conv['lembrete_at'])) {
        // O aguardando_desde reinicia junto, e nao por simetria: zerar so o
        // lembrete_at deixaria a conversa com "esperando ha mais de 24h"
        // ainda verdadeiro, e a varredura seguinte mandaria OUTRO lembrete
        // na hora, e mais um a cada mensagem do cliente. O relogio
        // recomecar e as duas coisas.
        $agora = gmdate('c');
        wa_conversa_set($wa_id, ['lembrete_at' => null, 'aguardando_desde' => $agora]);
        $conv['lembrete_at']      = null;
        $conv['aguardando_desde'] = $agora;
    }

    /* SO NUMERO NOVO (25/11/2026). No primeiro teste real o robo entrou na
       conversa de uma cliente que falava com a Lais e nao estava na base. A
       API nao mostra a agenda nem o historico do celular dela, entao a agenda
       exportada (.vcf) foi carregada em po_wa_agenda. Numero 'teste' (equipe)
       passa por cima de tudo. Erro de leitura NAO atende e NAO grava nada: nem
       arrisca o robo num conhecido, nem prende um lead novo com a equipe para
       sempre por causa de uma queda de banco. */
    $agenda = '';
    if (!$conv) {
        $linhas = wa_call('select_estrito', 'po_wa_agenda', 'wa_id=eq.' . rawurlencode($wa_id) . '&select=acao&limit=1');
        if ($linhas === null) return 'agenda_indisponivel';
        $agenda = (string) ($linhas[0]['acao'] ?? '');
    }
    /* O numero de TESTE passa por cima de QUEM a pessoa e (agenda, base), nunca
       do que a mensagem DIZ (nome da Lais, mensagem ilegivel, cara de lead).
       Em 27/11/2026 o Fabiano mandou um audio para a Lais pelo numero de teste
       e o robo entrou: a equipe tambem conversa com ela por esses numeros. Para
       testar o robo, escreve-se como lead ("quero saber da viagem"). */
    $teste = $agenda === 'teste';

    if (!$conv && !$teste && $agenda === 'nao_atender' && !wa_lead($wa_id)) {
        // conhecido da agenda, sem ficha: fica com a equipe e nao vira lead no funil
        wa_conversa_set($wa_id, ['estado' => 'humano', 'silenciado_at' => gmdate('c')]);
        return 'agenda';
    }

    // Primeiro contato: cria lead e contato.
    if (!$conv && !$teste && ($ja = wa_lead($wa_id))
        && (!empty($ja['cliente']) || $agenda === 'nao_atender' || trim((string) ($ja['origem_import'] ?? '')) !== '')) {
        /* Cliente da base (aprovado na Revisao), contato importado (agenda ou
           CRM, revisado ou nao) ou da agenda do celular: o robo nao atende.
           Decisao de 25/11/2026: robo so para numero novo. */
        wa_conversa_set($wa_id, ['estado' => 'humano', 'silenciado_at' => gmdate('c')]);
        wa_nota_lead($wa_id, 'Contato da base escreveu no WhatsApp. O robô só atende número novo: a conversa fica com a equipe.');
        return 'cliente_base';
    }

    /* CHAMOU A LAIS PELO NOME (26/11/2026). Conhecido que nao esta salvo no
       celular dela nem na base ("Oi Lais, bom dia", "Falaaa Laiiiss") recebia
       as boas-vindas do robo. Lead de anuncio e do site nao escreve o nome
       dela. Vale em qualquer mensagem enquanto o robo conduz, nao so na
       primeira. Sem ficha, nao vira lead no funil (igual a agenda). */
    if (wa_chamou_lais($texto)) {
        wa_conversa_set($wa_id, ['estado' => 'humano', 'silenciado_at' => gmdate('c')]);
        if (wa_lead($wa_id)) wa_nota_lead($wa_id, 'A pessoa chamou a Laís pelo nome no WhatsApp: o robô saiu e a conversa fica com a equipe.');
        return 'chamou_lais';
    }
    /* PRIMEIRA MENSAGEM QUE O ROBO NAO LE (26/11/2026). Tipo "unsupported" (a
       API nao entrega o conteudo: enquete, visualizacao unica, mensagem de
       outro sistema) e reacao (so existe sobre mensagem que ja estava na
       conversa) nao sao lead chegando: o robo dava boas-vindas a algo que nem
       leu, e a ficha virava lead falso no funil. Fica com a equipe. */
    /* Excecao (27/11/2026): veio de ANUNCIO. A mensagem do anuncio do Vietna
       chegou como `unsupported` e o lead ficou sem resposta nenhuma. Quem clica
       no anuncio quer saber da viagem, leia o robo a mensagem ou nao. */
    /* E desde 30/11/2026 o `unsupported` entra MESMO SEM anuncio: o anuncio
       com formulario manda a saudacao "Preencha o formulario abaixo para se
       cadastrar" (que nao chega ao webhook), e a resposta do lead chega como
       `unsupported` e SEM o referral. Medido: 0 de 17 `unsupported` tinham o
       anuncio, e os 7 primeiros contatos `unsupported` de 27/11 eram todos
       leads de anuncio que ficaram sem resposta. Agenda e base ja barraram
       conhecido antes daqui. A reacao continua com a equipe. */
    $de_anuncio = !empty($ev['ad_id']) || !empty($ev['ctwa_clid']);
    if (!$conv && !$de_anuncio && ($ev['tipo_msg'] ?? '') === 'reaction') {
        wa_conversa_set($wa_id, ['estado' => 'humano', 'silenciado_at' => gmdate('c')]);
        return 'nao_lido';
    }

    /* RAJADA COM MENSAGEM ILEGIVEL NA FRENTE (06/12/2026). O lead do anuncio
       do Vietna mandou um `unsupported` e, 2 segundos depois, "Gostaria de
       informacoes sobre o grupo para o Vietna". O robo respondeu ao
       `unsupported` (sem texto, sem anuncio) com o menu, e o texto de verdade
       foi descartado como `antes_da_pergunta`. Agora o primeiro contato
       ilegivel espera uns segundos: se outra mensagem da pessoa chegou atras
       dele, quem decide e ela, e este evento so sai do caminho. O webhook
       grava o lote inteiro antes de processar (whatsapp.php), entao a de tras
       ja esta contada mesmo vindo na mesma entrega. */
    if (!$conv && ($ev['tipo_msg'] ?? '') === 'unsupported' && !empty($ev['ts'])) {
        wa_call('pausa', 4);
        if (wa_msgs_do_cliente_depois($wa_id, gmdate('c', (int) $ev['ts'])) > 0) return 'rajada';
    }

    // Numero sem ficha e sem cara de lead: fica com a Lais (wa_parece_lead).
    // A regra e injetavel so para os testes antigos, que usam "oi" como primeira
    // mensagem generica; em producao nada a define e vale wa_parece_lead.
    $parece_lead = $GLOBALS['WA_DEPS']['parece_lead'] ?? 'wa_parece_lead';
    if (!$conv && !wa_lead($wa_id)
        && !$parece_lead($ev, function () { return wa_call('destinos'); }, function () { return wa_call('roteiros'); })) {
        wa_conversa_set($wa_id, ['estado' => 'humano', 'silenciado_at' => gmdate('c')]);
        return 'nao_lead';
    }
    if (!$conv && ($ja = wa_lead($wa_id))) {
        /* A pessoa ja tem ficha (CRM, agenda, site) e escreve pela primeira
           vez. A ficha e a dona (regra 1 do Armando): so preenche o que esta
           vazio. Gravar status 'novo' aqui tirava a venda do faturamento, e
           nome/origem/telefone sobrescreviam o que a equipe cadastrou. */
        $vazio = function ($k) use ($ja) { return trim((string) ($ja[$k] ?? '')) === ''; };
        $campos = [];
        if ($vazio('nome') && trim((string) $nome) !== '') $campos['nome'] = $nome;
        if ($vazio('ad_id') && !empty($ev['ad_id']))         $campos['ad_id'] = $ev['ad_id'];
        if ($vazio('ctwa_clid') && !empty($ev['ctwa_clid'])) $campos['ctwa_clid'] = $ev['ctwa_clid'];
        if ($campos) wa_lead_set($wa_id, $campos);
        wa_conversa_set($wa_id, ['estado' => 'novo']);
        $conv = wa_conversa($wa_id);
    } elseif (!$conv) {
        wa_lead_set($wa_id, [
            'nome'      => $nome,
            'telefone'  => $wa_id,
            'status'    => 'novo',
            'origem'    => $ev['ad_id'] ? 'pago' : 'whatsapp',
            'ad_id'     => $ev['ad_id'],
            'ctwa_clid' => $ev['ctwa_clid'],
        ]);
        wa_conversa_set($wa_id, ['estado' => 'novo']);
        $conv = wa_conversa($wa_id);
    }

    /* Conversa com ponto marcado: 'aguardando' (o card ja foi entregue e
       espera a resposta) ou 'novo' com card_atual (cadeia interrompida por
       falha de envio: o card_atual e o PROXIMO A EXECUTAR e ninguem esta
       sendo aguardado, por isso o estado nao e 'aguardando': a varredura de
       timeout trataria como "o cliente calou"). */
    $estado  = $conv['estado'] ?? '';
    $retoma = !$refaz_porta && in_array($estado, ['aguardando', 'novo'], true) && !empty($conv['card_atual']);

    /* ----- conversa com ponto marcado -----
       Duas situacoes: aguardando a resposta de um card que espera, ou cadeia
       parada por falha de envio (estado 'novo', ninguem sendo aguardado).
       A porta NAO e resolvida aqui (spec 6.11): mensagem que chega com a
       conversa esperando botao vai para o fallback daquele card, nunca para
       outro fluxo. O grafo e o da versao que a conversa carimbou ao entrar. */
    if ($retoma) {
        $versao_id = (string) ($conv['fluxo_versao_id'] ?? '');
        if ($versao_id === '') {
            error_log('wa_processar: conversa com ponto marcado (aguardando ou cadeia parada) sem fluxo_versao_id | ' . $wa_id);
            wa_entrega_humana($wa_id, 'A conversa estava parada num card, mas sem versão de fluxo registrada. Entregue para atendimento humano.');
            return 'card_perdido';
        }
        $grafo = wa_fluxo_grafo($versao_id);
        // null COM versao_id preenchido e "nao sei" (versao apagada ou banco
        // fora), e nunca "sem fluxo": resolver a porta de novo faria quem esta
        // no meio da conversa receber as boas-vindas outra vez.
        if ($grafo === null) {
            error_log('wa_processar: grafo da versao ' . $versao_id . ' indisponivel, nada feito | ' . $wa_id);
            return 'grafo_indisponivel';
        }
        $atual = (string) $conv['card_atual'];
        if (!isset($grafo['cards'][$atual])) {
            error_log('wa_processar: card_atual ' . $atual . ' nao existe na versao ' . $versao_id . ' | ' . $wa_id);
            wa_entrega_humana($wa_id, 'O robô perdeu o ponto da conversa (o card em que ela estava não existe mais no fluxo). Entregue para atendimento humano.');
            return 'card_perdido';
        }
        /* `destino_nome` entra aqui porque a resposta que o usa chega numa
           MENSAGEM NOVA: o atalho de destino o semeia num passo, e o card
           `marca` com `+destino` - e o lembrete do cron - o leem no passo
           seguinte. Sem ele no contexto, a espera nao seria anotada e o
           lembrete sairia "ainda quer saber da ?". */
        $ctx = wa_ctx_da_conversa($conv);
        /* Retomada: o card_atual ainda nao foi entregue (cadeia interrompida)
           ou nao e de um tipo que espera. Roteia-lo pularia o card que falhou,
           e o cliente nunca receberia a pergunta. A mensagem dele nao decide
           nada aqui: so reabre a cadeia de onde parou, sem repetir o que saiu. */
        if ($estado === 'novo' || !in_array($grafo['cards'][$atual]['tipo'] ?? '', WA_CARD_ESPERA, true)) {
            return wa_fluxo_percorre($wa_id, $nome, $grafo, $versao_id, $atual, $ctx, false);
        }
        // Botao e lista: so o clique carrega o id de uma opcao. Texto digitado
        // nao e escolha: se "turquia" valesse como slug, quem escreve em vez de
        // tocar na lista escolheria um roteiro sem querer.
        // Card `roteiros`: a excecao. Os roteiros saem como texto numerado, nao
        // ha o que tocar, entao o texto digitado e a unica forma de escolher
        // (o publico e 60+ e digita). Quem decide se ele casa e o proprio
        // wa_fluxo_proximo, que ali nao olha as opcoes do card.
        $digita   = ($grafo['cards'][$atual]['tipo'] ?? '') === 'roteiros';
        $clique   = in_array($ev['tipo_msg'] ?? '', ['list_reply', 'button_reply', 'button'], true);
        $resposta = ($clique || $digita) ? $texto : '';
        /* A IA le o que foi digitado ou falado (08/12/2026); clique, numero e
           nome de roteiro seguem deterministicos dentro do roteador. */
        if (!$clique) $ctx['pdf_lembrete'] = wa_pdf_lembrete_pode($wa_id, $conv);
        $p = wa_fluxo_proximo_ia($grafo, $atual, $resposta, $ctx, $texto, $ev);
        // So agradeceu: nada muda, a pergunta continua valendo.
        if (($p['motivo'] ?? '') === 'cortesia') return 'cortesia';
        // Perguntou o que o PDF responde: o lembrete, e a pergunta segue aberta.
        if (($p['motivo'] ?? '') === 'material') return wa_lembra_pdf($wa_id);
        /* Clique num botao de mensagem ANTERIOR (segundo teste real, 25/11/2026):
           com duas boas-vindas na tela, o segundo toque em "Conhecer as
           viagens" chegava com a conversa ja na lista e caia no "nao
           entendi", fora de ordem. Clique que o card atual NAO reconhece como
           escolha (opcao dele, ou roteiro do card de roteiros) e ignorado em
           silencio: o que vale e a pergunta atual. Texto digitado segue o
           caminho de sempre. `button` (resposta rapida de modelo) nao e de card. */
        if ($clique && ($ev['tipo_msg'] ?? '') !== 'button'
            && !in_array($p['motivo'] ?? '', ['opcao', 'escolheu'], true)) {
            return 'clique_antigo';
        }
        // A lista dinamica aceita qualquer id como slug, mas lista so devolve
        // list_reply: um toque de BOTAO ali e sempre de mensagem anterior.
        $c_at = $grafo['cards'][$atual];
        if (($ev['tipo_msg'] ?? '') === 'button_reply' && ($c_at['tipo'] ?? '') === 'lista'
            && (($c_at['config']['fonte'] ?? '') === 'roteiros')) {
            return 'clique_antigo';
        }
        if ($p['card'] === null) {
            error_log('wa_processar: card ' . $atual . ' sem saida (' . $p['motivo'] . ') | ' . $wa_id);
            wa_entrega_humana($wa_id, 'O card em que a conversa estava não tem saída para essa resposta. Entregue para atendimento humano.');
            return 'card_perdido';
        }
        return wa_fluxo_percorre($wa_id, $nome, $grafo, $versao_id, $p['card'], $p['ctx'], false);
    }

    /* ----- conversa fora de card que espera: a porta decide ----- */
    $fluxos = wa_fluxos_ativos();
    if ($fluxos === null) {
        error_log('wa_processar: lista de fluxos indisponivel, nada feito | ' . $wa_id);
        return 'grafo_indisponivel';
    }
    $porta = wa_fluxo_porta($ev, $fluxos);
    if ($porta === null) {
        // Sem fluxo ligado o robo nao inventa resposta. A mensagem fica no
        // log e a equipe atende pelo app.
        error_log('wa_processar: nenhum fluxo ligado atende a mensagem | ' . $wa_id);
        return 'sem_fluxo';
    }
    $versao_id = (string) $porta['versao_atual'];
    $grafo = wa_fluxo_grafo($versao_id);
    if ($grafo === null) {
        error_log('wa_processar: grafo da versao ' . $versao_id . ' indisponivel, nada feito | ' . $wa_id);
        return 'grafo_indisponivel';
    }
    $inicial = (string) ($grafo['inicial'] ?? '');
    if ($inicial === '' || !isset($grafo['cards'][$inicial])) {
        error_log('wa_processar: card inicial da versao ' . $versao_id . ' nao existe | ' . $wa_id);
        wa_entrega_humana($wa_id, 'O fluxo que atenderia essa mensagem está sem card inicial. Entregue para atendimento humano.');
        return 'card_perdido';
    }

    // Conversa nova (ou recomecada): o contexto nasce limpo. Carregar o
    // roteiro_slug de uma conversa encerrada faria quem volta um mes depois
    // receber o PDF da viagem de antes. So o anuncio mapeado semeia o roteiro.
    $slug = wa_slug_do_anuncio($ev);
    $ctx_novo = ['roteiro_slug' => $slug, 'tentativas' => 0];

    /* CLIQUE NUM BOTAO DEPOIS DO FIM (14/12/2026). "Conhecer as viagens" ou
       "Estou avaliando" tocado numa mensagem antiga, com a conversa ja
       encerrada, recebia as boas-vindas de novo. O botao ainda diz o que a
       pessoa quer: segue o destino dele, com a viagem daquela conversa. */
    $clique_porta = in_array($ev['tipo_msg'] ?? '', ['button_reply', 'list_reply'], true);
    if ($clique_porta && $conv && trim($texto) !== '') {
        foreach ($grafo['cards'] as $c) {
            foreach ((array) ($c['opcoes'] ?? []) as $o) {
                $d = (string) ($o['destino'] ?? '');
                if ((string) ($o['id'] ?? '') !== trim($texto) || !isset($grafo['cards'][$d])) continue;
                $ctx_c = $ctx_novo;
                if ($slug === null && !empty($conv['roteiro_slug'])) $ctx_c['roteiro_slug'] = $conv['roteiro_slug'];
                return wa_fluxo_percorre($wa_id, $nome, $grafo, $versao_id, $d, $ctx_c, true);
            }
        }
    }

    /* PONTO 1: a PRIMEIRA frase da conversa passa pelos atalhos do card
       inicial, e pode entrar no fluxo pelo destino do atalho em vez do card
       inicial. O ponto 2 (conversa parada num card que espera) e roteado por
       wa_fluxo_proximo; aqui nao ha card esperando - a conversa esta
       nascendo - entao o desvio e desta funcao.

       A SAUDACAO sai ANTES do salto, e essa ordem e o ponto da regra. Pular o
       card inicial pula a unica apresentacao que a agencia tem: sem ela, quem
       escreve "quero o Chile" recebe um PDF como primeira mensagem da vida,
       sem um "oi" antes. Saudacao vazia (ou so espaco) salta CALADO - e
       decisao da cliente, por atalho, nao acidente.

       Lei do envio: se a saudacao NAO saiu, a conversa nao avanca. Seguir
       para a cadeia deixaria o cliente com o PDF e sem a apresentacao, e com
       o estado gravado como se tudo tivesse saido. A ficha do primeiro
       contato ja existe neste ponto (ela e criada bem antes do roteamento) e
       segue sem card_atual: a proxima mensagem dele reabre o ponto 1 inteiro.

       Mensagem sem texto (audio, foto) nao dispara nada: wa_fluxo_atalho
       devolve null para texto vazio, e o certo e o menu. */
    /* Audio/video/imagem que a IA ouviu como lead: a transcricao entra no lugar
       do texto SO aqui, nos atalhos (27/11/2026). "Quero o roteiro da Grecia"
       falado pula para a Grecia em vez de receber o menu. */
    $texto_atalho = trim($texto) !== '' ? $texto : wa_ia_transcricao($ev);
    $at = wa_fluxo_atalho($grafo, $grafo['cards'][$inicial], $texto_atalho, $ctx_novo);
    /* A frase nao nomeou nada, mas o ANUNCIO nomeou: o lead vai direto ao
       roteiro, pela mesma porta do atalho de roteiro (saudacao, PDF, pergunta).
       A frase vem antes porque e a pessoa falando ("quero falar com alguem"). */
    if ($at === null && $slug !== null) {
        $at = wa_fluxo_atalho_slug($grafo, $grafo['cards'][$inicial], $slug);
    }
    /* PRIMEIRO CONTATO ILEGIVEL (09/12/2026). O lead do anuncio do Vietna
       escreveu "gostaria de saber mais sobre o grupo para o Vietna" e a Meta
       entregou so um `unsupported` vazio: sem texto, sem transcricao, sem o
       anuncio. Ele recebia "Como podemos ajudar?" e sumia (30 casos em 14
       dias). Sem nada para ler, quem chega assim quer conhecer uma viagem: vai
       direto para a lista, pelo botao do card inicial que leva a ela, com a
       saudacao do atalho de roteiro. Anuncio conhecido ja decidiu acima.
       A regra da rajada (texto chegando atras do ilegivel) vem antes, entao
       aqui so chega o ilegivel que ficou sozinho. */
    /* VOLTOU RESPONDENDO A PERGUNTA DE ANTES (14/12/2026). A conversa sobre
       uma viagem terminou (ultimo lembrete, "estou avaliando") e a pessoa volta
       com "consegui ler sim, mas a data nao coincide com minhas ferias": era a
       resposta da pergunta da data, e ela recebia as boas-vindas. Ate
       WA_RETOMA_SEG depois, a mensagem e lida NA pergunta que ficou aberta,
       com a viagem de antes. Nome de outra viagem ja decidiu acima. */
    if ($at === null && $conv && !$clique_porta && trim((string) ($conv['roteiro_slug'] ?? '')) !== ''
        && !empty($conv['updated_at']) && strtotime((string) $conv['updated_at']) > time() - WA_RETOMA_SEG) {
        $w = wa_fluxo_card_da_pergunta($grafo, (string) ($conv['card_atual'] ?? ''));
        if ($w !== null && $w !== $inicial) {
            $ctx_r = wa_ctx_da_conversa($conv);
            $ctx_r['tentativas'] = 0;
            $ctx_r['roteiros_extra'] = [];
            $ctx_r['pdf_lembrete'] = wa_pdf_lembrete_pode($wa_id, $conv);
            $ia = wa_fluxo_interpreta($grafo, $w, $ev, $ctx_r);
            if ($ia !== null) {
                if ($ia['motivo'] === 'cortesia') return 'agradeceu';
                if ($ia['motivo'] === 'material') return wa_lembra_pdf($wa_id);
                if (is_string($ia['card']) && isset($grafo['cards'][$ia['card']])) {
                    return wa_fluxo_percorre($wa_id, $nome, $grafo, $versao_id, $ia['card'], $ia['ctx'], true);
                }
            }
        }
    }
    /* PEDIDO GENERICO DE INFORMACAO (14/12/2026). "Gostaria de informacoes.",
       "Valor da viagem", "Tenho interesse passe valores", "Procuro informacion"
       iam para a equipe ou recebiam o menu, e o lead sumia. Quem pede
       informacao sem nomear viagem recebe a lista de viagens (o anuncio
       conhecido ja decidiu acima). Quem falou com o robo nas ultimas 24h sobre
       uma viagem segue para a IA, que tem a viagem de antes no contexto. */
    if ($at === null && wa_pede_info($texto_atalho) && !($recente && !empty($conv['roteiro_slug']))) {
        $lista = wa_fluxo_opcao_lista($grafo, $inicial);
        if ($lista !== null) {
            $at = ['card' => $lista, 'tipo' => 'info', 'roteiro_slug' => null, 'destino_nome' => null,
                   'saudacao' => wa_saudacao_atalho($grafo['cards'][$inicial], 'roteiro')];
        }
    }
    if ($at === null && ($ev['tipo_msg'] ?? '') === 'unsupported' && trim((string) $texto_atalho) === '') {
        $lista = wa_fluxo_opcao_lista($grafo, $inicial);
        if ($lista !== null) {
            $at = ['card' => $lista, 'tipo' => 'ilegivel', 'roteiro_slug' => null, 'destino_nome' => null,
                   'saudacao' => wa_saudacao_atalho($grafo['cards'][$inicial], 'roteiro')];
        }
    }
    /* IA NA PORTA (08/12/2026): a frase nao casou nome de viagem nem palavra,
       entao a IA le o que a pessoa quer entre as saidas do card inicial. Para
       quem chega pela primeira vez, so vale pedir uma viagem especifica ou um
       atalho de palavras (cada um com a sua saudacao): o resto recebe as
       boas-vindas e o menu, como sempre. Para quem falou com o robo nas
       ultimas 24h vale qualquer saida, sem saudacao, com a viagem de antes no
       contexto ("gostei, como reservo?" vai para a equipe, nao para o menu). */
    if ($at === null) {
        $ctx_ia = $ctx_novo;
        if ($recente && !empty($conv['roteiro_slug'])) $ctx_ia['roteiro_slug'] = $conv['roteiro_slug'];
        $ia = wa_fluxo_interpreta($grafo, $inicial, $ev, $ctx_ia);
        if ($ia !== null && $ia['motivo'] === 'cortesia') {
            if ($recente) return 'agradeceu';
        } elseif ($ia !== null) {
            $k = (string) $ia['saida'];
            $card_ini = $grafo['cards'][$inicial];
            $saud = null;
            if (strpos($k, 'rot_') === 0) $saud = wa_saudacao_atalho($card_ini, 'roteiro');
            elseif (strpos($k, 'at_') === 0) $saud = wa_saudacao_atalho($card_ini, null, (int) substr($k, 3));
            // atalho lido na fala/transcricao (viagem sem data, encerrada, roteiro)
            elseif (strpos($k, 'atalho_') === 0) $saud = wa_saudacao_atalho($card_ini, substr($k, 7));
            elseif ($recente) $saud = '';
            if ($saud !== null) {
                $at = ['card' => $ia['card'], 'tipo' => 'ia', 'saudacao' => $saud,
                       'roteiro_slug' => $ia['ctx']['roteiro_slug'] ?? null,
                       'destino_nome' => $ia['ctx']['destino_nome'] ?? null];
            }
        }
    }
    if ($at !== null) {
        $saud = trim((string) $at['saudacao']);
        /* Lead de ANUNCIO nao recebe a saudacao do atalho (reuniao de
           07/12/2026): a saudacao dele e a do proprio anuncio, configurada na
           campanha, e duas boas-vindas seguidas soam como robo. Ele vai direto
           a apresentacao do roteiro. */
        if ($de_anuncio) $saud = '';
        // Falou com o robo nas ultimas 24h: as boas-vindas ja foram dadas.
        if ($recente) $saud = '';
        if ($saud !== '') {
            $envio = wa_call('send_text', $wa_id, $saud);
            wa_registra_saida($wa_id, $envio, 'text', $saud);
            if (empty($envio['ok']) || empty($envio['wamid'])) {
                error_log('wa_processar: saudacao do atalho do card inicial nao saiu ('
                    . (string) ($envio['erro'] ?? 'envio sem confirmacao') . '), a conversa nao avancou | ' . $wa_id);
                return 'falha_envio';
            }
        }
        /* O atalho que nomeia roteiro VENCE o slug semeado pelo anuncio: a
           pessoa acabou de dizer de qual viagem quer falar. */
        if ($at['roteiro_slug'] !== null)  $ctx_novo['roteiro_slug']  = $at['roteiro_slug'];
        if ($at['destino_nome'] !== null)  $ctx_novo['destino_nome']  = $at['destino_nome'];
        if (!empty($at['roteiros_extra'])) $ctx_novo['roteiros_extra'] = $at['roteiros_extra'];
        return wa_fluxo_percorre($wa_id, $nome, $grafo, $versao_id, $at['card'], $ctx_novo, true);
    }

    return wa_fluxo_percorre($wa_id, $nome, $grafo, $versao_id, $inicial, $ctx_novo, true);
}

/* ---------- o interpretador, do lado do motor ---------- */

/* WA_FLUXO_MAX_PASSOS mora em lib/wa-fluxo.php, que este arquivo ja requer. O
   simulador (lib/wa-sim.php) tem o MESMO teto e nao pode requerer o motor (a
   seta e db/send/po-data <- fluxo <- sim/motor <- timeout), entao a constante
   mudou de casa para o arquivo que os dois alcancam. Dois numeros seriam dois
   tetos que desandam separados. */

/* Fluxos que podem atender: ligados e publicados. null = o banco nao
   respondeu (NAO e "nenhum fluxo"). O order= e FIXO de proposito: com dois
   fluxos `palavra` de valores diferentes e uma mensagem que casa os dois, sem
   ele vence a linha que o banco devolveu primeiro, ao acaso. Com ele, vence o
   fluxo mais antigo, sempre o mesmo. */
/* O roteiro do anuncio de onde a mensagem veio, ou null. Primeiro o mapa
   (po_wa_anuncios: ad_id -> slug). Anuncio que o mapa nao conhece: o TITULO e
   o TEXTO do anuncio (vem no referral) dizem a viagem. Um roteiro so, entre os
   que estao no site; e o mapa aprende, para os proximos leads do mesmo anuncio
   (inclusive os que chegam sem texto, como `unsupported`). Dois roteiros no
   texto: nada. */
function wa_slug_do_anuncio($ev) {
    if (empty($ev['ad_id'])) return null;
    $mapa = $GLOBALS['WA_ANUNCIOS'] ?? null;
    if ($mapa === null) {
        $linhas = wa_call('select', 'po_wa_anuncios', 'ad_id=eq.' . rawurlencode($ev['ad_id']));
        $slug = $linhas[0]['roteiro_slug'] ?? null;
    } else {
        $slug = $mapa[$ev['ad_id']] ?? null;
    }
    if ($slug === null && trim((string) ($ev['anuncio_texto'] ?? '')) !== '') {
        $no_site = array_values(array_filter((array) wa_call('roteiros'), 'wa_fluxo_roteiro_no_site'));
        // Sem o referral separado (eventos antigos, testes), o texto inteiro vale como corpo.
        $anuncio = is_array($ev['anuncio'] ?? null) && $ev['anuncio'] ? $ev['anuncio'] : ['body' => (string) $ev['anuncio_texto']];
        $slug = wa_roteiro_do_anuncio($anuncio, $no_site);
        if ($slug !== null) {
            wa_call('insert', 'po_wa_anuncios', ['ad_id' => (string) $ev['ad_id'], 'roteiro_slug' => $slug,
                'rotulo' => mb_substr((string) $ev['anuncio_texto'], 0, 120)]);
            if (isset($GLOBALS['WA_ANUNCIOS']) && is_array($GLOBALS['WA_ANUNCIOS'])) $GLOBALS['WA_ANUNCIOS'][(string) $ev['ad_id']] = $slug;
        }
    }
    return $slug;
}

/* ---------- "esta no PDF" (10/12/2026) ----------
   Depois do PDF, quem pergunta valor, data ou "mais informacoes" recebe um
   lembrete gentil de que esta tudo no documento logo acima, sem sugerir que
   a pessoa nao leu. UMA vez por conversa: a segunda pergunta ja e de quem
   abriu o PDF e precisa de gente, e vai para a equipe como antes. */
const WA_PDF_LEMBRETE = 'Fico feliz com o seu interesse! Todas essas informações estão no PDF que enviamos logo acima, '
    . 'com o roteiro dia a dia, os serviços incluídos, os valores e as condições de pagamento. '
    . 'É só tocar no documento para abrir. Se depois de ver ficar alguma dúvida, é só escrever por aqui que a nossa equipe ajuda.';
const WA_PDF_LEMBRETE_SEG = 172800;   // o PDF precisa ter saido nas ultimas 48h

/* O robo mandou um PDF a esta pessoa nas ultimas 48h e ainda nao mandou o
   lembrete? Le o log de envios. Banco fora = false (vai para a equipe, como
   antes: nunca um lembrete de PDF que talvez nao exista). */
function wa_pdf_lembrete_pode($wa_id, $conv) {
    if (trim((string) ($conv['roteiro_slug'] ?? '')) === '') return false;
    $linhas = wa_call('select', 'po_wa_mensagens', 'wa_id=eq.' . rawurlencode($wa_id) . '&direcao=eq.out&autor=eq.robo'
        . '&ts=gte.' . rawurlencode(gmdate('c', time() - WA_PDF_LEMBRETE_SEG)) . '&select=tipo,texto,autor');
    $pdf = false;
    foreach ((array) $linhas as $l) {
        if (($l['autor'] ?? '') !== 'robo') continue;
        if ((string) ($l['texto'] ?? '') === WA_PDF_LEMBRETE) return false;
        if (($l['tipo'] ?? '') === 'document') $pdf = true;
    }
    return $pdf;
}

/* Manda o lembrete. A conversa nao muda: a pergunta (aberta ou agendada)
   continua valendo. */
function wa_lembra_pdf($wa_id) {
    $envio = wa_envia_texto($wa_id, WA_PDF_LEMBRETE);
    if (empty($envio['ok']) || empty($envio['wamid'])) {
        error_log('wa_lembra_pdf: o lembrete nao saiu (' . (string) ($envio['erro'] ?? 'sem confirmacao') . ') | ' . $wa_id);
        return 'falha_envio';
    }
    return 'lembrou_pdf';
}

/* ---------- pedido de roteiro numa conversa da equipe (10/12/2026) ----------
   Caso real: o contato tinha falado com a Laís em 03/12 (conversa com a
   equipe para sempre) e hoje voltou pelo anuncio do Vietna pedindo "saber
   mais sobre o grupo para o Vietna". Ninguem respondeu.

   Agora, quando a mensagem pede UM roteiro a venda, pelo anuncio de onde veio
   ou pelo nome no texto, o robo AGENDA a mesma porta do atalho de roteiro do
   card inicial (apresentacao, PDF, pergunta) para daqui a
   WA_HUMANO_ESPERA_MIN minutos, no horario permitido. Se a Laís responder
   antes, o eco dela devolve a conversa para a equipe e nada sai. So sinal
   forte, sem IA. E so em conversa PARADA: a equipe nao falou com a pessoa
   nos ultimos WA_HUMANO_PARADA_SEG (quem esta negociando o Vietna com a Laís
   e escreve "Vietna" nao recebe o PDF no meio da conversa). Pelo TEXTO, o
   numero da agenda pessoal dela fica de fora (amigo comentando a viagem);
   pelo ANUNCIO, nao: clicou no anuncio, e interesse. */
const WA_HUMANO_ESPERA_MIN = 15;
const WA_HUMANO_PARADA_SEG = 259200;   // 3 dias

function wa_humano_pede_roteiro($wa_id, $ev, $texto) {
    $fluxos = wa_fluxos_ativos();
    if (!$fluxos) return false;
    $porta = wa_fluxo_porta($ev, $fluxos);
    if ($porta === null) return false;
    $versao_id = (string) $porta['versao_atual'];
    $grafo = wa_fluxo_grafo($versao_id);
    $inicial = (string) ($grafo['inicial'] ?? '');
    if (!is_array($grafo) || !isset($grafo['cards'][$inicial])) return false;

    $card = $grafo['cards'][$inicial];
    $card['config']['atalhos'] = array_values(array_filter(wa_atalhos_do_card($card), function ($a) {
        return $a['tipo'] === 'roteiro';
    }));
    $pelo_anuncio = false;
    $at = wa_fluxo_atalho($grafo, $card, $texto, ['roteiro_slug' => null, 'tentativas' => 0]);
    if ($at === null) {
        $slug = wa_slug_do_anuncio($ev);
        if ($slug !== null) {
            $at = wa_fluxo_atalho_slug($grafo, $card, $slug);
            $pelo_anuncio = $at !== null;
        }
    }
    if ($at === null || empty($at['roteiro_slug'])) return false;

    if (!$pelo_anuncio) {
        $ag = wa_call('select_estrito', 'po_wa_agenda', 'wa_id=eq.' . rawurlencode($wa_id) . '&select=acao&limit=1');
        if ($ag === null || ($ag[0]['acao'] ?? '') === 'nao_atender') return false;
    }
    $equipe = wa_call('select_estrito', 'po_wa_mensagens', 'wa_id=eq.' . rawurlencode($wa_id) . '&autor=eq.humano'
        . '&ts=gte.' . rawurlencode(gmdate('c', time() - WA_HUMANO_PARADA_SEG)) . '&select=ts,autor&limit=1');
    if ($equipe === null) return false;
    foreach ($equipe as $l) {
        if (($l['autor'] ?? '') === 'humano' && strtotime((string) ($l['ts'] ?? '')) > time() - WA_HUMANO_PARADA_SEG) return false;
    }

    wa_conversa_set($wa_id, [
        'estado'           => 'agendado',
        'card_atual'       => $at['card'],
        'fluxo_versao_id'  => $versao_id,
        'roteiro_slug'     => $at['roteiro_slug'],
        'destino_nome'     => null,
        'tentativas'       => 0,
        'roteiros_enviados' => [],
        'lembrete_at'      => null,
        'agendado_at'      => gmdate('c', wa_horario_permitido(time() + WA_HUMANO_ESPERA_MIN * 60)),
        'aguardando_desde' => gmdate('c'),
    ]);
    error_log('wa_processar: pedido de roteiro numa conversa da equipe, apresentacao agendada | ' . $wa_id);
    return true;
}

function wa_fluxos_ativos() {
    return wa_call('select_estrito', 'po_wa_fluxos',
        'ativo=eq.true&versao_atual=not.is.null&select=id,nome,gatilho,gatilho_valor,ativo,versao_atual'
        . '&order=created_at.asc,id.asc');
}

/* Entrega a conversa a humana e deixa o motivo na ficha, para ela abrir o
   lead sem saber por que o robo parou e encontrar a explicacao. Nunca deixa a
   conversa muda: e o destino de tudo que o fluxo nao sabe resolver. */
function wa_entrega_humana($wa_id, $nota) {
    wa_conversa_set($wa_id, ['estado' => 'humano', 'silenciado_at' => gmdate('c'), 'lembrete_at' => null]);
    wa_nota_lead($wa_id, $nota);
}

/* Executa a partir de $card ate a conversa esperar, terminar ou travar.
   $estampar = esta e a ENTRADA num fluxo (porta ou salto): so ai se grava
   fluxo_versao_id. Conversa em andamento nunca o reescreve: editar e
   republicar o fluxo nao pode jogar quem esta a meio caminho num grafo onde
   o card_atual dela talvez nem exista.

   Lei do envio: card_atual/estado so avancam depois de a mensagem sair.
   A unica excecao e o `terminal`: ok diz se saiu, terminal diz para onde a
   conversa vai, e a humana recebe a conversa mesmo com o aviso falhado. */
/* $sem_atraso: o card que o cron esta executando AGORA porque o atraso dele
   venceu (wa_varre_agendados). So ele pula a espera; um segundo card com
   atraso mais adiante na mesma cadeia agenda de novo. */
function wa_fluxo_percorre($wa_id, $nome, $grafo, $versao_id, $card, $ctx, $estampar, $sem_atraso = null) {
    $fluxos = null;   // carregado so se houver salto
    $passos = 0;
    $progresso = false;   // algum card desta cadeia ja SAIU
    while (true) {
        if ($passos >= WA_FLUXO_MAX_PASSOS) {
            error_log('wa_fluxo_percorre: teto de ' . WA_FLUXO_MAX_PASSOS . ' passos | ' . $wa_id);
            wa_entrega_humana($wa_id, 'O fluxo encadeou cards sem nunca esperar o cliente e foi interrompido. Entregue para atendimento humano.');
            return 'teto_passos';
        }
        $passos++;

        /* CARD COM ATRASO (07/12/2026): a cadeia para ANTES dele e o cron o
           executa quando o tempo vencer, ajustado ao horario comercial
           (wa_horario_permitido). A conversa fica 'agendado': nao e
           'aguardando', porque ninguem foi perguntado ainda, e a varredura de
           lembrete nao pode cobrar resposta de pergunta que nao saiu.
           `aguardando_desde` marca o fim da cadeia: mensagem do cliente com
           hora anterior a ela e rajada, nao resposta. */
        $atraso = wa_fluxo_atraso($grafo['cards'][$card] ?? null);
        if ($atraso > 0 && $card !== $sem_atraso) {
            $quando = wa_horario_permitido(time() + $atraso * 60);
            $agenda = [
                'card_atual'   => $card,
                'tentativas'   => (int) ($ctx['tentativas'] ?? 0),
                'roteiro_slug' => $ctx['roteiro_slug'] ?? null,
                'destino_nome' => $ctx['destino_nome'] ?? null,
                'roteiros_enviados' => array_values((array) ($ctx['roteiros_enviados'] ?? [])),
                'roteiros_extra'    => array_values((array) ($ctx['roteiros_extra'] ?? [])),
                'lembrete_at'  => null,
                'estado'       => 'agendado',
                'agendado_at'  => gmdate('c', $quando),
                'aguardando_desde' => gmdate('c'),
            ];
            if ($estampar) $agenda['fluxo_versao_id'] = $versao_id;
            wa_conversa_set($wa_id, $agenda);
            return 'agendado';
        }

        $r   = wa_fluxo_executa($grafo, $card, $wa_id, $ctx, $nome);
        $ctx = $r['ctx'];
        $grava = [
            'card_atual'   => $card,
            'tentativas'   => (int) ($ctx['tentativas'] ?? 0),
            'roteiro_slug' => $ctx['roteiro_slug'] ?? null,
            'destino_nome' => $ctx['destino_nome'] ?? null,
            'roteiros_enviados' => array_values((array) ($ctx['roteiros_enviados'] ?? [])),
            'roteiros_extra'    => array_values((array) ($ctx['roteiros_extra'] ?? [])),
            'lembrete_at'  => null,
        ];
        if ($estampar) $grava['fluxo_versao_id'] = $versao_id;

        if ($r['terminal'] !== null) {
            if (!$r['ok']) error_log('wa_fluxo_percorre: card ' . $card . ' terminal ' . $r['terminal'] . ' sem o aviso enviado (' . $r['erro'] . '), conversa entregue assim mesmo | ' . $wa_id);
            if ($r['terminal'] === 'humano') {
                wa_conversa_set($wa_id, $grava + ['estado' => 'humano', 'silenciado_at' => gmdate('c')]);
                wa_nota_lead($wa_id, $r['ok']
                    ? 'O fluxo entregou a conversa para atendimento humano.'
                    : 'O fluxo entregou a conversa para atendimento humano, mas o card não pôde ser enviado (' . $r['erro'] . ').');
            } else {
                wa_conversa_set($wa_id, $grava + ['estado' => 'encerrado']);
            }
            return 'fluxo';
        }

        if (!$r['ok']) {
            error_log('wa_fluxo_percorre: envio falhou no card ' . $card . ' (' . $r['erro'] . ') | ' . $wa_id);
            // Lei do envio: nao registrar o que NAO chegou, mas tambem nao
            // esquecer o que chegou. Se cards anteriores desta cadeia ja
            // saidas (um PDF, por exemplo), grava ate onde chegou: o card
            // que falhou vira o proximo a executar, e a mensagem seguinte
            // retoma dele sem repetir o PDF. Sem progresso, nada a gravar.
            // O estado NAO vira 'aguardando': ninguem esta sendo aguardado.
            //
            // E por isso mesmo a cadeia parada precisa de NOTA NA FICHA: a
            // varredura ignora 'novo' (corretamente), entao nenhum relogio
            // alcanca esta linha. Sem a nota, o cliente recebeu o PDF, a
            // pergunta nunca chegou, e se ele nao escrever de novo a conversa
            // morre invisivel. O auto-conserto existe (qualquer mensagem
            // seguinte retoma a cadeia) mas depende de ele insistir, e o
            // publico 60+ da agencia e justamente quem nao insiste. A ficha e
            // o que a Lais le, e o unico canal que sobra neste caminho.
            if ($progresso) {
                wa_conversa_set($wa_id, $grava + ['estado' => 'novo']);
                wa_nota_lead($wa_id, 'O robô enviou parte das mensagens e a próxima falhou ('
                    . $r['erro'] . '). A conversa está parada neste ponto.');
            }
            return 'falha_envio';
        }
        $progresso = true;

        if ($r['espera']) {
            wa_conversa_set($wa_id, $grava + ['estado' => 'aguardando', 'aguardando_desde' => gmdate('c')]);
            return 'fluxo';
        }

        // Card que nao espera: segue para o proximo sem olhar resposta.
        /* '' no texto cru de proposito: aqui o robo avanca um card que nao
           espera resposta, entao nao ha frase do cliente a interpretar. */
        $p = wa_fluxo_proximo($grafo, $card, '', $ctx, '');

        if ($p['motivo'] === 'proximo') {
            $card = $p['card'];
            $ctx  = $p['ctx'];
            continue;
        }

        if ($p['motivo'] === 'ir_para_fluxo') {
            $destino = (string) ($grafo['cards'][$card]['config']['fluxo'] ?? '');
            if ($fluxos === null) $fluxos = wa_fluxos_ativos();
            if ($fluxos === null) {
                error_log('wa_fluxo_percorre: lista de fluxos indisponivel no salto | ' . $wa_id);
                return 'grafo_indisponivel';
            }
            $alvo = null;
            foreach ($fluxos as $f) {
                if ((string) ($f['id'] ?? '') === $destino) { $alvo = $f; break; }
            }
            if ($alvo === null) {
                error_log('wa_fluxo_percorre: salto para fluxo ausente, desligado ou nao publicado: ' . $destino . ' | ' . $wa_id);
                wa_entrega_humana($wa_id, 'O fluxo mandou a conversa para outro fluxo que não está no ar. Entregue para atendimento humano.');
                return 'card_perdido';
            }
            $novo = wa_fluxo_grafo((string) $alvo['versao_atual']);
            if ($novo === null) {
                error_log('wa_fluxo_percorre: grafo do fluxo de destino indisponivel | ' . $wa_id);
                return 'grafo_indisponivel';
            }
            $inicial = (string) ($novo['inicial'] ?? '');
            if ($inicial === '' || !isset($novo['cards'][$inicial])) {
                error_log('wa_fluxo_percorre: fluxo de destino sem card inicial | ' . $wa_id);
                wa_entrega_humana($wa_id, 'O fluxo de destino está sem card inicial. Entregue para atendimento humano.');
                return 'card_perdido';
            }
            // Entrar em outro fluxo e uma entrada: carimba a versao DELE.
            $grafo     = $novo;
            $versao_id = (string) $alvo['versao_atual'];
            $estampar  = true;
            $card      = $inicial;
            $ctx['tentativas'] = 0;
            continue;
        }

        // Sem proximo valido e sem terminal: o grafo acabou no meio (card que
        // nao espera, sem proximo que exista). A conversa encerra, igual a um
        // card `fim` - mas sem nenhuma despedida ter sido desenhada, e nenhum
        // relogio alcanca conversa encerrada. A NOTA e o unico aviso: a ficha
        // e o que a Lais le, e o card fim de proposito nao deixa nota nenhuma,
        // entao a nota aqui significa sempre "o desenho do fluxo tem furo".
        error_log('wa_fluxo_percorre: card ' . $card . ' sem proximo (' . $p['motivo'] . '), encerrando | ' . $wa_id);
        wa_conversa_set($wa_id, $grava + ['estado' => 'encerrado']);
        wa_nota_lead($wa_id, 'O fluxo acabou no card "'
            . (string) ($grafo['cards'][$card]['titulo'] ?? $card)
            . '", que não leva a nenhum outro card. A conversa foi encerrada sem despedida.');
        return 'fluxo';
    }
}
