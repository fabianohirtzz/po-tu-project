<?php
/* {apresentacao} (08/12/2026): o texto do WhatsApp escrito roteiro a roteiro na
   aba Fluxo vence a descricao curta; vazio, cai nela; sempre numa linha. */
require __DIR__ . '/../lib/wa-fluxo.php';

function ok($cond, $msg) { if (!$cond) { fwrite(STDERR, "ASSERT: $msg\n"); exit(1); } }

$r = ['titulo' => 'Grecia', 'descricao_curta' => "Do site.\nSegunda linha.", 'wa_apresentacao' => "De 18/05 a 03/06/2027,\n\nvamos explorar."];
ok(wa_fluxo_apresentacao($r) === 'De 18/05 a 03/06/2027, vamos explorar.', 'o texto proprio vence e sai numa linha so');

$r['wa_apresentacao'] = "  \n ";
ok(wa_fluxo_apresentacao($r) === 'Do site. Segunda linha.', 'so espacos conta como vazio: cai na descricao curta');

unset($r['wa_apresentacao']);
ok(wa_fluxo_apresentacao($r) === 'Do site. Segunda linha.', 'roteiro sem a coluna (cache antigo) segue com a descricao curta');

$r['wa_apresentacao'] = null;
ok(wa_fluxo_apresentacao($r) === 'Do site. Segunda linha.', 'nulo do banco tambem');

ok(wa_fluxo_apresentacao(null) === '', 'sem roteiro, sem apresentacao');

// o ponto de chamada: a variavel do card usa a funcao, nao a descricao direto
$src = str_replace("\r\n", "\n", file_get_contents(__DIR__ . '/../lib/wa-fluxo.php'));
ok(strpos($src, "'apresentacao' => wa_fluxo_apresentacao(\$r)") !== false, 'a montagem das variaveis chama wa_fluxo_apresentacao');

echo "test-wa-apresentacao OK\n";
