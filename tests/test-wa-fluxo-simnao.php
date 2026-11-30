<?php
/* Card de botoes SIM/NAO lido pelo que a pessoa DIGITA (30/11/2026).
   Caso real de 27/11: "Esse periodo e adequado para voce?" com os botoes
   "Sim, posso viajar" / "Nao posso viajar", e a cliente escreveu
   "Nao. Seria para out ou nov2027. Obrigada pela rapidez no envio". O robo
   repetiu a pergunta: card de botoes so reconhecia o toque. */
require __DIR__ . '/../lib/wa-fluxo.php';
function ok($cond, $msg) { if (!$cond) { fwrite(STDERR, "ASSERT: $msg\n"); exit(1); } }

function card($id, $tipo, $extra = []) {
    return array_merge(['id' => $id, 'tipo' => $tipo, 'titulo' => $id, 'texto' => 't',
        'opcoes' => [], 'config' => [], 'proximo' => null, 'fallback' => null,
        'sem_resposta' => null, 'lembrete_ativo' => true, 'lembrete_texto' => 'l'], $extra);
}
$grafo = ['id' => 'f1', 'nome' => 'T', 'inicial' => 'dt', 'humano' => 'hum',
          'porta' => 'mensagem_nova', 'porta_valor' => null, 'cards' => [
  'dt'  => card('dt', 'botoes', ['opcoes' => [
             ['id' => 'd_sim', 'rotulo' => 'Sim, posso viajar', 'destino' => 'qual'],
             ['id' => 'd_nao', 'rotulo' => 'Não posso viajar', 'destino' => 'perd']],
           'fallback' => 'rep']),
  'esp' => card('esp', 'botoes', ['opcoes' => [
             ['id' => 'e_s', 'rotulo' => 'Sim, quero', 'destino' => 'qual'],
             ['id' => 'e_n', 'rotulo' => 'Não, obrigado', 'destino' => 'perd']],
           'fallback' => 'rep']),
  'tres' => card('tres', 'botoes', ['opcoes' => [
             ['id' => 'a', 'rotulo' => 'Sim, um roteiro', 'destino' => 'qual'],
             ['id' => 'b', 'rotulo' => 'Não, outra coisa', 'destino' => 'perd'],
             ['id' => 'c', 'rotulo' => 'Falar com a Lais', 'destino' => 'hum']],
           'fallback' => 'rep']),
  'dois_sim' => card('dois_sim', 'botoes', ['opcoes' => [
             ['id' => 'x', 'rotulo' => 'Sim, Turquia', 'destino' => 'qual'],
             ['id' => 'y', 'rotulo' => 'Sim, Chile', 'destino' => 'perd']],
           'fallback' => 'rep']),
  'qual' => card('qual', 'humano'), 'perd' => card('perd', 'fim'),
  'rep'  => card('rep', 'fim'), 'hum' => card('hum', 'humano'),
]];
$ctx0 = ['roteiro_slug' => 'vietna', 'destino_nome' => null, 'tentativas' => 1];
// No motor, texto DIGITADO num card de botoes chega com a resposta vazia e o
// texto cru no ultimo parametro.
$vai = function ($card, $txt) use ($grafo, $ctx0) { return wa_fluxo_proximo($grafo, $card, '', $ctx0, $txt); };

// o caso real
$r = $vai('dt', "Nao. Seria para out ou nov2027.\nObrigada pela rapidez no envio");
ok($r['card'] === 'perd' && $r['motivo'] === 'opcao', 'o caso de 27/11 vai para o "Nao posso viajar"');
ok($r['ctx']['tentativas'] === 0 && $r['ctx']['roteiro_slug'] === 'vietna', 'rota certa: zera tentativas e guarda o roteiro');

$nao = ['não', 'Nao', 'NÃO!', 'Infelizmente nessa data não', 'Obrigada, mas não posso', 'nao posso viajar nessa data'];
foreach ($nao as $t) ok($vai('dt', $t)['card'] === 'perd', "nao: $t");
$sim = ['sim', 'Sim!', 'posso sim', 'Claro, posso', 'Sim, posso viajar', 'ok, consigo', 'Posso sim, não tem problema'];
foreach ($sim as $t) ok($vai('dt', $t)['card'] === 'qual', "sim: $t");

// duvida nao decide: segue o caminho de antes (repete a pergunta)
$duvida = ['não sei', 'acho que sim', 'sim, mas só em outubro', 'talvez', 'preciso ver com meu marido',
           'não tenho certeza', 'quanto custa?', 'Bom dia', ''];
foreach ($duvida as $t) {
    $r = $vai('dt', $t);
    ok($r['card'] === 'rep' && $r['motivo'] === 'fallback', "duvida/sem resposta cai no fallback: '$t'");
}

// vale para todo card sim/nao, nao so o da data
ok($vai('esp', 'Não obrigada')['card'] === 'perd', 'lista de espera: nao obrigada');
ok($vai('esp', 'quero sim')['card'] === 'qual', 'lista de espera: quero sim');

// card que NAO e sim/nao nao ganha leitura nenhuma
ok($vai('tres', 'sim')['card'] === 'rep', 'tres opcoes: nao le sim/nao');
ok($vai('dois_sim', 'sim')['card'] === 'rep', 'duas opcoes "sim": nao le sim/nao');

// o toque no botao continua mandando, como sempre
$r = wa_fluxo_proximo($grafo, 'dt', 'd_sim', $ctx0, 'Não posso viajar');
ok($r['card'] === 'qual', 'id do botao vence a leitura da frase');
// clique num botao de mensagem ANTIGA: o texto cru e o id, que nao pode ser lido como "nao"
$r = wa_fluxo_proximo($grafo, 'dt', 'e_n_nao', $ctx0, 'e_n_nao');
ok($r['card'] === 'rep' && $r['motivo'] === 'fallback', 'clique antigo nao e lido como sim/nao');

echo "test-wa-fluxo-simnao OK\n";
