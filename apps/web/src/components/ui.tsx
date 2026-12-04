import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

export const cn = (...classes: Array<string | false | null | undefined>) =>
  classes.filter(Boolean).join(' ');

type Variant = 'primary' | 'dark' | 'outline' | 'ghost' | 'link';

const PILL = 'h-12 rounded-full px-6';

/**
 * Pass colours through a variant, not `className`: both would set the same utilities
 * and the stylesheet order, not the class order, decides which wins.
 */
const VARIANTS: Record<Variant, string> = {
  primary: `${PILL} bg-cream text-ink hover:bg-white`,
  /** For light surfaces (over the world). */
  dark: `${PILL} bg-ink text-cream shadow-lg shadow-ink/20 hover:bg-ink-2`,
  outline: `${PILL} border border-white/15 text-cream hover:bg-white/5`,
  ghost: `${PILL} text-muted hover:text-cream`,
  /** Inline text action, no padding (e.g. "Resend code"). */
  link: 'rounded-md text-muted text-sm hover:text-cream',
};

export function Button({
  variant = 'primary',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex items-center justify-center gap-2 font-semibold transition',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream',
        'disabled:cursor-not-allowed disabled:opacity-40',
        VARIANTS[variant],
        className,
      )}
      {...props}
    />
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'h-12 w-full rounded-2xl border border-white/10 bg-ink-3 px-4 text-cream',
        'placeholder:text-muted/60 focus:border-cream/60 focus:outline-none',
        className,
      )}
      {...props}
    />
  );
}

/** The dark dialog surface used for sign-in and, later, the character editor. */
export function Panel({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-[28px] border border-white/5 bg-ink p-7 text-cream shadow-2xl shadow-ink/30 sm:p-10',
        className,
      )}
      {...props}
    />
  );
}

/** Light floating surface used over the world (greeting card, top bar). */
export function Glass({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-3xl border border-white/60 bg-paper/85 text-ink shadow-lg shadow-ink/10 backdrop-blur-md',
        className,
      )}
      {...props}
    />
  );
}

export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-sm text-[#f2a593]">
      {children}
    </p>
  );
}

export function Notice({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p role="status" className="text-sm text-sage">
      {children}
    </p>
  );
}
