<?php
require __DIR__ . '/../lib/wa-webhook.php';

function ok($cond, $msg) { if (!$cond) { fwrite(STDERR, "ASSERT: $msg\n"); exit(1); } }

// --- assinatura
$segredo = 'segredo-de-teste';
$corpo   = '{"object":"whatsapp_business_account"}';
$boa     = 'sha256=' . hash_hmac('sha256', $corpo, $segredo);

ok(wa_verifica_assinatura($corpo, $boa, $segredo) === true, 'assinatura correta passa');
ok(wa_verifica_assinatura($corpo, 'sha256=00', $segredo) === false, 'assinatura errada barra');
ok(wa_verifica_assinatura($corpo, '', $segredo) === false, 'sem assinatura barra');
ok(wa_verifica_assinatura($corpo . ' ', $boa, $segredo) === false, 'corpo alterado barra');

// --- segredo ausente ou fraco nunca autoriza (revisao: Critical 1).
// Com WA_APP_SECRET vazio o HMAC e calculavel por qualquer um, e o
// atacante posta evento forjado que o motor grava com a service_role.
$forjada = 'sha256=' . hash_hmac('sha256', $corpo, '');
ok(wa_verifica_assinatura($corpo, $forjada, '') === false, 'segredo vazio recusa assinatura calculada com segredo vazio');
ok(wa_verifica_assinatura($corpo, 'sha256=' . hash_hmac('sha256', $corpo, 'curto'), 'curto') === false, 'segredo com menos de 16 caracteres nao e levado a serio, mesmo batendo');
ok(wa_segredo_util('') === false, 'segredo vazio nao serve');
ok(wa_segredo_util('123456789012345') === false, 'quinze caracteres nao bastam');
ok(wa_segredo_util('1234567890123456') === true, 'dezesseis caracteres bastam');

// --- token de verificacao do GET, mesma regra
ok(wa_verifica_token('', '') === false, 'token vazio nunca devolve o desafio, nem contra pedido tambem vazio');
ok(wa_verifica_token('', 'qualquer-coisa') === false, 'token vazio nunca autoriza');
ok(wa_verifica_token('token-curto', 'token-curto') === false, 'token curto demais nao autoriza, mesmo batendo');
ok(wa_verifica_token('token-de-verificacao-longo', 'outro-token-longo-qualquer') === false, 'token configurado longo, recebido errado, nao autoriza');
ok(wa_verifica_token('token-de-verificacao-longo', 'token-de-verificacao-longo') === true, 'token configurado longo e igual ao recebido autoriza');

// --- mensagem de texto do cliente
$msg = json_decode('{
 "entry":[{"changes":[{"value":{
   "contacts":[{"profile":{"name":"Maria Aparecida"},"wa_id":"5548996048882"}],
   "messages":[{"from":"5548996048882","id":"wamid.AAA","timestamp":"1757548800",
     "type":"text","text":{"body":"queria saber da Turquia"}}]
 }}]}]}', true);
$ev = wa_parse_evento($msg);
ok(count($ev) === 1, 'um evento');
ok($ev[0]['tipo'] === 'mensagem', 'tipo mensagem');
ok($ev[0]['wa_id'] === '+5548996048882', 'wa_id normalizado com o mais');
ok($ev[0]['texto'] === 'queria saber da Turquia', 'texto');
ok($ev[0]['nome'] === 'Maria Aparecida', 'nome do perfil');
ok($ev[0]['wamid'] === 'wamid.AAA', 'wamid');

// --- mensagem vinda de anuncio traz a atribuicao
$ad = json_decode('{
 "entry":[{"changes":[{"value":{
   "messages":[{"from":"5548996048882","id":"wamid.BBB","timestamp":"1757548800",
     "type":"text","text":{"body":"oi"},
     "referral":{"source_id":"120210000","ctwa_clid":"ARxyz"}}]
 }}]}]}', true);
$ev = wa_parse_evento($ad);
ok($ev[0]['ad_id'] === '120210000', 'ad_id do referral');
ok($ev[0]['ctwa_clid'] === 'ARxyz', 'ctwa_clid do referral');
ok($ev[0]['anuncio_texto'] === '', 'referral sem titulo nem texto: anuncio_texto vazio');

/* O TEXTO do anuncio (27/11/2026). A Meta manda o titulo (headline) e o texto
   (body) do anuncio no referral. E o que diz de QUAL viagem o lead quer saber:
   a mensagem dele e a padrao do anuncio ("Posso ter mais informacoes sobre
   isso?"), que nao nomeia nada. */
$ad2 = json_decode('{
 "entry":[{"changes":[{"value":{
   "messages":[{"from":"5548996048882","id":"wamid.BBC","timestamp":"1757548800",
     "type":"text","text":{"body":"Olá! Posso ter mais informações sobre isso?"},
     "referral":{"source_id":"999","source_type":"ad","source_url":"https://www.instagram.com/p/x",
       "headline":"Vietnã completo","body":"Saída em fevereiro de 2027","ctwa_clid":"ARq"}}]
 }}]}]}', true);
$ev = wa_parse_evento($ad2);
ok($ev[0]['anuncio_texto'] === 'Vietnã completo Saída em fevereiro de 2027', 'titulo e texto do anuncio: ' . $ev[0]['anuncio_texto']);
ok(($ev[0]['anuncio']['headline'] ?? '') === 'Vietnã completo' && ($ev[0]['anuncio']['source_url'] ?? '') === 'https://www.instagram.com/p/x',
    'o referral inteiro (sem o ctwa_clid) segue no evento, para ficar registrado');

/* O MOTIVO do `unsupported` (09/12/2026). A Meta entrega a mensagem do lead
   vazia e diz o porque em `errors`; sem guardar isso nao ha como entender o
   padrao. Fica so codigo e titulo, nunca o conteudo da mensagem. */
$uns = json_decode('{
 "entry":[{"changes":[{"value":{
   "messages":[{"from":"5548996048882","id":"wamid.UNS","timestamp":"1757548800","type":"unsupported",
     "errors":[{"code":131051,"title":"Message type unknown","message":"Message type unknown",
       "error_data":{"details":"Message type is currently not supported."}}]}]
 }}]}]}', true);
$ev = wa_parse_evento($uns);
ok($ev[0]['tipo_msg'] === 'unsupported', 'tipo unsupported');
ok(($ev[0]['erro_meta'] ?? null) === [['code' => 131051, 'title' => 'Message type unknown', 'details' => 'Message type is currently not supported.']],
   'o motivo da Meta segue no evento: ' . json_encode($ev[0]['erro_meta'] ?? null));
ok(($ev = wa_parse_evento($ad2)) && ($ev[0]['erro_meta'] ?? null) === [], 'mensagem normal nao tem erro');


// --- resposta do menu de lista vira o slug escolhido
$lista = json_decode('{
 "entry":[{"changes":[{"value":{
   "messages":[{"from":"5548996048882","id":"wamid.CCC","timestamp":"1757548800",
     "type":"interactive","interactive":{"type":"list_reply",
       "list_reply":{"id":"turquia","title":"Turquia com Antalia"}}}]
 }}]}]}', true);
$ev = wa_parse_evento($lista);
ok($ev[0]['tipo_msg'] === 'list_reply', 'tipo da mensagem e list_reply');
ok($ev[0]['texto'] === 'turquia', 'texto da lista e o id escolhido');

// --- ECO: o que ela digita no celular. E o sinal de handoff.
$eco = json_decode('{
 "entry":[{"changes":[{"field":"smb_message_echoes","value":{
   "message_echoes":[{"to":"5548996048882","id":"wamid.DDD","timestamp":"1757548800",
     "type":"text","text":{"body":"Bom dia Maria, aqui e a Simone"}}]
 }}]}]}', true);
$ev = wa_parse_evento($eco);
ok(count($ev) === 1, 'eco vira um evento');
ok($ev[0]['tipo'] === 'eco', 'tipo eco');
ok($ev[0]['wa_id'] === '+5548996048882', 'eco usa o destinatario como wa_id');

// --- documento enviado por ela (sinal de proposta)
$doc = json_decode('{
 "entry":[{"changes":[{"field":"smb_message_echoes","value":{
   "message_echoes":[{"to":"5548996048882","id":"wamid.EEE","timestamp":"1757548800",
     "type":"document","document":{"filename":"proposta.pdf"}}]
 }}]}]}', true);
$ev = wa_parse_evento($doc);
ok($ev[0]['tipo'] === 'eco' && $ev[0]['tipo_msg'] === 'document', 'eco de documento');

// --- status de entrega
$st = json_decode('{
 "entry":[{"changes":[{"value":{
   "statuses":[{"id":"wamid.FFF","status":"delivered","recipient_id":"5548996048882","timestamp":"1757548800"}]
 }}]}]}', true);
$ev = wa_parse_evento($st);
ok($ev[0]['tipo'] === 'status' && $ev[0]['texto'] === 'delivered', 'status de entrega');

// --- payload que nao interessa nao pode explodir
// audio e imagem trazem o id da midia (e a legenda) para a IA do primeiro contato
$ev = wa_parse_evento(['entry' => [['changes' => [['value' => ['messages' => [
    ['from' => '5548999990000', 'id' => 'wA', 'timestamp' => '1', 'type' => 'audio', 'audio' => ['id' => 'MID-A', 'mime_type' => 'audio/ogg; codecs=opus']],
    ['from' => '5548999990000', 'id' => 'wI', 'timestamp' => '1', 'type' => 'image', 'image' => ['id' => 'MID-I', 'caption' => 'quero esse']],
    ['from' => '5548999990000', 'id' => 'wT', 'timestamp' => '1', 'type' => 'text', 'text' => ['body' => 'oi']],
]]]]]]]);
ok($ev[0]['media_id'] === 'MID-A' && $ev[0]['legenda'] === null, 'audio traz o id da midia');
ok($ev[1]['media_id'] === 'MID-I' && $ev[1]['legenda'] === 'quero esse', 'imagem traz id e legenda');
ok($ev[2]['media_id'] === null, 'texto nao tem midia');
ok(wa_parse_evento([]) === [], 'json vazio devolve []');
ok(wa_parse_evento(['entry' => [['changes' => [['value' => []]]]]]) === [], 'change sem mensagem devolve []');

// --- wa_registra_evento: distingue duplicado (409) de falha (rede/5xx/RLS).
// Um so vale idempotencia de verdade; o outro tem que processar mesmo
// assim, senao vira mensagem de cliente descartada em silencio.
$evento = ['wa_id' => '+5548996048882', 'wamid' => 'wamid.GGG', 'tipo' => 'mensagem',
           'tipo_msg' => 'text', 'texto' => 'oi', 'ts' => 1757548800];

wa_db_set_transport(function () { return ['status' => 201, 'body' => '[{"id":"1"}]']; });
ok(wa_registra_evento($evento) === 'novo', 'gravou: novo');

wa_db_set_transport(function () { return ['status' => 409, 'body' => '{"code":"23505"}']; });
ok(wa_registra_evento($evento) === 'duplicado', '409 e duplicado, nao falha');

wa_db_set_transport(function () { return null; });
ok(wa_registra_evento($evento) === 'falha', 'rede fora e falha, nao duplicado');

wa_db_set_transport(function () { return ['status' => 500, 'body' => 'erro interno']; });
ok(wa_registra_evento($evento) === 'falha', '5xx do banco e falha, nao duplicado');

// --- o reenvio da Meta e barrado pelo unique em wamid, e o mesmo wamid
// gravado duas vezes deixa UMA linha. Vale para mensagem e para eco, os dois
// tipos que de fato passam por aqui (status NAO passa - ver a asserção de
// fonte no fim deste arquivo).
$gravados = [];
wa_db_set_transport(function ($metodo, $url, $corpo, $h) use (&$gravados) {
    if ($metodo === 'POST' && strpos($url, 'po_wa_mensagens') !== false) {
        $linha = json_decode($corpo, true);
        if (in_array($linha['wamid'] ?? '', $gravados, true)) {
            return ['status' => 409, 'body' => '{}'];   // unique violation
        }
        $gravados[] = $linha['wamid'] ?? '';
    }
    return ['status' => 201, 'body' => '[{}]'];
});

$ev = ['wamid' => 'wamid.ECO1', 'tipo' => 'eco', 'wa_id' => '+5548999990001',
       'tipo_msg' => 'text', 'texto' => 'Bom dia, aqui e a Simone', 'ts' => 1757548800];
ok(wa_registra_evento($ev) === 'novo',      'primeiro eco e novo');
ok(wa_registra_evento($ev) === 'duplicado', 'o reenvio da Meta e duplicado');
ok(count($gravados) === 1,                  'so uma linha gravada para o mesmo wamid');

// --- evento sem wamid nao pode quebrar nada (a Meta pode mandar payload
// incompleto, e o `wamid !== ''` que guarda a chamada em whatsapp.php e o que
// impede uma linha com chave vazia).
$sem_wamid = ['wamid' => '', 'tipo' => 'eco', 'wa_id' => '+5548999990002',
              'tipo_msg' => 'text', 'texto' => 'oi', 'ts' => 1757548800];
wa_db_set_transport(function () { return ['status' => 201, 'body' => '[{}]']; });
ok(wa_registra_evento($sem_wamid) === 'novo', 'evento sem wamid nao quebra wa_registra_evento');

// --- ASSERÇÃO DE FONTE: whatsapp.php TEM que excluir eventos de status da
// idempotencia de po_wa_mensagens, e o motivo e a identidade do wamid. O
// wamid de um status nao e dele: e o da MENSAGEM A QUE o recibo se refere
// (wa_parse_evento monta 'wamid' => $s['id'], logo acima). Como
// po_wa_mensagens.wamid e unique, gravar o status ali o faz disputar a MESMA
// linha da mensagem original - e (a) um status chegando antes do eco faria o
// ECO virar 'duplicado', matando o handoff e deixando o robo falar por cima
// da dona; (b) o recibo de tudo que o sistema enviou (o motor grava a propria
// saida com o wamid) seria descartado, zerando o relatorio de campanha. A
// idempotencia de ENTREGA e do plano 4 e mora em po_wa_envios (secao 4.2 da
// spec), onde o wamid e referencia, nao chave unica. O defeito vive no PONTO
// DE CHAMADA, que nenhum teste de biblioteca alcanca - por isso asserção de
// fonte, no molde que tests/test-filtros.mjs ja usa para o app.js.
$src_webhook = file_get_contents(__DIR__ . '/../whatsapp.php');
ok(strpos($src_webhook, "\$ev['wamid'] !== ''") !== false,
   'whatsapp.php ainda condiciona a idempotencia ao wamid');
$exclui_status = <<<'REGEX'
/wamid'\]\s*!==\s*''\s*&&\s*\$ev\['tipo'\]\s*!==\s*'status'/
REGEX;
ok(preg_match($exclui_status, $src_webhook) === 1,
   'whatsapp.php EXCLUI eventos de status da idempotencia, porque o wamid do status pertence a linha da mensagem original');

echo "test-wa-webhook OK\n";
