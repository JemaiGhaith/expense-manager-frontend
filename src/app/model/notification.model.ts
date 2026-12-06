export interface AppNotification {
  type: 'rejected' | 'pending' | 'approved' | 'reimbursed' | 'missing_docs';
  title: string;
  message: string;
  time: string;
  read: boolean;
  icon: string;
}
