import * as Crypto from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useMeridianMutation, useQueryClient } from 'meridian-lite';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StepGoal } from '@/components/create/step-goal';
import { StepIdentity } from '@/components/create/step-identity';
import { StepProgressHeader } from '@/components/create/step-progress-header';
import { StepReminder } from '@/components/create/step-reminder';
import { StepSchedule } from '@/components/create/step-schedule';
import { StepSummary } from '@/components/create/step-summary';
import { OnboardingChoose } from '@/components/onboarding/onboarding-choose';
import { OnboardingReady } from '@/components/onboarding/onboarding-ready';
import { OnboardingWelcome } from '@/components/onboarding/onboarding-welcome';
import Button from '@/components/ui/button';
import { KeyboardFormLayout } from '@/components/ui/keyboard-form-layout';
import { getContrastTextColor, HABIT_COLORS } from '@/constants/habit-colors';
import { HabitTemplate } from '@/constants/habit-templates';
import { ChevronIcon } from '@/constants/icons';
import { REVIEW_WITHOUT_REMINDER, WIZARD_LABELS, WIZARD_STEPS } from '@/constants/habit-wizard';
import { Colors } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useAppTheme } from '@/context/theme-context';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { createHabit } from '@/utils/actions';
import { CustomAlert as Alert } from '@/utils/custom-alert';
import {
  getDefaultReminderTimesForSessions,
  parseTimesOfDay,
  refreshHabitNotifications,
} from '@/utils/notifications';
import {
  completeOnboarding,
  DEFAULT_ONBOARDING_DRAFT,
  getSavedOnboardingDraft,
  getSavedOnboardingStep,
  OnboardingHabitDraft,
  OnboardingStep,
  saveOnboardingDraft,
  saveOnboardingStep,
} from '@/utils/onboarding';
import { getBasePoints } from '@/utils/points';

const ONBOARDING_FOOTER_BOTTOM_PADDING = 48;


export default function OnboardingScreen() {
  const [step, setStep] = useState<OnboardingStep>('welcome');
  const [draft, setDraft] = useState<OnboardingHabitDraft>(DEFAULT_ONBOARDING_DRAFT);
  const [isRestored, setIsRestored] = useState(false);
  const [isSavingHabit, setIsSavingHabit] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [cameFromTemplate, setCameFromTemplate] = useState(false);

  const colorScheme = useColorScheme();
  const currentTheme = colorScheme === 'dark' ? 'dark' : 'light';
  const isDark = currentTheme === 'dark';
  const { setActiveColor, resetColor } = useAppTheme();
  const { signInWithGoogle, signInAsGuest, user } = useAuth();

  const queryClient = useQueryClient();
  const { mutate: mutateCreateHabit } = useMeridianMutation({
    invalidateKeys: [['habits']],
  });

  useEffect(() => {
    async function restoreState() {
      try {
        const savedStep = await getSavedOnboardingStep();
        const savedDraft = await getSavedOnboardingDraft();
        if (savedDraft) {
          setDraft(savedDraft);
          if (savedDraft.color) {
            setActiveColor(savedDraft.color);
          }
        }
        if (savedStep) {
          setStep(savedStep);
        }
      } catch (e) {
        console.warn('Failed to restore onboarding state:', e);
      } finally {
        setIsRestored(true);
      }
    }
    restoreState();
  }, [setActiveColor]);

  const updateStep = (newStep: OnboardingStep) => {
    setStep(newStep);
    saveOnboardingStep(newStep).catch(() => { });
  };

  const updateDraft = (updater: (prev: OnboardingHabitDraft) => OnboardingHabitDraft) => {
    setDraft((prev) => {
      const next = updater(prev);
      saveOnboardingDraft(next).catch(() => { });
      return next;
    });
  };

  const selectedColorDef = HABIT_COLORS[draft.color] || HABIT_COLORS.purple;
  const accentColor = selectedColorDef.accent;

  const handleWelcomeSignIn = async () => {
    setIsSigningIn(true);
    try {
      const { error } = await signInWithGoogle();
      if (error) {
        Alert.alert("Couldn't sign in", error.message);
      } else {
        await completeOnboarding();
        resetColor();
        router.replace('/(tabs)/habits');
      }
    } catch (e: any) {
      Alert.alert("Couldn't sign in", e.message || 'Google sign-in failed. Try again.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSelectTemplate = (template: HabitTemplate) => {
    const timesOfDay = parseTimesOfDay(template.time_of_day);
    const defaultDates = getDefaultReminderTimesForSessions(timesOfDay);

    updateDraft((d) => ({
      ...d,
      icon: template.icon || 'SparklesIcon',
      name: template.name,
      description: template.description || '',
      color: template.color || 'purple',
      times_of_day: timesOfDay,
      frequency: template.frequency || 'daily',
      target_days: template.target_days || [1, 2, 3, 4, 5],
      interval: 1,
      completion_type: template.completion_type || 'check',
      planned_time_minutes: template.planned_time_minutes || 0,
      target_value: template.target_value || 0,
      target_unit: template.target_unit || '',
      notify: false,
      notify_times: defaultDates.map((date) => date.toISOString()),
      reminder_message: template.reminder_message || '',
    }));

    setActiveColor(template.color || 'purple');
    // Templates come with sensible defaults, so skip straight to the last screen.
    // "Customize this habit" there opens the full steps.
    setCameFromTemplate(true);
    updateStep('ready');
  };

  const handleSelectCustom = () => {
    setCameFromTemplate(false);
    updateDraft(() => DEFAULT_ONBOARDING_DRAFT);
    setActiveColor('purple');
    updateStep('step1');
  };

  const finalizeHabitAndExit = async (assignedUserId?: string | null) => {
    setIsSavingHabit(true);
    try {
      let points = 15;
      try {
        points = await getBasePoints(
          draft.name,
          draft.completion_type === 'time' ? draft.planned_time_minutes : 0
        );
      } catch { }

      const formattedNotifyTime = draft.notify && draft.notify_times.length > 0
        ? JSON.stringify(draft.notify_times)
        : null;

      const formattedTimeOfDay = JSON.stringify(draft.times_of_day);
      const habitId = Crypto.randomUUID();

      const notificationIds = await refreshHabitNotifications(
        {
          id: habitId,
          name: draft.name,
          notify: draft.notify ? 1 : 0,
          notify_time: formattedNotifyTime,
          planned_time_minutes: draft.planned_time_minutes,
          target_days: JSON.stringify(draft.target_days),
          reminder_message: draft.reminder_message,
        },
        0
      );

      const newHabit = await createHabit({
        id: habitId,
        user_id: assignedUserId || null,
        name: draft.name.trim(),
        description: draft.description.trim() || null,
        color: draft.color,
        frequency: draft.frequency,
        planned_time_minutes: draft.completion_type === 'time' ? Number(draft.planned_time_minutes) : 0,
        interval: Number(draft.interval) || 1,
        target_days: JSON.stringify(draft.target_days),
        notify: draft.notify ? 1 : 0,
        notify_time: formattedNotifyTime,
        start_date: new Date().toISOString(),
        base_points: points,
        notification_ids: JSON.stringify(notificationIds),
        time_of_day: formattedTimeOfDay,
        icon: draft.icon,
        completion_type: draft.completion_type,
        target_value: draft.target_value ? Number(draft.target_value) : null,
        target_unit: draft.target_unit || null,
        reminder_message: draft.reminder_message.trim() || null,
      });

      queryClient.invalidateQueries({ queryKey: ['habits'] });
      await mutateCreateHabit('create_habit', newHabit);

      await completeOnboarding();
      resetColor();
      router.replace('/(tabs)/habits');
    } catch (error: any) {
      console.error('Error saving onboarding habit:', error);
      Alert.alert("Couldn't save your habit", error.message || 'Try again.');
    } finally {
      setIsSavingHabit(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    try {
      const { error } = await signInWithGoogle();
      if (error) {
        Alert.alert("Couldn't sign in", error.message);
      } else {
        const currentUserId = user?.id || null;
        await finalizeHabitAndExit(currentUserId);
      }
    } catch (e: any) {
      Alert.alert("Couldn't sign in", e.message || 'Google sign-in failed. Try again.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleContinueAsGuest = async () => {
    await signInAsGuest();
    await finalizeHabitAndExit(null);
  };

  if (!isRestored) {
    return (
      <View
        style={{ backgroundColor: Colors[currentTheme].background }}
        className="flex-1 items-center justify-center"
      >
        <ActivityIndicator size="large" color="#4655E0" />
      </View>
    );
  }

  if (step === 'welcome') {
    return (
      <OnboardingWelcome
        onGetStarted={() => updateStep('choose')}
        onSignIn={handleWelcomeSignIn}
        isSigningIn={isSigningIn}
      />
    );
  }

  if (step === 'choose') {
    return (
      <OnboardingChoose
        onSelectTemplate={handleSelectTemplate}
        onSelectCustom={handleSelectCustom}
        onBack={() => updateStep('welcome')}
        accentColor={accentColor}
      />
    );
  }

  if (step === 'ready') {
    return (
      <OnboardingReady
        draft={draft}
        onGoogleSignIn={handleGoogleSignIn}
        onContinueAsGuest={handleContinueAsGuest}
        isSubmitting={isSigningIn || isSavingHabit}
        accentColor={accentColor}
        onCustomize={() => {
          setCameFromTemplate(false);
          updateStep('step1');
        }}
        onBack={() => updateStep(cameFromTemplate ? 'choose' : draft.notify ? 'step5' : 'step4')}
      />
    );
  }

  const numericStep =
    step === 'step1'
      ? 1
      : step === 'step2'
      ? 2
      : step === 'step3'
      ? 3
      : step === 'step4'
      ? 4
      : step === 'step5'
      ? 5
      : 1;
  const totalSteps = draft.notify ? 5 : 4;
  const currentTitle = WIZARD_STEPS[numericStep];

  const handleNext = () => {
    Keyboard.dismiss();
    Haptics.selectionAsync();
    if (numericStep === 1 && !draft.name.trim()) return;
    if (numericStep === 1) updateStep('step2');
    else if (numericStep === 2) updateStep('step3');
    else if (numericStep === 3) updateStep('step4');
    else if (numericStep === 4 && draft.notify) updateStep('step5');
    else if (numericStep === 4 && !draft.notify) updateStep('ready');
    else if (numericStep === 5) updateStep('ready');
  };

  const handleBack = () => {
    Keyboard.dismiss();
    Haptics.selectionAsync();
    if (numericStep === 5) updateStep('step4');
    else if (numericStep === 4) updateStep('step3');
    else if (numericStep === 3) updateStep('step2');
    else if (numericStep === 2) updateStep('step1');
    else if (numericStep === 1) updateStep('choose');
  };

  const isNextDisabled = numericStep === 1 && !draft.name.trim();

  const progressHeader = (
    <StepProgressHeader
      currentStep={numericStep}
      totalSteps={totalSteps}
      title={
        numericStep === 4 && !draft.notify
          ? REVIEW_WITHOUT_REMINDER.title
          : currentTitle?.title || WIZARD_LABELS.create
      }
      subtitle={
        numericStep === 4 && !draft.notify
          ? REVIEW_WITHOUT_REMINDER.subtitle
          : currentTitle?.subtitle || ''
      }
      accentColor={accentColor}
    />
  );

  const footer = (
    <View
      style={{ paddingBottom: ONBOARDING_FOOTER_BOTTOM_PADDING }}
      className="flex-row items-center justify-between px-5 pt-4 border-t border-black/[0.05] dark:border-white/[0.06] bg-white dark:bg-[#191A1D]">
      <Button
        variant="ghost"
        size="md"
        title={WIZARD_LABELS.back}
        onPress={handleBack}
        className="px-3"
        textClassName="font-psemibold text-neutral-500 dark:text-neutral-400"
        leftIcon={
          numericStep > 1 ? (
            <ChevronIcon
              direction="left"
              size={16}
              color={isDark ? '#9CA3AF' : '#6B7280'}
            />
          ) : undefined
        }
      />

      <Button
        variant="accent"
        size="md"
        accentColor={accentColor}
        title={
          numericStep < totalSteps
            ? numericStep === 4 && draft.notify
              ? 'Review'
              : 'Next'
            : WIZARD_LABELS.continue
        }
        onPress={handleNext}
        disabled={isNextDisabled}
        className="min-w-[120px] px-6"
        rightIcon={
          !isNextDisabled ? (
            <ChevronIcon
              direction="right"
              size={16}
              color={getContrastTextColor(accentColor)}
            />
          ) : undefined
        }
      />
    </View>
  );


  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={{ backgroundColor: Colors[currentTheme].background }}
      className="flex-1"
    >
      <KeyboardFormLayout
        header={progressHeader}
        footer={footer}
        footerBottomPadding={ONBOARDING_FOOTER_BOTTOM_PADDING}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        {numericStep === 1 && (
          <StepIdentity
            icon={draft.icon}
            onChangeIcon={(icon, color) => {
              updateDraft((d) => ({ ...d, icon, ...(color ? { color } : {}) }));
              if (color) {
                setActiveColor(color);
              }
            }}
            name={draft.name}
            onChangeName={(name) => updateDraft((d) => ({ ...d, name }))}
            description={draft.description}
            onChangeDescription={(description) =>
              updateDraft((d) => ({ ...d, description }))
            }
            color={draft.color}
            onChangeColor={(color) => {
              updateDraft((d) => ({ ...d, color }));
              setActiveColor(color);
            }}
          />
        )}

        {numericStep === 2 && (
          <StepSchedule
            timesOfDay={draft.times_of_day}
            onChangeTimesOfDay={(times_of_day) => {
              const defaultDates = getDefaultReminderTimesForSessions(times_of_day);
              updateDraft((d) => ({
                ...d,
                times_of_day,
                notify_times: defaultDates.map((date) => date.toISOString()),
              }));
            }}
            frequency={draft.frequency}
            onChangeFrequency={(frequency) =>
              updateDraft((d) => ({ ...d, frequency }))
            }
            targetDays={draft.target_days}
            onChangeTargetDays={(target_days) =>
              updateDraft((d) => ({ ...d, target_days }))
            }
            interval={draft.interval}
            onChangeInterval={(interval) =>
              updateDraft((d) => ({ ...d, interval }))
            }
            accentColor={accentColor}
          />
        )}

        {numericStep === 3 && (
          <StepGoal
            completionType={draft.completion_type}
            onChangeCompletionType={(completion_type) =>
              updateDraft((d) => ({ ...d, completion_type }))
            }
            plannedMinutes={draft.planned_time_minutes}
            onChangePlannedMinutes={(planned_time_minutes) =>
              updateDraft((d) => ({ ...d, planned_time_minutes }))
            }
            targetValue={draft.target_value}
            onChangeTargetValue={(target_value) =>
              updateDraft((d) => ({ ...d, target_value }))
            }
            targetUnit={draft.target_unit}
            onChangeTargetUnit={(target_unit) =>
              updateDraft((d) => ({ ...d, target_unit }))
            }
            accentColor={accentColor}
          />
        )}

        {numericStep === 4 && (
          <StepReminder
            notify={draft.notify}
            onChangeNotify={(notify) => updateDraft((d) => ({ ...d, notify }))}
            notifyTimes={draft.notify_times.map((t) => new Date(t))}
            onChangeNotifyTimes={(dates) =>
              updateDraft((d) => ({
                ...d,
                notify_times: dates.map((date) => date.toISOString()),
              }))
            }
            reminderMessage={draft.reminder_message}
            onChangeReminderMessage={(reminder_message) =>
              updateDraft((d) => ({ ...d, reminder_message }))
            }
            name={draft.name}
            accentColor={accentColor}
            icon={draft.icon}
            description={draft.description}
            color={draft.color}
            timesOfDay={draft.times_of_day}
            frequency={draft.frequency}
            targetDays={draft.target_days}
            interval={draft.interval}
            completionType={draft.completion_type}
            plannedMinutes={draft.planned_time_minutes}
            targetValue={draft.target_value}
            targetUnit={draft.target_unit}
            onJumpToStep={(s) => updateStep(`step${s}` as OnboardingStep)}
          />
        )}

        {numericStep === 5 && (
          <StepSummary
            icon={draft.icon}
            name={draft.name}
            description={draft.description}
            color={draft.color}
            timesOfDay={draft.times_of_day}
            frequency={draft.frequency}
            targetDays={draft.target_days}
            interval={draft.interval}
            completionType={draft.completion_type}
            plannedMinutes={draft.planned_time_minutes}
            targetValue={draft.target_value}
            targetUnit={draft.target_unit}
            notify={draft.notify}
            notifyTimes={draft.notify_times.map((t) => new Date(t))}
            reminderMessage={draft.reminder_message}
            accentColor={accentColor}
            onJumpToStep={(s) => updateStep(`step${s}` as OnboardingStep)}
          />
        )}
      </KeyboardFormLayout>
    </SafeAreaView>
  );
}
