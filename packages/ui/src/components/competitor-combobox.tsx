"use client";

import {
  Combobox,
  ComboboxAnchor,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
} from "@workspace/ui/components/combobox";

export type CompetitorComboboxOption = {
  registrantId: number | null;
  name: string;
  wcaId: string | null;
};

const MAX_SUGGESTIONS = 50;

function optionKey(option: CompetitorComboboxOption) {
  return String(option.registrantId ?? option.name);
}

function optionLabel(option: CompetitorComboboxOption) {
  return `${option.name} · ${option.wcaId ?? "Nuevo"}`;
}

/**
 * Free-text competitor field with suggestions: typed names that match no
 * option are kept as-is so competitors missing from the list can be entered.
 */
export function CompetitorCombobox<TOption extends CompetitorComboboxOption>({
  competitors,
  name,
  disabled,
  autoFocus,
  placeholder = "Busca por nombre o WCA ID",
  onNameChange,
  onSelect,
}: {
  competitors: TOption[];
  name: string;
  disabled?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  onNameChange: (name: string) => void;
  onSelect: (competitor: TOption) => void;
}) {
  const query = name.trim().toLowerCase();
  const matches = (
    query
      ? competitors.filter(
          (competitor) =>
            competitor.name.toLowerCase().includes(query) ||
            competitor.wcaId?.toLowerCase().includes(query),
        )
      : competitors
  ).slice(0, MAX_SUGGESTIONS);

  return (
    <Combobox
      value=""
      inputValue={name}
      onInputValueChange={(text) => {
        // Picking an item writes its label into the input; map it back.
        const picked = competitors.find((c) => optionLabel(c) === text);
        if (picked) onSelect(picked);
        else onNameChange(text);
      }}
      onValueChange={(key) => {
        const picked = competitors.find((c) => optionKey(c) === key);
        if (picked) onSelect(picked);
      }}
      manualFiltering
      preserveInputOnBlur
      openOnFocus
      disabled={disabled}
    >
      <ComboboxAnchor className="h-9 px-2 py-1">
        <ComboboxInput
          aria-label="Competidor"
          className="h-7"
          placeholder={placeholder}
          maxLength={200}
          autoFocus={autoFocus}
        />
      </ComboboxAnchor>
      <ComboboxContent className="max-h-72 overflow-y-auto">
        <ComboboxEmpty keepVisible={matches.length === 0}>
          Sin coincidencias; se guardará el nombre escrito.
        </ComboboxEmpty>
        {matches.map((competitor) => (
          <ComboboxItem
            key={optionKey(competitor)}
            value={optionKey(competitor)}
            outset
          >
            {optionLabel(competitor)}
          </ComboboxItem>
        ))}
      </ComboboxContent>
    </Combobox>
  );
}
