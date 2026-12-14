-- Roteiros pedidos junto com o principal ("Puglia e Balcas", "2 e 4"), 14/12/2026.
-- O card de PDF manda um documento para cada um e esvazia a lista. Guardado na
-- conversa porque a cadeia pode pausar (card com atraso) entre o pedido e o PDF.
alter table public.po_wa_conversas
  add column if not exists roteiros_extra jsonb not null default '[]'::jsonb;
