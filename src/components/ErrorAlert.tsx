import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { StructuredAppError } from '../types/studio';

interface ErrorAlertProps {
  error: StructuredAppError;
  onDismiss?: () => void;
}

export const ErrorAlert: React.FC<ErrorAlertProps> = ({ error, onDismiss }) => {
  return (
    <div
      role="alert"
      className="rounded-xl p-4 border text-sm"
      style={{
        backgroundColor: 'var(--danger-bg)',
        borderColor: 'var(--danger-border)',
        color: 'var(--text-primary)',
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <AlertTriangle
            className="w-5 h-5 shrink-0 mt-0.5"
            style={{ color: 'var(--danger-text)' }}
          />
          <div className="space-y-1">
            <p className="font-bold" style={{ color: 'var(--danger-text)' }}>
              ما حدث: {error.error}
            </p>
            <p style={{ color: 'var(--text-secondary)' }}>
              <span className="font-semibold">السبب: </span>
              {error.reason}
            </p>
            <p style={{ color: 'var(--text-primary)' }}>
              <span className="font-semibold">الحل المقترح: </span>
              {error.fix}
            </p>
          </div>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="إغلاق رسالة الخطأ"
            className="p-1 rounded-lg opacity-80 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
