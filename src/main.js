import './style.css';
import { callFreeLLM, MODES, renderMarkdown } from './llm.js';

// --- Theme ---
const themeToggle = document.getElementById('theme-toggle');
const themeIcon = document.getElementById('theme-icon');
const themeLabel = document.getElementById('theme-label');

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('neuroduel_theme', theme);
  if (themeIcon && themeLabel) {
    themeIcon.textContent = theme === 'light' ? '🌙' : '☀️';
    themeLabel.textContent = theme === 'light' ? 'Black' : 'White';
  }
}
applyTheme(localStorage.getItem('neuroduel_theme') || 'dark');
themeToggle?.addEventListener('click', () => {
  const cur = document.documentElement.getAttribute('data-theme') || 'dark';
  applyTheme(cur === 'dark' ? 'light' : 'dark');
});

// Register PWA Service Worker
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// --- Provider Settings ---
let provider = localStorage.getItem('neuroduel_provider') || 'auto';
let apiKey = localStorage.getItem('neuroduel_apikey') || '';
let keysMap = JSON.parse(localStorage.getItem('neuroduel_keys_map') || '{}');
if (provider !== 'pollinations' && provider !== 'auto' && apiKey && !keysMap[provider]) {
  keysMap[provider] = apiKey;
}

const providerNames = {
  auto: 'Smart Auto-Failover',
  pollinations: 'Pollinations (Zero-Key)',
  groq: 'Groq (GPT-OSS 120B)',
  gemini: 'Gemini 2.5 Flash',
  cerebras: 'Cerebras (Llama 3.3)',
  cohere: 'Cohere (Command R+)',
  openrouter: 'OpenRouter (:free)',
};

function updateProviderBadge() {
  document.getElementById('active-provider-label').textContent = providerNames[provider] || providerNames.auto;
}
updateProviderBadge();

const modal = document.getElementById('settings-modal');
document.getElementById('settings-open-btn').addEventListener('click', () => {
  document.getElementById('provider-select').value = provider;
  document.getElementById('api-key-input').value = keysMap[provider] || apiKey;
  modal.classList.remove('hidden');
});
document.getElementById('settings-close-btn').addEventListener('click', () => modal.classList.add('hidden'));
document.getElementById('save-settings-btn').addEventListener('click', () => {
  provider = document.getElementById('provider-select').value;
  apiKey = document.getElementById('api-key-input').value.trim();
  if (apiKey && provider !== 'pollinations' && provider !== 'auto') {
    keysMap[provider] = apiKey;
  } else if (apiKey && provider === 'auto') {
    if (apiKey.startsWith('gsk_')) keysMap.groq = apiKey;
    else if (apiKey.startsWith('AIza')) keysMap.gemini = apiKey;
    else if (apiKey.startsWith('sk-or-')) keysMap.openrouter = apiKey;
  }
  localStorage.setItem('neuroduel_provider', provider);
  localStorage.setItem('neuroduel_apikey', apiKey);
  localStorage.setItem('neuroduel_keys_map', JSON.stringify(keysMap));
  updateProviderBadge();
  modal.classList.add('hidden');
});

// --- Mode & Scoreboard ---
let activeMode = 'arena';
let scoreA = parseInt(localStorage.getItem('neuroduel_score_a') || '0', 10);
let scoreB = parseInt(localStorage.getItem('neuroduel_score_b') || '0', 10);
document.getElementById('score-a').textContent = scoreA;
document.getElementById('score-b').textContent = scoreB;

const promptInput = document.getElementById('prompt-input');
const scoreboardEl = document.getElementById('arena-scoreboard');

document.querySelectorAll('.mode-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mode-tab').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeMode = btn.dataset.mode;
    const m = MODES[activeMode];
    document.getElementById('mode-title').textContent = m.name;
    document.getElementById('mode-desc').textContent = m.desc;
    promptInput.placeholder = m.placeholder;
    scoreboardEl.classList.toggle('hidden', activeMode !== 'arena');
  });
});

// Quick chips
document.querySelectorAll('.chip-btn').forEach((chip) => {
  chip.addEventListener('click', () => {
    promptInput.value = chip.dataset.sample || '';
    promptInput.focus();
  });
});

document.getElementById('clear-btn').addEventListener('click', () => {
  promptInput.value = '';
  document.getElementById('output-area').innerHTML = '';
});

function bindCodeCopyButtons(container) {
  container.querySelectorAll('.copy-code-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const code = btn.closest('.code-wrap')?.querySelector('code')?.textContent || '';
      try {
        await navigator.clipboard.writeText(code);
        btn.textContent = 'Copied!';
        setTimeout(() => (btn.textContent = 'Copy'), 1500);
      } catch {
        // ignore
      }
    });
  });
}

// --- Run AI ---
const runBtn = document.getElementById('run-btn');
const outputArea = document.getElementById('output-area');

document.getElementById('prompt-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const userPrompt = promptInput.value.trim();
  if (!userPrompt) return;

  runBtn.disabled = true;
  runBtn.textContent = 'Thinking...';
  const modeCfg = MODES[activeMode];

  if (activeMode === 'arena') {
    outputArea.innerHTML = `
      <div class="arena-grid">
        <div class="ai-card"><div class="ai-card-head"><span class="ai-persona">${modeCfg.labelA}</span><span class="ai-meta">Generating...</span></div><div class="ai-body">Contacting free LLM...</div></div>
        <div class="ai-card"><div class="ai-card-head"><span class="ai-persona">${modeCfg.labelB}</span><span class="ai-meta">Generating...</span></div><div class="ai-body">Contacting free LLM...</div></div>
      </div>`;

    const [resA, resB] = await Promise.allSettled([
      callFreeLLM({ provider, apiKey, keysMap, systemPrompt: modeCfg.sysA, userPrompt, modelHint: 'openai' }),
      callFreeLLM({ provider, apiKey, keysMap, systemPrompt: modeCfg.sysB, userPrompt, modelHint: 'mistral' }),
    ]);

    const cardHtml = (label, res, side) => {
      if (res.status === 'rejected') {
        return `<div class="ai-card"><div class="ai-card-head"><span class="ai-persona">${label}</span><span class="ai-meta">Error</span></div><div class="ai-body"><p>Could not reach AI provider (${res.reason?.message || 'network error'}). Try switching provider in ⚙️ Settings.</p></div></div>`;
      }
      const { text, ms, source } = res.value;
      return `
        <div class="ai-card">
          <div class="ai-card-head">
            <span class="ai-persona">${label}</span>
            <span class="ai-meta">${source} &bull; ${ms}ms</span>
          </div>
          <div class="ai-body">${renderMarkdown(text)}</div>
          <button type="button" class="vote-btn" data-side="${side}">Vote Winner</button>
        </div>`;
    };

    outputArea.innerHTML = `<div class="arena-grid">${cardHtml(modeCfg.labelA, resA, 'A')}${cardHtml(modeCfg.labelB, resB, 'B')}</div>`;
    bindCodeCopyButtons(outputArea);

    outputArea.querySelectorAll('.vote-btn').forEach((vBtn) => {
      vBtn.addEventListener('click', () => {
        if (vBtn.dataset.side === 'A') {
          scoreA++;
          localStorage.setItem('neuroduel_score_a', String(scoreA));
          document.getElementById('score-a').textContent = scoreA;
        } else {
          scoreB++;
          localStorage.setItem('neuroduel_score_b', String(scoreB));
          document.getElementById('score-b').textContent = scoreB;
        }
        vBtn.classList.add('voted');
        vBtn.textContent = 'Voted ✓';
        outputArea.querySelectorAll('.vote-btn').forEach((b) => (b.disabled = true));
      });
    });
  } else {
    outputArea.innerHTML = `<div class="ai-card"><div class="ai-card-head"><span class="ai-persona">${modeCfg.name}</span><span class="ai-meta">Generating...</span></div><div class="ai-body">Contacting free LLM...</div></div>`;
    try {
      const res = await callFreeLLM({ provider, apiKey, systemPrompt: modeCfg.sys, userPrompt });
      outputArea.innerHTML = `
        <div class="ai-card">
          <div class="ai-card-head">
            <span class="ai-persona">${modeCfg.name}</span>
            <span class="ai-meta">${res.source} &bull; ${res.ms}ms</span>
          </div>
          <div class="ai-body">${renderMarkdown(res.text)}</div>
        </div>`;
      bindCodeCopyButtons(outputArea);
    } catch (err) {
      outputArea.innerHTML = `<div class="ai-card"><div class="ai-card-head"><span class="ai-persona">${modeCfg.name}</span><span class="ai-meta">Error</span></div><div class="ai-body"><p>Could not reach AI provider (${err.message}). Try switching provider in ⚙️ Settings.</p></div></div>`;
    }
  }

  runBtn.disabled = false;
  runBtn.textContent = 'Run AI →';
});
