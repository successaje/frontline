// DemoSwap: a stand-in DeFi frontend. It asks the wallet for an account and a transaction to the
// (fictional) DemoSwap router, the way a real swap UI would.
(() => {
  const ROUTER = '0x000000000000000000000000000000000000d3e0';
  const $ = (id) => document.getElementById(id);
  const log = (msg) => ($('log').textContent = msg);
  let account = null;

  function provider() {
    if (!window.ethereum) throw new Error('No wallet found. Install a wallet extension.');
    return window.ethereum;
  }

  $('amount').addEventListener('input', () => {
    const v = parseFloat($('amount').value) || 0;
    $('out').value = (v * 41.82).toFixed(2);
  });

  $('connect').addEventListener('click', async () => {
    try {
      const [a] = await provider().request({ method: 'eth_requestAccounts' });
      account = a;
      $('account').textContent = a;
      $('connect').textContent = 'Connected';
    } catch (e) {
      log(e.message);
    }
  });

  $('swap').addEventListener('click', async () => {
    try {
      if (!account) [account] = await provider().request({ method: 'eth_requestAccounts' });
      const wei = BigInt(Math.round((parseFloat($('amount').value) || 0) * 1e6)) * 10n ** 12n;
      log('Waiting for wallet…');
      const hash = await provider().request({
        method: 'eth_sendTransaction',
        params: [{ from: account, to: ROUTER, value: '0x' + wei.toString(16), data: '0x7ff36ab5' }],
      });
      log(`Swap sent: ${hash}`);
    } catch (e) {
      log(`Wallet: ${e.message}`);
    }
  });
})();
