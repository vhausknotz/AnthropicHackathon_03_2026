import { Badge } from "../ui/badge";

type Status = "pending" | "in_progress" | "approved";

interface StatusBadgeProps {
  status: Status;
}

const LABELS: Record<Status, string> = {
  pending: "Pending",
  in_progress: "In progress",
  approved: "Approved"
};

export function StatusBadge({ status }: StatusBadgeProps) {
  if (status === "approved") {
    return <Badge variant="success">{LABELS[status]}</Badge>;
  }
  if (status === "in_progress") {
    return <Badge>{LABELS[status]}</Badge>;
  }
  return <Badge variant="outline">{LABELS[status]}</Badge>;
}

