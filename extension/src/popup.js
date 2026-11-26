(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const s = await chrome.runtime.sendMessage({ type: 'popup', tabId: tab && tab.id });
  const $ = (id) => document.getElementById(id);
  $('net').textContent = s.network || '';
  $('pins').textContent = (s.pins || []).map((p) => p.label || p.origin).join(', ') || 'none';
  const STATES = {
    unpinned: ['Not a pinned site', 'Frontline is not checking this page.', 'muted'],
    checking: ['Checking…', 'Comparing this page with its approved release.', 'muted'],
    verified: ['Verified', 'Every script on this page matches the release its circuit approved.', 'ok'],
    mismatch: ['Does not match', 'This page was changed. Signing is blocked.', 'bad'],
    error: ['Could not verify', 'Signing is blocked until the release can be read from X Layer.', 'warn'],
  };
  const [title, sub, cls] = STATES[s.state] || STATES.unpinned;
  $('state').textContent = s.override && s.state !== 'verified' ? 'Override active' : title;
  $('sub').textContent = s.override && s.state !== 'verified' ? 'You chose to continue on this site for 10 minutes.' : s.reason && s.state === 'error' ? s.reason : sub;
  $('status').className = `status ${cls}`;
  if (s.state === 'unpinned' || !s.release) return;
  $('details').hidden = false;
  $('name').textContent = `${s.name}`;
  $('release').textContent = `v${s.release.version}, proposal #${s.release.proposalId}, ${new Date(s.release.approvedAt * 1000).toLocaleString()}`;
  for (const line of s.policy.summary) {
    const li = document.createElement('li');
    li.textContent = line;
    $('rule').append(li);
  }
  $('read').textContent = `block ${s.block.number} · ${s.operators.join(' + ')}${s.dev ? ' (local fork)' : ''}`;
})();
