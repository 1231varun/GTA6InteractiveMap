import type { ProgressSync } from '../../application/ports';
import { parseProgress, type Progress } from '../../domain/progress';

interface Snapshot {
  exists: boolean;
  data(): { json: string };
  metadata?: { fromCache?: boolean };
}
interface Document {
  set(data: { v: number; json: string }): Promise<void>;
  onSnapshot(next: (snapshot: Snapshot) => void, error: () => void): void;
}
interface Host {
  use(name: 'db'): Promise<{ doc(path: string): Document } | null>;
  use(name: 'user'): Promise<{ id(): Promise<string | null> } | null>;
}

const PAUSE = 1500;

/** Keeps devices in step on the hosted page. Does nothing when the page is opened any other way. */
export class HostedPageSync implements ProgressSync {
  active = false;
  private document: Document | null = null;
  private ready = false;
  private latest: Progress | null = null;
  private timer = 0;
  private sending = false;

  async start(onRemote: (remote: Progress) => Progress | null) {
    const host = (window as { claude?: Host }).claude;
    if (!host?.use) return;
    try {
      const [db, user] = await Promise.all([host.use('db'), host.use('user')]);
      const id = await user?.id();
      if (!db || !id) return;
      this.document = db.doc(`data/users/${id}/progress`);
      this.document.onSnapshot(
        (snapshot) => {
          const remote = snapshot.exists
            ? parseProgress(JSON.parse(snapshot.data().json))
            : parseProgress({});
          const newer = onRemote(remote);
          if (snapshot.metadata?.fromCache) return;
          this.ready = this.active = true;
          if (newer) this.push(newer);
        },
        () => (this.active = false),
      );
    } catch {
      /* stay on this device */
    }
  }

  push(progress: Progress) {
    this.latest = progress;
    if (!this.document) return;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.send(), PAUSE);
  }

  private async send() {
    if (!this.ready || this.sending || !this.latest || !this.document) return;
    const sent = this.latest;
    const json = JSON.stringify(sent);
    this.sending = true;
    try {
      await this.document.set({ v: 1, json });
      this.active = true;
    } catch {
      this.active = false;
    }
    this.sending = false;
    if (this.latest !== sent || JSON.stringify(this.latest) !== json) this.push(this.latest);
  }
}
