import type * as React from "react";

import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@workspace/ui/lib/utils";
import { Slot as SlotPrimitive } from "radix-ui";

const statusVariants = cva(
  "inline-flex w-fit shrink-0 items-center gap-1.5 overflow-hidden rounded-full border px-2.5 py-1 text-xs font-bold whitespace-nowrap transition-colors",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-muted text-muted-foreground **:data-[slot=status-indicator]:bg-muted-foreground",
        success:
          "border-ams-green/20 bg-ams-green/10 text-ams-green **:data-[slot=status-indicator]:bg-ams-green",
        error:
          "border-destructive/20 bg-destructive/10 text-destructive **:data-[slot=status-indicator]:bg-destructive",
        warning:
          "border-ams-orange/20 bg-ams-orange/10 text-ams-orange **:data-[slot=status-indicator]:bg-ams-orange",
        info: "border-ams-navy/20 bg-ams-navy/10 text-ams-navy **:data-[slot=status-indicator]:bg-ams-navy",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

interface StatusProps
  extends VariantProps<typeof statusVariants>, React.ComponentProps<"div"> {
  asChild?: boolean;
}

function Status({
  className,
  variant = "default",
  asChild,
  ...props
}: StatusProps) {
  const RootPrimitive = asChild ? SlotPrimitive.Slot : "div";

  return (
    <RootPrimitive
      data-slot="status"
      data-variant={variant}
      {...props}
      className={cn(statusVariants({ variant }), className)}
    />
  );
}

function StatusIndicator({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="status-indicator"
      {...props}
      className={cn(
        "relative flex size-2 shrink-0 rounded-full before:absolute before:inset-0 before:animate-ping before:rounded-full before:bg-inherit after:absolute after:inset-0.5 after:rounded-full after:bg-inherit",
        className,
      )}
    />
  );
}

function StatusLabel({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="status-label"
      {...props}
      className={cn("leading-none", className)}
    />
  );
}

export { Status, StatusIndicator, StatusLabel, statusVariants };
