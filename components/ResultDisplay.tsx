
import React, { useRef, useState } from 'react';
import { diffWords } from 'diff';
import { ShareTranslations } from '../types';
import Spinner from './Spinner';

declare const jspdf: any;
declare const html2canvas: any;
declare const ClipboardItem: any;


interface ResultDisplayProps {
  originalText: string;
  newText: string;
  onShare: () => void;
  t: {
    originalText: string;
    humanizedText: string;
    comparisonTitle: string;
    share: ShareTranslations;
  };
}

const ResultDisplay: React.FC<ResultDisplayProps> = ({ originalText, newText, onShare, t }) => {
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [isCopiedForDocs, setIsCopiedForDocs] = useState(false);
  const displayRef = useRef<HTMLDivElement>(null);

  const changes = diffWords(originalText, newText);

  const createMarkup = (htmlContent: string) => {
    return { __html: htmlContent };
  };

  const originalHtml = changes.map((part, index) => {
    if (part.added) {
      return '';
    }
    const style = part.removed ? 'bg-red-200 text-red-900 px-1 rounded' : '';
    return `<span key=${index} class="${style}">${part.value.replace(/\n/g, '<br />')}</span>`;
  }).join('');

  const newHtml = changes.map((part, index) => {
    if (part.removed) {
      return '';
    }
    const style = part.added ? 'bg-green-200 text-green-900 px-1 rounded' : '';
    return `<span key=${index} class="${style}">${part.value.replace(/\n/g, '<br />')}</span>`;
  }).join('');
  
  const handleGeneratePdf = async () => {
    if (!displayRef.current) return;
    setIsGeneratingPdf(true);
    try {
        const { jsPDF } = jspdf;
        const canvas = await html2canvas(displayRef.current, { 
            scale: 2, // Higher scale for better quality
            useCORS: true,
        });
        const imgData = canvas.toDataURL('image/png');
        
        const pdf = new jsPDF('p', 'mm', 'a4');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        
        const imgProps = pdf.getImageProperties(imgData);
        const imgHeight = (imgProps.height * pdfWidth) / imgProps.width;
        
        let heightLeft = imgHeight;
        let position = 0;

        pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
        heightLeft -= pdfHeight;

        while (heightLeft >= 0) {
            position = heightLeft - imgHeight;
            pdf.addPage();
            pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
            heightLeft -= pdfHeight;
        }
        
        pdf.save('text-comparison.pdf');
    } catch (error) {
        console.error("Error generating PDF:", error);
    } finally {
        setIsGeneratingPdf(false);
    }
  };

  const handleShareToGoogleDocs = async () => {
    // Convert plain text with newlines to simple HTML with <p> tags to preserve structure
    const htmlString = newText
      .split('\n')
      .filter(p => p.trim() !== '')
      .map(p => `<p>${p.trim()}</p>`)
      .join('');
      
    try {
      const blob = new Blob([htmlString], { type: 'text/html' });
      const plainTextBlob = new Blob([newText], { type: 'text/plain' });
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': blob,
          'text/plain': plainTextBlob,
        })
      ]);

      setIsCopiedForDocs(true);
      setTimeout(() => setIsCopiedForDocs(false), 3000);

      window.open('https://docs.google.com/document/create', '_blank', 'noopener,noreferrer');
    } catch (err) {
      console.error('Failed to copy rich text to clipboard:', err);
      // Fallback to plain text for browsers that don't support ClipboardItem with blobs
      navigator.clipboard.writeText(newText).then(() => {
        setIsCopiedForDocs(true);
        setTimeout(() => setIsCopiedForDocs(false), 3000);
        window.open('https://docs.google.com/document/create', '_blank', 'noopener,noreferrer');
      }).catch(copyErr => {
          console.error('Fallback to plain text copy failed:', copyErr);
      });
    }
  };


  return (
    <div className="bg-white p-6 rounded-2xl shadow-lg border border-slate-200">
      <div className="flex justify-between items-center mb-4" ref={displayRef}>
          <h2 className="text-2xl font-bold text-slate-800 text-center flex-grow">{t.comparisonTitle}</h2>
          <div className="flex items-center gap-2">
            <button
                onClick={handleGeneratePdf}
                disabled={isGeneratingPdf}
                className="flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold bg-blue-100 text-blue-700 rounded-md hover:bg-blue-200 transition-colors disabled:opacity-50 min-w-[140px]"
            >
                {isGeneratingPdf ? <Spinner dark /> : t.share.shareToPdf}
            </button>
            <button
                onClick={handleShareToGoogleDocs}
                disabled={isCopiedForDocs}
                className="flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold bg-yellow-100 text-yellow-800 rounded-md hover:bg-yellow-200 transition-colors disabled:opacity-50 min-w-[200px]"
            >
                 <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M4 4a2 2 0 012-2h8a2 2 0 012 2v12a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 0v12h8V4H6zm2 4a1 1 0 011-1h4a1 1 0 110 2H9a1 1 0 01-1-1zm1 3a1 1 0 100 2h4a1 1 0 100-2H9z" clipRule="evenodd" />
                </svg>
                {isCopiedForDocs ? t.share.copiedToDocs : t.share.shareToGoogleDocs}
            </button>
            <button
              onClick={onShare}
              className="flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-green-100 text-green-700 rounded-md hover:bg-green-200 transition-colors"
              >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path d="M15 8a3 3 0 10-2.977-2.63l-4.94 2.47a3 3 0 100 4.319l4.94 2.47a3 3 0 10.895-1.789l-4.94-2.47a3.027 3.027 0 000-.74l4.94-2.47C13.456 7.68 14.19 8 15 8z" />
              </svg>
              {t.share.shareResult}
            </button>
          </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-4">
        <div>
          <h3 className="text-lg font-semibold text-slate-500 mb-2 border-b-2 border-slate-200 pb-2">{t.originalText}</h3>
          <div 
            className="p-4 bg-slate-50 rounded-lg text-slate-700 leading-relaxed whitespace-pre-wrap h-full mt-2 text-left"
            dangerouslySetInnerHTML={createMarkup(originalHtml)}
           />
        </div>
        <div>
          <h3 className="text-lg font-semibold text-indigo-600 mb-2 border-b-2 border-indigo-200 pb-2">{t.humanizedText}</h3>
          <div 
            className="p-4 bg-slate-50 rounded-lg text-slate-700 leading-relaxed whitespace-pre-wrap h-full mt-2 text-left"
            dangerouslySetInnerHTML={createMarkup(newHtml)}
          />
        </div>
      </div>
    </div>
  );
};

export default ResultDisplay;