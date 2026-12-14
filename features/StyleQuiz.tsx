import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { generateStyleQuiz, analyzeQuizResults } from '../services/styleEngine';
import { useProfile } from '../contexts/ProfileContext';
import { useToast } from '../components/Toast';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { Button, ErrorNote, PageHeader } from '../components/ui';
import type { QuizQuestion } from '../types';
import type { View } from '../App';

export const StyleQuiz: React.FC<{ setView: (view: View) => void }> = ({ setView }) => {
    const [questions, setQuestions] = useState<QuizQuestion[]>([]);
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
    const [answers, setAnswers] = useState<Record<number, string>>({});
    const [isLoading, setIsLoading] = useState(true);
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [retaking, setRetaking] = useState(false);
    const { styleDNA, setStyleDNA } = useProfile();
    const toast = useToast();
    const heading = useRef<HTMLHeadingElement>(null);

    const load = () => {
        setIsLoading(true);
        setError(null);
        generateStyleQuiz().then(setQuestions).catch(e => { console.error(e); setError("The quiz didn't load. Try again."); }).finally(() => setIsLoading(false));
    };
    useEffect(load, []);
    useEffect(() => { if (currentQuestionIndex > 0) heading.current?.focus(); }, [currentQuestionIndex]);

    const handleAnswer = (questionId: number, answerValue: string) => {
        const newAnswers = { ...answers, [questionId]: answerValue };
        setAnswers(newAnswers);
        if (currentQuestionIndex < questions.length - 1) setCurrentQuestionIndex(currentQuestionIndex + 1);
        else handleAnalyze(newAnswers);
    };

    const handleAnalyze = async (finalAnswers: Record<number, string>) => {
        setIsAnalyzing(true);
        setError(null);
        try {
            setStyleDNA(await analyzeQuizResults(finalAnswers));
            setRetaking(false);
            toast('Style DNA saved to your profile');
        } catch (e) {
            console.error(e);
            setError("We couldn't work out your Style DNA. Try the quiz again.");
        } finally {
            setIsAnalyzing(false);
        }
    };

    const resetQuiz = () => {
        setRetaking(true);
        setAnswers({});
        setCurrentQuestionIndex(0);
        load();
    };

    if (isLoading) return <LoadingSpinner text="Getting your questions ready" />;
    if (isAnalyzing) return <LoadingSpinner text="Working out your Style DNA" />;
    if (error) return <ErrorNote title="Something went wrong" action={<Button size="sm" variant="secondary" onClick={resetQuiz}>Start again</Button>}>{error}</ErrorNote>;

    if (styleDNA && !retaking) {
        return (
            <div className="max-w-3xl">
                <p className="text-ink-2">Your Style DNA</p>
                <h1 className="display text-4xl md:text-5xl mt-2">{styleDNA.title}</h1>
                <p className="text-lg text-ink-2 mt-4 max-w-prose">{styleDNA.summary}</p>
                <div className="mt-8 rounded-card overflow-hidden flex h-24 sm:h-32" role="img" aria-label={`${styleDNA.colorPalette.name}: your colour palette`}>
                    {styleDNA.colorPalette.hexCodes.map(hex => <span key={hex} className="flex-1" style={{ backgroundColor: hex }} />)}
                </div>
                <p className="text-sm text-ink-3 mt-2">{styleDNA.colorPalette.name}</p>
                <ul className="flex flex-wrap gap-2 mt-6">{styleDNA.traits.map(t => <li key={t} className="text-sm px-3 py-1.5 rounded-full bg-sunk">{t}</li>)}</ul>
                <div className="flex flex-col sm:flex-row gap-3 mt-10">
                    <Button size="lg" onClick={() => setView('stylist')}>Get a look in this style</Button>
                    <Button size="lg" variant="secondary" onClick={() => setView('dashboard')}>Go to home</Button>
                    <Button size="lg" variant="ghost" onClick={resetQuiz}>Retake the quiz</Button>
                </div>
            </div>
        );
    }

    const currentQuestion = questions[currentQuestionIndex];
    return (
        <div className="max-w-3xl">
            <PageHeader title="Style DNA quiz" intro="Pick the answer that sounds most like you. There are no wrong ones." />
            <div className="flex items-center justify-between text-xs text-ink-3 mb-2">
                <span className="num">Question {currentQuestionIndex + 1} of {questions.length}</span>
                {currentQuestionIndex > 0 && <button onClick={() => setCurrentQuestionIndex(i => i - 1)} className="link-quiet">Previous question</button>}
            </div>
            <div className="h-1.5 rounded-full bg-sunk overflow-hidden mb-10" role="progressbar" aria-label="Quiz progress" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={currentQuestionIndex}>
                <motion.div className="h-full selvedge rounded-full" initial={false} animate={{ width: `${(currentQuestionIndex / questions.length) * 100}%` }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }} />
            </div>
            <AnimatePresence mode="wait" initial={false}>
                <motion.div key={currentQuestionIndex} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}>
                    <h2 ref={heading} tabIndex={-1} className="display text-2xl sm:text-3xl focus:outline-none">{currentQuestion.question}</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-8">
                        {currentQuestion.answers.map(answer => (
                            <button key={answer.value} onClick={() => handleAnswer(currentQuestion.id, answer.value)}
                                className={`p-5 text-left rounded-card border bg-surface transition-[border-color,transform] active:scale-[0.99] can-hover:hover:border-ink-3 ${answers[currentQuestion.id] === answer.value ? 'border-ink ring-1 ring-ink' : 'border-line'}`}>
                                {answer.text}
                            </button>
                        ))}
                    </div>
                </motion.div>
            </AnimatePresence>
        </div>
    );
};
