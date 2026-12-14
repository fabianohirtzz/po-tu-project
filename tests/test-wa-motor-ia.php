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

/* 12. "Esta no PDF" (caso real de 10/12): o PDF saiu e a resposta foi "Valor
   um casal de idosos". Antes ia para a equipe; agora recebe o lembrete gentil
   do documento, uma vez so, e a pergunta agendada continua valendo. */
inicio(60);
ia('material');
$acao = wa_processar(ev('Valor um casal de idosos'));
ok(isset($IA_PEDIDOS[0]['saidas']['material']), 'com o PDF na tela a IA pode escolher "esta no PDF"');
ok($acao === 'lembrou_pdf' && textos() === [WA_PDF_LEMBRETE], "lembrete do PDF (deu: $acao, " . json_encode(textos()) . ')');
ok(conv()['estado'] === 'agendado' && conv()['card_atual'] === 'data', 'a pergunta agendada segue de pe');
$ENVIADAS = [];
ia('material');
wa_processar(ev('e para quarto individual?'));
ok(!isset($IA_PEDIDOS[0]['saidas']['material']), 'o lembrete e uma vez so por conversa');
ok(textos() === ['Ja chamo a equipe.'] && conv()['estado'] === 'humano', 'a segunda pergunta vai para a equipe (veio: ' . json_encode(textos()) . ')');

/* 12b. Com a pergunta ja aberta (sem pausa) vale o mesmo */
inicio(0);
ia('material');
ok(wa_processar(ev('quanto custa?')) === 'lembrou_pdf' && conv()['card_atual'] === 'data' && conv()['estado'] === 'aguardando',
   'pergunta aberta: lembrete, e a pergunta continua valendo');

/* 12c. Sem PDF enviado, a saida nem existe */
$DB = fx_banco_inicial(); $ENVIADAS = []; $QUERIES = [];
fx_instala(); wa_motor_set_anuncios([]); ia(null);
wa_processar(ev('oi, quero saber das viagens'));
ia('equipe');
wa_processar(ev('posso levar meu cachorro?'));
ok($IA_PEDIDOS && !isset($IA_PEDIDOS[0]['saidas']['material']), 'sem PDF na conversa, nada de "esta no PDF"');

/* 13. Pedido de roteiro numa conversa da EQUIPE (caso real de 10/12): falou
   com a Lais em 03/12 e hoje voltou pelo anuncio pedindo o Vietna. Ninguem
   respondia. Agora a apresentacao do roteiro e agendada para 15 min. */
function humano_parado($dias) {
    global $WA;
    $GLOBALS['DB'] = fx_banco_inicial(); $GLOBALS['ENVIADAS'] = []; $GLOBALS['QUERIES'] = [];
    $g = &$GLOBALS['DB']['po_wa_fluxo_versoes'][0]['grafo'];
    $g['cards']['boas']['config']['atalhos'] = [['tipo' => 'roteiro', 'destino' => 'pdf', 'palavras' => [], 'saudacao' => 'Ola!']];
    unset($g);
    $GLOBALS['DB']['po_wa_conversas'][] = ['wa_id' => $WA, 'estado' => 'humano', 'silenciado_at' => gmdate('c', time() - $dias * 86400),
        'updated_at' => gmdate('c', time() - $dias * 86400), 'card_atual' => null, 'fluxo_versao_id' => null];
    $GLOBALS['DB']['po_wa_mensagens'][] = ['wa_id' => $WA, 'direcao' => 'out', 'autor' => 'humano', 'tipo' => 'text',
        'texto' => 'Oi!', 'ts' => gmdate('c', time() - $dias * 86400)];
    fx_instala(); ia(null);
    // a venda exige roteiro ativo no site
    wa_motor_set_deps(['roteiros' => function () { return array_map(function ($r) { return $r + ['ativo' => true]; }, fx_roteiros()); }]);
}
humano_parado(7);
wa_motor_set_anuncios(['AD1' => 'turquia']);
$acao = wa_processar(ev('Ola! Gostaria de saber mais sobre o grupo, por favor.', ['ad_id' => 'AD1']));
ok($acao === 'humano_roteiro_agendado' && $ENVIADAS === [], "pelo anuncio: agendado, nada sai na hora (deu: $acao)");
$c = conv();
ok($c['estado'] === 'agendado' && $c['card_atual'] === 'pdf' && $c['roteiro_slug'] === 'turquia' && $c['fluxo_versao_id'] === 'v-triagem',
   'agendou a porta do atalho de roteiro, com o roteiro do anuncio');
ok(strtotime($c['agendado_at']) >= time() + 14 * 60, 'espera ao menos 15 min pela equipe');

/* 13b. Pelo nome no texto, sem anuncio */
humano_parado(7);
wa_motor_set_anuncios([]);
ok(wa_processar(ev('quero saber da Turquia com Antalia')) === 'humano_roteiro_agendado', 'roteiro nomeado no texto tambem agenda');

/* 13c. A equipe falou com a pessoa ha pouco: conversa viva, nada muda */
humano_parado(1);
wa_motor_set_anuncios(['AD1' => 'turquia']);
ok(wa_processar(ev('e a Turquia?', ['ad_id' => 'AD1'])) === 'silenciado' && conv()['estado'] === 'humano', 'conversa viva com a equipe fica com a equipe');

/* 13d. Sem roteiro na mensagem: silencio, como sempre */
humano_parado(7);
wa_motor_set_anuncios([]);
ok(wa_processar(ev('bom dia, tudo bem?')) === 'silenciado' && conv()['estado'] === 'humano', 'sem pedido de roteiro, nada muda');

/* 13e. Amigo da agenda comentando a viagem pelo texto: fica com a equipe */
humano_parado(7);
$DB['po_wa_agenda'][] = ['wa_id' => $WA, 'acao' => 'nao_atender'];
wa_motor_set_anuncios([]);
ok(wa_processar(ev('vi que voces vao pra Turquia com Antalia')) === 'silenciado', 'agenda pessoal, pelo texto: nada');

/* 13f. Se a Lais responde antes dos 15 min, o eco devolve para a equipe */
humano_parado(7);
wa_motor_set_anuncios(['AD1' => 'turquia']);
wa_processar(ev('Ola!', ['ad_id' => 'AD1']));
ok(conv()['estado'] === 'agendado', 'agendou');
wa_processar(['tipo' => 'eco', 'wa_id' => $WA, 'wamid' => 'wamid.eco1', 'tipo_msg' => 'text', 'texto' => 'Oi, tudo bem? Te mando o roteiro.']);
ok(conv()['estado'] === 'humano', 'a Lais respondeu: a apresentacao agendada nao sai');

/* ---------- 14/12/2026: revisao das conversas desde 08/12 ---------- */
function novo() {
    $GLOBALS['DB'] = fx_banco_inicial(); $GLOBALS['ENVIADAS'] = []; $GLOBALS['QUERIES'] = [];
    fx_instala(); wa_motor_set_anuncios([]); ia(null);
}
// O catalogo do fixture nao diz `ativo`: para o que le "a venda", os dois no site.
function ativos() {
    wa_motor_set_deps(['roteiros' => function () {
        return array_map(function ($r) { return $r + ['ativo' => true]; }, fx_roteiros());
    }]);
}

/* 14a. Pedido generico de informacao: casos reais */
foreach (['Gostaria de informações.', 'Valor da viagem', 'Tenho interesse passe valores', 'Procuro información',
          'Mais info gostaria do roteiro e orçamento', 'Quanto custa?', 'quais viagens vocês têm?'] as $f) {
    ok(wa_pede_info($f), "pede informacao: $f");
}
foreach (['oi', 'bom dia', 'quero falar com a Laís', 'obrigada', ''] as $f) ok(!wa_pede_info($f), "nao pede informacao: $f");

/* 14b. Primeiro contato pedindo informacao: a lista de viagens, nao o menu */
novo();
wa_processar(ev('Gostaria de informações.'));
ok(conv()['card_atual'] === 'lista' && $IA_PEDIDOS === [], 'informacao no primeiro contato vai para a lista, sem IA');

/* 14c. Nas boas-vindas, "Valor da viagem" segue o botao da lista (ia para a equipe) */
novo();
wa_processar(ev('oi'));
ok(conv()['card_atual'] === 'boas', 'oi recebe as boas-vindas');
ia('equipe');
wa_processar(ev('Valor da viagem'));
ok(conv()['card_atual'] === 'lista' && $IA_PEDIDOS === [], 'valor nas boas-vindas vai para a lista, a IA nem e chamada');

/* 14d. Resposta automatica de empresa: o robo nao responde, nem cria ficha */
ok(wa_resposta_automatica('🔔 Essa é uma mensagem automática. Em breve retornaremos.'), 'mensagem automatica');
ok(wa_resposta_automatica('A Clinica X agradece o seu contato! Responderemos em breve.'), 'agradece o contato');
ok(!wa_resposta_automatica('Recebi o roteiro, obrigada'), 'cliente agradecendo nao e automatica');
novo();
ok(wa_processar(ev('Olá! Essa é uma mensagem automática.')) === 'automatica' && !$DB['po_wa_conversas'] && !$DB['po_leads'] && !$ENVIADAS,
   'resposta automatica nao gera conversa, ficha nem envio');

/* 14e. Botao antigo tocado depois do fim: segue o botao, com a viagem de antes */
inicio(0);
ia('op_nao');
wa_processar(ev('nesse periodo eu nao consigo ir'));
ok(conv()['estado'] === 'encerrado', 'a conversa terminou');
$ENVIADAS = [];
wa_processar(clica('sim'));
ok(conv()['card_atual'] === 'grupo' && $ENVIADAS && $ENVIADAS[0][2] === 'Ja viajou em grupo?', 'o clique antigo segue o botao (veio: ' . json_encode(textos()) . ')');

/* 14f. Voltou respondendo a pergunta da data depois do fim (ultimo lembrete) */
inicio(0);
$DB['po_wa_conversas'][0]['estado'] = 'encerrado';
$DB['po_wa_conversas'][0]['updated_at'] = gmdate('c', time() - 3600 * 30);
ia('op_nao');
$ENVIADAS = [];
wa_processar(ev('consegui ler sim, mas a data não coincide com minhas férias'));
ok($IA_PEDIDOS && strpos($IA_PEDIDOS[0]['pergunta'], 'A data') === 0, 'a mensagem e lida na pergunta da data');
ok(textos() === ['Entendo. Quando houver outra data, avisamos.'], 'segue a saida de outras datas, sem boas-vindas (veio: ' . json_encode(textos()) . ')');

/* 14g. Mais de tres dias depois: recomeca pela porta */
inicio(0);
$DB['po_wa_conversas'][0]['estado'] = 'encerrado';
$DB['po_wa_conversas'][0]['updated_at'] = gmdate('c', time() - 86400 * 5);
ia(null);
wa_processar(ev('bom dia'));
ok(conv()['card_atual'] === 'boas', 'conversa antiga recomeca nas boas-vindas');

/* 14h. Rajada do primeiro contato: o texto que nomeia o roteiro chega atras do menu */
novo(); ativos();
$DB['po_wa_fluxo_versoes'][0]['grafo']['cards']['boas']['config']['atalhos'] = [
    ['tipo' => 'roteiro', 'palavras' => [], 'destino' => 'pdf', 'saudacao' => 'Oi!']];
wa_processar(ev('oi'));
$DB['po_wa_conversas'][0]['aguardando_desde'] = gmdate('c', time() + 5);
$ENVIADAS = [];
$acao = wa_processar(ev('Gostaria de informações sobre o grupo para a Turquia', ['ts' => time()]));
ok($acao !== 'antes_da_pergunta' && conv()['roteiro_slug'] === 'turquia', "a rajada com roteiro refaz a porta (deu: $acao)");
ok($ENVIADAS && $ENVIADAS[0][0] === 'doc', 'e o PDF sai, sem segunda saudacao (veio: ' . json_encode($ENVIADAS) . ')');
novo();
wa_processar(ev('oi'));
$DB['po_wa_conversas'][0]['aguardando_desde'] = gmdate('c', time() + 5);
ok(wa_processar(ev('Teste', ['ts' => time()])) === 'antes_da_pergunta', 'rajada sem roteiro continua descartada');

/* 14i. Dois roteiros na lista numerada (o card `roteiros`, como em producao): um PDF cada */
novo(); ativos();
$DB['po_wa_fluxo_versoes'][0]['grafo']['cards']['lista']['tipo'] = 'roteiros';
wa_processar(ev('oi'));
wa_processar(clica('rot'));
$ENVIADAS = [];
wa_processar(ev('1 e 2'));
$docs = array_values(array_filter($ENVIADAS, function ($e) { return $e[0] === 'doc'; }));
ok(count($docs) === 2, 'dois PDFs (veio: ' . json_encode($ENVIADAS) . ')');

echo "test-wa-motor-ia OK\n";
