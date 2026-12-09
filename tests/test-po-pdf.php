<?php
/* Compressao do PDF do roteiro (lib/po-pdf.php, 08/12/2026).
   Na duvida fica o ORIGINAL: o comprimido so entra com cabecalho de PDF,
   o mesmo numero de paginas e pelo menos 10% de ganho. Sem Ghostscript o
   envio segue com o original, sem erro. */
require __DIR__ . '/../lib/po-pdf.php';
function ok($cond, $msg) { if (!$cond) { fwrite(STDERR, "ASSERT: $msg\n"); exit(1); } }

$MB = 1048576;

/* ---------- a decisao ---------- */
ok(po_pdf_aceita(30 * $MB, 6 * $MB, 12, 12, '%PDF-'), '30 MB -> 6 MB com as mesmas 12 paginas entra');
ok(!po_pdf_aceita(30 * $MB, 6 * $MB, 12, 11, '%PDF-'), 'pagina perdida nunca entra');
ok(!po_pdf_aceita(30 * $MB, 6 * $MB, null, null, '%PDF-'), 'sem contar paginas nao entra');
ok(!po_pdf_aceita(30 * $MB, 6 * $MB, 12, 12, '<html'), 'saida que nao e PDF nao entra');
ok(!po_pdf_aceita(10 * $MB, (int) (9.5 * $MB), 4, 4, '%PDF-'), 'ganho de 5% nao compensa');
ok(po_pdf_aceita(10 * $MB, 9 * $MB, 4, 4, '%PDF-'), 'ganho de exatamente 10% entra');
ok(!po_pdf_aceita(10 * $MB, 12 * $MB, 4, 4, '%PDF-'), 'maior que o original nunca entra');
ok(!po_pdf_aceita(10 * $MB, 10, 4, 4, '%PDF-'), 'arquivo minusculo e saida quebrada');

/* ---------- o comando ---------- */
$cmd = po_pdf_cmd_comprime('/usr/bin/gs', "/x/a b'c.pdf", '/x/out.tmp');
ok(strpos($cmd, '-dPDFSETTINGS=/ebook') !== false, 'perfil ebook (150 dpi)');
ok(strpos($cmd, '-dSAFER') !== false, 'a compressao roda em modo seguro');
ok(strpos($cmd, "a b'c.pdf") === false || strpos($cmd, escapeshellarg("/x/a b'c.pdf")) !== false,
   'caminho com espaco e aspas vai escapado');

/* ---------- fallbacks: o original fica ---------- */
$tmp = tempnam(sys_get_temp_dir(), 'popdf');
file_put_contents($tmp, '%PDF-1.4 pequeno');
$r = po_pdf_comprime($tmp);
ok($r['motivo'] === 'pequeno' && $r['depois'] === $r['antes'], 'abaixo de 1 MB nem tenta');
ok(file_get_contents($tmp) === '%PDF-1.4 pequeno', 'e o arquivo fica intacto');

file_put_contents($tmp, '%PDF-1.4 ' . str_repeat('x', 2 * $MB));
$antes = md5_file($tmp);
$r = po_pdf_comprime($tmp, __DIR__ . '/nao-existe-gs');
ok($r['depois'] === $r['antes'] && $r['motivo'] !== 'comprimido', 'Ghostscript que nao roda devolve o original');
ok(md5_file($tmp) === $antes, 'e o arquivo segue byte a byte igual');
ok(count(glob($tmp . '.gs-*')) === 0, 'sem sobra de temporario');
@unlink($tmp);

/* ---------- fiacao no envio ---------- */
$up = str_replace("\r\n", "\n", file_get_contents(__DIR__ . '/../upload-pdf.php'));
$p_comp = strpos($up, 'po_pdf_comprime($part)');
$p_pub  = strpos($up, '@rename($part, $final)');
ok($p_comp !== false && $p_pub !== false && $p_comp < $p_pub, 'o envio comprime ANTES de publicar');
ok(strpos($up, "'%PDF-'") < $p_comp, 'e so depois de conferir que e PDF');

echo "OK\n";
