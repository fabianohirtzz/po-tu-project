<?php
/* A IA escolhe a saida do card (08/12/2026). O fluxo monta as saidas que
   existem naquele ponto (botoes, atalhos de palavras, lista de viagens, uma
   viagem especifica, falar com a equipe, cortesia), a IA aponta uma, e a rota
   e a do proprio fluxo. Clique, numero da lista e nome de roteiro seguem
   deterministicos: a IA so entra onde antes valia palpite de palavra ou
   fallback. */
require_once __DIR__ . '/../lib/wa-fluxo.php';

function ok($c, $m) { if (!$c) { fwrite(STDERR, "ASSERT: $m\n"); exit(1); } }

$ROTEIROS = [
    ['slug' => 'norte', 'titulo' => 'Belíssimo Norte Italiano', 'periodo' => 'De 30/05/27 à 12/06/27', 'ativo' => true, 'pdf_url' => 'u'],
    ['slug' => 'grecia', 'titulo' => 'Tesouros da Grécia', 'periodo' => 'De 18/05/27 a 03/06/27', 'ativo' => true, 'pdf_url' => 'u'],
];
$PEDIDOS = [];      // o que o fluxo perguntou a IA
$VEREDITO = null;   // o que a IA devolve
wa_fluxo_set_deps([
    'roteiros' => function () use ($ROTEIROS) { return $ROTEIROS; },
    'destinos' => function () { return [['nome' => 'Itália', 'palavras' => 'italia, italiano'], ['nome' => 'Grécia', 'palavras' => 'grecia'], ['nome' => 'Turquia', 'palavras' => 'turquia']]; },
    'ia_escolhe' => function ($ev, $pergunta, $saidas, $contexto) {
        $GLOBALS['PEDIDOS'][] = compact('ev', 'pergunta', 'saidas', 'contexto');
        return $GLOBALS['VEREDITO'];
    },
]);
function ia($saida, $conf = 0.9) { $GLOBALS['VEREDITO'] = ['saida' => $saida, 'confianca' => $conf, 'motivo' => 'x', 'transcricao' => '']; $GLOBALS['PEDIDOS'] = []; }
function ev($texto, $tipo = 'text') { return ['tipo' => 'mensagem', 'tipo_msg' => $tipo, 'texto' => $texto, 'wamid' => 'w']; }

$g = ['inicial' => 'ini', 'humano' => 'equipe', 'cards' => [
    'ini'    => ['tipo' => 'botoes', 'titulo' => 'Boas-vindas', 'texto' => 'Como podemos ajudar?',
                 'opcoes' => [['id' => 'b_roteiro', 'rotulo' => 'Conhecer as viagens', 'destino' => 'lista']],
                 'config' => ['atalhos' => [['tipo' => 'roteiro', 'destino' => 'apres', 'palavras' => [], 'saudacao' => 'Olá!'],
                                             ['tipo' => 'destino', 'destino' => 'semdata', 'palavras' => [], 'saudacao' => 'Olá! Deixe eu ver.']]],
                 'fallback' => 'outra'],
    'lista'  => ['tipo' => 'roteiros', 'titulo' => 'Qual viagem?', 'texto' => 'Qual viagem?', 'proximo' => 'apres', 'fallback' => 'outra'],
    'apres'  => ['tipo' => 'texto', 'titulo' => 'Apresentação', 'texto' => 'A viagem {roteiro}.', 'proximo' => 'qualif'],
    'qualif' => ['tipo' => 'botoes', 'titulo' => 'Qualificação', 'texto' => 'As datas da viagem {roteiro} servem?',
                 'opcoes' => [['id' => 'd_sim', 'rotulo' => 'Posso nessa data', 'destino' => 'serve'],
                              ['id' => 'd_aval', 'rotulo' => 'Estou avaliando', 'destino' => 'aval'],
                              ['id' => 'd_nao', 'rotulo' => 'Prefiro outras datas', 'destino' => 'naoserve']],
                 'config' => ['opcao_nao' => 'd_nao', 'atalhos' => [
                     ['tipo' => 'palavras', 'destino' => 'naoli', 'palavras' => ['nao li', 'vou ler'], 'saudacao' => '']]],
                 'fallback' => 'repete'],
    'repete' => ['tipo' => 'botoes', 'titulo' => 'Repete', 'texto' => 'Só para confirmar?', 'opcoes' => [['id' => 'd_sim', 'rotulo' => 'Sim', 'destino' => 'serve']]],
    'outra'  => ['tipo' => 'botoes', 'titulo' => 'Respondeu outra coisa', 'texto' => 'Escolha', 'opcoes' => [['id' => 'b_roteiro', 'rotulo' => 'Conhecer os roteiros', 'destino' => 'lista']]],
    'serve'  => ['tipo' => 'humano', 'titulo' => 'A Laís assume', 'texto' => 'Que ótimo!'],
    'aval'   => ['tipo' => 'fim', 'titulo' => 'Ainda avaliando', 'texto' => 'Claro!'],
    'naoserve' => ['tipo' => 'marca', 'titulo' => 'Data não serve', 'config' => ['status' => 'perdido'], 'proximo' => 'espera'],
    'espera' => ['tipo' => 'botoes', 'titulo' => 'Outras datas', 'texto' => 'Quer entrar na lista de espera para {destino}?',
                 'opcoes' => [['id' => 'e_sim', 'rotulo' => 'Sim, quero', 'destino' => 'aval']]],
    'naoli'  => ['tipo' => 'fim', 'titulo' => 'Ainda não leu', 'texto' => 'Sem problema!'],
    'equipe' => ['tipo' => 'humano', 'titulo' => 'Atendimento humano', 'texto' => 'Vou encaminhar para a Laís.'],
    'semdata' => ['tipo' => 'botoes', 'titulo' => 'Sem data', 'texto' => 'Ainda não temos data para {destino}.',
                  'opcoes' => [['id' => 'sd_sim', 'rotulo' => 'Sim, quero', 'destino' => 'aval']]],
]];
$ctx = ['roteiro_slug' => 'norte', 'destino_nome' => null, 'tentativas' => 0, 'roteiros_enviados' => []];

/* ---------- as saidas do card ---------- */
$s = wa_fluxo_saidas_ia($g, 'qualif', $ctx, wa_fluxo_roteiros_venda($ROTEIROS));
ok(isset($s['op_d_sim'], $s['op_d_aval'], $s['op_d_nao']), 'cada botao vira saida');
ok($s['op_d_sim']['descricao'] === 'Botão "Posso nessa data"' && $s['op_d_sim']['card'] === 'serve', 'botao: rotulo e destino');
ok($s['op_d_nao']['descricao'] === 'Botão "Prefiro outras datas" (vale também para um "não" simples)', 'o botao do opcao_nao avisa que vale o "nao" seco');
ok(isset($s['at_0']) && $s['at_0']['card'] === 'naoli' && strpos($s['at_0']['descricao'], 'nao li') !== false, 'atalho de palavras vira saida');
ok(($s['roteiros']['card'] ?? null) === 'lista', 'ver outras viagens leva ao card de roteiros');
ok(($s['equipe']['card'] ?? null) === 'equipe', 'falar com a equipe leva ao card humano do fluxo');
ok(array_key_exists('cortesia', $s) && $s['cortesia']['card'] === null, 'cortesia nao leva a card');
$rot = array_values(array_filter($s, function ($x) { return isset($x['roteiro_slug']); }));
ok(count($rot) === 1 && $rot[0]['roteiro_slug'] === 'grecia' && $rot[0]['card'] === 'apres',
   'pedir outra viagem: so as que nao sao a da conversa, pela porta do atalho de roteiro do card inicial');
// no card de roteiros, pedir viagem leva ao proximo dele
$s2 = wa_fluxo_saidas_ia($g, 'lista', ['roteiro_slug' => null], wa_fluxo_roteiros_venda($ROTEIROS));
ok(!isset($s2['roteiros']), 'no proprio card de roteiros nao ha "ver outras viagens"');
ok(count(array_filter($s2, function ($x) { return ($x['card'] ?? '') === 'apres' && isset($x['roteiro_slug']); })) === 2, 'na lista, as duas viagens levam ao proximo dela');
// card humano nao oferece a si mesmo
ok(!isset(wa_fluxo_saidas_ia($g, 'equipe', $ctx, [])['equipe']), 'o card humano nao se oferece');

/* ---------- interpretar ---------- */
ia('op_d_sim');
$r = wa_fluxo_interpreta($g, 'qualif', ev('gostei, como funciona para reservar o passeio?'), $ctx);
ok($r['card'] === 'serve' && $r['motivo'] === 'ia' && $r['saida'] === 'op_d_sim', 'positivo segue o botao de quem aceita');
ok($r['ctx']['roteiro_slug'] === 'norte' && $r['ctx']['tentativas'] === 0, 'contexto preservado, tentativas zeradas');
$P = $PEDIDOS[0];
ok($P['pergunta'] === 'As datas da viagem Belíssimo Norte Italiano servem?', 'a pergunta vai interpolada');
ok(strpos($P['contexto'], 'Belíssimo Norte Italiano') !== false, 'o contexto diz a viagem');
ok(isset($P['saidas']['op_d_nao']) && is_string($P['saidas']['op_d_nao']), 'a IA recebe chave => descricao');

$kg = array_search('grecia', array_map(function ($x) { return $x['roteiro_slug'] ?? null; }, $s), true);
ia($kg);
$r = wa_fluxo_interpreta($g, 'qualif', ev('e a da grecia?'), $ctx);
ok($r['card'] === 'apres' && $r['ctx']['roteiro_slug'] === 'grecia', 'outra viagem: troca o roteiro do contexto');

ia('cortesia');
$r = wa_fluxo_interpreta($g, 'qualif', ev('obrigada!'), $ctx);
ok($r['card'] === null && $r['motivo'] === 'cortesia', 'cortesia nao move a conversa');

ia('nenhuma');
$r = wa_fluxo_interpreta($g, 'qualif', ev('e o jogo?'), $ctx);
ok($r['card'] === 'equipe' && $r['saida'] === 'equipe', 'nenhuma: vai para a equipe, com mensagem');
ia('op_d_sim', 0.4);
ok(wa_fluxo_interpreta($g, 'qualif', ev('hmm'), $ctx)['card'] === 'equipe', 'confianca baixa: equipe');
ia('op_inventada');
ok(wa_fluxo_interpreta($g, 'qualif', ev('x'), $ctx)['card'] === 'equipe', 'saida desconhecida: equipe');

$VEREDITO = null;
ok(wa_fluxo_interpreta($g, 'qualif', ev('sim'), $ctx) === null, 'IA fora: null (vale a regra de antes)');

/* ---------- o roteador com IA ---------- */
// clique: nunca pergunta a IA
ia('equipe');
$r = wa_fluxo_proximo_ia($g, 'qualif', 'd_aval', $ctx, 'd_aval', ['tipo_msg' => 'button_reply', 'texto' => 'd_aval']);
ok($r['card'] === 'aval' && !$PEDIDOS, 'clique segue o botao, sem IA');
// numero/nome na lista: deterministico
ia('equipe');
$r = wa_fluxo_proximo_ia($g, 'lista', '2', ['roteiro_slug' => null, 'tentativas' => 0, 'roteiros_enviados' => ['norte', 'grecia']], '2', ev('2'));
ok($r['card'] === 'apres' && $r['ctx']['roteiro_slug'] === 'grecia' && !$PEDIDOS, 'numero da lista sem IA');
// palavra-chave: agora quem decide e a IA ("nao li ainda mas gostei e quero ir")
ia('op_d_sim');
$r = wa_fluxo_proximo_ia($g, 'qualif', '', $ctx, 'nao li tudo ainda mas gostei e quero ir', ev('nao li tudo ainda mas gostei e quero ir'));
ok($r['card'] === 'serve' && count($PEDIDOS) === 1, 'a IA vence o palpite de palavra');
// texto que ia para o fallback: IA
ia('op_d_nao');
$r = wa_fluxo_proximo_ia($g, 'qualif', '', $ctx, 'nesse periodo nao consigo', ev('nesse periodo nao consigo'));
ok($r['card'] === 'naoserve', 'outras datas pela IA');
// IA fora: o roteador de antes
$VEREDITO = null;
$r = wa_fluxo_proximo_ia($g, 'qualif', '', $ctx, 'blabla', ev('blabla'));
ok($r['card'] === 'repete' && $r['motivo'] === 'fallback', 'IA fora: fallback de sempre');
// audio sem texto: a IA ouve
ia('op_d_aval');
$r = wa_fluxo_proximo_ia($g, 'qualif', '', $ctx, '', ['tipo_msg' => 'audio', 'texto' => '', 'media_id' => 'M']);
ok($r['card'] === 'aval', 'audio interpretado');

/* ---------- viagem SEM DATA no meio da conversa ou por audio (08/12/2026) ----------
   Caso real: audio "voces tem viagem pra Turquia?" depois das boas-vindas foi
   para a equipe. A Turquia nao esta a venda; o fluxo tem o card "sem data"
   (lista de espera), mas so o atalho de TEXTO do card inicial chegava nele. */
function ia_t($saida, $transcricao) { ia($saida); $GLOBALS['VEREDITO']['transcricao'] = $transcricao; }
$audio = ['tipo_msg' => 'audio', 'texto' => '', 'media_id' => 'M'];
ia_t('equipe', 'voces tem viagem para a Turquia?');
$r = wa_fluxo_proximo_ia($g, 'ini', '', ['roteiro_slug' => null, 'tentativas' => 0], '', $audio);
ok($r['card'] === 'semdata' && $r['ctx']['destino_nome'] === 'Turquia', 'audio pedindo destino sem data: card sem data (veio: ' . json_encode($r) . ')');
ia_t('equipe', 'quero saber da viagem da grecia');
$r = wa_fluxo_proximo_ia($g, 'ini', '', ['roteiro_slug' => null, 'tentativas' => 0], '', $audio);
ok($r['card'] === 'apres' && $r['ctx']['roteiro_slug'] === 'grecia', 'audio nomeando roteiro a venda: o atalho de roteiro vale para a transcricao');
ia('equipe');
$r = wa_fluxo_interpreta($g, 'qualif', ev('e pra Turquia, voces tem alguma viagem?'), $ctx);
ok($r['card'] === 'semdata' && $r['ctx']['destino_nome'] === 'Turquia', 'no meio da conversa, destino sem data vai para a lista de espera, nao para a equipe');
ia('roteiros');
ok(wa_fluxo_interpreta($g, 'qualif', ev('tem alguma pra turquia?'), $ctx)['card'] === 'semdata', 'idem quando a IA apontou a lista de viagens');
ia('equipe');
ok(wa_fluxo_interpreta($g, 'qualif', ev('qual o valor do quarto individual?'), $ctx)['card'] === 'equipe', 'sem destino na frase: equipe, como antes');
ia('op_d_sim');
ok(wa_fluxo_interpreta($g, 'qualif', ev('ja fui pra Turquia com voces, quero reservar essa'), $ctx)['card'] === 'serve', 'escolha clara da IA nao e trocada pelo destino citado');
ia('equipe');
ok(wa_fluxo_interpreta($g, 'qualif', ev('e a grecia tem data?'), $ctx)['card'] === 'equipe', 'roteiro a venda nunca vira "sem data"');

/* ---------- destino a partir do roteiro (lista de espera de quem quer outras datas) ---------- */
$ENV = [];
wa_fluxo_set_deps(['send_buttons' => function ($p, $t, $b) use (&$ENV) { $ENV[] = $t; return ['ok' => true, 'wamid' => 'w9']; },
                   'insert' => function () { return ['id' => 'x']; }]);
$x = wa_fluxo_executa($g, 'espera', '+5548900000001', $ctx, 'Ana');
ok($ENV === ['Quer entrar na lista de espera para Itália?'], 'o {destino} vem do roteiro quando a conversa nao tem destino: ' . json_encode($ENV));
ok($x['ctx']['destino_nome'] === 'Itália', 'e fica no contexto para o +destino da lista de espera');
$ENV = [];
$x = wa_fluxo_executa($g, 'espera', '+5548900000001', array_merge($ctx, ['destino_nome' => 'Japão']), 'Ana');
ok($ENV === ['Quer entrar na lista de espera para Japão?'], 'destino ja dito pela pessoa vence o do roteiro');

echo "test-wa-fluxo-ia OK\n";
