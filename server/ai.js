import { CATEGORIES, PRIORITIES, config } from './config.js';

async function callLLM(systemPrompt, userPrompt) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    if (config.groqApiKey) {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.groqApiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: config.groqModel,
          temperature: 0.3,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Groq HTTP ${res.status}`);
      const data = await res.json();
      const text = data.choices?.[0]?.message?.content?.trim();
      if (!text) throw new Error('Empty Groq response');
      return { text, provider: `Groq (${config.groqModel})`, isFallback: false };
    }

    if (config.geminiApiKey) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        config.geminiModel
      )}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.3 },
        }),
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!text) throw new Error('Empty Gemini response');
      return { text, provider: `Gemini (${config.geminiModel})`, isFallback: false };
    }

    if (config.openaiApiKey) {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.openaiApiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: config.openaiModel,
          temperature: 0.3,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
      const data = await res.json();
      const text = data.choices?.[0]?.message?.content?.trim();
      if (!text) throw new Error('Empty OpenAI response');
      return { text, provider: `OpenAI (${config.openaiModel})`, isFallback: false };
    }

    return null;
  } catch (err) {
    console.warn('[AI] Upstream LLM call failed, using local fallback:', err.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function heuristicClassify(subject, description) {
  const text = `${subject} ${description}`.toLowerCase();

  let category = 'General';
  if (/(invoice|charge|refund|billing|payment|card|subscription|price)/.test(text)) {
    category = 'Billing';
  } else if (/(error|500|502|503|bug|crash|api|webhook|timeout|broken|down|fail)/.test(text)) {
    category = 'Technical';
  } else if (/(login|password|2fa|two-factor|account|access|sso|locked|sign in)/.test(text)) {
    category = 'Account';
  } else if (/(feature|export|suggestion|request|would be nice|enhancement|roadmap)/.test(text)) {
    category = 'Feature Request';
  }

  let priority = 'Medium';
  if (/(urgent|outage|down|502|500|production|critical|immediately|asap|security)/.test(text)) {
    priority = 'Urgent';
  } else if (/(double charge|refund|cannot login|blocked|broken|error|fail)/.test(text)) {
    priority = 'High';
  } else if (/(feature|enhancement|suggestion|export|question|how do i)/.test(text)) {
    priority = 'Low';
  }

  return {
    category,
    priority,
    reason: `Matched keywords for ${category} (${priority} urgency).`,
    provider: 'Local Fallback (no LLM key configured)',
    isFallback: true,
  };
}

export async function suggestClassification(subject, description) {
  const systemPrompt = `You classify customer support tickets. Respond ONLY with valid JSON: {"category": one of ${JSON.stringify(
    CATEGORIES
  )}, "priority": one of ${JSON.stringify(PRIORITIES)}, "reason": "short 1-sentence reason"}.`;
  const userPrompt = `Subject: ${subject}\nDescription: ${description}`;

  const llm = await callLLM(systemPrompt, userPrompt);
  if (llm) {
    try {
      const cleaned = llm.text.replace(/^```json\s*|\s*```$/g, '');
      const parsed = JSON.parse(cleaned);
      if (CATEGORIES.includes(parsed.category) && PRIORITIES.includes(parsed.priority)) {
        return {
          category: parsed.category,
          priority: parsed.priority,
          reason: String(parsed.reason || 'Suggested by AI.'),
          provider: llm.provider,
          isFallback: false,
        };
      }
    } catch {
      // Fall through to deterministic fallback if JSON is malformed
    }
  }
  return heuristicClassify(subject, description);
}

export async function summarizeTicket(ticket, comments) {
  const publicThread = comments
    .filter((c) => !c.is_internal)
    .map((c) => `${c.author_name} (${c.author_role}): ${c.body}`)
    .join('\n');

  const systemPrompt =
    'You summarize customer support tickets for support agents in 2-3 concise bullet points: issue, current status, and next action.';
  const userPrompt = `Ticket #${ticket.id}: ${ticket.subject}\nCategory: ${ticket.category} | Priority: ${ticket.priority} | Status: ${ticket.status}\nDescription: ${ticket.description}\n\nConversation:\n${publicThread || '(No replies yet)'}`;

  const llm = await callLLM(systemPrompt, userPrompt);
  if (llm) {
    return { summary: llm.text, provider: llm.provider, isFallback: false };
  }

  const replyCount = comments.filter((c) => !c.is_internal).length;
  const internalCount = comments.filter((c) => c.is_internal).length;
  const snippet =
    ticket.description.length > 160 ? `${ticket.description.slice(0, 157)}...` : ticket.description;
  return {
    summary: [
      `• Issue: ${ticket.subject} (${ticket.category}, ${ticket.priority} priority) — ${snippet}`,
      `• Current State: Status is "${ticket.status}"${ticket.assignee_name ? `, assigned to ${ticket.assignee_name}` : ', currently unassigned'}.`,
      `• Activity: ${replyCount} customer-visible ${replyCount === 1 ? 'reply' : 'replies'} and ${internalCount} internal ${internalCount === 1 ? 'note' : 'notes'}.`,
    ].join('\n'),
    provider: 'Local Fallback (no LLM key configured)',
    isFallback: true,
  };
}

export async function suggestReply(ticket, comments) {
  const publicThread = comments
    .filter((c) => !c.is_internal)
    .map((c) => `${c.author_name} (${c.author_role}): ${c.body}`)
    .join('\n');

  const systemPrompt =
    'You draft polite, concise, actionable customer-visible support replies. Never mention internal notes or internal systems. Keep it under 120 words.';
  const userPrompt = `Customer: ${ticket.customer_name}\nSubject: ${ticket.subject}\nCategory: ${ticket.category} | Priority: ${ticket.priority} | Status: ${ticket.status}\nDescription: ${ticket.description}\n\nPublic conversation:\n${publicThread || '(No replies yet)'}`;

  const llm = await callLLM(systemPrompt, userPrompt);
  if (llm) {
    return { draft: llm.text, provider: llm.provider, isFallback: false };
  }

  const firstName = ticket.customer_name.split(' ')[0] || 'there';
  const nextStepByCategory = {
    Billing: 'We are reviewing the billing records and will confirm any refund or invoice adjustment shortly.',
    Technical: 'Our engineering team is investigating the error logs and will share a root-cause update as soon as possible.',
    Account: 'We are checking your account security settings and will guide you through restoring access right away.',
    'Feature Request': 'Thank you for sharing this feedback — we have logged it with our product team for review.',
    General: 'We are looking into your request and will follow up with more details shortly.',
  };

  return {
    draft: `Hi ${firstName},\n\nThank you for reaching out about "${ticket.subject}". ${
      nextStepByCategory[ticket.category] || nextStepByCategory.General
    }\n\nPlease let us know if you have any additional details to share in the meantime.\n\nBest regards,\nSupport Team`,
    provider: 'Local Fallback (no LLM key configured)',
    isFallback: true,
  };
}
