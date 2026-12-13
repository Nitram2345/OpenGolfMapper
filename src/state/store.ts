export interface Store<T> {
  get(): T;
  set(updater: (draft: T) => T, opts?: { history?: boolean }): void;
  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;
  subscribe(fn: (s: T) => void): () => void;
  replace(s: T): void;
}

// ponytail: full snapshots per step; switch to patches if projects get large.
export function createStore<T>(initial: T, opts: { historyLimit?: number } = {}): Store<T> {
  const limit = opts.historyLimit ?? 100;
  let state = initial;
  let past: T[] = [];
  let future: T[] = [];
  const subs = new Set<(s: T) => void>();
  const emit = () => subs.forEach((fn) => {
    try { fn(state); } catch (e) { console.error(e); }
  });
  return {
    get: () => state,
    set(updater, o) {
      if (o?.history ?? true) {
        past.push(structuredClone(state));
        if (past.length > limit) past.shift();
        future = [];
      }
      state = updater(state);
      emit();
    },
    undo() {
      if (!past.length) return;
      future.push(state);
      state = past.pop()!;
      emit();
    },
    redo() {
      if (!future.length) return;
      past.push(state);
      state = future.pop()!;
      emit();
    },
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    replace(s) {
      state = s;
      past = [];
      future = [];
      emit();
    },
  };
}
