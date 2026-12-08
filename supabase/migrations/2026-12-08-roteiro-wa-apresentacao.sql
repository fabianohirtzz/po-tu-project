-- Reuniao de 07/12/2026: apresentacao do roteiro no WhatsApp escrita roteiro a
-- roteiro, na aba Fluxo do painel. O robo usa este texto no {apresentacao};
-- vazio ou nulo, cai na descricao_curta (o comportamento de antes).
-- Aditiva: nada le a coluna alem do robo e da aba Fluxo.
alter table public.po_roteiros add column if not exists wa_apresentacao text;
