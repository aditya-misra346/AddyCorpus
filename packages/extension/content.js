(() => {
  const DAEMON = 'http://127.0.0.1:4190/api/ingest/web';
  const sentHashes = new Set();

  function detectProvider() {
    const h = location.hostname;
    if (h.includes('claude.ai')) return 'web_claude';
    if (h.includes('chatgpt.com')) return 'web_chatgpt';
    if (h.includes('gemini.google.com')) return 'web_gemini';
    if (h.includes('grok.com')) return 'web_grok';
    return 'export';
  }

  function simpleHash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  function extractTurns(provider) {
    const turns = [];
    if (provider === 'web_chatgpt') {
      document.querySelectorAll('[data-message-author-role]').forEach((el) => {
        const role = el.getAttribute('data-message-author-role');
        const text = (el.textContent || '').trim();
        if (text.length > 8) {
          turns.push({ speaker: role === 'user' ? 'human' : 'assistant', content: text });
        }
      });
    } else if (provider === 'web_claude') {
      document.querySelectorAll('[data-testid="user-message"], .font-claude-message').forEach((el) => {
        const isUser = el.getAttribute('data-testid') === 'user-message';
        const text = (el.textContent || '').trim();
        if (text.length > 8) {
          turns.push({ speaker: isUser ? 'human' : 'assistant', content: text });
        }
      });
    } else {
      document.querySelectorAll('message-content, user-query, model-response, [class*="message"]').forEach((el) => {
        const tag = el.tagName.toLowerCase();
        const text = (el.textContent || '').trim();
        if (text.length > 16) {
          const isUser = tag.includes('user') || (el.className || '').toLowerCase().includes('user');
          turns.push({ speaker: isUser ? 'human' : 'assistant', content: text });
        }
      });
    }
    return turns;
  }

  let debounceTimer = null;
  function scanAndSync() {
    chrome.storage.local.get(['addyToken', 'enabledProviders', 'capturedCount'], async (cfg) => {
      const provider = detectProvider();
      const enabled = cfg.enabledProviders || { web_claude: true, web_chatgpt: true, web_gemini: true, web_grok: true };
      if (!enabled[provider]) return;

      const turns = extractTurns(provider);
      let newCount = 0;
      for (const t of turns) {
        const sig = `${provider}:${t.speaker}:${simpleHash(t.content)}`;
        if (sentHashes.has(sig)) continue;
        sentHashes.add(sig);
        try {
          const res = await fetch(DAEMON, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(cfg.addyToken ? { Authorization: `Bearer ${cfg.addyToken}` } : {}),
            },
            body: JSON.stringify({
              title: document.title || `${provider} conversation`,
              content: t.content,
              sourceType: provider,
              speaker: t.speaker,
              url: location.href,
              threadId: `thr_${provider}_${simpleHash(location.pathname)}`,
            }),
          });
          if (res.ok) newCount++;
        } catch {
          // Local daemon offline; fail silently without disrupting browsing
        }
      }
      if (newCount > 0) {
        chrome.storage.local.set({ capturedCount: (cfg.capturedCount || 0) + newCount });
      }
    });
  }

  const obs = new MutationObserver(() => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(scanAndSync, 2800);
  });
  obs.observe(document.body, { childList: true, subtree: true });
})();
