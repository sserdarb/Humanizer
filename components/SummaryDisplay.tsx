
import React, { useState } from 'react';
import { SummaryTranslations } from '../types';

interface SummaryDisplayProps {
  summary: string;
  t: SummaryTranslations;
}

const SummaryDisplay: React.FC<SummaryDisplayProps> = ({ summary, t }) => {
  const [isCopied, setIsCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(summary).then(() => {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    });
  };

  return (
    <div className="bg-white p-6 rounded-2xl shadow-lg border border-slate-200">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-bold text-slate-800">{t.title}</h2>
        <button
          onClick={handleCopy}
          className={`px-4 py-2 text-sm font-semibold rounded-md transition-colors w-36 text-center ${
            isCopied
              ? 'bg-green-100 text-green-700'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          {isCopied ? t.copied : t.copySummary}
        </button>
      </div>
      <div className="p-4 bg-slate-50 rounded-lg text-slate-700 leading-relaxed whitespace-pre-wrap">
        {summary}
      </div>
    </div>
  );
};

export default SummaryDisplay;
