export type TicketStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled' | 'refunded';

const LABELS: Record<TicketStatus, string> = {
  pending: 'Pendente',
  confirmed: 'Confirmado',
  declined: 'Recusado',
  cancelled: 'Cancelado',
  refunded: 'Estornado',
};

export const statusLabel = (status: TicketStatus): string => LABELS[status];
