export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      applications: {
        Row: {
          cover_letter: string
          created_at: string
          id: string
          proposed_budget: number | null
          provider_id: string
          status: Database["public"]["Enums"]["application_status"]
          task_id: string
        }
        ComputedFields: never
        Insert: {
          cover_letter: string
          created_at?: string
          id?: string
          proposed_budget?: number | null
          provider_id: string
          status?: Database["public"]["Enums"]["application_status"]
          task_id: string
        }
        Update: {
          cover_letter?: string
          created_at?: string
          id?: string
          proposed_budget?: number | null
          provider_id?: string
          status?: Database["public"]["Enums"]["application_status"]
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "applications_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      dispute_entries: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          dispute_id: string
          evidence_url: string | null
          id: string
          kind: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body?: string
          created_at?: string
          dispute_id: string
          evidence_url?: string | null
          id?: string
          kind: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          dispute_id?: string
          evidence_url?: string | null
          id?: string
          kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "dispute_entries_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dispute_entries_dispute_id_fkey"
            columns: ["dispute_id"]
            isOneToOne: false
            referencedRelation: "disputes"
            referencedColumns: ["id"]
          },
        ]
      }
      disputes: {
        Row: {
          created_at: string
          decision: string
          id: string
          opened_by: string
          reason: string
          status: Database["public"]["Enums"]["dispute_status"]
          task_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decision?: string
          id?: string
          opened_by: string
          reason: string
          status?: Database["public"]["Enums"]["dispute_status"]
          task_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          decision?: string
          id?: string
          opened_by?: string
          reason?: string
          status?: Database["public"]["Enums"]["dispute_status"]
          task_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "disputes_opened_by_fkey"
            columns: ["opened_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disputes_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          kind: string
          read: boolean
          task_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          kind: string
          read?: boolean
          task_id?: string | null
          user_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          read?: boolean
          task_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pi_escrow_events: {
        Row: {
          actor_id: string | null
          amount: number | null
          created_at: string
          escrow_id: string
          id: string
          kind: string
          payment_id: string | null
          txid: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          amount?: number | null
          created_at?: string
          escrow_id: string
          id?: string
          kind: string
          payment_id?: string | null
          txid?: string | null
        }
        Update: {
          actor_id?: string | null
          amount?: number | null
          created_at?: string
          escrow_id?: string
          id?: string
          kind?: string
          payment_id?: string | null
          txid?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pi_escrow_events_escrow_id_fkey"
            columns: ["escrow_id"]
            isOneToOne: false
            referencedRelation: "pi_escrows"
            referencedColumns: ["id"]
          },
        ]
      }
      pi_escrow_payments: {
        Row: {
          amount: number
          created_at: string
          escrow_id: string
          id: string
          payer_id: string
          payment_id: string
          pi_uid: string
          status: string
          txid: string | null
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          escrow_id: string
          id?: string
          payer_id: string
          payment_id: string
          pi_uid: string
          status?: string
          txid?: string | null
          verified_at?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          escrow_id?: string
          id?: string
          payer_id?: string
          payment_id?: string
          pi_uid?: string
          status?: string
          txid?: string | null
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pi_escrow_payments_escrow_id_fkey"
            columns: ["escrow_id"]
            isOneToOne: false
            referencedRelation: "pi_escrows"
            referencedColumns: ["id"]
          },
        ]
      }
      pi_escrows: {
        Row: {
          amount: number
          budget: number
          created_at: string
          currency: string
          id: string
          network: string
          poster_accepted_at: string | null
          poster_id: string
          provider_id: string | null
          state: string
          task_id: string
          task_title: string
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          budget: number
          created_at?: string
          currency: string
          id?: string
          network?: string
          poster_accepted_at?: string | null
          poster_id: string
          provider_id?: string | null
          state?: string
          task_id: string
          task_title: string
          unit_price: number
          updated_at?: string
        }
        Update: {
          amount?: number
          budget?: number
          created_at?: string
          currency?: string
          id?: string
          network?: string
          poster_accepted_at?: string | null
          poster_id?: string
          provider_id?: string | null
          state?: string
          task_id?: string
          task_title?: string
          unit_price?: number
          updated_at?: string
        }
        Relationships: []
      }
      pi_identities: {
        Row: {
          pi_uid: string
          user_id: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          pi_uid: string
          user_id: string
          verified_at?: string
        }
        Update: {
          pi_uid?: string
          user_id?: string
          verified_at?: string
        }
        Relationships: []
      }
      pi_payments: {
        Row: {
          amount: number
          created_at: string
          currency: string
          error_note: string | null
          id: string
          payee_id: string
          payer_id: string
          payment_id: string
          status: string
          task_id: string
          txid: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          error_note?: string | null
          id?: string
          payee_id: string
          payer_id: string
          payment_id: string
          status?: string
          task_id: string
          txid?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          error_note?: string | null
          id?: string
          payee_id?: string
          payer_id?: string
          payment_id?: string
          status?: string
          task_id?: string
          txid?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pi_payments_payee_id_fkey"
            columns: ["payee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pi_payments_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pi_payments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string
          country: string
          created_at: string
          display_name: string
          experience: string
          headline: string
          id: string
          services: string
          skills: string[]
          status: Database["public"]["Enums"]["account_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string
          country?: string
          created_at?: string
          display_name?: string
          experience?: string
          headline?: string
          id: string
          services?: string
          skills?: string[]
          status?: Database["public"]["Enums"]["account_status"]
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string
          country?: string
          created_at?: string
          display_name?: string
          experience?: string
          headline?: string
          id?: string
          services?: string
          skills?: string[]
          status?: Database["public"]["Enums"]["account_status"]
          updated_at?: string
        }
        Relationships: []
      }
      reports: {
        Row: {
          admin_note: string
          created_at: string
          details: string
          id: string
          reason: string
          reporter_id: string
          status: Database["public"]["Enums"]["report_status"]
          target_task_id: string | null
          target_type: string
          target_user_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string
          created_at?: string
          details?: string
          id?: string
          reason: string
          reporter_id: string
          status?: Database["public"]["Enums"]["report_status"]
          target_task_id?: string | null
          target_type: string
          target_user_id?: string | null
          updated_at?: string
        }
        Update: {
          admin_note?: string
          created_at?: string
          details?: string
          id?: string
          reason?: string
          reporter_id?: string
          status?: Database["public"]["Enums"]["report_status"]
          target_task_id?: string | null
          target_type?: string
          target_user_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_target_task_id_fkey"
            columns: ["target_task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          comment: string
          created_at: string
          id: string
          rating: number
          reviewee_id: string
          reviewer_id: string
          task_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string
          created_at?: string
          id?: string
          rating: number
          reviewee_id: string
          reviewer_id: string
          task_id: string
        }
        Update: {
          comment?: string
          created_at?: string
          id?: string
          rating?: number
          reviewee_id?: string
          reviewer_id?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_reviewee_id_fkey"
            columns: ["reviewee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      submissions: {
        Row: {
          created_at: string
          decided_at: string | null
          decision: Database["public"]["Enums"]["submission_decision"]
          feedback: string
          id: string
          link: string | null
          message: string
          provider_id: string
          task_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decision?: Database["public"]["Enums"]["submission_decision"]
          feedback?: string
          id?: string
          link?: string | null
          message: string
          provider_id: string
          task_id: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decision?: Database["public"]["Enums"]["submission_decision"]
          feedback?: string
          id?: string
          link?: string | null
          message?: string
          provider_id?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "submissions_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submissions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          sender_id: string
          task_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          sender_id: string
          task_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          sender_id?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_messages_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          budget: number
          category: string
          created_at: string
          currency: string
          deadline: string | null
          description: string
          hidden: boolean
          id: string
          poster_id: string
          provider_id: string | null
          requirements: string
          status: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          budget: number
          category: string
          created_at?: string
          currency?: string
          deadline?: string | null
          description: string
          hidden?: boolean
          id?: string
          poster_id: string
          provider_id?: string | null
          requirements?: string
          status?: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at?: string
        }
        Update: {
          budget?: number
          category?: string
          created_at?: string
          currency?: string
          deadline?: string | null
          description?: string
          hidden?: boolean
          id?: string
          poster_id?: string
          provider_id?: string | null
          requirements?: string
          status?: Database["public"]["Enums"]["task_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_poster_id_fkey"
            columns: ["poster_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_work: { Args: { _task_id: string }; Returns: undefined }
      admin_set_task_hidden: {
        Args: { _hidden: boolean; _task_id: string }
        Returns: undefined
      }
      admin_set_user_status: {
        Args: {
          _status: Database["public"]["Enums"]["account_status"]
          _user_id: string
        }
        Returns: undefined
      }
      admin_update_dispute: {
        Args: {
          _decision?: string
          _dispute_id: string
          _status: Database["public"]["Enums"]["dispute_status"]
          _task_status?: Database["public"]["Enums"]["task_status"]
        }
        Returns: undefined
      }
      can_access_dispute: {
        Args: { _dispute_id: string; _uid: string }
        Returns: boolean
      }
      can_reply_or_review: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      cancel_task: { Args: { _task_id: string }; Returns: undefined }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_active_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_active_user: { Args: { _uid: string }; Returns: boolean }
      is_task_participant: {
        Args: { _task_id: string; _uid: string }
        Returns: boolean
      }
      pi_escrow_begin: {
        Args: {
          _amount: number
          _payer_id: string
          _payment_id: string
          _pi_uid: string
          _task_id: string
        }
        Returns: {
          amount: number
          created_at: string
          escrow_id: string
          id: string
          payer_id: string
          payment_id: string
          pi_uid: string
          status: string
          txid: string | null
          verified_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "pi_escrow_payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      pi_escrow_request_review: {
        Args: { _task_id: string }
        Returns: undefined
      }
      pi_escrow_settle: {
        Args: {
          _payer_id: string
          _payment_id: string
          _status: string
          _txid: string
        }
        Returns: undefined
      }
      pi_fixed_unit_price: { Args: { _currency: string }; Returns: number }
      pi_payment_begin: {
        Args: { _amount: number; _payment_id: string; _task_id: string }
        Returns: {
          amount: number
          created_at: string
          currency: string
          error_note: string | null
          id: string
          payee_id: string
          payer_id: string
          payment_id: string
          status: string
          task_id: string
          txid: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "pi_payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      pi_payment_settle: {
        Args: {
          _note: string
          _payment_id: string
          _status: string
          _txid: string
        }
        Returns: {
          amount: number
          created_at: string
          currency: string
          error_note: string | null
          id: string
          payee_id: string
          payer_id: string
          payment_id: string
          status: string
          task_id: string
          txid: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "pi_payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      report_problem: {
        Args: { _reason: string; _task_id: string }
        Returns: string
      }
      request_revision: {
        Args: { _feedback: string; _task_id: string }
        Returns: undefined
      }
      select_provider: { Args: { _application_id: string }; Returns: undefined }
      submit_work: {
        Args: { _link?: string; _message: string; _task_id: string }
        Returns: undefined
      }
      task_application_count: { Args: { _task_id: string }; Returns: number }
    }
    Enums: {
      account_status: "active" | "restricted" | "suspended"
      app_role: "admin" | "moderator" | "user"
      application_status: "pending" | "accepted" | "rejected" | "withdrawn"
      dispute_status: "open" | "under_review" | "resolved" | "closed"
      report_status: "open" | "reviewing" | "resolved" | "dismissed"
      submission_decision:
        | "pending"
        | "accepted"
        | "revision_requested"
        | "disputed"
      task_status:
        | "open"
        | "in_progress"
        | "submitted"
        | "completed"
        | "disputed"
        | "cancelled"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      account_status: ["active", "restricted", "suspended"],
      app_role: ["admin", "moderator", "user"],
      application_status: ["pending", "accepted", "rejected", "withdrawn"],
      dispute_status: ["open", "under_review", "resolved", "closed"],
      report_status: ["open", "reviewing", "resolved", "dismissed"],
      submission_decision: [
        "pending",
        "accepted",
        "revision_requested",
        "disputed",
      ],
      task_status: [
        "open",
        "in_progress",
        "submitted",
        "completed",
        "disputed",
        "cancelled",
      ],
    },
  },
} as const
