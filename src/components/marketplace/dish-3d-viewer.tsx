import { RotateCcw, RotateCw } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { useLocale } from "@/contexts/locale-context";

export function Dish3DViewer({ src, alt }: { src: string; alt: string }) {
  const { locale } = useLocale();
  const isArabic = locale === "ar";
  const [rotation, setRotation] = useState({ x: -6, y: 0 });
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
  } | null>(null);

  const copy = {
    title: isArabic ? "معاينة ثلاثية الأبعاد توضيحية" : "Illustrative 3D preview",
    hint: isArabic
      ? "اسحب الصورة أو استخدم الأسهم لتدويرها."
      : "Drag the photo or use the arrows to rotate it.",
    rotateStart: isArabic ? "تدوير لليمين" : "Rotate right",
    rotateEnd: isArabic ? "تدوير لليسار" : "Rotate left",
    reset: isArabic ? "إعادة ضبط" : "Reset",
  };

  function turn(deltaY: number) {
    setRotation((current) => ({
      x: current.x,
      y: Math.max(-60, Math.min(60, current.y + deltaY)),
    }));
  }

  return (
    <figure className="mt-4">
      <div
        role="application"
        aria-label={`${copy.title}: ${alt}`}
        tabIndex={0}
        onPointerDown={(event) => {
          (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
          dragRef.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            baseX: rotation.x,
            baseY: rotation.y,
          };
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current;
          if (!drag || drag.pointerId !== event.pointerId) return;
          const nextY = Math.max(
            -60,
            Math.min(60, drag.baseY + (event.clientX - drag.startX) * 0.4),
          );
          const nextX = Math.max(
            -30,
            Math.min(30, drag.baseX - (event.clientY - drag.startY) * 0.2),
          );
          setRotation({ x: nextX, y: nextY });
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") {
            event.preventDefault();
            turn(-10);
          } else if (event.key === "ArrowRight") {
            event.preventDefault();
            turn(10);
          } else if (event.key === "Home") {
            event.preventDefault();
            setRotation({ x: -6, y: 0 });
          }
        }}
        className="relative mx-auto flex h-52 w-full max-w-xs cursor-grab touch-none select-none items-center justify-center rounded-2xl bg-gradient-to-b from-secondary to-background outline-none focus-visible:ring-2 focus-visible:ring-primary active:cursor-grabbing"
        style={{ perspective: "900px" }}
      >
        <img
          src={src}
          alt={alt}
          draggable={false}
          className="h-40 w-40 rounded-full object-cover shadow-lift transition-transform duration-100 will-change-transform"
          style={{
            transform: `rotateX(${rotation.x}deg) rotateY(${rotation.y}deg)`,
          }}
        />
      </div>
      <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-accent">
          {copy.title}
          <span className="mt-1 block font-normal text-muted-foreground">{copy.hint}</span>
        </p>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => turn(-15)}
            aria-label={copy.rotateEnd}
          >
            <RotateCcw aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => turn(15)}
            aria-label={copy.rotateStart}
          >
            <RotateCw aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setRotation({ x: -6, y: 0 })}
          >
            {copy.reset}
          </Button>
        </div>
      </figcaption>
      <p className="sr-only">
        {isArabic
          ? "الصورة توضيحية وليست نموذجًا مجسمًا حقيقيًا للطبق."
          : "The photo is illustrative and not a real 3D scan of the dish."}
      </p>
    </figure>
  );
}
