import { generateId } from '@/lib/utils';

export type TabSyncMessage =
  | { type: 'NOTE_SAVED'; tabId: string; noteId: string; syncVersion: number; updatedAt: number }
  | { type: 'WORKSPACE_MUTATED'; tabId: string }
  | { type: 'WORKSPACE_LOCKED'; tabId: string };

const CHANNEL_NAME = 'pkw_workspace_sync_channel';

export class TabSyncBroadcaster {
  private channel: BroadcastChannel | null = null;
  public readonly tabId = generateId();

  constructor(onMessage: (msg: TabSyncMessage) => void) {
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.onmessage = (event: MessageEvent<TabSyncMessage>) => {
        if (event.data && event.data.tabId !== this.tabId) {
          onMessage(event.data);
        }
      };
    }
  }

  public postNoteSaved(noteId: string, syncVersion: number, updatedAt: number): void {
    this.channel?.postMessage({
      type: 'NOTE_SAVED',
      tabId: this.tabId,
      noteId,
      syncVersion,
      updatedAt,
    } satisfies TabSyncMessage);
  }

  public postWorkspaceMutated(): void {
    this.channel?.postMessage({
      type: 'WORKSPACE_MUTATED',
      tabId: this.tabId,
    } satisfies TabSyncMessage);
  }

  public postWorkspaceLocked(): void {
    this.channel?.postMessage({
      type: 'WORKSPACE_LOCKED',
      tabId: this.tabId,
    } satisfies TabSyncMessage);
  }

  public close(): void {
    this.channel?.close();
    this.channel = null;
  }
}
