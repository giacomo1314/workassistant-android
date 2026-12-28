export default async (req) => {
  if (req.method !== 'POST') {
    return Response.json(
      { error: 'Metodo non consentito' },
      { status: 405 }
    );
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      throw new Error('Chiave Gemini non configurata su Netlify');
    }

    const { messages } = await req.json();

    if (!Array.isArray(messages)) {
      return Response.json(
        { error: 'Messaggi non validi' },
        { status: 400 }
      );
    }

    const systemMessage = messages.find(
      (m) => m.role === 'system'
    );

    const contents = messages
      .filter(
        (m) =>
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.content === 'string'
      )
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          ...(systemMessage
            ? {
                system_instruction: {
                  parts: [{ text: systemMessage.content }],
                },
              }
            : {}),
          contents,
          generationConfig: {
            maxOutputTokens: 300,
            temperature: 0.7,
          },
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error('Errore Gemini:', data);
      return Response.json(
        { error: 'Gemini non è riuscito a rispondere.' },
        { status: 502 }
      );
    }

    const answer =
      data.candidates?.[0]?.content?.parts
        ?.map((part) => part.text || '')
        .join('')
        .trim() || 'Non ho trovato una risposta.';

    return Response.json({ answer });
  } catch (error) {
    console.error(error);
    return Response.json(
      { error: 'Errore durante la richiesta AI.' },
      { status: 500 }
    );
  }
};