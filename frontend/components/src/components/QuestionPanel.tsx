import { useEffect, useState, type ReactNode } from 'react';
import GameButton from './GameButton';
import styles from './QuestionPanel.module.css';

export type QuestionFeedback = 'correct' | 'incorrect' | 'close';

export type QuestionPanelQuestion = {
  prompt: ReactNode;
  hint?: ReactNode;
};

export type QuestionPanelProps = {
  question?: QuestionPanelQuestion;
  selectedAnswer?: string;
  onSubmit: (answer: string) => void;
  feedback?: QuestionFeedback;
  onNext?: () => void;
  questionLabel?: ReactNode;
  submitLabel?: ReactNode;
  nextLabel?: ReactNode;
  hintLabel?: ReactNode;
  onHintUsed?: () => void;
};

type QuestionContentProps = Pick<QuestionPanelProps, 'question' | 'questionLabel' | 'hintLabel'> & {
  hintVisible: boolean;
  canShowHint: boolean;
  onShowHint: () => void;
  footer?: ReactNode;
};

const QuestionContent = ({
  question,
  questionLabel,
  hintLabel = 'Namig',
  hintVisible,
  canShowHint,
  onShowHint,
  footer,
}: QuestionContentProps) => (
  <div className={styles.content}>
    {questionLabel && <span className={styles.eyebrow}>{questionLabel}</span>}
    <h2 className={styles.question}>{question?.prompt}</h2>
    {hintVisible && question?.hint && <p className={styles.hint}>{question.hint}</p>}
    {canShowHint && !hintVisible && (
      <button type="button" className={styles.hintButton} onClick={onShowHint}>
        {hintLabel}
      </button>
    )}
    {footer}
  </div>
);

const QuestionPanel = ({
  question,
  selectedAnswer,
  onSubmit,
  feedback,
  onNext,
  questionLabel,
  submitLabel,
  nextLabel,
  hintLabel,
  onHintUsed,
}: QuestionPanelProps) => {
  const isAnswerSubmitted = feedback !== undefined;

  const [hintVisible, setHintVisible] = useState(false);

  //novo vprašanje,namig je spet skrit
  useEffect(() => {
    setHintVisible(false);
  }, [question?.prompt]);

  const showHint = () => {
    setHintVisible(true);
    onHintUsed?.();
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.repeat) return;

      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest('input, textarea, select, button, a, [role="button"]'))
      ) {
        return;
      }

      event.preventDefault();

      if (isAnswerSubmitted) {
        onNext?.();
      } else if (question && selectedAnswer) {
        onSubmit(selectedAnswer);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAnswerSubmitted, onNext, onSubmit, question, selectedAnswer]);

  return (
    <section className={`${styles.panel} ${feedback ? styles[feedback] : ''}`}>
      <QuestionContent
        question={question}
        questionLabel={questionLabel}
        hintLabel={hintLabel}
        hintVisible={hintVisible}
        canShowHint={Boolean(question?.hint) && !isAnswerSubmitted}
        onShowHint={showHint}
      />
      {isAnswerSubmitted ? (
        onNext && <GameButton type="next" onClick={onNext} label={nextLabel} />
      ) : (
        <GameButton
          type="submit"
          disabled={!selectedAnswer || !question}
          onClick={() => question && selectedAnswer && onSubmit(selectedAnswer)}
          label={submitLabel}
        />
      )}
    </section>
  );
};

export default QuestionPanel;