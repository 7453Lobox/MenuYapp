import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

type Kind = "up" | "card" | "left" | "pop" | "photo";

export function Reveal({ children, kind = "up", delay = 0, className = "", as: Tag = "div" }: {
  children: ReactNode; kind?: Kind; delay?: number; className?: string; as?: "div" | "section" | "article" | "li";
}) {
  const ref = useRef<HTMLElement | null>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }),
      { threshold: 0.15, rootMargin: "0px 0px -6% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag
      ref={ref as never}
      className={`rv rv-${kind} ${shown ? "in" : ""} ${className}`}
      style={{ "--d": `${delay}ms` } as CSSProperties}
    >
      {children}
    </Tag>
  );
}
