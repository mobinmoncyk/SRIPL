
export enum InvoiceStatus {
  PAID = 'Paid',
  PENDING = 'Pending',
  OVERDUE = 'Overdue',
  DISPUTED = 'Disputed'
}

export interface Invoice {
  id: string;
  uniqueKey: string; // Unique identifier for React keys (ID + Index)
  customerName: string;
  customerCode?: string; // Added field
  amount: number;
  date: string; // ISO Date (Calculated Invoice Date)
  dueDate: string; // ISO Date (Calculated Due Date)
  status: InvoiceStatus;
  storeLocation: string;
  dse?: string; // Current DSE
  arDays: number; // Days outstanding or AR Days from report
  raw?: any; // Original row data from the uploaded file
}

export interface ARSummary {
  totalReceivables: number;
  totalOverdue: number;
  totalCollected: number;
  collectionRate: number;
  invoiceCount: number;
}
