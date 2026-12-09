<?php
/* ============================================================
   Compressao do PDF do roteiro (Ghostscript no servidor).

   Por que existe: a cliente exporta o roteiro do Word com as fotos em
   resolucao de impressao, e o PDF chega com 25 a 30 MB. Ele vai para o
   download do site e para o WhatsApp do lead (o robo manda o arquivo).
   Em 07/12/2026 os cinco maiores foram comprimidos a mao (Vietna 25,8 ->
   5,8 MB) e o proximo envio pelo painel voltou a subir pesado.

   Regra: na duvida, fica o ORIGINAL. O comprimido so substitui quando
     - comeca com "%PDF-",
     - tem o MESMO numero de paginas (pagina perdida e roteiro errado),
     - e ficou pelo menos 10% menor (abaixo disso nao compensa o risco).
   Ghostscript ausente, com erro ou sem resposta = original, sem erro na
   tela: o envio nunca falha por causa da compressao.

   /ebook = imagens a 150 dpi, que e o que uma tela de celular mostra.
============================================================ */

const PO_PDF_MIN_BYTES = 1048576;   // abaixo de 1 MB nem tenta
const PO_PDF_GANHO_MIN = 0.10;      // precisa economizar 10% ou mais

function po_pdf_gs() {
    foreach (['/usr/bin/gs', '/bin/gs', '/usr/local/bin/gs'] as $b) {
        if (@is_executable($b)) return $b;
    }
    return null;
}

/** Decisao pura: o arquivo comprimido pode substituir o original? */
function po_pdf_aceita($orig_bytes, $novo_bytes, $pag_orig, $pag_novo, $cabecalho) {
    if ($cabecalho !== '%PDF-') return false;
    if ($novo_bytes < 64 || $orig_bytes <= 0) return false;
    if ($pag_orig === null || $pag_orig < 1 || $pag_orig !== $pag_novo) return false;
    return $novo_bytes <= $orig_bytes * (1 - PO_PDF_GANHO_MIN);
}

function po_pdf_cmd_comprime($gs, $in, $out) {
    return escapeshellarg($gs)
        . ' -q -dNOPAUSE -dBATCH -dSAFER -sDEVICE=pdfwrite -dCompatibilityLevel=1.5'
        . ' -dPDFSETTINGS=/ebook -dDetectDuplicateImages=true'
        . ' -sOutputFile=' . escapeshellarg($out) . ' ' . escapeshellarg($in) . ' 2>&1';
}

function po_pdf_paginas($gs, $arq) {
    // runpdfbegin exige -dNOSAFER no gs 9.x; o caminho vai como string
    // PostScript, entao parenteses e barras invertidas sao escapados.
    $ps = '(' . strtr($arq, ['\\' => '\\\\', '(' => '\\(', ')' => '\\)']) . ')';
    $cmd = escapeshellarg($gs) . ' -q -dNODISPLAY -dNOSAFER -c '
        . escapeshellarg($ps . ' (r) file runpdfbegin pdfpagecount = quit') . ' 2>/dev/null';
    $r = trim((string) @shell_exec($cmd));
    return preg_match('/^\d+$/', $r) ? (int) $r : null;
}

/**
 * Comprime $arq NO LUGAR (mesmo caminho, mesmo nome).
 * Devolve ['antes' => bytes, 'depois' => bytes, 'motivo' => texto].
 */
function po_pdf_comprime($arq, $gs = null) {
    clearstatcache(true, $arq);
    $antes = (int) @filesize($arq);
    $res = ['antes' => $antes, 'depois' => $antes, 'motivo' => ''];
    if ($antes < PO_PDF_MIN_BYTES) { $res['motivo'] = 'pequeno'; return $res; }
    if (!function_exists('shell_exec')) { $res['motivo'] = 'sem shell_exec'; return $res; }
    $gs = $gs ?: po_pdf_gs();
    if ($gs === null) { $res['motivo'] = 'sem ghostscript'; return $res; }

    @set_time_limit(300);
    $tmp = $arq . '.gs-' . bin2hex(random_bytes(4)) . '.tmp';
    @shell_exec(po_pdf_cmd_comprime($gs, $arq, $tmp));
    clearstatcache(true, $tmp);
    $novo = is_file($tmp) ? (int) filesize($tmp) : 0;
    $cab = '';
    if ($novo > 0) { $fh = @fopen($tmp, 'rb'); if ($fh) { $cab = (string) fread($fh, 5); fclose($fh); } }

    $pag_orig = po_pdf_paginas($gs, $arq);
    $pag_novo = $novo > 0 ? po_pdf_paginas($gs, $tmp) : null;

    if (!po_pdf_aceita($antes, $novo, $pag_orig, $pag_novo, $cab)) {
        @unlink($tmp);
        $res['motivo'] = $novo === 0 ? 'ghostscript falhou'
            : ($pag_orig !== $pag_novo ? 'paginas diferentes' : 'ganho pequeno');
        return $res;
    }
    if (!@rename($tmp, $arq)) { @unlink($tmp); $res['motivo'] = 'falha ao gravar'; return $res; }
    @chmod($arq, 0644);
    $res['depois'] = $novo;
    $res['motivo'] = 'comprimido';
    return $res;
}
