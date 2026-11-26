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
  for (const v of d.violations) {
    const li = document.createElement('li');
    const code = document.createElement('code');
    code.textContent = v.url ? new URL(v.url).pathname : v.kind;
    li.append(code, document.createTextNode(` ${v.kind}: ${v.reason}`));
    ul.append(li);
  }
  $('deweb').href = d.gateway;
  $('back').addEventListener('click', () => window.close());
  $('proceed').addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ type: 'override', origin: d.origin });
    location.replace(d.url);
  });
})();
