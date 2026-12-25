import React from 'react';
import { Smartphone } from 'lucide-react';
import type { Section, WorkspaceSettings } from '@/types/workspace';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { SettingRow } from './SettingsShared';

export const GeneralSettingsTab: React.FC<{
  settings: WorkspaceSettings;
  activeSections: Section[];
  onUpdateSettings: (next: WorkspaceSettings) => Promise<void>;
  canInstallPwa: boolean;
  isPwaInstalled: boolean;
  onInstallPwa?: () => Promise<boolean>;
}> = ({
  settings,
  activeSections,
  onUpdateSettings,
  canInstallPwa,
  isPwaInstalled,
  onInstallPwa,
}) => (
  <div className="space-y-4">
    <h3 className="text-base font-semibold">General</h3>
    <SettingRow
      label="Default opening page"
      description="Choose which note opens after unlocking."
    >
      <select
        value={settings.defaultOpeningPage}
        onChange={(e) =>
          void onUpdateSettings({
            ...settings,
            defaultOpeningPage: e.target.value as WorkspaceSettings['defaultOpeningPage'],
          })
        }
        className="h-9 sm:h-8 w-full sm:w-auto rounded border bg-background px-2 text-xs"
      >
        <option value="last">Last viewed note</option>
        <option value="daily">Today’s daily note</option>
        <option value="recent">Most recently modified note</option>
      </select>
    </SettingRow>

    <SettingRow
      label="Quick capture destination"
      description="Target section for one-click Quick Note capture."
    >
      <select
        value={settings.quickCaptureSectionId ?? ''}
        onChange={(e) =>
          void onUpdateSettings({
            ...settings,
            quickCaptureSectionId: e.target.value || null,
          })
        }
        className="h-9 sm:h-8 w-full sm:w-auto rounded border bg-background px-2 text-xs"
      >
        <option value="">First available (Inbox)</option>
        {activeSections.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </SettingRow>

    <SettingRow
      label="Backup reminder interval"
      description="Show a dismissible reminder banner if no backup has been exported."
    >
      <select
        value={settings.backupReminderDays}
        onChange={(e) =>
          void onUpdateSettings({
            ...settings,
            backupReminderDays: Number(e.target.value),
          })
        }
        className="h-9 sm:h-8 w-full sm:w-auto rounded border bg-background px-2 text-xs"
      >
        <option value={3}>Every 3 days</option>
        <option value={7}>Every 7 days</option>
        <option value={14}>Every 14 days</option>
        <option value={30}>Every 30 days</option>
      </select>
    </SettingRow>

    <div className="rounded-md border bg-muted/20 p-3.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-muted-foreground" />
          <div>
            <div className="text-xs font-medium">
              Install App (Progressive Web App)
            </div>
            <div className="text-[11px] text-muted-foreground">
              Install Knowledge Workspace on your desktop or mobile home screen for offline access.
            </div>
          </div>
        </div>

        {isPwaInstalled ? (
          <Badge variant="default" className="text-[11px]">
            Installed
          </Badge>
        ) : canInstallPwa && onInstallPwa ? (
          <Button type="button" size="sm" onClick={() => void onInstallPwa()}>
            Install App
          </Button>
        ) : (
          <Badge variant="outline" className="text-[11px]">
            Browser Menu Required
          </Badge>
        )}
      </div>

      {!isPwaInstalled && !canInstallPwa && (
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          One-click install appears automatically in Chrome/Edge on the live HTTPS
          build (not in local dev mode). On iOS Safari, tap{' '}
          <strong>Share → Add to Home Screen</strong>; on Android Chrome/Edge, tap{' '}
          <strong>⋮ → Install app</strong>.
        </p>
      )}
    </div>
  </div>
);

export const AppearanceSettingsTab: React.FC<{
  settings: WorkspaceSettings;
  onUpdateSettings: (next: WorkspaceSettings) => Promise<void>;
}> = ({ settings, onUpdateSettings }) => (
  <div className="space-y-4">
    <h3 className="text-base font-semibold">Appearance</h3>
    <SettingRow label="Theme" description="Light, Dark, or follow system.">
      <select
        value={settings.theme}
        onChange={(e) =>
          void onUpdateSettings({
            ...settings,
            theme: e.target.value as WorkspaceSettings['theme'],
          })
        }
        className="h-9 sm:h-8 w-full sm:w-auto rounded border bg-background px-2 text-xs"
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </SettingRow>

    <SettingRow label="UI font size" description="Controls navigation and panels.">
      <select
        value={settings.uiFontSize}
        onChange={(e) =>
          void onUpdateSettings({
            ...settings,
            uiFontSize: e.target.value as WorkspaceSettings['uiFontSize'],
          })
        }
        className="h-9 sm:h-8 w-full sm:w-auto rounded border bg-background px-2 text-xs"
      >
        <option value="sm">Small</option>
        <option value="md">Medium</option>
        <option value="lg">Large</option>
      </select>
    </SettingRow>

    <SettingRow label="Editor font size" description="Controls note body readability.">
      <select
        value={settings.editorFontSize}
        onChange={(e) =>
          void onUpdateSettings({
            ...settings,
            editorFontSize: e.target.value as WorkspaceSettings['editorFontSize'],
          })
        }
        className="h-9 sm:h-8 w-full sm:w-auto rounded border bg-background px-2 text-xs"
      >
        <option value="sm">Small</option>
        <option value="md">Medium</option>
        <option value="lg">Large</option>
      </select>
    </SettingRow>

    <SettingRow label="Layout density" description="Spacing inside sidebar lists.">
      <select
        value={settings.density}
        onChange={(e) =>
          void onUpdateSettings({
            ...settings,
            density: e.target.value as WorkspaceSettings['density'],
          })
        }
        className="h-9 sm:h-8 w-full sm:w-auto rounded border bg-background px-2 text-xs"
      >
        <option value="comfortable">Comfortable</option>
        <option value="compact">Compact</option>
      </select>
    </SettingRow>

    <SettingRow
      label="Sidebar width (px)"
      description="Adjust desktop sidebar width (220–420px)."
    >
      <Input
        type="number"
        min={220}
        max={420}
        value={settings.sidebarWidth}
        onChange={(e) =>
          void onUpdateSettings({
            ...settings,
            sidebarWidth: Math.min(420, Math.max(220, Number(e.target.value) || 280)),
          })
        }
        className="h-9 sm:h-8 w-full sm:w-24 text-xs"
      />
    </SettingRow>
  </div>
);

export const EditorSettingsTab: React.FC<{
  settings: WorkspaceSettings;
  onUpdateSettings: (next: WorkspaceSettings) => Promise<void>;
}> = ({ settings, onUpdateSettings }) => (
  <div className="space-y-4">
    <h3 className="text-base font-semibold">Editor</h3>
    <SettingRow label="Editor line width" description="Maximum reading width.">
      <select
        value={settings.editorWidth}
        onChange={(e) =>
          void onUpdateSettings({
            ...settings,
            editorWidth: e.target.value as WorkspaceSettings['editorWidth'],
          })
        }
        className="h-9 sm:h-8 w-full sm:w-auto rounded border bg-background px-2 text-xs"
      >
        <option value="narrow">Narrow (670px)</option>
        <option value="medium">Medium (768px)</option>
        <option value="wide">Wide (1024px)</option>
      </select>
    </SettingRow>

    <SettingRow
      label="Proofreading &amp; Auto-Correct"
      description="Master switch for spellcheck, Grammarly browser extension, auto-correct, and grammar check. Turn off for zero automatic changes."
    >
      <Switch
        aria-label="Proofreading and Auto-Correct"
        checked={settings.proofreadingEnabled !== false}
        onCheckedChange={(v) =>
          void onUpdateSettings({
            ...settings,
            proofreadingEnabled: v,
          })
        }
      />
    </SettingRow>

    {settings.proofreadingEnabled !== false && (
      <div className="space-y-3 rounded-md border bg-muted/20 p-3">
        <SettingRow
          label="Browser spellcheck &amp; Grammarly"
          description="Enables native spellcheck underlines and Grammarly extension attachment inside the editor."
        >
          <Switch
            aria-label="Browser spellcheck and Grammarly"
            checked={settings.spellcheck}
            onCheckedChange={(v) =>
              void onUpdateSettings({ ...settings, spellcheck: v })
            }
          />
        </SettingRow>

        <SettingRow
          label="Smart auto-correct while typing"
          description="Fixes common typos (e.g. teh → the, dont → don't, i → I) on Space; undo anytime with Ctrl+Z."
        >
          <Switch
            aria-label="Smart auto-correct while typing"
            checked={settings.autoCorrect !== false}
            onCheckedChange={(v) =>
              void onUpdateSettings({ ...settings, autoCorrect: v })
            }
          />
        </SettingRow>

        <SettingRow
          label="Big-word autocomplete"
          description="Suggests completions for long words (7+ letters) while typing; press Tab or tap a pill to complete."
        >
          <Switch
            aria-label="Big-word autocomplete"
            checked={settings.bigWordAutocomplete !== false}
            onCheckedChange={(v) =>
              void onUpdateSettings({ ...settings, bigWordAutocomplete: v })
            }
          />
        </SettingRow>

        <SettingRow
          label="Grammar &amp; punctuation checker"
          description="Shows the Grammar check tool inside Tools &amp; selection menu (local rules + optional online LanguageTool)."
        >
          <Switch
            aria-label="Grammar and punctuation checker"
            checked={settings.grammarCheck !== false}
            onCheckedChange={(v) =>
              void onUpdateSettings({ ...settings, grammarCheck: v })
            }
          />
        </SettingRow>
      </div>
    )}

    <SettingRow label="Auto-save interval" description="Debounce delay while typing.">
      <select
        value={settings.autoSaveMs}
        onChange={(e) =>
          void onUpdateSettings({
            ...settings,
            autoSaveMs: Number(e.target.value),
          })
        }
        className="h-9 sm:h-8 w-full sm:w-auto rounded border bg-background px-2 text-xs"
      >
        <option value={500}>Fast (500 ms)</option>
        <option value={900}>Balanced (900 ms)</option>
        <option value={2000}>Relaxed (2 s)</option>
      </select>
    </SettingRow>

    <SettingRow
      label="Distraction-free mode"
      description="Hide sidebar & outline panels when focusing."
    >
      <Switch
        aria-label="Distraction-free mode"
        checked={settings.distractionFree}
        onCheckedChange={(v) =>
          void onUpdateSettings({ ...settings, distractionFree: v })
        }
      />
    </SettingRow>

    <SettingRow
      label="Open outline panel by default"
      description="Show Table of Contents / Links panel on startup."
    >
      <Switch
        aria-label="Open outline panel by default"
        checked={settings.outlineDefaultOpen}
        onCheckedChange={(v) =>
          void onUpdateSettings({ ...settings, outlineDefaultOpen: v })
        }
      />
    </SettingRow>
  </div>
);

export const ShortcutsSettingsTab: React.FC = () => (
  <div className="space-y-4">
    <h3 className="text-base font-semibold">Keyboard Shortcuts</h3>
    <div className="divide-y rounded-md border text-xs">
      {[
        ['Ctrl+K / Cmd+K', 'Open Global Search'],
        ['Ctrl+N / Cmd+N', 'Create New Note'],
        ['Ctrl+/ / Cmd+/', 'Toggle Left Sidebar'],
        ['Ctrl+L / Cmd+L', 'Lock Workspace Immediately'],
        ['Ctrl+P / Cmd+P', 'Print / Export Current Note as PDF'],
        ['[[', 'Insert Internal Note Link (in editor)'],
        ['$...$ / $$', 'Insert Inline or Block Math Equation'],
        ['# / ## / ###', 'Markdown Heading Shortcuts'],
        ['**text** / *text* / `code`', 'Markdown Inline Shortcuts'],
      ].map(([key, desc]) => (
        <div key={key} className="flex items-center justify-between px-3 py-2.5">
          <span>{desc}</span>
          <kbd className="rounded border bg-muted px-2 py-0.5 font-mono text-[11px]">
            {key}
          </kbd>
        </div>
      ))}
    </div>
  </div>
);
