export const BIG_WORD_DICTIONARY: readonly string[] = [
  'accommodation',
  'acknowledgement',
  'administration',
  'algorithm',
  'alphabetical',
  'alternative',
  'application',
  'approximately',
  'architecture',
  'arrangement',
  'assessment',
  'assignment',
  'association',
  'assumption',
  'authentication',
  'authorization',
  'availability',
  'background',
  'bibliography',
  'brainstorming',
  'calculation',
  'capability',
  'categorization',
  'characteristic',
  'classification',
  'collaboration',
  'combination',
  'comfortable',
  'communication',
  'comparison',
  'compatibility',
  'comprehension',
  'comprehensive',
  'computational',
  'concentration',
  'conceptualize',
  'conclusion',
  'configuration',
  'confirmation',
  'connection',
  'consequently',
  'consideration',
  'consistency',
  'consolidation',
  'constitution',
  'construction',
  'consumption',
  'contamination',
  'continuation',
  'contradiction',
  'contribution',
  'convenience',
  'conversation',
  'coordination',
  'correlation',
  'customization',
  'declaration',
  'decomposition',
  'definition',
  'demonstration',
  'denominator',
  'department',
  'dependency',
  'description',
  'destination',
  'determination',
  'development',
  'difference',
  'differential',
  'differentiation',
  'dimension',
  'discrepancy',
  'discrimination',
  'distribution',
  'documentation',
  'effectiveness',
  'efficiency',
  'electromagnetic',
  'elimination',
  'embarrassment',
  'encapsulation',
  'encyclopedia',
  'endorsement',
  'engineering',
  'enhancement',
  'environment',
  'equilibrium',
  'equivalent',
  'essentially',
  'establishment',
  'evaluation',
  'everything',
  'exaggeration',
  'examination',
  'exceptionally',
  'exclamation',
  'experience',
  'experiment',
  'explanation',
  'exponential',
  'expression',
  'extraordinary',
  'facilitation',
  'fluorescence',
  'formulation',
  'foundation',
  'frequency',
  'functionality',
  'fundamental',
  'generalization',
  'generation',
  'government',
  'gravitational',
  'guaranteed',
  'hallucination',
  'highlighting',
  'hypothetical',
  'identification',
  'illustration',
  'imagination',
  'immediately',
  'implementation',
  'implication',
  'importance',
  'improvement',
  'independent',
  'indispensable',
  'information',
  'infrastructure',
  'initialization',
  'innovation',
  'installation',
  'instructional',
  'instrumentation',
  'integration',
  'intelligence',
  'interaction',
  'interesting',
  'intermediate',
  'interpretation',
  'intersection',
  'intervention',
  'introduction',
  'investigation',
  'justification',
  'knowledgeable',
  'laboratory',
  'legislation',
  'maintenance',
  'management',
  'manipulation',
  'manufacture',
  'mathematics',
  'measurement',
  'mechanism',
  'memorization',
  'methodology',
  'microscope',
  'miscellaneous',
  'modification',
  'multiplication',
  'necessarily',
  'negotiation',
  'neuroscience',
  'nevertheless',
  'notification',
  'observation',
  'optimization',
  'organization',
  'orientation',
  'orthogonal',
  'overwhelming',
  'parallelism',
  'parameter',
  'participation',
  'particular',
  'percentage',
  'performance',
  'periodically',
  'permission',
  'persistence',
  'perspective',
  'phenomenon',
  'philosophy',
  'photosynthesis',
  'polynomial',
  'population',
  'possibility',
  'practitioner',
  'precipitation',
  'preparation',
  'prerequisite',
  'presentation',
  'preservation',
  'probability',
  'processing',
  'productivity',
  'professional',
  'programming',
  'progression',
  'proportion',
  'publication',
  'punctuation',
  'qualification',
  'quantification',
  'quantitative',
  'questionnaire',
  'recognition',
  'recommendation',
  'reconciliation',
  'reconstruction',
  'referencing',
  'refrigerator',
  'registration',
  'relationship',
  'reliability',
  'representation',
  'representative',
  'requirement',
  'responsibility',
  'restoration',
  'restriction',
  'retrospective',
  'satisfaction',
  'scholarship',
  'scientific',
  'screenshot',
  'segmentation',
  'sensitivity',
  'separation',
  'significance',
  'simplification',
  'simultaneously',
  'sophisticated',
  'specification',
  'spontaneous',
  'stabilization',
  'standardization',
  'statistical',
  'subsequently',
  'substantial',
  'substitution',
  'sufficiency',
  'summarization',
  'superposition',
  'supplementary',
  'synchronization',
  'systematic',
  'technology',
  'temperature',
  'termination',
  'theoretical',
  'thermodynamics',
  'transcription',
  'transformation',
  'translation',
  'transmission',
  'transparency',
  'transportation',
  'understanding',
  'unfortunately',
  'university',
  'verification',
  'visualization',
  'vocabulary',
];

export interface AutocompleteOptions {
  minPrefixLength?: number;
  minWordLength?: number;
  limit?: number;
}

export function extractBigWordsFromText(
  text: string,
  minWordLength = 7,
): string[] {
  if (!text) return [];
  const seen = new Set<string>();
  const matches = text.match(/[A-Za-z]+/g) ?? [];
  for (const w of matches) {
    if (w.length >= minWordLength) {
      seen.add(w.toLowerCase());
    }
  }
  return Array.from(seen);
}

function matchTypedCase(prefix: string, candidateLower: string): string {
  if (!prefix) return candidateLower;
  if (prefix === prefix.toUpperCase() && prefix !== prefix.toLowerCase()) {
    return candidateLower.toUpperCase();
  }
  const first = prefix.charAt(0);
  if (first === first.toUpperCase() && first !== first.toLowerCase()) {
    return candidateLower.charAt(0).toUpperCase() + candidateLower.slice(1);
  }
  return candidateLower;
}

export function getBigWordSuggestions(
  prefix: string,
  contextWords: readonly string[] = [],
  options: AutocompleteOptions = {},
): string[] {
  const minPrefixLength = options.minPrefixLength ?? 3;
  const minWordLength = options.minWordLength ?? 7;
  const limit = options.limit ?? 5;

  if (!prefix || prefix.length < minPrefixLength || !/^[A-Za-z]+$/.test(prefix)) {
    return [];
  }

  const lowerPrefix = prefix.toLowerCase();
  const seenLower = new Set<string>();
  const contextMatches: string[] = [];
  const dictMatches: string[] = [];

  for (const rawWord of contextWords) {
    const w = rawWord.toLowerCase();
    if (
      w.length >= minWordLength &&
      w.length > lowerPrefix.length &&
      w.startsWith(lowerPrefix) &&
      !seenLower.has(w)
    ) {
      seenLower.add(w);
      contextMatches.push(w);
    }
  }

  for (const rawWord of BIG_WORD_DICTIONARY) {
    const w = rawWord.toLowerCase();
    if (
      w.length >= minWordLength &&
      w.length > lowerPrefix.length &&
      w.startsWith(lowerPrefix) &&
      !seenLower.has(w)
    ) {
      seenLower.add(w);
      dictMatches.push(w);
    }
  }

  contextMatches.sort((a, b) => a.length - b.length || a.localeCompare(b));
  dictMatches.sort((a, b) => a.length - b.length || a.localeCompare(b));

  return [...contextMatches, ...dictMatches]
    .slice(0, limit)
    .map((w) => matchTypedCase(prefix, w));
}
