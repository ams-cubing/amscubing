"use client";

import * as React from "react";
import { Maximize2 } from "lucide-react";

import { Button } from "@workspace/ui/components/button";

import {
  CardFallbackLinks,
  type CardFallbackLink,
} from "./card-fallback-links";

type AmplifiedSectionContextValue = {
  amplifiedTitle: string | null;
  setAmplifiedTitle: (title: string | null) => void;
};

const AmplifiedSectionContext =
  React.createContext<AmplifiedSectionContextValue>({
    amplifiedTitle: null,
    setAmplifiedTitle: () => {},
  });

const SpecialSectionExpandedContext = React.createContext(false);

export function CardAmplifiedSectionProvider({
  amplifiedTitle,
  onAmplifiedTitleChange,
  children,
}: {
  amplifiedTitle: string | null;
  onAmplifiedTitleChange: (title: string | null) => void;
  children: React.ReactNode;
}) {
  const value = React.useMemo(
    () => ({
      amplifiedTitle,
      setAmplifiedTitle: onAmplifiedTitleChange,
    }),
    [amplifiedTitle, onAmplifiedTitleChange],
  );
  return (
    <AmplifiedSectionContext.Provider value={value}>
      {children}
    </AmplifiedSectionContext.Provider>
  );
}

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
  const { amplifiedTitle, setAmplifiedTitle } = React.useContext(
    AmplifiedSectionContext,
  );
  const isAmplified = amplifiedTitle === title;
  const isHiddenByOther = amplifiedTitle !== null && !isAmplified;

  return (
    <SpecialSectionExpandedContext.Provider value={isAmplified}>
      <div
        className={
          isHiddenByOther
            ? "hidden"
            : isAmplified
              ? "[&>section]:border-t-0 [&>section]:pt-0"
              : "border-t border-dashed pt-3"
        }
      >
        {!isAmplified ? (
          <div className="-mb-1 flex items-center justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-foreground h-7 gap-1.5 px-2 text-xs"
              onClick={() => setAmplifiedTitle(title)}
            >
              <Maximize2 className="size-3.5" />
              Ampliar
            </Button>
          </div>
        ) : null}

        <div className={isAmplified ? "" : "[&>section]:border-t-0 [&>section]:pt-1"}>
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
 * and Excel/Drive attachments stay usable. Also lets each tool amplify into
 * the parent card dialog without unmounting its state.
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
