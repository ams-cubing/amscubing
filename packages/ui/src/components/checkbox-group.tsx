"use client";

import { Check } from "lucide-react";
import type * as React from "react";

import * as CheckboxGroupPrimitive from "@diceui/checkbox-group";
import { cn } from "@workspace/ui/lib/utils";

function CheckboxGroup({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxGroupPrimitive.Root>) {
  return (
    <CheckboxGroupPrimitive.Root
      data-slot="checkbox-group"
      className={cn("flex flex-col gap-3.5 peer", className)}
      {...props}
    />
  );
}

function CheckboxGroupLabel({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxGroupPrimitive.Label>) {
  return (
    <CheckboxGroupPrimitive.Label
      data-slot="checkbox-group-label"
      className={cn(
        "text-sm leading-none font-medium peer-disabled:cursor-not-allowed peer-disabled:opacity-70",
        className,
      )}
      {...props}
    />
  );
}

function CheckboxGroupList({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxGroupPrimitive.List>) {
  return (
    <CheckboxGroupPrimitive.List
      data-slot="checkbox-group-list"
      className={cn(
        "flex gap-3 data-[orientation=horizontal]:flex-row data-[orientation=vertical]:flex-col",
        className,
      )}
      {...props}
    />
  );
}

function CheckboxGroupItem({
  className,
  labelClassName,
  children,
  ...props
}: React.ComponentProps<typeof CheckboxGroupPrimitive.Item> & {
  labelClassName?: string;
}) {
  return (
    <label
      className={cn(
        "flex w-fit items-start gap-2 text-sm leading-snug select-none has-data-invalid:text-destructive has-data-disabled:cursor-not-allowed has-data-disabled:opacity-50",
        labelClassName,
      )}
    >
      <CheckboxGroupPrimitive.Item
        data-slot="checkbox-group-item"
        className={cn(
          "mt-0.5 size-4 shrink-0 rounded-lg border border-input shadow-xs transition-shadow outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=checked]:border-primary data-invalid:border-destructive [&[data-state=checked]:not([data-invalid])]:bg-primary [&[data-state=checked]:not([data-invalid])]:text-primary-foreground [&[data-state=checked][data-invalid]]:bg-destructive [&[data-state=checked][data-invalid]]:text-primary-foreground [&[data-state=unchecked][data-invalid]]:bg-transparent",
          className,
        )}
        {...props}
      >
        <CheckboxGroupPrimitive.Indicator
          className="flex items-center justify-center text-current"
          asChild
        >
          <Check className="size-3.5" />
        </CheckboxGroupPrimitive.Indicator>
      </CheckboxGroupPrimitive.Item>
      {children}
    </label>
  );
}

function CheckboxGroupDescription({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxGroupPrimitive.Description>) {
  return (
    <CheckboxGroupPrimitive.Description
      data-slot="checkbox-group-description"
      className={cn(
        "text-[0.8rem] leading-none text-muted-foreground data-invalid:text-destructive",
        className,
      )}
      {...props}
    />
  );
}

function CheckboxGroupMessage({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxGroupPrimitive.Message>) {
  return (
    <CheckboxGroupPrimitive.Message
      data-slot="checkbox-group-message"
      className={cn(
        "text-[0.8rem] leading-none text-muted-foreground data-invalid:text-destructive",
        className,
      )}
      {...props}
    />
  );
}

export {
  CheckboxGroup,
  CheckboxGroupDescription,
  CheckboxGroupItem,
  CheckboxGroupLabel,
  CheckboxGroupList,
  CheckboxGroupMessage,
};
