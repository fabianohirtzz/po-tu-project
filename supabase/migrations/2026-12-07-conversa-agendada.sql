-- Ajustes da reuniao de 07/12/2026: card com pausa (config.atraso_min).
-- A conversa fica em estado 'agendado' e o cron (wa-cron.php, a cada 10 min)
-- envia o card quando agendado_at passa, so entre 9h e 20h (America/Sao_Paulo).
-- `estado` e texto livre (sem check), entao basta a coluna nova.
alter table public.po_wa_conversas add column if not exists agendado_at timestamptz;
create index if not exists po_wa_conversas_agendado_idx
  on public.po_wa_conversas (agendado_at) where estado = 'agendado';
