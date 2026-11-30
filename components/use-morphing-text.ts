"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Troca de texto com crossfade mascarado por blur (técnica emil-design-eng):
 * o texto atual desfoca e esmaece por ~110ms, é substituído, e volta ao foco.
 * Use `className="morphable"` + o `morphing` retornado no elemento do texto.
 */
export function useMorphingText(initial: string) {
  const [text, setText] = useState(initial);
  const [morphing, setMorphing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const morph = useCallback((next: string) => {
    setMorphing(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setText(next);
      setMorphing(false);
    }, 110);
  }, []);

  /** Puts the text up at once, cancelling any morph in flight. */
  const show = useCallback((next: string) => {
    clearTimeout(timer.current);
    setText(next);
    setMorphing(false);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return { text, morphing, morph, show };
}

/**
 * A derived string shown through the same crossfade: whenever `value`
 * changes, the old text blurs out and the new one takes its place. A line
 * that clears is `leaving`: it fades all the way out before it goes.
 */
export function useMorphedValue(value: string) {
  const { text, morphing, morph, show } = useMorphingText(value);
  const last = useRef(value);
  useEffect(() => {
    if (last.current === value) return;
    last.current = value;
    // Nothing on screen to cross-fade from: the new line arrives with its row.
    if (!text) show(value);
    else morph(value);
  }, [value, text, morph, show]);
  return { text, morphing, leaving: morphing && !value };
}
