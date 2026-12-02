// Button — the elements layer, per D2.
//
// Four variants, matching the four the design system defines. No size prop:
// the 44px minimum touch target is the floor and there is no case yet for
// anything above it. Adding one later is additive; guessing at one now would
// put an untested shape in every screen.
//
// Deliberately unmarked by 'use client'. It holds no state and calls no hook,
// so it renders in a server component and inherits the client boundary of any
// consumer that passes an onClick.

import styles from './Button.module.css';

const VARIANTS = {
  primary: styles.primary,
  accent: styles.accent,
  outline: styles.outline,
  quiet: styles.quiet,
};

// `as` renders the same box as something else — a link that should look like
// the action it leads to, such as "Log in" on a confirmation screen. `loading`
// disables the button and announces it as busy, so a slow request on mobile
// data cannot be submitted twice.
export function Button({
  as: Element = 'button',
  variant = 'primary',
  block = false,
  loading = false,
  disabled,
  type = 'button',
  className,
  children,
  ...props
}) {
  const classes = [styles.button, VARIANTS[variant] ?? VARIANTS.primary];
  if (block) classes.push(styles.block);
  if (className) classes.push(className);

  // Explicit `type`, because a bare <button> inside a form defaults to submit
  // and silently posts it — a footgun worth closing once here rather than at
  // every call site. Only a real button takes one.
  const buttonProps =
    Element === 'button' ? { type, disabled: disabled || loading } : undefined;

  return (
    <Element
      className={classes.join(' ')}
      aria-busy={loading || undefined}
      {...buttonProps}
      {...props}
    >
      {loading ? <span className={styles.spinner} aria-hidden="true" /> : null}
      {children}
    </Element>
  );
}
