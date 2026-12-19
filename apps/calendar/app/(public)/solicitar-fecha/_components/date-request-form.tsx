"use client";

import { useEffect, useTransition } from "react";
import { useForm, useFormState, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@workspace/ui/components/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@workspace/ui/components/form";
import { Input } from "@workspace/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { Calendar } from "@workspace/ui/components/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover";
import { CalendarIcon } from "lucide-react";
import { addMonths, format } from "date-fns";
import { cn } from "@workspace/ui/lib/utils";
import { useIsMobile } from "@workspace/ui/hooks/use-mobile";
import { submitDateRequest } from "../_actions/submit-date-request";
import { toast } from "sonner";
import { es } from "react-day-picker/locale";
import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { DateRange } from "react-day-picker";
import { MEXICAN_STATES } from "@workspace/db/data/mexico";

function makeDateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function rangeIsFullyAvailable(
  from: Date,
  to: Date,
  availableDateKeys: Set<string>,
) {
  const cursor = new Date(from);
  cursor.setHours(0, 0, 0, 0);
  const end = new Date(to);
  end.setHours(0, 0, 0, 0);
  while (cursor <= end) {
    if (!availableDateKeys.has(makeDateKey(cursor))) return false;
    cursor.setDate(cursor.getDate() + 1);
  }
  return true;
}

const dateRequestSchema = z
  .object({
    city: z.string().min(2, "El nombre de la ciudad es requerido"),
    stateId: z.string().min(1, "El estado es requerido"),
    startDate: z.date({
      error: (issue) =>
        issue.input === undefined
          ? "Fecha de inicio requerida"
          : "Fecha inválida",
    }),
    endDate: z.date({
      error: (issue) =>
        issue.input === undefined ? "Fecha de fin requerida" : "Fecha inválida",
    }),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "La fecha de fin debe ser posterior o igual a la fecha de inicio",
    path: ["endDate"],
  });

type DateRequestFormValues = z.infer<typeof dateRequestSchema>;

export function DateRequestForm({
  availability,
}: {
  availability: {
    date: string;
  }[];
}) {
  // parse YYYY-MM-DD into a local Date at midnight (avoid timezone shifts)
  const parseDateStringToLocal = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y!, m! - 1, d);
  };

  const availableDates = availability.map((a) =>
    parseDateStringToLocal(a.date),
  );

  const availableDateKeys = new Set(availableDates.map(makeDateKey));

  const [pending, startTransition] = useTransition();
  const isMobile = useIsMobile();

  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const state = searchParams.get("estado");

  const minDate = addMonths(new Date(), 3);
  const maxDate =
    availableDates.length > 0
      ? new Date(Math.max(...availableDates.map((d) => d.getTime())))
      : undefined;

  // normalize min/max to midnight
  minDate.setHours(0, 0, 0, 0);
  if (maxDate) maxDate.setHours(0, 0, 0, 0);

  const form = useForm<DateRequestFormValues>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(dateRequestSchema as any),
    defaultValues: {
      city: "",
      stateId: state || "",
      startDate: undefined,
      endDate: undefined,
    },
  });

  useEffect(() => {
    form.setValue("stateId", state || "");
    form.setValue("startDate", undefined as unknown as Date);
    form.setValue("endDate", undefined as unknown as Date);
  }, [state, form]);

  const [stateId, startDate, endDate] = useWatch({
    control: form.control,
    name: ["stateId", "startDate", "endDate"],
  });
  const { errors } = useFormState({
    control: form.control,
    name: ["startDate", "endDate"],
  });
  const stateSelected = Boolean(stateId);

  async function onSubmit(data: DateRequestFormValues) {
    startTransition(async () => {
      try {
        const result = await submitDateRequest(data);

        if (result.success) {
          toast.success(result.message || "Solicitud enviada exitosamente");

          router.push("/");
        } else {
          toast.error(result.message || "Error al enviar la solicitud");
        }
      } catch {
        toast.error("Error al enviar la solicitud");
      }
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <FormField
          control={form.control}
          name="stateId"
          render={({ field }) => (
            <FormItem className="flex flex-col items-start">
              <FormLabel>Estado</FormLabel>
              <Select
                onValueChange={(value) => {
                  // update form state
                  field.onChange(value);
                  // reflect selection in URL (estado)
                  const params = new URLSearchParams(
                    searchParams?.toString() || "",
                  );
                  if (!value) params.delete("estado");
                  else params.set("estado", value);
                  const q = params.toString();
                  router.replace(`${pathname}${q ? `?${q}` : ""}` as Route);
                }}
                defaultValue={field.value}
              >
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Selecciona un estado" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {MEXICAN_STATES.map((state) => (
                    <SelectItem key={state.id} value={state.id}>
                      {state.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="city"
          render={({ field }) => (
            <FormItem className="flex flex-col items-start">
              <FormLabel>Ciudad</FormLabel>
              <FormControl>
                <Input placeholder="Guadalajara" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormItem className="flex flex-col">
          <FormLabel>Fechas</FormLabel>
          <Popover>
            <PopoverTrigger asChild>
              <FormControl>
                <Button
                  variant="outline"
                  disabled={!stateSelected}
                  data-invalid={!!errors.startDate || !!errors.endDate}
                  className={cn(
                    "h-auto min-h-9 w-full shrink whitespace-normal py-2 pl-3 text-left font-normal data-[invalid=true]:ring-2 data-[invalid=true]:ring-destructive/20 dark:data-[invalid=true]:ring-destructive/40 data-[invalid=true]:border-destructive",
                    (!startDate || !stateSelected) && "text-muted-foreground",
                  )}
                >
                  {startDate && endDate ? (
                    <span className="min-w-0 flex-1">
                      {format(startDate, "PPP", { locale: es })} -{" "}
                      {format(endDate, "PPP", { locale: es })}
                    </span>
                  ) : (
                    <span className="min-w-0 flex-1">
                      {stateSelected
                        ? "Selecciona la fecha"
                        : "Selecciona un estado primero"}
                    </span>
                  )}
                  <CalendarIcon className="ml-auto shrink-0 opacity-50" />
                </Button>
              </FormControl>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="range"
                selected={{ from: startDate, to: endDate }}
                onSelect={(range: DateRange | undefined) => {
                  if (!stateSelected) return;
                  if (!range?.from) {
                    form.setValue("startDate", undefined as unknown as Date);
                    form.setValue("endDate", undefined as unknown as Date);
                    return;
                  }
                  if (range.to) {
                    if (
                      !rangeIsFullyAvailable(
                        range.from,
                        range.to,
                        availableDateKeys,
                      )
                    ) {
                      form.setValue("startDate", range.from);
                      form.setValue("endDate", undefined as unknown as Date);
                      toast.error(
                        "El rango incluye días sin disponibilidad. Elige fechas contiguas disponibles.",
                      );
                      return;
                    }
                    form.setValue("startDate", range.from, {
                      shouldValidate: true,
                    });
                    form.setValue("endDate", range.to, {
                      shouldValidate: true,
                    });
                    return;
                  }
                  form.setValue("startDate", range.from);
                  form.setValue("endDate", undefined as unknown as Date);
                }}
                disabled={(date) => {
                  if (!stateSelected) return true;
                  const key = makeDateKey(date);
                  if (!availableDateKeys.has(key)) return true;
                  if (date < minDate) return true;
                  if (maxDate && date > maxDate) return true;
                  return false;
                }}
                modifiers={
                  {
                    // unavailable: unavailableDates,
                  }
                }
                modifiersClassNames={{
                  unavailable: "[&>button]:line-through opacity-100",
                }}
                autoFocus
                locale={es}
                numberOfMonths={isMobile ? 1 : 2}
                defaultMonth={minDate}
              />
            </PopoverContent>
          </Popover>
          <FormMessage>
            {errors.startDate?.message || errors.endDate?.message}
          </FormMessage>
        </FormItem>

        <Button
          type="submit"
          className="w-full"
          disabled={pending || !stateSelected}
        >
          {pending ? "Enviando..." : "Enviar Solicitud"}
        </Button>
      </form>
    </Form>
  );
}
