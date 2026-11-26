const ICONS = {
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>',
  bad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>',
  warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>',
  muted: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/></svg>',
};
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';

const STATES = {
  unpinned: ['Not a pinned site', 'Frontline is not checking this page.', 'muted'],
  checking: ['Checking…', 'Comparing this page with its approved release.', 'muted'],
  verified: ['Verified', 'Every script on this page matches the release its circuit approved.', 'ok'],
  mismatch: ['Does not match', 'This page was changed. Signing is blocked.', 'bad'],
  error: ['Could not verify', 'Signing is blocked until the release can be read from X Layer.', 'warn'],
};

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const s = await chrome.runtime.sendMessage({ type: 'popup', tabId: tab && tab.id });
  const $ = (id) => document.getElementById(id);
  $('net').textContent = s.network || 'X Layer';
  if (/fork/i.test(s.network || '')) $('net').classList.add('warn');
  $('pins').textContent = (s.pins || []).map((p) => p.label || p.origin).join(', ') || 'none';

  const override = s.override && s.state !== 'verified';
  const [title, sub, tone] = override ? ['Override active', 'You chose to continue on this site for 10 minutes.', 'warn'] : STATES[s.state] || STATES.unpinned;
  $('status').className = `status ${tone === 'muted' ? 'muted-state' : tone}`;
  $('icon').innerHTML = ICONS[tone];
  $('state').textContent = title;
  $('sub').textContent = s.state === 'error' && s.reason && !override ? s.reason : sub;

  if (s.state === 'unpinned' || !s.release) return;
  $('details').hidden = false;
  $('name').textContent = s.name;
  $('release').textContent = `v${s.release.version} · proposal #${s.release.proposalId}`;
  $('read').textContent = `block ${s.block.number.toLocaleString('en')} · ${s.operators.join(' + ')}`;
  for (const line of s.policy.summary.slice(1)) {
    const li = document.createElement('li');
    li.innerHTML = CHECK;
    li.append(document.createTextNode(line));
    $('rule').append(li);
  }
})();
