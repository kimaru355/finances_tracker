import { requireNativeModule } from 'expo';

export interface InboxMessage {
  body: string;
  receivedAt: number;
}

export interface LabelRequest {
  transactionId: number;
  title: string;
  text: string;
  /** At most two: Android shows three buttons, and the third is the text field. */
  purposes: { id: number; name: string }[];
}

interface MpesaSmsNative {
  /** While false, incoming messages are dropped before any JavaScript starts. */
  setListening(enabled: boolean): void;
  /** Messages from M-Pesa received after `since`, oldest first. */
  readInbox(since: number): Promise<InboxMessage[]>;
  showLabelRequest(request: LabelRequest): void;
  cancelLabelRequest(transactionId: number): void;
  /** Replaces the question with a short confirmation that goes away by itself. */
  confirmLabel(transactionId: number, text: string): void;
}

export default requireNativeModule<MpesaSmsNative>('MpesaSms');
