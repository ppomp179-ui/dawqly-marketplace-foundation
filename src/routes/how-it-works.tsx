import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Store,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { useLocale } from "@/contexts/locale-context";
import { createPageHead } from "@/lib/seo";

export const Route = createFileRoute("/how-it-works")({
  head: () =>
    createPageHead({
      title: { ar: "كيف يعمل ذوقلي؟ | DAWQLY", en: "How DAWQLY works" },
      description: {
        ar: "تعرّف على رؤية ذوقلي: اكتشف المطاعم، خصّص وجبتك، ثم اطلب في النسخة التشغيلية المستقبلية. نموذج بصري دون طلبات حقيقية.",
        en: "Learn the DAWQLY vision: discover restaurants, customize your meal, and order in the future operational version. Visual prototype only.",
      },
    }),
  component: HowItWorksPage,
});

export function HowItWorksPage() {
  const { t, locale } = useLocale();
  const Arrow = locale === "ar" ? ArrowLeft : ArrowRight;
  const icons = [Search, SlidersHorizontal, ShoppingBag];

  return (
    <main>
      <section className="border-b border-border bg-secondary/55">
        <div className="container-shell py-14 md:py-24">
          <p className="eyebrow">{t.howEyebrow}</p>
          <h1 className="mt-5 max-w-4xl text-4xl font-bold leading-tight text-primary md:text-6xl">
            {t.howTitle}
          </h1>
          <p className="mt-6 max-w-2xl text-sm leading-8 text-muted-foreground md:text-base">
            {t.howBody}
          </p>
        </div>
      </section>

      <section className="container-shell py-14 md:py-24">
        <div className="grid gap-6 md:grid-cols-3">
          {t.steps.map((step, index) => {
            const Icon = icons[index] ?? Search;
            return (
              <article
                key={step.title}
                className="rounded-3xl border border-border bg-card p-7 shadow-card md:p-9"
              >
                <div className="flex items-center justify-between">
                  <span className="flex size-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-foreground">
                    <Icon className="size-5" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className="text-sm font-bold text-muted-foreground" dir="ltr">
                    0{index + 1} / 03
                  </span>
                </div>
                <h2 className="mt-8 text-2xl font-bold text-primary">{step.title}</h2>
                <p className="mt-4 text-sm leading-7 text-muted-foreground">{step.body}</p>
              </article>
            );
          })}
        </div>
        <Button asChild variant="hero" size="lg" className="mt-8 h-12 px-6">
          <Link to="/restaurants">
            {t.howStepAction}
            <Arrow aria-hidden="true" />
          </Link>
        </Button>
      </section>

      <section id="future" className="scroll-mt-28 border-y border-border bg-card">
        <div className="container-shell grid gap-10 py-14 md:py-20 lg:grid-cols-2 lg:gap-20">
          <div>
            <p className="eyebrow">{t.plannedCapability}</p>
            <h2 className="mt-4 text-3xl font-bold leading-tight md:text-5xl">{t.futureTitle}</h2>
            <p className="mt-5 text-sm leading-8 text-muted-foreground md:text-base">
              {t.futureBody}
            </p>
          </div>
          <ul className="space-y-3">
            {t.futureItems.map((item) => (
              <li
                key={item}
                className="flex items-start gap-3 rounded-2xl border border-border bg-background p-5 text-sm font-semibold leading-7"
              >
                <span className="mt-1 flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
                  <Check className="size-3.5" aria-hidden="true" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="partner" className="scroll-mt-28 container-shell py-14 md:py-24">
        <div className="grid overflow-hidden rounded-3xl bg-primary text-primary-foreground lg:grid-cols-[0.75fr_1.25fr]">
          <div className="flex items-center justify-center border-b border-primary-foreground/10 bg-primary-foreground/5 p-10 lg:border-b-0 lg:border-e">
            <Store className="size-24 text-accent" strokeWidth={1} aria-hidden="true" />
          </div>
          <div className="p-7 md:p-12">
            <p className="text-xs font-bold text-accent">{t.partnerEyebrow}</p>
            <h2 className="mt-4 text-3xl font-bold leading-tight md:text-4xl">
              {t.partnerHowTitle}
            </h2>
            <p className="mt-5 max-w-2xl text-sm leading-8 text-primary-foreground/75">
              {t.partnerHowBody}
            </p>
            <p
              role="status"
              className="mt-7 inline-flex min-h-11 items-center rounded-xl border border-primary-foreground/15 bg-primary-foreground/5 px-5 py-3 text-sm font-semibold leading-6 text-primary-foreground/75"
            >
              {t.partnerDisabled}
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
