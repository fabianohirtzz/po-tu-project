<?php
require __DIR__ . '/../lib/wa-roteiro.php';

function ok($cond, $msg) { if (!$cond) { fwrite(STDERR, "ASSERT: $msg\n"); exit(1); } }

// Catalogo falso no formato que po_fetch_roteiros() devolve.
$cat = [
    ['slug' => 'turquia',                    'titulo' => 'Turquia com Antalia'],
    ['slug' => 'chile-e-deserto-do-atacama', 'titulo' => 'Chile, Santiago e Deserto do Atacama'],
    ['slug' => 'escandinavia',               'titulo' => 'O melhor da Escandinavia'],
    ['slug' => 'caminhos-da-india',          'titulo' => 'Caminhos da India'],
];

// --- o nome do destino no meio de uma frase
ok(wa_match_roteiros('oi queria saber da viagem pra Turquia', $cat) === ['turquia'], 'destino no meio da frase');
ok(wa_match_roteiros('bom dia, me fala do atacama',           $cat) === ['chile-e-deserto-do-atacama'], 'palavra do titulo composto');

// --- acento e caixa nao podem atrapalhar: o cliente digita como quiser
ok(wa_match_roteiros('ESCANDINÁVIA',   $cat) === ['escandinavia'], 'caixa alta e acento');
ok(wa_match_roteiros('india',          $cat) === ['caminhos-da-india'], 'sem acento casa com titulo acentuado');

// --- casamento direto pelo plural que ja esta no titulo (nao precisa de
// apelido: "cerejeiras" do cliente e "Cerejeiras" do titulo sao a mesma
// palavra, casam por igualdade exata)
ok(wa_match_roteiros('a viagem das cerejeiras', array_merge($cat, [['slug'=>'floracao-das-cerejeiras','titulo'=>'Floracao das Cerejeiras']])) === ['floracao-das-cerejeiras'], 'plural do titulo casa direto');

// --- nada reconhecivel devolve vazio, e o motor cai no menu
ok(wa_match_roteiros('oi boa tarde',        $cat) === [], 'saudacao sem destino');
ok(wa_match_roteiros('quanto custa?',       $cat) === [], 'pergunta sem destino');
ok(wa_match_roteiros('',                    $cat) === [], 'vazio');

// --- ambiguo devolve os dois, e o motor tambem cai no menu
$dois = wa_match_roteiros('quero saber da turquia e da india', $cat);
ok(count($dois) === 2, 'dois destinos citados devolvem dois slugs');

// --- SINONIMO VEM DO BANCO, nao de constante em codigo.
// A coluna po_roteiros.palavras_chave substituiu WA_APELIDOS, que tinha UMA
// entrada e exigia deploy por FTP para cada sinonimo novo.
//
// MEDIDO EM 05/11/2026, e corrige o que a spec afirmava: ela justificava a
// coluna dizendo que ninguem que escrevesse "coreia", "japao" ou "dubai"
// alcancaria o "Tesouros do Oriente", que nao nomeia pais no titulo. Esta
// errado - wa_tokens_do_roteiro tokeniza SLUG + TITULO e o slug e
// `coreia-do-sul-japao-dubai`, entao os tres ja casavam. O que NAO casava e
// nome de cidade, e e para isso que a coluna serve.
$catPC = [
    ['slug' => 'coreia-do-sul-japao-dubai', 'titulo' => 'Tesouros do Oriente', 'palavras_chave' => 'seul, toquio'],
    ['slug' => 'turquia',                   'titulo' => 'Turquia com Antalia'],
];
ok(wa_match_roteiros('quero seul',   $catPC) === ['coreia-do-sul-japao-dubai'], 'nome de cidade vindo de palavras_chave');
ok(wa_match_roteiros('quero toquio', $catPC) === ['coreia-do-sul-japao-dubai'], 'segunda palavra da mesma coluna');
ok(wa_match_roteiros('quero coreia', $catPC) === ['coreia-do-sul-japao-dubai'], 'e o slug segue casando como antes');
ok(wa_match_roteiros('quero seul',   $cat)   === [], 'roteiro SEM palavras_chave nao estoura nem casa');
ok(!defined('WA_APELIDOS'), 'WA_APELIDOS saiu do codigo: sinonimo novo nao exige mais deploy por FTP');

// --- wa_roteiro_unico: a regra e do CHAMADOR, nao da funcao de casamento.
// wa_match_roteiros devolve todos os que casaram (ha teste acima provando que
// dois destinos devolvem dois). Quem responde ao cliente precisa de certeza:
// com dois, o robo nao sabe, e perguntar e melhor que mandar o PDF errado.
ok(wa_roteiro_unico('quero a turquia',   $cat) === 'turquia', 'um roteiro devolve o slug');
ok(wa_roteiro_unico('turquia e india',   $cat) === null, 'dois roteiros devolve null');
ok(wa_roteiro_unico('bom dia',           $cat) === null, 'nenhum roteiro devolve null');
ok(wa_roteiro_unico('',                  $cat) === null, 'frase vazia');
ok(wa_roteiro_unico('quero a turquia',   [])   === null, 'catalogo vazio');

// --- palavra curta nao pode casar por pedaco: "ar" nao e "Antalia"
ok(wa_match_roteiros('ar', $cat) === [], 'fragmento curto nao casa');

// --- bug real de revisao: substring casa palavra comum do portugues com
// nome de destino. Palavra de 4+ letras tambem nao pode casar por pedaco.
$catAsia = array_merge($cat, [['slug' => 'tesouros-asiaticos', 'titulo' => 'Tesouros Asiaticos']]);
ok(wa_match_roteiros('preciso de uma cama de casal no hotel', $cat)     === [], 'cama nao e substring valida de atacama');
ok(wa_match_roteiros('qual o caminho para chegar ai',        $cat)     === [], 'caminho nao e substring valida de caminhos');
ok(wa_match_roteiros('tenho um parente que mora na asia',    $catAsia) === [], 'asia nao e substring valida de asiaticos');

// --- a correcao acima nao pode quebrar o casamento legitimo pelo nome
// inteiro do roteiro (o token "caminhos" virou palavra vazia, mas "india"
// continua identificando o destino sozinho)
ok(wa_match_roteiros('quero saber dos caminhos da india', $cat) === ['caminhos-da-india'], 'caminhos da india ainda casa pelo nome inteiro');

// --- tolerancia de plural precisa de caso proprio: sem ele, se alguem
// remover o ramo do rtrim de wa_mesma_palavra, nenhum teste acusa (o caso
// de cerejeiras acima usa o plural verbatim, que ja casa por igualdade
// exata e nunca exercita o ramo). O par real do catalogo de producao e
// tesouros-asiaticos / "Tesouros Asiaticos": o cliente escreve no singular
// e o token do catalogo esta no plural.
ok(wa_match_roteiros('queria saber do passeio asiatico', $catAsia) === ['tesouros-asiaticos'], 'singular do cliente casa com plural do catalogo');
// O caminho inverso (token do catalogo no singular, cliente escreve no
// plural) nao tem par real hoje: os unicos tokens plurais do catalogo de
// producao sao "caminhos" e "tesouros", e os dois sao palavras vazias
// (genericas demais pra identificar destino); todo token singular do
// catalogo e nome proprio (India, Turquia, Atacama, Dubai, Japao...), que
// ninguem pluraliza numa frase real.

// --- anuncio (14/12/2026): o texto da Puglia termina em "peca o roteiro
// completo", e "completo" casava com "Vietna Completo com Tailandia".
$catAd = [
    ['slug' => 'vietna-tailandia', 'titulo' => 'Vietnã Completo com Tailândia'],
    ['slug' => 'puglia-autentica', 'titulo' => 'Puglia - Itália Autêntica'],
    ['slug' => 'norte-italiano',   'titulo' => 'Belíssimo Norte Italiano'],
    ['slug' => 'peru-fascinante',  'titulo' => 'Peru Fascinante'],
];
ok(wa_match_roteiros('peça o roteiro completo pelo WhatsApp', $catAd) === [], 'adjetivo do titulo nao escolhe roteiro');
ok(wa_roteiro_do_anuncio(['headline' => 'Puglia em grupo, saindo de Florianópolis',
    'body' => 'Conheça a Puglia completa, no sul da Itália. Peça o roteiro completo pelo WhatsApp.'], $catAd) === 'puglia-autentica', 'anuncio da Puglia');
ok(wa_roteiro_do_anuncio(['headline' => 'Viagem em grupo', 'body' => 'Puglia, Puglia e Puglia: sul da Itália, com uma noite no Vietnã'], $catAd) === 'puglia-autentica', 'mais palavras vence');
ok(wa_roteiro_do_anuncio(['headline' => 'Viagem em grupo', 'body' => 'Puglia ou Vietnã'], $catAd) === null, 'empate nao escolhe');
ok(wa_roteiro_do_anuncio(['headline' => 'Vietnã em grupo', 'body' => 'com Puglia de bônus'], $catAd) === 'vietna-tailandia', 'titulo do anuncio vence o corpo');
ok(wa_roteiro_do_anuncio([], $catAd) === null, 'anuncio vazio');

// --- marcador do link do site tem prioridade e nunca vaza para o cliente
ok(wa_slug_do_marcador('Quero saber do roteiro [r:turquia]') === 'turquia', 'le o marcador');
ok(wa_slug_do_marcador('Quero saber do roteiro')             === null,      'sem marcador devolve null');
ok(wa_slug_do_marcador('[r:nao_existe_slug_com_underline]')  === null,      'marcador invalido e ignorado');

echo "test-wa-roteiro OK\n";
