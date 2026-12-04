/**
 * Small polyfills for the legacy player (floor: Chrome 63). Only what the
 * player and React 19 actually touch. Each one installs only if missing.
 * Plain ES2015 on purpose: this file must run on the engine it is repairing.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
const g: any = typeof window !== "undefined" ? window : self;

if (typeof g.globalThis === "undefined") g.globalThis = g;

if (typeof g.queueMicrotask !== "function") {
  g.queueMicrotask = (fn: () => void) => {
    Promise.resolve().then(fn).catch((e) => setTimeout(() => { throw e; }));
  };
}

if (typeof g.AbortController === "undefined") {
  // Enough for `new AbortController().signal` + `abort()`; a fetch on this engine ignores the signal.
  class Sig {
    aborted = false;
    onabort: null | (() => void) = null;
    private ls: Array<() => void> = [];
    addEventListener(_t: string, f: () => void) { this.ls.push(f); }
    removeEventListener(_t: string, f: () => void) { this.ls = this.ls.filter((x) => x !== f); }
    fire() {
      this.aborted = true;
      if (this.onabort) try { this.onabort(); } catch (e) { /* ignore */ }
      this.ls.forEach((f) => { try { f(); } catch (e) { /* ignore */ } });
    }
  }
  g.AbortController = class {
    signal = new Sig();
    abort() { if (!this.signal.aborted) this.signal.fire(); }
  };
}

if (!Object.fromEntries) {
  (Object as any).fromEntries = (it: Iterable<[string, unknown]>) => {
    const o: any = {};
    for (const [k, v] of it as any) o[k] = v;
    return o;
  };
}

if (!(Array.prototype as any).flat) {
  Object.defineProperty(Array.prototype, "flat", {
    configurable: true, writable: true,
    value: function flat(this: any[], depth?: number): any[] {
      const d = depth === undefined ? 1 : Number(depth);
      const out: any[] = [];
      const walk = (a: any[], n: number) => a.forEach((x) => (Array.isArray(x) && n > 0 ? walk(x, n - 1) : out.push(x)));
      walk(this, d);
      return out;
    },
  });
}
if (!(Array.prototype as any).flatMap) {
  Object.defineProperty(Array.prototype, "flatMap", {
    configurable: true, writable: true,
    value: function flatMap(this: any[], fn: (x: any, i: number, a: any[]) => any, t?: unknown): any[] {
      return (this.map(fn, t) as any).flat(1);
    },
  });
}
if (!(Array.prototype as any).at) {
  Object.defineProperty(Array.prototype, "at", {
    configurable: true, writable: true,
    value: function at(this: any[], i: number) { const n = Math.trunc(i) || 0; return this[n < 0 ? this.length + n : n]; },
  });
}
if (!(String.prototype as any).replaceAll) {
  Object.defineProperty(String.prototype, "replaceAll", {
    configurable: true, writable: true,
    value: function replaceAll(this: string, s: any, r: any) {
      if (s instanceof RegExp) return this.replace(s, r);
      return this.split(String(s)).join(typeof r === "function" ? r(String(s)) : String(r));
    },
  });
}
if (!(Object as any).hasOwn) {
  (Object as any).hasOwn = (o: object, k: PropertyKey) => Object.prototype.hasOwnProperty.call(o, k);
}
if (!(Promise as any).allSettled) {
  (Promise as any).allSettled = (ps: Iterable<unknown>) =>
    Promise.all(
      Array.from(ps, (p) =>
        Promise.resolve(p).then(
          (value) => ({ status: "fulfilled", value }),
          (reason) => ({ status: "rejected", reason }),
        ),
      ),
    );
}
for (const name of ["findLast", "findLastIndex"]) {
  if (!(Array.prototype as any)[name]) {
    const idx = name === "findLastIndex";
    Object.defineProperty(Array.prototype, name, {
      configurable: true, writable: true,
      value: function (this: any[], fn: (x: any, i: number, a: any[]) => unknown, t?: unknown) {
        for (let i = this.length - 1; i >= 0; i--) if (fn.call(t, this[i], i, this)) return idx ? i : this[i];
        return idx ? -1 : undefined;
      },
    });
  }
}
if (typeof g.structuredClone !== "function") {
  g.structuredClone = (v: unknown) => JSON.parse(JSON.stringify(v));
}
export {};
