import Link from "next/link";
import type { ComponentProps } from "react";
import styles from "@/components/arc/button/button.module.css";
import type { ButtonSize, ButtonVariant } from "@/components/arc/button/button";

/** A navigation link with Arc button styling (Arc Button only renders a <button>). */
export function LinkButton({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <Link {...props} className={[styles.button, styles[variant], styles[size], className].filter(Boolean).join(" ")} />;
}
