-- SPDX-License-Identifier: Apache-2.0
--
-- Passages, processing events and citations are read-only to clients.
--
-- `chunks` (a document's passages, which search and citations use),
-- `ingestion_events` (its processing timeline) and `citations` (which
-- passages an answer cites) are written only by the server through the
-- service role: the ingestion pipeline (lib/inngest/storage.ts) and the
-- chat's saved answers (lib/chats-store.ts). Their `for all` owner policies
-- also let the owner's own token write them through PostgREST, so what the
-- chat searches and cites could differ from what the pipeline produced.
--
-- The owner keeps reading all three. Deleting a document or chat still
-- removes them: foreign-key cascades aren't subject to RLS or privileges.

-- ── chunks ───────────────────────────────────────────────────────────────────
drop policy if exists chunks_rw_own on public.chunks;

create policy chunks_select_own on public.chunks
  for select to authenticated
  using (
    exists (
      select 1
      from public.documents d
      join public.workspaces w on w.id = d.workspace_id
      where d.id = document_id and w.owner_id = auth.uid()
    )
  );

revoke insert, update, delete, truncate, references, trigger on public.chunks from anon, authenticated;

-- ── ingestion_events ─────────────────────────────────────────────────────────
drop policy if exists ingestion_events_rw_own on public.ingestion_events;

create policy ingestion_events_select_own on public.ingestion_events
  for select to authenticated
  using (
    exists (
      select 1
      from public.documents d
      join public.workspaces w on w.id = d.workspace_id
      where d.id = document_id and w.owner_id = auth.uid()
    )
  );

revoke insert, update, delete, truncate, references, trigger on public.ingestion_events from anon, authenticated;

-- ── citations ────────────────────────────────────────────────────────────────
drop policy if exists citations_rw_own on public.citations;

create policy citations_select_own on public.citations
  for select to authenticated
  using (
    exists (
      select 1
      from public.messages m
      join public.chats c on c.id = m.chat_id
      join public.workspaces w on w.id = c.workspace_id
      where m.id = message_id and w.owner_id = auth.uid()
    )
  );

revoke insert, update, delete, truncate, references, trigger on public.citations from anon, authenticated;
