import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Quiz, QuizQuestion, QuizAttempt, User } from '../../types.ts';
import { api } from '../../services/api.ts';
import { realtimeNotifications } from '../../services/realtime.ts';
import { 
  HelpCircle, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Award, 
  Calendar, 
  ArrowRight, 
  ArrowLeft, 
  Send,
  RotateCcw,
  Link2,
  ExternalLink,
  Lock,
  X,
  ZoomIn
} from 'lucide-react';

interface AssignedQuizzesTabProps {
  user: User;
  initialQuizId?: string | null;
  onClearInitialQuiz?: () => void;
  onQuizUpdated?: () => void;
}

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const AssignedQuizzesTab: React.FC<AssignedQuizzesTabProps> = ({
  user,
  initialQuizId,
  onClearInitialQuiz,
  onQuizUpdated
}) => {
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Active quiz session state
  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [quizAttemptResult, setQuizAttemptResult] = useState<QuizAttempt | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null);

  const autoSubmittedRef = useRef<boolean>(false);
  const handledInitialIdRef = useRef<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const loadQuizzes = useCallback(async () => {
    try {
      setIsLoading(true);
      setErrorMsg(null);
      const res = await api.getQuizzes();
      setQuizzes(res.quizzes || []);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load quizzes.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQuizzes();
  }, [loadQuizzes]);

  useEffect(() => {
    const unsubscribe = realtimeNotifications.subscribe((event) => {
      if (event.type === 'quiz:status') {
        setQuizzes((prev) =>
          prev.map((q) =>
            q.id === event.quizId
              ? {
                  ...q,
                  is_started: event.isStarted,
                  is_ended: event.isEnded ?? false,
                  started_at: event.startedAt ?? q.started_at,
                  ended_at: event.endedAt ?? q.ended_at,
                }
              : q
          )
        );
        setActiveQuiz((curr) => {
          if (!curr || curr.id !== event.quizId) return curr;
          return {
            ...curr,
            is_started: event.isStarted,
            is_ended: event.isEnded ?? false,
            started_at: event.startedAt ?? curr.started_at,
            ended_at: event.endedAt ?? curr.ended_at,
          };
        });
        if (!event.isStarted || event.isEnded) {
          setActiveQuiz((curr) => {
            if (curr && curr.id === event.quizId && !quizAttemptResult) {
              setErrorMsg('This quiz has been ended by your faculty. Access is now closed even if your scheduled time slot is open.');
            }
            return curr;
          });
        }
        loadQuizzes();
      }
    });
    return () => unsubscribe();
  }, [loadQuizzes, quizAttemptResult]);

  const handleStartQuiz = useCallback(async (quiz: Quiz) => {
    try {
      setIsLoading(true);
      setErrorMsg(null);
      autoSubmittedRef.current = false;
      const res = await api.getQuiz(quiz.id);
      setActiveQuiz(res.quiz);
      setQuizQuestions(res.questions || []);
      setCurrentQuestionIndex(0);
      setSelectedAnswers(res.attempt?.answers || {});

      if (res.attempt) {
        setQuizAttemptResult(res.attempt);
        setRemainingSeconds(null);
      } else {
        setQuizAttemptResult(null);
        const durationSec = Math.max(60, (Number(res.quiz?.duration_minutes) || 20) * 60);
        const storageKey = `quiz_timer_${user.usn || 'student'}_${res.quiz.id}`;
        let startedAt = Date.now();
        try {
          const existing = sessionStorage.getItem(storageKey);
          if (existing && Number.isFinite(Number(existing))) {
            startedAt = Number(existing);
          } else {
            sessionStorage.setItem(storageKey, String(startedAt));
          }
        } catch {
          // Ignore storage errors
        }
        const elapsed = Math.floor((Date.now() - startedAt) / 1000);
        setRemainingSeconds(Math.max(0, durationSec - elapsed));
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to open quiz.');
    } finally {
      setIsLoading(false);
    }
  }, [user.usn]);

  // Auto-open quiz requested from Student Dashboard landing section
  useEffect(() => {
    if (!initialQuizId) {
      handledInitialIdRef.current = null;
      return;
    }
    if (handledInitialIdRef.current === initialQuizId) return;
    const match = quizzes.find((q) => q.id === initialQuizId);
    if (match) {
      handledInitialIdRef.current = initialQuizId;
      handleStartQuiz(match).finally(() => {
        onClearInitialQuiz?.();
      });
    }
  }, [initialQuizId, quizzes, handleStartQuiz, onClearInitialQuiz]);

  const handleSubmitQuiz = useCallback(async (isAutoTimeout = false) => {
    if (!activeQuiz) return;
    if (isSubmitting) return;
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await api.submitQuiz(activeQuiz.id, selectedAnswers);
      if (res.attempt) {
        setQuizAttemptResult(res.attempt);
      }
      if (Array.isArray(res.questions) && res.questions.length > 0) {
        setQuizQuestions(res.questions);
      }
      setRemainingSeconds(null);
      try {
        sessionStorage.removeItem(`quiz_timer_${user.usn || 'student'}_${activeQuiz.id}`);
      } catch {
        // Ignore storage errors
      }
      await loadQuizzes();
      onQuizUpdated?.();
      if (isAutoTimeout) {
        setErrorMsg('Quiz time limit expired. Your answers were automatically submitted.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to submit quiz.');
    } finally {
      setIsSubmitting(false);
    }
  }, [activeQuiz, isSubmitting, selectedAnswers, user.usn, loadQuizzes, onQuizUpdated]);

  // Live countdown timer while taking an unsubmitted quiz
  useEffect(() => {
    if (!activeQuiz || quizAttemptResult || activeQuiz.is_ended || !activeQuiz.is_started) return;

    const storageKey = `quiz_timer_${user.usn || 'student'}_${activeQuiz.id}`;
    const durationSec = Math.max(60, (Number(activeQuiz.duration_minutes) || 20) * 60);

    const interval = setInterval(() => {
      let startedAt = Date.now();
      try {
        const stored = sessionStorage.getItem(storageKey);
        if (stored && Number.isFinite(Number(stored))) {
          startedAt = Number(stored);
        } else {
          sessionStorage.setItem(storageKey, String(startedAt));
        }
      } catch {
        // Ignore storage errors
      }

      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      const nextRemaining = Math.max(0, durationSec - elapsed);
      setRemainingSeconds(nextRemaining);

      if (nextRemaining <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        handleSubmitQuiz(true);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [activeQuiz, quizAttemptResult, user.usn, handleSubmitQuiz]);

  const handleSelectOption = (questionId: string, option: string) => {
    if (quizAttemptResult) return;
    setSelectedAnswers(prev => ({
      ...prev,
      [questionId]: option
    }));
  };

  // If student is currently taking or viewing a quiz
  if (activeQuiz) {
    const currentQuestion = quizQuestions[currentQuestionIndex];
    const answeredCount = Object.keys(selectedAnswers).length;
    const isUrgent = remainingSeconds !== null && remainingSeconds <= 60;

    return (
      <div className="space-y-6">
        {/* Back and Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setActiveQuiz(null);
              setQuizAttemptResult(null);
              setRemainingSeconds(null);
              onClearInitialQuiz?.();
              loadQuizzes();
            }}
            className="flex items-center gap-2 text-xs font-semibold text-black hover:text-blue-900 px-3 py-1.5 rounded-lg bg-sky-100 hover:bg-sky-200 border border-sky-300 transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Assigned Quizzes</span>
          </button>

          {quizAttemptResult ? (
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Score: {quizAttemptResult.score} / {activeQuiz.total_marks} Marks</span>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              {remainingSeconds !== null && (
                <div
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-full border font-mono text-xs font-bold ${
                    isUrgent
                      ? 'bg-rose-50 border-rose-300 text-rose-700 animate-pulse'
                      : 'bg-amber-50 border-amber-200 text-amber-700'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Time Left: {formatCountdown(remainingSeconds)}</span>
                </div>
              )}
              <span className="text-xs text-slate-500 hidden sm:inline">
                Limit: {activeQuiz.duration_minutes} Mins
              </span>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Quiz Banner */}
        <div className="p-6 bg-white border border-slate-200 rounded-2xl shadow-xl">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-200 text-black border border-sky-300 uppercase tracking-wider">
                  {activeQuiz.branch} • Sem {activeQuiz.semester} • {activeQuiz.batch && activeQuiz.batch !== 'all' ? `Batch ${activeQuiz.batch}` : 'All Batches'}
                </span>
                <span className="text-xs text-slate-700">Faculty: {activeQuiz.faculty_name}</span>
                {activeQuiz.slot_start_time && (
                  <span className="text-[11px] font-mono text-blue-900 bg-sky-100 border border-sky-300 px-2 py-0.5 rounded">
                    Slot: {activeQuiz.slot_start_time} – {activeQuiz.slot_end_time || '23:59'}
                  </span>
                )}
              </div>
              <h2 className="text-xl font-bold text-black tracking-wide">{activeQuiz.title}</h2>
              <p className="text-xs text-black/80 mt-1 max-w-2xl">{activeQuiz.instructions}</p>
            </div>

            <div className="text-right">
              <div className="text-xs text-slate-700">Total Marks</div>
              <div className="text-2xl font-black text-black">{activeQuiz.total_marks}</div>
            </div>
          </div>
        </div>

        {/* External Question Link Banner (if faculty attached a question link) */}
        {activeQuiz.question_link && (
          <div className="p-4 bg-blue-50 border border-blue-200 rounded-2xl flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <div className="text-xs font-bold text-blue-700 flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Faculty Question Link</span>
              </div>
              <p className="text-[11px] font-mono text-slate-700 truncate max-w-xl">
                {activeQuiz.question_link}
              </p>
            </div>

            <a
              href={activeQuiz.question_link}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-md shadow-blue-600/25 transition shrink-0"
            >
              <span>Open Question Link</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {/* Quiz Submission Result Summary (If already submitted) */}
        {quizAttemptResult && (
          <div className="p-5 bg-gradient-to-r from-emerald-50 to-slate-50 border border-emerald-200 rounded-2xl flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-emerald-100 border border-emerald-200 flex items-center justify-center text-emerald-600">
                <Award className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-emerald-700">Quiz Completed &amp; Automatically Evaluated</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Your answers have been securely recorded in the university database.
                </p>
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-500">Obtained Score</div>
              <div className="text-2xl font-extrabold text-emerald-600">
                {quizAttemptResult.score} <span className="text-xs font-normal text-slate-500">/ {activeQuiz.total_marks}</span>
              </div>
            </div>
          </div>
        )}

        {/* Faculty Ended / Not Started Lock Gate (blocks unsubmitted active session immediately) */}
        {!quizAttemptResult && (Boolean(activeQuiz.is_ended) || !Boolean(activeQuiz.is_started)) ? (
          <div className="p-8 bg-white border border-rose-200 rounded-2xl shadow-lg text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 border border-rose-200 flex items-center justify-center mx-auto text-rose-600">
              <Lock className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h3 className="text-base font-bold text-black">
                {activeQuiz.is_ended ? 'Quiz Ended by Faculty' : 'Waiting for Faculty Start'}
              </h3>
              <p className="text-xs text-slate-700 leading-relaxed">
                {activeQuiz.is_ended
                  ? 'Your faculty has ended this quiz. Further answers and submissions are blocked even if your allocated time slot is still open.'
                  : 'Your faculty has not started this quiz yet. Access opens once faculty clicks Start Quiz.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveQuiz(null);
                setQuizAttemptResult(null);
                setRemainingSeconds(null);
                onClearInitialQuiz?.();
                loadQuizzes();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0b1f3a] hover:bg-blue-900 text-white text-xs font-bold transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Assigned Quizzes</span>
            </button>
          </div>
        ) : (
        <>
        {/* Question Attend View */}
        {quizQuestions.length > 0 && currentQuestion && (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl">
            {/* Question Progress Header */}
            <div className="px-6 py-4 bg-[#0b1f3a] border-b border-blue-900 flex items-center justify-between text-xs text-white">
              <span className="font-bold text-white flex items-center gap-2">
                <span>Question {currentQuestionIndex + 1} of {quizQuestions.length}</span>
                <span className="px-2 py-0.5 rounded bg-sky-200 text-black text-[10px] font-bold">
                  Shuffled Set
                </span>
              </span>
              <span className="text-sky-200 font-semibold">
                {quizAttemptResult ? 'Reviewing Submission' : `${answeredCount} of ${quizQuestions.length} Answered`}
              </span>
            </div>

            {/* Question Text */}
            <div className="p-6 space-y-6">
              <div className="space-y-3">
                <div className="text-sm font-bold text-black leading-relaxed">
                  {currentQuestion.question_text}
                </div>
                {currentQuestion.question_image && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 inline-block max-w-full">
                    <button
                      type="button"
                      onClick={() => setZoomedImageUrl(currentQuestion.question_image || null)}
                      className="group relative block cursor-zoom-in text-left"
                      title="Click to enlarge photo"
                    >
                      <img
                        src={currentQuestion.question_image}
                        alt={`Question ${currentQuestionIndex + 1} visual`}
                        className="max-h-72 w-auto max-w-full rounded-lg border border-slate-200 bg-white object-contain"
                      />
                      <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 group-hover:text-blue-700">
                        <ZoomIn className="w-3.5 h-3.5" />
                        <span>Click image to enlarge</span>
                      </span>
                    </button>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-[11px] text-pink-700 font-semibold">
                    Carries {currentQuestion.marks} Marks
                  </span>
                  {currentQuestion.question_link && (
                    <a
                      href={currentQuestion.question_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-100 hover:bg-blue-200 border border-blue-200 text-blue-700 text-[11px] font-semibold transition"
                    >
                      <Link2 className="w-3 h-3" />
                      <span>Open Question Link</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              {/* 4 Options */}
              <div className="space-y-3">
                {currentQuestion.options.map((opt, idx) => {
                  const isSelected = selectedAnswers[currentQuestion.id] === opt;
                  const isSubmitted = !!quizAttemptResult;
                  const isCorrect = (currentQuestion as any).correct_answer === opt;
                  const isStudentChoice = quizAttemptResult?.answers?.[currentQuestion.id] === opt;

                  let borderClass = 'border-slate-200 hover:border-blue-400 hover:bg-sky-50 bg-white text-black';
                  if (isSelected && !isSubmitted) {
                    borderClass = 'border-blue-500 bg-sky-200 text-black font-semibold shadow-xs';
                  } else if (isSubmitted) {
                    if (isCorrect) {
                      borderClass = 'border-emerald-300 bg-emerald-50 text-emerald-800';
                    } else if (isStudentChoice && !isCorrect) {
                      borderClass = 'border-rose-300 bg-rose-50 text-rose-800';
                    }
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={isSubmitted}
                      onClick={() => handleSelectOption(currentQuestion.id, opt)}
                      className={`w-full text-left p-4 rounded-xl border text-xs font-medium transition cursor-pointer flex items-center justify-between ${borderClass}`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-lg bg-slate-100 border border-slate-300 flex items-center justify-center font-bold text-[11px] text-slate-700">
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span>{opt}</span>
                      </div>
                      {isSubmitted && isCorrect && (
                        <span className="text-[10px] uppercase font-bold text-emerald-600 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Correct Answer
                        </span>
                      )}
                      {isSubmitted && isStudentChoice && !isCorrect && (
                        <span className="text-[10px] uppercase font-bold text-rose-600 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5" /> Your Choice
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Navigation Controls */}
              <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
                <button
                  type="button"
                  disabled={currentQuestionIndex === 0}
                  onClick={() => setCurrentQuestionIndex(prev => Math.max(0, prev - 1))}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-800 text-xs font-semibold transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>

                <div className="flex items-center gap-1.5 flex-wrap justify-center">
                  {quizQuestions.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setCurrentQuestionIndex(idx)}
                      className={`w-7 h-7 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        idx === currentQuestionIndex
                          ? 'bg-sky-200 text-black border-blue-500 shadow-2xs'
                          : selectedAnswers[quizQuestions[idx].id]
                          ? 'bg-sky-100 text-black border-sky-300'
                          : 'bg-slate-100 text-black/70 border-transparent hover:bg-sky-100 hover:text-black'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>

                {currentQuestionIndex < quizQuestions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentQuestionIndex(prev => Math.min(quizQuestions.length - 1, prev + 1))}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition cursor-pointer"
                  >
                    <span>Next</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : !quizAttemptResult ? (
                  <button
                    type="button"
                    disabled={isSubmitting || answeredCount === 0}
                    onClick={() => handleSubmitQuiz(false)}
                    className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer shadow-lg shadow-emerald-600/30"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isSubmitting ? 'Evaluating...' : 'Submit Final Quiz'}</span>
                  </button>
                ) : (
                  <div />
                )}
              </div>
            </div>
          </div>
        )}
        </>
        )}

        {zoomedImageUrl && (
          <div
            onClick={() => setZoomedImageUrl(null)}
            className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-4xl max-h-[90vh] bg-white border border-slate-200 rounded-2xl p-3 shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setZoomedImageUrl(null)}
                className="absolute top-3 right-3 p-1.5 rounded-lg bg-white/95 hover:bg-slate-100 border border-slate-200 text-slate-700 shadow-sm cursor-pointer"
                aria-label="Close enlarged photo"
              >
                <X className="w-4 h-4" />
              </button>
              <img
                src={zoomedImageUrl}
                alt="Enlarged question visual"
                className="max-h-[82vh] w-auto max-w-full rounded-xl object-contain"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  // Quizzes List View
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-black tracking-wide flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-blue-900" />
            Assigned Online Quizzes
          </h2>
          <p className="text-xs text-slate-700 mt-0.5">
            Attend allocated multiple choice quizzes during the scheduled time window.
          </p>
        </div>

        <button
          type="button"
          onClick={loadQuizzes}
          className="flex items-center gap-1.5 text-xs font-semibold text-black hover:bg-sky-200 px-3 py-1.5 rounded-lg bg-sky-100 border border-sky-300 transition cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Quizzes Grid */}
      {isLoading ? (
        <div className="p-12 text-center text-slate-500 text-xs">
          <div className="w-6 h-6 border-2 border-pink-400 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
          Loading assigned quizzes...
        </div>
      ) : quizzes.length === 0 ? (
        <div className="p-12 bg-white border border-slate-200 rounded-2xl text-center text-slate-500 text-xs space-y-2">
          <HelpCircle className="w-8 h-8 text-slate-500 mx-auto" />
          <p className="font-semibold text-slate-700">No Online Quizzes Currently Allocated</p>
          <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
            Your department faculty will publish online multiple-choice quizzes here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {quizzes.map((quiz) => {
            const isAttempted = Boolean((quiz as any).attempt_id) || ((quiz as any).score !== undefined && (quiz as any).score !== null);
            const score = (quiz as any).score;
            const isEndedByFaculty = Boolean(quiz.is_ended);
            const isStartedByFaculty = Boolean(quiz.is_started) && !isEndedByFaculty;
            const isQuizAccessible = isAttempted || isStartedByFaculty;
            const lockReasonMessage = isEndedByFaculty
              ? 'This quiz has been ended by your faculty. Access is closed even if your time slot is still open.'
              : 'Waiting for faculty to click Start Quiz. Student access opens only when faculty starts the quiz, even if your slot is allocated.';

            return (
              <div
                key={quiz.id}
                className="bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-5 shadow-lg space-y-4 flex flex-col justify-between transition"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-200 text-black border border-sky-300 uppercase tracking-wider">
                      {quiz.branch} • Sem {quiz.semester} • {quiz.batch && quiz.batch !== 'all' ? `Batch ${quiz.batch}` : 'All Batches'}
                    </span>
                    {isAttempted ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Submitted
                      </span>
                    ) : isEndedByFaculty ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200 flex items-center gap-1">
                        <Lock className="w-3 h-3 text-rose-600" />
                        Ended by Faculty
                      </span>
                    ) : !isStartedByFaculty ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1">
                        <Lock className="w-3 h-3 text-amber-600" />
                        Waiting for Faculty Start
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 border border-emerald-200">
                        Started • Open
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-bold text-black tracking-wide line-clamp-1">
                    {quiz.title}
                  </h3>
                  <p className="text-xs text-slate-700 mt-1 line-clamp-2 leading-relaxed">
                    {quiz.instructions || 'Online multiple choice questionnaire evaluation.'}
                  </p>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    <div>
                      <span className="text-slate-700">Total Marks:</span>{' '}
                      <strong className="text-black">{quiz.total_marks}</strong>
                    </div>
                    <div>
                      <span className="text-slate-700">Time Limit:</span>{' '}
                      <strong className="text-black">{quiz.duration_minutes} Mins</strong>
                    </div>
                    {(quiz.questions_per_student ?? quiz.question_count ?? 0) > 0 && (
                      <div className="col-span-2">
                        <span className="text-slate-700">Questions:</span>{' '}
                        <strong className="text-black">{quiz.questions_per_student ?? quiz.question_count} Shuffled</strong>
                      </div>
                    )}
                    {(quiz.assigned_date || quiz.slot_start_time) && (
                      <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200">
                        <span className="flex items-center gap-1 text-cyan-700 font-mono">
                          <Clock className="w-3 h-3 shrink-0" />
                          {quiz.slot_start_time || '00:00'} – {quiz.slot_end_time || '23:59'} (24h)
                        </span>
                        {quiz.assigned_date && (
                          <span className="flex items-center gap-1 text-slate-500 font-mono text-[10px]">
                            <Calendar className="w-3 h-3 shrink-0" />
                            {quiz.assigned_date}
                            {quiz.due_date && quiz.due_date !== quiz.assigned_date ? ` → ${quiz.due_date}` : ''}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="col-span-2">
                      <span className="text-slate-500">Faculty:</span>{' '}
                      <span className="text-pink-700 font-medium">{quiz.faculty_name}</span>
                    </div>
                  </div>

                  {quiz.question_link && isQuizAccessible && (
                    <a
                      href={quiz.question_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-xs text-blue-700 transition"
                    >
                      <span className="flex items-center gap-1.5 font-semibold truncate">
                        <Link2 className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Question Link Attached</span>
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  )}

                  {!isAttempted && !isQuizAccessible && (
                    <div
                      className={`mt-3 rounded-xl p-2.5 text-[11px] flex items-start gap-2 border ${
                        isEndedByFaculty
                          ? 'bg-rose-50 border-rose-200 text-rose-700'
                          : 'bg-amber-50 border-amber-200 text-amber-700'
                      }`}
                    >
                      <Lock className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${isEndedByFaculty ? 'text-rose-600' : 'text-amber-600'}`} />
                      <span>{lockReasonMessage}</span>
                    </div>
                  )}
                </div>

                <div className="pt-2 flex items-center justify-between border-t border-slate-200 gap-2">
                  {isAttempted ? (
                    <div className="text-xs">
                      <span className="text-slate-500">Score Obtained: </span>
                      <strong className="text-emerald-600 font-bold">{score} / {quiz.total_marks}</strong>
                    </div>
                  ) : isQuizAccessible ? (
                    <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> Started • Ready to Attend
                    </div>
                  ) : isEndedByFaculty ? (
                    <div className="text-[11px] text-rose-700 font-medium flex items-center gap-1">
                      <Lock className="w-3.5 h-3.5 text-rose-600" /> Ended by Faculty
                    </div>
                  ) : (
                    <div className="text-[11px] text-amber-700 font-medium flex items-center gap-1">
                      <Lock className="w-3.5 h-3.5 text-amber-600" /> Waiting for Faculty
                    </div>
                  )}

                  {!isQuizAccessible ? (
                    <button
                      type="button"
                      disabled
                      title={lockReasonMessage}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 border border-slate-300 text-slate-500 text-xs font-bold cursor-not-allowed opacity-75"
                    >
                      <Lock className={`w-3.5 h-3.5 ${isEndedByFaculty ? 'text-rose-600' : 'text-amber-600'}`} />
                      <span>{isEndedByFaculty ? 'Quiz Ended' : 'Waiting for Start'}</span>
                    </button>
                  ) : (quiz.question_count ?? 1) === 0 && quiz.question_link ? (
                    <a
                      href={quiz.question_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-md shadow-blue-600/30 transition"
                    >
                      <span>Open Question Link</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleStartQuiz(quiz)}
                      className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                        isAttempted
                          ? 'bg-sky-200 hover:bg-sky-300 text-black border border-sky-300'
                          : 'bg-[#0b1f3a] hover:bg-blue-900 text-white border border-blue-900 shadow-sm'
                      }`}
                    >
                      <span>{isAttempted ? 'Review Quiz' : 'Start Quiz'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
