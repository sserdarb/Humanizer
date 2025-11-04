
import React from 'react';
import { Session, SessionManagerTranslations } from '../types';

interface SessionManagerProps {
  sessions: Session[];
  onLoad: (session: Session) => void;
  onDelete: (sessionId: number) => void;
  onClose: () => void;
  t: SessionManagerTranslations;
}

const SessionManager: React.FC<SessionManagerProps> = ({ sessions, onLoad, onDelete, onClose, t }) => {
  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center p-5 border-b border-slate-200">
          <h2 className="text-xl font-bold text-slate-800">{t.title}</h2>
          <button
            onClick={onClose}
            className="text-slate-500 hover:text-slate-800 transition-colors"
            aria-label={t.close}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="overflow-y-auto p-5">
          {sessions.length === 0 ? (
            <p className="text-center text-slate-500 py-8">{t.noSessions}</p>
          ) : (
            <ul className="space-y-3">
              {sessions.map((session) => (
                <li
                  key={session.id}
                  className="p-4 border border-slate-200 rounded-lg flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3"
                >
                  <div className="flex-grow">
                    <p className="font-semibold text-slate-700 truncate">
                      {session.inputText.substring(0, 80)}{session.inputText.length > 80 ? '...' : ''}
                    </p>
                    <p className="text-sm text-slate-500 mt-1">
                      {t.savedOn} {new Date(session.id).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0 self-end sm:self-center">
                    <button
                      onClick={() => onLoad(session)}
                      className="px-3 py-1.5 text-sm font-semibold bg-indigo-100 text-indigo-700 rounded-md hover:bg-indigo-200 transition-colors"
                    >
                      {t.load}
                    </button>
                    <button
                      onClick={() => onDelete(session.id)}
                      className="px-3 py-1.5 text-sm font-semibold bg-red-100 text-red-700 rounded-md hover:bg-red-200 transition-colors"
                    >
                      {t.delete}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};

export default SessionManager;
