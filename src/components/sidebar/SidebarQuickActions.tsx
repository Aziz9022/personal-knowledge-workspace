import React from 'react';
import { Calendar, FilePlus, FolderPlus, Search, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface SidebarQuickActionsProps {
  onOpenSearch: () => void;
  onQuickCapture: () => void;
  onOpenDailyNote: () => void;
  onCreateSection: () => void;
  onOpenTemplates: () => void;
  mobileCloseDrawer?: () => void;
}

export const SidebarQuickActions: React.FC<SidebarQuickActionsProps> = ({
  onOpenSearch,
  onQuickCapture,
  onOpenDailyNote,
  onCreateSection,
  onOpenTemplates,
  mobileCloseDrawer,
}) => (
  <div className="space-y-1.5 border-b p-2.5">
    <button
      type="button"
      onClick={() => {
        onOpenSearch();
        mobileCloseDrawer?.();
      }}
      className="flex w-full items-center justify-between rounded-md border bg-background px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-accent/50 hover:text-foreground"
    >
      <span className="flex items-center gap-2">
        <Search className="h-3.5 w-3.5" />
        Search workspace…
      </span>
      <kbd className="rounded border bg-muted px-1.5 py-0.5 text-[10px]">Ctrl+K</kbd>
    </button>

    <div className="grid grid-cols-2 gap-1.5">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-7 justify-start text-xs"
        onClick={() => {
          onQuickCapture();
          mobileCloseDrawer?.();
        }}
      >
        <Zap className="h-3.5 w-3.5 text-amber-500" />
        Quick Note
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-7 justify-start text-xs"
        onClick={() => {
          onOpenDailyNote();
          mobileCloseDrawer?.();
        }}
      >
        <Calendar className="h-3.5 w-3.5 text-blue-500" />
        Daily Note
      </Button>
    </div>

    <div className="grid grid-cols-2 gap-1.5">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 justify-start text-xs"
        onClick={onCreateSection}
      >
        <FolderPlus className="h-3.5 w-3.5" />
        New Section
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 justify-start text-xs"
        onClick={() => {
          onOpenTemplates();
          mobileCloseDrawer?.();
        }}
      >
        <FilePlus className="h-3.5 w-3.5" />
        Templates
      </Button>
    </div>
  </div>
);
