import { MessageCircle, Send, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { useLocale } from "@/contexts/locale-context";
import type { Restaurant } from "@/data/restaurants";
import { answerMenuQuestion } from "@/lib/dish-assistant";
import { cn } from "@/lib/utils";

type ChatMessage = {
  id: number;
  role: "user" | "assistant";
  text: string;
};

export function MenuAssistant({ restaurant }: { restaurant: Restaurant }) {
  const { locale } = useLocale();
  const isArabic = locale === "ar";
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [nextId, setNextId] = useState(1);
  const inputRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const copy = {
    open: isArabic ? "مساعد ذوقلي" : "DAWQLY assistant",
    title: isArabic ? "مساعد القائمة" : "Menu assistant",
    subtitle: isArabic
      ? "يجيب من بيانات هذه القائمة فقط، بدون ذكاء اصطناعي خارجي."
      : "Answers from this menu's data only, with no external AI service.",
    placeholder: isArabic ? "اكتب سؤالك عن القائمة…" : "Ask about the menu…",
    send: isArabic ? "إرسال" : "Send",
    close: isArabic ? "إغلاق المساعد" : "Close assistant",
    chips: isArabic
      ? ["بكم التشكيلة؟", "ما الخيارات المتاحة؟", "ما الأرخص؟"]
      : ["How much is the mixed grill?", "What options are available?", "What is cheapest?"],
    welcome: isArabic
      ? `مرحبًا! أنا مساعد ${restaurant.name.ar}. اسألني عن الأسعار أو المكونات أو الخيارات.`
      : `Hello! I am the ${restaurant.name.en} assistant. Ask me about prices, ingredients or options.`,
  };

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open || !logRef.current) return;
    logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [messages, open]);

  function ask(rawQuestion: string) {
    const trimmed = rawQuestion.trim();
    if (!trimmed) return;
    const answer = answerMenuQuestion(trimmed, restaurant, locale);
    setMessages((current) => [
      ...current,
      { id: nextId, role: "user", text: trimmed },
      { id: nextId + 1, role: "assistant", text: answer.text },
    ]);
    setNextId((current) => current + 2);
    setQuestion("");
  }

  if (!open) {
    return (
      <div className="fixed bottom-5 end-5 z-40">
        <Button
          variant="hero"
          className="rounded-full shadow-lift"
          onClick={() => setOpen(true)}
          aria-label={copy.open}
        >
          <Sparkles aria-hidden="true" />
          {copy.open}
        </Button>
      </div>
    );
  }

  return (
    <div className="fixed inset-x-3 bottom-3 z-40 sm:inset-x-auto sm:bottom-5 sm:end-5 sm:w-96">
      <section
        role="dialog"
        aria-label={copy.title}
        className="flex max-h-[75vh] flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-lift"
      >
        <header className="flex items-start justify-between gap-3 border-b border-border bg-secondary/60 p-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <MessageCircle className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-primary">{copy.title}</h2>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{copy.subtitle}</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setOpen(false)}
            aria-label={copy.close}
          >
            <X aria-hidden="true" />
          </Button>
        </header>

        <div ref={logRef} className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
          <p
            className={cn(
              "max-w-[90%] whitespace-pre-line rounded-2xl bg-secondary px-3.5 py-2.5 text-xs leading-6 text-secondary-foreground",
            )}
          >
            {copy.welcome}
          </p>
          {messages.map((message) => (
            <p
              key={message.id}
              className={cn(
                "max-w-[90%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-xs leading-6",
                message.role === "user"
                  ? "ms-auto bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground",
              )}
            >
              {message.text}
            </p>
          ))}
        </div>

        <div className="border-t border-border p-3">
          <div className="mb-3 flex flex-wrap gap-2">
            {copy.chips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => ask(chip)}
                className="rounded-full border border-border bg-background px-3 py-1.5 text-[11px] font-semibold text-foreground transition-colors hover:border-primary/50"
              >
                {chip}
              </button>
            ))}
          </div>
          <form
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              ask(question);
            }}
          >
            <label htmlFor="menu-assistant-input" className="sr-only">
              {copy.placeholder}
            </label>
            <input
              ref={inputRef}
              id="menu-assistant-input"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder={copy.placeholder}
              className="h-10 flex-1 rounded-xl border border-input bg-background px-3 text-sm outline-none focus-visible:border-primary"
            />
            <Button type="submit" size="icon" variant="hero" aria-label={copy.send}>
              <Send aria-hidden="true" className="rtl:-scale-x-100" />
            </Button>
          </form>
        </div>
      </section>
    </div>
  );
}
