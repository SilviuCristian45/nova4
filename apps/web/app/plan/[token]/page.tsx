import type { Metadata } from "next";
import Link from "next/link";
import { Utensils } from "lucide-react";
import { Text } from "@/app/components/language-provider";
import { isValidShareToken, type MealPlanDocument } from "@/lib/coach/meal-plans";
import { serverApi } from "@/lib/api/server";
import { MealPlanViewer } from "@/app/components/meal-plan-viewer";
import { Empty, Screen, buttonClass } from "@/app/components/ui";

export const dynamic = "force-dynamic";

async function loadSharedPlan(token: string): Promise<MealPlanDocument | null> {
  if (!isValidShareToken(token)) return null;
  try {
    const plan = await serverApi<MealPlanDocument>(`/public/meal-plans/${encodeURIComponent(token)}`, {
      forwardCookies: false,
      skipAuthRefresh: true,
    });
    return {
      ...plan,
      assignedClientId: null,
      clientName: null,
      shareToken: null,
    };
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  const plan = await loadSharedPlan(token);
  return {
    title: plan ? `${plan.title} · RepLog` : "Plan alimentar · RepLog",
    robots: { index: false, follow: false },
  };
}

export default async function SharedMealPlanPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const plan = await loadSharedPlan(token);

  if (!plan) {
    return (
      <Screen width="read" back={false} title={<Text ro="Plan alimentar" en="Meal plan" />}>
        <Empty
          icon={Utensils}
          action={
            <Link href="/login" className={buttonClass({ variant: "secondary", size: "sm" })}>
              <Text ro="Deschide RepLog" en="Open RepLog" />
            </Link>
          }
        >
          <Text
            ro="Acest link nu este valid sau a fost dezactivat de antrenor."
            en="This link is invalid or has been revoked by the coach."
          />
        </Empty>
      </Screen>
    );
  }

  return (
    <Screen
      width="read"
      back={false}
      eyebrow={`REPLOG · ${plan.coachName.toUpperCase()}`}
      title={plan.title}
    >
      <MealPlanViewer plan={plan} publicPrintMode />
    </Screen>
  );
}
