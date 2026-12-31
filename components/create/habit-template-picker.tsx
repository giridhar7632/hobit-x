import * as Haptics from 'expo-haptics';
import { useQuery } from 'meridian-lite';
import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { getHabitColor } from '@/constants/habit-colors';
import {
  HABIT_TEMPLATES,
  HabitTemplate,
  TEMPLATE_CATEGORIES,
} from '@/constants/habit-templates';
import { ChevronIcon, PlusIcon, renderHabitIcon, SparklesIcon } from '@/constants/icons';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { getHabits } from '@/utils/actions';

export interface HabitTemplatePickerProps {
  onSelectTemplate: (template: HabitTemplate) => void;
  onSelectCustom: () => void;
  accentColor?: string;
  showCustomOption?: boolean;
}

const ALL_CATEGORIES = ['All', ...TEMPLATE_CATEGORIES] as const;

export function HabitTemplatePicker({
  onSelectTemplate,
  onSelectCustom,
  accentColor = '#4655E0',
  showCustomOption = true,
}: HabitTemplatePickerProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const chipBgActive = isDark ? '#FFFFFF' : '#11181C';
  const chipTextActive = isDark ? '#11181C' : '#FFFFFF';
  const chipBgInactive = isDark ? '#222326' : '#F3F4F6';
  const chipTextInactive = isDark ? '#A1A1AA' : '#71717A';
  const countTextActive = isDark ? 'rgba(17, 24, 28, 0.75)' : 'rgba(255, 255, 255, 0.8)';
  const countTextInactive = isDark ? '#71717A' : '#9CA3AF';

  // Fetch existing habits to avoid showing already created ones
  const { data: habits } = useQuery({
    queryKey: ['habits'],
    queryFn: getHabits,
  });

  const existingHabitNames = useMemo(() => {
    if (!habits || !Array.isArray(habits)) return new Set<string>();
    return new Set(habits.map((h: any) => h.name?.trim().toLowerCase()));
  }, [habits]);

  // Filter templates by category and exclude already added
  const activeTemplates = useMemo(() => {
    return HABIT_TEMPLATES.filter((t) => {
      if (existingHabitNames.has(t.name.trim().toLowerCase())) return false;
      if (selectedCategory !== 'All' && t.category !== selectedCategory) return false;
      return true;
    });
  }, [selectedCategory, existingHabitNames]);

  const getCategoryCount = (category: string) => {
    return HABIT_TEMPLATES.filter((t) => {
      if (existingHabitNames.has(t.name.trim().toLowerCase())) return false;
      if (category !== 'All' && t.category !== category) return false;
      return true;
    }).length;
  };

  return (
    <View className="w-full">
      {showCustomOption && (
        <>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              onSelectCustom();
            }}
            className="w-full flex-row items-center p-4 rounded-2xl border border-primary/20 bg-primary/5 dark:bg-primary/10 mb-6 shadow-sm shadow-primary/5"
          >
            <View
              style={{ backgroundColor: '#4655E0' }}
              className="w-12 h-12 rounded-xl items-center justify-center mr-3.5 shadow-sm"
            >
              <PlusIcon size={22} color="#FFFFFF" />
            </View>

            <View className="flex-1 pr-2">
              <Text className="text-base font-pbold text-neutral-900 dark:text-neutral-100 mb-0.5">
                Create Custom Habit
              </Text>
              <Text className="text-xs font-pregular text-neutral-500 dark:text-neutral-400">
                Start from a blank habit
              </Text>
            </View>

            <ChevronIcon direction="right" size={18} color="#4655E0" />
          </TouchableOpacity>

          <View className="flex-row items-center mb-4">
            <View className="flex-1 h-[1px] bg-black/5 dark:bg-white/10" />
            <Text className="px-3 text-xs font-psemibold tracking-wider uppercase text-neutral-500 dark:text-neutral-400">
              Or start with a template
            </Text>
            <View className="flex-1 h-[1px] bg-black/5 dark:bg-white/10" />
          </View>
        </>
      )}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingBottom: 16 }}
      >
        {ALL_CATEGORIES.map((cat) => {
          const isSelected = selectedCategory === cat;
          const count = getCategoryCount(cat);

          return (
            <TouchableOpacity
              key={cat}
              activeOpacity={0.7}
              onPress={() => {
                Haptics.selectionAsync();
                setSelectedCategory(cat);
              }}
              style={{
                backgroundColor: isSelected ? chipBgActive : chipBgInactive,
              }}
              className="px-4 min-h-[40px] rounded-xl border border-black/[0.04] dark:border-white/[0.04] items-center justify-center flex-row gap-1.5"
            >
              <Text
                style={{ color: isSelected ? chipTextActive : chipTextInactive }}
                className="font-pbold text-[13px]"
              >
                {cat}
              </Text>
              <Text
                style={{
                  color: isSelected ? countTextActive : countTextInactive,
                }}
                className="text-xs font-psemibold"
              >
                {count}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View className="gap-3">
        {activeTemplates.length > 0 ? (
          activeTemplates.map((template) => {
            const colorDef = getHabitColor(template.color);
            const iconBg = isDark
              ? colorDef.pastelBgDark
              : colorDef.pastelBg;

            return (
              <TouchableOpacity
                key={template.id}
                activeOpacity={0.8}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  onSelectTemplate(template);
                }}
                className="flex-row items-center p-3.5 rounded-2xl border border-black/5 dark:border-white/10 bg-white dark:bg-[#1F2023] shadow-sm shadow-black/5"
              >
                <View
                  style={{ backgroundColor: iconBg }}
                  className="w-12 h-12 rounded-xl items-center justify-center mr-3.5"
                >
                  {renderHabitIcon(template.icon, '#1C1C1E', 26)}
                </View>

                <View className="flex-1 pr-2">
                  <Text className="text-base font-psemibold text-neutral-900 dark:text-neutral-100 mb-0.5">
                    {template.name}
                  </Text>
                  <Text
                    className="text-xs font-pregular text-neutral-500 dark:text-neutral-400"
                    numberOfLines={1}
                  >
                    {template.description}
                  </Text>
                </View>

                <View
                  style={{
                    backgroundColor: isDark
                      ? `${colorDef.accent}25`
                      : `${colorDef.accent}15`,
                  }}
                  className="w-8 h-8 rounded-full items-center justify-center"
                >
                  <Text
                    style={{ color: colorDef.accent }}
                    className="text-lg font-pbold leading-none"
                  >
                    +
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })
        ) : (
          <View className="p-6 items-center justify-center rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-white/5">
            <View className="mb-2" importantForAccessibility="no-hide-descendants">
              <SparklesIcon size={24} color={isDark ? Colors.dark.textMuted : Colors.light.textMuted} />
            </View>
            <Text className="text-sm font-psemibold text-neutral-800 dark:text-neutral-200 text-center mb-1">
              All habits added
            </Text>
            <Text className="text-xs font-pregular text-neutral-500 dark:text-neutral-400 text-center">
              {selectedCategory === 'All'
                ? "You've added every template in this list."
                : `You've added every ${selectedCategory} template.`}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}
