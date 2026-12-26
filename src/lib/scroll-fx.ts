import { useLayoutEffect } from "react";

/**
 * Scroll animations for the public page (GSAP + ScrollTrigger, loaded only in the browser):
 * parallax layers, pinned steps, expanding photo and the horizontal rice rail.
 * Everything is skipped when the visitor prefers reduced motion; on phones the pinned
 * steps and the rail fall back to normal scrolling (CSS handles that layout).
 */
export function useScrollFx() {
  // Layout effect: its cleanup runs before React removes the page, so pins are undone first.
  useLayoutEffect(() => {
    let revert: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      ScrollTrigger.config({ ignoreMobileResize: true });
      const mm = gsap.matchMedia();

      mm.add(
        {
          desktop: "(min-width: 900px) and (prefers-reduced-motion: no-preference)",
          mobile: "(max-width: 899px) and (prefers-reduced-motion: no-preference)",
        },
        (ctx) => {
          const desktop = !!ctx.conditions?.["desktop"];
          document.documentElement.classList.add("fx-on");

          // PARALLAX · each [data-speed] layer drifts at its own pace inside its [data-parallax] section.
          gsap.utils.toArray<HTMLElement>("[data-speed]").forEach((el) => {
            const speed = Number(el.dataset["speed"] ?? 0.2) * (desktop ? 1 : 0.5);
            gsap.fromTo(el, { y: 0 }, {
              y: () => -speed * window.innerHeight,
              ease: "none",
              scrollTrigger: { trigger: el.closest("[data-parallax]") ?? el, start: "top top", end: "bottom top", scrub: true, invalidateOnRefresh: true },
            });
          });
          gsap.utils.toArray<HTMLElement>("[data-drift]").forEach((el) => {
            gsap.fromTo(el, { yPercent: -8 }, {
              yPercent: 8, ease: "none",
              scrollTrigger: { trigger: el.parentElement ?? el, start: "top bottom", end: "bottom top", scrub: true },
            });
          });

          // MARQUEE · the band slides a little further with the scroll.
          gsap.utils.toArray<HTMLElement>("[data-marquee]").forEach((el) => {
            gsap.fromTo(el, { xPercent: 0 }, { xPercent: -12, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } });
          });

          // PINNED · the section stays on screen while its steps play. Pins are created in page order,
          // because each one adds height to everything below it.
          const pins: (() => void)[] = [];
          const pinSteps = (steps: HTMLElement) => {
            const count = Number(steps.dataset["count"] ?? 3), pace = Number(steps.dataset["pace"] ?? 1);
            const st = ScrollTrigger.create({
              trigger: steps,
              start: "top top",
              end: () => `+=${window.innerHeight * (count - 0.4) * pace}`,
              pin: true,
              scrub: true,
              invalidateOnRefresh: true,
              onUpdate: (self) => {
                const i = Math.min(count - 1, Math.floor(self.progress * count));
                if (steps.dataset["step"] !== String(i)) steps.dataset["step"] = String(i);
                steps.style.setProperty("--p", String(self.progress));
              },
            });
            const go = (e: Event) => { e.preventDefault(); window.scrollTo({ top: st.start + ((Number((e as CustomEvent).detail) + 0.5) / count) * (st.end - st.start), behavior: "smooth" }); };
            steps.addEventListener("go-step", go);
            pins.push(() => steps.removeEventListener("go-step", go));
          };

          // EXPAND · the photo grows from a card to the full width of the screen.
          gsap.utils.toArray<HTMLElement>("[data-expand]").forEach((el) => {
            const inner = el.querySelector<HTMLElement>("[data-expand-img]");
            gsap.fromTo(el, { clipPath: desktop ? "inset(10% 16% 10% 16% round 48px)" : "inset(6% 6% 6% 6% round 28px)" }, {
              clipPath: "inset(0% 0% 0% 0% round 0px)", ease: "none",
              scrollTrigger: { trigger: el, start: "top 90%", end: "top 10%", scrub: true },
            });
            if (inner) gsap.fromTo(inner, { scale: 1.25 }, { scale: 1, ease: "none", scrollTrigger: { trigger: el, start: "top 90%", end: "bottom top", scrub: true } });
          });

          // HORIZONTAL · scrolling down moves the rice rail sideways.
          const pinRail = (rail: HTMLElement) => {
            const track = rail.querySelector<HTMLElement>("[data-track]");
            if (!track) return;
            const distance = () => Math.max(0, track.scrollWidth - window.innerWidth + 48);
            const bar = rail.querySelector<HTMLElement>("[data-rail-bar]");
            const counter = rail.querySelector<HTMLElement>("[data-rail-count]");
            const total = track.children.length;
            gsap.to(track, {
              x: () => -distance(),
              ease: "none",
              scrollTrigger: {
                trigger: rail, start: "top top", end: () => `+=${distance()}`, pin: true, scrub: 0.6, invalidateOnRefresh: true,
                onUpdate: (self) => {
                  if (bar) bar.style.transform = `scaleX(${Math.max(0.06, self.progress)})`;
                  if (counter) counter.textContent = String(Math.min(total, 1 + Math.round(self.progress * (total - 1)))).padStart(2, "0");
                },
              },
            });
          };
          if (desktop) gsap.utils.toArray<HTMLElement>("[data-steps], [data-rail]").forEach((el) => (el.matches("[data-rail]") ? pinRail(el) : pinSteps(el)));
          ScrollTrigger.sort();

          // Late images and fonts change heights: recompute the pinned distances once they arrive.
          let t = 0;
          const refresh = () => { window.clearTimeout(t); t = window.setTimeout(() => ScrollTrigger.refresh(), 120); };
          const imgs = Array.from(document.images).filter((img) => !img.complete);
          imgs.forEach((img) => img.addEventListener("load", refresh, { once: true }));
          window.addEventListener("load", refresh);
          void document.fonts?.ready.then(refresh);
          return () => {
            window.clearTimeout(t);
            pins.forEach((off) => off());
            imgs.forEach((img) => img.removeEventListener("load", refresh));
            window.removeEventListener("load", refresh);
            document.documentElement.classList.remove("fx-on");
          };
        },
      );
      revert = () => mm.revert();
    })();
    return () => { cancelled = true; revert?.(); };
  }, []);
}
