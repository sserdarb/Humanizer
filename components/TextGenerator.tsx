import React, { useState } from 'react';
import { TextGeneratorTranslations } from '../types';
import Spinner from './Spinner';

interface TextGeneratorProps {
  isOpen: boolean;
  onClose: () => void;
  onGenerate: (text: string) => void;
  getQuestions: (topic: string, language: 'tr' | 'en') => Promise<string[]>;
  generateText: (topic: string, qaPairs: { question: string, answer: string }[], language: 'tr' | 'en') => Promise<string>;
  language: 'tr' | 'en';
  t: TextGeneratorTranslations;
}

const TextGenerator: React.FC<TextGeneratorProps> = ({ isOpen, onClose, onGenerate, getQuestions, generateText, language, t }) => {
  const [step, setStep] = useState<number>(1);
  const [topic, setTopic] = useState<string>('');
  const [questions, setQuestions] = useState<string[]>([]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const resetState = () => {
    setStep(1);
    setTopic('');
    setQuestions([]);
    setAnswers([]);
    setIsLoading(false);
    setError('');
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleGetQuestions = async () => {
    if (!topic.trim()) {
      setError(t.errorTopic);
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      const fetchedQuestions = await getQuestions(topic, language);
      setQuestions(fetchedQuestions);
      setAnswers(new Array(fetchedQuestions.length).fill(''));
      setStep(2);
    } catch (err) {
      setError(t.error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAnswerChange = (index: number, value: string) => {
    const newAnswers = [...answers];
    newAnswers[index] = value;
    setAnswers(newAnswers);
  };

  const handleGenerateText = async () => {
    setIsLoading(true);
    setError('');
    try {
      const qaPairs = questions.map((q, i) => ({ question: q, answer: answers[i] }));
      const generatedText = await generateText(topic, qaPairs, language);
      onGenerate(generatedText);
      handleClose();
    } catch (err) {
      setError(t.error);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center p-4" onClick={handleClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center p-5 border-b border-slate-200">
          <h2 className="text-xl font-bold text-slate-800">{t.title}</h2>
          <button onClick={handleClose} className="text-slate-500 hover:text-slate-800 transition-colors" aria-label={t.close}>
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-6">
          {error && <p className="text-red-600 bg-red-100 p-3 rounded-md text-center">{error}</p>}
          
          {step === 1 && (
            <div>
              <label htmlFor="topic-input" className="block text-lg font-semibold text-slate-700 mb-3">{t.step1Title}</label>
              <textarea
                id="topic-input"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder={t.step1Placeholder}
                className="w-full h-28 p-3 bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                disabled={isLoading}
              />
            </div>
          )}

          {step === 2 && (
            <div>
              <h3 className="text-lg font-semibold text-slate-700 mb-4">{t.step2Title}</h3>
              <div className="space-y-4">
                {questions.map((q, index) => (
                  <div key={index}>
                    <label className="block text-md font-medium text-slate-600 mb-2">{q}</label>
                    <textarea
                      value={answers[index]}
                      onChange={(e) => handleAnswerChange(index, e.target.value)}
                      className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                      rows={2}
                      disabled={isLoading}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="p-5 border-t border-slate-200 bg-slate-50 rounded-b-2xl flex justify-end">
          {step === 1 && (
            <button
              onClick={handleGetQuestions}
              disabled={isLoading}
              className="px-6 py-2.5 bg-indigo-600 text-white font-semibold rounded-lg shadow-md hover:bg-indigo-700 disabled:opacity-50 flex items-center justify-center min-w-[120px]"
            >
              {isLoading ? <Spinner /> : t.next}
            </button>
          )}
          {step === 2 && (
            <button
              onClick={handleGenerateText}
              disabled={isLoading}
              className="px-6 py-2.5 bg-indigo-600 text-white font-semibold rounded-lg shadow-md hover:bg-indigo-700 disabled:opacity-50 flex items-center justify-center min-w-[160px]"
            >
              {isLoading ? <><Spinner /> <span className="ml-2">{t.generating}</span></> : t.generate}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default TextGenerator;
