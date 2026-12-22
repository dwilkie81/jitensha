import React from 'react';
import type { JlptQuestion, PendingQuizGesture } from '../types/game';

interface QuizOverlayProps {
  question: JlptQuestion;
  pendingGesture: PendingQuizGesture | null;
  selectedResult: {
    chosenIndex: number;
    isCorrect: boolean;
  } | null;
  onSelectChoice: (index: 0 | 1 | 2 | 3) => void;
}

const CHOICE_META = [
  { label: 'A', gesture: '▲ 1× Up' },
  { label: 'B', gesture: '▲▲ 2× Up' },
  { label: 'C', gesture: '▼ 1× Down' },
  { label: 'D', gesture: '▼▼ 2× Down' },
] as const;

export const QuizOverlay: React.FC<QuizOverlayProps> = ({
  question,
  pendingGesture,
  selectedResult,
  onSelectChoice,
}) => {
  const pendingIndex =
    pendingGesture === null
      ? null
      : pendingGesture.direction === 'up'
      ? pendingGesture.count === 1
        ? 0
        : 1
      : pendingGesture.count === 1
      ? 2
      : 3;

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-xs">
      <div className="w-full max-w-2xl bg-slate-900/95 border border-slate-700 rounded-2xl shadow-2xl p-5 text-slate-100">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40">
              JLPT N3 · {question.category}
            </span>
          </div>
          <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
            Virtual Shifting Paused · Use Zwift Click
          </span>
        </div>

        {/* Question */}
        <p className="text-sm text-slate-300 mb-1">{question.prompt}</p>
        {question.sentenceJp && (
          <div className="bg-slate-800/80 border border-slate-700 rounded-xl px-4 py-3 mb-4">
            <p className="text-xl font-bold tracking-wide text-white leading-relaxed">
              {question.sentenceJp}
            </p>
          </div>
        )}

        {/* 4 Answer Choices */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {question.choices.map((choice, idx) => {
            const meta = CHOICE_META[idx];
            const isPending = pendingIndex === idx && !selectedResult;
            const isChosen = selectedResult?.chosenIndex === idx;
            const isCorrectChoice = idx === question.correctIndex;

            let cardStyle =
              'bg-slate-800/90 border-slate-700 hover:border-sky-400/70 hover:bg-slate-800';
            if (selectedResult) {
              if (isCorrectChoice) {
                cardStyle = 'bg-emerald-500/20 border-emerald-400 text-emerald-100';
              } else if (isChosen && !selectedResult.isCorrect) {
                cardStyle = 'bg-rose-500/20 border-rose-400 text-rose-100';
              } else {
                cardStyle = 'bg-slate-800/40 border-slate-800 opacity-60';
              }
            } else if (isPending) {
              cardStyle = 'bg-sky-500/25 border-sky-400 ring-2 ring-sky-400/50';
            }

            return (
              <button
                key={meta.label}
                type="button"
                disabled={Boolean(selectedResult)}
                onClick={() => onSelectChoice(idx as 0 | 1 | 2 | 3)}
                className={`text-left rounded-xl border p-3 transition-all cursor-pointer disabled:cursor-default ${cardStyle}`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-slate-950/60 text-slate-300">
                    {meta.label}
                  </span>
                  <span className="text-xs font-mono text-sky-300">{meta.gesture}</span>
                </div>
                <div className="text-base font-semibold text-white">{choice}</div>
              </button>
            );
          })}
        </div>

        {/* Pending gesture helper or Result feedback */}
        {!selectedResult && pendingGesture && (
          <div className="mt-3 text-center text-xs text-sky-300 animate-pulse">
            {pendingGesture.direction === 'up'
              ? '▲ Up ×1 detected — click ▲ again for B, or wait to confirm A...'
              : '▼ Down ×1 detected — click ▼ again for D, or wait to confirm C...'}
          </div>
        )}

        {selectedResult && (
          <div
            className={`mt-4 rounded-xl p-3 border ${
              selectedResult.isCorrect
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
            }`}
          >
            <div className="font-bold text-sm mb-1">
              {selectedResult.isCorrect
                ? '正解！ Correct — Smooth sailing on the main route!'
                : '不正解… Wrong! Off-Road Detour triggered — resistance spike ahead!'}
            </div>
            {question.readingHint && (
              <div className="text-xs text-slate-300">Reading: {question.readingHint}</div>
            )}
            <div className="text-xs text-slate-300">Meaning: {question.englishMeaning}</div>
            <div className="text-xs text-slate-200 mt-1">{question.explanation}</div>
          </div>
        )}
      </div>
    </div>
  );
};
