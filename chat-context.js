// Both feeds run in one process. Share only the latest automatic summary
// point for each model, never another chat's usage or summary count.
const learned = new Map();
const positive = n => Number.isFinite(n) && n > 0;

module.exports = class ChatContext {
  compacted = 0;
  peak = 0;

  read(o, t) {
    if (o.isSidechain) return;
    const meta = o.compactMetadata;
    if (meta && positive(meta.postTokens)) {
      this.compacted++;
      this.used = meta.postTokens;
      if (meta.trigger === 'auto' && positive(meta.preTokens)) {
        this.auto = { limit: meta.preTokens, t, model: this.model };
      }
    } else if (o.type === 'assistant') {
      const { model, usage } = o.message || {};
      if (!usage || typeof model !== 'string' || !model || /synthetic/i.test(model)) return;
      const used = ['input_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens']
        .reduce((sum, k) => sum + (positive(usage[k]) ? usage[k] : 0), 0);
      if (!used) return;
      this.used = used;
      this.model = model;
    } else if (o.type === 'event_msg' && o.payload?.type === 'token_count') {
      const info = o.payload.info;
      const used = info?.last_token_usage?.input_tokens;
      if (!positive(used) || !positive(info.model_context_window)) return;
      this.used = used;
      this.window = info.model_context_window;
    } else return;
    this.t = t;
    this.peak = Math.max(this.peak, this.used);
    this.remember();
  }

  remember() {
    if (!this.auto) return;
    const model = this.auto.model ??= this.model;
    if (model && !(learned.get(model)?.t >= this.auto.t)) learned.set(model, this.auto);
  }

  // The prefix finishes after the tail and possibly after more live turns.
  prepend(older) {
    this.compacted += older.compacted;
    this.peak = Math.max(this.peak, older.peak);
    this.auto ??= older.auto;
    this.model ??= older.model;
    this.used ??= older.used;
    this.t ??= older.t;
    this.window ??= older.window;
    this.remember();
  }

  event(s) {
    if (!this.used) return;
    const known = this.window || this.auto?.limit || learned.get(this.model)?.limit;
    const limit = known || (this.peak > 370000 ? 800000 : this.peak > 160000 ? 370000 : 160000);
    if (this.last?.limit === limit && this.last.learned === !!known && this.last.used === this.used &&
        this.last.compacted === this.compacted && this.last.t === this.t) return this.last;
    return this.last = { k: 'context', s, used: this.used, limit, learned: !!known, compacted: this.compacted, t: this.t };
  }
};
