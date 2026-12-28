
import { pipeline, env } from '@huggingface/transformers';

let generator: any = null;
let loadingPromise: Promise<any> | null = null;

// Riduce il carico sul browser, soprattutto sui dispositivi mobili.
env.backends.onnx.wasm.numThreads = 1;

self.onmessage = async (event: MessageEvent) => {
  const { id, messages } = event.data;

  try {
    if (!generator) {
      if (!loadingPromise) {
        self.postMessage({
          id,
          type: 'status',
          message: 'Sto caricando il modello AI...',
        });

        loadingPromise = pipeline(
          'text-generation',
          'onnx-community/Qwen2.5-0.5B-Instruct',
          {
            dtype: 'q4',
          }
        );
      }

      generator = await loadingPromise;
    }

    self.postMessage({
      id,
      type: 'status',
      message: 'Sto preparando la risposta...',
    });

    const result = await generator(messages, {
      max_new_tokens: 64,
      do_sample: false,
      repetition_penalty: 1.1,
    });

    const generated = result[0]?.generated_text;
    let answer = '';

    if (Array.isArray(generated)) {
      const lastAssistant = [...generated]
        .reverse()
        .find(
          (item: any) =>
            item?.role === 'assistant' &&
            typeof item?.content === 'string'
        );

      answer = lastAssistant?.content || '';
    } else if (typeof generated === 'string') {
      answer = generated.trim();
    }

    self.postMessage({
      id,
      type: 'result',
      answer: answer.trim(),
    });
  } catch (error) {
    loadingPromise = null;

    self.postMessage({
      id,
      type: 'error',
      message:
        error instanceof Error
          ? error.message
          : 'Errore durante la generazione.',
    });
  }
};

