import { z } from 'zod';
import {
  deleteConversationCascade,
  findMany,
  findOne,
  insertOne,
  nowStr,
  updateOne,
} from '../db/database.ts';
import { createRouter } from '../utils/asyncRouter.ts';
import { generateId } from '../security/crypto.ts';
import { aiRateLimiter, requireAuth } from '../middleware/auth.ts';
import { generatePennyAiResponse, getPennyTip, PennyAiUpstreamError } from '../services/pennyAiService.ts';

const router = createRouter();
router.use(requireAuth);

// Lightweight contextual tip for the floating Penny robot (no LLM call, safe to poll)
router.get('/tip', async (req, res) => {
  try {
    res.json(await getPennyTip(req.user!.id));
  } catch {
    res.json({ tip: 'Hi! Ask me anything about your money.', mood: 'happy', prompt: 'What can you help me with?' });
  }
});

router.get('/conversations', async (req, res) => {
  const rows = await findMany(
    'ai_conversations',
    { user_id: req.user!.id },
    { sort: { updated_at: -1 }, limit: 30 }
  );

  res.json({
    conversations: rows.map((r) => ({
      id: r.id,
      title: r.title,
      contextProductIds: JSON.parse(String(r.context_product_ids_json || '[]')),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
  });
});

router.get('/conversations/:id/messages', async (req, res) => {
  const convId = String(req.params.id);
  const conv = await findOne('ai_conversations', { id: convId, user_id: req.user!.id });

  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }

  const messages = await findMany(
    'ai_messages',
    { conversation_id: convId, user_id: req.user!.id },
    { sort: { created_at: 1, _id: 1 } }
  );

  res.json({
    conversation: {
      id: conv.id,
      title: conv.title,
      contextProductIds: JSON.parse(String(conv.context_product_ids_json || '[]')),
    },
    messages: messages.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      structured: m.structured_json ? JSON.parse(String(m.structured_json)) : null,
      createdAt: m.created_at,
    })),
  });
});

router.delete('/conversations/:id', async (req, res) => {
  await deleteConversationCascade({ id: String(req.params.id), user_id: req.user!.id });
  res.json({ ok: true });
});

router.delete('/conversations', async (req, res) => {
  await deleteConversationCascade({ user_id: req.user!.id });
  res.json({ ok: true });
});

router.post('/chat', aiRateLimiter, async (req, res) => {
  const schema = z.object({
    conversationId: z.string().optional(),
    message: z.string().trim().min(2).max(1500),
    contextProductIds: z.array(z.string()).max(4).optional().default([]),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid question for Penny AI.' });
    return;
  }

  const userId = req.user!.id;
  let conversationId = parsed.data.conversationId;
  let contextProductIds = parsed.data.contextProductIds;
  let createdNewConversation = false;

  if (conversationId) {
    const existing = await findOne('ai_conversations', { id: conversationId, user_id: userId });

    if (!existing) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    if (contextProductIds.length === 0) {
      contextProductIds = JSON.parse(existing.context_product_ids_json || '[]');
    } else {
      await updateOne(
        'ai_conversations',
        { id: conversationId },
        { context_product_ids_json: JSON.stringify(contextProductIds) }
      );
    }
  } else {
    conversationId = generateId();
    createdNewConversation = true;
    const title = parsed.data.message.slice(0, 64);
    await insertOne('ai_conversations', {
      id: conversationId,
      user_id: userId,
      title,
      context_product_ids_json: JSON.stringify(contextProductIds),
    });
  }

  const history = (await findMany(
    'ai_messages',
    { conversation_id: conversationId, user_id: userId },
    { sort: { created_at: 1, _id: 1 }, limit: 12 }
  )) as Array<{ role: 'user' | 'assistant'; content: string }>;

  try {
    const aiResult = await generatePennyAiResponse({
      userId,
      message: parsed.data.message,
      history,
      contextProductIds,
    });

    const userMsgId = generateId();
    const assistantMsgId = generateId();

    await insertOne('ai_messages', {
      id: userMsgId,
      conversation_id: conversationId,
      user_id: userId,
      role: 'user',
      content: parsed.data.message,
      structured_json: null,
    });
    await insertOne('ai_messages', {
      id: assistantMsgId,
      conversation_id: conversationId,
      user_id: userId,
      role: 'assistant',
      content: aiResult.text,
      structured_json: JSON.stringify(aiResult.structured),
    });
    await updateOne('ai_conversations', { id: conversationId }, { updated_at: nowStr() });

    res.json({
      conversationId,
      userMessageId: userMsgId,
      assistantMessage: {
        id: assistantMsgId,
        role: 'assistant',
        content: aiResult.text,
        structured: aiResult.structured,
        createdAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    if (createdNewConversation) {
      await deleteConversationCascade({ id: conversationId, user_id: userId });
    }

    if (err instanceof PennyAiUpstreamError) {
      res.status(err.statusCode).json({
        error: err.message,
        retryable: err.retryable,
      });
      return;
    }

    res.status(502).json({
      error: 'Penny AI had trouble completing that request. Please try again in a moment.',
      retryable: true,
    });
  }
});

export default router;
