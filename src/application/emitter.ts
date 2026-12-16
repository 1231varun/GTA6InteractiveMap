/** A small typed event emitter. */
export class Emitter<Events extends string> {
  private readonly listeners = new Map<Events, Set<() => void>>();

  on(event: Events, listener: () => void) {
    const set = this.listeners.get(event) ?? new Set();
    set.add(listener);
    this.listeners.set(event, set);
    return () => set.delete(listener);
  }

  emit(event: Events) {
    this.listeners.get(event)?.forEach((listener) => listener());
  }
}
