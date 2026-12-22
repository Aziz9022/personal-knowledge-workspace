import React, { useMemo, useState } from 'react';
import { FilePlus, Plus, Search, Trash2 } from 'lucide-react';
import type { Note, NoteTemplate, Section, Subsection } from '@/types/workspace';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

interface TemplatesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templates: NoteTemplate[];
  sections: Section[];
  subsections: Subsection[];
  activeNote: Note | null;
  onCreateNoteFromTemplate: (
    tpl: NoteTemplate,
    sectionId: string,
    subsectionId: string | null,
    title: string,
  ) => Promise<void>;
  onSaveCustomTemplate: (name: string, description: string, category: string) => Promise<void>;
  onDeleteCustomTemplate: (id: string) => Promise<void>;
}

export const TemplatesModal: React.FC<TemplatesModalProps> = ({
  open,
  onOpenChange,
  templates,
  sections,
  subsections,
  activeNote,
  onCreateNoteFromTemplate,
  onSaveCustomTemplate,
  onDeleteCustomTemplate,
}) => {
  const activeSections = sections.filter((s) => s.deletedAt === null);
  const [sectionId, setSectionId] = useState(activeSections[0]?.id ?? '');
  const [subsectionId, setSubsectionId] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [saveMode, setSaveMode] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplDesc, setTplDesc] = useState('');
  const [tplCategory, setTplCategory] = useState('Custom');

  const resolvedSectionId =
    activeSections.some((s) => s.id === sectionId)
      ? sectionId
      : activeSections[0]?.id ?? '';

  const subsForSec = subsections.filter(
    (s) => s.deletedAt === null && s.sectionId === resolvedSectionId,
  );

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const tpl of templates) {
      set.add(tpl.category || 'Custom');
    }
    return Array.from(set);
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (selectedCategory !== 'All' && tpl.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q)
      );
    });
  }, [templates, selectedCategory, searchQuery]);

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim()) return;
    await onSaveCustomTemplate(
      tplName.trim(),
      tplDesc.trim() || 'Custom reusable note template',
      tplCategory.trim() || 'Custom',
    );
    setTplName('');
    setTplDesc('');
    setSaveMode(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[88dvh] flex flex-col overflow-hidden">
        <DialogHeader className="pr-10">
          <DialogTitle>Academic & Custom Note Templates ({templates.length})</DialogTitle>
          <DialogDescription>
            Create structured notes from reusable templates or save your current note as a template.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs w-full sm:w-auto">
            <select
              value={resolvedSectionId}
              onChange={(e) => {
                setSectionId(e.target.value);
                setSubsectionId('');
              }}
              className="h-9 sm:h-8 rounded border bg-background px-2 min-w-0"
              aria-label="Target section"
            >
              {activeSections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            {subsForSec.length > 0 && (
              <select
                value={subsectionId}
                onChange={(e) => setSubsectionId(e.target.value)}
                className="h-9 sm:h-8 rounded border bg-background px-2 min-w-0"
                aria-label="Target subsection"
              >
                <option value="">No subsection</option>
                {subsForSec.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            )}

            <Input
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Optional note title…"
              className="h-9 sm:h-8 w-full sm:w-44 text-xs"
            />
          </div>

          {activeNote && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => setSaveMode((v) => !v)}
            >
              <Plus className="h-3.5 w-3.5" />
              Save Current Note as Template
            </Button>
          )}
        </div>

        {/* Search & Category Filter */}
        <div className="space-y-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter templates by name or topic…"
              className="h-9 sm:h-8 pl-8 text-xs"
            />
          </div>
          <div className="flex flex-nowrap overflow-x-auto scrollbar-none sm:flex-wrap gap-1 pb-0.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-md border px-2.5 py-1 sm:px-2 sm:py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  selectedCategory === cat
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background text-muted-foreground hover:bg-accent hover:text-foreground'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {saveMode && activeNote && (
          <form
            onSubmit={handleSaveTemplate}
            className="rounded-md border bg-muted/30 p-3 space-y-2"
          >
            <div className="text-xs font-medium">
              Save “{activeNote.title}” as Reusable Template
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="Template name"
                className="h-8 text-xs"
                required
              />
              <Input
                value={tplCategory}
                onChange={(e) => setTplCategory(e.target.value)}
                placeholder="Category (e.g. Biology)"
                className="h-8 text-xs"
              />
            </div>
            <Input
              value={tplDesc}
              onChange={(e) => setTplDesc(e.target.value)}
              placeholder="Short description"
              className="h-8 text-xs"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setSaveMode(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm">
                Save Template
              </Button>
            </div>
          </form>
        )}

        <div className="grid gap-2.5 flex-1 min-h-0 overflow-y-auto sm:grid-cols-2 pr-0.5">
          {filteredTemplates.map((tpl) => (
            <div
              key={tpl.id}
              className="flex flex-col justify-between rounded-md border bg-card p-3 space-y-2"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="font-medium text-sm">{tpl.name}</div>
                  <Badge variant="secondary" className="text-[10px] shrink-0">
                    {tpl.category}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {tpl.description}
                </p>
              </div>
              <div className="flex items-center justify-between pt-1">
                <Button
                  type="button"
                  size="sm"
                  onClick={async () => {
                    if (!resolvedSectionId) return;
                    await onCreateNoteFromTemplate(
                      tpl,
                      resolvedSectionId,
                      subsectionId || null,
                      customTitle.trim() || tpl.name,
                    );
                    setCustomTitle('');
                    onOpenChange(false);
                  }}
                >
                  <FilePlus className="h-3.5 w-3.5" />
                  Use Template
                </Button>
                {!tpl.isBuiltIn && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => void onDeleteCustomTemplate(tpl.id)}
                    title="Delete custom template"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                )}
              </div>
            </div>
          ))}
          {filteredTemplates.length === 0 && (
            <div className="col-span-full py-8 text-center text-xs text-muted-foreground">
              No templates match your filter.
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
