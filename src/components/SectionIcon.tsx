import React from 'react';
import type { IconType } from 'react-icons';
import {
  LuAtom,
  LuBookOpen,
  LuCalculator,
  LuChartBar,
  LuCode,
  LuDna,
  LuFileText,
  LuFlaskConical,
  LuFolder,
  LuFolderKanban,
  LuGlobe,
  LuGraduationCap,
  LuInbox,
  LuLibrary,
  LuMicroscope,
  LuSigma,
} from 'react-icons/lu';

export const SECTION_ICON_CHOICES: ReadonlyArray<{
  key: string;
  label: string;
  Icon: IconType;
}> = [
  { key: 'book', label: 'Book', Icon: LuBookOpen },
  { key: 'library', label: 'Library', Icon: LuLibrary },
  { key: 'calculator', label: 'Calculator', Icon: LuCalculator },
  { key: 'code', label: 'Code', Icon: LuCode },
  { key: 'globe', label: 'Languages & World', Icon: LuGlobe },
  { key: 'flask', label: 'Chemistry', Icon: LuFlaskConical },
  { key: 'file-text', label: 'Notes', Icon: LuFileText },
  { key: 'inbox', label: 'Inbox', Icon: LuInbox },
  { key: 'microscope', label: 'Research', Icon: LuMicroscope },
  { key: 'folder-kanban', label: 'Projects', Icon: LuFolderKanban },
  { key: 'atom', label: 'Physics', Icon: LuAtom },
  { key: 'graduation-cap', label: 'Academic', Icon: LuGraduationCap },
];

const ICON_MAP: Record<string, IconType> = {
  // Canonical icon keys
  inbox: LuInbox,
  book: LuBookOpen,
  library: LuLibrary,
  calculator: LuCalculator,
  code: LuCode,
  globe: LuGlobe,
  flask: LuFlaskConical,
  'file-text': LuFileText,
  microscope: LuMicroscope,
  'folder-kanban': LuFolderKanban,
  sigma: LuSigma,
  atom: LuAtom,
  dna: LuDna,
  chart: LuChartBar,
  'graduation-cap': LuGraduationCap,
  folder: LuFolder,
  // Legacy emoji fallbacks for existing encrypted workspaces & backups
  '📥': LuInbox,
  '📘': LuBookOpen,
  '📚': LuLibrary,
  '🧮': LuCalculator,
  '💻': LuCode,
  '🇩🇪': LuGlobe,
  '🧪': LuFlaskConical,
  '📝': LuFileText,
  '🔬': LuMicroscope,
  '🗂️': LuFolderKanban,
  '⚛️': LuAtom,
  '📊': LuChartBar,
  '🧬': LuDna,
  '∑': LuSigma,
};

interface SectionIconProps {
  icon?: string | null;
  className?: string;
  style?: React.CSSProperties;
}

export const SectionIcon: React.FC<SectionIconProps> = ({
  icon,
  className = 'h-3.5 w-3.5 shrink-0',
  style,
}) => {
  const IconComponent = (icon && ICON_MAP[icon]) || LuFolder;
  return <IconComponent className={className} style={style} aria-hidden="true" />;
};
