import { describe, expect, it } from 'vitest';
import { WorkspaceSearchIndex } from '@/lib/search';
import type { Note, Section, Subsection } from '@/types/workspace';

function generateSyntheticDataset(count: number): {
  sections: Section[];
  subsections: Subsection[];
  notes: Note[];
} {
  const sections: Section[] = [
    {
      id: 'sec-math',
      name: 'Mathematics',
      icon: '∑',
      order: 0,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    },
    {
      id: 'sec-cs',
      name: 'Computer Science',
      icon: '💻',
      order: 1,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    },
  ];
  const subsections: Subsection[] = [
    {
      id: 'sub-stats',
      sectionId: 'sec-math',
      name: 'Probability',
      order: 0,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    },
  ];

  const topics = [
    'eigenvalue decomposition',
    'gradient descent convergence',
    'markov chain monte carlo',
    'bayes theorem posterior',
    'binary search trees',
    'relational algebra joins',
  ];

  const notes: Note[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const topic = topics[i % topics.length];
    const isMath = i % 2 === 0;
    notes[i] = {
      id: `note-${i}`,
      title: `Study Note ${i}: ${topic}`,
      contentJson: '{}',
      contentText: `Detailed academic notes on ${topic} with derivation step ${i} and statistical examples.`,
      sectionId: isMath ? 'sec-math' : 'sec-cs',
      subsectionId: isMath ? 'sub-stats' : null,
      tags: [isMath ? 'math' : 'cs', `batch-${i % 10}`],
      isPinned: i < 5,
      isFavorite: false,
      createdAt: 1700000000000 + i,
      updatedAt: 1700000000000 + i,
      deletedAt: null,
      contentHash: `hash-${i}`,
      syncVersion: 1,
      linkedNoteIds: [],
    };
  }

  return { sections, subsections, notes };
}

describe('Search Performance Benchmarks (1k, 5k, 10k notes)', () => {
  for (const size of [1000, 5000, 10000]) {
    it(`indexes and queries ${size} notes within responsive latency targets`, async () => {
      const { sections, subsections, notes } = generateSyntheticDataset(size);
      const searchIndex = new WorkspaceSearchIndex();

      const tIndexStart = performance.now();
      await searchIndex.buildIndexChunked(notes, sections, subsections, 1000);
      const indexMs = performance.now() - tIndexStart;

      expect(searchIndex.getIndexedCount()).toBe(size);

      const tQueryStart = performance.now();
      const results = searchIndex.search('eigenvalue decomposition', {
        sectionId: 'sec-math',
        limit: 50,
      });
      const queryMs = performance.now() - tQueryStart;

      console.log(
        `[Benchmark ${size} notes] index=${indexMs.toFixed(1)}ms, query=${queryMs.toFixed(2)}ms, hits=${results.length}`,
      );

      expect(results.length).toBeGreaterThan(0);
      expect(queryMs).toBeLessThan(250);
      searchIndex.clear();
    });
  }
});
