import React, { createContext, useContext } from 'react';
import type { Note } from '@/types/workspace';

export interface WorkspaceEditorContextValue {
  notes: Note[];
  resolveNoteByIdOrTitle: (noteId: string, label: string) => Note | undefined;
  onNavigateToNote: (noteId: string, fallbackTitle: string) => void;
}

const WorkspaceEditorContext = createContext<WorkspaceEditorContextValue>({
  notes: [],
  resolveNoteByIdOrTitle: () => undefined,
  onNavigateToNote: () => {},
});

export const WorkspaceEditorProvider: React.FC<{
  value: WorkspaceEditorContextValue;
  children: React.ReactNode;
}> = ({ value, children }) => (
  <WorkspaceEditorContext.Provider value={value}>
    {children}
  </WorkspaceEditorContext.Provider>
);

export function useWorkspaceEditorContext(): WorkspaceEditorContextValue {
  return useContext(WorkspaceEditorContext);
}
