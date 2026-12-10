const providers = ['web_claude', 'web_chatgpt', 'web_gemini', 'web_grok'];

chrome.storage.local.get(['addyToken', 'enabledProviders', 'capturedCount'], (cfg) => {
  document.getElementById('token').value = cfg.addyToken || '';
  const en = cfg.enabledProviders || { web_claude: true, web_chatgpt: true, web_gemini: true, web_grok: true };
  providers.forEach((p) => {
    document.getElementById(p).checked = Boolean(en[p]);
  });
  checkDaemon(cfg.capturedCount || 0);
});

document.getElementById('save').addEventListener('click', () => {
  const addyToken = document.getElementById('token').value.trim();
  const enabledProviders = {};
  providers.forEach((p) => {
    enabledProviders[p] = document.getElementById(p).checked;
  });
  chrome.storage.local.set({ addyToken, enabledProviders }, () => {
    document.getElementById('status').textContent = 'Saved locally. Streaming to 127.0.0.1:4190.';
  });
});

async function checkDaemon(count) {
  const el = document.getElementById('status');
  try {
    const res = await fetch('http://127.0.0.1:4190/api/health');
    if (res.ok) {
      el.textContent = `● Connected to AddyCorpus · ${count} turns captured`;
      return;
    }
  } catch {
    // offline
  }
  el.textContent = '○ Local daemon offline (run npm run dev)';
}
