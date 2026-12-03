import React from "react";
import { Check } from "lucide-react";

interface Step {
  id: number;
  title: string;
  description: string;
}

interface OnboardingStepperProps {
  currentStep: number;
  steps: Step[];
  onStepClick?: (step: number) => void;
}

export const OnboardingStepper: React.FC<OnboardingStepperProps> = ({
  currentStep,
  steps,
}) => {
  return (
    <div className="w-full pb-8">
      {/* Mobile Step Bar */}
      <div className="flex md:hidden flex-col gap-2">
        <div className="flex items-center justify-between text-xs font-mono">
          <span className="text-primary font-bold">
            STEP {currentStep} OF {steps.length}
          </span>
          <span className="text-muted-foreground">{steps[currentStep - 1]?.title}</span>
        </div>
        <div className="w-full h-1.5 bg-input rounded-full overflow-hidden">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${(currentStep / steps.length) * 100}%` }}
          />
        </div>
      </div>

      {/* Desktop Stepper */}
      <div className="hidden md:grid grid-cols-4 relative">
        <div
          aria-hidden="true"
          className="absolute top-[18px] left-[12.5%] right-[12.5%] -translate-y-1/2 h-0.5 bg-input z-0"
        >
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{
              width: `${
                steps.length > 1
                  ? ((currentStep - 1) / (steps.length - 1)) * 100
                  : 0
              }%`,
            }}
          />
        </div>

        {steps.map((step) => {
          const isCompleted = step.id < currentStep;
          const isActive = step.id === currentStep;

          return (
            <div
              key={step.id}
              className="relative z-10 flex min-w-0 flex-col items-center px-1"
            >
              <div
                className={`h-9 w-9 shrink-0 rounded-full flex items-center justify-center font-bold text-xs transition-all duration-200 border-2 ${
                  isCompleted
                    ? "bg-primary border-primary text-primary-foreground shadow-sm"
                    : isActive
                    ? "bg-card border-primary text-primary ring-4 ring-primary/20"
                    : "bg-input border-border text-muted-foreground"
                }`}
              >
                {isCompleted ? <Check className="h-4 w-4 stroke-[3]" /> : step.id}
              </div>
              <div className="mt-2 min-w-0 text-center">
                <span
                  className={`text-xs font-semibold block leading-tight ${
                    isActive ? "text-foreground font-bold" : "text-muted-foreground"
                  }`}
                >
                  {step.title}
                </span>
                <span className="text-[10px] text-muted-foreground/80 block mt-0.5 leading-tight">
                  {step.description}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};