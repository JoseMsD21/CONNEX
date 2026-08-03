import React, { useState, useEffect } from 'react';
import { X, Check } from 'lucide-react';
import StepConnectChannel from '../onboarding/StepConnectChannel';
import StepInviteAgent from '../onboarding/StepInviteAgent';
import StepQuickReply from '../onboarding/StepQuickReply';

const ONBOARDING_KEY   = 'connex_onboarding_completed';
const TOTAL_STEPS      = 3;
const STEP_LABELS      = ['Conectar canal', 'Invitar agente', 'Respuesta rápida'];

// ── Step indicator (dots + check) ────────────────────────────────────────────

function StepIndicator({ currentStep, completedSteps }) {
  return (
    <div className="flex items-center gap-2 mb-6">
      {STEP_LABELS.map((label, index) => {
        const stepNumber = index + 1;
        const isCompleted = completedSteps.has(stepNumber);
        const isActive = currentStep === stepNumber;

        return (
          <React.Fragment key={stepNumber}>
            <div className="flex flex-col items-center gap-1">
              <div
                className={`
                  w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition
                  ${isCompleted ? 'bg-emerald-600 text-white'
                    : isActive ? 'bg-indigo-600 text-white'
                    : 'bg-slate-700 text-slate-400'}
                `}
              >
                {isCompleted ? <Check size={13} /> : stepNumber}
              </div>
              <span
                className={`text-[10px] whitespace-nowrap ${
                  isActive ? 'text-slate-200' : 'text-slate-500'
                }`}
              >
                {label}
              </span>
            </div>
            {index < TOTAL_STEPS - 1 && (
              <div
                className={`flex-1 h-px mt-[-10px] transition ${
                  completedSteps.has(stepNumber) ? 'bg-emerald-600' : 'bg-slate-700'
                }`}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

// ── Progress label ────────────────────────────────────────────────────────────

function ProgressLabel({ currentStep }) {
  return (
    <p className="text-xs text-slate-500 mb-4">
      Paso {currentStep} de {TOTAL_STEPS}
    </p>
  );
}

// ── Main wizard ───────────────────────────────────────────────────────────────

export default function OnboardingWizard({
  onComplete,
  onNavigateTo,
  initialStatus,
}) {
  // Determine initial step based on backend status — skip already-completed steps.
  const resolveInitialStep = () => {
    if (!initialStatus) return 1;
    if (!initialStatus.channelConnected) return 1;
    if (!initialStatus.teamMemberInvited) return 2;
    if (!initialStatus.quickReplyCreated) return 3;
    return 3;
  };

  const [currentStep, setCurrentStep] = useState(resolveInitialStep);
  const [completedSteps, setCompletedSteps] = useState(() => {
    const done = new Set();
    if (initialStatus?.channelConnected)  done.add(1);
    if (initialStatus?.teamMemberInvited) done.add(2);
    if (initialStatus?.quickReplyCreated) done.add(3);
    return done;
  });

  // If backend reports all steps done on mount, auto-close to avoid showing an empty wizard.
  useEffect(() => {
    if (initialStatus?.isComplete) {
      localStorage.setItem(ONBOARDING_KEY, 'true');
      onComplete();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const markStepDone = (stepNumber) => {
    setCompletedSteps((prev) => new Set([...prev, stepNumber]));
  };

  const handleChannelConnected = () => {
    markStepDone(1);
    setCurrentStep(2);
  };

  const handleAgentInvited = () => {
    markStepDone(2);
    setCurrentStep(3);
  };

  const handleAgentSkipped = () => {
    setCurrentStep(3);
  };

  const handleQuickReplyComplete = () => {
    markStepDone(3);
    // SuccessScreen inside StepQuickReply handles the final close + localStorage.
    // onComplete is called after "Ir al Inbox" is clicked.
  };

  const handleNavigateToInbox = () => {
    localStorage.setItem(ONBOARDING_KEY, 'true');
    if (onNavigateTo) onNavigateTo('inbox');
    onComplete();
  };

  const handleSkip = () => {
    localStorage.setItem(ONBOARDING_KEY, 'true');
    onComplete();
  };

  const handleBack = () => {
    if (currentStep > 1) setCurrentStep((s) => s - 1);
  };

  // Once the quick-reply step renders its own SuccessScreen, hide the back button.
  const showBackButton = currentStep > 1 && !completedSteps.has(3);
  // Show "Saltar por ahora" on steps 1 and 2; step 3 has its own success flow.
  const showSkipButton = currentStep < 3;

  return (
    <div className="fixed inset-0 bg-black/60 z-[9998] flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-wizard-title"
        className="bg-slate-800 rounded-2xl shadow-2xl w-full max-w-lg p-8 relative"
      >

        {/* Skip / close button */}
        {showSkipButton && (
          <button
            type="button"
            onClick={handleSkip}
            aria-label="Saltar configuración inicial"
            className="absolute top-4 right-4 text-slate-500 hover:text-slate-300 transition"
          >
            <X size={20} />
          </button>
        )}

        {/* Visually hidden heading — StepIndicator/ProgressLabel are visual-only,
            this gives screen readers the modal's accessible name via aria-labelledby */}
        <h2 id="onboarding-wizard-title" className="sr-only">
          Configuración inicial — {STEP_LABELS[currentStep - 1]}
        </h2>

        <StepIndicator currentStep={currentStep} completedSteps={completedSteps} />
        <ProgressLabel currentStep={currentStep} />

        {currentStep === 1 && (
          <StepConnectChannel
            alreadyConnected={completedSteps.has(1)}
            onConnected={handleChannelConnected}
          />
        )}

        {currentStep === 2 && (
          <StepInviteAgent
            alreadyInvited={completedSteps.has(2)}
            onInvited={handleAgentInvited}
            onSkip={handleAgentSkipped}
          />
        )}

        {currentStep === 3 && (
          <StepQuickReply
            alreadyCreated={completedSteps.has(3)}
            onComplete={handleQuickReplyComplete}
            onNavigateToInbox={handleNavigateToInbox}
          />
        )}

        {/* Back navigation */}
        {showBackButton && (
          <div className="mt-6">
            <button
              type="button"
              onClick={handleBack}
              className="text-xs text-slate-500 hover:text-slate-300 transition"
            >
              ← Volver
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
