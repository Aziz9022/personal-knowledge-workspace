import MiniSearch from 'minisearch';
import type { Note, SearchResultItem, Section, Subsection } from '@/types/workspace';

interface IndexedNoteDoc {
  id: string;
  title: string;
  contentText: string;
  sectionId: string;
  sectionName: string;
  subsectionId: string;
  subsectionName: string;
  tagsText: string;
  tags: string[];
  updatedAt: number;
}

export class WorkspaceSearchIndex {
  private miniSearch: MiniSearch<IndexedNoteDoc> | null = null;
  private docs = new Map<string, IndexedNoteDoc>();

  private createIndex(): MiniSearch<IndexedNoteDoc> {
    return new MiniSearch<IndexedNoteDoc>({
      fields: ['title', 'contentText', 'sectionName', 'subsectionName', 'tagsText'],
      storeFields: [
        'id',
        'title',
        'sectionId',
        'sectionName',
        'subsectionId',
        'subsectionName',
        'tags',
        'updatedAt',
      ],
      searchOptions: {
        boost: { title: 3, tagsText: 2, sectionName: 1.5, subsectionName: 1.2 },
        prefix: true,
        fuzzy: 0.2,
      },
    });
  }

  public clear(): void {
    if (this.miniSearch) {
      this.miniSearch.removeAll();
      this.miniSearch = null;
    }
    this.docs.clear();
  }

  public getIndexedCount(): number {
    return this.docs.size;
  }

  /**
   * Builds the full-text index in non-blocking chunks so indexing 1k-10k notes
   * never freezes the browser main thread.
   */
  public async buildIndexChunked(
    notes: Note[],
    sections: Section[],
    subsections: Subsection[],
    chunkSize = 500,
  ): Promise<void> {
    this.clear();
    const index = this.createIndex();
    const sectionMap = new Map(sections.map((s) => [s.id, s.name]));
    const subsectionMap = new Map(subsections.map((s) => [s.id, s.name]));

    const activeNotes = notes.filter((n) => n.deletedAt === null);

    for (let i = 0; i < activeNotes.length; i += chunkSize) {
      const slice = activeNotes.slice(i, i + chunkSize);
      const batch: IndexedNoteDoc[] = slice.map((note) => {
        const doc: IndexedNoteDoc = {
          id: note.id,
          title: note.title,
          contentText: note.contentText,
          sectionId: note.sectionId,
          sectionName: sectionMap.get(note.sectionId) ?? '',
          subsectionId: note.subsectionId ?? '',
          subsectionName: note.subsectionId
            ? subsectionMap.get(note.subsectionId) ?? ''
            : '',
          tagsText: note.tags.join(' '),
          tags: note.tags,
          updatedAt: note.updatedAt,
        };
        this.docs.set(note.id, doc);
        return doc;
      });
      index.addAll(batch);

      if (i + chunkSize < activeNotes.length) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }

    this.miniSearch = index;
  }

  public upsertNote(
    note: Note,
    sectionName: string,
    subsectionName: string | null,
  ): void {
    if (!this.miniSearch) {
      this.miniSearch = this.createIndex();
    }
    if (this.docs.has(note.id)) {
      this.miniSearch.discard(note.id);
      this.docs.delete(note.id);
    }
    if (note.deletedAt !== null) return;

    const doc: IndexedNoteDoc = {
      id: note.id,
      title: note.title,
      contentText: note.contentText,
      sectionId: note.sectionId,
      sectionName,
      subsectionId: note.subsectionId ?? '',
      subsectionName: subsectionName ?? '',
      tagsText: note.tags.join(' '),
      tags: note.tags,
      updatedAt: note.updatedAt,
    };
    this.docs.set(note.id, doc);
    this.miniSearch.add(doc);
  }

  public removeNote(noteId: string): void {
    if (!this.miniSearch) return;
    if (this.docs.has(noteId)) {
      this.miniSearch.discard(noteId);
      this.docs.delete(noteId);
    }
  }

  public search(
    query: string,
    filters?: {
      sectionId?: string | null;
      subsectionId?: string | null;
      tag?: string | null;
      limit?: number;
    },
  ): SearchResultItem[] {
    const trimmed = query.trim();
    const limit = filters?.limit ?? 50;

    if (!trimmed) {
      // Filter-only search when user selects a tag/section/subsection without text
      const matches: SearchResultItem[] = [];
      for (const doc of this.docs.values()) {
        if (filters?.sectionId && doc.sectionId !== filters.sectionId) continue;
        if (filters?.subsectionId && doc.subsectionId !== filters.subsectionId) continue;
        if (filters?.tag && !doc.tags.includes(filters.tag)) continue;
        matches.push({
          noteId: doc.id,
          title: doc.title,
          sectionId: doc.sectionId,
          sectionName: doc.sectionName,
          subsectionId: doc.subsectionId || null,
          subsectionName: doc.subsectionName || null,
          tags: doc.tags,
          updatedAt: doc.updatedAt,
          snippet: doc.contentText.slice(0, 140),
          score: 1,
        });
      }
      return matches.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, limit);
    }

    if (!this.miniSearch) return [];

    const rawResults = this.miniSearch.search(trimmed, {
      filter: (result) => {
        if (filters?.sectionId && result.sectionId !== filters.sectionId) return false;
        if (filters?.subsectionId && result.subsectionId !== filters.subsectionId) {
          return false;
        }
        if (filters?.tag) {
          const tags = (result.tags as string[]) ?? [];
          if (!tags.includes(filters.tag)) return false;
        }
        return true;
      },
    });

    const terms = trimmed
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 0);

    return rawResults.slice(0, limit).map((res) => {
      const doc = this.docs.get(res.id);
      const snippet = doc ? extractSnippet(doc.contentText, terms) : '';
      return {
        noteId: res.id,
        title: (res.title as string) ?? doc?.title ?? 'Untitled',
        sectionId: (res.sectionId as string) ?? '',
        sectionName: (res.sectionName as string) ?? '',
        subsectionId: (res.subsectionId as string) || null,
        subsectionName: (res.subsectionName as string) || null,
        tags: (res.tags as string[]) ?? [],
        updatedAt: (res.updatedAt as number) ?? 0,
        snippet,
        score: res.score,
      };
    });
  }
}

function extractSnippet(text: string, terms: string[]): string {
  if (!text) return '';
  const lower = text.toLowerCase();
  let bestIdx = -1;
  for (const term of terms) {
    const idx = lower.indexOf(term);
    if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) {
      bestIdx = idx;
    }
  }
  if (bestIdx === -1) {
    return text.slice(0, 150) + (text.length > 150 ? '...' : '');
  }
  const start = Math.max(0, bestIdx - 45);
  const end = Math.min(text.length, bestIdx + 115);
  const prefix = start > 0 ? '...' : '';
  const suffix = end < text.length ? '...' : '';
  return prefix + text.slice(start, end).trim() + suffix;
}
