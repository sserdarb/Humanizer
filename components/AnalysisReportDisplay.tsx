
import React, { useState, useRef } from 'react';
import { AnalysisReport, AnalysisReportTranslations, DetailedScore } from '../types';
import Spinner from './Spinner';

declare const jspdf: any;
declare const html2canvas: any;

interface AnalysisReportDisplayProps {
  report: AnalysisReport;
  t: AnalysisReportTranslations;
  onGenerateImage: (segmentIndex: number) => void;
  onRegenerateParagraph: (segmentIndex: number) => void;
}

const ScoreDisplay: React.FC<{ score: number; rationale: string; label: string }> = ({ score, rationale, label }) => {
  const scoreColor = score < 4 ? 'bg-red-500' : score < 7 ? 'bg-yellow-500' : 'bg-green-500';
  const scoreWidth = `${score * 10}%`;

  return (
    <div>
      <div className="flex justify-between items-center mb-1">
        <span className="text-sm font-medium text-slate-600">{label}</span>
        <span className="text-sm font-bold text-slate-800">{score}/10</span>
      </div>
      <div className="w-full bg-slate-200 rounded-full h-2.5">
        <div className={`${scoreColor} h-2.5 rounded-full`} style={{ width: scoreWidth }}></div>
      </div>
      <p className="text-xs text-slate-500 mt-1.5 italic">"{rationale}"</p>
    </div>
  );
};


const AnalysisReportDisplay: React.FC<AnalysisReportDisplayProps> = ({ report, t, onGenerateImage, onRegenerateParagraph }) => {
  const [isCopied, setIsCopied] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  const createMarkup = (htmlString: string) => {
    return { __html: htmlString };
  };

  const handleCopyAnalysis = () => {
    const parts: string[] = [];
    parts.push(t.title);
    parts.push('='.repeat(t.title.length));
    
    parts.push(`\n${t.overallFeedback}:`);
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = report.overallFeedback;
    parts.push(tempDiv.textContent || tempDiv.innerText || "");

    if (report.readability) {
      parts.push(`\n\n${t.readabilityAnalysis.title}:`);
      parts.push(`- Score: ${report.readability.score}`);
      tempDiv.innerHTML = report.readability.suggestion;
      parts.push(`- ${t.readabilityAnalysis.suggestionLabel} ${tempDiv.textContent || tempDiv.innerText || ""}`);
    }

    parts.push('\n\n' + '='.repeat(t.breakdown.length));
    parts.push(`${t.breakdown}`);
    parts.push('='.repeat(t.breakdown.length));

    report.segments.forEach((segment, index) => {
      parts.push(`\n\n--- Paragraph ${index + 1} (${t.aiConfidence}: ${segment.aiGeneratedConfidence}%) ---`);
      tempDiv.innerHTML = segment.originalParagraph;
      parts.push(tempDiv.textContent || tempDiv.innerText || "");
      tempDiv.innerHTML = segment.analysis;
      parts.push(`\n${t.analysisLabel} ${tempDiv.textContent || tempDiv.innerText || ""}`);
      if(segment.scores){
        parts.push(`\n${t.detailedScoresTitle}:`);
        parts.push(`- ${t.syntacticVariety}: ${segment.scores.syntacticVariety.score}/10 (${segment.scores.syntacticVariety.rationale})`);
        parts.push(`- ${t.lexicalRichness}: ${segment.scores.lexicalRichness.score}/10 (${segment.scores.lexicalRichness.rationale})`);
        parts.push(`- ${t.idiomaticExpression}: ${segment.scores.idiomaticExpression.score}/10 (${segment.scores.idiomaticExpression.rationale})`);
        parts.push(`- ${t.nuance}: ${segment.scores.nuance.score}/10 (${segment.scores.nuance.rationale})`);
      }
    });

    const textToCopy = parts.join('\n');

    navigator.clipboard.writeText(textToCopy).then(() => {
      setIsCopied(true);
      setTimeout(() => {
        setIsCopied(false);
      }, 2000);
    }).catch(err => {
      console.error('Failed to copy analysis text: ', err);
    });
  };
  
  const handleGeneratePdf = async () => {
    if (!reportRef.current) return;
    setIsGeneratingPdf(true);
    try {
      const { jsPDF } = jspdf;
      const canvas = await html2canvas(reportRef.current, {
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
      
      pdf.save('analysis-report.pdf');
    } catch (error) {
      console.error("Error generating PDF:", error);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  return (
    <div className="bg-white p-6 rounded-2xl shadow-lg border border-slate-200" ref={reportRef}>
      <div className="flex justify-between items-center mb-4 border-b-2 border-slate-200 pb-3">
        <h2 className="text-2xl font-bold text-slate-800">{t.title}</h2>
        <div className="flex items-center gap-2">
            <button
              onClick={handleGeneratePdf}
              disabled={isGeneratingPdf}
              className="px-4 py-2 text-sm font-semibold rounded-md transition-colors bg-blue-100 text-blue-700 hover:bg-blue-200 disabled:opacity-50 flex items-center justify-center min-w-[140px]"
            >
              {isGeneratingPdf ? <Spinner dark /> : t.shareToPdf}
            </button>
            <button
              onClick={handleCopyAnalysis}
              className={`px-4 py-2 text-sm font-semibold rounded-md transition-colors w-36 text-center ${
                isCopied
                  ? 'bg-green-100 text-green-700'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {isCopied ? t.copied : t.copyAnalysis}
            </button>
        </div>
      </div>
      
      {report.readability && (
        <div className="mb-6 p-4 bg-slate-50 rounded-lg border border-slate-200">
            <h3 className="text-lg font-semibold text-slate-600 mb-2">{t.readabilityAnalysis.title}</h3>
            <div className="flex items-center gap-4">
                <span className="px-3 py-1 text-sm font-semibold text-indigo-800 bg-indigo-100 rounded-full">{report.readability.score}</span>
                <div className="text-slate-700 leading-relaxed flex-1">
                    <span className="font-semibold">{t.readabilityAnalysis.suggestionLabel}</span> <span dangerouslySetInnerHTML={createMarkup(report.readability.suggestion)}></span>
                </div>
            </div>
        </div>
      )}

      <div className="mb-6">
        <h3 className="text-lg font-semibold text-slate-600 mb-2">{t.overallFeedback}</h3>
        <div className="text-slate-700 leading-relaxed" dangerouslySetInnerHTML={createMarkup(report.overallFeedback)} />
      </div>

      <div>
        <h3 className="text-lg font-semibold text-slate-600 mb-3">{t.breakdown}</h3>
        <div className="space-y-6">
          {report.segments.map((segment, index) => {
             const confidence = segment.aiGeneratedConfidence;
             let confidenceColor = 'text-green-600';
             if (confidence >= 40 && confidence < 70) {
               confidenceColor = 'text-orange-500';
             } else if (confidence >= 70) {
               confidenceColor = 'text-red-600';
             }
             const isActionInProgress = segment.isGeneratingImage || segment.isRegenerating;

            return (
              <div 
                key={index} 
                className={`p-4 rounded-lg transition-colors ${
                  segment.isAiGenerated 
                  ? 'bg-yellow-50 border-l-4 border-yellow-400' 
                  : 'border border-slate-200'
                }`}
              >
                <p 
                  className="text-slate-800 leading-relaxed mb-3 whitespace-pre-wrap"
                  dangerouslySetInnerHTML={createMarkup(segment.originalParagraph)}
                />
                
                {segment.image && (
                  <div className="mt-4">
                    <img src={segment.image} alt="Generated visual for the paragraph" className="rounded-lg shadow-md w-full" />
                  </div>
                )}
                
                <div className="mt-3 p-3 bg-sky-50 border-l-4 border-sky-400 rounded-r-md">
                  <div className="flex justify-between items-start mb-2">
                    <span className="font-semibold text-sky-800 pt-1">{t.analysisLabel}</span>
                    <div className="text-right flex-shrink-0 ml-4">
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">{t.aiConfidence}</span>
                      <p className={`text-2xl font-bold ${confidenceColor}`}>{confidence}%</p>
                    </div>
                  </div>
                  <div className="text-sky-800 text-sm leading-relaxed" dangerouslySetInnerHTML={createMarkup(segment.analysis)}/>
                </div>
                {segment.scores && (
                  <div className="mt-4 p-4 bg-white border border-slate-200 rounded-lg">
                    <h4 className="text-md font-semibold text-slate-700 mb-3">{t.detailedScoresTitle}</h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                      <ScoreDisplay score={segment.scores.syntacticVariety.score} rationale={segment.scores.syntacticVariety.rationale} label={t.syntacticVariety} />
                      <ScoreDisplay score={segment.scores.lexicalRichness.score} rationale={segment.scores.lexicalRichness.rationale} label={t.lexicalRichness} />
                      <ScoreDisplay score={segment.scores.idiomaticExpression.score} rationale={segment.scores.idiomaticExpression.rationale} label={t.idiomaticExpression} />
                      <ScoreDisplay score={segment.scores.nuance.score} rationale={segment.scores.nuance.rationale} label={t.nuance} />
                    </div>
                  </div>
                )}
                <div className="mt-4 pt-4 border-t border-slate-200 flex justify-end gap-3">
                    <button
                        onClick={() => onRegenerateParagraph(index)}
                        disabled={isActionInProgress}
                        className="flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors disabled:opacity-50"
                    >
                        {segment.isRegenerating ? (
                            <>
                                <Spinner />
                                <span>{t.regeneratingParagraph}</span>
                            </>
                        ) : (
                            <>
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" d="M5 2a1 1 0 011 1v1h1a1 1 0 010 2H6v1a1 1 0 01-2 0V6H3a1 1 0 010-2h1V3a1 1 0 011-1zm6 2a1 1 0 011 1v1h1a1 1 0 010 2h-1v1a1 1 0 01-2 0V8h-1a1 1 0 010-2h1V5a1 1 0 011-1zm6 6a1 1 0 011 1v1h1a1 1 0 010 2h-1v1a1 1 0 01-2 0v-1h-1a1 1 0 010-2h1v-1a1 1 0 011-1zM6 14a1 1 0 011 1v1h1a1 1 0 010 2H7v1a1 1 0 01-2 0v-1H4a1 1 0 010-2h1v-1a1 1 0 011-1z" clipRule="evenodd" />
                                </svg>
                                <span>{t.regenerateParagraph}</span>
                            </>
                        )}
                    </button>
                    {!segment.image && (
                        <button
                            onClick={() => onGenerateImage(index)}
                            disabled={isActionInProgress}
                            className="flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold bg-slate-600 text-white rounded-md hover:bg-slate-700 transition-colors disabled:opacity-50"
                        >
                            {segment.isGeneratingImage ? (
                                <>
                                    <Spinner />
                                    <span>{t.generatingImage}</span>
                                </>
                            ) : (
                                <>
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                        <path fillRule="evenodd" d="M4 3a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V5a2 2 0 00-2-2H4zm12 12H4l4-8 3 6 2-4 3 6z" clipRule="evenodd" />
                                    </svg>
                                    <span>{t.generateImage}</span>
                                </>
                            )}
                        </button>
                    )}
                </div>
              </div>
            );
        })}
        </div>
      </div>
    </div>
  );
};

export default AnalysisReportDisplay;
