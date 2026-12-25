export type ThemeMode = 'light' | 'dark' | 'system';
export type FontSizeOption = 'sm' | 'md' | 'lg';
export type LayoutDensity = 'compact' | 'comfortable';
export type EditorWidthOption = 'narrow' | 'medium' | 'wide';
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'failed';

export interface Section {
  id: string;
  name: string;
  icon: string;
  color?: string;
  order: number;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface Subsection {
  id: string;
  sectionId: string;
  name: string;
  icon?: string;
  color?: string;
  order: number;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface Note {
  id: string;
  title: string;
  contentJson: string;
  contentText: string;
  sectionId: string;
  subsectionId: string | null;
  tags: string[];
  isPinned: boolean;
  isFavorite: boolean;
  isDailyNote?: boolean;
  dailyDate?: string | null;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  contentHash: string;
  syncVersion: number;
  linkedNoteIds: string[];
}

export type NoteMetadata = Omit<Note, 'contentJson' | 'contentText'>;

export type RevisionReason =
  | 'autosave'
  | 'manual'
  | 'pre-import'
  | 'pre-restore'
  | 'pre-overwrite';

export interface NoteRevision {
  id: string;
  noteId: string;
  title: string;
  contentJson: string;
  contentText: string;
  createdAt: number;
  contentHash: string;
  reason: RevisionReason;
}

export interface Attachment {
  id: string;
  noteId: string;
  name: string;
  mimeType: string;
  size: number;
  dataBase64: string;
  width?: number;
  height?: number;
  createdAt: number;
  deletedAt: number | null;
}

export interface SavedSearch {
  id: string;
  name: string;
  query: string;
  sectionId?: string | null;
  subsectionId?: string | null;
  tag?: string | null;
  createdAt: number;
}

export interface NoteTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  contentJson: string;
  tags: string[];
  isBuiltIn: boolean;
  createdAt: number;
}

export interface DraftBuffer {
  noteId: string;
  title: string;
  contentJson: string;
  contentText: string;
  tags: string[];
  baseSyncVersion: number;
  updatedAt: number;
}

export interface SpeechLanguageConfig {
  lang: string;
  label: string;
  voiceUri?: string;
}

export interface WorkspaceSettings {
  theme: ThemeMode;
  uiFontSize: FontSizeOption;
  editorFontSize: FontSizeOption;
  sidebarWidth: number;
  density: LayoutDensity;
  editorWidth: EditorWidthOption;
  spellcheck: boolean;
  proofreadingEnabled?: boolean;
  autoCorrect?: boolean;
  grammarCheck?: boolean;
  bigWordAutocomplete?: boolean;
  autoSaveMs: number;
  distractionFree: boolean;
  outlineDefaultOpen: boolean;
  autoLockMinutes: number;
  backupReminderDays: number;
  recycleBinRetentionDays: number;
  defaultOpeningPage: 'last' | 'daily' | 'recent';
  quickCaptureSectionId?: string | null;
  googleDriveClientId?: string;
  ttsLanguages?: SpeechLanguageConfig[];
  ttsRate?: number;
  translationTargetLang?: string;
  translationAllowOnlineFallback?: boolean;
  deviceId: string;
}

export interface EncryptedBlob {
  iv: string;
  cipher: string;
}

export interface WorkspaceMetaRecord {
  id: 'workspace_meta';
  schemaVersion: number;
  saltBase64: string;
  kdfIterations: number;
  verifierIvBase64: string;
  verifierCipherBase64: string;
  createdAt: number;
  lastBackupAt: number | null;
  isInitialized: boolean;
  reencryptRecoveryPending?: boolean;
}

export interface ReencryptRecoveryRecord {
  id: 'reencrypt_recovery';
  createdAt: number;
  oldSaltBase64: string;
  oldKdfIterations: number;
  oldVerifierIvBase64: string;
  oldVerifierCipherBase64: string;
  newSaltBase64: string;
  newKdfIterations: number;
  newVerifierIvBase64: string;
  newVerifierCipherBase64: string;
  backupPayloadJson: string;
}

export interface WorkspacePayload {
  formatVersion: number;
  exportedAt: number;
  appVersion: string;
  deviceId?: string;
  sections: Section[];
  subsections: Subsection[];
  notes: Note[];
  revisions: NoteRevision[];
  attachments: Attachment[];
  savedSearches: SavedSearch[];
  templates: NoteTemplate[];
}

export interface EncryptedBackupEnvelope {
  format: 'personal-knowledge-workspace-backup';
  formatVersion: 1 | 2;
  compression?: 'none' | 'gzip';
  appVersion: string;
  createdAt: number;
  deviceId?: string;
  manifest: {
    sectionCount: number;
    subsectionCount: number;
    noteCount: number;
    attachmentCount: number;
    revisionCount: number;
  };
  kdf: {
    algorithm: 'PBKDF2';
    hash: 'SHA-256';
    iterations: number;
    saltBase64: string;
  };
  cipher: {
    algorithm: 'AES-GCM';
    ivBase64: string;
  };
  payloadCipherBase64: string;
  sha256Checksum: string;
}

export type ConflictDecision = 'keep-existing' | 'replace' | 'keep-both';

export interface ImportNoteConflict {
  importedNote: Note;
  existingNote: Note;
  decision: ConflictDecision;
}

export interface StorageStats {
  sectionCount: number;
  subsectionCount: number;
  noteCount: number;
  deletedCount: number;
  attachmentCount: number;
  revisionCount: number;
  usageBytes: number | null;
  quotaBytes: number | null;
  isPersisted: boolean | null;
  databaseVersion: number;
  lastBackupAt: number | null;
}

export interface SearchResultItem {
  noteId: string;
  title: string;
  sectionId: string;
  sectionName: string;
  subsectionId: string | null;
  subsectionName: string | null;
  tags: string[];
  updatedAt: number;
  snippet: string;
  score: number;
}

export interface OutlineHeading {
  id: string;
  level: number;
  text: string;
  pos: number;
}

export type SettingsTab =
  | 'general'
  | 'appearance'
  | 'editor'
  | 'speech'
  | 'privacy'
  | 'storage'
  | 'data'
  | 'shortcuts';

export interface SearchPreset {
  query?: string;
  sectionId?: string | null;
  subsectionId?: string | null;
  tag?: string | null;
}

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
