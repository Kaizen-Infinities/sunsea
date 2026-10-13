import React, { type MouseEventHandler } from "react";
import type { IconType } from "react-icons";

interface CustomButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  text: string;
  icon?: IconType;
  type?: "button" | "submit" | "reset";
  size?: "sm" | "md" | "lg";
  variant?: "primary" | "secondary" | "danger";
  width?: string;
  disabled?: boolean;
  className?: string;
  autoFocus?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  "data-nav"?: boolean | string;
}

const sizeClasses: Record<NonNullable<CustomButtonProps["size"]>, { container: string; iconSize: number }> = {
  sm: { container: "h-[33px] px-3 text-xs min-[992px]:h-[38px] min-[992px]:px-3.5 min-[992px]:text-[13px]", iconSize: 14 },
  md: { container: "h-[36px] px-3.5 text-xs min-[992px]:h-11 min-[992px]:px-[18px] min-[992px]:text-sm", iconSize: 16 },
  lg: { container: "h-[42px] px-4 text-xs sm:text-sm min-[992px]:h-[50px] min-[992px]:px-6 min-[992px]:text-[15px]", iconSize: 18 },
};

const variantClasses: Record<NonNullable<CustomButtonProps["variant"]>, string> = {
  primary: "bg-gradient-to-r from-accent to-emerald-500 hover:from-accent/90 hover:to-emerald-500/90 text-white shadow-md shadow-accent/20 border-none focus:ring-emerald-400 focus-visible:ring-emerald-400",
  secondary: "bg-card-2 text-ink border border-line-soft hover:bg-card hover:border-line shadow-xs focus:ring-accent focus-visible:ring-accent",
  danger: "bg-gradient-to-r from-red-500 to-rose-500 hover:from-red-600 hover:to-rose-600 text-white shadow-md shadow-red-500/20 border-none focus:ring-rose-400 focus-visible:ring-rose-400",
};

const Button = React.forwardRef<HTMLButtonElement, CustomButtonProps>(({
  text,
  icon: Icon,
  type = "button",
  size = "sm",
  variant = "primary",
  width = "fit-content",
  disabled = false,
  className = "",
  autoFocus = false,
  onClick,
  ...rest
}, ref) => {
  const { container, iconSize } = sizeClasses[size];

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled}
      onClick={onClick}
      autoFocus={autoFocus}
      style={{ width }}
      className={`
        inline-flex items-center justify-center gap-2
        border-none outline-none font-semibold
        transition-all duration-200 ease-in-out
        rounded-lg
        focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-card focus:scale-[1.03]
        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-card focus-visible:scale-[1.03]
        ${container}
        ${variantClasses[variant]}
        ${disabled
          ? "opacity-50 cursor-not-allowed"
          : "cursor-pointer hover:-translate-y-0.5 active:scale-[0.98]"
        }
        ${className}
      `}
      {...rest}
    >
      {Icon && <Icon className="flex-shrink-0" size={iconSize} />}
      <span>{text}</span>
    </button>
  );
});

Button.displayName = "Button";

export default Button;