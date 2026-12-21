import { Status, StatusLabel } from "@workspace/ui/components/status";
import {
  EQUIPMENT_STATUS_LABELS,
  LOAN_STATUS_LABELS,
  LOAN_STATUS_TONES,
  RESERVED_LABEL,
  STATUS_TONES,
  type EquipmentStatus,
  type LoanStatus,
} from "@workspace/db/equipment-labels";

export function EquipmentStatusBadge({ status }: { status: EquipmentStatus }) {
  return (
    <Status variant={STATUS_TONES[status]}>
      <StatusLabel>{EQUIPMENT_STATUS_LABELS[status]}</StatusLabel>
    </Status>
  );
}

export function ReservedBadge({ competition }: { competition?: string }) {
  return (
    <Status
      variant="info"
      title={competition ? `Confirmado para ${competition}` : undefined}
    >
      <StatusLabel>
        {RESERVED_LABEL}
        {competition ? ` · ${competition}` : null}
      </StatusLabel>
    </Status>
  );
}

export function LoanStatusBadge({ status }: { status: LoanStatus }) {
  return (
    <Status variant={LOAN_STATUS_TONES[status]}>
      <StatusLabel>{LOAN_STATUS_LABELS[status]}</StatusLabel>
    </Status>
  );
}
