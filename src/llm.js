// Free LLM API Engine (Zero-Key Pollinations + Optional Free BYOK: Groq, Gemini, OpenRouter)

export const MODES = {
  arena: {
    name: 'AI Battle Arena',
    desc: 'Two AI personas answer your prompt side-by-side. Vote for the better response!',
    placeholder: 'Ask anything or paste a coding problem (e.g. Explain closures in JS with a real example)...',
    sysA: 'You are a crisp, ultra-practical Senior Software Engineer. Answer directly with clean code and zero fluff.',
    sysB: 'You are a creative, insightful Tech Educator. Explain with a memorable analogy, edge cases, and clear examples.',
    labelA: 'Persona A • Pragmatic Engineer',
    labelB: 'Persona B • Creative Educator',
  },
  roast: {
    name: 'Code Roaster & Fixer',
    desc: 'Paste your code to get a witty developer roast AND a clean, optimized rewrite.',
    placeholder: 'Paste your JavaScript, Python, or HTML snippet here...',
    sys: 'You are a witty senior developer. First, give a short, funny 3-bullet roast of the code. Then provide a clean, fixed, production-ready version in a code block.',
  },
  prompt: {
    name: 'Prompt Enhancer',
    desc: 'Turn a rough 1-line idea into a structured, pro-grade AI prompt.',
    placeholder: 'Enter a rough prompt (e.g. make me a study plan for cybersecurity)...',
    sys: 'You are a Prompt Engineering expert. Rewrite the user input into a structured, high-clarity prompt with Role, Context, Constraints, and Output Format.',
  },
  security: {
    name: 'Code Security Auditor',
    desc: 'Paste code, SQL, or config to spot vulnerabilities, leaks, and fixes.',
    placeholder: 'Paste code or config snippet to audit for security flaws...',
    sys: 'You are an Application Security Engineer. Identify security vulnerabilities (XSS, SQLi, hardcoded secrets, auth flaws), rate severity, and show the patched code.',
  },
  chat: {
    name: 'Free AI Chat',
    desc: 'General-purpose AI assistant powered by free LLM APIs.',
    placeholder: 'Ask anything — coding, debugging, Linux, cybersecurity, or ideas...',
    sys: 'You are NeuroDuel AI, a helpful, concise, and technically accurate assistant.',
  },
};

export async function callFreeLLM({ provider, apiKey, keysMap = {}, systemPrompt, userPrompt, modelHint = 'openai' }) {
  const t0 = performance.now();

  const tryOpenAICompat = async (url, key, model, label) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.7,
      }),
    });
    if (!res.ok) throw new Error(`${label} HTTP ${res.status}`);
    const data = await res.json();
    return {
      text: data.choices?.[0]?.message?.content || 'No response',
      ms: Math.round(performance.now() - t0),
      source: `${label} (${model})`,
    };
  };

  if (provider === 'auto') {
    const chain = [
      ['groq', 'https://api.groq.com/openai/v1/chat/completions', 'openai/gpt-oss-120b', 'Groq'],
      ['groq', 'https://api.groq.com/openai/v1/chat/completions', 'openai/gpt-oss-20b', 'Groq'],
      ['cerebras', 'https://api.cerebras.ai/v1/chat/completions', 'llama-3.3-70b', 'Cerebras'],
      ['cohere', 'https://api.cohere.ai/compatibility/v1/chat/completions', 'command-r-plus', 'Cohere'],
      ['openrouter', 'https://openrouter.ai/api/v1/chat/completions', 'meta-llama/llama-3.3-70b-instruct:free', 'OpenRouter'],
    ];
    for (const [pid, url, model, label] of chain) {
      const k = keysMap[pid];
      if (!k) continue;
      try {
        return await tryOpenAICompat(url, k, model, label);
      } catch {
        // failover to next
      }
    }
    if (keysMap.gemini) {
      try {
        const gUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(keysMap.gemini)}`;
        const res = await fetch(gUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          }),
        });
        if (res.ok) {
          const data = await res.json();
          return {
            text: data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response',
            ms: Math.round(performance.now() - t0),
            source: 'Google Gemini 2.5 Flash',
          };
        }
      } catch {
        // failover to pollinations
      }
    }
  }

  if (provider === 'groq' && apiKey) {
    for (const m of ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant']) {
      try {
        return await tryOpenAICompat('https://api.groq.com/openai/v1/chat/completions', apiKey, m, 'Groq');
      } catch (e) {
        if (m === 'llama-3.1-8b-instant') throw e;
      }
    }
  }

  if (provider === 'gemini' && apiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      }),
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = await res.json();
    return {
      text: data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response',
      ms: Math.round(performance.now() - t0),
      source: 'Google Gemini 2.5 Flash',
    };
  }

  if (provider === 'openrouter' && apiKey) {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'meta-llama/llama-3.3-70b-instruct:free',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenRouter HTTP ${res.status}`);
    const data = await res.json();
    return {
      text: data.choices?.[0]?.message?.content || 'No response',
      ms: Math.round(performance.now() - t0),
      source: 'OpenRouter (:free)',
    };
  }

  if (provider === 'cerebras' && apiKey) {
    const res = await fetch('https://api.cerebras.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Cerebras HTTP ${res.status}`);
    const data = await res.json();
    return {
      text: data.choices?.[0]?.message?.content || 'No response',
      ms: Math.round(performance.now() - t0),
      source: 'Cerebras (Llama 3.3 70B)',
    };
  }

  if (provider === 'cohere' && apiKey) {
    const res = await fetch('https://api.cohere.ai/compatibility/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'command-r-plus',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Cohere HTTP ${res.status}`);
    const data = await res.json();
    return {
      text: data.choices?.[0]?.message?.content || 'No response',
      ms: Math.round(performance.now() - t0),
      source: 'Cohere (Command R+)',
    };
  }

  // Default: Zero-Key Free Pollinations AI (POST then GET fallback)
  try {
    const res = await fetch('https://text.pollinations.ai/openai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: modelHint,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (res.ok) {
      const data = await res.json();
      return {
        text: data.choices?.[0]?.message?.content || 'No response',
        ms: Math.round(performance.now() - t0),
        source: `Pollinations Free (${modelHint})`,
      };
    }
  } catch {
    // fallback below
  }

  // Fallback GET endpoint
  try {
    const getUrl = `https://text.pollinations.ai/${encodeURIComponent(userPrompt)}?system=${encodeURIComponent(systemPrompt)}&model=${encodeURIComponent(modelHint)}`;
    const res2 = await fetch(getUrl);
    if (res2.ok) {
      const txt = await res2.text();
      return {
        text: txt,
        ms: Math.round(performance.now() - t0),
        source: `Pollinations Free (${modelHint})`,
      };
    }
  } catch {
    // fallback to interactive demo preview
  }

  // Graceful Demo Preview if free public endpoint is rate-limited/blocked
  const isPersonaB = modelHint === 'mistral';
  const demoText = isPersonaB
    ? `### Creative Breakdown\nThink of **${userPrompt.slice(0, 48)}** like a relay race:\n\n- **Step 1**: Define clear boundaries and handle edge cases early.\n- **Step 2**: Keep functions small, testable, and predictable.\n\n\`\`\`js\n// Clean, readable approach\nexport async function runTask(input) {\n  if (!input) throw new Error('Input required');\n  return { ok: true, data: input };\n}\n\`\`\`\n\n*Tip: Add a free **Groq** or **Gemini** key in ⚙️ Settings for live cloud LLM responses anytime!*`
    : `### Direct Engineering Solution\nHere is a concise, production-ready approach for **${userPrompt.slice(0, 48)}**:\n\n\`\`\`python\ndef handle_request(payload: str) -> dict:\n    clean = payload.strip()\n    return {"status": "ok", "length": len(clean)}\n\`\`\`\n\n- **Performance**: O(n) time, zero external dependencies.\n- **Security**: Always validate & sanitize untrusted inputs.\n\n*Note: Public zero-key endpoint was rate-limited here — plug in a free **Groq / Gemini / OpenRouter** key in ⚙️ Settings for live inference.*`;

  return {
    text: demoText,
    ms: Math.round(performance.now() - t0),
    source: `Offline Preview (${modelHint})`,
  };
}

export function renderMarkdown(md) {
  const esc = (s) =>
    String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

  // Extract fenced code blocks first
  const blocks = [];
  let text = String(md).replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = blocks.length;
    blocks.push(
      `<div class="code-wrap"><div class="code-head"><span>${esc(lang || 'code')}</span><button type="button" class="copy-code-btn">Copy</button></div><pre><code>${esc(code.trimEnd())}</code></pre></div>`
    );
    return `@@CODE_BLOCK_${idx}@@`;
  });

  text = esc(text);
  text = text.replace(/^### (.+)$/gm, '<h4>$1</h4>');
  text = text.replace(/^## (.+)$/gm, '<h3>$1</h3>');
  text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
  text = text.replace(/^- (.+)$/gm, '<li>$1</li>');
  text = text.replace(/(<li>.*<\/li>\n?)+/g, (m) => `<ul>${m}</ul>`);
  text = text.replace(/\n{2,}/g, '</p><p>');
  text = `<p>${text}</p>`;
  text = text.replace(/<p>\s*(@@CODE_BLOCK_\d+@@)\s*<\/p>/g, '$1');

  blocks.forEach((b, i) => {
    text = text.replace(`@@CODE_BLOCK_${i}@@`, b);
  });
  return text;
}
