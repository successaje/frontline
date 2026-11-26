// Multi-operator agreement reads, following TapeKit / TAP-10 §5: every value is adopted only when
// nodes run by at least `minOperators` different operators return exactly the same bytes at the
// same pinned block. Any disagreement rejects the read; there is never a majority vote.

export class ChainError extends Error {
  constructor(code, message, detail) {
    super(message);
    this.code = code;
    this.detail = detail;
  }
}

export class AgreementRpc {
  /**
   * @param {{ nodes: {url: string, operator: string}[], minOperators?: number, timeoutMs?: number, fetch?: typeof fetch }} opts
   */
  constructor({ nodes, minOperators = 2, timeoutMs = 10_000, pinLag = 2, fetch: f }) {
    this.byOperator = new Map();
    for (const n of nodes) {
      if (!this.byOperator.has(n.operator)) this.byOperator.set(n.operator, []);
      this.byOperator.get(n.operator).push(n.url);
    }
    this.minOperators = minOperators;
    this.pinLag = pinLag;
    this.timeoutMs = timeoutMs;
    this.fetch = f || globalThis.fetch.bind(globalThis);
    this.id = 1;
  }

  get operators() {
    return [...this.byOperator.keys()];
  }

  async raw(url, method, params) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    try {
      const res = await this.fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: this.id++, method, params }),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new ChainError('rpc-unavailable', `${url}: HTTP ${res.status}`);
      const j = await res.json();
      if (j.error) return { error: { code: j.error.code, message: j.error.message, data: j.error.data ?? null } };
      return { result: j.result };
    } finally {
      clearTimeout(timer);
    }
  }

  /** One answer per operator: the first of its nodes that answers at all. */
  async perOperator(method, params) {
    const answers = await Promise.all(
      this.operators.map(async (op) => {
        for (const url of this.byOperator.get(op)) {
          try {
            return [op, await this.raw(url, method, params)];
          } catch {
            /* try the operator's next node */
          }
        }
        return [op, null];
      }),
    );
    const got = answers.filter(([, a]) => a !== null);
    if (got.length < this.minOperators)
      throw new ChainError(
        'rpc-unavailable',
        `only ${got.length} of the required ${this.minOperators} independent operators answered (${this.operators.join(', ')})`,
      );
    return got;
  }

  async agree(method, params) {
    const got = await this.perOperator(method, params);
    const norm = (a) => JSON.stringify(a.error ? { error: [a.error.code, a.error.data] } : { result: a.result });
    const first = norm(got[0][1]);
    for (const [op, a] of got.slice(1))
      if (norm(a) !== first)
        throw new ChainError('chain-disagreement', `operators disagree on ${method}: ${got[0][0]} vs ${op}`, { method, params, got });
    const a = got[0][1];
    if (a.error) throw new ChainError('call-reverted', a.error.message || 'reverted', a.error);
    return { result: a.result, operators: got.map(([op]) => op) };
  }

  /** Pin a block every operator has: the lowest head minus `pinLag` (2), with an agreed hash. */
  async pin() {
    const heads = await this.perOperator('eth_blockNumber', []);
    const nums = heads.filter(([, a]) => a.result).map(([, a]) => Number(BigInt(a.result)));
    if (nums.length < this.minOperators) throw new ChainError('rpc-unavailable', 'could not read block heights');
    const number = Math.max(0, Math.min(...nums) - this.pinLag);
    // operators serialize block objects differently (key order, extra fields): agree on the hash
    const blocks = await this.perOperator('eth_getBlockByNumber', ['0x' + number.toString(16), false]);
    const found = blocks.filter(([, a]) => a.result && a.result.hash);
    if (found.length < this.minOperators) throw new ChainError('rpc-unavailable', 'pinned block not available');
    const block = found[0][1].result;
    for (const [op, a] of found.slice(1))
      if (a.result.hash.toLowerCase() !== block.hash.toLowerCase())
        throw new ChainError('chain-disagreement', `operators disagree on block ${number}: ${found[0][0]} vs ${op}`);
    return { number, hash: block.hash, timestamp: Number(BigInt(block.timestamp)) };
  }

  async call(to, data, pinned) {
    const { result } = await this.agree('eth_call', [{ to, data }, '0x' + pinned.number.toString(16)]);
    return result;
  }

  async storageAt(address, slot, pinned) {
    const { result } = await this.agree('eth_getStorageAt', [address, slot, '0x' + pinned.number.toString(16)]);
    return result;
  }

  async codeAt(address, pinned) {
    const { result } = await this.agree('eth_getCode', [address, '0x' + pinned.number.toString(16)]);
    return result;
  }
}
