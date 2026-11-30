import Feather from "@react-native-vector-icons/feather";
import { useColorScheme } from "nativewind";
import { useState } from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";
import { inr } from "@/components/card/OfferPrice";
import type { ItemAccessPlans } from "@/hooks/useItemAccessPlans";
import { themeColors } from "@/constants/theme";
import {
  accessLengthLabel,
  accessPlanDiscount,
  accessPlanPrice,
  formatAccessDate,
  planKey,
  type AccessPlan,
} from "@/types/accessPlans";

type CardsProps = {
  plans: AccessPlan[];
  current: AccessPlan | null;
  onChoose: (planId: number | null) => void;
};

const PlanCards = ({ plans, current, onChoose }: CardsProps) => (
  <View className="flex-row gap-2" accessibilityRole="radiogroup" accessibilityLabel="Access period">
    {plans.map((plan) => {
      const checked = current !== null && planKey(current) === planKey(plan);
      const discounted = accessPlanDiscount(plan) !== null;
      return (
        <TouchableOpacity
          key={planKey(plan)}
          onPress={() => onChoose(plan.id)}
          accessibilityRole="radio"
          accessibilityState={{ checked }}
          activeOpacity={0.8}
          className={`flex-1 rounded-xl border px-3 py-2.5 ${
            checked
              ? "border-primary-deep bg-primary-tint dark:border-primary-light dark:bg-primary-night"
              : "border-line bg-paper dark:border-night-line dark:bg-night-raised"
          }`}
        >
          <Text
            numberOfLines={1}
            className={`text-[13px] font-extrabold ${
              checked ? "text-primary-deep dark:text-primary-light" : "text-ink dark:text-white"
            }`}
          >
            {accessLengthLabel(plan.months)}
          </Text>
          <Text className="mt-1 text-base font-extrabold text-ink dark:text-white">
            {inr(accessPlanPrice(plan))}
          </Text>
          {discounted ? (
            <Text className="text-xs font-semibold text-ink-soft dark:text-night-soft line-through">
              {inr(plan.price)}
            </Text>
          ) : null}
        </TouchableOpacity>
      );
    })}
  </View>
);

type PickerProps = {
  access: ItemAccessPlans;
  className?: string;
};

/**
 * The access periods on sale, above the price bar. One plan only notes a time
 * limit; more show choice cards whose pick the price bar and buy button use.
 * An ended purchase says so first.
 */
export const AccessPlanPicker = ({ access, className }: PickerProps) => {
  const { colorScheme } = useColorScheme();
  const c = themeColors(colorScheme);
  const { plans, plan, multiple, ended } = access;
  const single = plans.length === 1 ? plans[0] : null;
  if (!ended && plans.length === 0) return null;
  if (!ended && single && single.months === null) return null;

  return (
    <View className={className}>
      {ended && access.access.expiresAt ? (
        <View className="mb-3 rounded-xl bg-peach-tint dark:bg-peach-night px-4 py-3 flex-row items-center">
          <Feather name="clock" size={16} color={colorScheme === "dark" ? "#F7A982" : "#B23A1C"} />
          <Text className="ml-2 flex-1 text-sm font-semibold text-peach dark:text-peach-light">
            Your access ended on {formatAccessDate(access.access.expiresAt)}. Buy again to continue.
          </Text>
        </View>
      ) : null}
      {multiple ? (
        <>
          <Text className="mb-2 text-sm font-extrabold text-ink dark:text-white">
            Choose your access period
          </Text>
          <PlanCards plans={plans} current={plan} onChoose={access.choose} />
        </>
      ) : single && single.months !== null ? (
        <View className="flex-row items-center">
          <Feather name="calendar" size={15} color={c.inkSoft} />
          <Text className="ml-2 text-sm font-semibold text-ink-soft dark:text-night-soft">
            Access for {accessLengthLabel(single.months)}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

type UntilProps = {
  access: ItemAccessPlans;
  onExtend: (planId: number | null) => void;
  pending?: boolean;
  className?: string;
};

/** For a student with time-limited access: when it ends, and a way to extend it. */
export const AccessUntil = ({ access, onExtend, pending, className }: UntilProps) => {
  const { colorScheme } = useColorScheme();
  const c = themeColors(colorScheme);
  const [open, setOpen] = useState(false);
  const { plans, plan, renewable } = access;
  if (!renewable || !access.access.expiresAt) return null;

  return (
    <View
      className={`rounded-xl border border-line dark:border-night-line bg-paper dark:bg-night-raised px-4 py-3 ${className ?? ""}`}
    >
      <View className="flex-row items-center">
        <Feather name="calendar" size={16} color={c.inkSoft} />
        <Text className="ml-2 flex-1 text-sm text-ink dark:text-white">
          Access until{" "}
          <Text className="font-extrabold">{formatAccessDate(access.access.expiresAt)}</Text>
        </Text>
        {plans.length > 0 && !open ? (
          <TouchableOpacity onPress={() => setOpen(true)} hitSlop={8}>
            <Text className="text-sm font-extrabold text-primary-deep dark:text-primary-light">
              Extend
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {open && plan ? (
        <View className="mt-3">
          {plans.length > 1 ? (
            <PlanCards plans={plans} current={plan} onChoose={access.choose} />
          ) : (
            <Text className="text-sm font-semibold text-ink dark:text-white">
              {accessLengthLabel(plan.months)} for {inr(accessPlanPrice(plan))}
            </Text>
          )}
          <Text className="mt-2 text-xs text-ink-soft dark:text-night-soft">
            The new period starts when your current access ends.
          </Text>
          <View className="mt-3 flex-row items-center">
            <TouchableOpacity
              onPress={() => onExtend(plan.id)}
              disabled={pending}
              className="h-10 px-4 rounded-lg bg-primary-deep items-center justify-center disabled:opacity-60"
            >
              {pending ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text className="text-white text-sm font-extrabold">Extend access</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setOpen(false)}
              disabled={pending}
              className="h-10 px-4 ml-2 items-center justify-center"
            >
              <Text className="text-sm font-bold text-ink-soft dark:text-night-soft">Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}
    </View>
  );
};

type EndsProps = {
  expiresAt: string | null | undefined;
  now: number;
  onRenew: () => void;
};

/** On a library card: when time-limited access ends, or that it has ended, with Renew. */
export const AccessEndsNote = ({ expiresAt, now, onRenew }: EndsProps) => {
  const { colorScheme } = useColorScheme();
  const c = themeColors(colorScheme);
  if (!expiresAt) return null;
  const active = new Date(expiresAt).getTime() > now;

  if (active) {
    return (
      <View className="flex-row items-center mt-1.5">
        <Feather name="calendar" size={12} color={c.inkSoft} />
        <Text className="ml-1 text-xs text-ink-soft dark:text-night-soft">
          Access until {formatAccessDate(expiresAt)}
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-row items-center mt-1.5 flex-wrap">
      <View className="flex-row items-center rounded-full bg-peach-tint dark:bg-peach-night px-2 py-0.5">
        <Feather name="clock" size={11} color={colorScheme === "dark" ? "#F7A982" : "#B23A1C"} />
        <Text className="ml-1 text-[11px] font-bold text-peach dark:text-peach-light">
          Access ended {formatAccessDate(expiresAt)}
        </Text>
      </View>
      <TouchableOpacity onPress={onRenew} hitSlop={8} className="ml-2">
        <Text className="text-xs font-extrabold text-primary-deep dark:text-primary-light">Renew</Text>
      </TouchableOpacity>
    </View>
  );
};
