import React, { useEffect, useRef } from 'react';
import { Plus } from 'lucide-react';
import type { Note } from '@/types/workspace';

interface WikiLinkPickerProps {
  query: string;
  selectedIndex: number;
  matchingNotes: Note[];
  onSelect: (targetNote: Note | { id: string; title: string }) => void;
}

export const WikiLinkPicker: React.FC<WikiLinkPickerProps> = ({
  query,
  selectedIndex,
  matchingNotes,
  onSelect,
}) => {
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    requestAnimationFrame(() => {
      pickerRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }, []);

  return (
    <div
      ref={pickerRef}
      className="no-print mt-2 w-full sm:max-w-sm rounded-md border bg-popover p-1.5 text-popover-foreground shadow-lg"
    >
      <div className="px-2 py-1 text-[11px] font-medium text-muted-foreground">
        Link to note {query ? `matching “${query}”` : ''}
      </div>
      {matchingNotes.length > 0 ? (
        <ul className="max-h-52 overflow-y-auto">
          {matchingNotes.map((item, idx) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onSelect(item)}
                className={`flex w-full items-center justify-between rounded px-2 py-2 sm:py-1.5 text-left text-sm ${
                  idx === selectedIndex
                    ? 'bg-accent text-accent-foreground'
                    : 'hover:bg-accent/60'
                }`}
              >
                <span className="truncate font-medium">{item.title}</span>
                <span className="ml-2 text-xs text-muted-foreground">Link</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <button
          type="button"
          onClick={() => onSelect({ id: '', title: query.trim() || 'Untitled Note' })}
          className="flex w-full items-center gap-1.5 rounded px-2 py-2 sm:py-1.5 text-left text-sm hover:bg-accent"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Create link [[{query.trim() || 'Untitled Note'}]]</span>
        </button>
      )}
    </div>
  );
};
