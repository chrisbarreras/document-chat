// SPDX-License-Identifier: Apache-2.0
import { describe, it, expect, beforeAll } from 'vitest';
import {
  adminClient,
  signedInUser,
  seedDocument,
  seedChunks,
  type TestUser,
} from '../test/integration-helpers';

// A document's passages (`chunks`), its processing timeline
// (`ingestion_events`) and an answer's citations are written only by the
// server, through the service role: the ingestion pipeline and the chat's
// saved answers. The owner reads them and writes none of them with their
// own token through PostgREST, so what the chat searches and cites is what
// the pipeline produced. Deleting the document or chat still removes them
// (foreign-key cascades aren't subject to RLS).

const admin = adminClient();

let owner: TestUser;
let documentId: string;
let chunkId: string;
let eventId: string;
let messageId: string;
let citationId: string;

beforeAll(async () => {
  owner = await signedInUser(admin, 'ro-owner');
  documentId = await seedDocument(owner.client, {
    workspaceId: owner.workspaceId,
    userId: owner.userId,
  });
  chunkId = (await seedChunks(admin, documentId, 2))[0]!;

  const ev = await admin
    .from('ingestion_events')
    .insert({ document_id: documentId, event: 'state_changed', to_state: 'ready' })
    .select('id')
    .single();
  expect(ev.error).toBeNull();
  eventId = (ev.data as { id: string }).id;

  const chat = await owner.client
    .from('chats')
    .insert({ workspace_id: owner.workspaceId, user_id: owner.userId, title: 'Chat' })
    .select('id')
    .single();
  expect(chat.error).toBeNull();
  const msg = await admin
    .from('messages')
    .insert({ chat_id: (chat.data as { id: string }).id, role: 'assistant', content: 'answer' })
    .select('id')
    .single();
  expect(msg.error).toBeNull();
  messageId = (msg.data as { id: string }).id;
  const cit = await admin
    .from('citations')
    .insert({ message_id: messageId, chunk_id: chunkId, document_id: documentId, index: 0 })
    .select('id')
    .single();
  expect(cit.error).toBeNull();
  citationId = (cit.data as { id: string }).id;
});

const truth = async (table: string, id: string) =>
  (await admin.from(table).select('*').eq('id', id).single()).data as Record<string, unknown>;

describe('the document owner', () => {
  it('reads the passages, processing events and citations', async () => {
    const chunks = await owner.client.from('chunks').select('id').eq('document_id', documentId);
    expect(chunks.error).toBeNull();
    expect(chunks.data).toHaveLength(2);
    const events = await owner.client.from('ingestion_events').select('id').eq('id', eventId);
    expect(events.error).toBeNull();
    expect(events.data).toHaveLength(1);
    const cits = await owner.client.from('citations').select('id').eq('id', citationId);
    expect(cits.error).toBeNull();
    expect(cits.data).toHaveLength(1);
  });

  it('cannot rewrite a passage', async () => {
    const { error } = await owner.client
      .from('chunks')
      .update({ text: 'rewritten' })
      .eq('id', chunkId);
    expect(error?.code).toBe('42501');
    expect((await truth('chunks', chunkId)).text).toBe('chunk 0');
  });

  it('cannot delete a passage', async () => {
    const { error } = await owner.client.from('chunks').delete().eq('id', chunkId);
    expect(error?.code).toBe('42501');
    expect(await truth('chunks', chunkId)).toBeTruthy();
  });

  it('cannot add a passage', async () => {
    const { error } = await owner.client.from('chunks').insert({
      document_id: documentId,
      index: 99,
      text: 'planted',
      token_count: 1,
      embedding_model: 'text-embedding-3-small',
      char_start: 0,
      char_end: 1,
      page_number: 1,
    });
    expect(error?.code).toBe('42501');
    const { data } = await admin.from('chunks').select('id').eq('document_id', documentId);
    expect(data).toHaveLength(2);
  });

  it('cannot add, change or delete a processing event', async () => {
    const ins = await owner.client
      .from('ingestion_events')
      .insert({ document_id: documentId, event: 'state_changed', to_state: 'failed' });
    expect(ins.error?.code).toBe('42501');
    const upd = await owner.client
      .from('ingestion_events')
      .update({ error: 'forged' })
      .eq('id', eventId);
    expect(upd.error?.code).toBe('42501');
    const del = await owner.client.from('ingestion_events').delete().eq('id', eventId);
    expect(del.error?.code).toBe('42501');
    expect((await truth('ingestion_events', eventId)).error ?? null).toBeNull();
    const { data } = await admin
      .from('ingestion_events')
      .select('id')
      .eq('document_id', documentId);
    expect(data).toHaveLength(1);
  });

  it('cannot add, change or delete a citation', async () => {
    const ins = await owner.client.from('citations').insert({
      message_id: messageId,
      chunk_id: chunkId,
      document_id: documentId,
      index: 1,
    });
    expect(ins.error?.code).toBe('42501');
    const upd = await owner.client.from('citations').update({ score: 0.5 }).eq('id', citationId);
    expect(upd.error?.code).toBe('42501');
    const del = await owner.client.from('citations').delete().eq('id', citationId);
    expect(del.error?.code).toBe('42501');
    const { data } = await admin.from('citations').select('id').eq('message_id', messageId);
    expect(data).toHaveLength(1);
  });
});

describe('deleting the parent', () => {
  it('still removes a document’s passages and events', async () => {
    const doc = await seedDocument(owner.client, {
      workspaceId: owner.workspaceId,
      userId: owner.userId,
    });
    await seedChunks(admin, doc, 1);
    await admin
      .from('ingestion_events')
      .insert({ document_id: doc, event: 'state_changed', to_state: 'ready' });
    const del = await owner.client.from('documents').delete().eq('id', doc).select('id');
    expect(del.error).toBeNull();
    expect(del.data).toHaveLength(1);
    expect((await admin.from('chunks').select('id').eq('document_id', doc)).data).toEqual([]);
    expect((await admin.from('ingestion_events').select('id').eq('document_id', doc)).data).toEqual(
      [],
    );
  });
});
