export type ContactStatus = 'new' | 'read' | 'archived';
export type Contact = {
  id: string;
  name: string;
  email: string | null;
  phoneE164: string | null;
  organization: string | null;
  headline: string | null;
  message: string | null;
  privateNote?: string | null;
  verified: boolean;
  senderDeleted: boolean;
  senderProfileCode: string | null;
  status: ContactStatus;
  receivedAt: string;
};
