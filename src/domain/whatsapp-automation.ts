export type AutomationMode = "AUTOMATION" | "HUMAN";
export interface ConversationAutomation {
  conversation_id: string;
  mode: AutomationMode;
  revision: number;
  draft_boundary: number;
  resume_pending: boolean;
  changed_by: string;
  changed_at: string;
}
export interface AutomationEvent {
  id: string;
  conversation_id: string;
  actor_id: string;
  action: "PAUSED" | "RESUMED";
  revision: number;
  draft_boundary: number;
  created_at: string;
}
