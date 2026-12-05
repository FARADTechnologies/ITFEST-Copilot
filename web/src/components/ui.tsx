// Small primitives: buttons, switch, tooltip, card, section heading, kbd.
import NumberFlow from "@number-flow/react";
import { Switch as SwitchPrim, Tooltip as TooltipPrim } from "radix-ui";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { forwardRef } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "outline" | "danger";
type Size = "xs" | "sm" | "md" | "icon" | "icon-sm";

const VARIANT: Record<Variant, string> = {
  primary: "bg-ink text-bg hover:bg-ink-2 shadow-[0_1px_2px_rgb(0_0_0/0.12)]",
  secondary: "bg-surface-2 text-ink hover:bg-surface-3",
  ghost: "text-ink-2 hover:bg-surface-2 hover:text-ink",
  outline: "bg-surface text-ink shadow-[inset_0_0_0_1px_var(--line-2)] hover:bg-surface-2",
  danger: "bg-urgent text-white hover:opacity-90",
};
const SIZE: Record<Size, string> = {
  xs: "h-7 px-2.5 text-xs gap-1.5 rounded-[7px] [&_svg]:size-3.5",
  sm: "h-8 px-3 text-[13px] gap-1.5 rounded-sm [&_svg]:size-4",
  md: "h-9 px-3.5 text-sm gap-2 rounded-sm [&_svg]:size-4",
  icon: "size-9 rounded-sm [&_svg]:size-[18px]",
  "icon-sm": "size-7 rounded-[7px] [&_svg]:size-4",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", className, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-[background-color,color,box-shadow,transform] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 [&_svg]:shrink-0 [&_svg]:stroke-[1.75]",
        VARIANT[variant],
        SIZE[size],
        className,
      )}
      {...props}
    />
  );
});

export function Switch({ checked, onChange, label, id }: { checked: boolean; onChange: (v: boolean) => void; label: string; id?: string }) {
  return (
    <SwitchPrim.Root
      id={id}
      checked={checked}
      onCheckedChange={onChange}
      aria-label={label}
      className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-surface-3 shadow-[inset_0_0_0_1px_var(--line)] transition-colors duration-200 data-[state=checked]:bg-v1"
    >
      <SwitchPrim.Thumb className="block size-4 translate-x-0.5 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.25)] transition-transform duration-200 ease-[cubic-bezier(0.3,1.4,0.5,1)] data-[state=checked]:translate-x-[18px]" />
    </SwitchPrim.Root>
  );
}

export function Tip({ content, children, side = "top" }: { content: ReactNode; children: ReactNode; side?: "top" | "bottom" | "left" | "right" }) {
  return (
    <TooltipPrim.Root>
      <TooltipPrim.Trigger asChild>{children}</TooltipPrim.Trigger>
      <TooltipPrim.Portal>
        <TooltipPrim.Content
          side={side}
          sideOffset={6}
          className="z-[80] max-w-64 rounded-[7px] bg-ink px-2.5 py-1.5 text-xs font-medium text-bg shadow-float data-[state=delayed-open]:animate-[fade-in_120ms_ease-out]"
        >
          {content}
        </TooltipPrim.Content>
      </TooltipPrim.Portal>
    </TooltipPrim.Root>
  );
}

export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & Record<string, unknown>) {
  return (
    <section className={cn("card", className)} {...rest}>
      {children}
    </section>
  );
}

export function SectionTitle({ children, aside, className }: { children: ReactNode; aside?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-2.5 flex items-baseline justify-between gap-3", className)}>
      <h3 className="eyebrow">{children}</h3>
      {aside && <div className="text-xs text-muted">{aside}</div>}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="num inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] bg-surface-2 px-1 text-[10.5px] font-medium text-muted shadow-[inset_0_-1px_0_var(--line-2),inset_0_0_0_1px_var(--line)]">
      {children}
    </kbd>
  );
}

/** Every changing number animates its digits; mono so columns never shift. */
export function Num({ value, className, suffix, prefix }: { value: number; className?: string; suffix?: string; prefix?: string }) {
  const safe = Number.isFinite(value) ? value : 0;
  return (
    <NumberFlow
      value={safe}
      prefix={prefix}
      suffix={suffix}
      format={{ maximumFractionDigits: 2, useGrouping: false }}
      className={cn("num", className)}
      willChange
    />
  );
}

export function Pill({ tone = "neutral", children, className }: { tone?: "neutral" | "v1" | "v2" | "urgent" | "warn"; children: ReactNode; className?: string }) {
  const tones = {
    neutral: "bg-surface-2 text-ink-2",
    v1: "bg-v1-soft text-v1-strong",
    v2: "bg-v2-soft text-v2-strong",
    urgent: "bg-urgent-soft text-urgent",
    warn: "bg-warn-soft text-warn",
  };
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-medium", tones[tone], className)}>{children}</span>;
}
