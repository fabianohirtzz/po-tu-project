<?php
/* ============================================================
   A excecao da suite: este arquivo confere o AMBIENTE, nao logica.

   A restricao do projeto e "rede nunca e tocada em teste", e ela vale para
   todos os outros arquivos. Aqui ela nao tem como valer: a unica maneira
   de saber se a migration rodou e perguntar ao Supabase de verdade.

   A saida e pular explicitamente. Sem config.local.php (que e gitignored),
   sem chave ou sem rede, o arquivo imprime SKIP e sai com 0. Antes ele
   falhava nessas condicoes, e os "13 PASS" da suite so reproduziam na
   maquina de quem tem o config.local.php na mao.
============================================================ */

require __DIR__ . '/../lib/po-data.php';
require __DIR__ . '/../lib/wa-config.php';

function ok($cond, $msg) { if (!$cond) { fwrite(STDERR, "ASSERT: $msg\n"); exit(1); } }
function pula($motivo) { echo "test-wa-schema SKIP: $motivo\n"; exit(0); }

if (!is_file(__DIR__ . '/../config.local.php')) pula('sem config.local.php (os segredos nao vao para o Git)');
if (!function_exists('curl_init')) pula('sem curl neste PHP');

$cfg = po_config();
if (empty($cfg['SUPABASE_URL']) || empty($cfg['SUPABASE_ANON_KEY'])) pula('sem URL ou anon key do Supabase');

$base = rtrim($cfg['SUPABASE_URL'], '/') . '/rest/v1/';

/* Sonda de ambiente. po_roteiros existe desde o inicio do site, entao ela
   responder significa "ha rede e a chave presta". Sem a sonda nao daria
   para separar as duas coisas: para uma tabela do WhatsApp, "a migration
   nao rodou" e "o Supabase nao respondeu" chegam aqui do mesmo jeito
   (null), e o teste acusaria migration faltando quando o problema e o
   wi-fi. */
if (po_http_get($base . 'po_roteiros?select=id&limit=1', 0) === null) {
    pula('o Supabase nao respondeu (sem rede, ou chave invalida)');
}

/* Pergunta ao PostgREST se a tabela responde. 200 = existe e tem RLS
   coerente; 404 = a migration nao rodou. Usa limit=0 para nao trafegar
   dado nenhum. A anon key basta aqui: um 404 de tabela inexistente e
   um 200 vazio (por RLS) sao distinguiveis sem precisar ver linhas. */
function tabela_existe($base, $tabela) {
    $body = po_http_get($base . $tabela . '?select=*&limit=0', 0);
    return $body !== null;
}

foreach (['po_wa_contatos','po_wa_conversas','po_wa_mensagens','po_wa_anuncios','po_wa_textos','po_wa_fluxos','po_wa_cards','po_wa_fluxo_versoes'] as $t) {
    ok(tabela_existe($base, $t), "tabela $t existe (rodou a migration?)");
}

/* As colunas novas: pedir a coluna por nome devolve 400 se nao existir.
   Conferir so as TABELAS nao basta. Uma migration como a do fluxo cria tabela E
   roda `alter table ... add column`; se a parte do alter falhar sozinha, a sonda
   de tabela passa verde e o motor quebra em producao - o PostgREST devolve 400
   para coluna desconhecida e wa_conversa_set falha calado, entao o robo nunca
   grava onde a conversa esta e repete o primeiro card para sempre. */
foreach (['wa_id','ctwa_clid','ad_id','qualif_data','qualif_grupo','qualif_at','proposta_at','interesses','espera'] as $c) {
    ok(po_http_get($base . 'po_leads?select=' . $c . '&limit=0', 0) !== null, "po_leads.$c existe");
}
foreach (['fluxo_versao_id','card_atual','tentativas','roteiros_enviados','roteiros_extra'] as $c) {
    ok(po_http_get($base . 'po_wa_conversas?select=' . $c . '&limit=0', 0) !== null, "po_wa_conversas.$c existe");
}

/* Os textos iniciais precisam estar la, senao o robo manda mensagem vazia.
   NAO da pra conferir isso com a anon key: a RLS da migration e "to
   authenticated", entao um GET anonimo nao da erro, devolve [] - o teste
   passaria a falsa impressao de que os textos nao foram inseridos mesmo
   com a migration correta. Le com a service_role (que ignora RLS), via
   curl direto, so para este trecho. */
function wa_http_get_service($url) {
    $wcfg = wa_config();
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 8,
        CURLOPT_HTTPHEADER     => [
            'apikey: ' . $wcfg['SUPABASE_SERVICE_KEY'],
            'Authorization: Bearer ' . $wcfg['SUPABASE_SERVICE_KEY'],
            'Accept: application/json',
        ],
    ]);
    $body = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($body === false || $code < 200 || $code >= 300) return null;
    return $body;
}

$wcfg = wa_config();
if (strlen($wcfg['SUPABASE_SERVICE_KEY']) < 20) {
    echo "test-wa-schema OK (sem SUPABASE_SERVICE_KEY: os textos iniciais nao foram conferidos)\n";
    exit(0);
}

$txt = json_decode(wa_http_get_service($base . 'po_wa_textos?select=chave') ?: '[]', true);
$chaves = array_column($txt ?: [], 'chave');
foreach (['saudacao','envio_pdf','perguntas','qualificado','menu','lembrete','lembrete_menu','sem_data'] as $k) {
    ok(in_array($k, $chaves, true), "texto inicial '$k' foi inserido");
}

echo "test-wa-schema OK\n";
