/* ============================================================
   Fluxo do robo: o que o robo faz no WhatsApp, card por card.

   Esta e a LISTA, o caminho primario: a Lais usa o painel no celular, entao
   o fluxo e uma coluna de cards, cada um com o tipo, o titulo, uma previa do
   texto e as saidas NOMEADAS (o titulo do card de destino, nunca o id).
   O desenho em canvas do desktop, a gaveta de edicao e o Publicar/Ligar
   vem em outras tarefas.

   Tudo que vem do banco entra na tela por esc(): titulo, texto, rotulo de
   opcao e nome de fluxo sao escritos pela cliente, e as mensagens do
   wa_fluxo_valida (PHP) interpolam esse texto sem escapar - certo la, onde e
   string; aqui e DOM.

   As funcoes puras sao extraidas do fonte pelos testes (new Function), entao
   NENHUMA constante de topo de arquivo pode ser dependencia delas: a lista de
   tipos mora DENTRO de poFluxoTipos(), como o catalogo em textos.js.

   ATENCAO: o esc() da casa (app.js) NAO escapa a aspa simples. Todo atributo
   HTML emitido aqui usa aspas DUPLAS, sempre. Com aspa simples o texto da
   cliente fecharia o atributo (a mesma classe de bug do po_css_url() no PHP).
   Vale em dobro para style="..." e atributos de svg.
============================================================ */

/* Espelho de WA_CARD_TIPOS (lib/wa-fluxo.php), NA MESMA ORDEM. O
   tests/test-wa-fluxo-tipos.mjs le o PHP e compara. O rotulo e o que a cliente
   le: nada de nome tecnico (ir_para_fluxo) na tela. */
function poFluxoTipos() {
  return [
    {tipo:'texto', rotulo:'Mensagem de texto', manda:'Manda um texto e segue para o próximo card.', espera:false},
    {tipo:'botoes', rotulo:'Botões', manda:'Pergunta com até 3 botões e espera a pessoa escolher.', espera:true},
    {tipo:'lista', rotulo:'Lista de opções', manda:'Mostra uma lista para a pessoa escolher e espera a resposta.', espera:true},
    {tipo:'roteiros', rotulo:'Lista de roteiros', manda:'Lista as viagens à venda numeradas e espera a pessoa responder o número ou o nome.', espera:true},
    {tipo:'pdf', rotulo:'Envio do PDF', manda:'Manda o PDF do roteiro e segue para o próximo card.', espera:false},
    {tipo:'marca', rotulo:'Anotar no cadastro', manda:'Não manda nada: anota uma informação na ficha da pessoa.', espera:false},
    {tipo:'ir_para_fluxo', rotulo:'Passar para outro fluxo', manda:'Entrega a conversa para outro fluxo.', espera:false},
    {tipo:'humano', rotulo:'Passar para a equipe', manda:'Chama a equipe e o robô se cala.', espera:false},
    {tipo:'fim', rotulo:'Fim da conversa', manda:'Encerra a conversa.', espera:false},
  ];
}

// Devolve a definicao do tipo, ou null se o PHP/banco trouxer um tipo que a tela nao conhece.
function poFluxoTipo(tipo) {
  const lista = poFluxoTipos();
  for (let i = 0; i < lista.length; i++) if (lista[i].tipo === tipo) return lista[i];
  return null;
}

/* As opcoes de um card, sempre como lista de {id, rotulo, destino}. O banco
   (jsonb) pode devolver lista, texto JSON, null ou lixo: tudo isso vira lista,
   no pior caso vazia. Nunca lanca. */
function poFluxoOpcoes(opcoes) {
  let l = opcoes;
  if (typeof l === 'string') { try { l = JSON.parse(l); } catch (e) { l = []; } }
  if (!Array.isArray(l)) return [];
  const saida = [];
  l.forEach(function (o) {
    if (!o || typeof o !== 'object') return;
    saida.push({
      id: o.id == null ? '' : String(o.id),
      rotulo: o.rotulo == null ? '' : String(o.rotulo),
      destino: o.destino == null || o.destino === '' ? null : String(o.destino),
    });
  });
  return saida;
}

// Primeiras palavras do texto, em uma linha. Devolve texto PURO: quem desenha escapa.
function poFluxoPrevia(texto) {
  if (texto == null) return '';
  const t = String(texto).replace(/\s+/g, ' ').trim();
  return t.length > 140 ? t.slice(0, 140).replace(/\s+\S*$/, '') + '…' : t;
}

/* Um card. `porId` e o mapa id -> card do fluxo, para NOMEAR as saidas.
   Card degenerado (null, sem tipo, tipo que a tela nao conhece) vira card
   marcado, nunca excecao: um card ruim nao pode derrubar a tela inteira. */
function poFluxoCard(card, porId, inicial) {
  const c = card && typeof card === 'object' ? card : {};
  const mapa = porId && typeof porId === 'object' ? porId : {};
  const def = poFluxoTipo(c.tipo);
  const nomeDe = function (id) {
    if (id == null || id === '') return '';
    const d = Object.prototype.hasOwnProperty.call(mapa, id) ? mapa[id] : null;
    if (!d) return '<span class="fl-aviso">o card "' + esc(id) + '" não existe</span>';
    return esc(d.titulo || '(sem título)');
  };
  const saida = function (rotulo, destino) {
    const alvo = destino == null || destino === '' ? '<span class="fl-aviso">sem destino</span>' : nomeDe(destino);
    return '<li class="fl-saida"><span class="fl-saida__rot">' + rotulo + '</span> <span class="fl-saida__seta">→</span> ' + alvo + '</li>';
  };

  const opcoes = poFluxoOpcoes(c.opcoes);
  const saidas = [];
  opcoes.forEach(function (o) { saidas.push(saida(esc(o.rotulo || '(sem nome)'), o.destino)); });
  // Lista dinamica (fonte = roteiros): o proximo so vale DEPOIS de a pessoa escolher.
  let cfg = c.config;
  if (typeof cfg === 'string') { try { cfg = JSON.parse(cfg); } catch (e) { cfg = null; } }
  const dinamica = c.tipo === 'lista' && !!cfg && typeof cfg === 'object' && cfg.fonte === 'roteiros';
  if (c.proximo) saidas.push(saida(dinamica ? 'Depois de escolher' : 'Depois', c.proximo));
  if (poFluxoSemanal(c)) saidas.push(saida('Se o roteiro tiver saídas semanais', poFluxoSemanal(c)));
  if (c.fallback) saidas.push(saida('Não entendeu', c.fallback));
  if (c.sem_resposta) saidas.push(saida('Sem resposta', c.sem_resposta));

  let aviso = '';
  if (!def) aviso = '<p class="fl-aviso">Tipo de card desconhecido: ' + esc(c.tipo == null ? '(vazio)' : c.tipo) + '. O robô não sabe executá-lo.</p>';
  else if (c.tipo === 'botoes' && !opcoes.length) aviso = '<p class="fl-aviso">Este card de botões está sem opções.</p>';

  const previa = poFluxoPrevia(c.texto);
  const editavel = !!def && poFluxoEditavel(c);
  const classe = 'fl-card ' + (inicial ? 'fl-card--inicial ' : '') + (def ? 'fl-card--' + def.tipo : 'fl-card--desconhecido') +
    (editavel ? ' fl-card--editavel' : '');
  return '<article class="' + classe + '" data-card="' + esc(c.id) + '">' +
    '<div class="fl-card__tipo">' + (def ? esc(def.rotulo) : 'Desconhecido') + '</div>' +
    '<h3 class="fl-card__titulo">' + esc(c.titulo || '(sem título)') + '</h3>' +
    (previa ? '<p class="fl-card__previa">' + esc(previa) + '</p>' : '') +
    aviso +
    (saidas.length ? '<ul class="fl-saidas">' + saidas.join('') + '</ul>' : '') +
    (editavel ? '<button type="button" class="fl-card__editar">Editar texto</button>' : '') +
    '</article>';
}

/* O desvio do roteiro de saidas semanais (`config.se_semanal`), ou null. E uma
   saida do card como `proximo`: entra na lista, na seta e no alcance. */
function poFluxoSemanal(c) {
  let cfg = c && c.config;
  if (typeof cfg === 'string') { try { cfg = JSON.parse(cfg); } catch (e) { cfg = null; } }
  const d = cfg && typeof cfg === 'object' ? cfg.se_semanal : null;
  return d == null || d === '' ? null : String(d);
}

// A coluna de cards de um fluxo. O card inicial vem marcado.
function poFluxoLista(fluxo) {
  const f = fluxo && typeof fluxo === 'object' ? fluxo : {};
  const cards = Array.isArray(f.cards) ? f.cards.filter(function (c) { return c && typeof c === 'object'; }) : [];
  if (!cards.length) return '<p class="fl-vazio">Este fluxo ainda não tem cards.</p>';
  const porId = Object.create(null);
  cards.forEach(function (c) { if (c.id != null) porId[c.id] = c; });
  return '<div class="fl-lista">' + cards.map(function (c) {
    return poFluxoCard(c, porId, c.id != null && c.id === f.card_inicial);
  }).join('') + '</div>';
}

/* O canvas do desktop: os mesmos cards, cada um no lugar (x, y) que a semente
   gravou, e um <svg> por baixo com UM segmento por seta. Saida nula ou para
   card que nao existe NAO vira segmento: a seta apontaria para o canto da
   tela e a cliente leria uma ligacao que nao existe.

   x/y PODEM SER NEGATIVOS (a semente grava uma faixa superior com y < 0). Por
   isso o desenho inteiro e DESLOCADO (x - minimo + margem), nunca cortado em
   zero: cortar empilharia cards de y diferente na mesma posicao e esconderia
   um atras do outro, sem erro nenhum.
   x/y que nao sao numero finito (ausente, texto, NaN), ou so um dos dois,
   caem numa grade derivada da ordem: um NaN num style="" apaga o card da tela.

   A altura do no e ESTIMADA pelo conteudo (o JS nao mede DOM): o card mostra
   TODAS as saidas, porque a seta nao tem rotulo. Estimativa generosa de
   proposito. As setas saem e chegam no meio da altura. O controle da curva
   fica a no maximo DX_MAX do card e a margem e maior que isso, entao a curva
   toda cabe no svg (seta "para tras" nao e clipada).
   As medidas moram AQUI DENTRO (constante de topo quebraria o teste). Quem
   mostra isto e quem esconde a lista e o CSS (@media 980px), nao o JS. */
function poFluxoCanvas(fluxo) {
  const f = fluxo && typeof fluxo === 'object' ? fluxo : {};
  const cards = Array.isArray(f.cards) ? f.cards.filter(function (c) { return c && typeof c === 'object'; }) : [];
  if (!cards.length) return '<p class="fl-vazio">Este fluxo ainda não tem cards.</p>';
  const L = 260, FOLGA = 60, POR_LINHA = 3, MARGEM = 120, DX_MAX = 100, LINHA_GRADE = 320, FOLGA_V = 40;
  const num = function (v) {
    if (typeof v === 'string' && v.trim() !== '') v = Number(v);
    return typeof v === 'number' && isFinite(v) ? Math.round(v) : null;
  };
  const porId = Object.create(null);
  cards.forEach(function (c) { if (c.id != null) porId[c.id] = c; });

  // altura estimada: cabecalho + titulo + previa + aviso + UMA linha por saida (ou duas se o texto for longo)
  const alturaDe = function (c) {
    const saidas = poFluxoOpcoes(c.opcoes).map(function (o) {
      return String(o.rotulo || '(sem nome)').length + 12 + (o.destino && porId[o.destino] ? String(porId[o.destino].titulo || '').length : 12);
    });
    [c.proximo, c.fallback, c.sem_resposta].forEach(function (d) {
      if (d != null && d !== '') saidas.push(16 + (porId[d] ? String(porId[d].titulo || '').length : 24));
    });
    [poFluxoSemanal(c)].forEach(function (d) {
      if (d != null) saidas.push(36 + (porId[d] ? String(porId[d].titulo || '').length : 24));
    });
    let h = 28 + 20 + 28 * Math.ceil(String(c.titulo || '(sem título)').length / 20);
    const previa = poFluxoPrevia(c.texto);
    if (previa) h += 8 + 20 * Math.ceil(previa.length / 30);
    h += 44;
    if (poFluxoEditavel(c)) h += 44;   // o botao "Editar texto" (~41px) tambem ocupa o no
    if (saidas.length) h += 20 + saidas.reduce(function (s, n) { return s + 22 * Math.ceil(n / 30); }, 0);
    return Math.max(150, h);
  };

  // 1) posicao crua; o deslocamento sai do minimo dos cards que TEM posicao valida
  const cru = cards.map(function (c) { return { x: num(c.x), y: num(c.y) }; });
  let minX = null, minY = null;
  cru.forEach(function (p) {
    if (p.x === null || p.y === null) return;
    minX = minX === null ? p.x : Math.min(minX, p.x);
    minY = minY === null ? p.y : Math.min(minY, p.y);
  });
  const lugar = cards.map(function (c, i) {
    let x, y;
    if (cru[i].x === null || cru[i].y === null) {
      x = MARGEM + (i % POR_LINHA) * (L + FOLGA);
      y = MARGEM + Math.floor(i / POR_LINHA) * LINHA_GRADE;
    } else {
      x = cru[i].x - minX + MARGEM;
      y = cru[i].y - minY + MARGEM;
    }
    return { x: x, y: y, h: alturaDe(c), i: i };
  });
  /* A semente espaca 200px e o card mede de 150 a ~470: sem isto um cobriria o
     de baixo. Por coluna (mesmo left), de cima para baixo, cada card desce o
     quanto precisar para ficar FOLGA_V abaixo do anterior. Empurrar (e nao
     reespacar a semente) vale tambem quando a cliente edita um texto e o card
     cresce. Largura, altura do svg e ancoras das setas saem DAQUI. */
  const colunas = Object.create(null);
  lugar.forEach(function (p) { (colunas[p.x] = colunas[p.x] || []).push(p); });
  Object.keys(colunas).forEach(function (k) {
    const col = colunas[k].sort(function (m, n) { return m.y - n.y || m.i - n.i; });
    for (let j = 1; j < col.length; j++) col[j].y = Math.max(col[j].y, col[j - 1].y + col[j - 1].h + FOLGA_V);
  });
  const pos = Object.create(null);
  let largura = 0, altura = 0;
  lugar.forEach(function (p) {
    const c = cards[p.i];
    if (c.id != null) pos[c.id] = p;
    largura = Math.max(largura, p.x + L + MARGEM);
    altura = Math.max(altura, p.y + p.h + MARGEM);
  });
  // 2) os nos, ja com o mapa completo
  const nos = cards.map(function (c, i) {
    return '<div class="fl-no" style="left:' + lugar[i].x + 'px;top:' + lugar[i].y + 'px;width:' + L + 'px;height:' + lugar[i].h + 'px">' +
      poFluxoCard(c, porId, c.id != null && c.id === f.card_inicial) + '</div>';
  });

  const setas = [];
  cards.forEach(function (c) {
    if (c.id == null) return;
    const destinos = [];
    poFluxoOpcoes(c.opcoes).forEach(function (o) { destinos.push(o.destino); });
    destinos.push(c.proximo, c.fallback, c.sem_resposta, poFluxoSemanal(c));
    destinos.filter(function (d) {
      return d != null && d !== '' && Object.prototype.hasOwnProperty.call(pos, d);
    }).forEach(function (d) {
      const de = pos[c.id], para = pos[d];
      const x1 = de.x + L, y1 = Math.round(de.y + de.h / 2);
      const x2 = para.x, y2 = Math.round(para.y + para.h / 2);
      const dx = Math.min(DX_MAX, Math.max(40, Math.round(Math.abs(x2 - x1) / 2)));
      /* Retorno = o destino esta na mesma coluna ou a esquerda da origem. */
      const volta = para.x <= de.x;
      setas.push('<path class="fl-seta' + (volta ? ' fl-seta--volta' : '') + '" data-de="' + esc(c.id) + '" data-para="' + esc(d) + '" d="M' + x1 + ' ' + y1 +
        ' C' + (x1 + dx) + ' ' + y1 + ' ' + (x2 - dx) + ' ' + y2 + ' ' + x2 + ' ' + y2 + '" marker-end="url(#fl-ponta)"/>');
    });
  });

  /* O palco carrega o tamanho JA escalado e o canvas publica o tamanho CRU em
     data-: e desse par que o zoom vive (ver poFluxoZoomAplica). O data- tem
     que dizer o MESMO que o style, senao o ajuste calcula por um tamanho e o
     navegador desenha outro. */
  return '<div class="fl-palco" style="width:' + largura + 'px;height:' + altura + 'px">' +
    '<div class="fl-canvas" data-largura="' + largura + '" data-altura="' + altura +
    '" style="width:' + largura + 'px;height:' + altura + 'px">' +
    '<svg class="fl-setas" width="' + largura + '" height="' + altura + '" viewBox="0 0 ' + largura + ' ' + altura + '" aria-hidden="true">' +
    '<defs><marker id="fl-ponta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto">' +
    '<path d="M0 0 L10 5 L0 10 z" class="fl-ponta"/></marker></defs>' + setas.join('') + '</svg>' +
    nos.join('') + '</div></div>';
}

/* ============================================================
   ZOOM DO CANVAS.

   O grafo semeado mede cerca de 3000x1400 e a area util do painel no desktop
   fica em torno de 1100x630: ele NUNCA cabe. Sem zoom, a unica forma de achar
   um card era rolar nas duas direcoes, e nao havia como ver a forma do fluxo.

   A escala vive num `transform: scale()` sobre o `.fl-canvas`, e o `.fl-palco`
   em volta recebe o tamanho JA ESCALADO. O palco e o que faz a rolagem bater
   com o que se ve: `transform` nao muda o espaco que o elemento ocupa no
   layout, entao sem ele o navegador reservaria sempre a area CRUA, e a 35%
   sobraria um vazio de duas telas a direita do fluxo.

   `transform` tambem nao desalinha as setas: elas sao um <svg> DENTRO do
   `.fl-canvas`, logo escalam junto, com as mesmas coordenadas. E o clique no
   card segue funcionando porque o navegador converte as coordenadas.
============================================================ */

// Os degraus do zoom manual. Dentro da funcao, nao em constante de topo: o
// teste extrai cada funcao pura e a roda isolada.
function poFluxoZoomEscada() {
  return [0.25, 0.35, 0.5, 0.67, 0.8, 1, 1.25, 1.5];
}

function poFluxoZoomNum(v) {
  if (typeof v === 'string' && v.trim() !== '') v = Number(v);
  return typeof v === 'number' && isFinite(v) && v > 0 ? v : 0;
}

// Um degrau acima (dir > 0) ou abaixo. Valor fora da escada -- que e o que o
// ajuste a tela produz, como 0.36 -- pousa no degrau vizinho.
function poFluxoZoomPasso(atual, dir) {
  const esc = poFluxoZoomEscada();
  const piso = esc[0], teto = esc[esc.length - 1];
  let z = poFluxoZoomNum(atual) || 1;
  z = Math.min(teto, Math.max(piso, z));
  if (dir > 0) {
    for (let i = 0; i < esc.length; i++) if (esc[i] > z + 1e-9) return esc[i];
    return teto;
  }
  for (let i = esc.length - 1; i >= 0; i--) if (esc[i] < z - 1e-9) return esc[i];
  return piso;
}

/* A escala que faz o grafo caber inteiro na area visivel.

   Arredonda para BAIXO em duas casas: arredondar para cima devolveria uma
   escala em que o ultimo card fica alguns pixels fora, e o botao "caber na
   tela" precisa caber de verdade.

   O piso aqui (0.08) e MENOR que o da escada manual, de proposito: com o piso
   da escada, um grafo alto nao caberia e o botao mentiria. Sem medida de tela
   -- o container ainda nao pintou, ou esta escondido no celular -- devolve 1,
   nunca 0, que esconderia o fluxo inteiro.
   Nunca AMPLIA: ler o texto a 150% sem ter pedido seria pior que o problema. */
function poFluxoZoomAjuste(largura, altura, dispW, dispH) {
  const lg = poFluxoZoomNum(largura), al = poFluxoZoomNum(altura);
  const dw = poFluxoZoomNum(dispW), dh = poFluxoZoomNum(dispH);
  if (!lg || !al || !dw || !dh) return 1;
  const z = Math.min(dw / lg, dh / al);
  if (!isFinite(z) || z <= 0) return 1;
  if (z >= 1) return 1;
  return Math.max(0.08, Math.floor(z * 100) / 100);
}

// O tamanho do palco: o do grafo vezes a escala (ver o cabecalho).
function poFluxoZoomPalco(largura, altura, z) {
  const lg = poFluxoZoomNum(largura), al = poFluxoZoomNum(altura);
  const v = poFluxoZoomNum(z) || 1;
  return { w: Math.round(lg * v), h: Math.round(al * v) };
}

function poFluxoZoomBarra(z) {
  const esc = poFluxoZoomEscada();
  const piso = esc[0], teto = esc[esc.length - 1];
  const v = poFluxoZoomNum(z) || 1;
  const off = function (b) { return b ? ' disabled' : ''; };
  return '<div class="fl-zoom" role="group" aria-label="Tamanho do fluxo na tela">' +
    '<button type="button" class="fl-zoom__b" data-zoom="menos" title="Diminuir"' +
      off(v <= piso + 1e-9) + ' aria-label="Diminuir">&minus;</button>' +
    '<span class="fl-zoom__n" aria-live="polite">' + Math.round(v * 100) + '%</span>' +
    '<button type="button" class="fl-zoom__b" data-zoom="mais" title="Aumentar"' +
      off(v >= teto - 1e-9) + ' aria-label="Aumentar">+</button>' +
    '<button type="button" class="fl-zoom__b fl-zoom__b--txt" data-zoom="ajustar">Caber na tela</button>' +
    '<button type="button" class="fl-zoom__b fl-zoom__b--txt" data-zoom="natural">100%</button>' +
    '<span class="fl-zoom__dica">Ctrl + roda do mouse</span>' +
    '</div>';
}

/* Aplica a escala no DOM. `z` nulo significa "calcule o que cabe", que e o
   estado em que a tela nasce: abrir num fluxo que nao cabe e justamente o
   problema. Mede a area de rolagem AGORA, porque ela depende da janela. */
function poFluxoZoomAplica(z) {
  const rol = document.querySelector('.fl-rolagem');
  const canv = rol ? rol.querySelector('.fl-canvas') : null;
  const palco = rol ? rol.querySelector('.fl-palco') : null;
  if (!canv || !palco) return;
  const lg = Number(canv.getAttribute('data-largura')) || 0;
  const al = Number(canv.getAttribute('data-altura')) || 0;
  const v = (z === null || z === undefined)
    ? poFluxoZoomAjuste(lg, al, rol.clientWidth, rol.clientHeight)
    : (poFluxoZoomNum(z) || 1);
  PO_FLUXO_ZOOM = v;
  canv.style.transform = 'scale(' + v + ')';
  const p = poFluxoZoomPalco(lg, al, v);
  palco.style.width = p.w + 'px';
  palco.style.height = p.h + 'px';
  const barra = rol.parentNode ? rol.parentNode.querySelector('.fl-zoom') : null;
  if (barra) barra.outerHTML = poFluxoZoomBarra(v);
}

function poFluxoZoomAcao(acao) {
  if (acao === 'ajustar') return poFluxoZoomAplica(null);
  if (acao === 'natural') return poFluxoZoomAplica(1);
  if (acao === 'mais') return poFluxoZoomAplica(poFluxoZoomPasso(PO_FLUXO_ZOOM, 1));
  if (acao === 'menos') return poFluxoZoomAplica(poFluxoZoomPasso(PO_FLUXO_ZOOM, -1));
}

/* Ctrl + roda do mouse, que e o gesto que todo mundo tenta primeiro num
   canvas. SEM Ctrl a roda segue rolando a area, que e o comportamento que a
   pessoa espera; por isso o preventDefault mora dentro do if. */
function poFluxoZoomRoda(ev) {
  if (!ev || !ev.ctrlKey) return;
  ev.preventDefault();
  poFluxoZoomAplica(poFluxoZoomPasso(PO_FLUXO_ZOOM, ev.deltaY < 0 ? 1 : -1));
}

/* ============================================================
   A GAVETA DO CARD. Edita EXATAMENTE QUATRO coisas: o texto, o lembrete
   ligado/desligado, o texto do lembrete e o ROTULO de cada opcao. Nada mais.
   Nao escreve identificacao de opcao, tipo, setas, posicao nem estrutura;
   criar e reestruturar fluxo nao e coisa desta tela.
   Dois motivos concretos, nao de estilo:
   - opcao com identificacao "sair", "parar" ou "descadastrar" faria o toque
     no botao DESCADASTRAR o cliente do marketing (o motor trata o id do
     botao); se a tela pudesse escrever essa identificacao, criaria o botao;
   - o card "humano" do grafo e eleito pelo primeiro card daquele tipo na
     ordem de iteracao, e o jsonb nao preserva ordem de chave.
   Por isso poFluxoPatch e poFluxoSalva NAO citam essas palavras (o teste le o
   fonte). A identificacao do card a gravar mora em poFluxoQuem, a parte.
============================================================ */

// Limite de caracteres do texto do card (espelho de WA_FLUXO_LIMITE). null = o tipo nao tem texto.
function poFluxoLimite(tipo) {
  const m = { texto: 4096, botoes: 1024, lista: 1024, roteiros: 4096, pdf: 1024, humano: 4096, fim: 4096 };
  return Object.prototype.hasOwnProperty.call(m, tipo) ? m[tipo] : null;
}

function poFluxoTemTexto(tipo) {
  return poFluxoLimite(tipo) !== null;
}

// O WhatsApp aceita no maximo 3 botoes. Lista nao tem teto aqui. null = sem teto.
function poFluxoMaxOpcoes(tipo) {
  return tipo === 'botoes' ? 3 : null;
}

/* Tamanho do texto DEPOIS da expansao de pior caso: {roteiro} vale 60,
   {data} 40 e {datas} 300 (espelho de WA_FLUXO_VAR_MAX). Conferir o texto cru deixaria passar
   uma frase que estoura o limite so quando o titulo do roteiro e comprido, e ai a
   Meta devolve 400 e o cliente nao recebe nada, em silencio. Variavel que o robo
   nao conhece e removida no envio, entao vale 0. Conta caracteres, nao bytes. */
/* A UNICA lista de variaveis que o painel conhece (espelho de WA_FLUXO_VAR_MAX,
   que o teste confere). O pior caso, a dica e o contador saem todos daqui: frase
   escrita a mao ficava falando de {nome} depois dele sair do sistema. `art` e o artigo e
   `sup` o superlativo de cada nome, para a frase sair em portugues: com um
   'maior' fixo, {datas} viraria "as maior datas". */
function poFluxoVariaveis() {
  return [{ nome: 'roteiro', max: 60, art: 'o', sup: 'maior' },
          { nome: 'data', max: 40, art: 'a', sup: 'maior' },
          { nome: 'datas', max: 300, art: 'as', sup: 'maiores' },
          { nome: 'destino', max: 40, art: 'o', sup: 'maior' },
          { nome: 'apresentacao', max: 400, art: 'a', sup: 'maior' }];
}

/* OS TRES TIPOS DE ATALHO, espelho de WA_ATALHO_TIPOS (lib/wa-fluxo.php), e
   o teste amarra as duas listas na mesma ordem. O atalho e a resposta ao
   publico desta agencia, que tem 60+ e DIGITA em vez de tocar no botao: em
   vez de um card satelite por card que espera, a frase e lida no proprio
   card.

   A ORDEM e dado, nao regra: a cliente reordena na tela. A ordem recomendada
   e esta - pedido explicito por uma pessoa ganha de palpite sobre a frase, e
   roteiro a venda e resposta melhor que "nao temos data". */
function poAtalhoTipos() {
  return ['palavras', 'roteiro', 'destino', 'encerrado'];
}

/* O rotulo de cada tipo, na lingua da cliente. Separado da lista para a
   lista seguir sendo o espelho exato do servidor: rotulo e tela. */
function poAtalhoRotulo(tipo) {
  /* CURTOS DE PROPOSITO. O prefixo "quando a pessoa escreve" ja esta na
     legenda da secao, e repeti-lo custava o fim do rotulo: num seletor de
     236px (celular a 390) os tres saiam cortados no mesmo ponto, e a cliente
     nao distinguia um do outro sem abrir cada um. */
  const r = { palavras: 'estas palavras',
              roteiro: 'nome de um roteiro à venda',
              destino: 'nome de um destino sem data',
              encerrado: 'nome de um roteiro encerrado' };
  return Object.prototype.hasOwnProperty.call(r, String(tipo)) ? r[String(tipo)] : String(tipo);
}

/* Os atalhos de um card, na forma que a tela usa. Nunca estoura: o `config`
   vem do banco e de migration, e card antigo nao tem a chave. Mesmo porte de
   wa_atalhos_do_card no PHP - e, como ela, NAO valida nada: quem valida e o
   endpoint (regra 17), para a tela nunca aprovar o que o servidor recusa. */
function poFluxoAtalhos(card) {
  const c = card && typeof card === 'object' ? card : {};
  const l = c.config && typeof c.config === 'object' && Array.isArray(c.config.atalhos) ? c.config.atalhos : [];
  return l.filter(function (a) { return a && typeof a === 'object'; }).map(function (a) {
    return {
      tipo: String(a.tipo == null ? '' : a.tipo),
      palavras: Array.isArray(a.palavras) ? a.palavras.map(function (p) { return String(p == null ? '' : p); }) : [],
      destino: String(a.destino == null ? '' : a.destino),
      saudacao: String(a.saudacao == null ? '' : a.saudacao)
    };
  });
}

/* Quem le a frase do cliente, e portanto quem pode ter atalho: card que
   ESPERA uma resposta (ponto 2) e o card INICIAL do fluxo (ponto 1, onde a
   primeira frase da conversa e lida). Nos outros o atalho seria configuracao
   morta, e desenhar o campo faria a cliente achar que configurou algo. */
function poFluxoTemAtalho(card, inicial) {
  const c = card && typeof card === 'object' ? card : {};
  const def = poFluxoTipo(c.tipo);
  if (!def) return false;
  if (def.espera) return true;
  return c.id != null && inicial != null && String(c.id) === String(inicial);
}

/* A lista de atalhos vinda da TELA, limpa para gravar. Linha que a cliente
   adicionou e nao preencheu (sem destino, sem palavra e sem saudacao) e
   descartada: ela clicou em Adicionar e mudou de ideia, e gravar a linha
   vazia bloquearia a publicacao por um atalho que ninguem quis.

   O TIPO nao e julgado aqui. Um tipo fora da lista atravessa e e recusado no
   Publicar, com a frase da regra 17 na tela - tela que julga diferente do
   servidor aprova o que ele recusa. */
function poFluxoAtalhosLimpos(lista) {
  const l = Array.isArray(lista) ? lista : [];
  const out = [];
  l.forEach(function (a) {
    const x = a && typeof a === 'object' ? a : {};
    const destino = String(x.destino == null ? '' : x.destino).trim();
    const saudacao = String(x.saudacao == null ? '' : x.saudacao).trim();
    const palavras = (Array.isArray(x.palavras) ? x.palavras : [])
      .map(function (p) { return String(p == null ? '' : p).trim(); })
      .filter(function (p) { return p !== ''; });
    if (destino === '' && !palavras.length && saudacao === '') return;
    out.push({ tipo: String(x.tipo == null ? '' : x.tipo), palavras: palavras, destino: destino, saudacao: saudacao });
  });
  return out;
}

// "a, b e c" a partir da lista viva: fn recebe a variavel e devolve o pedaco.
function poFluxoVarFrase(fn) {
  const l = poFluxoVariaveis().map(fn);
  return l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1] : l.join('');
}

function poFluxoPiorCaso(texto) {
  const max = {};
  poFluxoVariaveis().forEach(function (v) { max[v.nome] = v.max; });
  const pedacos = String(texto == null ? '' : texto).split(/(\{[a-z_]+\})/);
  let total = 0;
  pedacos.forEach(function (p) {
    const m = /^\{([a-z_]+)\}$/.exec(p);
    if (m) total += Object.prototype.hasOwnProperty.call(max, m[1]) ? max[m[1]] : 0;
    else total += Array.from(p).length;
  });
  return total;
}

// O contador: quanto o texto PODE chegar a ter, contra o limite.
function poFluxoContador(texto, limite) {
  const n = poFluxoPiorCaso(texto);
  const estoura = typeof limite === 'number' && n > limite;
  return {
    n: n, limite: limite, estoura: estoura,
    texto: n + ' de ' + limite + ' caracteres, contando ' + poFluxoVarFrase(function (v) { return v.art + ' ' + v.sup + ' ' + v.nome; }) + ' possíveis' +
      (estoura ? '. Encurte: o WhatsApp recusa a mensagem inteira e o cliente não recebe nada, e o fluxo não pode ser publicado assim.' : '.'),
  };
}

/* As opcoes com o rotulo novo, e SO o rotulo: o resto de cada opcao (a
   identificacao, o destino, a descricao) passa intacto. Mesmo tamanho e mesma
   ordem sempre: rotulo a mais e ignorado, rotulo a menos deixa a opcao como estava. */
function poFluxoOpcoesComRotulos(opcoes, rotulos) {
  let l = opcoes;
  if (typeof l === 'string') { try { l = JSON.parse(l); } catch (e) { l = []; } }
  if (!Array.isArray(l)) return [];
  const novos = Array.isArray(rotulos) ? rotulos : [];
  /* A gaveta desenha so as entradas VALIDAS (poFluxoOpcoes descarta lixo), entao o
     rotulo k pertence a k-esima entrada valida, nao ao indice cru: avancar o
     ponteiro em toda entrada gravaria o rotulo de uma opcao na outra. */
  let k = 0;
  return l.map(function (o) {
    if (!o || typeof o !== 'object') return o;
    const novo = novos[k++];
    if (novo == null) return o;
    return Object.assign({}, o, { rotulo: String(novo).trim() });
  });
}

/* A lista SEM a opcao de posicao `indice`, contada so entre as entradas VALIDAS
   (e o mesmo indice que a gaveta desenha: entrada de lixo nao tem linha la, e
   passa intacta). Remove por POSICAO e devolve as outras opcoes como vieram:
   nunca escreve identificacao de opcao. Indice fora da lista nao muda nada. */
function poFluxoRemoveOpcao(opcoes, indice) {
  let l = opcoes;
  if (typeof l === 'string') { try { l = JSON.parse(l); } catch (e) { l = []; } }
  if (!Array.isArray(l)) return [];
  let k = -1;
  return l.filter(function (o) {
    if (!o || typeof o !== 'object') return true;
    k += 1;
    return k !== indice;
  });
}

// Varias posicoes de uma vez. Do maior para o menor, senao tirar a primeira desloca as outras.
function poFluxoOpcoesSem(opcoes, indices) {
  const l = Array.isArray(indices) ? indices : [];
  const unicos = l.filter(function (n, i) { return Number.isInteger(n) && l.indexOf(n) === i; });
  unicos.sort(function (a, b) { return b - a; });
  let saida = poFluxoRemoveOpcao(opcoes, -1);
  unicos.forEach(function (n) { saida = poFluxoRemoveOpcao(saida, n); });
  return saida;
}

/* O card como ficara depois do salvar, SO no que o bloqueio dos 3 botoes olha:
   as opcoes. Sem isso a cliente nao conseguiria consertar um card com 4 botoes
   excluindo um. Devolve o proprio card quando o patch nao mexe em opcoes. */
function poFluxoCardFinal(card, v) {
  const p = poFluxoPatch(card, v);
  if (!('opcoes' in p)) return card;
  return Object.assign({}, card, { opcoes: p.opcoes });
}

/* O contador de botoes da gaveta e, acima do teto, o aviso que diz o caminho:
   excluir um resolve. Uma funcao so, porque a gaveta a desenha ao abrir e a
   exclusao a redesenha a cada clique. `max` nulo = o tipo nao tem teto. */
function poFluxoContagem(n, max) {
  if (max === null || max === undefined) return '';
  let h = '<p class="fl-dica">' + n + ' de ' + max + ' botões.</p>';
  if (n > max) {
    h += '<p class="fl-aviso">Este card tem ' + n + ' botões e o WhatsApp aceita no máximo ' + max + '. Não dá para salvar assim. Exclua ' +
      (n - max > 1 ? (n - max) + ' botões' : 'um botão') + ' para poder salvar.</p>';
  }
  return h;
}

/* Os cards que, tiradas estas opcoes, ficam sem NINGUEM apontando para eles.
   So se olha para quem ESTE card apontava (os candidatos): o resto do fluxo ja
   era como era. Conta como entrada toda seta (proximo, fallback, sem_resposta,
   opcao) de qualquer card, as do proprio card pelas opcoes que SOBRAM, e o card
   inicial. So AVISA: quem chama nunca apaga nem bloqueia por causa disto. */
function poFluxoOrfaos(card_id, opcoes_depois, cards, inicial) {
  let todos = [];
  if (Array.isArray(cards)) todos = cards;
  else if (cards && typeof cards === 'object') todos = Object.keys(cards).map(function (k) { return cards[k]; });
  todos = todos.filter(function (c) { return c && typeof c === 'object'; });
  const este = todos.find(function (c) { return String(c.id) === String(card_id); });
  if (!este) return [];
  const existe = Object.create(null);
  todos.forEach(function (c) { if (c.id != null) existe[String(c.id)] = true; });
  const alcancado = Object.create(null);
  const marca = function (d) { if (d != null && d !== '') alcancado[String(d)] = true; };
  marca(inicial);
  todos.forEach(function (c) {
    const dele = String(c.id) === String(card_id);
    poFluxoOpcoes(dele ? opcoes_depois : c.opcoes).forEach(function (o) { marca(o.destino); });
    marca(c.proximo); marca(c.fallback); marca(c.sem_resposta); marca(poFluxoSemanal(c));
  });
  const vistos = Object.create(null);
  const saida = [];
  poFluxoOpcoes(este.opcoes).forEach(function (o) {
    const d = o.destino;
    if (d === null || vistos[d] || d === String(card_id) || !existe[d] || alcancado[d]) return;
    vistos[d] = true;
    saida.push(d);
  });
  return saida;
}

/* O que a gaveta diz depois de excluir: "Opcao removida", o Desfazer e, se for o
   caso, quais cards ficam sem entrada. Texto de aviso, nunca de acao: nada e
   apagado e o salvar nao e bloqueado por isto. `removidas` sao posicoes da gaveta. */
function poFluxoAvisoRemocao(card, removidas, cards, inicial) {
  const r = Array.isArray(removidas) ? removidas : [];
  if (!r.length || !card || typeof card !== 'object') return '';
  const depois = poFluxoOpcoesSem(card.opcoes, r);
  const orfaos = poFluxoOrfaos(card.id, depois, cards, inicial);
  const todos = Array.isArray(cards) ? cards : (cards && typeof cards === 'object' ? Object.keys(cards).map(function (k) { return cards[k]; }) : []);
  const nomes = orfaos.map(function (d) {
    const c = todos.find(function (x) { return x && String(x.id) === d; });
    return '<strong>' + esc((c && c.titulo) || d) + '</strong>';
  });
  let h = '<p class="fl-removida">' + (r.length > 1 ? 'Opções removidas' : 'Opção removida') + '. Ainda não foi salvo. ' +
    '<button type="button" class="fl-desfazer" data-acao="desfazer">Desfazer</button></p>';
  if (nomes.length) {
    h += '<p class="fl-aviso">' + (nomes.length > 1 ? 'Estes cards ficarão sem entrada' : 'Este card ficará sem entrada') + ': ' + nomes.join(', ') +
      '. Nenhum card foi apagado; ligue outra opção a ele se ainda for usá-lo.</p>';
  }
  return h;
}

/* O que vai ao banco: SO estas quatro chaves, e so as que a gaveta ofereceu (a
   chave presente em `v`). Qualquer outra coisa que venha em `v` e ignorada. */
function poFluxoPatch(card, v) {
  const c = card && typeof card === 'object' ? card : {};
  const q = v && typeof v === 'object' ? v : {};
  const limpo = function (s) { const t = s == null ? '' : String(s).trim(); return t === '' ? null : t; };
  const patch = {};
  if ('texto' in q) patch.texto = limpo(q.texto);
  if ('lembrete_ativo' in q) patch.lembrete_ativo = q.lembrete_ativo === true;
  if ('lembrete_texto' in q) patch.lembrete_texto = limpo(q.lembrete_texto);
  if (Array.isArray(q.rotulos) || Array.isArray(q.remover)) patch.opcoes = poFluxoOpcoesSem(poFluxoOpcoesComRotulos(c.opcoes, q.rotulos), q.remover);
  /* O `config` e MESCLADO, nunca substituido: um card `lista` guarda
     `fonte=roteiros` ali e um `marca` guarda a whitelist dele. Trocar o
     objeto inteiro apagaria isso em silencio, e o card pararia de funcionar
     sem ninguem ter mexido nele.
     E so entra no patch quando MUDOU: sem essa comparacao, todo salvamento
     de card que espera reescreveria o config a toa, e "nao ha nada para
     salvar" deixaria de significar algo. */
  if (Array.isArray(q.atalhos)) {
    const novos = poFluxoAtalhosLimpos(q.atalhos);
    if (JSON.stringify(novos) !== JSON.stringify(poFluxoAtalhos(c))) {
      const base = c.config && typeof c.config === 'object' ? c.config : {};
      patch.config = Object.assign({}, base, { atalhos: novos });
    }
  }
  return patch;
}

// Qual linha gravar. Sem identificacao NAO existe filtro, e atualizar sem filtro reescreveria todos os cards.
function poFluxoQuem(card) {
  const k = card && card.id != null ? String(card.id).trim() : '';
  if (k === '') throw new Error('Este card não tem identificação, então não dá para salvar.');
  return { id: k };
}

// Motivo de a gaveta recusar salvar, ou '' se pode. Card de botoes com mais de 3 nao passa.
function poFluxoBloqueio(card) {
  const c = card && typeof card === 'object' ? card : {};
  const max = poFluxoMaxOpcoes(c.tipo);
  const n = poFluxoOpcoes(c.opcoes).length;
  if (max !== null && n > max) return 'Este card tem ' + n + ' botões e o WhatsApp aceita no máximo ' + max + '. Não dá para salvar assim. Exclua ' + (n - max > 1 ? (n - max) + ' botões' : 'um botão') + ' para poder salvar.';
  return '';
}

/* O PATCH direto no Supabase, pela sessao da cliente (a RLS da migration
   permite), como o resto do painel. O .select() devolve a linha gravada: a RLS
   que nega nao da erro, so afeta zero linhas, e sem conferir isso a tela diria
   "salvo" sem ter salvo nada. */
async function poFluxoSalva(card, v) {
  const bloqueio = poFluxoBloqueio(poFluxoCardFinal(card, v));
  if (bloqueio) throw new Error(bloqueio);
  const patch = poFluxoPatch(card, v);
  if (!Object.keys(patch).length) throw new Error('Não há nada para salvar neste card.');
  const r = await sb.from('po_wa_cards').update(patch).match(poFluxoQuem(card)).select();
  if (r.error) throw new Error('Erro ao salvar: ' + r.error.message);
  if (!r.data || !r.data.length) throw new Error('O servidor não gravou nada. Entre no painel de novo e tente outra vez.');
  return patch;
}

// Tira o aviso da regra 15 quando a MESMA lista ja traz o problema da regra 3 do mesmo
// card: card orfao dispara os dois (um bloqueia, o outro avisa) e duas linhas para o
// mesmo problema confundem. Nada e julgado aqui: so se lista o que o endpoint devolveu.
function poFluxoSemRepetido(problemas) {
  const l = Array.isArray(problemas) ? problemas.filter(function (p) { return p && typeof p === 'object'; }) : [];
  const orfaos = Object.create(null);
  l.forEach(function (p) { if (Number(p.regra) === 3 && p.card != null && p.card !== '') orfaos[String(p.card)] = true; });
  return l.filter(function (p) {
    return !(Number(p.regra) === 15 && p.card != null && p.card !== '' && orfaos[String(p.card)] === true);
  });
}

/* Os problemas que o ENDPOINT achou (modo=conferir), no recorte de UM card (a gaveta).
   Tres lugares: os deste card, os do FLUXO como um todo (card nulo: porta repetida,
   salto para fluxo desligado) e os de outros cards. O de nivel de fluxo nao e "aviso
   em outro card": a cliente iria procurar um card que nao existe. */
function poFluxoProblemas(problemas, id) {
  const l = poFluxoSemRepetido(problemas);
  const doFluxo = l.filter(function (p) { return p.card == null || p.card === ''; });
  const meus = l.filter(function (p) { return id != null && p.card != null && p.card !== '' && String(p.card) === String(id); });
  const outros = l.filter(function (p) {
    return p.card != null && p.card !== '' && String(p.card) !== String(id);
  });
  /* Bloqueio e aviso contam SEPARADO. Chamar de "aviso" o que impede de
     publicar faz a cliente salvar, seguir em frente e so descobrir no Publicar
     que o fluxo nao sai - aconteceu em 04/11/2026 com a regra 11 (card de salto
     apontando para um fluxo desligado). */
  const bloqueiamOutros = outros.filter(function (p) { return p.bloqueia; }).length;
  const avisamOutros = outros.length - bloqueiamOutros;
  const item = function (p) {
    return '<li class="fl-problema' + (p.bloqueia ? ' fl-problema--bloqueia' : '') + '">' + esc(p.texto) + '</li>';
  };
  let h = '';
  if (meus.length) h += '<ul class="fl-problemas">' + meus.map(item).join('') + '</ul>';
  if (doFluxo.length) {
    h += '<p class="fl-dica">Do fluxo como um todo (não é de um card só):</p>' +
      '<ul class="fl-problemas fl-problemas--fluxo">' + doFluxo.map(item).join('') + '</ul>';
  }
  // O que impede de publicar vem antes do que so avisa.
  if (bloqueiamOutros > 0) {
    h += '<p class="fl-aviso">E mais ' + bloqueiamOutros +
      (bloqueiamOutros === 1 ? ' problema que impede de publicar, em outro card' : ' problemas que impedem de publicar, em outros cards') +
      ' deste fluxo.</p>';
  }
  if (avisamOutros > 0) {
    h += '<p class="fl-aviso">E mais ' + avisamOutros +
      (avisamOutros === 1 ? ' aviso em outro card' : ' avisos em outros cards') + ' deste fluxo.</p>';
  }
  if (!l.length) h = '<p class="fl-ok">O fluxo foi conferido e está sem problemas.</p>';
  return h;
}

// Pode editar na gaveta? So card com texto.
function poFluxoEditavel(card) {
  return !!card && typeof card === 'object' && poFluxoTemTexto(card.tipo);
}

/* A lista COMPLETA do fluxo, para a tela de publicar: bloqueios primeiro, avisos
   depois, cada problema de card com o atalho para abrir a gaveta dele (so se a
   gaveta edita aquele card: atalho morto e pior que nenhum). Regra 0 NAO e defeito
   do fluxo: e o que o endpoint devolve quando o banco esta fora ou o fluxo nao
   existe, e vira moldura de sistema. */
function poFluxoPainelProblemas(problemas, cards) {
  const l = poFluxoSemRepetido(problemas);
  if (!l.length) return '<p class="fl-ok">O fluxo foi conferido e está sem problemas.</p>';
  const infra = l.filter(function (p) { return Number(p.regra) === 0; });
  if (infra.length) {
    return '<div class="fl-sistema"><p><strong>Isto não é um defeito do seu fluxo.</strong> O sistema não conseguiu terminar agora. ' +
      'Seu desenho não foi mexido. Tente de novo em instantes.</p>' +
      infra.map(function (p) { return '<p class="fl-sistema__det">' + esc(p.texto) + '</p>'; }).join('') + '</div>';
  }
  const lista = Array.isArray(cards) ? cards : [];
  const editavel = function (id) {
    return lista.some(function (c) { return c && typeof c === 'object' && c.id != null && String(c.id) === String(id) && poFluxoEditavel(c); });
  };
  const item = function (p) {
    const abre = p.card != null && p.card !== '' && editavel(p.card);
    return '<li class="fl-problema' + (p.bloqueia ? ' fl-problema--bloqueia' : '') + '">' + esc(p.texto) +
      (abre ? ' <button type="button" class="fl-problema__abrir" data-abrir="' + esc(p.card) + '">Abrir este card</button>' : '') + '</li>';
  };
  const bloqueiam = l.filter(function (p) { return !!p.bloqueia; });
  const avisos = l.filter(function (p) { return !p.bloqueia; });
  let h = '';
  if (bloqueiam.length) h += '<h4 class="fl-res__tit">Impede de publicar</h4><ul class="fl-problemas">' + bloqueiam.map(item).join('') + '</ul>';
  if (avisos.length) h += '<h4 class="fl-res__tit">Avisos (não impedem de publicar)</h4><ul class="fl-problemas">' + avisos.map(item).join('') + '</ul>';
  return h;
}

// O primeiro card que a recusa do Publicar aponta E que a gaveta sabe abrir. '' = nenhum.
function poFluxoCardCulpado(problemas, cards) {
  const l = Array.isArray(problemas) ? problemas : [];
  const cs = Array.isArray(cards) ? cards : [];
  for (let i = 0; i < l.length; i++) {
    const p = l[i];
    if (!p || typeof p !== 'object' || !p.bloqueia || Number(p.regra) === 0 || p.card == null || p.card === '') continue;
    const c = cs.find(function (x) { return x && typeof x === 'object' && x.id != null && String(x.id) === String(p.card); });
    if (c && poFluxoEditavel(c)) return String(c.id);
  }
  return '';
}

/* Quem decide o botao Publicar. estado = {conferido, problemas, editadoDesde}.
   So uma conferencia limpa habilita, e qualquer edicao depois dela desabilita de
   novo (porte da aba Modelos). Aviso (bloqueia:false) nao impede. Estado que nao
   da para ler NAO libera: na duvida, o botao fica apagado. */
function poFluxoPodePublicar(estado) {
  const e = estado && typeof estado === 'object' ? estado : {};
  if (e.conferido !== true || e.editadoDesde) return false;
  if (!Array.isArray(e.problemas)) return false;
  return !e.problemas.some(function (p) { return !!p && typeof p === 'object' && (!!p.bloqueia || Number(p.regra) === 0); });
}

/* A ordem de ligar. A regra 11 do validador exige que o destino de um salto para
   outro fluxo esteja publicado E ativo, e a triagem salta para a espera: com a
   espera desligada, a triagem nao republica, e a cliente acharia o fluxo quebrado. */
function poFluxoOrdemLigar(fluxos) {
  const l = Array.isArray(fluxos) ? fluxos.filter(function (f) { return f && typeof f === 'object'; }) : [];
  const espera = l.find(function (f) { return String(f.nome == null ? '' : f.nome).trim() === 'Lista de espera'; });
  if (!espera || espera.ativo) return '';
  return 'Ligue primeiro a “Lista de espera” e só depois as “Boas-vindas e triagem”. A triagem passa o cliente para a espera, ' +
    'e o sistema só deixa publicar a triagem se a espera já estiver ligada.';
}

// Onde o fluxo esta: ligado ou nao, publicado ou nao, e o que esta de fato no ar.
function poFluxoEstado(fluxo) {
  const x = fluxo && typeof fluxo === 'object' ? fluxo : null;
  if (!x) return '';
  const tag = x.ativo ? '<span class="fl-estado__tag fl-estado__tag--on">Ligado</span>'
    : '<span class="fl-estado__tag fl-estado__tag--off">Desligado</span>';
  const nunca = x.versao_atual == null || x.versao_atual === '';
  const v = x.versao_numero != null ? ' (versão ' + esc(x.versao_numero) + ')' : '';
  let txt;
  if (nunca) txt = 'Nunca foi publicado. Publique antes de ligar.';
  else if (x.publicado_igual === true) txt = 'Publicado' + v + ', sem edição pendente.';
  else if (x.publicado_igual === false) {
    txt = 'Tem edição não publicada.';
    if (x.ativo) txt += ' O que está no ar é a versão anterior' + v + ': suas edições só passam a valer depois de publicar.';
  } else txt = 'Não consegui confirmar se há edição não publicada.';
  return '<strong class="fl-estado__nome">' + esc(x.nome || '(sem nome)') + '</strong> ' + tag + ' <span class="fl-estado__txt">' + txt + '</span>';
}

// Por que o Publicar esta apagado. Texto so; quem apaga o botao e poFluxoPodePublicar.
function poFluxoPorqueNao(estado) {
  if (poFluxoPodePublicar(estado)) return '';
  const e = estado && typeof estado === 'object' ? estado : {};
  if (e.conferido === true && e.editadoDesde) return 'Você editou depois da última conferência. Confira de novo para liberar o Publicar.';
  if (e.conferido !== true) return 'Confira o fluxo para liberar o Publicar.';
  return 'A conferência achou problemas que impedem de publicar.';
}

/* Quem decide o botao Ligar: fluxo DESLIGADO e ja PUBLICADO (o endpoint recusa o resto).
   Edicao nao publicada NAO impede: publicar e ligar sao dois atos, e ligar a versao
   publicada pode ser o que ela quer numa quinta de campanha. */
function poFluxoPodeLigar(fluxo) {
  const f = fluxo && typeof fluxo === 'object' ? fluxo : null;
  if (!f) return false;
  return !f.ativo && !(f.versao_atual == null || f.versao_atual === '');
}

// O que o confirm do Ligar diz. Com edicao pendente, avisa QUAL versao vai ao ar.
function poFluxoTextoLigar(fluxo) {
  const f = fluxo && typeof fluxo === 'object' ? fluxo : {};
  let s = 'Ligar este fluxo? O robô passa a atender clientes de verdade com a versão publicada.';
  if (f.publicado_igual === false) {
    s += ' Atenção: você tem edições não publicadas. Vai ao ar a versão ' + (f.versao_numero != null ? f.versao_numero : 'publicada') + '.';
  }
  return s;
}

/* A barra: estado, ordem de ligar e os botoes. O disabled do Publicar sai de
   poFluxoPodePublicar(estado) e de NENHUMA outra condicao (travado por teste),
   senao a tela e a funcao divergem. Publicar e Ligar sao dois botoes, dois atos. */
function poFluxoBarra(fluxo, estado, fluxos) {
  const f = fluxo && typeof fluxo === 'object' ? fluxo : null;
  if (!f) return '';
  const ordem = poFluxoOrdemLigar(fluxos);
  const porque = poFluxoPorqueNao(estado);
  const liga = f.ativo
    ? '<button type="button" class="btn btn-ghost" data-bar="desligar">Desligar</button>'
    : '<button type="button" class="btn btn-primary" data-bar="ligar"' + (poFluxoPodeLigar(f) ? '' : ' disabled') + '>Ligar</button>';
  return '<div class="fl-barra__estado">' + poFluxoEstado(f) + '</div>' +
    (ordem ? '<p class="fl-ordem">' + esc(ordem) + '</p>' : '') +
    '<div class="fl-barra__acoes">' +
    '<button type="button" class="btn btn-ghost" data-bar="simular">Simular</button>' +
    '<button type="button" class="btn btn-ghost" data-bar="conferir">Conferir</button>' +
    '<button type="button" class="btn btn-primary" data-bar="publicar"' + (poFluxoPodePublicar(estado) ? '' : ' disabled') + '>Publicar</button>' +
    liga + '</div>' +
    '<p class="fl-dica">Publicar grava a versão e não liga o fluxo. Ligar é um passo à parte.</p>' +
    (porque ? '<p class="fl-dica">' + esc(porque) + '</p>' : '');
}

/* O que a tela diz de cada resposta do endpoint. resp = {http, j, erro}.
   O 200 do publicar traz AVISOS (bloqueia:false): nao sao erro e a cliente tem de
   le-los. Regra 0 e falha de sistema (poFluxoPainelProblemas). O 409 do ligar traz
   o nome do fluxo que ocupa a porta na mensagem: sem ele ela leria um erro cru. */
function poFluxoResultado(modo, resp, cards) {
  const r = resp && typeof resp === 'object' ? resp : {};
  const j = r.j && typeof r.j === 'object' ? r.j : null;
  const sistema = function (msg) {
    return '<div class="fl-res fl-res--sistema fl-sistema"><p>' + esc(msg) + '</p></div>';
  };
  if (!j) return sistema(r.erro || 'O servidor não respondeu direito. Tente de novo.');
  const problemas = Array.isArray(j.problemas) ? j.problemas : null;
  if (modo === 'conferir') {
    if (!j.ok) return sistema(j.error || 'Não consegui conferir o fluxo agora.');
    return '<div class="fl-res">' + poFluxoPainelProblemas(problemas, cards) + '</div>';
  }
  if (modo === 'publicar') {
    if (j.ok) {
      return '<div class="fl-res fl-res--ok"><p>Publicada a versão ' + esc(j.versao) + '. Publicar não liga o fluxo: ele fica como estava.</p>' +
        (problemas && problemas.length ? poFluxoPainelProblemas(problemas, cards) : '') + '</div>';
    }
    if (problemas && problemas.length) {
      if (problemas.some(function (p) { return p && Number(p.regra) === 0; })) {
        return '<div class="fl-res fl-res--sistema">' + poFluxoPainelProblemas(problemas, cards) + '</div>';
      }
      return '<div class="fl-res fl-res--erro"><p><strong>O fluxo não foi publicado.</strong> Corrija o que impede e publique de novo.</p>' +
        poFluxoPainelProblemas(problemas, cards) +
        (poFluxoCardCulpado(problemas, cards) === '' ? '<p class="fl-dica">Nada para abrir aqui: este problema se resolve em outro fluxo ou na estrutura do desenho.</p>' : '') + '</div>';
    }
    return sistema(j.error || 'Não consegui publicar o fluxo agora.');
  }
  if (modo === 'ligar' || modo === 'desligar') {
    if (j.ok) return '<div class="fl-res fl-res--ok"><p>' + (modo === 'ligar' ? 'Fluxo ligado.' : 'Fluxo desligado.') + '</p></div>';
    if (r.http === 409) {
      return '<div class="fl-res fl-res--erro"><p><strong>A porta de entrada já está ocupada.</strong></p><p>' + esc(j.error) + '</p></div>';
    }
    return '<div class="fl-res fl-res--erro"><p>' + esc(j.error || 'Não consegui fazer isso agora.') + '</p></div>';
  }
  return '';
}

/* A secao de atalhos da gaveta. `cards` e `inicial` vem do fluxo aberto: o
   destino e um SELETOR com os cards, nunca um campo de texto - atalho e
   aresta do grafo, e id digitado a mao e a forma mais facil de apontar para
   um card que nao existe (a regra 17 bloqueia depois, com a cliente sem
   saber o que escrever). O proprio card fica fora da lista: um atalho que
   leva a ele mesmo nao anda. */
function poFluxoSecaoAtalhos(card, cards, inicial) {
  const c = card && typeof card === 'object' ? card : {};
  if (!poFluxoTemAtalho(c, inicial)) return '';
  const lista = Array.isArray(cards) ? cards.filter(function (x) {
    return x && x.id != null && String(x.id) !== String(c.id);
  }) : [];
  const atalhos = poFluxoAtalhos(c);
  const espera = !!(poFluxoTipo(c.tipo) || {}).espera;
  /* QUEM DECIDE A SAUDACAO E SER O CARD DE ENTRADA, nao esperar resposta. Um
     card pode ser as duas coisas (o de boas-vindas e): ali a saudacao SAI, e
     dizer "aqui ela e ignorada" - como esta tela chegou a dizer - manda a
     cliente apagar justamente o texto que o cliente le primeiro. */
  const entrada = c.id != null && inicial != null && String(c.id) === String(inicial);

  let h = '<fieldset class="fl-atalhos" data-atalhos><legend>Atalhos: quando a pessoa escreve em vez de tocar</legend>' +
    '<p class="fl-dica">' +
    (entrada ? 'Este é o card de entrada do fluxo: aqui o robô lê a PRIMEIRA frase da conversa. Casando um atalho, ele manda a saudação e salta direto para o card escolhido. ' : '') +
    (espera ? 'Se a resposta não for um dos botões, o robô lê a frase e segue pelo primeiro atalho que casar. Sem casar nenhum, vai para o card de "não entendi".' : '') +
    '</p>';

  atalhos.forEach(function (a, i) {
    const n = i + 1;
    h += '<div class="fl-atalho" data-atalho="' + i + '">' +
      '<select class="fl-campo" data-campo="at-tipo" aria-label="Quando o atalho ' + n + ' vale">' +
      poAtalhoTipos().map(function (t) {
        return '<option value="' + esc(t) + '"' + (t === a.tipo ? ' selected' : '') + '>' + esc(poAtalhoRotulo(t)) + '</option>';
      }).join('') +
      (poAtalhoTipos().indexOf(a.tipo) < 0 ? '<option value="' + esc(a.tipo) + '" selected>' + esc(a.tipo) + ' (não existe mais)</option>' : '') +
      '</select>' +
      /* O campo so vale no tipo `palavras`, e nos outros dois ele diz isso em
         vez de sugerir palavras que o robo ignoraria. A troca do seletor
         REDESENHA a secao, entao a linha nunca fica dizendo uma coisa e
         valendo outra. */
      '<input type="text" class="fl-campo" data-campo="at-palavras" value="' + esc(a.palavras.join(', ')) + '"' +
      ' aria-label="Palavras do atalho ' + n + '" placeholder="' +
      (a.tipo === 'palavras' ? 'atendente, pessoa, humano' : 'só vale no tipo de palavras') + '">' +
      '<select class="fl-campo" data-campo="at-destino" aria-label="Para onde leva o atalho ' + n + '">' +
      '<option value=""' + (a.destino === '' ? ' selected' : '') + '>escolha o card</option>' +
      lista.map(function (x) {
        return '<option value="' + esc(x.id) + '"' + (String(x.id) === a.destino ? ' selected' : '') + '>' + esc(x.titulo || x.id) + '</option>';
      }).join('') +
      (a.destino !== '' && !lista.some(function (x) { return String(x.id) === a.destino; })
        ? '<option value="' + esc(a.destino) + '" selected>card que não existe mais</option>' : '') +
      '</select>' +
      '<input type="text" class="fl-campo" data-campo="at-saudacao" value="' + esc(a.saudacao) + '"' +
      ' aria-label="Saudação do atalho ' + n + '" placeholder="' + (entrada ? 'Oi! Já te mando o roteiro.' : 'só vale no card de entrada') + '">' +
      '<button type="button" class="fl-opcao__x" data-acao="excluir-atalho" data-i="' + i + '" aria-label="Excluir o atalho ' + n + '">Excluir</button>' +
      '</div>';
  });

  /* A saudacao so e usada no card de ENTRADA: no meio da conversa ja houve
     saudacao, e repeti-la soa a robo quebrado. Dizer isso na tela e o que
     impede a cliente de escrever uma e nunca entender por que nao sai. */
  if (atalhos.length && !entrada) {
    h += '<p class="fl-dica">A saudação só sai quando o atalho está no card de entrada do fluxo. Aqui ela é ignorada.</p>';
  }
  if (!atalhos.length) h += '<p class="fl-dica">Nenhum atalho neste card.</p>';
  h += '<button type="button" class="rep-add" data-acao="add-atalho">Adicionar atalho</button></fieldset>';
  return h;
}

function poFluxoGaveta(card, cards, inicial) {
  const c = card && typeof card === 'object' ? card : {};
  const def = poFluxoTipo(c.tipo);
  if (!def || !poFluxoEditavel(c)) {
    return '<p class="fl-aviso">Este card não tem texto para editar aqui.</p>';
  }
  const limite = poFluxoLimite(def.tipo);
  const opcoes = poFluxoOpcoes(c.opcoes);
  const max = poFluxoMaxOpcoes(def.tipo);
  const campoTexto = function (campo, rotulo, valor, lim, linhas) {
    const ct = poFluxoContador(valor, lim);
    return '<label class="fl-rot" for="fl-g-' + campo + '">' + rotulo + '</label>' +
      '<textarea id="fl-g-' + campo + '" class="fl-campo" data-campo="' + campo + '" data-limite="' + lim + '" rows="' + linhas + '">' +
      esc(valor == null ? '' : valor) + '</textarea>' +
      '<div class="fl-cont' + (ct.estoura ? ' fl-cont--estouro' : '') + '" data-cont="' + campo + '">' + esc(ct.texto) + '</div>';
  };
  let h = '<div class="fl-gaveta__cab"><div><div class="fl-card__tipo">' + esc(def.rotulo) + '</div>' +
    '<h3 class="fl-gaveta__titulo">' + esc(c.titulo || '(sem título)') + '</h3></div>' +
    '<button type="button" class="fl-gaveta__x" data-acao="fechar" aria-label="Fechar">×</button></div>' +
    '<div class="fl-gaveta__corpo">';
  h += campoTexto('texto', def.tipo === 'pdf' ? 'Legenda do PDF' : 'Mensagem', c.texto, limite, 7);
  h += '<p class="fl-dica">Use ' + poFluxoVarFrase(function (v) { return '{' + v.nome + '}'; }) + ' onde quiser que apareçam ' + poFluxoVarFrase(function (v) { return v.art + ' ' + v.nome; }) + '. {datas} só tem conteúdo em roteiro com status Saídas semanais.</p>';
  if (opcoes.length) {
    h += '<fieldset class="fl-opcoes"><legend>' + (def.tipo === 'botoes' ? 'Botões (no máximo ' + max + ')' : 'Linhas da lista') + '</legend>';
    if (max !== null) h += '<div data-contagem>' + poFluxoContagem(opcoes.length, max) + '</div>';
    opcoes.forEach(function (o, i) {
      h += '<div class="fl-opcao" data-opcao="' + i + '"><input type="text" class="fl-campo" data-campo="rotulo" value="' + esc(o.rotulo) + '" aria-label="Texto da opção ' + (i + 1) + '">' +
        '<button type="button" class="fl-opcao__x" data-acao="excluir-opcao" data-i="' + i + '" aria-label="Excluir a opção ' + (i + 1) + '">Excluir</button></div>';
    });
    h += '<div class="fl-remocao" data-aviso-remocao></div></fieldset>';
  }
  if (def.espera) {
    h += '<label class="fl-check"><input type="checkbox" data-campo="lembrete_ativo"' + (c.lembrete_ativo ? ' checked' : '') +
      '> Lembrar a pessoa se ela não responder</label>';
    h += campoTexto('lembrete_texto', 'Mensagem do lembrete', c.lembrete_texto, 4096, 4);
  }
  h += poFluxoSecaoAtalhos(c, cards, inicial);
  h += '</div><div class="fl-gaveta__rodape"><div class="fl-gaveta__status" data-status role="status"></div>' +
    '<button type="button" class="btn btn-primary" data-acao="salvar">Salvar</button>' +
    '<button type="button" class="btn btn-ghost" data-acao="fechar">Cancelar</button></div>';
  return h;
}

// O seletor de fluxo. Sao poucos fluxos e a cliente precisa alcancar todos.
/* Abaixo dos fluxos, os roteiros (08/12/2026): cada um abre o texto de
   apresentacao dele no WhatsApp. O valor leva o prefixo `rot:` para nunca
   colidir com id de fluxo. Roteiro sem texto proprio avisa no proprio nome:
   cadastrar roteiro e esquecer de vir aqui e o erro que isto previne. */
function poFluxoSeletor(fluxos, selecionado, roteiros) {
  const l = Array.isArray(fluxos) ? fluxos.filter(function (f) { return f && f.id != null; }) : [];
  if (!l.length) return '';
  const rs = Array.isArray(roteiros) ? roteiros.filter(function (r) { return r && r.id != null; }) : [];
  const op = function (v, rot) {
    return '<option value="' + esc(v) + '"' + (String(v) === String(selecionado) ? ' selected' : '') + '>' + esc(rot) + '</option>';
  };
  return '<select id="fl-seletor" class="fl-seletor" aria-label="Fluxo">' + l.map(function (f) {
    return op(f.id, f.nome || '(sem nome)');
  }).join('') +
  (rs.length ? '<optgroup label="Apresentação dos roteiros">' + rs.map(function (r) {
    const falta = String(r.wa_apresentacao || '').trim() === '' ? ' (falta o texto)' : '';
    return op('rot:' + r.id, (r.titulo || '(sem título)') + (r.ativo === false ? ' (oculto)' : '') + falta);
  }).join('') + '</optgroup>' : '') +
  '</select>';
}

/* 400 = o teto do {apresentacao} no lib/wa-fluxo.php. Valor e prefixo 'rot:'
   escritos por extenso: o carregar deste arquivo nao pode executar nada (trava
   do tests/test-fluxo-painel.mjs), entao nada de constante de topo. */

/* O editor da apresentacao de um roteiro. Vazio = o robo usa a descricao curta
   do site, que vai como placeholder para a cliente ver o que sairia. */
function poApresTela(r) {
  if (!r) return '<p class="fl-vazio">Roteiro não encontrado.</p>';
  const v = String(r.wa_apresentacao || '');
  return '<section class="fl-apres">' +
    '<h3>' + esc(r.titulo || '') + '</h3>' +
    '<p class="fl-apres__ajuda">É o texto que o robô manda logo depois de "Que bom que você se interessou pela nossa viagem ' +
      esc(r.titulo || '') + '!", antes do PDF. Fica numa linha só no WhatsApp. ' +
      'Se ficar vazio, o robô usa a descrição curta do roteiro (aparece em cinza abaixo).</p>' +
    '<textarea id="fl-apres-texto" class="fl-campo" rows="6" maxlength="400" placeholder="' +
      esc(String(r.descricao_curta || '').replace(/\s+/g, ' ').trim()) + '">' + esc(v) + '</textarea>' +
    '<div class="fl-apres__pe"><span id="fl-apres-cont" class="fl-cont">' + v.length + ' de 400</span>' +
      '<button type="button" class="btn btn-primary" id="fl-apres-salvar">Salvar</button></div>' +
    '<p id="fl-apres-msg" class="fl-apres__msg" role="status"></p>' +
    '<p class="fl-apres__ajuda">Vale assim que salvar, sem precisar publicar o fluxo.</p>' +
  '</section>';
}

/* ============================================================
   Tela: so aqui ha DOM e rede (nao testado por execucao).
============================================================ */
let PO_FLUXOS = [];
let PO_FLUXO_SEL = null;
let PO_FLUXO_CARD = null;
let PO_FLUXO_CONF = {};
let PO_FLUXO_RES = '';
let PO_FLUXO_OCUPADO = false;
let PO_FLUXO_ZOOM = null;
let PO_FLUXO_REMOV = [];
let PO_FLUXO_SALVANDO = false;

/* O token vem de sb.auth.getSession() na hora, como nos outros endpoints.
   Devolve {http, j, erro} e NUNCA lanca por causa da resposta: o 400 do publicar
   (com os problemas) e o 409 do ligar (com o nome de quem ocupa a porta) sao
   respostas que a tela precisa ler, nao falhas. */
async function poFluxoChama(modo, extra) {
  const s = await sb.auth.getSession();
  const fd = new FormData();
  fd.append('modo', modo);
  fd.append('sb_token', (s && s.data && s.data.session && s.data.session.access_token) || '');
  Object.keys(extra || {}).forEach(function (k) { fd.append(k, extra[k]); });
  let res;
  try { res = await fetch('../fluxo.php', { method: 'POST', body: fd }); }
  catch (e) { return { http: 0, j: null, erro: 'Sem conexão com o servidor. Tente de novo.' }; }
  let j = null;
  try { j = await res.json(); } catch (e) { j = null; }
  if (!j || typeof j !== 'object') return { http: res.status, j: null, erro: 'O servidor não respondeu direito. Tente de novo.' };
  return { http: res.status, j: j, erro: '' };
}

// Para quem so quer o sucesso (ler): qualquer resposta que nao seja ok vira erro.
async function poFluxoPost(modo, extra) {
  const r = await poFluxoChama(modo, extra);
  const j = r.j;
  if (!j) throw new Error(r.erro);
  if (!j.ok) throw new Error(j.error || 'Falha ao ler o fluxo.');
  return j;
}

function poFluxoAtual() {
  return PO_FLUXOS.find(function (x) { return String(x.id) === String(PO_FLUXO_SEL); }) || null;
}

/* O estado da conferencia de cada fluxo. `edicoes` conta os salvamentos: uma
   conferencia so vale se nenhum salvamento aconteceu enquanto ela rodava. */
function poFluxoConf(id) {
  const k = String(id);
  if (!Object.prototype.hasOwnProperty.call(PO_FLUXO_CONF, k)) PO_FLUXO_CONF[k] = { conferido: false, problemas: [], editadoDesde: false, edicoes: 0 };
  return PO_FLUXO_CONF[k];
}

// Relê TUDO do servidor: o publicado_igual so e verdade quando vem do `ler`.
async function poFluxoRecarrega() {
  const j = await poFluxoPost('ler');
  PO_FLUXOS = Array.isArray(j.fluxos) ? j.fluxos : [];
}

function poFluxoDesenhaBarra() {
  const f = poFluxoAtual();
  const el = document.querySelector('#fl-barra');
  if (el && f) el.innerHTML = poFluxoBarra(f, poFluxoConf(f.id), PO_FLUXOS);
}

function poFluxoResultadoHtml(html) {
  PO_FLUXO_RES = html;
  const el = document.querySelector('#fl-resultado');
  if (el) el.innerHTML = html;
}

async function poFluxoConfere() {
  const f = poFluxoAtual();
  if (!f || PO_FLUXO_OCUPADO) return;
  PO_FLUXO_OCUPADO = true;
  const conf = poFluxoConf(f.id);
  const edicoes = conf.edicoes;
  poFluxoResultadoHtml('<p class="fl-vazio">Conferindo…</p>');
  const resp = await poFluxoChama('conferir', { fluxo_id: f.id });
  const ok = !!resp.j && resp.j.ok === true && Array.isArray(resp.j.problemas);
  conf.conferido = ok;
  conf.problemas = ok ? resp.j.problemas : [];
  conf.editadoDesde = ok && conf.edicoes !== edicoes;
  poFluxoResultadoHtml(poFluxoResultado('conferir', resp, f.cards));
  PO_FLUXO_OCUPADO = false;
  poFluxoDesenhaBarra();
}

/* PUBLICAR: grava a versao e mais nada. Nao liga (isso e poFluxoLiga). A recusa
   lista os problemas e ABRE a gaveta do card culpado: a cliente precisa chegar no
   lugar de consertar. */
async function poFluxoPublicar() {
  const f = poFluxoAtual();
  if (!f || PO_FLUXO_OCUPADO) return;
  const conf = poFluxoConf(f.id);
  if (!poFluxoPodePublicar(poFluxoConf(f.id))) return;
  PO_FLUXO_OCUPADO = true;
  poFluxoResultadoHtml('<p class="fl-vazio">Publicando…</p>');
  const resp = await poFluxoChama('publicar', { fluxo_id: f.id });
  poFluxoResultadoHtml(poFluxoResultado('publicar', resp, f.cards));
  if (resp.j && resp.j.ok === true) {
    conf.conferido = false;
    conf.problemas = [];
    conf.editadoDesde = false;
    try { await poFluxoRecarrega(); } catch (e) { const g = poFluxoAtual(); if (g) g.publicado_igual = null; }
    poFluxoRender();
  } else {
    const culpado = poFluxoCardCulpado(resp.j && resp.j.problemas, f.cards);
    if (culpado) {
      poFluxoAbre(culpado);
      poFluxoStatus(poFluxoProblemas(resp.j.problemas, culpado));
    }
  }
  PO_FLUXO_OCUPADO = false;
  poFluxoDesenhaBarra();
}

/* LIGAR / DESLIGAR: ato a parte do publicar. Ligar poe o robo para atender
   cliente de verdade, entao pede confirmacao; desligar nunca trava. */
async function poFluxoLiga(modo) {
  if (['ligar', 'desligar'].indexOf(modo) < 0) throw new Error('Modo inválido.');
  const f = poFluxoAtual();
  if (!f || PO_FLUXO_OCUPADO) return;
  if (modo === 'ligar' && !confirm(poFluxoTextoLigar(f))) return;
  PO_FLUXO_OCUPADO = true;
  const resp = await poFluxoChama(modo, { fluxo_id: f.id });
  poFluxoResultadoHtml(poFluxoResultado(modo, resp, f.cards));
  if (resp.j && resp.j.ok === true) f.ativo = modo === 'ligar';
  PO_FLUXO_OCUPADO = false;
  poFluxoDesenhaBarra();
}

function poFluxoBarraAcao(acao) {
  /* O simulador vive em painel/simulador.js e desenha na propria caixa
     (#sim-painel). Esta tela so o abre com o fluxo selecionado. */
  if (acao === 'simular') {
    const f = poFluxoAtual();
    return f ? poSimAbre(f.id) : null;
  }
  if (acao === 'conferir') return poFluxoConfere();
  if (acao === 'publicar') return poFluxoPublicar();
  if (acao === 'ligar' || acao === 'desligar') return poFluxoLiga(acao);
  return null;
}

/* Roteiros para o seletor: todos, inclusive os ocultos (o texto pode ficar
   pronto antes de o roteiro ir ao ar). Leitura direta com a sessao do painel,
   como o resto da tela; a RLS e quem libera. Falha = seletor so com os fluxos. */
let PO_APRES_ROTEIROS = [];
async function poApresCarrega() {
  try {
    const r = await sb.from('po_roteiros').select('id,titulo,ativo,descricao_curta,wa_apresentacao')
      .order('ativo', { ascending: false }).order('ordem', { ascending: true });
    if (!r.error && Array.isArray(r.data)) PO_APRES_ROTEIROS = r.data;
  } catch (e) { console.warn('roteiros do seletor:', e); }
}

function poApresRender(box, id) {
  const r = PO_APRES_ROTEIROS.find(function (x) { return String(x.id) === String(id); }) || null;
  box.innerHTML = poFluxoSeletor(PO_FLUXOS, 'rot:' + id, PO_APRES_ROTEIROS) + poApresTela(r);
  poFluxoLigaSeletor(box);
  const ta = box.querySelector('#fl-apres-texto');
  const ct = box.querySelector('#fl-apres-cont');
  const bt = box.querySelector('#fl-apres-salvar');
  const msg = box.querySelector('#fl-apres-msg');
  if (!r || !ta || !bt) return;
  ta.addEventListener('input', function () { if (ct) ct.textContent = ta.value.length + ' de 400'; if (msg) msg.textContent = ''; });
  bt.onclick = async function () {
    bt.disabled = true;
    const v = ta.value.replace(/\s+/g, ' ').trim();
    const res = await sb.from('po_roteiros').update({ wa_apresentacao: v === '' ? null : v }).eq('id', r.id).select('id,wa_apresentacao');
    bt.disabled = false;
    if (res.error || !res.data || !res.data.length) {
      if (msg) msg.textContent = 'Não consegui salvar. Confira se ainda está logada e tente de novo.';
      return;
    }
    r.wa_apresentacao = res.data[0].wa_apresentacao;
    ta.value = r.wa_apresentacao || '';
    if (typeof limpaCacheSite === 'function') await limpaCacheSite();   // o robo le o roteiro pelo cache de 10 min
    poApresRender(box, r.id);
    const m2 = box.querySelector('#fl-apres-msg');
    if (m2) m2.textContent = 'Salvo. O robô já usa este texto.';
  };
}

function poFluxoLigaSeletor(box) {
  const s = box.querySelector('#fl-seletor');
  if (s) s.onchange = function () { PO_FLUXO_SEL = s.value; PO_FLUXO_RES = ''; poFluxoRender(); };
}

function poFluxoRender() {
  const box = document.querySelector('#fluxo-lista');
  if (!box) return;
  if (String(PO_FLUXO_SEL || '').indexOf('rot:') === 0) {
    box.onclick = null;
    return poApresRender(box, String(PO_FLUXO_SEL).slice('rot:'.length));
  }
  const f = PO_FLUXOS.find(function (x) { return String(x.id) === String(PO_FLUXO_SEL); }) || PO_FLUXOS[0] || null;
  if (!f) { box.innerHTML = '<p class="fl-vazio">Nenhum fluxo encontrado.</p>'; return; }
  PO_FLUXO_SEL = f.id;
  /* As duas vistas saem no HTML; o CSS mostra a lista no celular e o canvas a
     partir de 980px (fluxo.css). Nao ha JavaScript lendo largura de tela. */
  box.innerHTML = poFluxoSeletor(PO_FLUXOS, f.id, PO_APRES_ROTEIROS) +
    '<section id="fl-barra" class="fl-barra">' + poFluxoBarra(f, poFluxoConf(f.id), PO_FLUXOS) + '</section>' +
    '<div id="fl-resultado" class="fl-resultado" role="status">' + PO_FLUXO_RES + '</div>' +
    '<div class="fl-vista fl-vista--lista">' + poFluxoLista(f) + '</div>' +
    '<div class="fl-vista fl-vista--canvas">' + poFluxoZoomBarra(PO_FLUXO_ZOOM) +
      '<div class="fl-rolagem">' + poFluxoCanvas(f) + '</div></div>' +
    '<aside id="fl-gaveta" class="fl-gaveta" hidden></aside>' +
    '<aside id="sim-painel" class="sim" hidden></aside>';
  PO_FLUXO_CARD = null;
  poFluxoLigaSeletor(box);
  box.onclick = poFluxoClique;
  /* A escala e aplicada DEPOIS do innerHTML, porque ela mede a area de
     rolagem, que so existe pintada. PO_FLUXO_ZOOM nulo = primeira pintura
     deste fluxo: calcula o que cabe. Trocar de fluxo no seletor repinta e
     reajusta, que e o que se quer ao abrir outro grafo. */
  poFluxoZoomAplica(PO_FLUXO_ZOOM);
  const rol = box.querySelector('.fl-rolagem');
  if (rol) rol.addEventListener('wheel', poFluxoZoomRoda, { passive: false });
  /* A caixa do simulador e repintada junto: religar o clique dela aqui e o
     que mantem a conversa viva depois de um redesenho do fluxo. */
  if (typeof poSimLiga === 'function') poSimLiga();
}

/* O data-card sai DUAS vezes no DOM (na lista e no canvas, que chamam a mesma
   funcao). Por isso o clique descobre o card pelo no que RECEBEU o clique
   (closest), nunca por querySelector('[data-card=...]'), que devolveria o no da
   vista escondida e abriria "o card errado" de vez em quando. Para marcar o card
   aberto, as DUAS ocorrencias, por querySelectorAll. */
function poFluxoClique(ev) {
  const t = ev && ev.target && ev.target.closest ? ev.target : null;
  if (!t) return;
  // os botoes da barra (conferir, publicar, ligar) e o atalho "Abrir este card" dos problemas
  const bar = t.closest('[data-bar]');
  if (bar) return poFluxoBarraAcao(bar.getAttribute('data-bar'));
  const zm = t.closest('[data-zoom]');
  if (zm) { poFluxoZoomAcao(zm.getAttribute('data-zoom')); return; }
  const abrir = t.closest('[data-abrir]');
  if (abrir) { poFluxoAbre(abrir.getAttribute('data-abrir')); return; }
  const alvo = ev.target.closest('[data-card]');
  if (!alvo) return;
  poFluxoAbre(alvo.getAttribute('data-card'));
}

function poFluxoCardAtual(id) {
  const f = PO_FLUXOS.find(function (x) { return String(x.id) === String(PO_FLUXO_SEL); });
  const cards = f && Array.isArray(f.cards) ? f.cards : [];
  return cards.find(function (c) { return c && String(c.id) === String(id); }) || null;
}

function poFluxoMarca(id) {
  document.querySelectorAll('[data-card]').forEach(function (el) {
    el.classList.toggle('fl-card--aberto', id !== null && el.getAttribute('data-card') === String(id));
  });
}

function poFluxoFecha() {
  const g = document.querySelector('#fl-gaveta');
  if (g) { g.hidden = true; g.innerHTML = ''; }
  PO_FLUXO_CARD = null;
  PO_FLUXO_REMOV = [];
  poFluxoMarca(null);
}

function poFluxoAbre(id) {
  const card = poFluxoCardAtual(id);
  const g = document.querySelector('#fl-gaveta');
  const f = poFluxoAtual();
  if (!card || !g || !poFluxoEditavel(card)) return;
  /* A gaveta e o simulador sao os dois `position:fixed` na mesma faixa a
     direita, e no celular o simulador ocupa a tela inteira. Sem fechar um, o
     toque no card parece nao fazer nada - e simular, abrir o card e corrigir e
     justamente o laco pelo qual esta aba existe. */
  if (typeof poSimFecha === 'function') poSimFecha();
  PO_FLUXO_CARD = String(id);
  PO_FLUXO_REMOV = [];
  g.innerHTML = poFluxoGaveta(card, f ? f.cards : [], f ? f.card_inicial : null);
  g.hidden = false;
  poFluxoMarca(id);
  // contador ao vivo: o pior caso, a cada tecla
  g.querySelectorAll('textarea[data-limite]').forEach(function (ta) {
    ta.addEventListener('input', function () {
      const ct = poFluxoContador(ta.value, Number(ta.getAttribute('data-limite')));
      const el = g.querySelector('[data-cont="' + ta.getAttribute('data-campo') + '"]');
      if (!el) return;
      el.textContent = ct.texto;
      el.classList.toggle('fl-cont--estouro', ct.estoura);
    });
  });
  g.onclick = function (ev) {
    const b = ev.target && ev.target.closest ? ev.target.closest('[data-acao]') : null;
    if (!b) return;
    const acao = b.getAttribute('data-acao');
    if (acao === 'fechar') poFluxoFecha();
    else if (acao === 'salvar') poFluxoGavetaSalva();
    else if (acao === 'excluir-opcao') poFluxoOpcaoExclui(g, Number(b.getAttribute('data-i')));
    else if (acao === 'desfazer') poFluxoOpcaoDesfaz(g);
    else if (acao === 'add-atalho') poFluxoAtalhoAdd(g);
    else if (acao === 'excluir-atalho') poFluxoAtalhoExclui(g, Number(b.getAttribute('data-i')));
  };
  g.onchange = function (ev) {
    const t = ev.target;
    if (t && t.getAttribute && t.getAttribute('data-campo') === 'at-tipo') poFluxoAtalhoTipoMuda(g);
  };
}

/* Excluir e desfazer so mexem na TELA (a linha some e volta). Nada vai ao banco
   ate o Salvar. A linha escondida continua no DOM de proposito: o rotulo k da
   gaveta tem que seguir sendo a k-esima opcao, senao os textos digitados caem
   na opcao errada. Durante o salvar os dois ficam parados: o desfazer nao pode
   prometer o que ja foi para o servidor. */
function poFluxoAvisoRedesenha(g) {
  const card = PO_FLUXO_CARD === null ? null : poFluxoCardAtual(PO_FLUXO_CARD);
  const f = PO_FLUXOS.find(function (x) { return String(x.id) === String(PO_FLUXO_SEL); });
  const alvo = g.querySelector('[data-aviso-remocao]');
  if (!card || !f || !alvo) return;
  alvo.innerHTML = poFluxoAvisoRemocao(card, PO_FLUXO_REMOV, f.cards, f.card_inicial);
  const cont = g.querySelector('[data-contagem]');
  if (cont) cont.innerHTML = poFluxoContagem(poFluxoOpcoes(card.opcoes).length - PO_FLUXO_REMOV.length, poFluxoMaxOpcoes(card.tipo));
}

function poFluxoOpcaoExclui(g, i) {
  if (PO_FLUXO_SALVANDO || !Number.isInteger(i) || PO_FLUXO_REMOV.indexOf(i) >= 0) return;
  const linha = g.querySelector('[data-opcao="' + i + '"]');
  if (!linha) return;
  linha.hidden = true;
  PO_FLUXO_REMOV.push(i);
  poFluxoAvisoRedesenha(g);
}

function poFluxoOpcaoDesfaz(g) {
  if (PO_FLUXO_SALVANDO || !PO_FLUXO_REMOV.length) return;
  const i = PO_FLUXO_REMOV.pop();
  const linha = g.querySelector('[data-opcao="' + i + '"]');
  if (linha) linha.hidden = false;
  poFluxoAvisoRedesenha(g);
}

/* ADICIONAR E EXCLUIR ATALHO redesenham a SECAO INTEIRA a partir do que esta
   na tela, e e isso que mantem `data-atalho` contiguo - o `data-i` do botao
   Excluir vale pela POSICAO na leitura, e com indice furado a exclusao
   apagaria o atalho errado (o mesmo defeito que o editor de datas do painel
   teve em 05/11, quando redesenhava a partir do banco em vez da tela).

   Nada vai ao banco aqui: so o Salvar grava. */
function poFluxoAtalhoRedesenha(g, lista) {
  const card = PO_FLUXO_CARD === null ? null : poFluxoCardAtual(PO_FLUXO_CARD);
  const f = poFluxoAtual();
  const sec = g.querySelector('[data-atalhos]');
  if (!card || !f || !sec) return;
  const vista = Object.assign({}, card, {
    config: Object.assign({}, card.config && typeof card.config === 'object' ? card.config : {}, { atalhos: lista })
  });
  sec.outerHTML = poFluxoSecaoAtalhos(vista, f.cards, f.card_inicial);
}

/* Trocar o TIPO redesenha a secao: o campo de palavras e o de saudacao dizem
   coisas diferentes por tipo, e sem isto a linha ficaria dizendo uma coisa e
   valendo outra ate o proximo Salvar. */
function poFluxoAtalhoTipoMuda(g) {
  if (PO_FLUXO_SALVANDO) return;
  const atuais = poFluxoLeGaveta(g).atalhos;
  if (Array.isArray(atuais)) poFluxoAtalhoRedesenha(g, atuais);
}

function poFluxoAtalhoAdd(g) {
  if (PO_FLUXO_SALVANDO) return;
  const atuais = poFluxoLeGaveta(g).atalhos;
  if (!Array.isArray(atuais)) return;
  poFluxoAtalhoRedesenha(g, atuais.concat([{ tipo: poAtalhoTipos()[0], palavras: [], destino: '', saudacao: '' }]));
}

function poFluxoAtalhoExclui(g, i) {
  if (PO_FLUXO_SALVANDO || !Number.isInteger(i)) return;
  const atuais = poFluxoLeGaveta(g).atalhos;
  if (!Array.isArray(atuais) || i < 0 || i >= atuais.length) return;
  atuais.splice(i, 1);
  poFluxoAtalhoRedesenha(g, atuais);
}

function poFluxoStatus(html) {
  const el = document.querySelector('#fl-gaveta [data-status]');
  if (el) el.innerHTML = html;
}

// Le SO o que a gaveta desenhou: campo que nao foi oferecido nao entra no que vai ao banco.
function poFluxoLeGaveta(g) {
  const v = {};
  const t = g.querySelector('[data-campo="texto"]');
  if (t) v.texto = t.value;
  const la = g.querySelector('[data-campo="lembrete_ativo"]');
  if (la) v.lembrete_ativo = la.checked;
  const lt = g.querySelector('[data-campo="lembrete_texto"]');
  if (lt) v.lembrete_texto = lt.value;
  const rs = g.querySelectorAll('[data-campo="rotulo"]');
  if (rs.length) v.rotulos = Array.from(rs).map(function (i) { return i.value; });
  /* A SECAO decide, nao as linhas: com a secao desenhada e zero linhas (a
     cliente excluiu todas), `atalhos` tem de chegar como lista VAZIA, senao
     excluir o ultimo atalho nunca gravaria. Sem a secao (card que nao le
     frase) a chave nem aparece - a mesma regra do resto da gaveta. */
  if (g.querySelector('[data-atalhos]')) {
    v.atalhos = Array.from(g.querySelectorAll('[data-atalho]')).map(function (l) {
      const val = function (sel) { const e = l.querySelector(sel); return e ? String(e.value == null ? '' : e.value) : ''; };
      return {
        tipo: val('[data-campo="at-tipo"]'),
        palavras: val('[data-campo="at-palavras"]').split(',').map(function (p) { return p.trim(); }).filter(function (p) { return p !== ''; }),
        destino: val('[data-campo="at-destino"]').trim(),
        saudacao: val('[data-campo="at-saudacao"]').trim()
      };
    });
  }
  if (PO_FLUXO_REMOV.length) v.remover = PO_FLUXO_REMOV.slice();
  return v;
}

async function poFluxoGavetaSalva() {
  const id = PO_FLUXO_CARD;
  const g = document.querySelector('#fl-gaveta');
  const card = id === null ? null : poFluxoCardAtual(id);
  const f = PO_FLUXOS.find(function (x) { return String(x.id) === String(PO_FLUXO_SEL); });
  if (!card || !g || !f) return;
  const botao = g.querySelector('[data-acao="salvar"]');
  if (botao) botao.disabled = true;
  PO_FLUXO_SALVANDO = true;
  poFluxoStatus('Salvando…');
  let patch;
  try {
    patch = await poFluxoSalva(card, poFluxoLeGaveta(g));
  } catch (e) {
    PO_FLUXO_SALVANDO = false;
    if (botao) botao.disabled = false;
    poFluxoStatus('<span class="fl-aviso">' + esc(e.message) + '</span>');
    return;
  }
  Object.assign(card, patch);
  /* Editou: o Publicar apaga ate nova conferencia. E se o fluxo publicado ainda
     bate com o rascunho NAO e palpite desta tela: vem do `ler`. Se o `ler` falhar,
     o estado fica desconhecido (null), nunca "igual" nem "diferente" por chute. */
  const conf = poFluxoConf(f.id);
  conf.edicoes += 1;
  conf.editadoDesde = true;
  conf.conferido = false;
  const edicoes = conf.edicoes;
  /* Ja gravou: a partir daqui as remocoes sao fatos, nao pendencias. O finally
     garante isso mesmo se o render lancar ou a gaveta nao reabrir (card que sumiu
     no recarregar): sem ele o flag ficaria travado, ou o Desfazer ficaria vivo
     para algo que ja esta no servidor. */
  try {
    try { await poFluxoRecarrega(); } catch (e) { const g2 = poFluxoAtual(); if (g2) g2.publicado_igual = null; }
    poFluxoRender();
    poFluxoAbre(id);
  } finally {
    PO_FLUXO_REMOV = [];
    PO_FLUXO_SALVANDO = false;
    const velho = g.querySelector('[data-aviso-remocao]');
    if (velho) velho.innerHTML = '';
  }
  poFluxoStatus('Salvo. Conferindo o fluxo…');
  try {
    // quem julga (variavel desconhecida, limite, botoes) e o endpoint, nunca esta tela
    const j = await poFluxoPost('conferir', { fluxo_id: f.id });
    // a conferencia pos-salvar vale como a do botao Conferir: libera (ou nao) o Publicar
    if (Array.isArray(j.problemas)) {
      conf.conferido = true;
      conf.problemas = j.problemas;
      conf.editadoDesde = conf.edicoes !== edicoes;
      poFluxoDesenhaBarra();
      /* A lista de problemas da tela tem de acompanhar a barra: senao o Publicar
         acende em cima do problema antigo, que o render reinjetou. */
      const atual = poFluxoAtual();
      if (atual && String(atual.id) === String(f.id)) poFluxoResultadoHtml(poFluxoResultado('conferir', { http: 200, j: j }, atual.cards));
    }
    if (PO_FLUXO_CARD !== String(id)) return;
    poFluxoStatus('Salvo. ' + poFluxoProblemas(j.problemas, id));
  } catch (e) {
    if (PO_FLUXO_CARD !== String(id)) return;
    poFluxoStatus('Salvo, mas não consegui conferir o fluxo: ' + esc(e.message));
  }
}

// Entrada que o app.js chama ao abrir a aba.
async function poCarregaFluxo() {
  const box = document.querySelector('#fluxo-lista');
  if (box) box.innerHTML = '<p class="fl-vazio">Carregando o fluxo…</p>';
  try {
    const j = await poFluxoPost('ler');
    PO_FLUXOS = Array.isArray(j.fluxos) ? j.fluxos : [];
    await poApresCarrega();
    poFluxoRender();
  } catch (e) {
    if (box) box.innerHTML = '<p class="fl-aviso">' + esc(e.message) + '</p>';
  }
}
