(async () => {
  const tab = Number(new URLSearchParams(location.search).get('tab'));
  const d = await chrome.runtime.sendMessage({ type: 'blocked-details', tabId: tab });
  const $ = (id) => document.getElementById(id);
  if (!d) {
    $('lede').textContent = 'Frontline blocked a page in this tab, but the details are gone (the browser was restarted).';
    return;
  }
  $('origin').textContent = `${d.label} (${d.origin})`;
  $('release').textContent = `v${d.version} of ${d.name}, approved by its circuit in proposal #${d.proposalId}`;
  $('where').textContent = `X Layer block ${d.block}, ${d.operators.length} independent RPC operator${d.operators.length === 1 ? '' : 's'}${d.dev ? ' (local fork)' : ''}`;
  const ul = $('violations');
  const X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>';
  for (const v of d.violations) {
    const li = document.createElement('li');
    li.innerHTML = X;
    const body = document.createElement('div');
    const code = document.createElement('code');
    code.textContent = v.url ? new URL(v.url).pathname : v.kind;
    const why = document.createElement('span');
    why.className = 'muted';
    why.textContent = `${v.kind}: ${v.reason}`;
    body.append(code, why);
    li.append(body);
    ul.append(li);
  }
  $('deweb').href = d.gateway;
  $('back').addEventListener('click', () => window.close());
  $('proceed').addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ type: 'override', origin: d.origin });
    location.replace(d.url);
  });
})();
