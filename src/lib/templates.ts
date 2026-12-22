import type { Note, NoteTemplate, Section, Subsection } from '@/types/workspace';
import { extractPlainTextFromTiptapJson, generateId, sha256Hex } from './utils';

export function getBuiltInTemplates(): NoteTemplate[] {
  const now = Date.now();
  return [
    {
      id: 'tpl-math-concept',
      name: 'Mathematical Concept',
      description: 'Plain-language definition, visual formula block, key properties, and worked example.',
      category: 'Mathematics & Statistics',
      tags: ['mathematics', 'concept'],
      isBuiltIn: true,
      createdAt: now,
      contentJson: JSON.stringify({
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Definition' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Write the concept in plain words here (no special coding needed).' }] },
          {
            type: 'callout',
            attrs: { type: 'tip' },
            content: [
              {
                type: 'paragraph',
                content: [
                  {
                    type: 'text',
                    text: 'Click the formula below to fill in values using Simple Mode (Fraction, Integral, Sum, Matrix) without writing code.',
                  },
                ],
              },
            ],
          },
          { type: 'mathBlock', attrs: { latex: '\\mathbb{E}[X] = \\int_{-\\infty}^{\\infty} x f_X(x)\\,dx' } },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Intuition & Key Properties' }] },
          {
            type: 'bulletList',
            content: [
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Linearity / invariance property' }] }] },
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Edge cases and assumptions' }] }] },
            ],
          },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Worked Example' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Step-by-step numerical example.' }] },
        ],
      }),
    },
    {
      id: 'tpl-math-theorem',
      name: 'Theorem & Proof Sheet',
      description: 'Statement, hypotheses checklist, proof outline, and counterexamples.',
      category: 'Mathematics & Statistics',
      tags: ['mathematics', 'theorem', 'proof'],
      isBuiltIn: true,
      createdAt: now + 1,
      contentJson: JSON.stringify({
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Theorem Statement' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Let ... Then ...' }] },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Required Conditions / Assumptions' }] },
          {
            type: 'taskList',
            content: [
              { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Condition 1' }] }] },
              { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Condition 2' }] }] },
            ],
          },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Proof Steps' }] },
          {
            type: 'orderedList',
            content: [
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Base / setup step' }] }] },
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Core derivation' }] }] },
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Conclusion (Q.E.D.)' }] }] },
            ],
          },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'What Breaks If Conditions Fail?' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Note any counterexamples here.' }] },
        ],
      }),
    },
    {
      id: 'tpl-stats-hypothesis',
      name: 'Statistical Hypothesis Test',
      description: 'Null/alternative hypotheses, test statistic, assumptions, and conclusion.',
      category: 'Mathematics & Statistics',
      tags: ['statistics', 'hypothesis-test'],
      isBuiltIn: true,
      createdAt: now + 2,
      contentJson: JSON.stringify({
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Hypotheses' }] },
          {
            type: 'bulletList',
            content: [
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Null Hypothesis (H0):' }] }] },
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Alternative Hypothesis (H1):' }] }] },
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Significance Level (alpha): 0.05' }] }] },
            ],
          },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Test Statistic Formula' }] },
          { type: 'mathBlock', attrs: { latex: 't = \\frac{\\bar{x} - \\mu_0}{s / \\sqrt{n}}' } },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Interpretation' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Report p-value, confidence interval, and practical effect size.' }] },
        ],
      }),
    },
    {
      id: 'tpl-programming-snippet',
      name: 'Programming & Code Snippet',
      description: 'Problem statement, implementation, complexity analysis, and gotchas.',
      category: 'Computer Science',
      tags: ['programming', 'reference'],
      isBuiltIn: true,
      createdAt: now + 3,
      contentJson: JSON.stringify({
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Overview' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'What problem does this pattern or snippet solve?' }] },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Implementation' }] },
          {
            type: 'codeBlock',
            attrs: { language: 'python' },
            content: [
              {
                type: 'text',
                text: 'def binary_search(nums: list[int], target: int) -> int:\n    lo, hi = 0, len(nums) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if nums[mid] == target:\n            return mid\n        if nums[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return -1',
              },
            ],
          },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Complexity & Notes' }] },
          {
            type: 'bulletList',
            content: [
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Time complexity: O(log n)' }] }] },
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Space complexity: O(1)' }] }] },
            ],
          },
        ],
      }),
    },
    {
      id: 'tpl-algorithm-dsa',
      name: 'Algorithm & Complexity Comparison',
      description: 'Core idea, edge cases, and Big-O time/space comparison table.',
      category: 'Computer Science',
      tags: ['algorithms', 'dsa'],
      isBuiltIn: true,
      createdAt: now + 4,
      contentJson: JSON.stringify({
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Core Idea' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Describe the algorithm strategy (divide-and-conquer, DP, greedy, graph traversal).' }] },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Complexity Breakdown' }] },
          {
            type: 'table',
            content: [
              {
                type: 'tableRow',
                content: [
                  { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Case' }] }] },
                  { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Time' }] }] },
                  { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Space' }] }] },
                  { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Notes' }] }] },
                ],
              },
              {
                type: 'tableRow',
                content: [
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Best / Average' }] }] },
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'O(n log n)' }] }] },
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'O(n)' }] }] },
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Typical input' }] }] },
                ],
              },
              {
                type: 'tableRow',
                content: [
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Worst' }] }] },
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'O(n²)' }] }] },
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'O(n)' }] }] },
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Adversarial input' }] }] },
                ],
              },
            ],
          },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Edge Cases' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Empty input, duplicates, negative values, cycles.' }] },
        ],
      }),
    },
    {
      id: 'tpl-ds-experiment',
      name: 'Data Science & ML Experiment',
      description: 'Track hypothesis, features, hyperparameters, validation metrics, and next steps.',
      category: 'Data Science',
      tags: ['data-science', 'ml', 'experiment'],
      isBuiltIn: true,
      createdAt: now + 5,
      contentJson: JSON.stringify({
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Experiment Goal & Hypothesis' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'What change are you testing and why should it improve performance?' }] },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Model Runs & Metrics' }] },
          {
            type: 'table',
            content: [
              {
                type: 'tableRow',
                content: [
                  { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Run / Model' }] }] },
                  { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Features / Params' }] }] },
                  { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Validation Score' }] }] },
                  { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Takeaway' }] }] },
                ],
              },
              {
                type: 'tableRow',
                content: [
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Baseline' }] }] },
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Default' }] }] },
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '0.82 F1' }] }] },
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Reference score' }] }] },
                ],
              },
            ],
          },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Observations & Next Iteration' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Document error analysis and next experiment.' }] },
        ],
      }),
    },
    {
      id: 'tpl-german-vocab',
      name: 'German Vocabulary & Grammar',
      description: 'Structured table for articles, plural forms, example sentences, and grammar rules.',
      category: 'Languages',
      tags: ['german', 'vocabulary'],
      isBuiltIn: true,
      createdAt: now + 6,
      contentJson: JSON.stringify({
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Vocabulary Table' }] },
          {
            type: 'table',
            content: [
              {
                type: 'tableRow',
                content: [
                  { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Article + Word' }] }] },
                  { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Plural' }] }] },
                  { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Meaning' }] }] },
                  { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Example Sentence' }] }] },
                ],
              },
              {
                type: 'tableRow',
                content: [
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'das Wissen' }] }] },
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '— (uncountable)' }] }] },
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'knowledge' }] }] },
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Wissen ist der Schlüssel zum Lernen.' }] }] },
                ],
              },
            ],
          },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Grammar Notes' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Document case usage (Nominativ, Akkusativ, Dativ, Genitiv) or verb conjugation patterns here.' }] },
        ],
      }),
    },
    {
      id: 'tpl-research-paper',
      name: 'Research Paper Summary',
      description: 'Citation metadata, core thesis, methodology, findings, and critique.',
      category: 'Academic Research',
      tags: ['research', 'paper-summary'],
      isBuiltIn: true,
      createdAt: now + 7,
      contentJson: JSON.stringify({
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Metadata & Citation' }] },
          {
            type: 'bulletList',
            content: [
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Authors / Year / Venue:' }] }] },
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Core Research Question:' }] }] },
            ],
          },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Methodology' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Summarize dataset, experimental setup, or theoretical framework.' }] },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Key Findings & Limitations' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Main results, open questions, and connections to existing literature.' }] },
        ],
      }),
    },
    {
      id: 'tpl-book-chapter',
      name: 'Book & Chapter Synthesis',
      description: 'Central thesis, chapter takeaways, notable quotes, and personal reflections.',
      category: 'Academic Research',
      tags: ['reading', 'book-notes'],
      isBuiltIn: true,
      createdAt: now + 8,
      contentJson: JSON.stringify({
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Core Thesis' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'What is the author’s main argument in 2–3 sentences?' }] },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Key Takeaways' }] },
          {
            type: 'bulletList',
            content: [
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Idea 1:' }] }] },
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Idea 2:' }] }] },
            ],
          },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Notable Quote' }] },
          { type: 'blockquote', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Paste an important quote and page reference.' }] }] },
        ],
      }),
    },
    {
      id: 'tpl-lecture-notes',
      name: 'University Lecture Notes',
      description: 'Course date, learning objectives, lecture outline, and review questions.',
      category: 'Courses',
      tags: ['lecture', 'study'],
      isBuiltIn: true,
      createdAt: now + 9,
      contentJson: JSON.stringify({
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Learning Objectives' }] },
          {
            type: 'taskList',
            content: [
              { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Review core definitions from today’s lecture' }] }] },
              { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Complete practice exercises' }] }] },
            ],
          },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Lecture Notes' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Main concepts covered in class.' }] },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Summary & Review Questions' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Self-test questions for spaced review.' }] },
        ],
      }),
    },
    {
      id: 'tpl-exam-cheatsheet',
      name: 'Exam Revision & Cheat Sheet',
      description: 'Key formulas, common pitfalls, side-by-side comparisons, and practice checklist.',
      category: 'Study Planning',
      tags: ['exam', 'revision'],
      isBuiltIn: true,
      createdAt: now + 10,
      contentJson: JSON.stringify({
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Must-Know Definitions' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Concise definitions in your own words.' }] },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Common Exam Mistakes' }] },
          {
            type: 'callout',
            attrs: { type: 'warning' },
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'List edge cases or traps to double-check during the exam.' }] }],
          },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Practice Problems Checklist' }] },
          {
            type: 'taskList',
            content: [
              { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Past paper 1' }] }] },
              { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Past paper 2' }] }] },
            ],
          },
        ],
      }),
    },
    {
      id: 'tpl-weekly-study-plan',
      name: 'Weekly Study Planner',
      description: 'Weekly goals, subject allocation table, and end-of-week reflection.',
      category: 'Study Planning',
      tags: ['planner', 'weekly'],
      isBuiltIn: true,
      createdAt: now + 11,
      contentJson: JSON.stringify({
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Top 3 Goals This Week' }] },
          {
            type: 'taskList',
            content: [
              { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Goal 1' }] }] },
              { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Goal 2' }] }] },
              { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Goal 3' }] }] },
            ],
          },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Schedule by Subject' }] },
          {
            type: 'table',
            content: [
              {
                type: 'tableRow',
                content: [
                  { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Subject' }] }] },
                  { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Focus Topic' }] }] },
                  { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Target Hours' }] }] },
                  { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Status' }] }] },
                ],
              },
              {
                type: 'tableRow',
                content: [
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Mathematics' }] }] },
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Problem Set 3' }] }] },
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '4h' }] }] },
                  { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Planned' }] }] },
                ],
              },
            ],
          },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Weekly Review' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'What went well and what needs extra review next week?' }] },
        ],
      }),
    },
  ];
}

export async function createDemoSeedData(): Promise<{
  sections: Section[];
  subsections: Subsection[];
  notes: Note[];
  templates: NoteTemplate[];
}> {
  const now = Date.now();
  const inboxId = generateId();
  const studyId = generateId();
  const subMathId = generateId();
  const subCodeId = generateId();

  const sections: Section[] = [
    {
      id: inboxId,
      name: 'Inbox',
      icon: 'inbox',
      color: '#3b82f6',
      order: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: studyId,
      name: 'Study Demo',
      icon: 'library',
      color: '#10b981',
      order: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
  ];

  const subsections: Subsection[] = [
    {
      id: subMathId,
      sectionId: studyId,
      name: 'Mathematics',
      icon: 'sigma',
      order: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: subCodeId,
      sectionId: studyId,
      name: 'Programming',
      icon: 'code',
      order: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
  ];

  const welcomeDocId = generateId();
  const mathDocId = generateId();

  const welcomeJson = JSON.stringify({
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Welcome to Your Personal Knowledge Workspace' }] },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'All notes, titles, section names, attachments, and revisions are encrypted locally using AES-GCM with a key derived from your password via PBKDF2.',
          },
        ],
      },
      {
        type: 'callout',
        attrs: { type: 'tip' },
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'Tip: Type [[ to link to another note (for example: ',
              },
              {
                type: 'wikiLink',
                attrs: { noteId: mathDocId, label: 'Gaussian Integral & Normal Distribution' },
              },
              {
                type: 'text',
                text: '), press Ctrl+K / Cmd+K to search instantly, and export regular .knowledgebackup files from Settings.',
              },
            ],
          },
        ],
      },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Quick Checklist' }] },
      {
        type: 'taskList',
        content: [
          { type: 'taskItem', attrs: { checked: true }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Initialize encrypted local workspace' }] }] },
          { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Create your own subjects in the left sidebar' }] }] },
          { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Download an encrypted .knowledgebackup file from Settings' }] }] },
        ],
      },
    ],
  });

  const mathJson = JSON.stringify({
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Core Formula' }] },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'The probability density function of a normal distribution ' },
          { type: 'mathInline', attrs: { latex: '\\mathcal{N}(\\mu, \\sigma^2)' } },
          { type: 'text', text: ' satisfies:' },
        ],
      },
      {
        type: 'mathBlock',
        attrs: { latex: '\\int_{-\\infty}^{\\infty} \\frac{1}{\\sqrt{2\\pi\\sigma^2}} e^{-\\frac{(x-\\mu)^2}{2\\sigma^2}}\\,dx = 1' },
      },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Python Verification' }] },
      {
        type: 'codeBlock',
        attrs: { language: 'python' },
        content: [
          {
            type: 'text',
            text: 'import math\n\ndef normal_pdf(x: float, mu: float = 0.0, sigma: float = 1.0) -> float:\n    coeff = 1.0 / (sigma * math.sqrt(2 * math.pi))\n    return coeff * math.exp(-0.5 * ((x - mu) / sigma) ** 2)',
          },
        ],
      },
    ],
  });

  const welcomeText = extractPlainTextFromTiptapJson(welcomeJson);
  const mathText = extractPlainTextFromTiptapJson(mathJson);

  const notes: Note[] = [
    {
      id: welcomeDocId,
      title: 'Getting Started Guide',
      contentJson: welcomeJson,
      contentText: welcomeText,
      sectionId: inboxId,
      subsectionId: null,
      tags: ['guide', 'workspace'],
      isPinned: true,
      isFavorite: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      contentHash: await sha256Hex(`Getting Started Guide\n${welcomeJson}`),
      syncVersion: 1,
      linkedNoteIds: [mathDocId],
    },
    {
      id: mathDocId,
      title: 'Gaussian Integral & Normal Distribution',
      contentJson: mathJson,
      contentText: mathText,
      sectionId: studyId,
      subsectionId: subMathId,
      tags: ['statistics', 'mathematics'],
      isPinned: false,
      isFavorite: false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      contentHash: await sha256Hex(`Gaussian Integral & Normal Distribution\n${mathJson}`),
      syncVersion: 1,
      linkedNoteIds: [],
    },
  ];

  return {
    sections,
    subsections,
    notes,
    templates: getBuiltInTemplates(),
  };
}
