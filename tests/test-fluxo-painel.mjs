import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
/* Le o fonte com o fim de linha NORMALIZADO. `core.autocrlf=true` neste repo:
   o mesmo arquivo chega LF no worktree e CRLF no checkout principal, e uma
   trava ancorada em $ (ou um split de '\n') deixa de casar sem nada ter
   mudado no codigo. Foi assim que o merge do Plano B ficou vermelho com o
   fluxo.js identico ao da branch: a allowlist PERMITIDA recusou
   `function poFluxoTipos() {` porque a linha terminava em CR. TODA leitura
   de fonte deste arquivo passa por aqui. */
function le(rel) {
  return readFileSync(new URL(rel, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
}


/* Extrai as funcoes puras do fluxo.js por regex e roda com new Function, no
   padrao de tests/test-textos.mjs. Por isso NENHUMA constante de topo de
   arquivo pode ser dependencia delas: a lista de tipos mora DENTRO de
   poFluxoTipos(). As Tasks 4, 5 e 6 ESTENDEM este arquivo: acrescente o nome
   da funcao nova em PURAS_NOMES (e so isso: o resto sai dali). */
const src = le('../painel/fluxo.js');
function pega(nome) {
  const m = src.match(new RegExp('(?:async )?function ' + nome + '\\([\\s\\S]*?\\n\\}'));
  assert.ok(m, nome + ' encontrada no fluxo.js');
  return m[0];
}
const ESC = 'function esc(s){return (s==null?"":String(s)).replace(/[&<>"]/g,' +
            'c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c]));}';

const PURAS_NOMES = ['poFluxoTipos', 'poFluxoTipo', 'poFluxoOpcoes', 'poFluxoPrevia',
                     'poFluxoCard', 'poFluxoLista', 'poFluxoSeletor', 'poFluxoCanvas',
                     'poFluxoLimite', 'poFluxoTemTexto', 'poFluxoMaxOpcoes', 'poFluxoVariaveis', 'poFluxoVarFrase', 'poFluxoPiorCaso', 'poFluxoContador',
                     'poFluxoOpcoesComRotulos', 'poFluxoPatch', 'poFluxoQuem', 'poFluxoBloqueio', 'poFluxoProblemas',
                     'poFluxoEditavel', 'poFluxoGaveta',
                     'poFluxoPodePublicar', 'poFluxoOrdemLigar', 'poFluxoSemRepetido', 'poFluxoPainelProblemas',
                     'poFluxoEstado', 'poFluxoPorqueNao', 'poFluxoBarra', 'poFluxoResultado', 'poFluxoCardCulpado', 'poFluxoPodeLigar', 'poFluxoTextoLigar',
                     'poFluxoRemoveOpcao', 'poFluxoOpcoesSem', 'poFluxoContagem', 'poFluxoOrfaos', 'poFluxoAvisoRemocao', 'poFluxoCardFinal',
                     'poFluxoZoomNum', 'poFluxoZoomEscada', 'poFluxoZoomPasso', 'poFluxoZoomAjuste', 'poFluxoZoomPalco', 'poFluxoZoomBarra',
                     'poAtalhoTipos', 'poAtalhoRotulo', 'poFluxoAtalhos', 'poFluxoTemAtalho', 'poFluxoAtalhosLimpos', 'poFluxoSecaoAtalhos',
                     'poFluxoSemanal', 'poApresTela'];
const F = new Function(ESC + PURAS_NOMES.map(pega).join('\n') +
  '; return {' + PURAS_NOMES.join(',') + '};')();

const XSS = '<script>alert("x")</script> & "aspas"';
const ESCAPADO = '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &quot;aspas&quot;';
const conta = (s, sub) => s.split(sub).length - 1;

/* ---------- escape: assertiva sobre a string de saida ---------- */
const h = F.poFluxoCard({ id: 'a', tipo: 'botoes', titulo: XSS, texto: XSS,
  opcoes: [{ id: 'o1', rotulo: XSS, destino: 'b' }] },
  { b: { id: 'b', tipo: 'texto', titulo: XSS } });
assert.ok(!h.includes('<script'), 'nenhum <script> cru na saida');
assert.ok(!h.includes('"aspas"'), 'aspas cruas nao sobram');
assert.equal(conta(h, ESCAPADO), 4, 'titulo, texto, rotulo e titulo do destino saem escapados: ' + h);

// titulo, texto e rotulo isolados: cada ponto de saida tem que escapar sozinho
assert.ok(F.poFluxoCard({ id: 'a', tipo: 'texto', titulo: XSS }).includes(ESCAPADO), 'titulo escapado');
assert.ok(F.poFluxoCard({ id: 'a', tipo: 'texto', titulo: 'T', texto: XSS }).includes(ESCAPADO), 'texto escapado');
assert.ok(F.poFluxoCard({ id: 'a', tipo: 'botoes', titulo: 'T', opcoes: [{ rotulo: XSS }] }).includes(ESCAPADO), 'rotulo escapado');
assert.ok(F.poFluxoCard({ id: 'a', tipo: 'texto', titulo: 'T', proximo: 'b' }, { b: { titulo: XSS } }).includes(ESCAPADO),
  'titulo do destino escapado');
assert.ok(F.poFluxoCard({ id: 'a', tipo: 'texto', titulo: 'T', proximo: XSS }, {}).includes(ESCAPADO),
  'id de destino que nao existe escapado');

// id de card nunca vira atributo cru
const hid = F.poFluxoCard({ id: '"><img src=x>', tipo: 'texto', titulo: 'x' });
assert.ok(!hid.includes('<img'), 'id malicioso nao vira tag');

// nome de fluxo no seletor
const sel = F.poFluxoSeletor([{ id: 'f"><b>', nome: XSS }], 'f"><b>');
assert.ok(!sel.includes('<script') && !sel.includes('<b>'), 'seletor escapa nome e id');
assert.ok(sel.includes(ESCAPADO), 'nome do fluxo escapado e presente');

// a lista inteira tambem
const lista = F.poFluxoLista({ nome: XSS, card_inicial: 'a', cards: [{ id: 'a', tipo: 'texto', titulo: XSS, texto: XSS }] });
assert.ok(!lista.includes('<script'), 'lista nao deixa <script> passar');
assert.ok(lista.includes(ESCAPADO), 'lista mostra o texto escapado');

/* ---------- opcoes malformadas: renderiza e nao lanca ---------- */
for (const opcoes of [[], null, undefined, 'texto solto', 42, { a: 1 }, '[{"id":"o","rotulo":"Sim"}]', [null, 'x', { rotulo: 7 }]]) {
  const r = F.poFluxoCard({ id: 'a', tipo: 'botoes', titulo: 'T', opcoes });
  assert.ok(typeof r === 'string' && r.includes('fl-card'), 'opcoes ' + JSON.stringify(opcoes) + ' renderiza');
}
assert.ok(F.poFluxoCard({ id: 'a', tipo: 'botoes', titulo: 'T', opcoes: [] }).includes('sem opções'),
  'botoes sem opcoes sai marcado');
assert.ok(F.poFluxoCard({ id: 'a', tipo: 'botoes', titulo: 'T', opcoes: null }).includes('sem opções'),
  'opcoes null sai marcado');
assert.ok(F.poFluxoCard({ id: 'a', tipo: 'botoes', titulo: 'T', opcoes: '[{"id":"o","rotulo":"Sim"}]' }).includes('Sim'),
  'opcoes que vieram como texto JSON sao lidas');

/* ---------- tipo desconhecido ---------- */
const desc = F.poFluxoCard({ id: 'a', tipo: 'inventado<b>', titulo: 'T' });
assert.ok(desc.includes('fl-card--desconhecido'), 'tipo desconhecido sai marcado');
assert.ok(!desc.includes('<b>'), 'e o tipo desconhecido nao vira html');
assert.ok(desc.includes('inventado&lt;b&gt;'), 'e a cliente ve o nome estranho');
for (const c of [null, undefined, {}, 'x', 7, { tipo: null }]) {
  assert.ok(typeof F.poFluxoCard(c) === 'string', 'card degenerado ' + JSON.stringify(c) + ' nao lanca');
}

/* ---------- botoes com 3 opcoes mostra as 3 ---------- */
const tres = F.poFluxoCard({ id: 'a', tipo: 'botoes', titulo: 'Escolha', opcoes: [
  { id: '1', rotulo: 'Quero PDF', destino: 'b' }, { id: '2', rotulo: 'Falar com a equipe', destino: 'c' },
  { id: '3', rotulo: 'Agora não', destino: null }] });
for (const r of ['Quero PDF', 'Falar com a equipe', 'Agora não']) assert.ok(tres.includes(r), r + ' aparece');
assert.equal(conta(tres, 'class="fl-saida"'), 3, 'tres saidas');
// o rotulo na tela e o da cliente, nao o tecnico
assert.ok(tres.includes('Botões') && !tres.includes('>botoes<'), 'tipo aparece com rotulo legivel');

// saida nomeada: destino mostra o titulo do card, nao o id
const nom = F.poFluxoCard({ id: 'a', tipo: 'texto', titulo: 'Oi', proximo: 'b' }, { b: { id: 'b', tipo: 'fim', titulo: 'Despedida' } });
assert.ok(nom.includes('Despedida') && !nom.includes('>b<'), 'saida mostra o titulo do destino');
const orfa = F.poFluxoCard({ id: 'a', tipo: 'texto', titulo: 'Oi', proximo: 'sumiu' }, {});
assert.ok(orfa.includes('não existe'), 'destino que nao existe sai marcado');

// previa curta
assert.ok(F.poFluxoPrevia('a'.repeat(500)).length < 200, 'previa e cortada');
assert.equal(F.poFluxoPrevia(null), '', 'previa de nulo e vazia');

/* ---------- a lista ---------- */
const fl = F.poFluxoLista({ nome: 'Boas-vindas', card_inicial: 'b', cards: [
  { id: 'a', tipo: 'texto', titulo: 'A' }, { id: 'b', tipo: 'fim', titulo: 'B' }] });
assert.equal(conta(fl, 'class="fl-card '), 2, 'um card por item');
assert.equal(conta(fl, 'fl-card--inicial'), 1, 'so o card inicial e marcado');
for (const x of [null, {}, { cards: null }, { cards: 'x' }]) {
  assert.ok(F.poFluxoLista(x).includes('fl-vazio'), 'fluxo sem cards: ' + JSON.stringify(x));
}

/* ---------- seletor: os dois fluxos alcancaveis ---------- */
const dois = F.poFluxoSeletor([{ id: 'f1', nome: 'Boas-vindas e triagem' }, { id: 'f2', nome: 'Lista de espera' }], 'f2');
assert.ok(dois.includes('Boas-vindas e triagem') && dois.includes('Lista de espera'), 'os dois aparecem');
assert.ok(/value="f2" selected/.test(dois), 'o escolhido vem marcado');
assert.equal(conta(dois, 'selected'), 1, 'so um marcado');
assert.equal(F.poFluxoSeletor([], null), '', 'sem fluxos, sem seletor');

/* ---------- apresentacao por roteiro (08/12/2026) ---------- */
const FL = [{ id: 'f1', nome: 'Boas-vindas e triagem' }];
const ROTS = [{ id: 'r1', titulo: 'Grécia', ativo: true, wa_apresentacao: 'De 18/05...' },
              { id: 'r2', titulo: 'Peru', ativo: false, wa_apresentacao: '  ' }];
const comRot = F.poFluxoSeletor(FL, 'rot:r2', ROTS);
assert.ok(comRot.includes('<optgroup label="Apresentação dos roteiros">'), 'os roteiros vem num grupo proprio');
assert.ok(comRot.includes('value="rot:r1"') && comRot.includes('value="rot:r2" selected'), 'valor com prefixo rot: e selecao do roteiro');
assert.ok(comRot.includes('>Grécia<') && comRot.includes('>Peru (oculto) (falta o texto)<'), 'oculto e sem texto avisam no nome: ' + comRot);
assert.ok(!F.poFluxoSeletor(FL, 'f1').includes('optgroup'), 'sem roteiros, so os fluxos');
const rotXss = F.poFluxoSeletor(FL, null, [{ id: XSS, titulo: XSS }]);
assert.ok(!rotXss.includes('<script') && rotXss.includes(ESCAPADO), 'titulo e id de roteiro escapados');
const tela = F.poApresTela({ id: 'r1', titulo: XSS, descricao_curta: XSS, wa_apresentacao: XSS });
assert.ok(!tela.includes('<script'), 'editor nao deixa <script> passar');
assert.ok(tela.includes('maxlength="400"'), 'editor limita no teto do {apresentacao}');
assert.ok(F.poApresTela({ id: 'r', titulo: 'T', descricao_curta: 'Do' + String.fromCharCode(10) + ' site' }).includes('placeholder="Do site"'), 'descricao curta vira placeholder numa linha');
assert.ok(/fl-vazio/.test(F.poApresTela(null)), 'roteiro sumido nao quebra a tela');

/* m1: card sem titulo / opcao sem rotulo saem MARCADOS, nao como <h3> vazio */
assert.ok(F.poFluxoCard({ id: 'a', tipo: 'texto' }).includes('(sem título)'), 'card sem titulo sai marcado');
assert.ok(F.poFluxoCard({ id: 'a', tipo: 'botoes', titulo: 'T', opcoes: [{ id: 'o' }] }).includes('(sem nome)'),
  'opcao sem rotulo sai marcada');
/* m2: saida sem destino sai marcada (a opcao 3 de `tres` tem destino null) */
assert.ok(tres.includes('sem destino'), 'saida sem destino aparece marcada');
/* m4: card que nao e objeto nao vira card vazio */
assert.ok(F.poFluxoLista({ cards: [null] }).includes('fl-vazio'), 'so card nulo: lista vazia');
assert.equal(conta(F.poFluxoLista({ cards: [null, { id: 'a', tipo: 'fim', titulo: 'F' }] }), 'class="fl-card '), 1,
  'card nulo no meio e ignorado');
/* m5: lista dinamica: o proximo vem DEPOIS DA ESCOLHA, nao sozinho */
const din = F.poFluxoCard({ id: 'a', tipo: 'lista', titulo: 'Qual roteiro?', config: { fonte: 'roteiros' }, opcoes: [], proximo: 'b' },
  { b: { id: 'b', tipo: 'pdf', titulo: 'Manda o PDF' } });
assert.ok(din.includes('Depois de escolher') && !din.includes('>Depois<'), 'lista dinamica: "Depois de escolher"');
assert.ok(F.poFluxoCard({ id: 'a', tipo: 'lista', titulo: 'x', config: '{"fonte":"roteiros"}', proximo: 'b' }, {}).includes('Depois de escolher'),
  'config que veio como texto JSON tambem vale');
assert.ok(F.poFluxoCard({ id: 'a', tipo: 'texto', titulo: 'x', proximo: 'b' }, {}).includes('>Depois<'),
  'card comum segue com "Depois"');
assert.ok(F.poFluxoCard({ id: 'a', tipo: 'lista', titulo: 'x', config: null, proximo: 'b' }, {}).includes('>Depois<'),
  'lista sem fonte dinamica segue com "Depois"');

/* ---------- ponto de chamada ---------- */
const semComentario = src.replace(/^\/\*[\s\S]*?\*\/[ \t]*/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*\/\/.*$/gm, '');
// I1: ancorado no fetch, nao em comentario
assert.ok(/fetch\(\s*'\.\.\/fluxo\.php'/.test(semComentario), 'o fetch vai para ../fluxo.php');
assert.ok(/append\('modo',\s*modo\)/.test(semComentario) && /poFluxoPost\('ler'\)/.test(semComentario), 'em modo=ler');
assert.ok(/append\('sb_token'/.test(semComentario), 'e manda o token do login');
// contrato da resposta: a chave e `fluxos`, e erro nunca vira "nenhum"
assert.ok(/Array\.isArray\(j\.fluxos\)\s*\?\s*j\.fluxos\s*:\s*\[\]/.test(semComentario), 'le a chave `fluxos` da resposta');
assert.ok(/if \(!j\.ok\) throw new Error\(j\.error/.test(semComentario), 'ok:false vira erro com o motivo do servidor');
assert.ok(/catch \(e\) \{[^}]*fl-aviso">' \+ esc\(e\.message\)/.test(semComentario), 'o motivo aparece na tela, escapado');
assert.ok(/poFluxoLista\(/.test(src.replace(pega('poFluxoLista'), '')), 'a tela desenha pela poFluxoLista');
assert.ok(/poFluxoSeletor\(/.test(src.replace(pega('poFluxoSeletor'), '')), 'e escolhe o fluxo pelo poFluxoSeletor');

/* INERTE AO CARREGAR. O painel baixa o fluxo.js antes de existir a aba que o
   usa (a Task 7 liga o app.js): ele so pode DEFINIR coisas. A regra e sobre
   STATEMENT DE TOPO, nao sobre o texto: dentro de funcao pode ter
   addEventListener e setTimeout (a gaveta da Task 5 vai precisar). Allowlist
   de formas, nao denylist, e sobre o fonte sem comentarios. */
const PERMITIDA = [/^(?:async )?function \w+\(.*\{$/,/^(?:let|const) \w+ = (?:\[\]|null|\{\}|''|0|false|true);$/, /^\}$/];
semComentario.split('\n').filter(l => /^\S/.test(l)).forEach(l =>
  assert.ok(PERMITIDA.some(r => r.test(l)), 'linha de topo fora das formas permitidas (carregar nao pode executar nada): ' + l));

/* m7: o esc() da casa NAO escapa a aspa simples. Todo atributo emitido usa
   aspas DUPLAS; um atributo com aspa simples deixaria o texto da cliente fechar o atributo. */
assert.ok(!/=\\'/.test(semComentario), 'nenhum atributo com aspa simples');
assert.ok(/aspas DUPLAS/.test(src), 'o aviso sobre o esc() esta no fonte');

/* H2: o fallback "(sem titulo)" do card de DESTINO (dentro de nomeDe) */
assert.ok(F.poFluxoCard({ id: 'a', tipo: 'texto', titulo: 'Oi', proximo: 'b' }, { b: { id: 'b', tipo: 'fim' } }).includes('(sem título)</li>'),
  'destino sem titulo sai marcado, na saida do card de origem');

/* H3: a allowlist de topo exige fechar a chave na linha: nada de segundo statement colado */
assert.ok(!PERMITIDA[0].test('function q(){} poCarregaFluxo();'), 'allowlist recusa statement colado na declaracao');
assert.ok(PERMITIDA[0].test('function poFluxoTipos() {') && PERMITIDA[0].test('async function poCarregaFluxo() {'), 'e aceita a declaracao normal');

/* ---------- o canvas ---------- */
const nSetas = s => (s.match(/class="fl-seta(?: fl-seta--volta)?"/g) || []).length;
const nNos = s => conta(s, 'class="fl-no"');
const base = { card_inicial: 'a', cards: [
  { id: 'a', tipo: 'botoes', titulo: 'Escolha', x: 40, y: 60,
    opcoes: [{ id: '1', rotulo: 'Sim', destino: 'b' }, { id: '2', rotulo: 'Nao', destino: null }, { id: '3', rotulo: 'Sei la', destino: 'sumiu' }],
    fallback: 'c', sem_resposta: null },
  { id: 'b', tipo: 'texto', titulo: 'B', x: 400, y: 60, proximo: 'c' },
  { id: 'c', tipo: 'fim', titulo: 'C', x: 400, y: 260 }] };
const cv = F.poFluxoCanvas(base);
assert.equal(nNos(cv), 3, 'um no por card');
assert.equal(conta(cv, 'class="fl-card '), 3, 'cada no leva o card');
// saidas existentes: a->b, a->c (fallback), b->c. nulo (opcao 2), id inexistente (opcao 3) e sem_resposta null NAO viram segmento
assert.equal(nSetas(cv), 3, 'um segmento por saida que existe: ' + nSetas(cv));
assert.ok(/<svg[^>]*class="fl-setas"/.test(cv), 'um svg de setas');
const posDe = html => [...html.matchAll(/class="fl-no" style="left:(-?\d+)px;top:(-?\d+)px/g)].map(m => [Number(m[1]), Number(m[2])]);
const pa = posDe(cv);
assert.equal(pa[1][0] - pa[0][0], 360, 'a distancia em x entre os cards e a gravada (400 - 40)');
assert.equal(pa[1][1], pa[0][1], 'e o y igual continua igual');
assert.ok(pa[2][1] - pa[0][1] >= 200, 'e a distancia em y nunca diminui (260 - 60)');
assert.equal(conta(cv, 'fl-card--inicial'), 1, 'o inicial e marcado tambem no canvas');
assert.ok(!/NaN|undefined|Infinity/.test(cv), 'nenhum NaN/undefined no canvas');
// um fluxo sem nenhuma saida: nenhum segmento
assert.equal(nSetas(F.poFluxoCanvas({ cards: [{ id: 'a', tipo: 'fim', titulo: 'F', x: 0, y: 0 }] })), 0, 'sem saida, sem segmento');
// so saida nula
assert.equal(nSetas(F.poFluxoCanvas({ cards: [{ id: 'a', tipo: 'texto', titulo: 'F', x: 0, y: 0, proximo: null, fallback: '', sem_resposta: null, opcoes: [{ destino: null }] }] })), 0,
  'saida nula nao vira segmento');
// destino que nao existe
assert.equal(nSetas(F.poFluxoCanvas({ cards: [{ id: 'a', tipo: 'texto', titulo: 'F', x: 0, y: 0, proximo: 'sumiu' }] })), 0, 'destino inexistente nao vira segmento');
// x/y ruins ou ausentes: posicao derivada da ordem, nunca NaN
const ruins = [undefined, null, '', 'abc', NaN, Infinity, {}, [], -5];
for (const v of ruins) {
  const r = F.poFluxoCanvas({ cards: [{ id: 'a', tipo: 'texto', titulo: 'A', x: v, y: v, proximo: 'b' }, { id: 'b', tipo: 'fim', titulo: 'B', x: v, y: v }] });
  assert.ok(!/NaN|undefined|Infinity|null/.test(r), 'x/y = ' + String(v) + ' nao vaza NaN: ' + r);
  assert.equal(nNos(r), 2, 'x/y ruim: os dois cards continuam la');
  assert.equal(nSetas(r), 1, 'x/y ruim: a seta continua');
}
const sem = F.poFluxoCanvas({ cards: [{ id: 'a', tipo: 'fim', titulo: 'A' }, { id: 'b', tipo: 'fim', titulo: 'B' }, { id: 'c', tipo: 'fim', titulo: 'C' }, { id: 'd', tipo: 'fim', titulo: 'D' }] });
const pos = [...sem.matchAll(/left:(\d+)px;top:(\d+)px/g)].map(m => m[1] + ',' + m[2]);
assert.equal(pos.length, 4, 'card sem posicao ganha posicao');
assert.equal(new Set(pos).size, 4, 'e cada um numa posicao diferente (nao empilham): ' + pos);
// x numerico em texto (jsonb pode devolver assim) vale
const pt = posDe(F.poFluxoCanvas({ cards: [{ id: 'a', tipo: 'fim', titulo: 'A', x: '120', y: '80' }, { id: 'b', tipo: 'fim', titulo: 'B', x: '220', y: '80' }] }));
assert.equal(pt[1][0] - pt[0][0], 100, 'x/y em texto numerico valem');

/* CRITICO: y NEGATIVO. A semente grava uma faixa superior com y < 0; clampar em 0
   empilhava cards de y diferente na mesma posicao e escondia um atras do outro. */
const neg = posDe(F.poFluxoCanvas({ cards: [
  { id: 'a', tipo: 'fim', titulo: 'A', x: 1280, y: 0 }, { id: 'b', tipo: 'fim', titulo: 'B', x: 1280, y: -240 }] }));
assert.notDeepEqual(neg[0], neg[1], 'y negativo diferente sai em posicao diferente');
assert.equal(neg[0][1] - neg[1][1], 240, 'e a distancia gravada se preserva');
assert.ok(neg.flat().every(n => n >= 0), 'e nada sai com coordenada negativa na tela');
const negx = posDe(F.poFluxoCanvas({ cards: [
  { id: 'a', tipo: 'fim', titulo: 'A', x: -300, y: 0 }, { id: 'b', tipo: 'fim', titulo: 'B', x: -100, y: 0 }] }));
assert.equal(negx[1][0] - negx[0][0], 200, 'x negativo tambem preserva a distancia');
assert.ok(negx.flat().every(n => n >= 0), 'e tambem nao sai negativo');
// as 20 posicoes da semente (fluxo de boas-vindas, ordem 1..20) dao 20 posicoes distintas
const SEMENTE = [[0,200],[320,0],[320,200],[320,400],[640,0],[960,0],[1280,0],[1600,-120],[1920,-120],[2240,-200],
  [2240,-40],[2560,-120],[1600,160],[1920,160],[2240,160],[640,400],[640,600],[1280,-240],[1920,-300],[1920,360]];
const sem20 = posDe(F.poFluxoCanvas({ cards: SEMENTE.map((p, i) => ({ id: 'c' + i, tipo: 'fim', titulo: 'C' + i, x: p[0], y: p[1] })) }));
assert.equal(sem20.length, 20, 'os 20 cards estao no canvas');
assert.equal(new Set(sem20.map(p => p.join(','))).size, 20, 'e em 20 posicoes distintas');
const alturas = [...F.poFluxoCanvas({ cards: SEMENTE.map((p, i) => ({ id: 'c' + i, tipo: 'fim', titulo: 'C' + i, x: p[0], y: p[1] })) })
  .matchAll(/width:260px;height:(\d+)px/g)].map(m => Number(m[1]));
assert.ok(alturas.length === 20 && alturas.every(n => n >= 150), 'cada no tem altura estimada');

/* A SEMENTE DE VERDADE (a migration le o mesmo arquivo que vai ao banco): os 20 cards do
   fluxo de boas-vindas, com titulo, texto, opcoes e saidas reais, nas posicoes reais. A
   semente espaca 200px e o card estimado mede de 150 a ~470, entao sem o empurrao 8 dos
   12 pares da mesma coluna se cobriam. Folga >= 24px (respiro) em TODA coluna, e a mesma folga minima. */
const mig = le('../supabase/migrations/2026-10-27-fluxo-semeado.sql');
const grafo = JSON.parse(mig.split('$grafo$')[1]);
const posSem = Object.fromEntries([...mig.matchAll(/\('(c1000000-[0-9a-f-]+)', \d+, (-?\d+), (-?\d+)\)/g)].map(m => [m[1], [Number(m[2]), Number(m[3])]]));
const cardsSem = Object.values(grafo.cards).map(c => Object.assign({}, c, { x: posSem[c.id][0], y: posSem[c.id][1] }));
assert.equal(cardsSem.length, 20, 'a semente tem 20 cards');
const htmlSem = F.poFluxoCanvas({ card_inicial: grafo.inicial, cards: cardsSem });
const nosSem = [...htmlSem.matchAll(/class="fl-no" style="left:(-?\d+)px;top:(-?\d+)px;width:260px;height:(\d+)px/g)]
  .map(m => ({ x: Number(m[1]), y: Number(m[2]), h: Number(m[3]) }));
assert.equal(nosSem.length, 20, 'os 20 nos da semente saem');
assert.equal(new Set(nosSem.map(n => n.x + ',' + n.y)).size, 20, 'em 20 posicoes distintas');
const porColuna = {};
nosSem.forEach(n => (porColuna[n.x] = porColuna[n.x] || []).push(n));
let menorFolga = Infinity;
Object.values(porColuna).forEach(col => {
  col.sort((m, n) => m.y - n.y);
  for (let j = 1; j < col.length; j++) menorFolga = Math.min(menorFolga, col[j].y - (col[j - 1].y + col[j - 1].h));
});
assert.ok(isFinite(menorFolga), 'H1: houve ao menos um par na mesma coluna (senao a folga abaixo passaria vazia)');
assert.ok(menorFolga >= 24, 'nenhum no cobre ou encosta no o de baixo na mesma coluna da semente (menor folga: ' + menorFolga + ')');
const altSvg = Number(htmlSem.match(/<svg[^>]*height="(\d+)"/)[1]);
assert.ok(nosSem.every(n => n.y + n.h <= altSvg), 'e o svg e alto o bastante para o no mais baixo (' + altSvg + ')');
// as setas da semente continuam saindo do meio do no DESLOCADO
const noPorId = {};
[...htmlSem.matchAll(/class="fl-no" style="left:(-?\d+)px;top:(-?\d+)px;width:260px;height:(\d+)px"><article[^>]*data-card="([^"]+)"/g)]
  .forEach(m => { noPorId[m[4]] = { x: Number(m[1]), y: Number(m[2]), h: Number(m[3]) }; });
const setasSem = [...htmlSem.matchAll(/data-de="([^"]+)" data-para="([^"]+)" d="M(\d+) (\d+) C\d+ \d+ \d+ (\d+) (\d+) (\d+)"/g)];
assert.ok(setasSem.length >= 20, 'a semente tem as setas');
setasSem.forEach(m => {
  const de = noPorId[m[1]], para = noPorId[m[2]];
  assert.equal(Number(m[4]), de.y + Math.round(de.h / 2), 'seta ' + m[1].slice(-2) + '->' + m[2].slice(-2) + ' sai do meio do no de origem ja deslocado');
  assert.equal(Number(m[7]), para.y + Math.round(para.h / 2), 'e chega no meio do no de destino ja deslocado');
});

// XY-13: so um dos dois (x bom, y ausente) cai na grade; nunca "top:nullpx"
for (const c of [{ x: 100 }, { y: 100 }, { x: 100, y: null }, { x: null, y: 100 }]) {
  const r = F.poFluxoCanvas({ cards: [Object.assign({ id: 'a', tipo: 'fim', titulo: 'A' }, c)] });
  assert.ok(!/null|NaN|undefined/.test(r) && /left:\d+px;top:\d+px/.test(r), 'posicao pela metade nao vaza null: ' + JSON.stringify(c));
}

// a altura do no cresce com as saidas (nada e cortado): 5 saidas pedem mais que 0
const alt = html => Number(html.match(/width:260px;height:(\d+)px/)[1]);
const poucas = F.poFluxoCanvas({ cards: [{ id: 'a', tipo: 'texto', titulo: 'A', x: 0, y: 0 }] });
const muitas = F.poFluxoCanvas({ cards: [{ id: 'a', tipo: 'botoes', titulo: 'Boas-vindas ao robo', texto: 'x'.repeat(130), x: 0, y: 0,
  opcoes: [1, 2, 3].map(n => ({ id: 'o' + n, rotulo: 'Opcao numero ' + n, destino: 'b' })), fallback: 'b', sem_resposta: 'b' },
  { id: 'b', tipo: 'fim', titulo: 'Fim', x: 400, y: 0 }] });
assert.ok(alt(muitas) > alt(poucas) + 100, 'card com 5 saidas e texto longo ganha altura: ' + alt(poucas) + ' -> ' + alt(muitas));
assert.equal(conta(muitas, 'class="fl-saida"'), 5, 'e as 5 saidas estao no HTML');

// seta "para tras" (origem a direita do destino): a curva inteira cabe no svg
const tras = F.poFluxoCanvas({ cards: [
  { id: 'a', tipo: 'texto', titulo: 'A', x: 0, y: 0 }, { id: 'b', tipo: 'texto', titulo: 'B', x: 2560, y: -120, sem_resposta: 'a', fallback: 'a' }] });
const larg = Number(tras.match(/<svg[^>]*width="(\d+)"/)[1]);
const alt2 = Number(tras.match(/<svg[^>]*height="(\d+)"/)[1]);
const d = tras.match(/class="fl-seta(?: fl-seta--volta)?"[^>]* d="(M[^"]+)"/)[1];
const nums = d.match(/-?\d+/g).map(Number);
assert.ok(nums.length >= 8, 'a seta tem os 8 pontos');
nums.forEach((n, i) => assert.ok(n >= 0 && n <= (i % 2 === 0 ? larg : alt2), 'ponto ' + i + ' (' + n + ') dentro do svg ' + larg + 'x' + alt2 + ': ' + d));

// card com so um dos dois cai EXATAMENTE onde cairia um card sem posicao nenhuma, e nao entra no minimo
const semPos = posDe(F.poFluxoCanvas({ cards: [{ id: 'a', tipo: 'fim', titulo: 'A' }] }))[0];
for (const c of [{ x: 100 }, { y: 100 }, { x: 100, y: null }, { x: null, y: 100 }]) {
  const m = posDe(F.poFluxoCanvas({ cards: [Object.assign({ id: 'a', tipo: 'fim', titulo: 'A' }, c)] }))[0];
  assert.deepEqual(m, semPos, 'posicao pela metade = posicao derivada: ' + JSON.stringify(c));
}
const comMeia = posDe(F.poFluxoCanvas({ cards: [
  { id: 'a', tipo: 'fim', titulo: 'A', x: 500, y: 500 }, { id: 'b', tipo: 'fim', titulo: 'B', x: 600, y: 500 },
  { id: 'c', tipo: 'fim', titulo: 'C', x: -1000 }, { id: 'd', tipo: 'fim', titulo: 'D', y: -1000 }] }));
assert.deepEqual(comMeia[0], [120, 120], 'o card sem posicao completa nao puxa o minimo: o primeiro valido fica na margem');
assert.equal(comMeia[1][0] - comMeia[0][0], 100, 'e a distancia entre os validos se preserva');

// a seta sai e chega no MEIO da altura dos nos
const una = F.poFluxoCanvas({ cards: [{ id: 'a', tipo: 'texto', titulo: 'A', x: 0, y: 0, proximo: 'b' }, { id: 'b', tipo: 'fim', titulo: 'B', x: 400, y: 0 }] });
const [ha, hb] = [...una.matchAll(/width:260px;height:(\d+)px/g)].map(m => Number(m[1]));
const [, topo] = posDe(una)[0];
const dd = una.match(/class="fl-seta(?: fl-seta--volta)?"[^>]* d="M(\d+) (\d+) C\d+ \d+ \d+ (\d+) (\d+) (\d+)"/);
assert.equal(Number(dd[2]), topo + Math.round(ha / 2), 'a seta nasce no meio do card de origem');
assert.equal(Number(dd[5]), topo + Math.round(hb / 2), 'e chega no meio do card de destino');
// vazios e degenerados nao lancam
for (const x of [null, undefined, {}, { cards: null }, { cards: 'x' }, { cards: [null, 3] }]) {
  assert.ok(F.poFluxoCanvas(x).includes('fl-vazio'), 'canvas de fluxo sem cards: ' + JSON.stringify(x));
}
assert.equal(nNos(F.poFluxoCanvas({ cards: [null, { id: 'a', tipo: 'fim', titulo: 'A' }] })), 1, 'card nulo no meio e ignorado');
// o id nunca vira atributo cru
const cvx = F.poFluxoCanvas({ cards: [{ id: '"><img src=x>', tipo: 'texto', titulo: 'x', x: 1, y: 1, proximo: '"><img src=x>' }] });
assert.ok(!cvx.includes('<img'), 'id malicioso nao vira tag no canvas');

/* H1: a trava do atributo com aspa simples olha a SAIDA renderizada, nao a forma
   de escrever (aspas duplas, template literal, ...). Fixture com texto malicioso
   em tudo que a cliente escreve. */
const FX = { nome: XSS, card_inicial: XSS, cards: [
  { id: XSS, tipo: 'botoes', titulo: XSS, texto: XSS, x: 10, y: 10, opcoes: [{ id: XSS, rotulo: XSS, destino: XSS + 'b' }], proximo: XSS + 'b', fallback: XSS, sem_resposta: XSS + 'b' },
  { id: XSS + 'b', tipo: XSS, titulo: XSS, texto: XSS, x: 300, y: 10 }] };
const saidas = {
  card: F.poFluxoCard(FX.cards[0], { [XSS]: FX.cards[0], [XSS + 'b']: FX.cards[1] }, true),
  lista: F.poFluxoLista(FX),
  seletor: F.poFluxoSeletor([{ id: XSS, nome: XSS }], XSS),
  canvas: F.poFluxoCanvas(FX),
};
for (const [nome, s] of Object.entries(saidas)) {
  assert.ok(s.length > 50, nome + ' renderizou');
  assert.ok(!s.includes("='") && !s.includes("=\\'"), nome + ' nao emite atributo com aspa simples');
  assert.ok(!s.includes('<script'), nome + ' nao deixa <script> passar');
}

/* Quem escolhe lista x canvas e o CSS (D5), no ponto de chamada: a tela monta as
   duas vistas e o fluxo.css as alterna a 980px. JS nao le largura. */
const cssBruto = le('../painel/fluxo.css');
const css = cssBruto.replace(/\/\*[\s\S]*?\*\//g, '');   // regra virada em comentario nao conta
const render = pega('poFluxoRender');
assert.ok(render.includes('class="fl-vista fl-vista--lista">\' + poFluxoLista(f)'), 'o render embrulha a lista em .fl-vista--lista');
/* O canvas segue dentro de .fl-vista--canvas, agora com a barra do zoom e a
   area de rolagem no meio. A ORDEM importa: a barra fica FORA da .fl-rolagem,
   senao ela sairia da tela junto com o grafo ao rolar. */
assert.ok(render.includes('class="fl-vista fl-vista--canvas">\' + poFluxoZoomBarra('),
  'a vista do canvas abre com a barra do zoom');
assert.ok(render.includes('class="fl-rolagem">\' + poFluxoCanvas(f)'),
  'e o canvas vai dentro da area que rola');
assert.ok(render.indexOf('poFluxoZoomBarra(') < render.indexOf('fl-rolagem'),
  'a barra do zoom vem antes da area de rolagem, para nao rolar com o grafo');
// bloco do @media por contagem de chaves, para a regra valer DENTRO dele
const iMq = css.indexOf('@media (min-width:980px){');
assert.ok(iMq >= 0, 'existe o @media (min-width:980px)');
let prof = 0, fim = -1;
for (let i = css.indexOf('{', iMq); i < css.length; i++) {
  if (css[i] === '{') prof++;
  if (css[i] === '}' && --prof === 0) { fim = i; break; }
}
assert.ok(fim > 0, 'o @media fecha');
const dentro = css.slice(iMq, fim), fora = css.slice(0, iMq) + css.slice(fim);
assert.ok(/\.fl-vista--lista\{display:none\}/.test(dentro), 'a partir de 980px a lista some');
assert.ok(/\.fl-vista--canvas\{display:block/.test(dentro), 'e o canvas aparece');
assert.ok(/\.fl-no\{position:absolute\}/.test(dentro), 'o no do canvas e absoluto');
assert.ok(/\.fl-canvas\{position:relative[;}]/.test(dentro), 'e o canvas e o referencial dele');
/* ZOOM. O referencial do transform tem que ser o CANTO: com a origem no centro
   (o padrao do navegador), reduzir a escala deslocaria o fluxo para dentro e
   aumentar o jogaria para fora da area visivel, nos dois casos sem que
   ninguem tenha rolado nada. */
assert.ok(/\.fl-canvas\{[^}]*transform-origin:0 0/.test(dentro),
  'o canvas escala a partir do canto, nao do centro');
assert.ok(/\.fl-rolagem\{[^}]*overflow:auto/.test(dentro), 'quem rola e a .fl-rolagem');
assert.ok(!/\.fl-vista--canvas\{[^}]*overflow:auto/.test(dentro),
  'e NAO a vista: senao a barra do zoom rolaria junto com o grafo e sairia da tela');
assert.ok(/\.fl-palco\{position:relative\}/.test(dentro), 'o palco existe no canvas');
/* A barra do zoom e do canvas: no celular ela nao aparece. A ORDEM e o que
   decide, e foi um defeito de verdade: com o padrao declarado DEPOIS do
   @media, as duas regras tem a mesma especificidade e vence a ultima, entao a
   barra ficava display:none em qualquer largura -- com estes dois testes
   verdes, porque conferiam presenca e nunca ordem. So apareceu abrindo a
   tela. O mesmo vale para a propria vista do canvas. */
assert.ok(/\.fl-zoom\{display:none\}/.test(fora), 'no celular a barra do zoom esta escondida');
assert.ok(/\.fl-zoom\{display:flex/.test(dentro), 'e aparece junto com o canvas');
for (const sel of ['.fl-zoom', '.fl-vista--canvas']) {
  const iPadrao = css.indexOf(sel + '{display:none}');
  assert.ok(iPadrao >= 0 && iPadrao < iMq,
    'o padrao de ' + sel + ' vem ANTES do @media, senao vence a cascata e o canvas nunca aparece');
}
assert.ok(/\.fl-vista--canvas\{display:none\}/.test(fora), 'fora do @media o canvas esta escondido (celular)');
/* H1 (Task 7): a regex plana `([^{}]+)\{([^}]*)\}` NAO casa bloco aninhado: uma regra que esconde algo
   DENTRO de um @media passava verde. Este leitor conta chaves e desce nos at-rules, entao devolve
   as regras de verdade (seletor + corpo), aninhadas ou nao. */
function regrasTodas(t) {
  const out = [];
  let i = 0;
  while (i < t.length) {
    const a = t.indexOf('{', i);
    if (a < 0) break;
    const sel = t.slice(i, a).trim();
    let prof = 1, j = a + 1;
    while (j < t.length && prof > 0) { if (t[j] === '{') prof++; else if (t[j] === '}') prof--; j++; }
    const corpo = t.slice(a + 1, prof === 0 ? j - 1 : j);
    if (sel.startsWith('@') && corpo.includes('{')) out.push(...regrasTodas(corpo)); else out.push({ sel, corpo });
    i = j;
  }
  return out;
}
const regrasFora = regrasTodas(fora);
/* H2: CSS e case-insensitive (DISPLAY:NONE esconde igual) e esconder a lista tambem se faz com
   visibility:hidden ou pelo conteiner interno (.fl-lista). Fora do @media a lista tem que aparecer. */
const ESCONDE = /display\s*:\s*none|visibility\s*:\s*hidden/i;
const escondeNoCelular = regrasFora.filter(r => /fl-vista|fl-lista/i.test(r.sel) && !/^\.fl-vista--canvas$/.test(r.sel) && ESCONDE.test(r.corpo));
assert.deepEqual(escondeNoCelular, [], 'fora do @media (celular) nenhuma regra com seletor de .fl-vista (composto ou nao) esconde a lista');
assert.ok(regrasFora.some(r => r.sel === '.fl-vista--canvas' && /display\s*:\s*none/.test(r.corpo)), 'e o canvas segue escondido ali');
assert.ok(!/transition/.test(css) || !/prefers-reduced-motion/.test(css), 'sem regra de reduced-motion para animacao que nao existe');
assert.ok(/poFluxoCanvas\(/.test(src.replace(pega('poFluxoCanvas'), '')), 'a tela desenha pela poFluxoCanvas');
assert.ok(!/\.fl-no[^{]*\{[^}]*overflow/.test(css), 'o card do canvas nao corta o conteudo (as saidas so existem dentro dele)');
/* Nada de ler a TELA no JS: quem escolhe lista x canvas e o CSS (D5), e um JS
   que lesse largura de janela duplicaria essa decisao e erraria no celular.
   O ZOOM e outra coisa: para achar a escala que faz o grafo caber ele precisa
   MEDIR A PROPRIA AREA DE ROLAGEM, que o CSS ja dimensionou. Por isso
   clientWidth/clientHeight valem DENTRO de poFluxoZoomAplica, e so nela.
   (Comentario de fim de linha nao conta.) */
const semTudo = semComentario.split('\n').map(l => l.replace(/\s\/\/\s.*$/, '')).join('\n');
assert.ok(!/innerWidth|innerHeight|outerWidth|matchMedia|offsetWidth|scrollWidth|screen\.|getBoundingClientRect|ResizeObserver|visualViewport/.test(semTudo),
  'o fluxo.js nao le a tela nem o tamanho da janela');
const mAplica = semTudo.match(/function poFluxoZoomAplica\([\s\S]*?\n\}/);
assert.ok(mAplica, 'poFluxoZoomAplica existe no fonte');
assert.ok(/clientWidth/.test(mAplica[0]) && /clientHeight/.test(mAplica[0]),
  'poFluxoZoomAplica mede a area de rolagem (sem isso o "caber na tela" chutaria)');
assert.ok(!/clientWidth|clientHeight/.test(semTudo.replace(mAplica[0], '')),
  'e NINGUEM MAIS mede: medida de elemento fora do zoom volta a ser decisao de layout no JS');

/* H2: a propria guarda pega os jeitos de esconder a lista (provada contra CSS plantado) */
for (const ruim of ['.fl-vista--lista{DISPLAY:NONE}', '.fl-vista--lista{visibility:hidden}', '.fl-lista{display:none}', '.fl-lista{Display : None}']) {
  const rr = [...ruim.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(m => ({ sel: m[1].trim(), corpo: m[2] }));
  assert.equal(rr.filter(r => /fl-vista|fl-lista/i.test(r.sel) && !/^\.fl-vista--canvas$/.test(r.sel) && ESCONDE.test(r.corpo)).length, 1, 'a guarda de CSS pega: ' + ruim);
}

/* ====================== TASK 5: a gaveta do card ====================== */

for (const [t, n] of [['botoes', 1024], ['lista', 1024], ['pdf', 1024], ['texto', 4096], ['humano', 4096], ['fim', 4096]]) {
  assert.equal(F.poFluxoLimite(t), n, 'limite de ' + t);
}
for (const t of ['marca', 'ir_para_fluxo', 'inventado', null, undefined, 'toString', '__proto__']) {
  assert.equal(F.poFluxoLimite(t), null, 'tipo sem texto nao tem limite: ' + t);
}

/* pior caso: a expansao, nao o texto cru */
assert.equal(F.poFluxoPiorCaso('abc'), 3, 'texto sem variavel vale o proprio tamanho');
assert.equal(F.poFluxoPiorCaso('{roteiro}'), 60, '{roteiro} vale 60');
assert.equal(F.poFluxoPiorCaso('{nome}'), 0, '{nome} deixou de ser variavel: e removida no envio, vale 0');
assert.equal(F.poFluxoPiorCaso('{data}'), 40, '{data} vale 40');
assert.equal(F.poFluxoPiorCaso('oi, {roteiro} em {data}'), 4 + 60 + 4 + 40, 'mistura soma cada uma');
assert.equal(F.poFluxoPiorCaso('{data}{data}'), 80, 'repetida conta cada vez');
assert.equal(F.poFluxoPiorCaso('a {inventada} b'), 4, 'variavel desconhecida e removida no envio: vale 0');
assert.equal(F.poFluxoPiorCaso(null), 0);
assert.equal(F.poFluxoPiorCaso('ção ✈'), 5, 'conta caracteres, nao bytes');
assert.equal(F.poFluxoPiorCaso('\u{1F600}'), 1, 'caractere fora do plano basico conta 1');
const mil = 'a'.repeat(1000 - '{roteiro}'.length) + '{roteiro}';
assert.equal(mil.length, 1000, 'o texto cru tem 1000');
assert.equal(F.poFluxoPiorCaso(mil), 1051, 'mas pode chegar a 1051 depois da expansao');
assert.ok(F.poFluxoContador(mil, 1024).estoura, 'o contador ACENDE: 1000 cru com {roteiro} estoura 1024');
assert.ok(!F.poFluxoContador('a'.repeat(1000), 1024).estoura, 'sem variavel, 1000 cabe');
assert.ok(!F.poFluxoContador('a'.repeat(1024), 1024).estoura, 'exatamente o limite nao estoura');
assert.ok(F.poFluxoContador('a'.repeat(1025), 1024).estoura, 'um a mais estoura');

/* a gaveta usa o pior caso e o limite do TIPO */
const gTxt = F.poFluxoGaveta({ id: 'a', tipo: 'botoes', titulo: 'T', texto: mil, opcoes: [{ id: 'o1', rotulo: 'Sim' }] });
assert.ok(gTxt.includes('fl-cont--estouro'), 'gaveta de botoes com 1000 + {roteiro} abre com o aviso aceso');
assert.ok(gTxt.includes('1051 de 1024'), 'e mostra o pior caso contra o limite do tipo');
const gOk = F.poFluxoGaveta({ id: 'a', tipo: 'texto', titulo: 'T', texto: mil });
assert.ok(!gOk.includes('fl-cont--estouro') && gOk.includes('1051 de 4096'), 'o mesmo texto num card de texto (4096) nao acende');
assert.ok(F.poFluxoGaveta({ id: 'a', tipo: 'pdf', titulo: 'T', texto: mil }).includes('1051 de 1024'), 'legenda de pdf: 1024');
assert.ok(F.poFluxoGaveta({ id: 'a', tipo: 'lista', titulo: 'T', texto: mil }).includes('1051 de 1024'), 'lista: 1024');
assert.ok(gOk.includes('data-limite="4096"') && gTxt.includes('data-limite="1024"'), 'o limite viaja no textarea para o contador ao vivo');

/* lembrete so em card que ESPERA */
for (const t of ['texto', 'pdf', 'humano', 'fim']) {
  assert.ok(!F.poFluxoGaveta({ id: 'a', tipo: t, titulo: 'T', texto: 'x', lembrete_ativo: true }).includes('lembrete'), t + ' nao espera: sem lembrete na gaveta');
}
for (const t of ['botoes', 'lista']) {
  const gl = F.poFluxoGaveta({ id: 'a', tipo: t, titulo: 'T', texto: 'x', lembrete_ativo: true, lembrete_texto: 'Oi?', opcoes: [{ id: 'o', rotulo: 'A' }] });
  assert.ok(gl.includes('data-campo="lembrete_ativo" checked') && gl.includes('data-campo="lembrete_texto"'), t + ' espera: oferece lembrete');
  assert.ok(!F.poFluxoGaveta({ id: 'a', tipo: t, titulo: 'T', texto: 'x', lembrete_ativo: false, opcoes: [] }).includes('lembrete_ativo" checked'), t + ': desligado nao vem marcado');
}
for (const t of ['marca', 'ir_para_fluxo', 'xyz']) {
  assert.ok(!F.poFluxoEditavel({ id: 'a', tipo: t }), t + ' nao e editavel');
  assert.ok(!F.poFluxoCard({ id: 'a', tipo: t, titulo: 'T' }).includes('fl-card__editar'), t + ': sem botao de editar');
  assert.ok(!F.poFluxoGaveta({ id: 'a', tipo: t, titulo: 'T' }).includes('<textarea'), t + ': gaveta sem campo');
}
assert.ok(F.poFluxoCard({ id: 'a', tipo: 'texto', titulo: 'T' }).includes('fl-card__editar'), 'card de texto tem botao de editar');

/* 3 botoes no maximo */
assert.equal(F.poFluxoMaxOpcoes('botoes'), 3);
assert.equal(F.poFluxoMaxOpcoes('lista'), null);
const op = n => Array.from({ length: n }, (_, i) => ({ id: 'o' + i, rotulo: 'B' + i }));
assert.ok(F.poFluxoGaveta({ id: 'a', tipo: 'botoes', titulo: 'T', texto: 'x', opcoes: op(3) }).includes('3 de 3 botões'), 'mostra o limite de 3');
assert.ok(!F.poFluxoGaveta({ id: 'a', tipo: 'botoes', titulo: 'T', texto: 'x', opcoes: op(3) }).includes('Não dá para salvar'), '3 botoes passa');
assert.ok(F.poFluxoGaveta({ id: 'a', tipo: 'botoes', titulo: 'T', texto: 'x', opcoes: op(4) }).includes('Não dá para salvar'), '4 botoes avisa');
assert.equal(F.poFluxoBloqueio({ tipo: 'botoes', opcoes: op(3) }), '', '3 botoes salva');
assert.ok(F.poFluxoBloqueio({ tipo: 'botoes', opcoes: op(4) }).includes('no máximo 3'), '4 botoes BLOQUEIA o salvar');
assert.ok(F.poFluxoBloqueio({ tipo: 'botoes', opcoes: JSON.stringify(op(5)) }).includes('5 botões'), '5 vindo como texto JSON tambem');
assert.equal(F.poFluxoBloqueio({ tipo: 'lista', opcoes: op(8) }), '', 'lista nao tem esse teto');

/* a gaveta nunca emite campo de estrutura */
const gTudo = F.poFluxoGaveta({ id: 'a', tipo: 'botoes', titulo: 'T', texto: 'x', proximo: 'b', fallback: 'b', sem_resposta: 'b',
  opcoes: [{ id: 'sair', rotulo: 'Sim', destino: 'b' }] });
assert.ok(!/data-campo="(?!texto"|lembrete_ativo"|lembrete_texto"|rotulo")/.test(gTudo), 'so os 4 campos tem data-campo');
assert.ok(!gTudo.includes('value="sair"') && !gTudo.includes('value="b"'), 'identificacao de opcao e destino nao viram campo');

/* o patch: exatamente as 4 chaves, mesmo com lixo em v */
const lixo = { texto: ' Oi ', lembrete_ativo: true, lembrete_texto: ' L ', rotulos: [' Novo '],
  id: 'x', tipo: 'fim', proximo: 'z', fallback: 'z', sem_resposta: 'z', x: 9, y: 9, titulo: 'hack', config: {}, fluxo_id: 'q', ordem: 3 };
const cardP = { id: 'a', tipo: 'botoes', opcoes: [{ id: 'sair', rotulo: 'Velho', destino: 'b', descricao: 'd' }] };
const pt0 = F.poFluxoPatch(cardP, lixo);
assert.deepEqual(Object.keys(pt0).sort(), ['lembrete_ativo', 'lembrete_texto', 'opcoes', 'texto'], 'o patch tem EXATAMENTE as quatro chaves');
assert.equal(pt0.texto, 'Oi'); assert.equal(pt0.lembrete_ativo, true); assert.equal(pt0.lembrete_texto, 'L');
assert.deepEqual(pt0.opcoes, [{ id: 'sair', rotulo: 'Novo', destino: 'b', descricao: 'd' }], 'so o rotulo muda; id, destino e descricao passam intactos');
assert.equal(cardP.opcoes[0].rotulo, 'Velho', 'e o card original nao e mutado');
assert.deepEqual(Object.keys(F.poFluxoPatch(cardP, {})), [], 'sem campos oferecidos, patch vazio');
assert.deepEqual(Object.keys(F.poFluxoPatch(cardP, { texto: 'a' })), ['texto'], 'so o que veio');
assert.equal(F.poFluxoPatch(cardP, { texto: '   ' }).texto, null, 'texto vazio vira null');
assert.equal(F.poFluxoPatch(cardP, { lembrete_ativo: 'sim' }).lembrete_ativo, false, 'lembrete_ativo so vale true de verdade');
assert.deepEqual(Object.keys(F.poFluxoPatch(null, null)), []);
const tres3 = [{ id: 'a', rotulo: '1', destino: 'x' }, { id: 'b', rotulo: '2' }, { id: 'c', rotulo: '3' }];
assert.equal(F.poFluxoOpcoesComRotulos(tres3, ['A', 'B', 'C', 'D', 'E']).length, 3, 'rotulo a mais nao cria opcao');
assert.deepEqual(F.poFluxoOpcoesComRotulos(tres3, ['A']).map(o => o.rotulo), ['A', '2', '3'], 'rotulo a menos deixa o resto');
assert.deepEqual(F.poFluxoOpcoesComRotulos(tres3, ['A', 'B', 'C']).map(o => o.id), ['a', 'b', 'c'], 'os ids seguem na ordem');
assert.equal(F.poFluxoOpcoesComRotulos(JSON.stringify(tres3), ['A']).length, 3, 'opcoes como texto JSON');
assert.deepEqual(F.poFluxoOpcoesComRotulos(null, ['A']), [], 'null vira lista vazia');
assert.deepEqual(F.poFluxoQuem({ id: ' abc ' }), { id: 'abc' });
for (const c of [null, undefined, {}, { id: '' }, { id: '  ' }, { id: null }]) assert.throws(() => F.poFluxoQuem(c), /identificação/, 'sem id nao filtra: ' + JSON.stringify(c));

/* TRAVA DE FONTE: o que poFluxoSalva/poFluxoPatch escrevem. Comentario nao conta. */
const semCom = t => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const corpoSalva = semCom(pega('poFluxoSalva')), corpoPatch = semCom(pega('poFluxoPatch'));
const PROIBIDAS = /\b(id|tipo|proximo|fallback|sem_resposta|x|y)\b/;
assert.ok(!PROIBIDAS.test(corpoSalva), 'poFluxoSalva nao cita id, tipo, setas nem posicao: ' + (corpoSalva.match(PROIBIDAS) || [])[0]);
assert.ok(!PROIBIDAS.test(corpoPatch), 'poFluxoPatch tambem nao: ' + (corpoPatch.match(PROIBIDAS) || [])[0]);
/* `config` entrou na Tarefa 7 (os atalhos moram nele) e a lista segue FECHADA.
   O que a protege nao e o tamanho: e o PROIBIDAS acima, que mantem fora id,
   tipo, as setas e a posicao - as colunas que, escritas por engano, mudariam
   a ESTRUTURA do grafo a partir de uma gaveta que so devia editar texto. E o
   `config` e MESCLADO dentro da funcao, nunca substituido. */
assert.deepEqual([...corpoPatch.matchAll(/patch\.(\w+)\s*=/g)].map(m => m[1]).sort(), ['config', 'lembrete_ativo', 'lembrete_texto', 'opcoes', 'texto'],
  'poFluxoPatch atribui exatamente essas cinco chaves');
assert.ok(/Object\.assign\(\{\}, base,/.test(corpoPatch),
  'e o config e mesclado sobre o que ja estava la, nunca substituido');
assert.ok(/\.from\('po_wa_cards'\)\.update\(patch\)\.match\(poFluxoQuem\(card\)\)\.select\(\)/.test(corpoSalva),
  'o PATCH grava SO o patch, na linha de poFluxoQuem(card), e confere a linha devolvida');
assert.ok(/poFluxoPatch\(card, v\)/.test(corpoSalva) && /poFluxoBloqueio\(poFluxoCardFinal\(card, v\)\)/.test(corpoSalva), 'e passa pelo bloqueio (do card COMO FICARA, sem as opcoes removidas) e pelo patch');
assert.ok(/if \(bloqueio\) throw new Error\(bloqueio\);/.test(corpoSalva), 'e o bloqueio (mais de 3 botoes) INTERROMPE o salvar');
assert.ok(/!r\.data \|\| !r\.data\.length/.test(corpoSalva), 'RLS que nega (zero linhas) vira erro, nao "salvo"');
assert.ok(!/\.(insert|upsert|delete)\(/.test(semComentario), 'o fluxo.js nunca insere, apaga nem faz upsert');
/* Dois updates, e so estes dois (08/12/2026): o do card (acima) e o da
   apresentacao do roteiro, que grava UMA coluna e nada mais do roteiro. */
assert.equal(conta(semComentario, '.update('), 2, 'so dois updates em todo o fluxo.js');
assert.equal(conta(semComentario, ".from('po_roteiros').update({ wa_apresentacao: "), 1,
  'o segundo grava so a wa_apresentacao do roteiro (nunca preco, data, ativo...)');
assert.ok(/\.from\('po_roteiros'\)\.update\(\{ wa_apresentacao: v === '' \? null : v \}\)\.eq\('id', r\.id\)/.test(semComentario),
  'objeto com a chave unica, na linha do roteiro aberto');

/* o aviso de variavel desconhecida vem do ENDPOINT */
assert.ok(/poFluxoPost\('conferir', \{ fluxo_id: f\.id \}\)/.test(semComentario), 'depois de salvar, confere pelo endpoint (modo=conferir)');
assert.ok(/poFluxoProblemas\(j\.problemas, id\)/.test(semComentario), 'e mostra os problemas que ELE devolveu');
assert.ok(!/vari[aá]vel desconhecida/i.test(semComentario), 'a tela nao escreve o proprio aviso de variavel desconhecida');
const prob = F.poFluxoProblemas([{ regra: 6, card: 'a', texto: XSS, bloqueia: true }, { regra: 2, card: 'b', texto: 'x', bloqueia: false }, null], 'a');
assert.ok(prob.includes(ESCAPADO) && !prob.includes('<script'), 'o texto do problema sai escapado');
assert.ok(prob.includes('fl-problema--bloqueia') && prob.includes('E mais 1 aviso em outro card'), 'so os do card; o resto vira contagem');
assert.ok(F.poFluxoProblemas([], 'a').includes('sem problemas'), 'fluxo limpo diz que esta limpo');

/* A ARMADILHA DO data-card DUPLICADO: o card sai na lista E no canvas. */
const dup = F.poFluxoLista({ cards: [{ id: 'a', tipo: 'texto', titulo: 'A' }] }) + F.poFluxoCanvas({ cards: [{ id: 'a', tipo: 'texto', titulo: 'A' }] });
assert.equal(conta(dup, 'data-card="a"'), 2, 'o data-card sai DUAS vezes (lista e canvas)');
const clique = semComentario.match(/function poFluxoClique[\s\S]*?\n\}/)[0];
assert.ok(/ev\.target\.closest\('\[data-card\]'\)/.test(clique), 'o clique acha o card pelo no clicado (closest), que e o da vista visivel');
assert.ok(!/querySelector\('\[data-card/.test(semComentario), 'ninguem acha o card por querySelector (pegaria a vista escondida)');
assert.ok(/querySelectorAll\('\[data-card\]'\)/.test(semComentario) && /getAttribute\('data-card'\) === String\(id\)/.test(semComentario),
  'marcar o card aberto trata as DUAS ocorrencias');
assert.ok(/box\.onclick = poFluxoClique/.test(semComentario), 'o clique e ligado no contentor');
assert.ok(/id="fl-gaveta" class="fl-gaveta" hidden/.test(semComentario), 'a gaveta nasce escondida');
assert.ok(/!poFluxoEditavel\(card\)\) return;/.test(semComentario), 'card sem texto nao abre gaveta');

/* escape: todo ponto de saida novo */
const gx = F.poFluxoGaveta({ id: XSS, tipo: 'botoes', titulo: XSS, texto: XSS, lembrete_ativo: true, lembrete_texto: XSS,
  opcoes: [{ id: XSS, rotulo: XSS, destino: XSS }] });
assert.ok(!gx.includes('<script') && !gx.includes('"aspas"'), 'gaveta nao deixa <script> nem aspa crua');
assert.equal(conta(gx, ESCAPADO), 4, 'titulo, texto, lembrete e rotulo saem escapados: ' + conta(gx, ESCAPADO));
assert.ok(!gx.includes("='"), 'gaveta nao emite atributo com aspa simples');
assert.ok(!F.poFluxoCard({ id: XSS, tipo: 'texto', titulo: XSS, texto: XSS }).includes("='"), 'card com botao de editar tambem');

/* ====================== RODADA DE CORRECAO 1 ====================== */

/* (1) As chaves EFETIVAS que o poFluxoSalva manda ao banco. O fonte INTEIRO roda com um
   `sb` duble (sem rede): qualquer auxiliar que enriqueca o patch (poFluxoCarimba...) entra
   no caminho e aparece aqui. Lista de palavras no corpo nao enxerga isso. */
async function salvaCom(card, v, resposta = { data: [{}], error: null }) {
  const reg = { tabela: null, enviado: null, filtro: null };
  const sb = { from: t => { reg.tabela = t; return { update: p => { reg.enviado = p; return { match: m => { reg.filtro = m; return { select: () => Promise.resolve(resposta) }; } }; } }; } };
  const salva = new Function('sb', 'esc', src + '; return poFluxoSalva;')(sb, s => s);
  await salva(card, v);
  return reg;
}
const QUATRO = ['lembrete_ativo', 'lembrete_texto', 'opcoes', 'texto'];
const regLixo = await salvaCom(cardP, lixo);
assert.deepEqual(Object.keys(regLixo.enviado).sort(), QUATRO, 'o que VAI AO BANCO tem exatamente as quatro chaves, mesmo com lixo em v');
assert.equal(regLixo.tabela, 'po_wa_cards');
assert.deepEqual(regLixo.filtro, { id: 'a' }, 'e o filtro e o id do card');
assert.deepEqual(Object.keys((await salvaCom(cardP, { texto: 'x' })).enviado), ['texto'], 'so o que a gaveta ofereceu');
for (const ruim of [{ ...cardP, opcoes: op(4) }]) await assert.rejects(() => salvaCom(ruim, { texto: 'x' }), /no máximo 3/, '4 botoes nao chega ao banco');
await assert.rejects(() => salvaCom({ tipo: 'texto' }, { texto: 'x' }), /identificação/, 'sem id nao chega ao banco');
/* COMPORTAMENTO da guarda: a RLS que nega nao da erro, so afeta zero linhas. Se isto virar
   "salvo", a cliente edita, le "salvo" e o robo segue mandando o texto ANTIGO a cliente real. */
await assert.rejects(() => salvaCom(cardP, { texto: 'x' }, { data: [], error: null }), /não gravou nada/, 'zero linhas (data: []) e erro, nao "salvo"');
await assert.rejects(() => salvaCom(cardP, { texto: 'x' }, { data: null, error: null }), /não gravou nada/, 'data: null tambem');
await assert.rejects(() => salvaCom(cardP, { texto: 'x' }, { data: [{}], error: { message: 'boom' } }), /Erro ao salvar: boom/, 'r.error vence, mesmo com linha devolvida, e traz o motivo');
await assert.rejects(() => salvaCom(cardP, { texto: 'x' }, { data: null, error: { message: 'boom' } }), /Erro ao salvar: boom/, 'r.error sem dados traz o motivo (nao a mensagem de zero linhas)');
assert.ok((await salvaCom(cardP, { texto: 'x' }, { data: [{}, {}], error: null })).enviado, 'resposta com linha passa');

/* (2) Lixo no opcoes nao desalinha rotulo e opcao */
const suja = ['lixo', { id: 'o1', rotulo: 'A', destino: 'dA' }, null, { id: 'o2', rotulo: 'B', destino: 'dB' }];
const gSuja = F.poFluxoGaveta({ id: 'a', tipo: 'botoes', titulo: 'T', texto: 'x', opcoes: suja });
assert.deepEqual([...gSuja.matchAll(/data-campo="rotulo" value="([^"]*)"/g)].map(m => m[1]), ['A', 'B'], 'a gaveta desenha as duas validas');
const ptSuja = F.poFluxoPatch({ opcoes: suja }, { rotulos: ['A2', 'B2'] }).opcoes;
assert.equal(ptSuja.length, 4, 'a lista crua segue com 4 entradas');
assert.equal(ptSuja[1].rotulo, 'A2', 'o1 recebe A2'); assert.equal(ptSuja[3].rotulo, 'B2', 'o2 recebe B2');
assert.equal(ptSuja[0], 'lixo'); assert.equal(ptSuja[2], null);
assert.deepEqual([ptSuja[1].id, ptSuja[1].destino, ptSuja[3].id, ptSuja[3].destino], ['o1', 'dA', 'o2', 'dB'], 'id e destino intactos');

/* (3) o botao de editar entra na altura do no */
const hDe = c => alt(F.poFluxoCanvas({ cards: [Object.assign({ id: 'a', titulo: 'T', texto: 'x'.repeat(130), x: 0, y: 0 }, c)] }));
assert.equal(hDe({ tipo: 'texto' }) - hDe({ tipo: 'marca' }), 44, 'card com botao de editar ganha 44px sobre o mesmo card sem botao');

/* (4) CSS da gaveta */
const regrasCss = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(m => ({ sel: m[1].trim(), corpo: m[2] }));
const rg = sel => regrasCss.filter(r => r.sel === sel);
assert.ok(rg('.fl-gaveta').length === 1, 'existe a regra .fl-gaveta');
assert.ok(!ESCONDE.test(rg('.fl-gaveta')[0].corpo), '.fl-gaveta nao se esconde sozinha (so pelo [hidden])');
assert.ok(/position\s*:\s*fixed/i.test(rg('.fl-gaveta')[0].corpo) && /display\s*:\s*flex/i.test(rg('.fl-gaveta')[0].corpo), 'a gaveta e fixa e em flex');
assert.ok(rg('.fl-gaveta[hidden]').length === 1 && /display\s*:\s*none/i.test(rg('.fl-gaveta[hidden]')[0].corpo), '.fl-gaveta[hidden] esconde');
assert.ok(regrasCss.every(r => !/fl-gaveta/.test(r.sel) || r.sel === '.fl-gaveta[hidden]' || r.sel.startsWith('.fl-gaveta__') || r.sel === '.fl-gaveta' || !/display\s*:/i.test(r.corpo)),
  'nenhuma outra regra da gaveta mexe em display (o [hidden] fica de pe)');
const cor = sel => ((rg(sel)[0] || { corpo: '' }).corpo.match(/(?:^|;)\s*color\s*:\s*([^;]+)/i) || [])[1];
assert.ok(cor('.fl-cont') && cor('.fl-cont--estouro') && cor('.fl-cont') !== cor('.fl-cont--estouro'), 'o aviso de estouro tem cor diferente do contador comum');
assert.ok(/width\s*:\s*100%/.test((rg('.fl-campo')[0] || { corpo: '' }).corpo), 'o campo ocupa a largura da gaveta');

/* (5) espelho PHP <-> JS dos limites */
const php = le('../lib/wa-fluxo.php');
const lim = Object.fromEntries([...php.match(/const WA_FLUXO_LIMITE\s*=\s*\[([\s\S]*?)\];/)[1].matchAll(/'(\w+)'\s*=>\s*(\d+)/g)].map(m => [m[1], Number(m[2])]));
assert.ok(Object.keys(lim).length >= 6, 'WA_FLUXO_LIMITE lido do PHP');
for (const [t, n] of Object.entries(lim)) assert.equal(F.poFluxoLimite(t), n, 'limite de ' + t + ' igual ao do PHP');
for (const t of F.poFluxoTipos ? ['marca', 'ir_para_fluxo'] : []) assert.ok(!(t in lim) && F.poFluxoLimite(t) === null, t + ' sem limite nos dois lados');
const vmax = Object.fromEntries([...php.match(/const WA_FLUXO_VAR_MAX\s*=\s*\[([^\]]*)\]/)[1].matchAll(/'(\w+)'\s*=>\s*(\d+)/g)].map(m => [m[1], Number(m[2])]));
assert.deepEqual(Object.keys(vmax).sort(), ['apresentacao', 'data', 'datas', 'destino', 'roteiro'], 'as cinco variaveis do PHP');
for (const [k, n] of Object.entries(vmax)) assert.equal(F.poFluxoPiorCaso('{' + k + '}'), n, '{' + k + '} vale o mesmo no PHP e no JS');
const limLemb = Number(php.match(/wa_fluxo_tam_pior_caso\(\$c\['lembrete_texto'\]\)\) > (\d+)/)[1]);
assert.ok(F.poFluxoGaveta({ id: 'a', tipo: 'botoes', titulo: 'T', texto: 'x', opcoes: op(1) }).includes('data-campo="lembrete_texto" data-limite="' + limLemb + '"'),
  'o limite do lembrete na gaveta e o do PHP (' + limLemb + ')');
const maxBot = Number(php.match(/\$c\['tipo'\] === 'botoes' && count\(\$c\['opcoes'\]\) > (\d+)/)[1]);
assert.equal(F.poFluxoMaxOpcoes('botoes'), maxBot, 'o maximo de botoes e o do PHP');

/* (6) o contador ao vivo, no ponto de chamada */
assert.ok(/g\.querySelectorAll\('textarea\[data-limite\]'\)\.forEach\(function \(ta\) \{/.test(semComentario), 'o contador percorre todo textarea com limite');
assert.ok(/ta\.addEventListener\('input'/.test(semComentario), 'cada textarea ouve a digitacao');
assert.ok(/poFluxoContador\(ta\.value, Number\(ta\.getAttribute\('data-limite'\)\)\)/.test(semComentario), 'e recalcula o pior caso com o limite do PROPRIO campo');
assert.ok(/classList\.toggle\('fl-cont--estouro', ct\.estoura\)/.test(semComentario) && /el\.textContent = ct\.texto/.test(semComentario), 'e atualiza texto e aviso');

/* (7) variavel: so na lista unica poFluxoVariaveis. Fora disso, nenhum nome de
   variavel no fonte.

   DUAS EXCECOES, e elas nao sao variaveis: `poAtalhoTipos` e `poAtalhoRotulo`
   guardam os TIPOS DE ATALHO, que por acidente dividem as palavras "roteiro" e
   "destino" com duas variaveis de texto. Sao listas de outra coisa, cada uma
   amarrada ao seu proprio espelho no PHP (WA_ATALHO_TIPOS), e a trava que vale
   para elas e aquela. Sem recorta-las aqui, a unica saida seria renomear os
   tipos no servidor para agradar um regex do teste. */
const fora7 = semComentario
  .replace(pega('poFluxoVariaveis'), '')
  .replace(pega('poAtalhoTipos'), '')
  .replace(pega('poAtalhoRotulo'), '');
assert.ok(!/\{(nome|roteiro|data|destino)\}/.test(fora7), 'nenhum {variavel} escrito a mao fora da lista unica');
assert.ok(!/['"](nome|roteiro|data|destino)['"]/.test(fora7), 'nenhuma lista propria de variaveis conhecidas');
assert.ok(!/\b(nome|roteiro|destino)\s*:\s*\d/.test(fora7), 'nenhuma tabela propria de tamanhos de variavel');

/* (9) a leitura do DOM, no ponto de chamada: TODOS os rotulos, e so o que foi desenhado */
const leGaveta = new Function(src + '; return poFluxoLeGaveta;')();
const campo = (v, extra) => Object.assign({ value: v }, extra);
const mk = (mapa, todos) => ({ querySelector: s => mapa[s] || null, querySelectorAll: s => todos[s] || [] });
const lido = leGaveta(mk({ '[data-campo="texto"]': campo('T'), '[data-campo="lembrete_ativo"]': campo('', { checked: true }), '[data-campo="lembrete_texto"]': campo('L') },
  { '[data-campo="rotulo"]': [campo('A'), campo('B'), campo('C')] }));
assert.deepEqual(lido, { texto: 'T', lembrete_ativo: true, lembrete_texto: 'L', rotulos: ['A', 'B', 'C'] }, 'le os 3 rotulos e os demais campos');
assert.deepEqual(leGaveta(mk({}, {})), {}, 'campo que nao foi desenhado nao entra');

/* ====================== TASK 6: publicar, ligar e a lista de problemas ====================== */

const PB = (regra, card, texto, bloqueia) => ({ regra, card, texto, bloqueia });
const LIMPO = { conferido: true, problemas: [], editadoDesde: false };

/* ---- poFluxoPodePublicar: funcao pura, e ela decide o botao ---- */
assert.equal(F.poFluxoPodePublicar(LIMPO), true, 'conferido, limpo e sem edicao: pode');
assert.equal(F.poFluxoPodePublicar({ conferido: false, problemas: [], editadoDesde: false }), false, 'sem conferencia: nao pode');
assert.equal(F.poFluxoPodePublicar({ conferido: true, problemas: [], editadoDesde: true }), false, 'editou depois de conferir: nao pode');
assert.equal(F.poFluxoPodePublicar({ conferido: true, problemas: [PB(1, 'a', 'x', true)], editadoDesde: false }), false, 'problema que bloqueia: nao pode');
assert.equal(F.poFluxoPodePublicar({ conferido: true, problemas: [PB(15, 'a', 'x', false), PB(16, null, 'y', false)], editadoDesde: false }), true,
  'so aviso (bloqueia:false) NAO impede publicar');
assert.equal(F.poFluxoPodePublicar({ conferido: true, problemas: [PB(16, null, 'y', false), PB(2, 'a', 'z', true)], editadoDesde: false }), false, 'um bloqueio no meio de avisos impede');
assert.equal(F.poFluxoPodePublicar({ conferido: true, problemas: [PB(0, null, 'banco fora', false)], editadoDesde: false }), false, 'regra 0 (sistema) nunca libera');
for (const e of [null, undefined, {}, 'x', 7, [], { conferido: true }, { conferido: true, problemas: null, editadoDesde: false },
  { conferido: true, problemas: 'x', editadoDesde: false }, { conferido: 'true', problemas: [], editadoDesde: false }]) {
  assert.equal(F.poFluxoPodePublicar(e), false, 'estado degenerado nao libera: ' + JSON.stringify(e));
}
assert.equal(F.poFluxoPodePublicar({ conferido: true, problemas: [null, 3, PB(16, null, 'y', false)], editadoDesde: false }), true, 'lixo na lista e ignorado');

/* ---- poFluxoOrdemLigar: a espera ANTES da triagem ---- */
const fxs = (ativoEspera, ativoTriagem) => [{ id: 't', nome: 'Boas-vindas e triagem', ativo: !!ativoTriagem }, { id: 'e', nome: 'Lista de espera', ativo: !!ativoEspera }];
const ordem = F.poFluxoOrdemLigar(fxs(false, false));
assert.ok(ordem.includes('Lista de espera') && ordem.includes('Boas-vindas e triagem'), 'a frase cita os dois fluxos');
assert.ok(ordem.indexOf('Lista de espera') < ordem.indexOf('Boas-vindas e triagem'), 'e manda a espera ANTES');
assert.ok(F.poFluxoOrdemLigar(fxs(false, true)).includes('Lista de espera'), 'espera desligada: fala, mesmo com a triagem ligada');
assert.equal(F.poFluxoOrdemLigar(fxs(true, false)), '', 'espera ja ligada: cala');
assert.equal(F.poFluxoOrdemLigar(fxs(true, true)), '', 'os dois ligados: cala');
for (const x of [null, undefined, [], 'x', [null], [{ nome: 'Outro', ativo: false }]]) assert.equal(F.poFluxoOrdemLigar(x), '', 'sem a espera na lista, cala: ' + JSON.stringify(x));
assert.ok(F.poFluxoOrdemLigar([{ nome: 'Lista de espera', ativo: false }]) !== '', 'a espera sozinha, desligada, ja basta');

/* ---- regra 15 some quando a MESMA lista traz a regra 3 do mesmo card ---- */
const orfao = [PB(3, 'a', 'o card "a" nao e alcancado', true), PB(15, 'a', 'card a solto', false), PB(15, 'b', 'card b solto', false), PB(15, null, 'sem card', false)];
const semRep = F.poFluxoSemRepetido(orfao);
assert.deepEqual(semRep.map(p => p.regra + ':' + p.card), ['3:a', '15:b', '15:null'], '15 do card com 3 some; o 15 de outro card e o sem card ficam');
assert.equal(F.poFluxoSemRepetido([PB(15, 'a', 'x', false)]).length, 1, '15 sozinho continua (nao ha 3 para repetir)');
assert.equal(F.poFluxoSemRepetido([PB(3, 'a', 'x', true), PB(15, 'a', 'y', false), PB(15, 'a', 'z', false)]).length, 1, 'os dois 15 do card somem');
assert.equal(F.poFluxoSemRepetido([PB(3, 1, 'x', true), PB(15, '1', 'y', false)]).length, 1, 'id numero x texto: mesmo card');
assert.equal(F.poFluxoSemRepetido([PB(3, null, 'x', true), PB(15, null, 'y', false)]).length, 2, 'card nulo nao e "o mesmo card"');
assert.equal(F.poFluxoSemRepetido([PB(2, 'a', 'x', true), PB(15, 'a', 'y', false)]).length, 2, 'so a regra 3 esconde o 15');
assert.deepEqual(F.poFluxoSemRepetido(null), []);
const htmlOrf = F.poFluxoPainelProblemas(orfao, []);
assert.ok(htmlOrf.includes('nao e alcancado') && !htmlOrf.includes('card a solto'), 'a lista do painel: o card orfao aparece UMA vez');
assert.ok(htmlOrf.includes('card b solto'), 'e o aviso de outro card segue');
const gOrf = F.poFluxoProblemas(orfao, 'a');
assert.ok(gOrf.includes('nao e alcancado') && !gOrf.includes('card a solto'), 'na gaveta tambem: sem a linha repetida');

/* ---- a lista do painel: bloqueios x avisos, escapada, com atalho para o card ---- */
const cardsP = [{ id: 'a', tipo: 'texto', titulo: 'A' }, { id: 'm', tipo: 'marca', titulo: 'M' }, { id: XSS, tipo: 'texto', titulo: 'X' }];
const lp = F.poFluxoPainelProblemas([PB(6, 'a', XSS, true), PB(16, null, 'sem fim', false), PB(2, 'm', 'marca ruim', true), PB(15, XSS, XSS, false)], cardsP);
assert.equal(conta(lp, 'fl-problema--bloqueia'), 2, 'dois bloqueios marcados');
assert.ok(lp.includes('Impede de publicar') && lp.includes('Avisos'), 'bloqueios e avisos em blocos separados');
assert.ok(lp.indexOf('Impede de publicar') < lp.indexOf('sem fim'), 'bloqueios primeiro');
assert.ok(lp.includes('data-abrir="a"'), 'card editavel ganha o atalho para abrir');
assert.ok(!lp.includes('data-abrir="m"'), 'card que a gaveta nao edita nao ganha atalho morto');
assert.ok(!/data-abrir="null"|data-abrir=""/.test(lp), 'problema do fluxo (card nulo) nao tem atalho');
assert.ok(lp.includes('data-abrir="' + ESCAPADO.slice(0, 20)), 'o id do atalho sai escapado');
assert.ok(!lp.includes('<script') && !lp.includes("='"), 'a lista do painel nao deixa <script> nem aspa simples');
assert.ok(conta(lp, ESCAPADO) >= 2, 'texto do problema escapado');
assert.ok(F.poFluxoPainelProblemas([], []).includes('sem problemas'), 'lista vazia: sem problemas');
assert.ok(F.poFluxoPainelProblemas(null, null).includes('sem problemas'), 'e entrada degenerada nao lanca');
const soAviso = F.poFluxoPainelProblemas([PB(16, null, 'aviso', false)], []);
assert.ok(!soAviso.includes('fl-problema--bloqueia') && !soAviso.includes('Impede de publicar'), 'so aviso: nada de bloqueio na tela');

/* regra 0 = falha de INFRAESTRUTURA, nao defeito do fluxo dela */
const r0 = F.poFluxoPainelProblemas([PB(0, null, 'O fluxo não existe ou o banco está fora.', true)], []);
assert.ok(r0.includes('fl-sistema'), 'regra 0 ganha moldura de sistema');
assert.ok(!r0.includes('fl-problema--bloqueia') && !r0.includes('Impede de publicar'), 'e NAO vira "problema do seu fluxo"');
assert.ok(/não é um defeito do seu fluxo/.test(r0), 'e a tela diz que nao e o fluxo dela');
assert.ok(F.poFluxoPainelProblemas([PB(0, null, XSS, true)], []).includes(ESCAPADO), 'o detalhe do sistema sai escapado');
assert.ok(F.poFluxoResultado('publicar', { http: 200, j: { ok: true, versao: XSS, problemas: [] } }, []).includes(ESCAPADO), 'a versao do 200 sai escapada');
assert.ok(F.poFluxoResultado('ligar', { http: 400, j: { ok: false, error: XSS } }, []).includes(ESCAPADO), 'o erro generico do ligar sai escapado');
assert.ok(F.poFluxoEstado({ ...{ id: 'f', nome: 'N', ativo: true, versao_atual: 'v', publicado_igual: false }, versao_numero: XSS }).includes(ESCAPADO), 'a versao do estado sai escapada');
assert.ok(F.poFluxoPainelProblemas([PB(0, null, 'infra', true), PB(2, 'a', 'real', true)], cardsP).includes('fl-sistema'),
  'regra 0 junto de outros: ainda e falha de sistema (nao ha como confiar na lista)');

/* problema de nivel de FLUXO (card nulo) tem lugar proprio, nao e "aviso em outro card" */
const nivel = F.poFluxoProblemas([PB(7, null, 'porta repetida', true), PB(16, null, 'sem fim', false)], 'a');
assert.ok(nivel.includes('porta repetida') && nivel.includes('sem fim'), 'os problemas do fluxo aparecem na gaveta');
assert.ok(!/em outros? cards?/.test(nivel), 'e NAO como "aviso em outro card"');
assert.ok(nivel.includes('fl-problemas--fluxo'), 'num bloco proprio');
const misto = F.poFluxoProblemas([PB(7, null, 'porta repetida', true), PB(2, 'b', 'x', false), PB(2, 'c', 'y', false)], 'a');
assert.ok(misto.includes('E mais 2 avisos em outros cards') && misto.includes('porta repetida'), 'o card nulo nao entra na contagem de outros cards');
assert.ok(F.poFluxoProblemas([PB(7, null, XSS, true)], 'a').includes(ESCAPADO), 'o bloco do fluxo escapa');

/* "aviso" NAO pode nomear o que impede de publicar. Aconteceu de verdade em
   04/11/2026: ao salvar a mensagem de boas-vindas, o rodape da gaveta disse
   "E mais 1 aviso em outro card deste fluxo" para um BLOQUEIO da regra 11 (o
   card de salto apontando para um fluxo desligado). A cliente le "aviso",
   segue em frente e so descobre no Publicar que o fluxo nao sai. */
const bloqOutro = F.poFluxoProblemas([PB(11, 'b', 'salto para fluxo desligado', true)], 'a');
assert.ok(/impede de publicar/i.test(bloqOutro), 'bloqueio em outro card diz que IMPEDE de publicar: ' + bloqOutro);
assert.ok(/1 problema/.test(bloqOutro), 'e e contado como problema, nao como aviso: ' + bloqOutro);
/* So o TEXTO que ela le: a classe CSS chama-se fl-aviso, e nao e ela que esta
   em julgamento aqui. */
const soTexto = function (h) { return String(h).replace(/<[^>]*>/g, ' '); };
assert.ok(!/\baviso[s]?\b/i.test(soTexto(bloqOutro)), 'e a palavra "aviso" nao aparece no texto: ' + bloqOutro);

const doisBloq = F.poFluxoProblemas([PB(11, 'b', 'x', true), PB(2, 'c', 'y', true)], 'a');
assert.ok(/2 problemas que impedem de publicar/.test(doisBloq), 'plural concorda: ' + doisBloq);

const soAvisoOutro = F.poFluxoProblemas([PB(15, 'b', 'orfao', false)], 'a');
assert.ok(/1 aviso em outro card/.test(soAvisoOutro), 'aviso de verdade segue sendo aviso: ' + soAvisoOutro);
assert.ok(!/impede de publicar/i.test(soAvisoOutro), 'e nao vira bloqueio: ' + soAvisoOutro);

/* Os dois tipos juntos: as duas frases, e a que impede vem primeiro. */
const ambos = F.poFluxoProblemas([PB(15, 'c', 'y', false), PB(11, 'b', 'x', true)], 'a');
assert.ok(/1 problema que impede de publicar/.test(ambos), 'conta os bloqueios: ' + ambos);
assert.ok(/1 aviso em outro card/.test(ambos), 'e conta os avisos a parte: ' + ambos);
assert.ok(ambos.indexOf('impede de publicar') < ambos.indexOf('1 aviso'),
  'o que impede de publicar vem antes do aviso: ' + ambos);

/* O bloqueio DO CARD ABERTO continua na lista de cima, nao na contagem. */
const meuBloq = F.poFluxoProblemas([PB(11, 'a', 'no meu card', true)], 'a');
assert.ok(meuBloq.includes('no meu card') && !/E mais/.test(meuBloq), 'problema do proprio card nao vira contagem: ' + meuBloq);

/* a gaveta liga ao Publicar: estouro avisa que o fluxo nao publica assim */
assert.ok(F.poFluxoContador('a'.repeat(1025), 1024).texto.includes('não pode ser publicado'), 'estouro: diz que o fluxo nao pode ser publicado assim');
assert.ok(!F.poFluxoContador('abc', 1024).texto.includes('publicado'), 'e so quando estoura');

/* ---- poFluxoCardCulpado: qual gaveta abrir quando o Publicar recusa ---- */
assert.equal(F.poFluxoCardCulpado([PB(16, null, 'x', false), PB(6, 'a', 'x', true)], cardsP), 'a', 'o primeiro bloqueio de card editavel');
assert.equal(F.poFluxoCardCulpado([PB(15, 'a', 'x', false)], cardsP), '', 'aviso nao e culpado');
assert.equal(F.poFluxoCardCulpado([PB(2, 'm', 'x', true), PB(6, 'a', 'x', true)], cardsP), 'a', 'pula o card que a gaveta nao edita');
assert.equal(F.poFluxoCardCulpado([PB(2, 'm', 'x', true)], cardsP), '', 'so card nao editavel: nada a abrir');
assert.equal(F.poFluxoCardCulpado([PB(6, 'sumiu', 'x', true)], cardsP), '', 'card que nao existe: nada a abrir');
assert.equal(F.poFluxoCardCulpado([PB(0, 'a', 'x', true)], cardsP), '', 'regra 0 nao aponta card nenhum');
assert.equal(F.poFluxoCardCulpado(null, null), '');

/* ---- poFluxoEstado: "tem edicao nao publicada" e o que esta no ar ---- */
const base6 = { id: 'f1', nome: 'Boas-vindas', ativo: false, versao_atual: 'v1', versao_numero: 3, publicado_igual: true };
const eOk = F.poFluxoEstado(base6);
assert.ok(eOk.includes('Desligado') && eOk.includes('sem edição pendente') && eOk.includes('versão 3'), 'publicado e igual');
const eEd = F.poFluxoEstado({ ...base6, publicado_igual: false });
assert.ok(eEd.includes('Tem edição não publicada'), 'publicado_igual:false = tem edicao nao publicada');
assert.ok(!eEd.includes('versão anterior'), 'desligado: nada no ar, entao nao fala do que esta no ar');
const eLig = F.poFluxoEstado({ ...base6, ativo: true, publicado_igual: false });
assert.ok(eLig.includes('Ligado') && eLig.includes('Tem edição não publicada') && /o que está no ar é a versão anterior/i.test(eLig),
  'LIGADO com edicao: avisa que o que esta no ar e a versao anterior');
assert.ok(!F.poFluxoEstado({ ...base6, ativo: true }).includes('versão anterior'), 'ligado e igual: sem esse aviso');
assert.ok(F.poFluxoEstado({ ...base6, versao_atual: null, versao_numero: null, publicado_igual: false }).includes('Nunca foi publicado'), 'nunca publicado');
assert.ok(F.poFluxoEstado({ ...base6, publicado_igual: null }).includes('Não consegui confirmar'), 'estado desconhecido nao finge que esta tudo igual');
assert.ok(!F.poFluxoEstado({ ...base6, publicado_igual: undefined }).includes('sem edição pendente'), 'e ausente tambem nao');
assert.equal(F.poFluxoEstado(null), '');
assert.ok(F.poFluxoEstado({ ...base6, nome: XSS }).includes(ESCAPADO), 'nome do fluxo escapado no estado');

/* ---- a barra: Publicar nasce desabilitado; Ligar e botao SEPARADO ---- */
const tagBotao = (html, acao) => (html.match(new RegExp('<button[^>]*data-bar="' + acao + '"[^>]*>')) || [''])[0];
const flx = { ...base6 };
const barra = (e, f = flx) => F.poFluxoBarra(f, e, [f]);
assert.ok(/ disabled/.test(tagBotao(barra(undefined), 'publicar')), 'sem estado nenhum o Publicar NASCE desabilitado');
assert.ok(/ disabled/.test(tagBotao(barra({}), 'publicar')), 'estado vazio: desabilitado');
assert.ok(!/ disabled/.test(tagBotao(barra(LIMPO), 'publicar')), 'conferencia limpa habilita');
assert.ok(/ disabled/.test(tagBotao(barra({ ...LIMPO, editadoDesde: true }), 'publicar')), 'e uma edicao DESABILITA de novo');
assert.ok(!/ disabled/.test(tagBotao(barra({ ...LIMPO, problemas: [PB(16, null, 'aviso', false)] }), 'publicar')), 'aviso nao desabilita');
assert.ok(/ disabled/.test(tagBotao(barra({ ...LIMPO, problemas: [PB(1, 'a', 'x', true)] }), 'publicar')), 'bloqueio desabilita');
/* a barra SEGUE a funcao em TODA combinacao: nenhuma outra condicao escreve o disabled */
for (const conferido of [true, false, undefined]) for (const editadoDesde of [true, false, undefined])
  for (const problemas of [[], [PB(16, null, 'a', false)], [PB(1, 'a', 'x', true)], [PB(0, null, 's', true)], undefined, null])
    for (const f of [flx, { ...flx, ativo: true }, { ...flx, publicado_igual: false }, { ...flx, versao_atual: null }]) {
      const e = { conferido, editadoDesde, problemas };
      assert.equal(/ disabled/.test(tagBotao(barra(e, f), 'publicar')), !F.poFluxoPodePublicar(e), 'Publicar = !poFluxoPodePublicar: ' + JSON.stringify(e) + ' / ' + f.ativo);
    }
const tPub = tagBotao(barra(LIMPO), 'publicar'), tLig = tagBotao(barra(LIMPO), 'ligar');
assert.ok(tPub && tLig && tPub !== tLig, 'Publicar e Ligar sao dois botoes');
assert.ok(!/ disabled/.test(tLig), 'Ligar de fluxo publicado e desligado esta habilitado');
assert.ok(/ disabled/.test(tagBotao(barra(LIMPO, { ...flx, versao_atual: null, versao_numero: null, publicado_igual: false }), 'ligar')), 'Ligar de fluxo nunca publicado: desabilitado');
assert.ok(!tagBotao(barra(LIMPO, { ...flx, ativo: true }), 'ligar') && tagBotao(barra(LIMPO, { ...flx, ativo: true }), 'desligar'), 'fluxo ligado oferece Desligar, nao Ligar');
assert.ok(tagBotao(barra(LIMPO), 'conferir') && !/ disabled/.test(tagBotao(barra({}), 'conferir')), 'Conferir sempre disponivel');
assert.ok(barra({}, flx).includes('Confira'), 'desabilitado diz o que falta fazer');
assert.ok(F.poFluxoPorqueNao({ conferido: true, problemas: [], editadoDesde: true }).includes('depois'), 'editou: pede nova conferencia');
assert.equal(F.poFluxoPorqueNao(LIMPO), '', 'liberado: nada a explicar');
assert.ok(F.poFluxoPorqueNao({ conferido: true, problemas: [PB(1, 'a', 'x', true)], editadoDesde: false }).includes('impedem'), 'bloqueio: diz que ha problema');
/* a ordem de ligar aparece na barra, e some quando a espera esta ligada */
const bOrdem = F.poFluxoBarra(flx, LIMPO, fxs(false, false));
assert.ok(bOrdem.includes('fl-ordem') && bOrdem.includes('Lista de espera'), 'a barra mostra a ordem de ligar');
assert.ok(!F.poFluxoBarra(flx, LIMPO, fxs(true, false)).includes('fl-ordem'), 'e some com a espera ligada');
const bx = F.poFluxoBarra({ ...flx, nome: XSS }, LIMPO, [{ nome: XSS, ativo: false }]);
assert.ok(bx.includes(ESCAPADO) && !bx.includes('<script') && !bx.includes("='"), 'a barra escapa');
assert.ok(F.poFluxoBarra(null, null, null).length >= 0, 'barra degenerada nao lanca');

/* ---- poFluxoResultado: o que a tela diz de cada resposta do endpoint ---- */
const RP = (http, j) => ({ http, j });
const rc = F.poFluxoResultado('conferir', RP(200, { ok: true, problemas: [] }), []);
assert.ok(rc.includes('sem problemas'), 'conferir limpo');
// publicar 200: os problemas sao AVISOS e a cliente PRECISA ve-los
const rp = F.poFluxoResultado('publicar', RP(200, { ok: true, versao: 4, problemas: [PB(16, null, 'Este fluxo não tem nenhum card de fim.', false)] }), []);
assert.ok(rp.includes('versão 4'), 'publicado: diz a versao');
assert.ok(rp.includes('Este fluxo não tem nenhum card de fim'), 'e MOSTRA o aviso que veio no 200');
assert.ok(!rp.includes('fl-res--erro') && !rp.includes('fl-sistema') && !rp.includes('fl-problema--bloqueia'), 'e o 200 nao e tratado como erro');
assert.ok(/não liga/.test(rp), 'diz que publicar nao liga o fluxo');
assert.ok(F.poFluxoResultado('publicar', RP(200, { ok: true, versao: 4, problemas: [] }), []).includes('versão 4'), '200 sem aviso');
// publicar 400: bloqueios
const rr = F.poFluxoResultado('publicar', RP(400, { ok: false, problemas: [PB(6, 'a', 'texto estoura', true), PB(16, null, 'sem fim', false)] }), cardsP);
assert.ok(rr.includes('não foi publicado') && rr.includes('texto estoura') && rr.includes('fl-problema--bloqueia'), 'recusa mostra o motivo');
assert.ok(rr.includes('data-abrir="a"') && rr.includes('sem fim'), 'com o atalho para o card e os avisos junto');
// publicar 400 com regra 0: infraestrutura
const r0p = F.poFluxoResultado('publicar', RP(400, { ok: false, problemas: [PB(0, null, 'banco fora', true)] }), cardsP);
assert.ok(r0p.includes('fl-sistema') && /não é um defeito do seu fluxo/.test(r0p), 'regra 0 no 400: falha de sistema');
assert.ok(!r0p.includes('fl-problema--bloqueia') && !r0p.includes('não foi publicado'), 'sem a moldura de "seu fluxo tem erro"');
// 400/502 sem problemas: o erro do servidor
const r502 = F.poFluxoResultado('publicar', RP(502, { ok: false, error: 'Não consegui ler o banco agora.' }), []);
assert.ok(r502.includes('Não consegui ler o banco agora') && r502.includes('fl-sistema'), 'erro sem problemas: moldura de sistema com o motivo');
// 409 da porta ocupada
const r409 = F.poFluxoResultado('ligar', RP(409, { ok: false, error: 'Já existe outro fluxo ligado nesta porta de entrada: "' + XSS + '". Desligue esse fluxo antes ou mude a porta deste.' }), []);
assert.ok(r409.includes(ESCAPADO), 'o 409 mostra o NOME do fluxo que ocupa a porta (escapado)');
assert.ok(r409.includes('A porta de entrada já está ocupada.') && r409.includes('Desligue esse fluxo'), 'a moldura diz que a porta esta ocupada, e o que fazer');
assert.ok(F.poFluxoResultado('ligar', RP(409, { ok: false, error: 'ocupado por "Fluxo X"' }), []).includes('Fluxo X'), 'nome comum tambem aparece');
assert.ok(F.poFluxoResultado('ligar', RP(400, { ok: false, error: 'Publique o fluxo antes de ligar.' }), []).includes('Publique o fluxo antes de ligar.'), 'ligar sem publicar: o motivo');
assert.ok(F.poFluxoResultado('ligar', RP(200, { ok: true, ativo: true }), []).includes('ligado'), 'ligar ok');
assert.ok(F.poFluxoResultado('desligar', RP(200, { ok: true, ativo: false }), []).includes('desligado'), 'desligar ok');
assert.ok(F.poFluxoResultado('publicar', { http: 0, j: null, erro: XSS }, []).includes(ESCAPADO), 'falha de rede: o motivo, escapado');
for (const x of [null, undefined, {}, { http: 200 }, { http: 200, j: {} }, { http: 400, j: { ok: false, problemas: 'x' } }])
  for (const m of ['conferir', 'publicar', 'ligar', 'desligar', 'xyz']) assert.ok(typeof F.poFluxoResultado(m, x, null) === 'string', 'resposta degenerada nao lanca: ' + m + JSON.stringify(x));
const fxr = F.poFluxoResultado('publicar', RP(400, { ok: false, problemas: [PB(6, XSS, XSS, true), PB(15, XSS, XSS, false)] }), cardsP);
assert.ok(!fxr.includes('<script') && !fxr.includes("='") && !fxr.includes('"aspas"'), 'resultado nao deixa <script>, aspa simples nem aspa crua');

/* ---- trava de FONTE ---- */
const corpo = nome => semCom(pega(nome));
// 1. o disabled do Publicar sai da poFluxoPodePublicar e de nenhuma outra condicao
assert.ok(/data-bar="publicar"'\s*\+\s*\(poFluxoPodePublicar\(estado\) \? '' : ' disabled'\)/.test(corpo('poFluxoBarra')),
  'o disabled do Publicar e escrito a partir de poFluxoPodePublicar(estado)');
assert.ok(!/\.conferido|\.editadoDesde|\.problemas/.test(corpo('poFluxoBarra')), 'a barra nao le o estado por conta propria');
for (const n of ['poFluxoPublicar', 'poFluxoConfere', 'poFluxoLiga', 'poFluxoBarraAcao'])
  assert.ok(!/\.disabled\s*=|setAttribute\('disabled'/.test(corpo(n)), n + ' nao escreve disabled na mao');
// 2. Publicar e Ligar sao dois atos
assert.ok(/poFluxoChama\('publicar'/.test(corpo('poFluxoPublicar')) && !/ligar|desligar/.test(corpo('poFluxoPublicar')), 'Publicar so chama publicar');
assert.ok(/poFluxoChama\(modo,/.test(corpo('poFluxoLiga')) && !/publicar/.test(corpo('poFluxoLiga')), 'Ligar nao publica');
assert.ok(/\['ligar', 'desligar'\]\.indexOf\(modo\) < 0/.test(corpo('poFluxoLiga')), 'e so aceita os dois modos de ligar');
assert.ok(/poFluxoPodePublicar\(poFluxoConf\(/.test(corpo('poFluxoPublicar')), 'o proprio Publicar confere a funcao antes de enviar');
// 3. depois de salvar, o publicado_igual vem do `ler`, nunca da memoria
assert.ok(!/publicado_igual\s*=(?!=)(?!\s*null\b)/.test(semComentario), 'ninguem escreve publicado_igual na memoria (so null, que significa desconhecido)');
assert.ok(/await poFluxoRecarrega\(\)/.test(corpo('poFluxoGavetaSalva')), 'a gaveta recarrega pelo `ler` depois de salvar');
assert.ok(/poFluxoPost\('ler'\)/.test(corpo('poFluxoRecarrega')), 'e o recarregar chama o modo ler');
// 4. nenhuma das 16 regras e reimplementada aqui: so 0 (infra), 3 e 15 (a deduplicacao)
const regrasCitadas = [...semComentario.matchAll(/regra\s*[=!]==?\s*(\d+)|Number\(\w+\.regra\)\s*[=!]==?\s*(\d+)/g)].map(m => Number(m[1] || m[2]));
assert.ok(regrasCitadas.length > 0, 'a dedupe e a falha de sistema citam regras');
assert.ok(regrasCitadas.every(n => [0, 3, 15].includes(n)), 'so as regras 0, 3 e 15 aparecem no fonte: ' + [...new Set(regrasCitadas)]);
// 5. cliques: atalho de problema e barra
assert.ok(/closest\('\[data-bar\]'\)/.test(corpo('poFluxoClique')) && /closest\('\[data-abrir\]'\)/.test(corpo('poFluxoClique')), 'o clique trata a barra e o atalho dos problemas');

/* ---- o ponto de chamada, com o DOM e a rede em duble ---- */
const mkFluxo = extra => Object.assign({ id: 'f1', nome: 'Boas-vindas e triagem', ativo: false, versao_atual: 'v1', versao_numero: 3, publicado_igual: true,
  card_inicial: 'a', cards: [{ id: 'a', tipo: 'texto', titulo: 'Oi', texto: 'x', proximo: 'b' }, { id: 'b', tipo: 'marca', titulo: 'Nota' }] }, extra);
function ambiente(tabela, fluxos, confirma = true) {
  const pedidos = [], ids = [], els = {};
  const novo = () => ({ innerHTML: '', hidden: true, onclick: null, classList: { toggle() {} }, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} });
  const document = { querySelector: s => (els[s] = els[s] || novo()), querySelectorAll: () => [] };
  class FD { constructor() { this.m = {}; } append(k, v) { this.m[k] = v; } }
  const fetchD = async (url, o) => {
    pedidos.push(o.body.m.modo);
    ids.push(o.body.m.modo + ':' + o.body.m.fluxo_id);
    if (tabela.__antes) tabela.__antes(o.body.m.modo);
    const r = tabela[o.body.m.modo] || (o.body.m.modo === 'ler' ? { status: 200, json: { ok: true, fluxos: JSON.parse(JSON.stringify(fluxos)) } } : null);
    if (!r) throw new Error('modo nao previsto no teste: ' + o.body.m.modo);
    return { status: r.status, json: async () => { if (r.semJson) throw new Error('x'); return r.json; } };
  };
  const sbD = { auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) },
    from: () => ({ update: () => ({ match: () => ({ select: () => Promise.resolve({ data: [{}], error: null }) }) }) }) };
  let pediuConfirm = 0;
  const msgs = [];
  const api = new Function('sb', 'fetch', 'FormData', 'document', 'confirm', ESC + src +
    '; return {poFluxoPublicar, poFluxoConfere, poFluxoLiga, poFluxoGavetaSalva, poFluxoChama, poFluxoBarraAcao, poFluxoAbre, poFluxoRender, poFluxoClique, poFluxoDesenhaBarra, poFluxoOpcaoExclui, poFluxoOpcaoDesfaz,' +
    ' rem(){return PO_FLUXO_REMOV}, salvando(){return PO_FLUXO_SALVANDO}, fixa(l,sel){PO_FLUXOS=l;PO_FLUXO_SEL=sel||l[0].id},fluxos(){return PO_FLUXOS}, conf(id){return poFluxoConf(id)}, res(){return PO_FLUXO_RES}, ocupado(){return PO_FLUXO_OCUPADO}};')(
    sbD, fetchD, FD, document, m => { pediuConfirm++; msgs.push(m); return confirma; });
  api.fixa(JSON.parse(JSON.stringify(fluxos)));
  return Object.assign(api, { pedidos, ids, els, msgs, confirmou: () => pediuConfirm });
}
const JSON_ = (status, json) => ({ status, json });

// poFluxoChama devolve o 400 e o 409 (nao lanca): sao respostas, nao falhas
{
  const a = ambiente({ publicar: JSON_(400, { ok: false, problemas: [PB(6, 'a', 'x', true)] }), ligar: JSON_(409, { ok: false, error: 'ocupado por "Y"' }),
    conferir: { status: 500, json: null, semJson: true } }, [mkFluxo()]);
  const r4 = await a.poFluxoChama('publicar', { fluxo_id: 'f1' });
  assert.equal(r4.http, 400); assert.equal(r4.j.ok, false); assert.equal(r4.j.problemas.length, 1, 'o 400 chega com os problemas');
  assert.equal((await a.poFluxoChama('ligar', {})).http, 409, 'o 409 chega com o status');
  const rs = await a.poFluxoChama('conferir', {});
  assert.equal(rs.j, null); assert.ok(rs.erro, 'corpo que nao e JSON vira erro legivel, sem lancar');
}

// PUBLICAR recusado: mostra a lista e ABRE a gaveta do card culpado
{
  const a = ambiente({ publicar: JSON_(400, { ok: false, problemas: [PB(16, null, 'sem fim', false), PB(6, 'a', 'texto estoura o limite', true)] }) }, [mkFluxo()]);
  Object.assign(a.conf('f1'), { conferido: true, problemas: [], editadoDesde: false });
  await a.poFluxoPublicar();
  assert.deepEqual(a.pedidos, ['publicar'], 'so chamou publicar (nao ligou nada, nem leu de novo)');
  assert.ok(a.res().includes('texto estoura o limite') && a.res().includes('fl-problema--bloqueia'), 'a recusa lista os problemas');
  assert.equal(a.els['#fl-gaveta'].hidden, false, 'e a gaveta do card culpado ABRIU');
  assert.ok(a.els['#fl-gaveta'].innerHTML.includes('Oi'), 'com o card certo');
  assert.ok(a.els['#fl-gaveta [data-status]'].innerHTML.includes('texto estoura o limite'), 'e o problema aparece dentro da gaveta');
  assert.equal(a.ocupado(), false, 'e a tela volta a responder');
}
// PUBLICAR recusado por regra 0: falha de sistema, nenhuma gaveta
{
  const a = ambiente({ publicar: JSON_(400, { ok: false, problemas: [PB(0, null, 'banco fora', true)] }) }, [mkFluxo()]);
  Object.assign(a.conf('f1'), { conferido: true, problemas: [], editadoDesde: false });
  await a.poFluxoPublicar();
  assert.ok(a.res().includes('fl-sistema') && !a.res().includes('fl-problema--bloqueia'), 'regra 0 nao e mostrada como defeito do fluxo');
  assert.equal(a.els['#fl-gaveta'], undefined, 'e nenhuma gaveta e aberta');
}
// PUBLICAR com sucesso: os avisos do 200 aparecem, o estado vem do `ler`, e nada e ligado
{
  const a = ambiente({ publicar: JSON_(200, { ok: true, versao: 4, problemas: [PB(16, null, 'Este fluxo não tem nenhum card de fim.', false)] }) },
    [mkFluxo({ versao_numero: 4, publicado_igual: true })]);
  a.fixa([mkFluxo({ publicado_igual: false })]);
  Object.assign(a.conf('f1'), { conferido: true, problemas: [], editadoDesde: false });
  await a.poFluxoPublicar();
  assert.deepEqual(a.pedidos, ['publicar', 'ler'], 'publicou e releu: nao liga');
  assert.ok(a.res().includes('Este fluxo não tem nenhum card de fim') && !a.res().includes('fl-sistema'), 'o aviso do 200 chega a cliente');
  assert.equal(a.fluxos()[0].publicado_igual, true, 'publicado_igual vem do ler');
  assert.equal(a.fluxos()[0].ativo, false, 'publicar nao liga');
  assert.equal(a.conf('f1').conferido, false, 'e o Publicar volta a exigir conferencia');
  const caixa = a.els['#fluxo-lista'].innerHTML;
  assert.ok(caixa.includes('id="fl-barra"') && caixa.includes('data-bar="publicar"'), 'o render desenha a barra');
  assert.ok(/<button[^>]*data-bar="publicar"[^>]* disabled/.test(caixa), 'e o Publicar volta apagado depois de publicar');
  assert.ok(caixa.includes('id="fl-resultado"') && caixa.includes('Este fluxo não tem nenhum card de fim'), 'e o render nao apaga o aviso do 200');
  assert.equal(a.ocupado(), false, 'tela livre depois de publicar');
}
// RENDER: a barra nasce com o estado da conferencia e a lista de fluxos; trocar de fluxo limpa o resultado
{
  const a = ambiente({ conferir: JSON_(200, { ok: true, problemas: [] }) }, [mkFluxo(), mkFluxo({ id: 'f2', nome: 'Lista de espera' })]);
  const sel = { onchange: null, value: 'f2' };
  a.els['#fluxo-lista'] = { innerHTML: '', onclick: null, querySelector: s => (s === '#fl-seletor' ? sel : null), querySelectorAll: () => [] };
  Object.assign(a.conf('f1'), { conferido: true, problemas: [], editadoDesde: false });
  a.poFluxoRender();
  const caixa = a.els['#fluxo-lista'].innerHTML;
  assert.ok(!/ disabled/.test(tagBotao(caixa, 'publicar')), 'o render desenha o Publicar conforme o estado da conferencia');
  assert.ok(caixa.includes('fl-ordem'), 'e a ordem de ligar, com a lista de TODOS os fluxos');
  await a.poFluxoConfere();
  assert.ok(a.res().includes('sem problemas'), 'ha um resultado na tela');
  sel.onchange();
  assert.equal(a.res(), '', 'trocar de fluxo limpa o resultado do anterior');
}
// duplo clique: um publicar so
{
  const a = ambiente({ publicar: JSON_(200, { ok: true, versao: 4, problemas: [] }) }, [mkFluxo()]);
  Object.assign(a.conf('f1'), { conferido: true, problemas: [], editadoDesde: false });
  await Promise.all([a.poFluxoPublicar(), a.poFluxoPublicar()]);
  assert.equal(a.pedidos.filter(m => m === 'publicar').length, 1, 'dois cliques seguidos publicam UMA vez');
}
// PUBLICAR sem conferencia limpa nao envia nada
{
  const a = ambiente({}, [mkFluxo()]);
  await a.poFluxoPublicar();
  assert.deepEqual(a.pedidos, [], 'sem conferencia, o Publicar nem chega ao servidor');
}
// CONFERIR: edicao DURANTE a conferencia nao libera o Publicar
{
  const a = ambiente({ conferir: JSON_(200, { ok: true, problemas: [] }) }, [mkFluxo()]);
  await a.poFluxoConfere();
  assert.deepEqual(a.conf('f1'), { conferido: true, problemas: [], editadoDesde: false, edicoes: 0 }, 'conferencia limpa guarda o estado');
  assert.ok(!/ disabled/.test(tagBotao(a.els['#fl-barra'].innerHTML, 'publicar')), 'e a barra e redesenhada com o Publicar habilitado');
  const d = ambiente({ conferir: JSON_(200, { ok: true, problemas: [] }), __antes: m => { if (m === 'conferir') d.conf('f1').edicoes += 1; } }, [mkFluxo()]);
  await d.poFluxoConfere();
  assert.equal(d.conf('f1').editadoDesde, true, 'salvar DURANTE a conferencia deixa o resultado como ja velho');
  assert.equal(F.poFluxoPodePublicar(d.conf('f1')), false, 'e nao libera o Publicar');
  const b = ambiente({ conferir: JSON_(200, { ok: true, problemas: [PB(1, 'a', 'x', true)] }) }, [mkFluxo()]);
  await b.poFluxoConfere();
  assert.equal(F.poFluxoPodePublicar(b.conf('f1')), false, 'conferencia com bloqueio nao libera');
  const c = ambiente({ conferir: { status: 502, json: { ok: false, error: 'banco' } } }, [mkFluxo()]);
  await c.poFluxoConfere();
  assert.equal(c.conf('f1').conferido, false, 'conferencia que falhou nao libera');
}
// LIGAR: 409 mostra quem ocupa a porta; nao muda o estado
{
  const a = ambiente({ ligar: JSON_(409, { ok: false, error: 'Já existe outro fluxo ligado nesta porta de entrada: "Fluxo Ocupante". Desligue esse fluxo antes ou mude a porta deste.' }) }, [mkFluxo()]);
  await a.poFluxoLiga('ligar');
  assert.deepEqual(a.pedidos, ['ligar'], 'so chamou ligar');
  assert.ok(a.res().includes('Fluxo Ocupante'), 'o 409 mostra o nome do fluxo ocupante');
  assert.equal(a.fluxos()[0].ativo, false, 'e o fluxo segue desligado');
  assert.equal(a.confirmou(), 1, 'ligar pede confirmacao (vai atender cliente de verdade)');
  const b = ambiente({ ligar: JSON_(200, { ok: true, ativo: true }), desligar: JSON_(200, { ok: true, ativo: false }) }, [mkFluxo()]);
  await b.poFluxoLiga('ligar');
  assert.equal(b.fluxos()[0].ativo, true, 'ligou');
  assert.ok(b.els['#fl-barra'].innerHTML.includes('data-bar="desligar"') && b.els['#fl-barra'].innerHTML.includes('Ligado'), 'a barra e redesenhada com o fluxo ligado');
  await b.poFluxoLiga('desligar');
  assert.equal(b.fluxos()[0].ativo, false, 'desligou');
  assert.equal(b.confirmou(), 1, 'desligar nao pede confirmacao (tirar do ar nunca pode travar)');
  await assert.rejects(() => b.poFluxoLiga('publicar'), /./, 'modo fora de ligar/desligar e recusado');
  assert.deepEqual(b.pedidos, ['ligar', 'desligar'], 'e nao chegou ao servidor');
  const c = ambiente({ ligar: JSON_(200, { ok: true, ativo: true }) }, [mkFluxo()], false);
  await c.poFluxoLiga('ligar');
  assert.deepEqual(c.pedidos, [], 'se a cliente nao confirma, nada e ligado');
  assert.equal(c.fluxos()[0].ativo, false);
  const d = ambiente({ ligar: JSON_(400, { ok: false, error: 'Publique o fluxo antes de ligar.' }) }, [mkFluxo()]);
  await d.poFluxoLiga('ligar');
  assert.equal(d.fluxos()[0].ativo, false, 'ligar recusado nao liga na tela');
  assert.ok(d.res().includes('Publique o fluxo antes de ligar.') && d.ocupado() === false, 'mostra o motivo e libera a tela');
}
// SALVAR NA GAVETA: o estado de publicacao vem do `ler`, e a edicao desabilita o Publicar
{
  const a = ambiente({ conferir: JSON_(200, { ok: true, problemas: [] }) }, [mkFluxo({ publicado_igual: true })]);
  a.els['#fl-gaveta'] = { innerHTML: '', hidden: true, classList: { toggle() {} }, querySelectorAll: () => [], addEventListener() {}, onclick: null,
    querySelector: s => (s === '[data-campo="texto"]' ? { value: 'novo texto' } : null) };
  Object.assign(a.conf('f1'), { conferido: true, problemas: [], editadoDesde: false });
  a.poFluxoAbre('a');
  await a.poFluxoGavetaSalva();
  assert.ok(a.pedidos.includes('ler'), 'depois de salvar a tela RELE o servidor');
  assert.ok(a.pedidos.includes('conferir'), 'e confere pelo endpoint');
  assert.equal(a.fluxos()[0].publicado_igual, true, 'publicado_igual e o que o ler devolveu, nao o que a memoria supoe');
  assert.equal(a.conf('f1').edicoes, 1, 'e conta a edicao');
  assert.equal(a.conf('f1').conferido, true, 'a conferencia automatica de depois do salvar VALE como conferencia');
  assert.equal(a.conf('f1').editadoDesde, false, 'e, limpa e sem salvar no meio, nao fica velha');
  assert.equal(F.poFluxoPodePublicar(a.conf('f1')), true, 'entao o Publicar acende');
  // se o ler falhar, o estado fica DESCONHECIDO (nunca "igual" por palpite)
  const b = ambiente({ conferir: JSON_(200, { ok: true, problemas: [] }), ler: { status: 502, json: { ok: false, error: 'banco' } } }, [mkFluxo({ publicado_igual: true })]);
  b.els['#fl-gaveta'] = { innerHTML: '', hidden: true, classList: { toggle() {} }, querySelectorAll: () => [], addEventListener() {}, onclick: null,
    querySelector: s => (s === '[data-campo="texto"]' ? { value: 'novo texto' } : null) };
  b.poFluxoAbre('a');
  await b.poFluxoGavetaSalva();
  assert.equal(b.fluxos()[0].publicado_igual, null, 'ler falhou: publicado_igual fica desconhecido');
}

/* ====================== RODADA DE CORRECAO 1 ====================== */
const cardsDois = [{ id: 'a', tipo: 'texto', titulo: 'Primeiro', texto: 'x', proximo: 'c' }, { id: 'c', tipo: 'texto', titulo: 'Segundo', texto: 'y' }, { id: 'm', tipo: 'marca', titulo: 'Nota' }];

/* (1) a fiacao: cada acao da barra chega ao modo CERTO do endpoint, pelo despachante e pelo clique */
const evBarra = acao => ({ target: { closest: s => (s === '[data-bar]' ? { getAttribute: () => acao } : null) } });
const evAbrir = id => ({ target: { closest: s => (s === '[data-abrir]' ? { getAttribute: () => id } : null) } });
const TAB = { conferir: JSON_(200, { ok: true, problemas: [] }), publicar: JSON_(400, { ok: false, problemas: [PB(2, 'a', 'x', true)] }),
  ligar: JSON_(200, { ok: true, ativo: true }), desligar: JSON_(200, { ok: true, ativo: false }) };
for (const via of ['despachante', 'clique'])
  for (const [acao, esperado] of [['conferir', ['conferir']], ['publicar', ['publicar']], ['ligar', ['ligar']], ['desligar', ['desligar']], ['xyz', []]]) {
    const a = ambiente(TAB, [mkFluxo({ cards: cardsDois })]);
    Object.assign(a.conf('f1'), { conferido: true, problemas: [], editadoDesde: false });
    const volta = via === 'despachante' ? a.poFluxoBarraAcao(acao) : a.poFluxoClique(evBarra(acao));
    if (esperado.length) assert.ok(volta && typeof volta.then === 'function', via + ': devolve a promessa da acao (quem chama pode esperar): ' + acao);
    await volta;
    assert.deepEqual(a.pedidos, esperado, via + ': a acao "' + acao + '" chama exatamente ' + JSON.stringify(esperado));
    assert.equal(a.confirmou(), acao === 'ligar' ? 1 : 0, via + ': so o Ligar pede confirmacao (' + acao + ')');
  }
{
  const a = ambiente(TAB, [mkFluxo({ cards: cardsDois })]);
  a.poFluxoClique(evAbrir('c'));
  assert.ok(a.els['#fl-gaveta'].innerHTML.includes('Segundo') && !a.els['#fl-gaveta'].innerHTML.includes('Primeiro'), 'o atalho abre o card que ele aponta, nao o primeiro');
  a.poFluxoClique(evAbrir('a'));
  assert.ok(a.els['#fl-gaveta'].innerHTML.includes('Primeiro'), 'e o outro tambem');
  const b = ambiente(TAB, [mkFluxo({ cards: cardsDois })]);
  b.poFluxoClique({ target: { closest: () => null } });
  assert.deepEqual(b.pedidos, [], 'clique fora de tudo nao faz nada');
}

/* (2) nenhuma classe nova da tela some por CSS */
const CLASSES_NOVAS = /fl-barra|fl-res|fl-sistema|fl-ordem|fl-problema|fl-estado/;
const escondeNovas = cssTexto => regrasTodas(cssTexto).filter(r => CLASSES_NOVAS.test(r.sel) && ESCONDE.test(r.corpo));
assert.deepEqual(escondeNovas(css), [], 'nenhuma regra esconde a barra, o resultado, a moldura de sistema, a ordem ou o atalho dos problemas');
/* H1 (Task 7): a regra escondida DENTRO de um @media (o bloco de 980px que ja existe e um novo de celular) */
for (const ruim of [
  '@media (max-width:600px){.fl-barra{display:none}}',
  '@media (max-width:600px){.fl-vista--lista{display:block}.fl-barra__acoes button{DISPLAY:NONE}}',
  '.x{color:red}@media (min-width:980px){.fl-no{position:absolute}.fl-res{visibility:hidden}}',
  '@media (min-width:980px){@media (min-width:1200px){.fl-sistema{display:none}}}',
]) assert.equal(escondeNovas(ruim).length, 1, 'a guarda de CSS enxerga DENTRO do @media: ' + ruim);
{
  const emMedia = '@media (max-width:600px){.fl-lista{display:none}}';
  assert.equal(regrasFora_(emMedia), 1, 'a guarda da lista tambem enxerga dentro de um @media de celular');
}
function regrasFora_(t) {
  return regrasTodas(t).filter(r => /fl-vista|fl-lista/i.test(r.sel) && !/^\.fl-vista--canvas$/.test(r.sel) && ESCONDE.test(r.corpo)).length;
}
for (const ruim of ['.fl-barra{display:none}', '.fl-barra__acoes button{display:none}', '.fl-res{display:none}', '.fl-sistema{DISPLAY:NONE}', '.fl-ordem{visibility:hidden}', '.fl-problema__abrir{display:none}', '.fl-resultado{display:none}', '.fl-estado__tag{display:none}'])
  assert.equal(escondeNovas(ruim).length, 1, 'a guarda de CSS pega: ' + ruim);
for (const sel of ['.fl-barra', '.fl-res', '.fl-sistema', '.fl-ordem', '.fl-problema__abrir']) assert.ok(rg(sel).length >= 1, sel + ' tem regra propria');

/* (3) o disabled do Ligar vem de poFluxoPodeLigar, com a mesma matriz do Publicar */
for (const versao_atual of [null, undefined, '', 'v1'])
  for (const ativo of [true, false, undefined])
    for (const publicado_igual of [true, false, null]) {
      const f = { id: 'f', nome: 'N', versao_atual, ativo, publicado_igual, versao_numero: 3 };
      const esperado = !ativo && !!versao_atual;
      assert.equal(F.poFluxoPodeLigar(f), esperado, 'PodeLigar: ' + JSON.stringify(f));
      if (!ativo) assert.equal(/ disabled/.test(tagBotao(F.poFluxoBarra(f, LIMPO, [f]), 'ligar')), !esperado, 'o botao Ligar segue a funcao: ' + JSON.stringify(f));
    }
assert.equal(F.poFluxoPodeLigar(null), false);
assert.equal(F.poFluxoPodeLigar({ ativo: false, versao_atual: 'v', publicado_igual: false }), true, 'edicao nao publicada NAO impede ligar (e dois atos)');
{
  const espera = { id: 'e', nome: 'Lista de espera', ativo: false, versao_atual: 'v1', versao_numero: 1, publicado_igual: true };
  const b = F.poFluxoBarra(espera, {}, [espera]);
  assert.ok(b.includes('fl-ordem') && !/ disabled/.test(tagBotao(b, 'ligar')), 'o Ligar da propria Lista de espera esta aceso mesmo com a frase da ordem na tela');
}

/* (4) conferencia automatica do salvar: edicao durante ela, e bloqueio */
for (const [cenario, esperaPode] of [['bloqueio', false], ['aviso', true], ['edicao no meio', false]]) {
  const ref = {};
  const tabela = {
    bloqueio: { conferir: JSON_(200, { ok: true, problemas: [PB(6, 'a', 'estoura', true)] }) },
    aviso: { conferir: JSON_(200, { ok: true, problemas: [PB(16, null, 'sem fim', false)] }) },
    'edicao no meio': { conferir: JSON_(200, { ok: true, problemas: [] }), __antes: m => { if (m === 'conferir') ref.a.conf('f1').edicoes += 1; } },
  }[cenario];
  const a4 = ref.a = ambiente(tabela, [mkFluxo()]);
  a4.els['#fl-gaveta'] = { innerHTML: '', hidden: true, classList: { toggle() {} }, querySelectorAll: () => [], addEventListener() {}, onclick: null,
    querySelector: s => (s === '[data-campo="texto"]' ? { value: 'novo texto' } : null) };
  a4.poFluxoAbre('a');
  await a4.poFluxoGavetaSalva();
  assert.equal(F.poFluxoPodePublicar(a4.conf('f1')), esperaPode, 'salvar + conferencia (' + cenario + ')');
  assert.equal(/ disabled/.test(tagBotao(a4.els['#fl-barra'].innerHTML, 'publicar')), !esperaPode, 'e a barra concorda (' + cenario + ')');
}

/* (5) publicar com sucesso e o ler seguinte falhando: nunca "tem edicao nao publicada" */
{
  const a = ambiente({ publicar: JSON_(200, { ok: true, versao: 4, problemas: [] }), ler: { status: 502, json: { ok: false, error: 'banco' } } }, [mkFluxo({ publicado_igual: false })]);
  Object.assign(a.conf('f1'), { conferido: true, problemas: [], editadoDesde: false });
  await a.poFluxoPublicar();
  assert.equal(a.fluxos()[0].publicado_igual, null, 'ler falhou depois de publicar: desconhecido, nao o false de antes');
  assert.ok(!F.poFluxoEstado(a.fluxos()[0]).includes('Tem edição não publicada'), 'e a tela nao nega a publicacao que acabou de acontecer');
}

/* (6) o estado de conferencia e POR FLUXO */
{
  const a = ambiente({}, [mkFluxo(), mkFluxo({ id: 'f2', nome: 'Lista de espera' })]);
  Object.assign(a.conf('f1'), { conferido: true, problemas: [], editadoDesde: false });
  assert.equal(F.poFluxoPodePublicar(a.conf('f2')), false, 'conferir um fluxo nao acende o Publicar do outro');
  assert.notEqual(a.conf('f1'), a.conf('f2'), 'cada fluxo tem o seu objeto');
  assert.equal(a.conf('f1'), a.conf('f1'), 'e o mesmo fluxo devolve o mesmo objeto');
  const sel = { onchange: null, value: 'f2' };
  a.els['#fluxo-lista'] = { innerHTML: '', onclick: null, querySelector: s => (s === '#fl-seletor' ? sel : null), querySelectorAll: () => [] };
  a.poFluxoRender();
  assert.ok(!/ disabled/.test(tagBotao(a.els['#fluxo-lista'].innerHTML, 'publicar')), 'f1 conferido: Publicar aceso');
  sel.onchange();
  assert.ok(/ disabled/.test(tagBotao(a.els['#fluxo-lista'].innerHTML, 'publicar')), 'trocar para f2, nunca conferido: Publicar apagado');
}

/* (a) recusa sem card para abrir diz que o conserto e em outro lugar */
const semAbrir = F.poFluxoResultado('publicar', { http: 400, j: { ok: false, problemas: [PB(11, 'm', 'salta para um fluxo desligado', true)] } }, cardsP);
assert.ok(semAbrir.includes('Nada para abrir aqui') && !semAbrir.includes('data-abrir'), 'bloqueio num card que a gaveta nao edita: diz que nao ha o que abrir');
assert.ok(!F.poFluxoResultado('publicar', { http: 400, j: { ok: false, problemas: [PB(6, 'a', 'estoura', true)] } }, cardsP).includes('Nada para abrir aqui'), 'com card abrivel a frase nao aparece');
assert.ok(F.poFluxoResultado('publicar', { http: 400, j: { ok: false, problemas: [PB(7, null, 'porta repetida', true)] } }, cardsP).includes('Nada para abrir aqui'), 'problema do fluxo (card nulo) tambem');

/* (b) o confirm do Ligar diz qual versao vai ao ar */
assert.ok(F.poFluxoTextoLigar({ publicado_igual: false, versao_numero: 7 }).includes('edições não publicadas') && F.poFluxoTextoLigar({ publicado_igual: false, versao_numero: 7 }).includes('versão 7'), 'texto com edicao pendente cita a versao');
assert.ok(!F.poFluxoTextoLigar({ publicado_igual: true, versao_numero: 7 }).includes('Atenção'), 'sem edicao pendente nao ha atencao');
assert.ok(F.poFluxoTextoLigar(null).includes('Ligar este fluxo?'), 'e o texto base sempre vem');
{
  const a = ambiente({ ligar: JSON_(200, { ok: true, ativo: true }) }, [mkFluxo({ publicado_igual: false, versao_numero: 3 })]);
  await a.poFluxoLiga('ligar');
  assert.ok(a.msgs[0].includes('edições não publicadas') && a.msgs[0].includes('versão 3'), 'o confirm REAL mostra a versao que vai ao ar');
  const b = ambiente({ ligar: JSON_(200, { ok: true, ativo: true }) }, [mkFluxo()]);
  await b.poFluxoLiga('ligar');
  assert.ok(!b.msgs[0].includes('Atenção'), 'e sem edicao pendente, nao');
}

/* (c) conferir que falha mostra o motivo */
assert.ok(F.poFluxoResultado('conferir', { http: 502, j: { ok: false, error: 'Banco fora X' } }, []).includes('Banco fora X'), 'conferir com erro mostra o motivo');
/* H4 (Task 7): a moldura HTML sozinha passa de 20 caracteres; o que importa e o TEXTO de reserva */
{
  const reserva = F.poFluxoResultado('conferir', { http: 404, j: { ok: false } }, []);
  assert.ok(reserva.includes('Não consegui conferir o fluxo agora.'), 'sem motivo, a mensagem de reserva aparece escrita');
  assert.ok(reserva.includes('fl-sistema'), 'e vem na moldura de falha de sistema, nao na de "sem problemas"');
  assert.ok(!reserva.includes('sem problemas'), 'e nunca diz que o fluxo esta sem problemas');
}
{
  const a = ambiente({ conferir: JSON_(502, { ok: false, error: 'Banco fora X' }) }, [mkFluxo()]);
  await a.poFluxoConfere();
  assert.ok(a.res().includes('Banco fora X') && a.els['#fl-resultado'].innerHTML.includes('Banco fora X'), 'na tela, a caixa de resultado diz o motivo');
}

/* ====================== TASK 7: H3 — publicado_igual nulo nao mente em NENHUMA direcao ====================== */
for (const desconhecido of [null, undefined]) for (const ativo of [true, false]) {
  const e = F.poFluxoEstado({ ...base6, ativo, publicado_igual: desconhecido });
  const q = 'publicado_igual=' + desconhecido + ' ativo=' + ativo;
  assert.ok(e.includes('Não consegui confirmar se há edição não publicada.'), 'nulo diz que nao conseguiu confirmar (' + q + ')');
  assert.ok(!e.includes('Tem edição não publicada'), 'nulo NUNCA vira "tem edicao nao publicada" (' + q + ')');
  assert.ok(!e.includes('sem edição pendente'), 'nulo NUNCA vira "sem edicao pendente" (' + q + ')');
  assert.ok(!e.includes('O que está no ar é a versão anterior'), 'e nao afirma que o que esta no ar e a versao anterior (' + q + ')');
  const b = F.poFluxoBarra({ ...base6, ativo, publicado_igual: desconhecido }, LIMPO, [{ ...base6, ativo, publicado_igual: desconhecido }]);
  assert.ok(b.includes('Não consegui confirmar') && !b.includes('Tem edição não publicada') && !b.includes('sem edição pendente'), 'a barra inteira idem (' + q + ')');
}
// o confirm do Ligar tambem: nulo nao afirma edicao pendente
assert.ok(!F.poFluxoTextoLigar({ publicado_igual: null, versao_numero: 7 }).includes('edições não publicadas'), 'confirm do Ligar: nulo nao afirma edicao pendente');
assert.ok(!F.poFluxoTextoLigar({ publicado_igual: undefined, versao_numero: 7 }).includes('Atenção'), 'e ausente tambem nao');
{
  const a = ambiente({ ligar: JSON_(200, { ok: true, ativo: true }) }, [mkFluxo({ publicado_igual: null })]);
  await a.poFluxoLiga('ligar');
  assert.ok(a.msgs[0].includes('Ligar este fluxo?') && !a.msgs[0].includes('edições não publicadas'), 'o confirm REAL com estado desconhecido nao afirma edicao pendente');
}

/* ====================== TASK 7: H2 — o estado de conferencia e do fluxo ATUAL, em cada ponto de uso ====================== */
{
  const dois = () => [mkFluxo(), mkFluxo({ id: 'f2', nome: 'Lista de espera' })];
  const novoA = (tabela) => { const a = ambiente(tabela, dois()); a.fixa(dois(), 'f2'); return a; };
  const pubAceso = a => !/ disabled/.test(tagBotao(a.els['#fl-barra'].innerHTML, 'publicar'));
  const gaveta = a => { a.els['#fl-gaveta'] = { innerHTML: '', hidden: true, classList: { toggle() {} }, querySelectorAll: () => [], addEventListener() {}, onclick: null,
    querySelector: s => (s === '[data-campo="texto"]' ? { value: 'novo texto' } : null) }; };
  // CONFERIR: marca o fluxo ATUAL (f2), nao o primeiro; e a barra redesenhada e a do f2
  const a = novoA({ conferir: JSON_(200, { ok: true, problemas: [] }) });
  await a.poFluxoConfere();
  assert.deepEqual(a.ids, ['conferir:f2'], 'conferir pede o fluxo selecionado');
  assert.equal(a.conf('f2').conferido, true, 'o conferido vai para o f2');
  assert.equal(a.conf('f1').conferido, false, 'e o f1 (primeiro da lista) nao e tocado');
  assert.equal(pubAceso(a), true, 'a barra redesenhada usa o conf do f2: Publicar aceso');
  // DESENHA BARRA: f1 conferido, f2 atual e nunca conferido -> apagado
  const b = novoA({});
  Object.assign(b.conf('f1'), { conferido: true, problemas: [], editadoDesde: false });
  b.poFluxoDesenhaBarra();
  assert.equal(pubAceso(b), false, 'a barra do f2 nao herda a conferencia do f1');
  Object.assign(b.conf('f2'), { conferido: true, problemas: [PB(1, 'a', 'x', true)], editadoDesde: false });
  b.poFluxoDesenhaBarra();
  assert.equal(pubAceso(b), false, 'e o bloqueio do f2 apaga o Publicar mesmo com o f1 limpo');
  // PUBLICAR: so o f1 conferido, f2 atual -> nada sai
  const c = novoA({ publicar: JSON_(200, { ok: true, versao: 4, problemas: [] }) });
  Object.assign(c.conf('f1'), { conferido: true, problemas: [], editadoDesde: false });
  await c.poFluxoPublicar();
  assert.deepEqual(c.pedidos, [], 'conferencia do f1 nao deixa publicar o f2');
  // PUBLICAR: f1 e f2 conferidos -> publica o f2 e zera so o conf do f2
  const d = novoA({ publicar: JSON_(200, { ok: true, versao: 4, problemas: [] }) });
  Object.assign(d.conf('f1'), { conferido: true, problemas: [], editadoDesde: false });
  Object.assign(d.conf('f2'), { conferido: true, problemas: [], editadoDesde: false });
  await d.poFluxoPublicar();
  assert.equal(d.ids[0], 'publicar:f2', 'publicou o fluxo selecionado');
  assert.equal(d.conf('f2').conferido, false, 'o conf do f2 volta a exigir conferencia');
  assert.equal(d.conf('f1').conferido, true, 'e o do f1 (que nao foi publicado) fica como estava');
  // SALVAR NA GAVETA: conta a edicao e libera o Publicar no f2, sem mexer no f1
  const e = novoA({ conferir: JSON_(200, { ok: true, problemas: [] }) });
  gaveta(e);
  Object.assign(e.conf('f1'), { conferido: true, problemas: [], editadoDesde: false });
  e.poFluxoAbre('a');
  await e.poFluxoGavetaSalva();
  assert.ok(e.ids.includes('conferir:f2') && !e.ids.includes('conferir:f1'), 'a conferencia pos-salvar e do f2');
  assert.equal(e.conf('f2').edicoes, 1, 'a edicao e do f2');
  assert.equal(e.conf('f2').conferido, true, 'a conferencia pos-salvar vale para o f2');
  assert.equal(e.conf('f1').edicoes, 0, 'o f1 nao ganha edicao');
  assert.equal(e.conf('f1').conferido, true, 'e o f1 nao perde a conferencia dele');
  assert.equal(pubAceso(e), true, 'a barra do f2 acende');
}

/* ====================== TASK 7: a aba, o roteamento e a saida do textos.js ====================== */
/* Migrado do antigo tests/test-textos.mjs tudo o que NAO era dos 7 textos: a ligacao do painel
   (index.html + app.js) e a trava de scripts. */
const painelHtml = le('../painel/index.html');
const appJs = le('../painel/app.js');
const lockJson = JSON.parse(le('../painel/assets-lock.json'));

// a aba existe na navegacao e a secao correspondente tem o conteiner da tela
const navFluxo = painelHtml.match(/<button class="nav-item" data-view="fluxo">([\s\S]*?)<\/button>/);
assert.ok(navFluxo, 'a aba data-view="fluxo" existe na navegacao');
assert.ok(navFluxo[1].includes('Fluxo do robô') && !navFluxo[1].includes('Textos'), 'e chama "Fluxo do robô"');
const secFluxo = painelHtml.match(/<section class="view" data-view="fluxo" id="view-fluxo">([\s\S]*?)<\/section>/);
assert.ok(secFluxo, 'a secao #view-fluxo existe, com data-view="fluxo"');
assert.ok(/<div id="fluxo-lista"><\/div>/.test(secFluxo[1]), 'com o container #fluxo-lista DENTRO dela (o que o poCarregaFluxo preenche)');
assert.equal(conta(painelHtml, 'id="fluxo-lista"'), 1, 'e um so');
assert.equal(conta(painelHtml, 'data-view="fluxo"'), 2, 'a aba e a secao, nenhuma outra com a mesma view');

/* O canvas tem ~3060px de largura: o #fluxo-lista precisa ficar em contexto de BLOCO, ou ele estoura o
   painel em vez de rolar dentro do .fl-vista--canvas. Nenhum ancestral pode ser grid/flex sem min-width:0. */
const painelCss = le('../painel/painel.css').replace(/\/\*[\s\S]*?\*\//g, '');
const todasRegras = regrasTodas(painelCss).concat(regrasTodas(css));
const alvo = todasRegras.filter(r => /#fluxo-lista|#view-fluxo|\[data-view="fluxo"\]/.test(r.sel));
assert.deepEqual(alvo.filter(r => /display\s*:\s*(grid|inline-grid|flex|inline-flex)/i.test(r.corpo)), [], '#fluxo-lista / #view-fluxo nao ganham grid nem flex');
assert.ok(todasRegras.some(r => r.sel === '.view.on' && /display\s*:\s*block/.test(r.corpo)), 'a .view ligada e display:block (bloco), nao flex/grid');
const principal = todasRegras.find(r => r.sel === '.main');
assert.ok(principal && /display\s*:\s*flex/.test(principal.corpo) && /min-width\s*:\s*0/.test(principal.corpo), 'o pai (.main) e flex mas tem min-width:0, entao o filho rola em vez de estourar');
assert.ok(!/<(?:div|section) [^>]*id="fluxo-lista"[^>]*(?:class|style)=/.test(painelHtml) && !/<section [^>]*id="view-fluxo"[^>]*style=/.test(painelHtml), 'e o HTML nao poe class/style no #fluxo-lista nem estilo inline na secao');
assert.ok(/<link rel="stylesheet" href="fluxo\.css\?v=\d+">/.test(painelHtml), 'o fluxo.css e carregado');

// a aba antiga SAIU, em tudo
assert.ok(!/data-view="textos"/.test(painelHtml) && !/view-textos/.test(painelHtml) && !/txt-lista|txt-salvar/.test(painelHtml), 'a aba "Textos do robo" saiu do index.html');
assert.ok(!/textos\.js/.test(painelHtml), 'e nenhuma tag carrega textos.js');
assert.ok(!existsSync(new URL('../painel/textos.js', import.meta.url)), 'o painel/textos.js nao existe mais');
assert.ok(!existsSync(new URL('./test-textos.mjs', import.meta.url)), 'e o teste dele tambem nao');
assert.ok(!/textos/i.test(appJs.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')) , 'o app.js nao roteia nem liga mais nada de "textos"');
assert.ok(!/poSalvaTextos|poCarregaTextos|txt-salvar/.test(appJs), 'nem chama as funcoes do textos.js');

// o roteamento: a view fluxo carrega poCarregaFluxo (so se o arquivo tiver carregado) e ninguem mais
const ramo = appJs.match(/else if\(v==='fluxo'\)\{([^\r\n]*)\}\r?\n/);
assert.ok(ramo, 'o app.js tem o ramo v===\'fluxo\' na troca de abas');
assert.ok(ramo[1].includes("$('#view-fluxo').classList.add('on')"), 'o ramo liga a #view-fluxo (e nenhuma outra)');
assert.ok(/typeof poCarregaFluxo==='function'\)poCarregaFluxo\(\)/.test(ramo[1]), 'e chama poCarregaFluxo so se o arquivo carregou');
assert.ok(ramo[1].includes("Fluxo do robô<span>.</span>"), 'com o titulo da aba');
assert.equal((ramo[1].match(/#view-[a-z]+/g) || []).length, 1, 'o ramo nao liga outras views');
assert.deepEqual(ramo[1].match(/po[A-Z]\w+(?=\()/g), ['poCarregaFluxo'], 'e nao chama nenhuma outra funcao po*');
// o filtro de mes some nesta aba, como nas outras que nao sao de leads
assert.ok(/v==='fluxo'\|\|/.test(appJs.match(/\$\('#month-box'\)\.style\.visibility=[^\n]*/)[0]), 'o seletor de mes some na aba do fluxo');

/* A edicao do index.html e ADITIVA: os scripts que ja estavam ali tem que continuar todos. Um <script>
   perdido num merge derruba uma aba inteira em producao sem erro visivel no HTML. (Migrado do
   test-textos.mjs: sem textos.js, com fluxo.js; e inclui as abas que vieram depois.) */
for (const s of ['config.js', 'video-encode.js', 'fone.js', 'app.js', 'clientes.js',
                 'funil.js', 'conversa.js', 'importar-contatos.js', 'revisao.js',
                 'campanhas.js', 'modelos.js', 'vitrine.js', 'fluxo.js']) {
  assert.ok(new RegExp('src="' + s.replace('.', '\\.') + '(\\?v=\\d+)?"').test(painelHtml),
    s + ' continua carregado no painel');
}
// o app.js vem ANTES dos arquivos de aba (eles usam $, sb, F definidos nele)
assert.ok(painelHtml.indexOf('src="app.js') < painelHtml.indexOf('src="fluxo.js'), 'o fluxo.js carrega depois do app.js');
// o cache-buster: textos.js saiu do lock junto com a tag; fluxo.js/css entraram
assert.ok(!('textos.js' in lockJson), 'o assets-lock.json nao tem mais o textos.js');
assert.ok('fluxo.js' in lockJson && 'fluxo.css' in lockJson, 'e tem o fluxo.js e o fluxo.css');

/* ====================== RODADA DE CORRECAO 2 (revisao final) ====================== */

/* (1) todo botao da tela com btn-primary/btn-ghost leva tambem a classe base `btn`
   (e ela que da padding, raio e tamanho no painel.css; sem ela o alvo de toque tem 16px) */
const botoesSemBase = html => [...html.matchAll(/<button[^>]*class="([^"]*)"/g)].map(x => x[1].split(/\s+/))
  .filter(c => (c.includes('btn-primary') || c.includes('btn-ghost')) && !c.includes('btn'));
const estadosBarra = [undefined, LIMPO, { ...LIMPO, editadoDesde: true }];
const fluxosBarra = [{ ...base6 }, { ...base6, ativo: true }, { ...base6, versao_atual: null }];
let nBotoes = 0;
for (const e of estadosBarra) for (const f of fluxosBarra) {
  const html = F.poFluxoBarra(f, e, [f]);
  nBotoes += [...html.matchAll(/<button[^>]*class="[^"]*btn-(?:primary|ghost)/g)].length;
  assert.deepEqual(botoesSemBase(html), [], 'barra: todo botao tem a classe base btn');
}
assert.ok(nBotoes >= 12, 'a verificacao enxergou os botoes da barra (' + nBotoes + ')');
const gBot = F.poFluxoGaveta({ id: 'a', tipo: 'botoes', titulo: 'T', texto: 'x', opcoes: [{ id: 'o', rotulo: 'A' }] });
assert.equal([...gBot.matchAll(/<button[^>]*class="[^"]*btn-(?:primary|ghost)/g)].length, 2, 'a gaveta tem Salvar e Cancelar');
assert.deepEqual(botoesSemBase(gBot), [], 'gaveta: Salvar e Cancelar tem a classe base btn');
assert.deepEqual(botoesSemBase('<button class="btn-primary">x</button>'), [['btn-primary']], 'a verificacao pega o botao sem btn');
assert.ok(!/class="btn-(?:primary|ghost)/.test(semComentario), 'o fonte nao emite btn-primary/btn-ghost sem a base');
assert.ok(/\.btn\{/.test(le('../painel/painel.css')), 'a classe base btn existe no painel.css');

/* (2) depois de salvar, a lista de problemas da tela acompanha a barra */
{
  const a = ambiente({ conferir: JSON_(200, { ok: true, problemas: [] }),
    publicar: JSON_(400, { ok: false, problemas: [PB(6, 'a', 'A mensagem do card pode chegar a 1200 caracteres', true)] }) }, [mkFluxo()]);
  Object.assign(a.conf('f1'), { conferido: true, problemas: [], editadoDesde: false });
  await a.poFluxoPublicar();
  assert.ok(a.res().includes('1200 caracteres'), 'antes de salvar, a tela mostra o problema');
  a.els['#fl-gaveta'].querySelector = s => (s === '[data-campo="texto"]' ? { value: 'curto' } : null);
  await a.poFluxoGavetaSalva();
  assert.ok(!a.res().includes('1200 caracteres'), 'depois do salvar limpo, o problema velho SAI da tela');
  assert.ok(a.res().includes('sem problemas'), 'e a tela diz o que a conferencia nova achou');
  assert.ok(a.els['#fl-resultado'].innerHTML.includes('sem problemas'), 'tambem no elemento');
  assert.ok(!/ disabled/.test(tagBotao(a.els['#fl-barra'].innerHTML, 'publicar')), 'com o Publicar aceso');
  // conferencia nova com bloqueio: a tela mostra o NOVO, nao o velho
  const b = ambiente({ conferir: JSON_(200, { ok: true, problemas: [PB(6, 'a', 'Outro problema novo', true)] }),
    publicar: JSON_(400, { ok: false, problemas: [PB(6, 'a', 'Problema velho', true)] }) }, [mkFluxo()]);
  Object.assign(b.conf('f1'), { conferido: true, problemas: [], editadoDesde: false });
  await b.poFluxoPublicar();
  b.els['#fl-gaveta'].querySelector = s => (s === '[data-campo="texto"]' ? { value: 'curto' } : null);
  await b.poFluxoGavetaSalva();
  assert.ok(b.res().includes('Outro problema novo') && !b.res().includes('Problema velho'), 'a lista e a da conferencia nova');
}

/* ============================================================
   ZOOM DO CANVAS. O grafo semeado mede ~3000x1400: na area util do painel
   (~1100x630) ele NUNCA cabe, e a unica saida era rolar em duas direcoes
   procurando o card. Dai o ajuste a tela.

   A escala vive em `transform: scale()` no .fl-canvas, e o PALCO em volta
   recebe o tamanho JA escalado -- sem ele o navegador reserva a barra de
   rolagem do tamanho CRU, e sobraria area vazia a direita a 35%, com o
   fluxo inteiro apertado num canto.
============================================================ */

/* O tagBotao da suite casa data-bar; a barra do zoom usa data-zoom, e um
   seletor errado devolveria string vazia, em que /disabled/ nunca casa: o
   teste do botao desligado passaria verde sem olhar nada. */
const tagZoom = (html, acao) =>
  (html.match(new RegExp('<button[^>]*data-zoom="' + acao + '"[^>]*>')) || [''])[0];
assert.ok(tagZoom('<button data-zoom="mais" disabled>', 'mais').includes('disabled'),
  'o proprio tagZoom acha o botao e o disabled');
assert.equal(tagZoom('<button data-bar="mais">', 'mais'), '', 'e nao confunde data-bar com data-zoom');

// --- a escada de escalas: so valores da escada, e sempre dentro das bordas
{
  const esc = F.poFluxoZoomEscada();
  assert.ok(Array.isArray(esc) && esc.length >= 5, 'a escada e uma lista com varios degraus');
  assert.ok(esc.every((v, i) => i === 0 || v > esc[i - 1]), 'a escada sobe, sem repetir');
  assert.ok(esc.includes(1), 'o tamanho natural (1) e um degrau, senao nao se volta a ele');
  assert.ok(esc[0] >= .2 && esc[0] <= .4, 'o degrau mais baixo cabe um grafo grande sem virar risco: ' + esc[0]);
  assert.ok(esc[esc.length - 1] > 1, 'da para ampliar acima do natural');
}

// --- passo: anda um degrau e para nas bordas
{
  const esc = F.poFluxoZoomEscada();
  const piso = esc[0], teto = esc[esc.length - 1];
  assert.equal(F.poFluxoZoomPasso(1, 1), esc[esc.indexOf(1) + 1], 'de 1 para cima vai ao degrau seguinte');
  assert.equal(F.poFluxoZoomPasso(1, -1), esc[esc.indexOf(1) - 1], 'de 1 para baixo vai ao degrau anterior');
  assert.equal(F.poFluxoZoomPasso(teto, 1), teto, 'no teto, subir nao passa do teto');
  assert.equal(F.poFluxoZoomPasso(piso, -1), piso, 'no piso, descer nao passa do piso');
  // valor FORA da escada (o ajuste a tela produz um numero qualquer, como .36)
  assert.ok(F.poFluxoZoomPasso(.36, 1) > .36, 'de um valor fora da escada, subir aumenta');
  assert.ok(F.poFluxoZoomPasso(.36, -1) < .36, 'e descer diminui');
  assert.ok(esc.includes(F.poFluxoZoomPasso(.36, 1)), 'e o resultado pousa na escada');
  assert.ok(esc.includes(F.poFluxoZoomPasso(.36, -1)), 'nas duas direcoes');
  // lixo nunca sai da faixa
  [null, undefined, NaN, 'abc', 0, -3, 99].forEach(v => {
    const r = F.poFluxoZoomPasso(v, 1);
    assert.ok(r >= piso && r <= teto, 'lixo (' + String(v) + ') nao escapa da faixa: ' + r);
  });
}

// --- ajuste a tela: o numero que faz o grafo caber
{
  // cabe folgado: NAO amplia (ler o texto a 150% sem pedir seria pior)
  assert.equal(F.poFluxoZoomAjuste(500, 300, 1100, 630), 1, 'grafo que cabe fica no tamanho natural');
  // a largura e o gargalo
  const z1 = F.poFluxoZoomAjuste(3000, 500, 1100, 630);
  assert.ok(z1 < 1 && 3000 * z1 <= 1100, 'limitado pela largura, o grafo passa a caber: ' + z1);
  // a altura e o gargalo
  const z2 = F.poFluxoZoomAjuste(800, 2800, 1100, 630);
  assert.ok(z2 < 1 && 2800 * z2 <= 630, 'limitado pela altura, o grafo passa a caber: ' + z2);
  // o MENOR dos dois manda: cabe nas duas direcoes ao mesmo tempo
  const z3 = F.poFluxoZoomAjuste(3000, 2800, 1100, 630);
  assert.ok(3000 * z3 <= 1100 && 2800 * z3 <= 630, 'cabe nas duas direcoes: ' + z3);
  assert.ok(z3 <= z1 && z3 <= z2, 'e e o menor dos dois limites');
  /* O ajuste tem piso PROPRIO, mais baixo que o da escada manual. Com o piso
     da escada (25%) um grafo alto nao caberia, e o botao "caber na tela"
     mentiria -- que e exatamente a reclamacao que este zoom existe para
     resolver. Num grafo absurdo cabe o quanto der e segue rolando. */
  const z4 = F.poFluxoZoomAjuste(90000, 90000, 1100, 630);
  assert.ok(z4 > 0 && z4 < F.poFluxoZoomEscada()[0], 'num grafo absurdo o ajuste desce abaixo da escada: ' + z4);
  assert.ok(z4 >= .05, 'mas nao vira po: ' + z4);
  // e no caso REAL (o grafo semeado, ~3000x1400) ele cabe de verdade
  const zr = F.poFluxoZoomAjuste(3000, 1400, 1100, 630);
  assert.ok(3000 * zr <= 1100 && 1400 * zr <= 630, 'o grafo semeado cabe na area util: ' + zr);
  assert.ok(zr >= .2, 'e numa escala em que ainda se ve a forma do fluxo: ' + zr);
  // medida indisponivel (o container ainda nao foi medido) = tamanho natural
  [[0, 630], [1100, 0], [NaN, 630], [null, null]].forEach(p => {
    assert.equal(F.poFluxoZoomAjuste(3000, 2800, p[0], p[1]), 1,
      'sem medida de tela (' + String(p[0]) + 'x' + String(p[1]) + ') fica em 1, nunca 0');
  });
  // grafo sem medida tambem nao divide por zero
  assert.equal(F.poFluxoZoomAjuste(0, 0, 1100, 630), 1, 'grafo sem medida fica em 1');
}

// --- o palco: tamanho JA escalado, para a rolagem bater com o que se ve
{
  const p = F.poFluxoZoomPalco(3000, 1400, .5);
  assert.equal(p.w, 1500, 'largura do palco = largura do grafo x escala');
  assert.equal(p.h, 700, 'altura do palco = altura do grafo x escala');
  const n = F.poFluxoZoomPalco(3000, 1400, 1);
  assert.deepEqual([n.w, n.h], [3000, 1400], 'em 1 o palco e o proprio grafo');
  const z = F.poFluxoZoomPalco(0, 0, .5);
  assert.ok(z.w >= 0 && z.h >= 0 && isFinite(z.w) && isFinite(z.h), 'nunca devolve NaN');
}

// --- a barra de controle
{
  const esc = F.poFluxoZoomEscada();
  const b = F.poFluxoZoomBarra(1);
  ['menos', 'mais', 'ajustar', 'natural'].forEach(a =>
    assert.ok(b.includes('data-zoom="' + a + '"'), 'a barra tem o controle ' + a));
  assert.ok(/100\s*%/.test(b), 'a barra diz a escala em porcentagem: ' + b);
  assert.ok(F.poFluxoZoomBarra(.35).includes('35'), 'e acompanha a escala: ' + F.poFluxoZoomBarra(.35));
  // arredonda, nao imprime 36.666666%
  assert.ok(!/\d\.\d/.test(F.poFluxoZoomBarra(1 / 3)), 'a porcentagem e inteira: ' + F.poFluxoZoomBarra(1 / 3));
  // nas bordas o botao que nao faz nada aparece desligado
  assert.ok(/ disabled/.test(tagZoom(F.poFluxoZoomBarra(esc[esc.length - 1]), 'mais')), 'no teto, o + fica desligado');
  assert.ok(!/ disabled/.test(tagZoom(F.poFluxoZoomBarra(esc[esc.length - 1]), 'menos')), 'e o - segue aceso');
  assert.ok(/ disabled/.test(tagZoom(F.poFluxoZoomBarra(esc[0]), 'menos')), 'no piso, o - fica desligado');
  assert.ok(!/ disabled/.test(tagZoom(F.poFluxoZoomBarra(esc[0]), 'mais')), 'e o + segue aceso');
  // escala fora da escada (vinda do ajuste) nao desliga os dois
  const fora = F.poFluxoZoomBarra(.36);
  assert.ok(!/ disabled/.test(tagZoom(fora, 'mais')) && !/ disabled/.test(tagZoom(fora, 'menos')),
    'num valor intermediario os dois seguem acesos');
  assert.ok(!b.includes('<script'), 'nada de script na barra');
}

// --- o canvas entrega as medidas que o zoom precisa, e o palco em volta
{
  const f = { card_inicial: 'a', cards: [
    { id: 'a', tipo: 'texto', titulo: 'A', x: 0, y: 0, proximo: 'b' },
    { id: 'b', tipo: 'fim', titulo: 'B', x: 900, y: 400 }] };
  const h = F.poFluxoCanvas(f);
  assert.ok(h.includes('class="fl-palco"'), 'o canvas vem dentro de um palco');
  const m = h.match(/data-largura="(\d+)"[^>]*data-altura="(\d+)"/);
  assert.ok(m, 'o canvas publica largura e altura em data-: ' + h.slice(0, 300));
  const larg = Number(m[1]), alt = Number(m[2]);
  assert.ok(larg > 900 && alt > 400, 'e as medidas cobrem o card mais distante: ' + larg + 'x' + alt);
  // as medidas do data- sao as MESMAS do style, senao o ajuste calcula por um
  // tamanho e o navegador desenha outro
  assert.ok(h.includes('width:' + larg + 'px;height:' + alt + 'px'),
    'o data- e o style dizem o mesmo tamanho');
  assert.ok(h.indexOf('class="fl-palco"') < h.indexOf('class="fl-canvas"'), 'o palco envolve o canvas');
  // fluxo vazio nao inventa palco
  assert.ok(!F.poFluxoCanvas({ cards: [] }).includes('fl-palco'), 'fluxo sem card nao desenha palco');
}

// --- PONTO DE CHAMADA: a fiacao, nao so as funcoes puras
{
  // o clique trata data-zoom (sem isto os botoes sao enfeite)
  assert.ok(/closest\(\s*'\[data-zoom\]'\s*\)/.test(semComentario), 'poFluxoClique acha o controle por [data-zoom]');
  assert.ok(/poFluxoZoomAcao\(/.test(semComentario.replace(pega('poFluxoZoomAcao'), '')),
    'e chama poFluxoZoomAcao');
  // a acao cobre os quatro controles
  const acao = pega('poFluxoZoomAcao');
  ['menos', 'mais', 'ajustar', 'natural'].forEach(a =>
    assert.ok(acao.includes("'" + a + "'"), 'poFluxoZoomAcao trata ' + a));
  // o render desenha a barra e aplica a escala
  const render = pega('poFluxoRender');
  assert.ok(/poFluxoZoomAplica\(/.test(render), 'o render aplica a escala (senao abre sempre em 1)');
  // a escala mora numa variavel de topo, inicializada como "ainda nao escolhida"
  assert.ok(/^let PO_FLUXO_ZOOM = null;$/m.test(semComentario),
    'PO_FLUXO_ZOOM nasce null = ajustar a tela na primeira pintura');
  // a roda do mouse com Ctrl, que e o gesto que todo mundo tenta primeiro
  assert.ok(/wheel/.test(semComentario), 'a roda do mouse esta ligada');
  assert.ok(/ctrlKey/.test(semComentario), 'e so com Ctrl, para a rolagem normal seguir rolando');
}


/* ---- poFluxoZoomAplica COM O DOM EM DUBLE ----

   Ate aqui o zoom tinha trava de FONTE ("o render chama poFluxoZoomAplica"),
   e trava de fonte se contorna movendo a palavra de lugar. Este bloco executa
   a funcao e olha o que chegou ao DOM, comparando com as funcoes puras: assim
   um calculo certo aplicado no elemento errado -- ou no estilo errado -- cai.  */
{
  const palcoFalso = (lg, al, dispW, dispH) => {
    const canvas = {
      style: {},
      getAttribute: k => (k === 'data-largura' ? String(lg) : k === 'data-altura' ? String(al) : null),
    };
    const palco = { style: {} };
    const zoomEl = { outerHTML: '<div class="fl-zoom">ANTIGA</div>' };
    const pai = { querySelector: s => (s === '.fl-zoom' ? zoomEl : null) };
    const rol = {
      clientWidth: dispW, clientHeight: dispH, parentNode: pai,
      querySelector: s => (s === '.fl-canvas' ? canvas : s === '.fl-palco' ? palco : null),
      addEventListener() {},
    };
    const document = {
      querySelector: s => (s === '.fl-rolagem' ? rol : null),
      querySelectorAll: () => [],
    };
    const api = new Function('document', ESC + src +
      '; return {poFluxoZoomAplica, poFluxoZoomAcao, poFluxoZoomRoda,' +
      ' z(){return PO_FLUXO_ZOOM}, pousa(v){PO_FLUXO_ZOOM=v}};')(document);
    return Object.assign(api, { canvas, palco, zoomEl });
  };
  const escalaDe = el => Number((String(el.style.transform).match(/scale\(([\d.]+)\)/) || [0, 0])[1]);

  // 1) primeira pintura (escala nula): calcula o que cabe e aplica
  {
    const a = palcoFalso(3000, 1400, 1100, 630);
    a.poFluxoZoomAplica(null);
    const esperado = F.poFluxoZoomAjuste(3000, 1400, 1100, 630);
    assert.equal(escalaDe(a.canvas), esperado, 'aplica a escala que o ajuste calculou');
    assert.equal(a.z(), esperado, 'e guarda a escala em PO_FLUXO_ZOOM');
    const p = F.poFluxoZoomPalco(3000, 1400, esperado);
    assert.equal(a.palco.style.width, p.w + 'px', 'o palco recebe a largura escalada');
    assert.equal(a.palco.style.height, p.h + 'px', 'e a altura escalada');
    // o grafo cabe de verdade na area medida
    assert.ok(3000 * esperado <= 1100 && 1400 * esperado <= 630, 'e o resultado cabe na area');
    // a barra foi repintada com a escala nova
    assert.ok(!a.zoomEl.outerHTML.includes('ANTIGA'), 'a barra do zoom e repintada');
    assert.ok(a.zoomEl.outerHTML.includes(String(Math.round(esperado * 100)) + '%'),
      'e mostra a escala aplicada: ' + a.zoomEl.outerHTML);
  }

  // 2) escala explicita: nao recalcula
  {
    const a = palcoFalso(3000, 1400, 1100, 630);
    a.poFluxoZoomAplica(1);
    assert.equal(escalaDe(a.canvas), 1, '100% aplica 1, ainda que nao caiba');
    assert.equal(a.palco.style.width, '3000px', 'e o palco volta ao tamanho cru');
  }

  // 3) os quatro controles mexem na escala pelo caminho certo
  {
    const a = palcoFalso(3000, 1400, 1100, 630);
    a.poFluxoZoomAplica(1);
    a.poFluxoZoomAcao('menos');
    assert.equal(a.z(), F.poFluxoZoomPasso(1, -1), 'menos desce um degrau');
    a.poFluxoZoomAcao('mais');
    assert.equal(a.z(), 1, 'e mais volta');
    a.poFluxoZoomAcao('ajustar');
    assert.equal(a.z(), F.poFluxoZoomAjuste(3000, 1400, 1100, 630), 'ajustar mede e cabe');
    a.poFluxoZoomAcao('natural');
    assert.equal(a.z(), 1, 'natural volta a 100%');
    const antes = a.z();
    a.poFluxoZoomAcao('inventado');
    assert.equal(a.z(), antes, 'acao desconhecida nao mexe em nada');
  }

  // 4) a roda do mouse: so com Ctrl, e com preventDefault so nesse caso
  {
    const a = palcoFalso(3000, 1400, 1100, 630);
    a.poFluxoZoomAplica(1);
    let barrou = 0;
    a.poFluxoZoomRoda({ ctrlKey: false, deltaY: -1, preventDefault: () => barrou++ });
    assert.equal(a.z(), 1, 'roda SEM Ctrl nao da zoom');
    assert.equal(barrou, 0, 'e nao barra a rolagem normal da pagina');
    a.poFluxoZoomRoda({ ctrlKey: true, deltaY: -1, preventDefault: () => barrou++ });
    assert.equal(a.z(), F.poFluxoZoomPasso(1, 1), 'roda para cima com Ctrl aumenta');
    assert.equal(barrou, 1, 'e barra o zoom do navegador');
    a.poFluxoZoomRoda({ ctrlKey: true, deltaY: 1, preventDefault: () => barrou++ });
    assert.ok(a.z() < F.poFluxoZoomPasso(1, 1), 'para baixo diminui');
    a.poFluxoZoomRoda(null);
    assert.ok(isFinite(a.z()), 'evento nulo nao explode');
  }

  // 5) area sem medida (a vista do canvas esta escondida no celular) = 100%, nunca 0
  {
    const a = palcoFalso(3000, 1400, 0, 0);
    a.poFluxoZoomAplica(null);
    assert.equal(a.z(), 1, 'sem area medida fica em 100%, senao o fluxo sumiria');
    assert.equal(escalaDe(a.canvas), 1, 'e o canvas nao recebe scale(0)');
  }

  // 6) sem canvas na tela (a vista e a lista) nao lanca
  {
    const vazio = { querySelector: () => null, querySelectorAll: () => [] };
    const api = new Function('document', ESC + src +
      '; return {poFluxoZoomAplica, z(){return PO_FLUXO_ZOOM}};')(vazio);
    api.poFluxoZoomAplica(null);
    assert.equal(api.z(), null, 'sem canvas a escala segue indefinida, e nada quebra');
  }
}

/* ====================== TASK 7: excluir opcao, desfazer e aviso de orfao ====================== */

// remover devolve a lista sem a opcao, sem mexer nas outras
const opsT7 = [{ id: 'a', rotulo: 'A', destino: 'x' }, { id: 'b', rotulo: 'B', destino: 'y' }];
assert.deepEqual(F.poFluxoRemoveOpcao(opsT7, 0), [opsT7[1]], 'remove a primeira');
assert.deepEqual(F.poFluxoRemoveOpcao(opsT7, 1), [opsT7[0]], 'remove a ultima');
assert.deepEqual(F.poFluxoRemoveOpcao(opsT7, 9), opsT7, 'indice fora nao muda nada');
assert.deepEqual(F.poFluxoRemoveOpcao(opsT7, -1), opsT7, 'indice negativo nao muda nada');
assert.deepEqual(F.poFluxoRemoveOpcao(opsT7, 'x'), opsT7, 'indice que nao e numero nao muda nada');
assert.equal(opsT7.length, 2, 'e nao muta a lista original');
// o indice e o da gaveta: conta so as entradas VALIDAS, e o lixo passa intacto
const sujaT7 = ['lixo', { id: 'o1', rotulo: 'A' }, null, { id: 'o2', rotulo: 'B' }];
assert.deepEqual(F.poFluxoRemoveOpcao(sujaT7, 1), ['lixo', sujaT7[1], null], 'indice 1 e a SEGUNDA opcao valida (o2), nao a posicao crua');
assert.deepEqual(F.poFluxoRemoveOpcao(JSON.stringify(opsT7), 0), [opsT7[1]], 'opcoes como texto JSON');
assert.deepEqual(F.poFluxoRemoveOpcao(null, 0), [], 'null vira lista vazia');
assert.deepEqual(F.poFluxoOpcoesSem(opsT7.concat([{ id: 'c', rotulo: 'C' }]), [2, 0, 0, 'x', -3, 77]), [opsT7[1]],
  'varios indices, repetido e lixo ignorados');
assert.deepEqual(F.poFluxoOpcoesSem(opsT7.concat([{ id: 'c', rotulo: 'C' }]), [0, 2]), [opsT7[1]], 'e na ordem crescente tambem (tirar a 0 nao desloca a 2)');
assert.deepEqual(F.poFluxoOpcoesSem(opsT7, undefined), opsT7, 'sem indices nada sai');

// orfao: o destino que ninguem mais alcanca
const cardsT7 = { m: { id: 'm', tipo: 'botoes', opcoes: opsT7 }, x: { id: 'x', tipo: 'fim' }, y: { id: 'y', tipo: 'fim' } };
assert.deepEqual(F.poFluxoOrfaos('m', [opsT7[1]], cardsT7), ['x'], 'x ficou sem ninguem apontando');
assert.deepEqual(F.poFluxoOrfaos('m', [], cardsT7), ['x', 'y'], 'tirando as duas, os dois ficam');
assert.deepEqual(F.poFluxoOrfaos('m', opsT7, cardsT7), [], 'sem remover nada, ninguem fica orfao');
// destino que OUTRO card tambem alcanca nao e orfao (por proximo, fallback, sem_resposta ou opcao)
for (const campoT7 of ['proximo', 'fallback', 'sem_resposta']) {
  const c2 = Object.assign({}, cardsT7, { n: { id: 'n', tipo: 'texto', [campoT7]: 'x' } });
  assert.deepEqual(F.poFluxoOrfaos('m', [opsT7[1]], c2), [], 'x segue alcancavel por ' + campoT7 + ' de n');
}
assert.deepEqual(F.poFluxoOrfaos('m', [opsT7[1]], Object.assign({}, cardsT7, { n: { id: 'n', tipo: 'botoes', opcoes: [{ id: 'q', rotulo: 'Q', destino: 'x' }] } })), [],
  'e por opcao de outro card');
// o proprio card tambem pode manter o destino por outra seta, ou por outra opcao
assert.deepEqual(F.poFluxoOrfaos('m', [opsT7[1]], Object.assign({}, cardsT7, { m: { id: 'm', tipo: 'botoes', opcoes: opsT7, fallback: 'x' } })), [],
  'o fallback do proprio card segura o destino');
assert.deepEqual(F.poFluxoOrfaos('m', [opsT7[1], { id: 'c', rotulo: 'C', destino: 'x' }], cardsT7), [],
  'outra opcao do proprio card para o mesmo destino segura');
// o card de entrada do fluxo nunca fica "sem entrada"
assert.deepEqual(F.poFluxoOrfaos('m', [opsT7[1]], cardsT7, 'x'), [], 'o card inicial e a porta do fluxo');
// lista de cards (a forma que a tela tem) funciona igual ao mapa
assert.deepEqual(F.poFluxoOrfaos('m', [opsT7[1]], Object.values(cardsT7)), ['x'], 'aceita a lista de cards');
// degenerados nao lancam
for (const ruim of [null, undefined, {}, 'x', 5]) assert.deepEqual(F.poFluxoOrfaos('m', [], ruim), [], 'cards degenerado: ' + JSON.stringify(ruim));
assert.deepEqual(F.poFluxoOrfaos('nao-existe', [], cardsT7), [], 'card que nao existe');
assert.deepEqual(F.poFluxoOrfaos('m', [opsT7[1]], { m: cardsT7.m, y: cardsT7.y }), [], 'destino que nem existe no fluxo nao e citado');

// a trava de seguranca continua: a tela nunca escreve o id da opcao
assert.ok(!/\bid\s*:/.test(semCom(pega('poFluxoRemoveOpcao'))), 'remover nao escreve id de opcao');
assert.ok(!/\bid\s*:/.test(semCom(pega('poFluxoOpcoesSem'))), 'nem a que remove varias');
assert.ok(!/\bid\s*:/.test(semCom(pega('poFluxoCardFinal'))), 'nem a que monta o card final');
assert.ok(/\bid\s*:/.test(pega('poFluxoOpcoes')), 'GUARDA: o padrao `id:` casa onde existe (o teste acima pode falhar)');

// o aviso: o que a gaveta diz depois de excluir
const cardsAv = { m: { id: 'm', tipo: 'botoes', opcoes: opsT7 }, x: { id: 'x', tipo: 'fim', titulo: XSS }, y: { id: 'y', tipo: 'fim', titulo: 'Fim Y' } };
assert.equal(F.poFluxoAvisoRemocao(cardsAv.m, [], cardsAv), '', 'nada removido, nada a dizer');
const av = F.poFluxoAvisoRemocao(cardsAv.m, [0], cardsAv);
assert.ok(av.includes('Opção removida') && av.includes('data-acao="desfazer"'), 'diz que removeu e oferece Desfazer');
assert.ok(av.includes('ficará sem entrada') && av.includes(ESCAPADO) && !av.includes('<script'), 'nomeia o card que fica sem entrada, escapado');
assert.ok(!av.includes('Fim Y'), 'e so o que ficou sem entrada');
assert.ok(av.includes('Nenhum card foi apagado'), 'avisa e NAO apaga');
const av2 = F.poFluxoAvisoRemocao(cardsAv.m, [0], Object.assign({}, cardsAv, { n: { id: 'n', proximo: 'x' } }));
assert.ok(av2.includes('Opção removida') && !av2.includes('sem entrada'), 'sem orfao, so a remocao e o Desfazer');
assert.ok(av2.includes('data-acao="desfazer"'), 'o Desfazer vem mesmo sem orfao');
assert.ok(F.poFluxoAvisoRemocao(cardsAv.m, [0, 1], cardsAv).includes('Opções removidas'), 'no plural, quando sao varias');

// o patch: remover entra pelo MESMO poFluxoPatch, e so mexe em `opcoes`
const cardR = { id: 'a', tipo: 'botoes', opcoes: [{ id: 'sair', rotulo: 'Velho', destino: 'b', descricao: 'd' }, { id: 'o2', rotulo: 'Dois', destino: 'c' }] };
const ptR = F.poFluxoPatch(cardR, { remover: [0] });
assert.deepEqual(Object.keys(ptR), ['opcoes'], 'remover sozinho grava so opcoes');
assert.deepEqual(ptR.opcoes, [cardR.opcoes[1]], 'a outra opcao passa intacta, com id, destino e tudo');
const ptR2 = F.poFluxoPatch(cardR, { rotulos: ['X', 'Y'], remover: [0] });
assert.deepEqual(ptR2.opcoes, [{ id: 'o2', rotulo: 'Y', destino: 'c' }], 'o rotulo digitado vai para a opcao CERTA mesmo com a outra removida');
assert.equal(cardR.opcoes.length, 2, 'o card original nao e mutado');
assert.deepEqual(F.poFluxoPatch(cardR, { remover: [] }).opcoes, cardR.opcoes, 'lista vazia de remocoes nao remove nada');
assert.deepEqual(Object.keys(F.poFluxoPatch(cardR, { remover: 'tudo' })), [], 'remover que nao e lista e ignorado');
assert.deepEqual(Object.keys(F.poFluxoPatch(cardR, Object.assign({}, lixo, { remover: [0] }))).sort(), ['lembrete_ativo', 'lembrete_texto', 'opcoes', 'texto'],
  'com lixo em v, as chaves seguem as mesmas quatro');
// poFluxoCardFinal: o card COMO FICARA, para o bloqueio dos 3 botoes
assert.equal(F.poFluxoOpcoes(F.poFluxoCardFinal(cardR, { remover: [0] }).opcoes).length, 1, 'o card final tem 1 opcao');
assert.equal(F.poFluxoCardFinal(cardR, { texto: 'x' }), cardR, 'sem mexer em opcoes, e o proprio card');
assert.equal(cardR.opcoes.length, 2, 'e nunca muta o original');

// o que VAI AO BANCO, com o fonte inteiro e o sb duble
{
  const reg = await salvaCom(cardR, Object.assign({}, lixo, { remover: [0] }));
  assert.deepEqual(Object.keys(reg.enviado).sort(), QUATRO, 'excluir NAO abre chave nova no que vai ao banco');
  assert.deepEqual(reg.enviado.opcoes, [{ id: 'o2', rotulo: 'Dois', destino: 'c' }], 'e a opcao removida nao vai (o unico rotulo do lixo era da removida)');
  for (const proibida of ['tipo', 'proximo', 'fallback', 'sem_resposta', 'x', 'y', 'id', 'titulo', 'ordem', 'fluxo_id']) {
    assert.ok(!(proibida in reg.enviado), 'o banco nao recebe ' + proibida);
  }
  const so = await salvaCom(cardR, { remover: [1] });
  assert.deepEqual(Object.keys(so.enviado), ['opcoes'], 'so a remocao: so opcoes');
  assert.deepEqual(so.enviado.opcoes, [cardR.opcoes[0]], 'e o id da que ficou segue como estava');
  assert.deepEqual(so.filtro, { id: 'a' }, 'na linha do card');
  // 4 botoes: o bloqueio olha o card COMO FICARA. Excluir um resolve; nao excluir segue recusado.
  const quatro = { id: 'q', tipo: 'botoes', opcoes: op(4) };
  await assert.rejects(() => salvaCom(quatro, { texto: 'x' }), /no máximo 3/, 'continua recusando 4 botoes');
  assert.ok((await salvaCom(quatro, { remover: [3] })).enviado, 'excluir um dos 4 deixa salvar');
  await assert.rejects(() => salvaCom(quatro, { remover: [9] }), /no máximo 3/, 'indice que nao remove nada nao libera');
}

/* a leitura do DOM: remover entra por UM lugar, e nenhuma outra chave nasce.
   `atalhos` entrou na Tarefa 7, e a lista segue FECHADA: cada chave daqui tem
   de ter um par em poFluxoPatch, senao a gaveta le algo que nunca e gravado -
   e a cliente edita um campo que o Salvar ignora, sem aviso. */
assert.deepEqual([...semCom(pega('poFluxoLeGaveta')).matchAll(/\bv\.(\w+)\s*=/g)].map(m => m[1]).sort(),
  ['atalhos', 'lembrete_ativo', 'lembrete_texto', 'remover', 'rotulos', 'texto'], 'a leitura da gaveta preenche so estas seis chaves');
assert.deepEqual(leGaveta(mk({}, {})), {}, 'sem nada removido, `remover` nem aparece');

// a gaveta: um botao de excluir por opcao (e so onde ha opcao)
{
  const gv = F.poFluxoGaveta({ id: 'a', tipo: 'botoes', titulo: 'T', texto: 'x', opcoes: [{ id: 'o1', rotulo: 'A', destino: 'p' }, { id: 'o2', rotulo: 'B', destino: 'q' }] });
  assert.equal(conta(gv, 'data-acao="excluir-opcao"'), 2, 'um botao de excluir por opcao');
  assert.ok(gv.includes('data-i="0"') && gv.includes('data-i="1"'), 'cada um sabe a sua posicao');
  assert.ok(gv.includes('data-aviso-remocao'), 'e ha o lugar do aviso e do Desfazer');
  assert.ok(gv.includes('type="button"'), 'botao de excluir nao envia nada');
  const sem = F.poFluxoGaveta({ id: 'a', tipo: 'texto', titulo: 'T', texto: 'x' });
  assert.ok(!sem.includes('excluir-opcao'), 'card sem opcao nao tem botao de excluir');
  // o rotulo segue no mesmo formato que o teste de alinhamento le
  assert.deepEqual([...gv.matchAll(/data-campo="rotulo" value="([^"]*)"/g)].map(m => m[1]), ['A', 'B'], 'os campos de rotulo seguem iguais');
}

// o Desfazer so existe enquanto ha o que desfazer: zera ao abrir e ao fechar (o salvar reabre)
assert.ok(/PO_FLUXO_REMOV = \[\]/.test(corpo('poFluxoFecha')), 'fechar a gaveta zera as remocoes e some o Desfazer');
assert.ok(/PO_FLUXO_REMOV = \[\]/.test(corpo('poFluxoAbre')), 'abrir (e o salvar reabre) zera de novo');
assert.ok(!/PO_FLUXO_REMOV = \[\]/.test(corpo('poFluxoMarca')), 'GUARDA: o padrao nao casa em qualquer funcao');
assert.ok(/poFluxoAbre\(id\)/.test(corpo('poFluxoGavetaSalva')), 'e o salvar reabre a gaveta, de onde o Desfazer sai');
{
  const gs = corpo('poFluxoGavetaSalva');
  assert.ok(gs.indexOf('PO_FLUXO_SALVANDO = true') < gs.indexOf('await poFluxoSalva('), 'o Desfazer para ANTES de ir ao servidor');
  assert.equal(conta(gs, 'PO_FLUXO_SALVANDO = false'), 2, 'e volta no erro (nada foi salvo) e depois de reabrir a gaveta');
  assert.ok(gs.lastIndexOf('PO_FLUXO_SALVANDO = false') > gs.lastIndexOf('poFluxoAbre(id)'), 'mas so DEPOIS de reabrir, sem janela para desfazer o que ja foi salvo');
}
assert.ok(/PO_FLUXO_REMOV/.test(corpo('poFluxoLeGaveta')), 'o que foi excluido chega ao salvar pela leitura da gaveta');
assert.ok(!/\.(delete|insert|upsert)\(/.test(semComentario), 'excluir opcao nunca apaga linha: so edita o card');

// COMPORTAMENTO do excluir e do desfazer, com a gaveta duble (sem rede)
{
  const cardsB = [{ id: 'm', tipo: 'botoes', opcoes: opsT7 }, { id: 'x', tipo: 'fim', titulo: 'Card X' }, { id: 'y', tipo: 'fim', titulo: 'Card Y' }];
  const linhas = [{ hidden: false }, { hidden: false }];
  const alvo = { innerHTML: '' };
  const g = { querySelector: s => (s === '[data-aviso-remocao]' ? alvo : (/^\[data-opcao="(\d)"\]$/.test(s) ? linhas[Number(RegExp.$1)] : null)) };
  const api = new Function('document', 'CARDS', ESC + src + '; PO_FLUXOS=[{id:"f",cards:CARDS}]; PO_FLUXO_SEL="f"; PO_FLUXO_CARD="m";' +
    ' return {poFluxoOpcaoExclui, poFluxoOpcaoDesfaz, poFluxoFecha, poFluxoLeGaveta, rem(){return PO_FLUXO_REMOV}, salvando(v){PO_FLUXO_SALVANDO=v}};'
  )({ querySelector: () => null, querySelectorAll: () => [] }, cardsB);
  api.poFluxoOpcaoExclui(g, 0);
  assert.equal(linhas[0].hidden, true, 'excluir esconde a linha');
  assert.deepEqual(api.rem(), [0]);
  assert.deepEqual(api.poFluxoLeGaveta(mk({}, {})), { remover: [0] }, 'e o que foi excluido chega ao salvar pela leitura da gaveta');
  assert.ok(alvo.innerHTML.includes('Opção removida') && alvo.innerHTML.includes('Card X'), 'e mostra o aviso do orfao');
  api.poFluxoOpcaoExclui(g, 0);
  assert.deepEqual(api.rem(), [0], 'excluir a mesma duas vezes nao duplica');
  api.poFluxoOpcaoDesfaz(g);
  assert.equal(linhas[0].hidden, false, 'desfazer devolve a linha');
  assert.deepEqual(api.rem(), []); assert.equal(alvo.innerHTML, '', 'e o aviso some junto');
  api.poFluxoOpcaoDesfaz(g);
  assert.deepEqual(api.rem(), [], 'desfazer sem nada excluido nao lanca nem inventa');
  api.poFluxoOpcaoExclui(g, 1);
  api.salvando(true);
  api.poFluxoOpcaoDesfaz(g);
  assert.equal(linhas[1].hidden, true, 'durante o salvar o Desfazer nao desfaz (ja foi para o servidor)');
  api.poFluxoOpcaoExclui(g, 0);
  assert.equal(linhas[0].hidden, false, 'e excluir tambem para');
  api.salvando(false);
  api.poFluxoFecha();
  assert.deepEqual(api.rem(), [], 'fechar a gaveta zera as remocoes');
  api.poFluxoOpcaoExclui(g, 9);
  assert.deepEqual(api.rem(), [], 'linha que nao existe nao entra');
}

/* ====================== TASK 7, rodada de correcao 1 ====================== */

// (1) O ALINHAMENTO: a k-esima linha que a gaveta desenha e a k-esima opcao que o remover conta.
//     Hoje isso vale porque poFluxoOpcoes e poFluxoRemoveOpcao usam o mesmo predicado; se um dos dois mudar
//     sozinho, a cliente apaga um botao que nao escolheu. Lista deliberadamente suja, com tudo que e
//     `object` (lista vazia) e tudo que nao e.
{
  const suja2 = ['lixo', { id: 'o1', rotulo: 'R1', destino: 'd1' }, null, 7, { id: 'o2', rotulo: 'R2' }, undefined, [], true,
    { id: 'o3', rotulo: 'R3' }, '', { id: 'o4', rotulo: 'R4' }];
  const linhasDesenhadas = [...F.poFluxoGaveta({ id: 'a', tipo: 'botoes', titulo: 'T', texto: 'x', opcoes: suja2 })
    .matchAll(/data-campo="rotulo" value="([^"]*)"/g)].map(m => m[1]);
  assert.ok(linhasDesenhadas.length >= 4, 'GUARDA: a lista suja tem varias linhas desenhadas, o laco abaixo nao e vazio: ' + linhasDesenhadas.length);
  linhasDesenhadas.forEach((rot, k) => {
    const depois = F.poFluxoRemoveOpcao(suja2, k);
    assert.equal(depois.length, suja2.length - 1, 'remover a linha ' + k + ' tira exatamente uma entrada');
    assert.ok(!depois.some(o => o && o.rotulo === rot), 'a linha ' + k + ' (' + rot + ') desenhada e a que o remover tira');
    assert.equal(depois.filter(o => o && typeof o === 'object').length, linhasDesenhadas.length - 1, 'so ela saiu');
  });
}

// (4)+(5) o contador de botoes, ao vivo, e a mensagem que diz como resolver
assert.equal(F.poFluxoContagem(3, 3), '<p class="fl-dica">3 de 3 botões.</p>', 'dentro do limite: so a dica');
assert.equal(F.poFluxoContagem(2, null), '', 'lista nao tem teto: nada a contar');
const cont4 = F.poFluxoContagem(4, 3);
assert.ok(cont4.includes('4 de 3 botões') && cont4.includes('fl-aviso') && cont4.includes('Exclua'), 'acima do limite: avisa e diz que excluir um resolve');
assert.ok(F.poFluxoBloqueio({ tipo: 'botoes', opcoes: op(4) }).includes('Exclua'), 'o bloqueio do salvar tambem diz como resolver');
assert.ok(F.poFluxoGaveta({ id: 'a', tipo: 'botoes', titulo: 'T', texto: 'x', opcoes: op(4) }).includes('data-contagem'), 'a gaveta tem o lugar do contador');

// (3) A SEQUENCIA INTEIRA, rodando: excluir, salvar e so entao desfazer. E os caminhos em que o salvar quebra no meio.
{
  const mkG = () => {
    const linhas = [0, 1, 2, 3].map(() => ({ hidden: false }));
    const alvo = { innerHTML: '' }, cont = { innerHTML: '' };
    const g = { innerHTML: '', hidden: true, onclick: null, classList: { toggle() {} }, addEventListener() {}, querySelectorAll: () => [],
      querySelector: s => (s === '[data-aviso-remocao]' ? alvo : s === '[data-contagem]' ? cont : s === '[data-acao="salvar"]' ? { disabled: false }
        : (/^\[data-opcao="(\d)"\]$/.test(s) ? linhas[Number(RegExp.$1)] : null)) };
    return { g, linhas, alvo, cont };
  };
  const fx = (cards) => [mkFluxo({ cards, card_inicial: 'm' })];
  const quatro = [{ id: 'm', tipo: 'botoes', titulo: 'M', texto: 't', opcoes: [0, 1, 2, 3].map(i => ({ id: 'o' + i, rotulo: 'B' + i, destino: i === 0 ? 'x' : null })) },
    { id: 'x', tipo: 'fim', titulo: 'Card X' }];

  // contador ao vivo: 4 de 3 -> 3 de 3 ao excluir, 4 de 3 ao desfazer
  {
    const a = ambiente({ conferir: JSON_(200, { ok: true, problemas: [] }) }, fx(quatro));
    const t = mkG(); a.els['#fl-gaveta'] = t.g;
    a.poFluxoAbre('m');
    a.poFluxoOpcaoExclui(t.g, 3);
    assert.ok(t.cont.innerHTML.includes('3 de 3 botões') && !t.cont.innerHTML.includes('fl-aviso'), 'excluir um dos 4 atualiza o contador na hora: ' + t.cont.innerHTML);
    a.poFluxoOpcaoDesfaz(t.g);
    assert.ok(t.cont.innerHTML.includes('4 de 3 botões') && t.cont.innerHTML.includes('Exclua'), 'e desfazer devolve o aviso');
  }

  // excluir, salvar, desfazer: o Desfazer nao existe mais
  {
    const a = ambiente({ conferir: JSON_(200, { ok: true, problemas: [] }) }, fx(quatro));
    const t = mkG(); a.els['#fl-gaveta'] = t.g;
    a.poFluxoAbre('m');
    a.poFluxoOpcaoExclui(t.g, 0);
    assert.ok(t.alvo.innerHTML.includes('data-acao="desfazer"') && t.alvo.innerHTML.includes('Card X'), 'antes de salvar: Desfazer e aviso de orfao');
    await a.poFluxoGavetaSalva();
    assert.deepEqual(a.rem(), [], 'salvou: nada mais a desfazer');
    assert.equal(a.salvando(), false, 'e a gaveta nao fica travada');
    assert.equal(t.alvo.innerHTML, '', 'o aviso com o botao Desfazer sumiu da tela');
    a.poFluxoOpcaoDesfaz(t.g);
    assert.equal(t.linhas[0].hidden, true, 'e desfazer depois de salvar nao ressuscita nada');
  }

  // o salvar quebra DEPOIS de gravar (render lanca): nada fica travado nem desfazivel
  {
    const a = ambiente({ conferir: JSON_(200, { ok: true, problemas: [] }) }, fx(quatro));
    const t = mkG(); a.els['#fl-gaveta'] = t.g;
    a.els['#fluxo-lista'] = { set innerHTML(v) { throw new Error('render quebrou'); }, get innerHTML() { return ''; }, querySelector: () => null };
    a.poFluxoAbre('m');
    a.poFluxoOpcaoExclui(t.g, 0);
    await assert.rejects(() => a.poFluxoGavetaSalva(), /render quebrou/);
    assert.equal(a.salvando(), false, 'render que lanca nao deixa o salvar travado');
    assert.deepEqual(a.rem(), [], 'nem um Desfazer vivo de algo ja salvo');
    assert.equal(t.alvo.innerHTML, '', 'e o botao some da tela');
  }

  // o salvar grava e a gaveta nao reabre (o card sumiu no recarregar): mesmo resultado
  {
    const semM = [{ id: 'x', tipo: 'fim', titulo: 'Card X' }];
    const a = ambiente({ conferir: JSON_(200, { ok: true, problemas: [] }), ler: JSON_(200, { ok: true, fluxos: [mkFluxo({ cards: semM })] }) }, fx(quatro));
    const t = mkG(); a.els['#fl-gaveta'] = t.g;
    a.poFluxoAbre('m');
    a.poFluxoOpcaoExclui(t.g, 0);
    await a.poFluxoGavetaSalva();
    assert.equal(a.salvando(), false, 'abrir que retorna cedo nao deixa travado');
    assert.deepEqual(a.rem(), [], 'nem com Desfazer vivo');
    assert.equal(t.alvo.innerHTML, '');
  }

  // sem salvar, o Desfazer tira a ultima excluida
  {
    const a = ambiente({}, fx(quatro));
    const t = mkG(); a.els['#fl-gaveta'] = t.g;
    a.poFluxoAbre('m');
    [0, 1, 2, 3].forEach(i => a.poFluxoOpcaoExclui(t.g, i));
    a.poFluxoOpcaoDesfaz(t.g);
    assert.deepEqual(a.rem(), [0, 1, 2], 'desfazer tira a ultima excluida');
  }
}

/* Task 6: o campo de mensagem da gaveta nasceu com uma linha em alguns aparelhos.
   A gaveta emite rows="7", mas o corpo dela e uma coluna flex com overflow:auto, onde
   o textarea encolhe; a altura inicial tem de vir do CSS. A altura minima vale so para
   o textarea: o rotulo da opcao e um <input class="fl-campo"> e nao pode ficar alto. */
{
  const todas = regrasTodas(css);
  const area = todas.find(r => r.sel === 'textarea.fl-campo');
  assert.ok(area, 'existe a regra textarea.fl-campo');
  assert.ok(/min-height:\s*\d+px/.test(area.corpo), 'o textarea da gaveta tem altura minima, senao nasce com uma linha');
  assert.ok(/resize:\s*vertical/.test(todas.find(r => r.sel === '.fl-campo').corpo), 'e segue redimensionavel na vertical');
  assert.ok(!todas.some(r => r.sel === '.fl-campo' && /min-height/.test(r.corpo)),
    'a altura minima nao vaza para o <input class="fl-campo"> do rotulo da opcao');
  // guarda: o <input class="fl-campo"> existe de fato no JS, senao a assercao acima prova nada
  assert.ok(/<input type="text" class="fl-campo"/.test(src), 'o input com .fl-campo existe no fluxo.js');
}

/* Task 8: o canvas distingue o caminho de volta (destino a esquerda ou na mesma coluna
   da origem) do de avanco. Todo caminho era o mesmo azul e um grafo de vinte cards
   virava emaranhado. */
{
  const g = {card_inicial:'a', cards:[
    {id:'a',tipo:'botoes',titulo:'A',x:0,y:0,opcoes:[{id:'1',rotulo:'vai',destino:'b'}]},
    {id:'b',tipo:'botoes',titulo:'B',x:600,y:0,opcoes:[{id:'2',rotulo:'volta',destino:'a'}]}]};
  const h8 = F.poFluxoCanvas(g);
  const tags = h8.match(/<path class="fl-seta[^>]*>/g) || [];
  assert.equal(tags.length, 2, 'guarda: o canvas desenha as duas setas do grafo de teste');
  const de = id => tags.find(t => t.includes('data-de="' + id + '"'));
  assert.ok(de('b') && /fl-seta--volta/.test(de('b')), 'a seta que volta para a esquerda vem marcada');
  assert.ok(de('a') && !/fl-seta--volta/.test(de('a')), 'e a que avanca nao');
  // a classe base fica nas duas: o estilo comum nao depende da marca de volta
  assert.ok(tags.every(t => /class="fl-seta[ "]/.test(t)), 'as duas seguem com a classe base fl-seta');
  // CSS: o retorno tem traco proprio DENTRO do @media do canvas, depois da base (mesma especificidade)
  const base = dentro.indexOf('.fl-seta{'), volta = dentro.indexOf('.fl-seta--volta{');
  assert.ok(base >= 0, 'guarda: a regra base .fl-seta esta dentro do @media');
  assert.ok(volta > base, '.fl-seta--volta vem dentro do @media e DEPOIS da base, senao a base vence');
  assert.ok(/\.fl-seta--volta\{[^}]*stroke-dasharray/.test(dentro), 'o retorno e tracejado');
  assert.ok(/\.fl-seta--volta\{[^}]*stroke:/.test(dentro), 'e tem cor propria');
  assert.ok(!/stroke-dasharray/.test(dentro.slice(base, volta)), 'o avanco segue solido (a base nao tem traco)');
}

/* O contador e a dica descrevem a MESMA lista de variaveis. Uma frase escrita a mao
   num dos dois ficava dizendo "nome" depois de {nome} sair do sistema. Agora os dois
   saem de poFluxoVariaveis(), e esta lista e amarrada ao servidor (WA_FLUXO_VAR_MAX). */
{
  const vars = F.poFluxoVariaveis();
  const php = readFileSync(new URL('../lib/wa-fluxo.php', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const m = php.match(/const WA_FLUXO_VAR_MAX\s*=\s*\[([^\]]*)\]/);
  assert.ok(m, 'guarda: a tabela do servidor foi encontrada');
  const srv = {};
  for (const x of m[1].matchAll(/'(\w+)'\s*=>\s*(\d+)/g)) srv[x[1]] = Number(x[2]);
  assert.ok(Object.keys(srv).length >= 1, 'guarda: a tabela do servidor nao esta vazia');
  assert.deepEqual(Object.fromEntries(vars.map(v => [v.nome, v.max])), srv, 'o painel conhece exatamente as variaveis (e tamanhos) do servidor');
  /* {destino} nomeada, e nao so coberta pelo deepEqual acima: ela e a
     variavel que a Tarefa 6 acrescentou, e e por ela que a cliente escreve
     "ainda nao temos data para a {destino}" na gaveta. Uma assercao com o
     nome dentro diz qual quebrou quando quebrar. */
  assert.ok(vars.some(v => v.nome === 'destino' && v.max === 40), '{destino} no espelho do painel, com teto de 40');
  const contador = F.poFluxoContador('', 100).texto;
  const gav = F.poFluxoGaveta({ id: 'x', tipo: 'texto', titulo: 'T', texto: '' });
  const dica = (gav.match(/<p class="fl-dica">Use [^<]*<\/p>/) || [''])[0];
  assert.ok(dica, 'guarda: a dica das variaveis aparece na gaveta');
  // O artigo nao tem par no PHP: variavel nova sem `art` (ou com art vazio) imprimiria
  // "undefined maior x" na tela. Cada entrada precisa de um artigo de verdade.
  vars.forEach(v => {
    assert.ok(typeof v.art === 'string' && v.art.trim() !== '', 'a variavel ' + v.nome + ' tem artigo nao vazio');
    // Sem `sup` proprio, {datas} sairia como "as maior datas" na tela.
    assert.ok(typeof v.sup === 'string' && v.sup.trim() !== '', 'a variavel ' + v.nome + ' tem superlativo nao vazio');
  });
  assert.ok(!/undefined|null/.test(contador + dica), 'o contador e a dica nao imprimem undefined/null');
  // DERIVADA da lista, nao cravada: cravar a frase de duas variaveis so
  // deixa o teste vermelho quando entra a terceira, sem dizer o que ha de
  // errado. Assim ela confere a concordancia de cada entrada viva.
  const juntar = l => (l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1] : l.join(''));
  assert.ok(contador.includes(juntar(vars.map(v => v.art + ' ' + v.sup + ' ' + v.nome))), 'o contador concorda com cada variavel: ' + contador);
  assert.ok(dica.includes(juntar(vars.map(v => v.art + ' ' + v.nome)) + '.'), 'e a dica tambem: ' + dica);
  /* {datas} e vazia em 6 dos 7 roteiros do catalogo (so roteiro semanal
     tem datas do mes). Sem este aviso, quem escreve o card manda
     "As proximas saidas sao:" e mais nada ao cliente. */
  assert.ok(/\{datas\}[^<]*Sa[ií]das semanais/.test(dica), 'a dica avisa que {datas} so vale para o semanal: ' + dica);
  vars.forEach(v => {
    assert.ok(dica.includes('{' + v.nome + '}'), 'a dica cita {' + v.nome + '}');
    assert.ok(contador.includes(v.nome), 'o contador cita ' + v.nome);
  });
  /* Sem repeticao: a dica pode citar a mesma variavel duas vezes (uma na
     lista, outra para explicar quando ela vale). O que a guarda existe
     para impedir e a dica citar variavel que NAO existe mais. */
  assert.deepEqual([...new Set([...dica.matchAll(/\{(\w+)\}/g)].map(x => x[1]))], vars.map(v => v.nome),
    'a dica cita so as variaveis vivas, na ordem');
  assert.ok(!/\bnome\b/.test(contador + dica) || vars.some(v => v.nome === 'nome'), 'nenhuma das duas fala de uma variavel que nao existe mais (nome)');
}

/* ============================================================
   TAREFA 7: O EDITOR DE ATALHOS NA GAVETA

   O atalho e a resposta ao publico desta agencia: 60+, que DIGITA em vez de
   tocar no botao. Ate aqui ele existia no motor, no validador e no
   simulador, e so podia ser montado por SQL - ou seja, nao existia para a
   cliente. Esta secao e o que o torna dela.

   Tres regras de desenho que este bloco trava, cada uma por um defeito que
   ja aconteceu neste subsistema:
   1. O `config` do card e MESCLADO, nunca substituido. Um card `lista` tem
      `config.fonte=roteiros` e um `marca` tem a whitelist dele; trocar o
      objeto inteiro apagaria isso em silencio, e o card pararia de funcionar
      sem ninguem mexer nele.
   2. O padrao do CSS vem ANTES do @media (mesma especificidade: vence a
      ultima declarada). Foi assim que a barra de zoom ficou invisivel em
      toda largura com dois testes verdes.
   3. O limite de caracteres nao bloqueia o Salvar, so o Publicar - e a
      forma do atalho quem julga e o validador (regra 17), nunca esta tela.
============================================================ */

/* ---------- os tres tipos, espelhados do PHP ---------- */
assert.deepEqual(F.poAtalhoTipos(), ['palavras', 'roteiro', 'destino', 'encerrado'],
  'os tres tipos de atalho, na mesma ordem do PHP');
{
  const php = le('../lib/wa-fluxo.php');
  const m = php.match(/const WA_ATALHO_TIPOS\s*=\s*\[([^\]]*)\]/);
  assert.ok(m, 'guarda: a lista do servidor foi encontrada');
  const srv = [...m[1].matchAll(/'([a-z_]+)'/g)].map(x => x[1]);
  assert.deepEqual(F.poAtalhoTipos(), srv, 'a lista do painel e EXATAMENTE a do servidor, na mesma ordem');
}

/* ---------- a secao na gaveta ---------- */
const cardsAt = [
  { id: 'bv', tipo: 'botoes', titulo: 'Boas-vindas', texto: 'Oi?', opcoes: op(1), config: {} },
  { id: 'pdf', tipo: 'pdf', titulo: 'Manda o PDF', texto: 'Segue.', opcoes: [], config: {} },
  { id: 'hum', tipo: 'humano', titulo: 'Atendimento', texto: 'Ja chamo.', opcoes: [], config: {} },
];
{
  const g = F.poFluxoGaveta(cardsAt[0], cardsAt, 'bv');
  assert.ok(/data-atalhos/.test(g), 'a gaveta de um card que espera tem a secao de atalhos');
  assert.ok(/data-acao="add-atalho"/.test(g), 'com o botao de adicionar');
  /* Card sem atalho nenhum abre a secao SEM linha: so o convite. Desenhar
     uma linha em branco faria a cliente achar que o card tem um atalho que
     nao tem - e, salvo assim, ele bloquearia a publicacao pela regra 17. */
  assert.ok(!/data-atalho="0"/.test(g), 'card sem atalhos nao desenha linha nenhuma');
  assert.ok(/Nenhum atalho neste card/.test(g), 'e diz isso em vez de deixar um vazio');

  /* Card que NAO le frase nenhuma nao ganha a secao: ali o atalho seria
     configuracao morta, e a cliente acharia que configurou algo. */
  assert.ok(!/data-atalhos/.test(F.poFluxoGaveta(cardsAt[1], cardsAt, 'bv')),
    'card de PDF nao tem secao de atalhos: ninguem le frase nele');
  /* Mas o card INICIAL tem, mesmo nao esperando resposta: e nele que a
     PRIMEIRA frase da conversa e lida (ponto 1, Tarefa 5). */
  const gi = F.poFluxoGaveta(Object.assign({}, cardsAt[1], { id: 'ini' }), cardsAt.concat([{ id: 'ini', tipo: 'pdf', titulo: 'Ini', texto: 'x', opcoes: [], config: {} }]), 'ini');
  assert.ok(/data-atalhos/.test(gi), 'o card inicial tem a secao mesmo sem esperar resposta');
}

/* Um card que JA tem atalhos desenha os campos preenchidos, em ordem. */
{
  const c = Object.assign({}, cardsAt[0], { config: { atalhos: [
    { tipo: 'palavras', palavras: ['atendente', 'pessoa'], destino: 'hum', saudacao: '' },
    { tipo: 'roteiro', palavras: [], destino: 'pdf', saudacao: 'Já te mando.' },
  ] } });
  const g = F.poFluxoGaveta(c, cardsAt, 'bv');
  const linhas = g.match(/data-atalho="\d+"/g) || [];
  assert.equal(linhas.length, 2, 'duas linhas, uma por atalho');
  assert.ok(/value="atendente, pessoa"/.test(g), 'as palavras voltam juntas, separadas por virgula');
  assert.ok(/value="Já te mando\."/.test(g), 'a saudacao volta no campo dela');
  assert.ok(g.indexOf('data-atalho="0"') < g.indexOf('data-atalho="1"'),
    'na ORDEM em que a cliente os colocou: o primeiro que casa vence, entao a ordem e dado');

  /* O destino sai de um SELETOR com os cards do fluxo, nao de um campo de
     texto: atalho e aresta do grafo, e id digitado a mao e a forma mais facil
     de apontar para um card que nao existe - que a regra 17 bloqueia depois,
     com a cliente sem saber o que escrever. */
  assert.ok(/data-campo="at-destino"/.test(g), 'o destino e um seletor');
  assert.ok(/<option value="hum"[^>]*>Atendimento</.test(g), 'com os cards do fluxo, pelo TITULO que ela ve');
  assert.ok(/<option value="hum" selected>/.test(g), 'e o destino gravado vem selecionado');
  const sec = g.slice(g.indexOf('data-atalhos'));
  assert.ok(!/<option value="bv"/.test(sec),
    'o proprio card nao e opcao de destino: o atalho levaria a ele mesmo');

  /* Destino que foi APAGADO do fluxo nao desaparece do seletor em silencio:
     ele vira uma opcao que diz o que aconteceu. Sem isso o campo voltaria em
     "escolha o card" e a cliente nao saberia que o atalho perdeu a ponta -
     a regra 17 bloqueia a publicacao e ela nao entenderia por que. */
  const gf = F.poFluxoGaveta(Object.assign({}, cardsAt[0], { config: { atalhos: [
    { tipo: 'palavras', palavras: ['x'], destino: 'sumiu', saudacao: '' }] } }), cardsAt, 'bv');
  assert.ok(/<option value="sumiu" selected>card que não existe mais</.test(gf),
    'destino apagado do fluxo aparece dito, nao em branco');

  /* Tipo que saiu da lista do servidor tambem e dito, pelo mesmo motivo. */
  const gt = F.poFluxoGaveta(Object.assign({}, cardsAt[0], { config: { atalhos: [
    { tipo: 'antigo', palavras: [], destino: 'hum', saudacao: '' }] } }), cardsAt, 'bv');
  assert.ok(/<option value="antigo" selected>antigo \(não existe mais\)</.test(gt),
    'tipo fora da lista aparece dito');
}

/* ---------- a leitura do DOM, no ponto de chamada ---------- */
{
  const leG = new Function(src + '; return poFluxoLeGaveta;')();
  const campo = (v, extra) => Object.assign({ value: v }, extra);
  const linha = mapa => ({ querySelector: sel => mapa[sel] || null });
  const mk2 = (mapa, todos) => ({ querySelector: s => mapa[s] || null, querySelectorAll: s => todos[s] || [] });

  const l0 = linha({ '[data-campo="at-tipo"]': campo('palavras'), '[data-campo="at-destino"]': campo('hum'),
                     '[data-campo="at-palavras"]': campo(' atendente , pessoa ,, '), '[data-campo="at-saudacao"]': campo(' Oi! ') });
  const l1 = linha({ '[data-campo="at-tipo"]': campo('roteiro'), '[data-campo="at-destino"]': campo('pdf'),
                     '[data-campo="at-palavras"]': campo(''), '[data-campo="at-saudacao"]': campo('') });
  const lido = leG(mk2({ '[data-campo="texto"]': campo('T'), '[data-atalhos]': {} },
                        { '[data-atalho]': [l0, l1] }));
  assert.deepEqual(lido.atalhos, [
    { tipo: 'palavras', palavras: ['atendente', 'pessoa'], destino: 'hum', saudacao: 'Oi!' },
    { tipo: 'roteiro', palavras: [], destino: 'pdf', saudacao: '' },
  ], 'le cada linha, apara e descarta pedaco vazio entre virgulas');

  /* A secao existe e esta VAZIA: a cliente excluiu todos. Isso tem de chegar
     como lista vazia, nao como "nao mexeu" - senao excluir o ultimo atalho
     nunca gravaria. */
  const vazio = leG(mk2({ '[data-atalhos]': {} }, { '[data-atalho]': [] }));
  assert.deepEqual(vazio.atalhos, [], 'secao vazia vira lista vazia, e nao ausencia');

  /* Secao NAO desenhada (card de PDF): a chave nem aparece. E a mesma regra
     do resto da gaveta - campo que nao foi desenhado nao entra. */
  assert.ok(!('atalhos' in leG(mk2({}, {}))), 'card sem a secao nao manda a chave');
  assert.deepEqual(leG(mk2({}, {})), {}, 'e segue devolvendo objeto vazio');
}

/* ---------- o patch: MESCLA o config, nunca o substitui ---------- */
{
  const antes = { id: 'l1', tipo: 'lista', config: { fonte: 'roteiros' }, opcoes: [] };
  const p = F.poFluxoPatch(antes, { atalhos: [{ tipo: 'destino', palavras: [], destino: 'hum', saudacao: '' }] });
  assert.equal(p.config.fonte, 'roteiros',
    'o que ja estava no config sobrevive: um card lista sem fonte=roteiros para de montar a lista');
  assert.deepEqual(p.config.atalhos, [{ tipo: 'destino', palavras: [], destino: 'hum', saudacao: '' }],
    'e os atalhos entram ao lado');

  /* Linha que a cliente adicionou e nao preencheu nao vira atalho: ela
     clicou em Adicionar e mudou de ideia. */
  const p2 = F.poFluxoPatch(antes, { atalhos: [{ tipo: 'palavras', palavras: [], destino: '', saudacao: '' }] });
  assert.deepEqual(p2.config ? p2.config.atalhos : [], [], 'linha em branco e descartada');

  /* Nada mudou: o patch nao carrega config. Sem isso, todo salvamento de
     card que espera reescreveria o config a toa. */
  const comAt = { id: 'x', tipo: 'botoes', config: { atalhos: [{ tipo: 'roteiro', palavras: [], destino: 'pdf', saudacao: '' }] }, opcoes: [] };
  const p3 = F.poFluxoPatch(comAt, { atalhos: [{ tipo: 'roteiro', palavras: [], destino: 'pdf', saudacao: '' }] });
  assert.ok(!('config' in p3), 'atalhos iguais aos que ja estao gravados nao viram patch');

  /* Excluir o ultimo GRAVA a lista vazia. */
  const p4 = F.poFluxoPatch(comAt, { atalhos: [] });
  assert.deepEqual(p4.config.atalhos, [], 'excluir o ultimo atalho grava lista vazia');

  /* A forma do atalho quem julga e o validador, nao esta tela: um tipo que
     nao existe passa pelo patch e e recusado no Publicar, com a frase da
     regra 17 na tela. Julgar aqui faria a tela aprovar o que o servidor
     recusa (ou o contrario). */
  const p5 = F.poFluxoPatch(antes, { atalhos: [{ tipo: 'inventado', palavras: ['x'], destino: 'hum', saudacao: '' }] });
  assert.equal(p5.config.atalhos[0].tipo, 'inventado', 'o patch nao julga o tipo: quem julga e a regra 17');
}

/* ---------- a saudacao: quem decide e ser CARD DE ENTRADA ----------
   DEFEITO QUE SO A TELA MOSTROU. A condicao era "espera resposta", e o card
   de boas-vindas e as duas coisas: ele espera E e a entrada. A gaveta dele
   dizia "aqui ela e ignorada" embaixo de uma saudacao que SAI - mandando a
   cliente apagar justamente o texto que o cliente le primeiro. Os dois
   testes de presenca passavam verdes. */
{
  const comAt = { config: { atalhos: [{ tipo: 'roteiro', palavras: [], destino: 'hum', saudacao: 'Oi!' }] } };
  const entrada = F.poFluxoGaveta(Object.assign({}, cardsAt[0], comAt), cardsAt, 'bv');
  const meio = F.poFluxoGaveta(Object.assign({}, cardsAt[0], comAt), cardsAt, 'outro');

  assert.ok(!/ela é ignorada/.test(entrada),
    'no card de ENTRADA a gaveta nao diz que a saudacao e ignorada: ali ela e o que o cliente le primeiro');
  assert.ok(/ela é ignorada/.test(meio),
    'e num card do meio da conversa diz, porque ali ela nao sai mesmo');
  assert.ok(/PRIMEIRA frase/.test(entrada), 'o card de entrada explica que ali o robo le a primeira frase');
  assert.ok(!/PRIMEIRA frase/.test(meio), 'e o do meio nao');
  /* Um card que e entrada E espera resposta recebe as DUAS explicacoes: as
     duas sao verdade nele. */
  assert.ok(/não for um dos botões/.test(entrada), 'card de entrada que tambem espera explica as duas coisas');

  /* O placeholder segue a mesma regra, senao ele contradiz o aviso logo
     acima dele. */
  assert.ok(/placeholder="Oi! Já te mando o roteiro\."/.test(entrada), 'na entrada o campo da saudacao sugere um exemplo');
  assert.ok(/placeholder="só vale no card de entrada"/.test(meio), 'e no meio diz que ali ela nao vale');
}

/* ---------- o campo de palavras diz a verdade sobre o TIPO da linha ---------- */
{
  const g1 = F.poFluxoGaveta(Object.assign({}, cardsAt[0], { config: { atalhos: [
    { tipo: 'palavras', palavras: [], destino: 'hum', saudacao: '' }] } }), cardsAt, 'bv');
  const g2 = F.poFluxoGaveta(Object.assign({}, cardsAt[0], { config: { atalhos: [
    { tipo: 'roteiro', palavras: [], destino: 'hum', saudacao: '' }] } }), cardsAt, 'bv');
  assert.ok(/placeholder="atendente, pessoa, humano"/.test(g1), 'no tipo de palavras o campo sugere palavras');
  assert.ok(/placeholder="só vale no tipo de palavras"/.test(g2),
    'e nos outros dois ele diz que nao vale, em vez de sugerir palavras que o robo ignoraria');
}

/* ---------- trocar o tipo REDESENHA a linha, no ponto de chamada ----------
   Sem isto a linha ficaria dizendo uma coisa (o placeholder do tipo antigo) e
   valendo outra ate o proximo Salvar. */
{
  const abre = pega('poFluxoAbre');
  /* TRAVA NO PONTO DE CHAMADA. A funcao pura aceita os tres argumentos e
     todos os testes acima a chamam com eles - mas quem abre a gaveta de
     verdade e esta linha, e chamando-a com o card sozinho a secao sumiria do
     card de entrada e o seletor de destino ficaria sem nenhuma opcao, com a
     funcao pura intacta e a suite verde. E o mesmo defeito que ja deixou o
     filtro `wa_id` da conversa sumir: a funcao travada e o chamador livre. */
  assert.ok(/poFluxoGaveta\(card, f \? f\.cards : \[\], f \? f\.card_inicial : null\)/.test(abre),
    'a gaveta e aberta COM os cards do fluxo e o card inicial, nunca so com o card');
  assert.ok(/g\.onchange = function/.test(abre), 'a gaveta ouve a troca do seletor');
  assert.ok(/at-tipo/.test(abre) && /poFluxoAtalhoTipoMuda\(g\)/.test(abre),
    'e so a troca do TIPO redesenha a secao');
  const add = pega('poFluxoAtalhoAdd'), exc = pega('poFluxoAtalhoExclui');
  assert.ok(/poFluxoAtalhoRedesenha/.test(add) && /poFluxoAtalhoRedesenha/.test(exc),
    'adicionar e excluir passam pelo MESMO redesenho: e o que mantem data-atalho contiguo');
  assert.ok(/PO_FLUXO_SALVANDO/.test(add) && /PO_FLUXO_SALVANDO/.test(exc),
    'e os dois ficam parados durante o salvar, como o excluir de opcao');
  /* O redesenho le a TELA, nunca o card gravado: ler o banco faria a linha
     recem-digitada sumir no primeiro clique em Adicionar - o mesmo defeito
     que o editor de datas teve em 05/11. */
  assert.ok(/poFluxoLeGaveta\(g\)\.atalhos/.test(add), 'o Adicionar parte do que esta na tela, nao do que esta gravado');
  assert.ok(/poFluxoLeGaveta\(g\)\.atalhos/.test(exc), 'o Excluir tambem');
}

/* ---------- CSS: o padrao vem ANTES do @media ---------- */
{
  const iPadrao = css.indexOf('.fl-atalho{');
  assert.ok(iPadrao >= 0, 'a linha do atalho tem estilo proprio');
  const iPrimeiroMq = css.indexOf('@media');
  assert.ok(iPrimeiroMq >= 0 && iPadrao < iPrimeiroMq,
    'e o padrao (celular) vem ANTES de qualquer @media: mesma especificidade, vence a ultima declarada');
  assert.ok(/\.fl-atalhos\{/.test(css), 'e a secao tambem');
}

/* ---------- a trava de largura de tela segue valendo ---------- */
/* (ja conferida acima para o arquivo todo: o fluxo.js nao le largura de tela
   fora de poFluxoZoomAplica. Esta secao nao abriu excecao nenhuma, e e isto
   que a assercao de cima passa a cobrir tambem.) */

/* ---------- cache-buster ---------- */
{
  const lock = JSON.parse(le('../painel/assets-lock.json'));
  assert.ok(lock['fluxo.js'].v >= 24, 'o ?v= do fluxo.js subiu com esta tarefa (esta em ' + lock['fluxo.js'].v + ')');
  assert.ok(lock['fluxo.css'].v >= 10, 'e o do fluxo.css tambem (esta em ' + lock['fluxo.css'].v + ')');
}


/* ---------- desvio do roteiro de saidas semanais (09/11/2026) ----------
   `config.se_semanal` e uma saida como o `proximo`: aparece na lista do card,
   vira seta no canvas e conta no alcance (senao o card do Peru, alcancado so
   por ele, apareceria como orfao). */
{
  assert.equal(F.poFluxoSemanal({ config: { se_semanal: 'sem' } }), 'sem');
  assert.equal(F.poFluxoSemanal({ config: '{"se_semanal":"sem"}' }), 'sem', 'config em texto (como vem do banco)');
  assert.equal(F.poFluxoSemanal({ config: {} }), null);
  assert.equal(F.poFluxoSemanal({}), null);
  const cMarca = { id: 'm', tipo: 'marca', titulo: 'Marca interesse', proximo: 'dt', config: { se_semanal: 'sem' } };
  const mapa = { dt: { id: 'dt', titulo: 'A data serve?' }, sem: { id: 'sem', titulo: 'Saídas semanais' } };
  const html = F.poFluxoCard(cMarca, mapa);
  assert.ok(html.includes('Se o roteiro tiver saídas semanais') && html.includes('Saídas semanais'), 'o card lista o desvio');
  const canvas = F.poFluxoCanvas({ card_inicial: 'm', cards: [
    Object.assign({ x: 0, y: 0 }, cMarca),
    { id: 'dt', tipo: 'botoes', titulo: 'A data serve?', x: 320, y: 0 },
    { id: 'sem', tipo: 'botoes', titulo: 'Saídas semanais', x: 320, y: 400 }] });
  const semDesvio = F.poFluxoCanvas({ card_inicial: 'm', cards: [
    Object.assign({ x: 0, y: 0 }, cMarca, { config: {} }),
    { id: 'dt', tipo: 'botoes', titulo: 'A data serve?', x: 320, y: 0 },
    { id: 'sem', tipo: 'botoes', titulo: 'Saídas semanais', x: 320, y: 400 }] });
  assert.ok(conta(canvas, '<path') === conta(semDesvio, '<path') + 1, 'o desvio vira uma seta a mais no canvas');
  const cards = [cMarca, { id: 'x', tipo: 'botoes', opcoes: [{ id: 'o', rotulo: 'O', destino: 'sem' }] }, { id: 'sem', tipo: 'botoes' }];
  assert.deepEqual(F.poFluxoOrfaos('x', [], cards, 'm'), [], 'o desvio conta como entrada: tirar o botao nao deixa o card orfao');
}
console.log('test-fluxo-painel OK');
