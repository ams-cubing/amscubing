"use client";

import * as React from "react";
import { Maximize2, Minimize2 } from "lucide-react";

import { Button } from "@workspace/ui/components/button";

import {
  CardFallbackLinks,
  type CardFallbackLink,
} from "./card-fallback-links";

const SpecialSectionExpandedContext = React.createContext(false);

export function useIsSpecialSectionExpanded(): boolean {
  return React.useContext(SpecialSectionExpandedContext);
}

function CardSpecialSectionFrame({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const [expanded, setExpanded] = React.useState(false);

  React.useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setExpanded(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [expanded]);

  return (
    <SpecialSectionExpandedContext.Provider value={expanded}>
      {expanded ? (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px]"
          onClick={() => setExpanded(false)}
          aria-hidden="true"
        />
      ) : null}

      <div
        role={expanded ? "dialog" : undefined}
        aria-modal={expanded ? true : undefined}
        aria-label={expanded ? title : undefined}
        className={
          expanded
            ? "bg-background fixed inset-3 z-50 mx-auto flex max-w-7xl flex-col overflow-hidden rounded-xl border shadow-2xl md:inset-6"
            : "border-t border-dashed pt-3"
        }
      >
        {expanded ? (
          <div className="bg-background flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3 md:px-6">
            <h2 className="truncate text-base font-semibold">{title}</h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setExpanded(false)}
            >
              <Minimize2 className="size-4" />
              Reducir
            </Button>
          </div>
        ) : (
          <div className="-mb-1 flex items-center justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-foreground h-7 gap-1.5 px-2 text-xs"
              onClick={() => setExpanded(true)}
            >
              <Maximize2 className="size-3.5" />
              Ampliar
            </Button>
          </div>
        )}

        <div
          className={
            expanded
              ? "min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-6 md:py-5 [&>section]:border-t-0 [&>section]:pt-0"
              : "[&>section]:border-t-0 [&>section]:pt-1"
          }
        >
          {children}
        </div>
      </div>
    </SpecialSectionExpandedContext.Provider>
  );
}

type Props = {
  title: string;
  fallbackLinks?: readonly CardFallbackLink[];
  /** Overrides the default “section failed, rest of card still works” copy. */
  fallbackMessage?: string;
  children: React.ReactNode;
};

type State = {
  error: Error | null;
};

/**
 * Isolates special card tools (budget, categorías, emails, …) so a render or
 * child failure does not blank the whole card dialog — description, checklists
 * and Excel/Drive attachments stay usable. Also wraps each tool in an
 * expandable fullscreen frame without unmounting its state.
 */
export class CardSpecialSectionBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error("boards.card_special_section", this.props.title, error);
  }

  componentDidUpdate(prevProps: Props) {
    if (prevProps.children !== this.props.children && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) {
      return (
        <CardSpecialSectionFrame title={this.props.title}>
          {this.props.children}
        </CardSpecialSectionFrame>
      );
    }

    const links = this.props.fallbackLinks ?? [];

    return (
      <section className="space-y-3 border-t border-dashed pt-4">
        <h3 className="text-sm font-semibold">{this.props.title}</h3>
        <p className="text-muted-foreground text-sm">
          {this.props.fallbackMessage ??
            "Esta sección no se pudo mostrar. El resto de la tarjeta sigue disponible (descripción, adjuntos y comentarios)."}
        </p>
        <CardFallbackLinks
          links={links}
          note="Continúa con estos respaldos mientras se resuelve:"
        />
        <button
          type="button"
          className="text-primary text-sm underline-offset-4 hover:underline"
          onClick={() => this.setState({ error: null })}
        >
          Reintentar
        </button>
      </section>
    );
  }
}
