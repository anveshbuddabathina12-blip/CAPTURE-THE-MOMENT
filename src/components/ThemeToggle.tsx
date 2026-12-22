import { Moon, Sun } from 'lucide-react';

export type ThemeMode = 'light' | 'dark';

interface ThemeToggleProps {
  theme: ThemeMode;
  onChange: (theme: ThemeMode) => void;
  compact?: boolean;
}

export function ThemeToggle({ theme, onChange, compact = false }: ThemeToggleProps) {
  return (
    <div
      role="group"
      aria-label="Theme preference"
      className="inline-flex items-center gap-0.5 p-1 bg-[#F7F7F8] dark:bg-[#1C1C21] border border-[#E4E4E7] dark:border-[#27272A] rounded-lg"
    >
      <button
        type="button"
        aria-pressed={theme === 'light'}
        onClick={() => onChange('light')}
        className={`inline-flex items-center gap-1.5 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
          compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
        } ${
          theme === 'light'
            ? 'bg-white text-[#0D0D0F] shadow-xs'
            : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white'
        }`}
      >
        <Sun className="w-3.5 h-3.5" aria-hidden="true" />
        Light
      </button>
      <button
        type="button"
        aria-pressed={theme === 'dark'}
        onClick={() => onChange('dark')}
        className={`inline-flex items-center gap-1.5 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
          compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
        } ${
          theme === 'dark'
            ? 'bg-[#0D0D0F] dark:bg-[#2E2E35] text-white shadow-xs'
            : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#0D0D0F] dark:hover:text-white'
        }`}
      >
        <Moon className="w-3.5 h-3.5" aria-hidden="true" />
        Dark
      </button>
    </div>
  );
}
