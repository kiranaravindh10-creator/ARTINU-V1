import type { FindOptions, Table, Where } from '@/database/table';

/**
 * A SHORT MEMORY OF RECENT READS, FOR THE TABLES NEARLY EVERY REQUEST READS.
 *
 * ── Why ────────────────────────────────────────────────────────────────────
 *
 * The API runs in Oregon and the database in Tokyo, so every read crosses the
 * Pacific. The services read whole tables and filter in memory: one request
 * for a page of the gallery reads `artworks` twice and every profile, order and
 * follow, and a Console screen fires several such requests at once. In
 * December 2026 that was most of the ~1.5 s each call took.
 *
 * These tables change rarely and only through this API, so the API can keep
 * what it last read for a short while and answer from memory.
 *
 * ── What it promises ───────────────────────────────────────────────────────
 *
 *   - A write made through this API empties that table's memory before and
 *     after it runs. The API never answers from data older than its own last
 *     change to that table, so read-after-write behaves exactly as before.
 *   - A remembered read is fresh for FRESH_MS. Until STALE_MS it is still
 *     answered from memory while a new read runs in the background, so nobody
 *     waits on the database for it; after that it is read again first.
 *   - Identical reads at the same moment share one trip to the database.
 *   - Every caller gets its own copy. Changing a returned row cannot change
 *     what is remembered.
 *   - A change made outside this API (the SQL editor, the Supabase dashboard,
 *     the old instance during a deploy) is picked up within FRESH_MS of the
 *     next read, and at most STALE_MS after it in the worst case. Code here
 *     that writes around the tables calls `forget()` itself.
 *   - A view-count bump does not empty the memory: it is applied to the
 *     remembered rows, so counting a view does not slow the next visitor.
 *   - Set DB_READ_CACHE=off to turn all of this off without a code change.
 */

const FRESH_MS = 30_000;
const STALE_MS = 5 * 60_000;
/** Per table. Distinct reads are few (filters by status, artist, id). */
const MAX_ENTRIES = 300;

interface Entry {
  at: number;
  value?: unknown;
  pending?: Promise<unknown>;
}

const copy = <V>(value: V): V => (value === null || typeof value !== 'object' ? value : structuredClone(value));

/** JSON with object keys sorted, so equal reads get equal keys. */
function stableKey(value: unknown): string {
  return JSON.stringify(value ?? null, (_key, inner) =>
    inner && typeof inner === 'object' && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner).filter(([, v]) => v !== undefined).sort(([a], [b]) => a.localeCompare(b)))
      : inner,
  );
}

export class CachedTable<T extends { id: string }> implements Table<T> {
  private generation = 0;
  private readonly entries = new Map<string, Entry>();

  constructor(
    private readonly inner: Table<T>,
    /** Fields whose update alone is a counter bump, applied in place. */
    private readonly counters: ReadonlySet<string> = new Set(),
  ) {}

  get name(): string {
    return this.inner.name;
  }

  /** Empties this table's memory; reads already in flight will not be kept. */
  forget(): void {
    this.generation += 1;
    this.entries.clear();
  }

  private remember<V>(key: string, load: () => Promise<V>): Promise<V> {
    const entry = this.entries.get(key);
    if (entry && 'value' in entry) {
      const age = Date.now() - entry.at;
      if (age < FRESH_MS) return Promise.resolve(copy(entry.value as V));
      if (age < STALE_MS) {
        // Answer now; refresh behind it. A failed refresh keeps the old answer.
        this.load(key, load).catch(() => undefined);
        return Promise.resolve(copy(entry.value as V));
      }
    }
    return this.load(key, load).then(copy);
  }

  private load<V>(key: string, load: () => Promise<V>): Promise<V> {
    const existing = this.entries.get(key);
    if (existing?.pending) return existing.pending as Promise<V>;

    const generation = this.generation;
    const pending: Promise<V> = load().then(
      (value) => {
        if (this.generation === generation && this.entries.get(key)?.pending === pending) {
          this.entries.delete(key);
          this.entries.set(key, { at: Date.now(), value });
          if (this.entries.size > MAX_ENTRIES) this.entries.delete(this.entries.keys().next().value!);
        }
        return value;
      },
      (error: unknown) => {
        const current = this.entries.get(key);
        if (current?.pending === pending) {
          if ('value' in current) this.entries.set(key, { at: current.at, value: current.value });
          else this.entries.delete(key);
        }
        throw error;
      },
    );
    this.entries.set(key, existing && 'value' in existing ? { at: existing.at, value: existing.value, pending } : { at: 0, pending });
    return pending;
  }

  /** Runs a write with the memory emptied on both sides of it. */
  private async write<V>(run: () => Promise<V>): Promise<V> {
    this.forget();
    try {
      return await run();
    } finally {
      this.forget();
    }
  }

  async find(options: FindOptions<T> = {}): Promise<T[]> {
    const { filter, ...rest } = options;
    if (filter) {
      // Exactly what the table does with a predicate: every matching row,
      // filtered here, then the page.
      const rows = (await this.find({ where: rest.where, orderBy: rest.orderBy })).filter(filter);
      const offset = rest.offset ?? 0;
      return rest.limit === undefined ? rows.slice(offset) : rows.slice(offset, offset + rest.limit);
    }
    return this.remember(`find:${stableKey(rest)}`, () => this.inner.find(rest));
  }

  async findOne(where: Where<T>): Promise<T | null> {
    const [record] = await this.find({ where, limit: 1 });
    return record ?? null;
  }

  byId(id: string): Promise<T | null> {
    return this.remember(`id:${id}`, () => this.inner.byId(id));
  }

  async count(where?: Where<T>, filter?: (record: T) => boolean): Promise<number> {
    if (filter) return (await this.find({ where, filter })).length;
    return this.remember(`count:${stableKey(where)}`, () => this.inner.count(where));
  }

  insert(record: Omit<T, 'id'> & { id?: string }): Promise<T> {
    return this.write(() => this.inner.insert(record));
  }

  insertMany(records: (Omit<T, 'id'> & { id?: string })[]): Promise<T[]> {
    return this.write(() => this.inner.insertMany(records));
  }

  async update(id: string, patch: Partial<T>): Promise<T> {
    const fields = Object.keys(patch);
    if (fields.length > 0 && fields.every((field) => this.counters.has(field))) {
      const updated = await this.inner.update(id, patch);
      this.applyInPlace(id, patch);
      return updated;
    }
    return this.write(() => this.inner.update(id, patch));
  }

  remove(id: string): Promise<boolean> {
    return this.write(() => this.inner.remove(id));
  }

  clear(): Promise<void> {
    return this.write(() => this.inner.clear());
  }

  reset(records: T[]): Promise<void> {
    return this.write(() => this.inner.reset(records));
  }

  /** A counter bump on remembered rows; filters and ordering never use counters. */
  private applyInPlace(id: string, patch: Partial<T>): void {
    for (const entry of this.entries.values()) {
      if (!('value' in entry)) continue;
      const rows = Array.isArray(entry.value) ? entry.value : [entry.value];
      for (const row of rows) {
        if (row && typeof row === 'object' && (row as { id?: string }).id === id) Object.assign(row, patch);
      }
    }
  }
}
