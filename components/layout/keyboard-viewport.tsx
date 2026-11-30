"use client";

import { useEffect } from "react";
import { keyboardViewportMetrics } from "@/lib/viewport-rules";

function isEditable(target: EventTarget | null): target is HTMLElement {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

type ScrollSnapshot = {
  windowX: number;
  windowY: number;
  containers: { element: HTMLElement; left: number; top: number }[];
};

/**
 * 手机端只同步可视视口，并在键盘打开时保持用户原来的滚动位置。
 * 不主动 scrollIntoView，避免输入法弹出后页面跳到顶部或被拉到输入框附近；
 * 用户可以继续手动上下滑动到想看的位置。
 */
export function KeyboardViewport() {
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    const isMobile =
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      (window.matchMedia("(max-width: 767px)").matches &&
        (navigator.maxTouchPoints > 0 || "ontouchstart" in window));
    if (!isMobile) return;

    let baselineHeight = viewport?.height ?? window.innerHeight;
    let keyboardOpen = false;
    let focusSnapshot: ScrollSnapshot | null = null;
    const restoreTimers = new Set<number>();
    const virtualKeyboard = (navigator as Navigator & {
      virtualKeyboard?: {
        boundingRect?: DOMRectReadOnly;
        addEventListener?: (type: string, listener: EventListener) => void;
        removeEventListener?: (type: string, listener: EventListener) => void;
      };
    }).virtualKeyboard;

    function isScrollable(element: HTMLElement) {
      const style = window.getComputedStyle(element);
      return (
        /(auto|scroll|overlay)/.test(style.overflowY) &&
        element.scrollHeight > element.clientHeight + 2
      );
    }

    function captureScroll(target: HTMLElement): ScrollSnapshot {
      const containers: ScrollSnapshot["containers"] = [];
      let parent = target.parentElement;
      while (parent && parent !== document.body) {
        if (isScrollable(parent)) {
          containers.push({ element: parent, left: parent.scrollLeft, top: parent.scrollTop });
        }
        parent = parent.parentElement;
      }
      return { windowX: window.scrollX, windowY: window.scrollY, containers };
    }

    function clearRestoreTimers() {
      for (const timer of restoreTimers) window.clearTimeout(timer);
      restoreTimers.clear();
    }

    function restoreScroll(snapshot: ScrollSnapshot) {
      window.scrollTo({ left: snapshot.windowX, top: snapshot.windowY, behavior: "auto" });
      for (const item of snapshot.containers) {
        if (!item.element.isConnected) continue;
        item.element.scrollTo({ left: item.left, top: item.top, behavior: "auto" });
      }
    }

    function scheduleRestore(snapshot: ScrollSnapshot) {
      clearRestoreTimers();
      // Android 可能在键盘动画结束时才执行一次默认滚动，分两次恢复原位置。
      for (const delay of [0, 260, 560]) {
        const timer = window.setTimeout(() => {
          restoreTimers.delete(timer);
          restoreScroll(snapshot);
        }, delay);
        restoreTimers.add(timer);
      }
    }

    function updateViewport() {
      const currentViewport = window.visualViewport;
      const virtualKeyboardHeight = virtualKeyboard?.boundingRect?.height ?? 0;
      const visualHeight = Math.min(
        currentViewport?.height ?? window.innerHeight,
        Math.max(1, window.innerHeight - virtualKeyboardHeight)
      );
      const offsetTop = currentViewport?.offsetTop ?? 0;
      baselineHeight = Math.max(baselineHeight, visualHeight);
      const metrics = keyboardViewportMetrics(
        window.innerHeight,
        visualHeight,
        offsetTop,
        baselineHeight
      );
      keyboardOpen = metrics.keyboardOpen;
      root.style.setProperty("--visual-viewport-height", `${metrics.height}px`);
      root.style.setProperty("--visual-viewport-offset-top", `${metrics.offsetTop}px`);
      root.style.setProperty("--keyboard-inset", `${metrics.keyboardInset}px`);
      root.dataset.keyboardOpen = metrics.keyboardOpen ? "true" : "false";
    }

    function onPointerDown(event: PointerEvent) {
      if (isEditable(event.target)) {
        focusSnapshot = captureScroll(event.target as HTMLElement);
      } else if (keyboardOpen) {
        // 用户开始手动滑动/点击页面时，停止后续恢复，尊重用户的位置。
        clearRestoreTimers();
        focusSnapshot = null;
      }
    }

    function onFocus(event: FocusEvent) {
      if (!isEditable(event.target)) return;
      const target = event.target as HTMLElement;
      const snapshot = focusSnapshot ?? captureScroll(target);
      focusSnapshot = null;
      scheduleRestore(snapshot);
      updateViewport();
    }

    function onFocusOut() {
      const timer = window.setTimeout(() => {
        restoreTimers.delete(timer);
        updateViewport();
      }, 180);
      restoreTimers.add(timer);
    }

    function onOrientationChange() {
      baselineHeight = window.visualViewport?.height ?? window.innerHeight;
      updateViewport();
    }

    updateViewport();
    viewport?.addEventListener("resize", updateViewport);
    viewport?.addEventListener("scroll", updateViewport);
    virtualKeyboard?.addEventListener?.("geometrychange", updateViewport);
    window.addEventListener("resize", updateViewport);
    window.addEventListener("orientationchange", onOrientationChange);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onFocusOut);

    return () => {
      clearRestoreTimers();
      viewport?.removeEventListener("resize", updateViewport);
      viewport?.removeEventListener("scroll", updateViewport);
      virtualKeyboard?.removeEventListener?.("geometrychange", updateViewport);
      window.removeEventListener("resize", updateViewport);
      window.removeEventListener("orientationchange", onOrientationChange);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onFocusOut);
      delete root.dataset.keyboardOpen;
      root.style.removeProperty("--visual-viewport-height");
      root.style.removeProperty("--visual-viewport-offset-top");
      root.style.removeProperty("--keyboard-inset");
    };
  }, []);

  return null;
}
