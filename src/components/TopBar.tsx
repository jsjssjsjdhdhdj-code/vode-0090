import React from 'react';
import {
  Clapperboard,
  Download,
  FileWarning,
  FileText,
  Settings,
  Check,
  Loader2,
  Wrench,
} from 'lucide-react';
import { ThemeId } from '../types/studio';

interface TopBarProps {
  version: string;
  currentProjectName?: string;
  saveState: 'idle' | 'saving' | 'saved' | 'error';
  theme: ThemeId;
  missingRequiredToolsCount: number;
  onChangeTheme: (theme: ThemeId) => void;
  onGoHome: () => void;
  onOpenUpdates: () => void;
  onOpenIssueReport: () => void;
  onOpenLogs: () => void;
  onOpenSettings: (initialTab?: 'general' | 'tools') => void;
}

const THEMES: Array<{ id: ThemeId; label: string }> = [
  { id: 'blue-night', label: 'ليل أزرق' },
  { id: 'calm-forest', label: 'غابة هادئة' },
  { id: 'day', label: 'نهار' },
];

export const TopBar: React.FC<TopBarProps> = ({
  version,
  currentProjectName,
  saveState,
  theme,
  missingRequiredToolsCount,
  onChangeTheme,
  onGoHome,
  onOpenUpdates,
  onOpenIssueReport,
  onOpenLogs,
  onOpenSettings,
}) => {
  return (
    <header
      className="sticky top-0 z-30 border-b px-4 lg:px-6 h-14 flex items-center justify-between gap-4"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Right side (RTL start): Brand + Version + Project/Save state */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={onGoHome}
          aria-label="العودة إلى قائمة المشاريع"
          className="flex items-center gap-2 rounded-lg py-1 px-1 transition-colors hover:opacity-90 min-w-0 overflow-hidden"
        >
          <span
            className="w-8 h-8 rounded-lg flex items-center justify-center border shrink-0"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--border-strong)',
              color: 'var(--accent-primary)',
            }}
          >
            <Clapperboard className="w-4 h-4" />
          </span>
          <span className="font-bold text-sm lg:text-base whitespace-nowrap truncate">
            فيديو شو ستوديو
            {!currentProjectName && (
              <span className="hidden xl:inline font-normal opacity-80"> · VideoShow Studio</span>
            )}
          </span>
        </button>

        <span
          className="hidden sm:inline-block font-mono-code text-xs px-2 py-0.5 rounded-md border shrink-0"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          v{version}
        </span>

        {currentProjectName && (
          <div className="hidden lg:flex items-center gap-2.5 min-w-0 pr-2 border-r" style={{ borderColor: 'var(--border-subtle)' }}>
            <span className="text-sm font-semibold truncate max-w-[180px]">
              {currentProjectName}
            </span>
            {saveState === 'saving' && (
              <span
                className="flex items-center gap-1 text-xs whitespace-nowrap"
                style={{ color: 'var(--text-muted)' }}
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                جارٍ الحفظ
              </span>
            )}
            {saveState === 'saved' && (
              <span
                className="flex items-center gap-1 text-xs font-medium whitespace-nowrap"
                style={{ color: 'var(--success-text)' }}
              >
                <Check className="w-3.5 h-3.5" />
                تم الحفظ
              </span>
            )}
            {saveState === 'error' && (
              <span
                className="text-xs font-medium whitespace-nowrap"
                style={{ color: 'var(--danger-text)' }}
              >
                فشل الحفظ
              </span>
            )}
          </div>
        )}
      </div>

      {/* Center: Theme switcher */}
      <div
        role="group"
        aria-label="تبديل السمة اللونية"
        className="hidden md:flex items-center gap-1 p-1 rounded-lg border shrink-0"
        style={{
          backgroundColor: 'var(--bg-input)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {THEMES.map((t) => {
          const active = theme === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeTheme(t.id)}
              aria-pressed={active}
              className="px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors"
              style={
                active
                  ? {
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-contrast)',
                    }
                  : {
                      color: 'var(--text-muted)',
                    }
              }
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Left side (RTL end): Utility buttons */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {missingRequiredToolsCount > 0 && (
          <button
            type="button"
            onClick={() => onOpenSettings('tools')}
            aria-label={`أدوات ناقصة (${missingRequiredToolsCount})`}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap"
            style={{
              backgroundColor: 'var(--warn-bg)',
              borderColor: 'var(--warn-border)',
              color: 'var(--warn-text)',
            }}
          >
            <Wrench className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">أدوات ناقصة ({missingRequiredToolsCount})</span>
            <span className="sm:hidden tabular-nums">{missingRequiredToolsCount}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenUpdates}
          aria-label="التحديثات"
          className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap transition-colors hover:opacity-90"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden md:inline">التحديثات</span>
        </button>

        <button
          type="button"
          onClick={onOpenIssueReport}
          aria-label="تقرير المشكلة"
          className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap transition-colors hover:opacity-90"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <FileWarning className="w-3.5 h-3.5" />
          <span className="hidden md:inline">تقرير المشكلة</span>
        </button>

        <button
          type="button"
          onClick={onOpenLogs}
          aria-label="السجل"
          className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap transition-colors hover:opacity-90"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <FileText className="w-3.5 h-3.5" />
          <span className="hidden md:inline">السجل</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenSettings('general')}
          aria-label="الإعدادات"
          className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap transition-colors hover:opacity-90"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <Settings className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">الإعدادات</span>
        </button>
      </div>
    </header>
  );
};
