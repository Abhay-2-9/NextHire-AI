export class ProviderError extends Error {
  constructor(status) {
    super('AI provider request failed');
    this.status = status;
  }
}

export const usesGemini = (task) => task === 'resume' || task === 'feedback';

// Only the requested text and the career context assembled in ai.js leave this server.
export async function hostedText(
  config,
  task,
  messages,
  signal,
  fetcher = fetch,
  responseJsonSchema,
) {
  const gemini = usesGemini(task);
  const [url, headers, body] = gemini
    ? [
        'https://generativelanguage.googleapis.com/v1beta/models/' +
          encodeURIComponent(config.geminiModel) +
          ':generateContent',
        { 'x-goog-api-key': config.geminiKey },
        {
          systemInstruction: { parts: [{ text: messages[0].content }] },
          contents: [{ role: 'user', parts: [{ text: messages[1].content }] }],
          ...(responseJsonSchema && {
            generationConfig: { responseMimeType: 'application/json', responseJsonSchema },
          }),
        },
      ]
    : [
        'https://openrouter.ai/api/v1/chat/completions',
        { Authorization: 'Bearer ' + config.openRouterKey },
        {
          model: config.openRouterModel,
          messages,
          stream: false,
          ...(task === 'skills'
            ? { max_tokens: 1100, reasoning: { enabled: false } }
            : { max_tokens: config.openRouterModel === 'openrouter/free' ? 3200 : 1600 }),
          ...(responseJsonSchema && {
            response_format: {
              type: 'json_schema',
              json_schema: {
                name: {
                  compare: 'skill_comparison',
                  skills: 'transferable_skills',
                  questions: 'interview_questions',
                  roadmap: 'practice_plan',
                  email: 'email_draft',
                }[task],
                strict: true,
                schema: responseJsonSchema,
              },
            },
          }),
        },
      ];
  let result;
  try {
    const response = await fetcher(url, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
      redirect: 'error',
    });
    if (!response.ok) throw new ProviderError(response.status);
    result = await response.json();
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof ProviderError) throw error;
    if (error instanceof TypeError || error instanceof SyntaxError) throw new ProviderError(502);
    throw error;
  }
  if (result?.error) throw new ProviderError(Number(result.error.code) || 502);
  const answer = gemini ? result?.candidates?.[0] : result?.choices?.[0];
  if (
    !answer ||
    ['length', 'error'].includes(answer.finish_reason) ||
    answer.finishReason === 'MAX_TOKENS'
  )
    throw new ProviderError(502);
  return gemini
    ? answer.content?.parts
        ?.filter((p) => !p.thought)
        .map((p) => p.text)
        .join('')
    : answer.message?.content;
}
